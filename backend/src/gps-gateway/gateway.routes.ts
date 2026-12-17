import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { EntityType, GpsProtocol, GpsSource, Permission } from '@municipal/shared';
import { GPSDevice, GPSDeviceEvent } from '../models';
import { GenericVendorAdapter } from './generic.adapter';
import { processNormalizedLocation } from '../modules/locations/location.service';
import { authenticate, AuthenticatedRequest, requirePermission } from '../middleware/auth.middleware';
import { sendError, sendSuccess } from '../utils/apiResponse';

const router = Router();

const adapters: Record<string, GenericVendorAdapter> = {
  'generic-json': new GenericVendorAdapter('generic-json', GpsProtocol.HTTP_WEBHOOK),
  'traccar-osmand': new GenericVendorAdapter('traccar-osmand', GpsProtocol.HTTP_WEBHOOK),
  'teltonika-http': new GenericVendorAdapter('teltonika-http', GpsProtocol.HTTP_WEBHOOK),
  'concox-http': new GenericVendorAdapter('concox-http', GpsProtocol.HTTP_WEBHOOK),
};

// Hardware GPS Webhook Ingestion (authenticated via x-device-api-key)
router.post('/webhook/:vendor', async (req: Request, res: Response) => {
  const vendor = String(req.params.vendor);
  const adapter = adapters[vendor] || adapters['generic-json'];

  const apiKey = req.headers['x-device-api-key'] as string | undefined;
  const { imei, deviceId } = req.body || {};

  if (!apiKey) {
    return sendError(res, 401, 'MISSING_DEVICE_KEY', 'x-device-api-key header is required');
  }

  const keyHash = crypto.createHash('sha256').update(apiKey).digest('hex');
  const query: Record<string, unknown> = { apiKeyHash: keyHash, isDeleted: false };
  if (imei) query.imei = imei;
  else if (deviceId) query.deviceId = deviceId;

  const device = await GPSDevice.findOne(query);
  if (!device) {
    return sendError(res, 401, 'INVALID_DEVICE_CREDENTIALS', 'GPS device authentication failed');
  }

  try {
    const normalized = adapter.parse(req.body, device);
    const result = await processNormalizedLocation(normalized);

    if (!result.accepted) {
      await GPSDeviceEvent.create({
        organizationId: device.organizationId,
        gpsDeviceId: device._id,
        eventType: 'PACKET_REJECTED',
        message: `Packet rejected: ${result.reason}`,
        payload: req.body,
      });
      return sendError(res, 400, result.reason || 'PACKET_REJECTED', 'Packet rejected');
    }

    return sendSuccess(res, {
      accepted: true,
      source: normalized.source,
      latestLocation: result.latestLocation,
    });
  } catch (err) {
    return sendError(
      res,
      400,
      'ADAPTER_PARSE_ERROR',
      err instanceof Error ? err.message : 'Failed to parse vendor payload'
    );
  }
});

// Admin Hardware Simulator Endpoint (clearly tagged isSimulated or hardware test)
router.post(
  '/simulate',
  authenticate,
  requirePermission(Permission.MANAGE_GPS_DEVICES),
  async (req: AuthenticatedRequest, res: Response) => {
    const {
      deviceId,
      latitude,
      longitude,
      speed = 25,
      heading = 90,
      ignition = true,
      timestamp,
      source = GpsSource.HARDWARE_GPS,
      isSimulated = true,
    } = req.body;

    const device = await GPSDevice.findOne({
      organizationId: req.user!.organizationId,
      $or: [{ deviceId }, { _id: deviceId.match(/^[0-9a-fA-F]{24}$/) ? deviceId : undefined }],
      isDeleted: false,
    });

    if (!device || !device.assignedVehicleId) {
      return sendError(res, 404, 'DEVICE_NOT_ASSIGNED', 'GPS device not found or not assigned to vehicle');
    }

    const nowIso = new Date().toISOString();
    const result = await processNormalizedLocation({
      organizationId: req.user!.organizationId,
      deviceId: device.deviceId,
      imei: device.imei,
      vehicleId: device.assignedVehicleId.toString(),
      entityType: EntityType.VEHICLE,
      entityId: device.assignedVehicleId.toString(),
      latitude: Number(latitude),
      longitude: Number(longitude),
      speed: Number(speed),
      heading: Number(heading),
      ignition: Boolean(ignition),
      timestamp: timestamp || nowIso,
      receivedAt: nowIso,
      protocol: GpsProtocol.SIMULATOR,
      source,
      isSimulated: Boolean(isSimulated),
    });

    if (!result.accepted) {
      return sendError(res, 400, result.reason || 'SIMULATION_REJECTED', 'Simulated packet rejected');
    }

    return sendSuccess(res, result.latestLocation);
  }
);

export default router;
