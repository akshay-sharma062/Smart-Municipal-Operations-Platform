import { Router, Response } from 'express';
import {
  createTaskSchema,
  NotificationEventType,
  NotificationPriority,
  Permission,
  TaskStatus,
  updateTaskStatusSchema,
  UserRole,
} from '@municipal/shared';
import { Notification, Task, TaskAttachment, TaskUpdate } from '../../models';
import {
  authenticate,
  AuthenticatedRequest,
  recordAuditLog,
  requirePermission,
} from '../../middleware/auth.middleware';
import { validateBody } from '../../middleware/validate.middleware';
import { uploadTaskPhoto } from '../../middleware/upload.middleware';
import { parsePagination, sendError, sendSuccess } from '../../utils/apiResponse';
import { emitScopedEvent } from '../../config/socket';

const router = Router();
router.use(authenticate);

router.get('/', async (req: AuthenticatedRequest, res: Response) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter: Record<string, unknown> = {
    organizationId: req.user!.organizationId,
    isDeleted: false,
  };

  if (req.user!.role === UserRole.FIELD_WORKER || req.user!.role === UserRole.VEHICLE_DRIVER) {
    filter.assignedWorkers = req.user!.employeeId;
  } else if (req.user!.role === UserRole.DEPARTMENT_ADMIN && req.user!.departmentId) {
    filter.departmentId = req.user!.departmentId;
  }

  if (req.query.status) filter.status = req.query.status;
  if (req.query.priority) filter.priority = req.query.priority;
  if (req.query.departmentId && req.user!.role === UserRole.SUPER_ADMIN) {
    filter.departmentId = req.query.departmentId;
  }
  if (req.query.wardId) filter.wardId = req.query.wardId;

  const [items, total] = await Promise.all([
    Task.find(filter)
      .populate('departmentId', 'name code')
      .populate('wardId', 'name wardNumber')
      .populate('assignedWorkers', 'name employeeCode')
      .populate('assignedVehicleId', 'registrationNumber category')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Task.countDocuments(filter),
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
  requirePermission(Permission.CREATE_TASKS),
  validateBody(createTaskSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const data = req.body;
    const taskCode = `TSK-${Date.now().toString().slice(-6)}`;

    const task = await Task.create({
      organizationId: req.user!.organizationId,
      taskCode,
      title: data.title,
      description: data.description,
      departmentId: data.departmentId,
      wardId: data.wardId,
      assignedTeamId: data.assignedTeamId,
      assignedWorkers: data.assignedWorkers,
      assignedVehicleId: data.assignedVehicleId,
      createdBy: req.user!.id,
      priority: data.priority,
      workLocation: data.workLocation,
      location: { type: 'Point', coordinates: [data.longitude, data.latitude] },
      deadline: new Date(data.deadline),
      instructions: data.instructions,
      status: TaskStatus.ASSIGNED,
    });

    await TaskUpdate.create({
      organizationId: req.user!.organizationId,
      taskId: task._id,
      actorId: req.user!.id,
      newStatus: TaskStatus.ASSIGNED,
      remarks: 'Task created and assigned',
    });

    emitScopedEvent('task:updated', { taskId: task._id, status: task.status }, {
      organizationId: req.user!.organizationId,
      departmentId: data.departmentId,
    });

    return sendSuccess(res, task, 201);
  }
);

router.get('/:id', async (req: AuthenticatedRequest, res: Response) => {
  const task = await Task.findOne({
    _id: req.params.id,
    organizationId: req.user!.organizationId,
    isDeleted: false,
  })
    .populate('departmentId', 'name code')
    .populate('wardId', 'name wardNumber')
    .populate('assignedWorkers', 'name employeeCode phone')
    .populate('assignedVehicleId', 'registrationNumber category')
    .lean();

  if (!task) return sendError(res, 404, 'NOT_FOUND', 'Task not found');

  const [updates, attachments] = await Promise.all([
    TaskUpdate.find({ taskId: task._id })
      .populate('actorId', 'name role')
      .sort({ timestamp: -1 })
      .lean(),
    TaskAttachment.find({ taskId: task._id }).sort({ createdAt: -1 }).lean(),
  ]);

  return sendSuccess(res, { task, updates, attachments });
});

router.patch(
  '/:id/status',
  validateBody(updateTaskStatusSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const task = await Task.findOne({
      _id: req.params.id,
      organizationId: req.user!.organizationId,
      isDeleted: false,
    });
    if (!task) return sendError(res, 404, 'NOT_FOUND', 'Task not found');

    const prevStatus = task.status;
    const nextStatus = req.body.status as TaskStatus;
    task.status = nextStatus;
    if (nextStatus === TaskStatus.COMPLETED) {
      task.completedAt = new Date();
    }
    await task.save();

    await TaskUpdate.create({
      organizationId: req.user!.organizationId,
      taskId: task._id,
      actorId: req.user!.id,
      previousStatus: prevStatus,
      newStatus: nextStatus,
      remarks: req.body.remarks,
    });

    if (nextStatus === TaskStatus.COMPLETED) {
      await Notification.create({
        organizationId: req.user!.organizationId,
        departmentId: task.departmentId,
        eventType: NotificationEventType.TASK_COMPLETED,
        priority: NotificationPriority.LOW,
        title: `Task Completed: ${task.taskCode}`,
        message: `${task.title} was marked completed and awaits verification.`,
        metadata: { taskId: task._id.toString() },
      });
    }

    emitScopedEvent('task:updated', { taskId: task._id, status: nextStatus }, {
      organizationId: req.user!.organizationId,
      departmentId: task.departmentId.toString(),
    });

    return sendSuccess(res, task);
  }
);

router.post(
  '/:id/attachments',
  uploadTaskPhoto.single('photo'),
  async (req: AuthenticatedRequest, res: Response) => {
    const task = await Task.findOne({
      _id: req.params.id,
      organizationId: req.user!.organizationId,
      isDeleted: false,
    });
    if (!task) return sendError(res, 404, 'NOT_FOUND', 'Task not found');
    if (!req.file) return sendError(res, 400, 'FILE_REQUIRED', 'Photo file is required');

    const attachment = await TaskAttachment.create({
      organizationId: req.user!.organizationId,
      taskId: task._id,
      uploadedBy: req.user!.id,
      type: req.body.type || 'AFTER',
      url: `/uploads/${req.file.filename}`,
      filename: req.file.originalname,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
    });

    return sendSuccess(res, attachment, 201);
  }
);

router.patch(
  '/:id/verify',
  requirePermission(Permission.VERIFY_TASKS),
  async (req: AuthenticatedRequest, res: Response) => {
    const { approved, remarks } = req.body;
    const task = await Task.findOne({
      _id: req.params.id,
      organizationId: req.user!.organizationId,
      isDeleted: false,
    });
    if (!task) return sendError(res, 404, 'NOT_FOUND', 'Task not found');

    const prevStatus = task.status;
    task.status = approved ? TaskStatus.VERIFIED : TaskStatus.REJECTED;
    if (approved) {
      task.verifiedBy = req.user!.id as never;
      task.verifiedAt = new Date();
    }
    await task.save();

    await TaskUpdate.create({
      organizationId: req.user!.organizationId,
      taskId: task._id,
      actorId: req.user!.id,
      previousStatus: prevStatus,
      newStatus: task.status,
      remarks: remarks || (approved ? 'Work verified' : 'Work rejected, corrections requested'),
    });

    await recordAuditLog({
      organizationId: req.user!.organizationId,
      actor: req.user,
      action: approved ? 'VERIFY_TASK' : 'REJECT_TASK',
      resource: 'Task',
      resourceId: task._id.toString(),
      ipAddress: req.ip,
    });

    return sendSuccess(res, task);
  }
);

export default router;

