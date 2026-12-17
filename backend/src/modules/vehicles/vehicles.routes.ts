import { Router, Response } from 'express';
import {
  createVehicleSchema,
  Permission,
  PrimaryTrackingSource,
  UserRole,
} from '@municipal/shared';
import { Vehicle, VehicleAssignment, VehicleMaintenance } from '../../models';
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

router.get('/', async (req: AuthenticatedRequest, res: Response) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter: Record<string, unknown> = {
    organizationId: req.user!.organizationId,
    isDeleted: false,
  };

  if (req.user!.role === UserRole.DEPARTMENT_ADMIN && req.user!.departmentId) {
    filter.departmentId = req.user!.departmentId;
  } else if (req.user!.role === UserRole.VEHICLE_DRIVER && req.user!.employeeId) {
    filter.assignedDriverId = req.user!.employeeId;
  }

  if (req.query.departmentId && req.user!.role === UserRole.SUPER_ADMIN) {
    filter.departmentId = req.query.departmentId;
  }
  if (req.query.category) filter.category = req.query.category;
  if (req.query.status) filter.status = req.query.status;
  if (req.query.search) {
    const q = String(req.query.search);
    filter.$or = [
      { registrationNumber: { $regex: q, $options: 'i' } },
      { manufacturer: { $regex: q, $options: 'i' } },
      { model: { $regex: q, $options: 'i' } },
    ];
  }

  const [items, total] = await Promise.all([
    Vehicle.find(filter)
      .populate('departmentId', 'name code')
      .populate('assignedDriverId', 'name employeeCode phone')
      .populate('assignedGpsDeviceId', 'deviceId imei status lastCommunication protocol')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Vehicle.countDocuments(filter),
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
  requirePermission(Permission.MANAGE_VEHICLES),
  validateBody(createVehicleSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const data = req.body;
    const vehicle = await Vehicle.create({
      ...data,
      organizationId: req.user!.organizationId,
    });

    if (data.assignedDriverId) {
      await VehicleAssignment.create({
        organizationId: req.user!.organizationId,
        vehicleId: vehicle._id,
        driverId: data.assignedDriverId,
        assignedBy: req.user!.id,
      });
    }

    await recordAuditLog({
      organizationId: req.user!.organizationId,
      actor: req.user,
      action: 'CREATE_VEHICLE',
      resource: 'Vehicle',
      resourceId: vehicle._id.toString(),
      changes: { registrationNumber: vehicle.registrationNumber },
      ipAddress: req.ip,
    });

    return sendSuccess(res, vehicle, 201);
  }
);

router.patch(
  '/:id/primary-source',
  requirePermission(Permission.MANAGE_VEHICLES),
  async (req: AuthenticatedRequest, res: Response) => {
    const { primaryTrackingSource } = req.body;
    if (!Object.values(PrimaryTrackingSource).includes(primaryTrackingSource)) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid primaryTrackingSource');
    }
    const vehicle = await Vehicle.findOneAndUpdate(
      { _id: req.params.id, organizationId: req.user!.organizationId, isDeleted: false },
      { primaryTrackingSource },
      { new: true }
    );
    if (!vehicle) return sendError(res, 404, 'NOT_FOUND', 'Vehicle not found');
    return sendSuccess(res, vehicle);
  }
);

router.patch(
  '/:id',
  requirePermission(Permission.MANAGE_VEHICLES),
  async (req: AuthenticatedRequest, res: Response) => {
    const vehicle = await Vehicle.findOneAndUpdate(
      { _id: req.params.id, organizationId: req.user!.organizationId, isDeleted: false },
      { $set: req.body },
      { new: true }
    );
    if (!vehicle) return sendError(res, 404, 'NOT_FOUND', 'Vehicle not found');
    return sendSuccess(res, vehicle);
  }
);

router.get('/:id/maintenance', async (req: AuthenticatedRequest, res: Response) => {
  const records = await VehicleMaintenance.find({
    organizationId: req.user!.organizationId,
    vehicleId: req.params.id,
  })
    .sort({ scheduledDate: -1 })
    .lean();
  return sendSuccess(res, records);
});

router.post('/:id/maintenance', async (req: AuthenticatedRequest, res: Response) => {
  const record = await VehicleMaintenance.create({
    organizationId: req.user!.organizationId,
    vehicleId: req.params.id,
    type: req.body.type || 'ISSUE_REPORT',
    description: req.body.description,
    cost: req.body.cost || 0,
    scheduledDate: req.body.scheduledDate || new Date(),
    status: req.body.status || 'SCHEDULED',
    reportedBy: req.user!.id,
  });
  return sendSuccess(res, record, 201);
});

export default router;

