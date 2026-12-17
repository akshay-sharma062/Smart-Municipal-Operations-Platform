import { Router, Response } from 'express';
import {
  EmergencyStatus,
  EntityType,
  NotificationEventType,
  NotificationPriority,
  Permission,
  sosAlertSchema,
} from '@municipal/shared';
import { Employee, EmergencyAlert, LatestLocation, Notification } from '../../models';
import {
  authenticate,
  AuthenticatedRequest,
  recordAuditLog,
  requirePermission,
} from '../../middleware/auth.middleware';
import { validateBody } from '../../middleware/validate.middleware';
import { sendError, sendSuccess } from '../../utils/apiResponse';
import { emitScopedEvent } from '../../config/socket';

const router = Router();
router.use(authenticate);

router.get('/', async (req: AuthenticatedRequest, res: Response) => {
  const filter: Record<string, unknown> = { organizationId: req.user!.organizationId };
  if (req.query.status) filter.status = req.query.status;
  const alerts = await EmergencyAlert.find(filter)
    .populate('departmentId', 'name code')
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
  return sendSuccess(res, alerts);
});

router.post(
  '/sos',
  requirePermission(Permission.TRIGGER_SOS),
  validateBody(sosAlertSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    let lat = req.body.latitude;
    let lng = req.body.longitude;
    let supervisorId = req.user!.supervisorId;

    if ((lat === undefined || lng === undefined) && req.user!.employeeId) {
      const latest = await LatestLocation.findOne({
        organizationId: req.user!.organizationId,
        entityType: EntityType.EMPLOYEE,
        entityId: req.user!.employeeId,
      }).lean();
      if (latest) {
        lng = latest.location.coordinates[0];
        lat = latest.location.coordinates[1];
      }
    }

    // Fallback to org center if no GPS fix yet
    if (lat === undefined || lng === undefined) {
      lat = 26.9124;
      lng = 75.7873;
    }

    if (!supervisorId && req.user!.employeeId) {
      const emp = await Employee.findById(req.user!.employeeId).lean();
      supervisorId = emp?.supervisorId?.toString();
    }

    const alert = await EmergencyAlert.create({
      organizationId: req.user!.organizationId,
      reporterUserId: req.user!.id,
      reporterEmployeeId: req.user!.employeeId,
      reporterName: req.user!.name,
      departmentId: req.user!.departmentId,
      location: { type: 'Point', coordinates: [lng, lat] },
      message: req.body.message || 'SOS Emergency Triggered',
      status: EmergencyStatus.ACTIVE,
    });

    const notif = await Notification.create({
      organizationId: req.user!.organizationId,
      departmentId: req.user!.departmentId,
      eventType: NotificationEventType.SOS_EMERGENCY,
      priority: NotificationPriority.CRITICAL,
      title: `SOS EMERGENCY: ${req.user!.name}`,
      message: `${req.user!.name} triggered an SOS alert at (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
      metadata: {
        emergencyId: alert._id.toString(),
        latitude: lat,
        longitude: lng,
        reporterEmployeeId: req.user!.employeeId,
      },
    });

    const scope = {
      organizationId: req.user!.organizationId,
      departmentId: req.user!.departmentId,
      supervisorId,
    };
    emitScopedEvent('sos:alert', { alert, latitude: lat, longitude: lng }, scope);
    emitScopedEvent('notification:new', notif, scope);

    return sendSuccess(res, alert, 201);
  }
);

router.patch(
  '/:id/acknowledge',
  requirePermission(Permission.MANAGE_EMERGENCY),
  async (req: AuthenticatedRequest, res: Response) => {
    const alert = await EmergencyAlert.findOneAndUpdate(
      { _id: req.params.id, organizationId: req.user!.organizationId },
      {
        status: EmergencyStatus.ACKNOWLEDGED,
        acknowledgedBy: req.user!.id,
        acknowledgedAt: new Date(),
      },
      { new: true }
    );
    if (!alert) return sendError(res, 404, 'NOT_FOUND', 'Emergency alert not found');

    emitScopedEvent('sos:updated', alert, {
      organizationId: req.user!.organizationId,
      departmentId: alert.departmentId?.toString(),
    });
    return sendSuccess(res, alert);
  }
);

router.patch(
  '/:id/resolve',
  requirePermission(Permission.MANAGE_EMERGENCY),
  async (req: AuthenticatedRequest, res: Response) => {
    const alert = await EmergencyAlert.findOneAndUpdate(
      { _id: req.params.id, organizationId: req.user!.organizationId },
      {
        status: EmergencyStatus.RESOLVED,
        resolvedBy: req.user!.id,
        resolvedAt: new Date(),
        resolutionRemarks: req.body.remarks || 'Resolved by control room',
      },
      { new: true }
    );
    if (!alert) return sendError(res, 404, 'NOT_FOUND', 'Emergency alert not found');

    await recordAuditLog({
      organizationId: req.user!.organizationId,
      actor: req.user,
      action: 'RESOLVE_SOS',
      resource: 'EmergencyAlert',
      resourceId: alert._id.toString(),
      ipAddress: req.ip,
    });

    emitScopedEvent('sos:updated', alert, {
      organizationId: req.user!.organizationId,
      departmentId: alert.departmentId?.toString(),
    });
    return sendSuccess(res, alert);
  }
);

export default router;

