import { Router, Response } from 'express';
import {
  DutyStatus,
  EntityType,
  GpsProtocol,
  GpsSource,
  GpsStatus,
  mobileLocationSchema,
  Permission,
  UserRole,
} from '@municipal/shared';
import { Employee, LatestLocation, LocationHistory, Vehicle } from '../../models';
import { authenticate, AuthenticatedRequest, requirePermission } from '../../middleware/auth.middleware';
import { validateBody } from '../../middleware/validate.middleware';
import { parsePagination, sendError, sendSuccess } from '../../utils/apiResponse';
import { getLiveLocationsFromCache, processNormalizedLocation } from './location.service';

const router = Router();
router.use(authenticate);

// Live map entities (scoped by role/department/supervisor)
router.get('/live', async (req: AuthenticatedRequest, res: Response) => {
  const includeSimulated = req.query.includeSimulated === 'true';
  let locations = await getLiveLocationsFromCache(req.user!.organizationId, includeSimulated);

  if (req.user!.role === UserRole.DEPARTMENT_ADMIN && req.user!.departmentId) {
    locations = locations.filter((l) => l.departmentId === req.user!.departmentId);
  } else if (req.user!.role === UserRole.SUPERVISOR) {
    locations = locations.filter(
      (l) =>
        l.supervisorId === req.user!.supervisorId ||
        (req.user!.departmentId && l.departmentId === req.user!.departmentId)
    );
  } else if (req.user!.role === UserRole.FIELD_WORKER || req.user!.role === UserRole.VEHICLE_DRIVER) {
    locations = locations.filter((l) => l.entityId === req.user!.employeeId);
  }

  // Optional query filters
  if (req.query.entityType) locations = locations.filter((l) => l.entityType === req.query.entityType);
  if (req.query.departmentId) locations = locations.filter((l) => l.departmentId === req.query.departmentId);
  if (req.query.wardId) locations = locations.filter((l) => l.wardId === req.query.wardId);
  if (req.query.supervisorId) locations = locations.filter((l) => l.supervisorId === req.query.supervisorId);
  if (req.query.movementStatus) locations = locations.filter((l) => l.movementStatus === req.query.movementStatus);
  if (req.query.onlineStatus) locations = locations.filter((l) => l.onlineStatus === req.query.onlineStatus);
  if (req.query.gpsStatus) locations = locations.filter((l) => l.gpsStatus === req.query.gpsStatus);

  return sendSuccess(res, locations);
});

// Mobile GPS ingestion from Field Worker or Vehicle Driver
router.post(
  '/mobile',
  requirePermission(Permission.SUBMIT_OWN_LOCATION),
  validateBody(mobileLocationSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    if (!req.user!.employeeId) {
      return sendError(res, 400, 'NO_EMPLOYEE_PROFILE', 'Employee profile required');
    }

    const emp = await Employee.findOne({
      _id: req.user!.employeeId,
      organizationId: req.user!.organizationId,
    }).lean();

    if (!emp || emp.dutyStatus === DutyStatus.OFF_DUTY) {
      return sendError(res, 403, 'DUTY_NOT_STARTED', 'Tracking is only allowed during active duty');
    }

    if (!emp.trackingConsent?.granted) {
      return sendError(res, 403, 'CONSENT_REQUIRED', 'Explicit tracking consent is required');
    }

    const { latitude, longitude, accuracy, speed, heading, timestamp, tripId } = req.body;
    const nowIso = new Date().toISOString();

    const result = await processNormalizedLocation(
      {
        organizationId: req.user!.organizationId,
        deviceId: `mobile-${req.user!.employeeId}`,
        employeeId: req.user!.employeeId,
        entityType: EntityType.EMPLOYEE,
        entityId: req.user!.employeeId,
        latitude,
        longitude,
        speed: speed ?? 0,
        heading: heading ?? 0,
        accuracy,
        timestamp: timestamp || nowIso,
        receivedAt: nowIso,
        protocol: GpsProtocol.HTTP_WEBHOOK,
        source:
          req.user!.role === UserRole.VEHICLE_DRIVER
            ? GpsSource.DRIVER_MOBILE_GPS
            : GpsSource.EMPLOYEE_MOBILE_GPS,
        isSimulated: false,
      },
      { tripId }
    );

    if (!result.accepted) {
      return sendError(res, 400, result.reason || 'LOCATION_REJECTED', 'Location packet rejected');
    }

    // If driver is assigned to a vehicle, also feed vehicle mobile GPS stream
    if (req.user!.role === UserRole.VEHICLE_DRIVER) {
      const assignedVehicle = await Vehicle.findOne({
        organizationId: req.user!.organizationId,
        assignedDriverId: req.user!.employeeId,
        isDeleted: false,
      }).lean();

      if (assignedVehicle) {
        await processNormalizedLocation(
          {
            organizationId: req.user!.organizationId,
            deviceId: `driver-mobile-${req.user!.employeeId}`,
            vehicleId: assignedVehicle._id.toString(),
            entityType: EntityType.VEHICLE,
            entityId: assignedVehicle._id.toString(),
            latitude,
            longitude,
            speed: speed ?? 0,
            heading: heading ?? 0,
            accuracy,
            timestamp: timestamp || nowIso,
            receivedAt: nowIso,
            protocol: GpsProtocol.HTTP_WEBHOOK,
            source: GpsSource.DRIVER_MOBILE_GPS,
            isSimulated: false,
          },
          { tripId }
        );
      }
    }

    return sendSuccess(res, result.latestLocation);
  }
);

// Report GPS permission denied / unavailable status without coordinates
router.post('/status', async (req: AuthenticatedRequest, res: Response) => {
  if (!req.user?.employeeId) return sendSuccess(res, { ok: true });
  const { gpsStatus } = req.body;
  if (Object.values(GpsStatus).includes(gpsStatus)) {
    await LatestLocation.findOneAndUpdate(
      {
        organizationId: req.user.organizationId,
        entityType: EntityType.EMPLOYEE,
        entityId: req.user.employeeId,
      },
      { $set: { gpsStatus, receivedAt: new Date() } }
    );
  }
  return sendSuccess(res, { ok: true });
});

// Location History (strict RBAC)
router.get('/history/:entityType/:entityId', async (req: AuthenticatedRequest, res: Response) => {
  const { entityType, entityId } = req.params;
  if (entityType !== EntityType.EMPLOYEE && entityType !== EntityType.VEHICLE) {
    return sendError(res, 400, 'INVALID_ENTITY_TYPE', 'entityType must be EMPLOYEE or VEHICLE');
  }

  // Enforce RBAC
  if (req.user!.role === UserRole.FIELD_WORKER || req.user!.role === UserRole.VEHICLE_DRIVER) {
    if (entityType !== EntityType.EMPLOYEE || entityId !== req.user!.employeeId) {
      return sendError(res, 403, 'FORBIDDEN', 'Cannot access another entity location history');
    }
  } else if (req.user!.role === UserRole.DEPARTMENT_ADMIN) {
    if (entityType === EntityType.EMPLOYEE) {
      const emp = await Employee.findById(entityId).lean();
      if (!emp || emp.departmentId.toString() !== req.user!.departmentId) {
        return sendError(res, 403, 'FORBIDDEN', 'Cannot access outside your department');
      }
    } else {
      const veh = await Vehicle.findById(entityId).lean();
      if (!veh || veh.departmentId.toString() !== req.user!.departmentId) {
        return sendError(res, 403, 'FORBIDDEN', 'Cannot access outside your department');
      }
    }
  } else if (req.user!.role === UserRole.SUPERVISOR) {
    if (entityType === EntityType.EMPLOYEE) {
      const emp = await Employee.findById(entityId).lean();
      if (
        !emp ||
        (emp.supervisorId?.toString() !== req.user!.supervisorId &&
          emp.departmentId.toString() !== req.user!.departmentId)
      ) {
        return sendError(res, 403, 'FORBIDDEN', 'Cannot access unassigned employee history');
      }
    }
  }

  const { page, limit, skip } = parsePagination(req.query);
  const filter: Record<string, unknown> = {
    organizationId: req.user!.organizationId,
    entityType,
    entityId,
  };
  if (req.query.from || req.query.to) {
    const ts: Record<string, Date> = {};
    if (req.query.from) ts.$gte = new Date(String(req.query.from));
    if (req.query.to) ts.$lte = new Date(String(req.query.to));
    filter.timestamp = ts;
  }

  const [items, total] = await Promise.all([
    LocationHistory.find(filter).sort({ timestamp: -1 }).skip(skip).limit(limit).lean(),
    LocationHistory.countDocuments(filter),
  ]);

  return sendSuccess(res, items, 200, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  });
});

export default router;

