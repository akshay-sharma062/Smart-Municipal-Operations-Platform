import { Router, Response } from 'express';
import crypto from 'crypto';
import { GpsDeviceStatus, Permission, registerGpsDeviceSchema } from '@municipal/shared';
import { GPSDevice, GPSDeviceEvent, Vehicle } from '../../models';
import {
  authenticate,
  AuthenticatedRequest,
  recordAuditLog,
  requirePermission,
} from '../../middleware/auth.middleware';
import { validateBody } from '../../middleware/validate.middleware';
import { parsePagination, sendError, sendSuccess } from '../../utils/apiResponse';

const router = Router();
router.use(authenticate);

function generateDeviceApiKey(): { rawKey: string; hash: string; prefix: string } {
  const rawKey = `nn_gps_${crypto.randomBytes(24).toString('hex')}`;
  const hash = crypto.createHash('sha256').update(rawKey).digest('hex');
  const prefix = rawKey.slice(0, 14);
  return { rawKey, hash, prefix };
}

router.get('/', async (req: AuthenticatedRequest, res: Response) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter: Record<string, unknown> = {
    organizationId: req.user!.organizationId,
    isDeleted: false,
  };
  if (req.query.status) filter.status = req.query.status;
  if (req.query.protocol) filter.protocol = req.query.protocol;
  if (req.query.search) {
    const q = String(req.query.search);
    filter.$or = [
      { deviceId: { $regex: q, $options: 'i' } },
      { imei: { $regex: q, $options: 'i' } },
      { manufacturer: { $regex: q, $options: 'i' } },
    ];
  }

  const [items, total] = await Promise.all([
    GPSDevice.find(filter)
      .select('-apiKeyHash')
      .populate('assignedVehicleId', 'registrationNumber category status')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    GPSDevice.countDocuments(filter),
  ]);

  return sendSuccess(res, items, 200, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  });
});

router.post(
  '/',
  requirePermission(Permission.MANAGE_GPS_DEVICES),
  validateBody(registerGpsDeviceSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const data = req.body;
    const { rawKey, hash, prefix } = generateDeviceApiKey();

    const device = await GPSDevice.create({
      ...data,
      organizationId: req.user!.organizationId,
      apiKeyHash: hash,
      apiKeyPrefix: prefix,
      status: data.assignedVehicleId ? GpsDeviceStatus.OFFLINE : GpsDeviceStatus.UNCONFIGURED,
      installationDate: new Date(),
    });

    if (data.assignedVehicleId) {
      await Vehicle.findOneAndUpdate(
        { _id: data.assignedVehicleId, organizationId: req.user!.organizationId },
        { assignedGpsDeviceId: device._id }
      );
    }

    await GPSDeviceEvent.create({
      organizationId: req.user!.organizationId,
      gpsDeviceId: device._id,
      eventType: 'DEVICE_REGISTERED',
      message: `Device ${device.deviceId} (IMEI: ${device.imei}) registered`,
    });

    await recordAuditLog({
      organizationId: req.user!.organizationId,
      actor: req.user,
      action: 'REGISTER_GPS_DEVICE',
      resource: 'GPSDevice',
      resourceId: device._id.toString(),
      changes: { deviceId: device.deviceId, imei: device.imei },
      ipAddress: req.ip,
    });

    const deviceObj = device.toObject();
    // Return raw API key only once on creation
    return sendSuccess(res, { device: deviceObj, apiKey: rawKey }, 201);
  }
);

router.patch(
  '/:id/assign-vehicle',
  requirePermission(Permission.MANAGE_GPS_DEVICES),
  async (req: AuthenticatedRequest, res: Response) => {
    const { vehicleId } = req.body;
    const device = await GPSDevice.findOne({
      _id: req.params.id,
      organizationId: req.user!.organizationId,
      isDeleted: false,
    });
    if (!device) return sendError(res, 404, 'NOT_FOUND', 'GPS device not found');

    if (device.assignedVehicleId) {
      await Vehicle.findByIdAndUpdate(device.assignedVehicleId, {
        $unset: { assignedGpsDeviceId: 1 },
      });
    }

    device.assignedVehicleId = vehicleId || undefined;
    if (vehicleId && device.status === GpsDeviceStatus.UNCONFIGURED) {
      device.status = GpsDeviceStatus.OFFLINE;
    }
    await device.save();

    if (vehicleId) {
      await Vehicle.findOneAndUpdate(
        { _id: vehicleId, organizationId: req.user!.organizationId },
        { assignedGpsDeviceId: device._id }
      );
    }

    await GPSDeviceEvent.create({
      organizationId: req.user!.organizationId,
      gpsDeviceId: device._id,
      eventType: 'VEHICLE_REASSIGNED',
      message: vehicleId ? `Assigned to vehicle ${vehicleId}` : 'Unassigned from vehicle',
    });

    return sendSuccess(res, device);
  }
);

router.get('/:id/events', async (req: AuthenticatedRequest, res: Response) => {
  const events = await GPSDeviceEvent.find({
    organizationId: req.user!.organizationId,
    gpsDeviceId: req.params.id,
  })
    .sort({ timestamp: -1 })
    .limit(100)
    .lean();
  return sendSuccess(res, events);
});

export default router;

