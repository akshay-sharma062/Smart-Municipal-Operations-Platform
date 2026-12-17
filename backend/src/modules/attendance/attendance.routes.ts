import { Router, Response } from 'express';
import {
  AttendanceStatus,
  DutyStatus,
  EntityType,
  GpsStatus,
  Permission,
  UserRole,
  isValidCoordinate,
} from '@municipal/shared';
import {
  Attendance,
  AttendanceEvent,
  Employee,
  LatestLocation,
} from '../../models';
import {
  authenticate,
  AuthenticatedRequest,
  recordAuditLog,
  requirePermission,
} from '../../middleware/auth.middleware';
import { parsePagination, sendError, sendSuccess } from '../../utils/apiResponse';
import { getRedis } from '../../config/redis';

const router = Router();
router.use(authenticate);

function getTodayDateString(tz = 'Asia/Kolkata'): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

// List attendance records
router.get('/', async (req: AuthenticatedRequest, res: Response) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter: Record<string, unknown> = { organizationId: req.user!.organizationId };

  if (req.user!.role === UserRole.FIELD_WORKER || req.user!.role === UserRole.VEHICLE_DRIVER) {
    filter.employeeId = req.user!.employeeId;
  } else if (req.user!.role === UserRole.DEPARTMENT_ADMIN && req.user!.departmentId) {
    filter.departmentId = req.user!.departmentId;
  }

  if (req.query.date) filter.date = req.query.date;
  if (req.query.employeeId && req.user!.role !== UserRole.FIELD_WORKER) {
    filter.employeeId = req.query.employeeId;
  }
  if (req.query.departmentId && req.user!.role === UserRole.SUPER_ADMIN) {
    filter.departmentId = req.query.departmentId;
  }

  const [items, total] = await Promise.all([
    Attendance.find(filter)
      .populate('employeeId', 'name employeeCode designation')
      .populate('departmentId', 'name code')
      .sort({ date: -1, checkInTime: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Attendance.countDocuments(filter),
  ]);

  return sendSuccess(res, items, 200, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  });
});

// Check In (Start Duty)
router.post(
  '/check-in',
  requirePermission(Permission.MARK_OWN_ATTENDANCE),
  async (req: AuthenticatedRequest, res: Response) => {
    if (!req.user!.employeeId) {
      return sendError(res, 400, 'NO_EMPLOYEE_PROFILE', 'Employee profile required');
    }

    const { latitude, longitude, consentGranted } = req.body;
    const emp = await Employee.findOne({
      _id: req.user!.employeeId,
      organizationId: req.user!.organizationId,
    });
    if (!emp) return sendError(res, 404, 'NOT_FOUND', 'Employee not found');

    if (consentGranted) {
      emp.trackingConsent = {
        granted: true,
        grantedAt: new Date(),
        browserLimitationAcknowledged: true,
      };
    }

    if (!emp.trackingConsent?.granted) {
      return sendError(
        res,
        403,
        'CONSENT_REQUIRED',
        'Explicit GPS tracking consent must be granted before starting duty'
      );
    }

    const today = getTodayDateString();
    const now = new Date();
    const hasValidGeo =
      typeof latitude === 'number' &&
      typeof longitude === 'number' &&
      isValidCoordinate(latitude, longitude);

    let attendance = await Attendance.findOne({
      organizationId: req.user!.organizationId,
      employeeId: emp._id,
      date: today,
    });

    if (!attendance) {
      // Late arrival check: after 09:30 IST
      const istHour = parseInt(
        new Intl.DateTimeFormat('en-US', {
          timeZone: 'Asia/Kolkata',
          hour: '2-digit',
          hour12: false,
        }).format(now),
        10
      );
      const istMin = parseInt(
        new Intl.DateTimeFormat('en-US', {
          timeZone: 'Asia/Kolkata',
          minute: '2-digit',
        }).format(now),
        10
      );
      const isLate = istHour > 9 || (istHour === 9 && istMin > 30);

      attendance = await Attendance.create({
        organizationId: req.user!.organizationId,
        employeeId: emp._id,
        departmentId: emp.departmentId,
        date: today,
        checkInTime: now,
        checkInLocation: hasValidGeo ? { type: 'Point', coordinates: [longitude, latitude] } : undefined,
        lateArrival: isLate,
        status: isLate ? AttendanceStatus.LATE : AttendanceStatus.PRESENT,
      });
    } else if (!attendance.checkInTime) {
      attendance.checkInTime = now;
      if (hasValidGeo) {
        attendance.checkInLocation = { type: 'Point', coordinates: [longitude, latitude] };
      }
      await attendance.save();
    }

    emp.dutyStatus = DutyStatus.ON_DUTY;
    emp.dutyStartTime = now;
    await emp.save();

    await AttendanceEvent.create({
      organizationId: req.user!.organizationId,
      attendanceId: attendance._id,
      employeeId: emp._id,
      eventType: 'CHECK_IN',
      location: hasValidGeo ? { type: 'Point', coordinates: [longitude, latitude] } : undefined,
      timestamp: now,
      actorId: req.user!.id,
    });

    return sendSuccess(res, { attendance, dutyStatus: emp.dutyStatus }, 201);
  }
);

// Check Out (End Duty & Stop Tracking)
router.post(
  '/check-out',
  requirePermission(Permission.MARK_OWN_ATTENDANCE),
  async (req: AuthenticatedRequest, res: Response) => {
    if (!req.user!.employeeId) {
      return sendError(res, 400, 'NO_EMPLOYEE_PROFILE', 'Employee profile required');
    }

    const { latitude, longitude } = req.body || {};
    const emp = await Employee.findOne({
      _id: req.user!.employeeId,
      organizationId: req.user!.organizationId,
    });
    if (!emp) return sendError(res, 404, 'NOT_FOUND', 'Employee not found');

    const today = getTodayDateString();
    const now = new Date();
    const hasValidGeo =
      typeof latitude === 'number' &&
      typeof longitude === 'number' &&
      isValidCoordinate(latitude, longitude);

    const attendance = await Attendance.findOne({
      organizationId: req.user!.organizationId,
      employeeId: emp._id,
      date: today,
    });

    if (attendance) {
      attendance.checkOutTime = now;
      if (hasValidGeo) {
        attendance.checkOutLocation = { type: 'Point', coordinates: [longitude, latitude] };
      }
      if (attendance.checkInTime) {
        const diffMs = now.getTime() - attendance.checkInTime.getTime();
        const breakMins = attendance.breaks.reduce((acc, b) => acc + (b.durationMinutes || 0), 0);
        attendance.workingMinutes = Math.max(0, Math.round(diffMs / 60000) - breakMins);
      }
      await attendance.save();

      await AttendanceEvent.create({
        organizationId: req.user!.organizationId,
        attendanceId: attendance._id,
        employeeId: emp._id,
        eventType: 'CHECK_OUT',
        location: hasValidGeo ? { type: 'Point', coordinates: [longitude, latitude] } : undefined,
        timestamp: now,
        actorId: req.user!.id,
      });
    }

    emp.dutyStatus = DutyStatus.OFF_DUTY;
    await emp.save();

    // Update LatestLocation dutyStatus to OFF_DUTY
    await LatestLocation.findOneAndUpdate(
      {
        organizationId: req.user!.organizationId,
        entityType: EntityType.EMPLOYEE,
        entityId: emp._id,
      },
      { $set: { dutyStatus: DutyStatus.OFF_DUTY, gpsStatus: GpsStatus.UNAVAILABLE } }
    );
    const redis = getRedis();
    const cached = await redis.hget(
      `live_loc:${req.user!.organizationId}`,
      `${EntityType.EMPLOYEE}:${emp._id}`
    );
    if (cached) {
      const parsed = JSON.parse(cached);
      parsed.dutyStatus = DutyStatus.OFF_DUTY;
      parsed.gpsStatus = GpsStatus.UNAVAILABLE;
      await redis.hset(
        `live_loc:${req.user!.organizationId}`,
        `${EntityType.EMPLOYEE}:${emp._id}`,
        JSON.stringify(parsed)
      );
    }

    return sendSuccess(res, { attendance, dutyStatus: emp.dutyStatus });
  }
);

// Correction Request & Approval
router.post('/:id/correction', async (req: AuthenticatedRequest, res: Response) => {
  const attendance = await Attendance.findOne({
    _id: req.params.id,
    organizationId: req.user!.organizationId,
  });
  if (!attendance) return sendError(res, 404, 'NOT_FOUND', 'Attendance record not found');

  attendance.correctionRequest = {
    requestedBy: req.user!.id as never,
    requestedCheckIn: req.body.requestedCheckIn ? new Date(req.body.requestedCheckIn) : undefined,
    requestedCheckOut: req.body.requestedCheckOut ? new Date(req.body.requestedCheckOut) : undefined,
    reason: req.body.reason || 'Manual correction requested',
    status: 'PENDING',
  };
  await attendance.save();

  await AttendanceEvent.create({
    organizationId: req.user!.organizationId,
    attendanceId: attendance._id,
    employeeId: attendance.employeeId,
    eventType: 'CORRECTION_REQUESTED',
    actorId: req.user!.id,
    notes: req.body.reason,
  });

  return sendSuccess(res, attendance);
});

router.patch(
  '/:id/correction/approve',
  requirePermission(Permission.APPROVE_ATTENDANCE),
  async (req: AuthenticatedRequest, res: Response) => {
    const { approved, remarks } = req.body;
    const attendance = await Attendance.findOne({
      _id: req.params.id,
      organizationId: req.user!.organizationId,
    });
    if (!attendance || !attendance.correctionRequest) {
      return sendError(res, 404, 'NOT_FOUND', 'Correction request not found');
    }

    attendance.correctionRequest.status = approved ? 'APPROVED' : 'REJECTED';
    attendance.correctionRequest.reviewedBy = req.user!.id as never;
    attendance.correctionRequest.reviewedAt = new Date();
    attendance.correctionRequest.remarks = remarks;

    if (approved) {
      if (attendance.correctionRequest.requestedCheckIn) {
        attendance.checkInTime = attendance.correctionRequest.requestedCheckIn;
      }
      if (attendance.correctionRequest.requestedCheckOut) {
        attendance.checkOutTime = attendance.correctionRequest.requestedCheckOut;
      }
    }
    await attendance.save();

    await AttendanceEvent.create({
      organizationId: req.user!.organizationId,
      attendanceId: attendance._id,
      employeeId: attendance.employeeId,
      eventType: approved ? 'CORRECTION_APPROVED' : 'CORRECTION_REJECTED',
      actorId: req.user!.id,
      notes: remarks,
    });

    await recordAuditLog({
      organizationId: req.user!.organizationId,
      actor: req.user,
      action: approved ? 'APPROVE_ATTENDANCE_CORRECTION' : 'REJECT_ATTENDANCE_CORRECTION',
      resource: 'Attendance',
      resourceId: attendance._id.toString(),
      ipAddress: req.ip,
    });

    return sendSuccess(res, attendance);
  }
);

router.get('/:id/events', async (req: AuthenticatedRequest, res: Response) => {
  const events = await AttendanceEvent.find({
    organizationId: req.user!.organizationId,
    attendanceId: req.params.id,
  })
    .sort({ timestamp: -1 })
    .lean();
  return sendSuccess(res, events);
});

export default router;

