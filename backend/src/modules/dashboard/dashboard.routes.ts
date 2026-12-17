import { Router, Response } from 'express';
import {
  DutyStatus,
  EmergencyStatus,
  EntityType,
  GpsStatus,
  MovementStatus,
  OnlineStatus,
  TaskStatus,
  TripStatus,
  UserRole,
  VehicleStatus,
} from '@municipal/shared';
import {
  EmergencyAlert,
  Employee,
  LatestLocation,
  Task,
  Trip,
  Vehicle,
} from '../../models';
import { authenticate, AuthenticatedRequest } from '../../middleware/auth.middleware';
import { sendSuccess } from '../../utils/apiResponse';

const router = Router();
router.use(authenticate);

router.get('/summary', async (req: AuthenticatedRequest, res: Response) => {
  const orgId = req.user!.organizationId;
  const includeSimulated = req.query.includeSimulated === 'true';

  const empFilter: Record<string, unknown> = { organizationId: orgId, isDeleted: false };
  const vehFilter: Record<string, unknown> = { organizationId: orgId, isDeleted: false };
  const taskFilter: Record<string, unknown> = { organizationId: orgId, isDeleted: false };
  const locFilter: Record<string, unknown> = {
    organizationId: orgId,
    ...(includeSimulated ? {} : { isSimulated: false }),
  };

  if (req.user!.role === UserRole.DEPARTMENT_ADMIN && req.user!.departmentId) {
    empFilter.departmentId = req.user!.departmentId;
    vehFilter.departmentId = req.user!.departmentId;
    taskFilter.departmentId = req.user!.departmentId;
    locFilter.departmentId = req.user!.departmentId;
  } else if (req.user!.role === UserRole.SUPERVISOR && req.user!.supervisorId) {
    empFilter.supervisorId = req.user!.supervisorId;
    locFilter.supervisorId = req.user!.supervisorId;
  }

  if (req.query.departmentId && req.user!.role === UserRole.SUPER_ADMIN) {
    empFilter.departmentId = req.query.departmentId;
    vehFilter.departmentId = req.query.departmentId;
    taskFilter.departmentId = req.query.departmentId;
    locFilter.departmentId = req.query.departmentId;
  }
  if (req.query.wardId) {
    empFilter.wardId = req.query.wardId;
    taskFilter.wardId = req.query.wardId;
    locFilter.wardId = req.query.wardId;
  }
  if (req.query.supervisorId) {
    empFilter.supervisorId = req.query.supervisorId;
    locFilter.supervisorId = req.query.supervisorId;
  }

  const now = new Date();
  const startOfDay = req.query.date
    ? new Date(`${req.query.date}T00:00:00.000Z`)
    : new Date(new Date().setUTCHours(0, 0, 0, 0));

  const [
    totalEmployees,
    activeEmployees,
    onDutyEmployees,
    empLocations,
    totalVehicles,
    activeVehicles,
    maintenanceVehicles,
    vehLocations,
    tasksToday,
    tasksInProgress,
    tasksCompleted,
    overdueTasks,
    emergencyAlerts,
    activeTrips,
  ] = await Promise.all([
    Employee.countDocuments(empFilter),
    Employee.countDocuments({ ...empFilter, isActive: true }),
    Employee.countDocuments({ ...empFilter, dutyStatus: DutyStatus.ON_DUTY }),
    LatestLocation.find({ ...locFilter, entityType: EntityType.EMPLOYEE }).lean(),
    Vehicle.countDocuments(vehFilter),
    Vehicle.countDocuments({ ...vehFilter, status: VehicleStatus.ACTIVE }),
    Vehicle.countDocuments({ ...vehFilter, status: VehicleStatus.MAINTENANCE }),
    LatestLocation.find({ ...locFilter, entityType: EntityType.VEHICLE }).lean(),
    Task.countDocuments({ ...taskFilter, createdAt: { $gte: startOfDay } }),
    Task.countDocuments({ ...taskFilter, status: TaskStatus.IN_PROGRESS }),
    Task.countDocuments({
      ...taskFilter,
      status: { $in: [TaskStatus.COMPLETED, TaskStatus.VERIFIED] },
    }),
    Task.countDocuments({
      ...taskFilter,
      deadline: { $lt: now },
      status: { $nin: [TaskStatus.COMPLETED, TaskStatus.VERIFIED] },
    }),
    EmergencyAlert.countDocuments({
      organizationId: orgId,
      status: { $ne: EmergencyStatus.RESOLVED },
    }),
    Trip.countDocuments({ organizationId: orgId, status: TripStatus.IN_PROGRESS }),
  ]);

  const empOffline = empLocations.filter((l) => l.onlineStatus === OnlineStatus.OFFLINE).length;
  const empPermissionDenied = empLocations.filter(
    (l) => l.gpsStatus === GpsStatus.PERMISSION_DENIED
  ).length;
  const empStaleGps = empLocations.filter((l) => l.gpsStatus === GpsStatus.STALE).length;

  const vehMoving = vehLocations.filter((l) => l.movementStatus === MovementStatus.MOVING).length;
  const vehIdle = vehLocations.filter((l) => l.movementStatus === MovementStatus.IDLE).length;
  const vehOffline = vehLocations.filter((l) => l.onlineStatus === OnlineStatus.OFFLINE).length;

  return sendSuccess(res, {
    employees: {
      total: totalEmployees,
      active: activeEmployees,
      onDuty: onDutyEmployees,
      offline: empOffline,
      gpsPermissionDenied: empPermissionDenied,
      staleGps: empStaleGps,
    },
    vehicles: {
      total: totalVehicles,
      active: activeVehicles,
      moving: vehMoving,
      idle: vehIdle,
      offline: vehOffline,
      underMaintenance: maintenanceVehicles,
    },
    operations: {
      tasksAssignedToday: tasksToday,
      tasksInProgress,
      tasksCompleted,
      overdueTasks,
      emergencyAlerts,
      activeTrips,
    },
  });
});

export default router;

