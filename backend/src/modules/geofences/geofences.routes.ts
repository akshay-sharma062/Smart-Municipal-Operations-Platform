import { Router, Response } from 'express';
import { createGeofenceSchema, GeofenceType, Permission } from '@municipal/shared';
import { Geofence } from '../../models';
import { authenticate, AuthenticatedRequest, requirePermission } from '../../middleware/auth.middleware';
import { validateBody } from '../../middleware/validate.middleware';
import { sendError, sendSuccess } from '../../utils/apiResponse';

const router = Router();
router.use(authenticate);

router.get('/', async (req: AuthenticatedRequest, res: Response) => {
  const geofences = await Geofence.find({
    organizationId: req.user!.organizationId,
  })
    .populate('departmentId', 'name code')
    .sort({ createdAt: -1 })
    .lean();
  return sendSuccess(res, geofences);
});

router.post(
  '/',
  requirePermission(Permission.MANAGE_GEOFENCES),
  validateBody(createGeofenceSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const data = req.body;
    let geometry: { type: 'Polygon'; coordinates: number[][][] } | undefined;
    let center: { type: 'Point'; coordinates: [number, number] } | undefined;

    if (data.type === GeofenceType.POLYGON) {
      if (!data.coordinates || data.coordinates.length < 3) {
        return sendError(res, 400, 'VALIDATION_ERROR', 'Polygon requires at least 3 points');
      }
      const ring = [...data.coordinates];
      const first = ring[0];
      const last = ring[ring.length - 1];
      if (first[0] !== last[0] || first[1] !== last[1]) {
        ring.push(first);
      }
      geometry = { type: 'Polygon', coordinates: [ring] };
    } else if (data.type === GeofenceType.CIRCLE) {
      if (!data.center || !data.radiusMeters) {
        return sendError(res, 400, 'VALIDATION_ERROR', 'Circle requires center and radiusMeters');
      }
      center = { type: 'Point', coordinates: data.center };
    }

    const geofence = await Geofence.create({
      organizationId: req.user!.organizationId,
      name: data.name,
      type: data.type,
      geometry,
      center,
      radiusMeters: data.radiusMeters,
      toleranceMeters: data.toleranceMeters,
      departmentId: data.departmentId,
      assignedWorkers: data.assignedWorkers,
      assignedVehicles: data.assignedVehicles,
      alertOnEntry: data.alertOnEntry,
      alertOnExit: data.alertOnExit,
    });

    return sendSuccess(res, geofence, 201);
  }
);

router.delete(
  '/:id',
  requirePermission(Permission.MANAGE_GEOFENCES),
  async (req: AuthenticatedRequest, res: Response) => {
    await Geofence.findOneAndDelete({
      _id: req.params.id,
      organizationId: req.user!.organizationId,
    });
    return sendSuccess(res, { deleted: true });
  }
);

export default router;

