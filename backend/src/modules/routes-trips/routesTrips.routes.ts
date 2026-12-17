import { Router, Response } from 'express';
import { Permission, TripStatus, UserRole, haversineDistanceMeters } from '@municipal/shared';
import { Route, Trip, Vehicle } from '../../models';
import { authenticate, AuthenticatedRequest, requirePermission } from '../../middleware/auth.middleware';
import { parsePagination, sendError, sendSuccess } from '../../utils/apiResponse';

const router = Router();
router.use(authenticate);

// Routes
router.get('/routes', async (req: AuthenticatedRequest, res: Response) => {
  const filter: Record<string, unknown> = { organizationId: req.user!.organizationId };
  if (req.query.departmentId) filter.departmentId = req.query.departmentId;
  const routes = await Route.find(filter)
    .populate('departmentId', 'name code')
    .populate('wardId', 'name wardNumber')
    .populate('assignedVehicleId', 'registrationNumber category')
    .lean();
  return sendSuccess(res, routes);
});

router.post(
  '/routes',
  requirePermission(Permission.MANAGE_ROUTES),
  async (req: AuthenticatedRequest, res: Response) => {
    const stops = (req.body.stops || []) as Array<{
      name: string;
      latitude: number;
      longitude: number;
      order: number;
    }>;

    let estimatedDistanceKm = 0;
    for (let i = 1; i < stops.length; i++) {
      estimatedDistanceKm +=
        haversineDistanceMeters(
          stops[i - 1].latitude,
          stops[i - 1].longitude,
          stops[i].latitude,
          stops[i].longitude
        ) / 1000;
    }

    const polyline =
      stops.length >= 2
        ? { type: 'LineString' as const, coordinates: stops.map((s) => [s.longitude, s.latitude]) }
        : undefined;

    const route = await Route.create({
      organizationId: req.user!.organizationId,
      name: req.body.name,
      departmentId: req.body.departmentId,
      wardId: req.body.wardId,
      assignedVehicleId: req.body.assignedVehicleId,
      assignedWorkers: req.body.assignedWorkers || [],
      stops,
      polyline,
      estimatedDistanceKm: Number(estimatedDistanceKm.toFixed(2)),
      deviationThresholdMeters: req.body.deviationThresholdMeters || 150,
    });

    return sendSuccess(res, route, 201);
  }
);

// Trips
router.get('/trips', async (req: AuthenticatedRequest, res: Response) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter: Record<string, unknown> = { organizationId: req.user!.organizationId };
  if (req.user!.role === UserRole.VEHICLE_DRIVER && req.user!.employeeId) {
    filter.driverId = req.user!.employeeId;
  }
  if (req.query.vehicleId) filter.vehicleId = req.query.vehicleId;
  if (req.query.status) filter.status = req.query.status;

  const [items, total] = await Promise.all([
    Trip.find(filter)
      .populate('vehicleId', 'registrationNumber category')
      .populate('driverId', 'name employeeCode')
      .populate('routeId', 'name estimatedDistanceKm')
      .sort({ startTime: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Trip.countDocuments(filter),
  ]);

  return sendSuccess(res, items, 200, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  });
});

router.post('/trips/start', async (req: AuthenticatedRequest, res: Response) => {
  let vehicleId = req.body.vehicleId;
  const driverId = req.user!.employeeId || req.body.driverId;

  if (!vehicleId && driverId) {
    const veh = await Vehicle.findOne({
      organizationId: req.user!.organizationId,
      assignedDriverId: driverId,
      isDeleted: false,
    }).lean();
    if (veh) vehicleId = veh._id.toString();
  }

  if (!vehicleId || !driverId) {
    return sendError(res, 400, 'VEHICLE_AND_DRIVER_REQUIRED', 'Vehicle and driver are required');
  }

  const trip = await Trip.create({
    organizationId: req.user!.organizationId,
    vehicleId,
    driverId,
    routeId: req.body.routeId,
    status: TripStatus.IN_PROGRESS,
    startTime: new Date(),
    startLocation:
      typeof req.body.latitude === 'number' && typeof req.body.longitude === 'number'
        ? { type: 'Point', coordinates: [req.body.longitude, req.body.latitude] }
        : undefined,
  });

  return sendSuccess(res, trip, 201);
});

router.post('/trips/:id/end', async (req: AuthenticatedRequest, res: Response) => {
  const trip = await Trip.findOne({
    _id: req.params.id,
    organizationId: req.user!.organizationId,
  });
  if (!trip) return sendError(res, 404, 'NOT_FOUND', 'Trip not found');

  trip.status = TripStatus.COMPLETED;
  trip.endTime = new Date();
  if (typeof req.body?.latitude === 'number' && typeof req.body?.longitude === 'number') {
    trip.endLocation = { type: 'Point', coordinates: [req.body.longitude, req.body.latitude] };
  }
  if (req.body?.notes) trip.notes = req.body.notes;
  await trip.save();

  return sendSuccess(res, trip);
});

export default router;

