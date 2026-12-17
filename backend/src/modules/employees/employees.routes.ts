import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import {
  createEmployeeSchema,
  DutyStatus,
  Permission,
  UserRole,
} from '@municipal/shared';
import { Employee, EmployeeAssignment, Supervisor, User } from '../../models';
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
  } else if (req.user!.role === UserRole.SUPERVISOR && req.user!.supervisorId) {
    filter.supervisorId = req.user!.supervisorId;
  } else if (req.user!.role === UserRole.FIELD_WORKER || req.user!.role === UserRole.VEHICLE_DRIVER) {
    filter._id = req.user!.employeeId;
  }

  if (req.query.departmentId && req.user!.role === UserRole.SUPER_ADMIN) {
    filter.departmentId = req.query.departmentId;
  }
  if (req.query.wardId) filter.wardId = req.query.wardId;
  if (req.query.supervisorId) filter.supervisorId = req.query.supervisorId;
  if (req.query.dutyStatus) filter.dutyStatus = req.query.dutyStatus;
  if (req.query.role) filter.role = req.query.role;
  if (req.query.isSimulated !== undefined) {
    filter.isSimulated = req.query.isSimulated === 'true';
  }
  if (req.query.search) {
    const q = String(req.query.search);
    filter.$or = [
      { name: { $regex: q, $options: 'i' } },
      { employeeCode: { $regex: q, $options: 'i' } },
      { email: { $regex: q, $options: 'i' } },
    ];
  }

  const [items, total] = await Promise.all([
    Employee.find(filter)
      .populate('departmentId', 'name code')
      .populate('wardId', 'name wardNumber')
      .populate('supervisorId', 'name')
      .populate('teamId', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Employee.countDocuments(filter),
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
  requirePermission(Permission.MANAGE_EMPLOYEES),
  validateBody(createEmployeeSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const data = req.body;

    if (
      req.user!.role === UserRole.DEPARTMENT_ADMIN &&
      req.user!.departmentId &&
      data.departmentId !== req.user!.departmentId
    ) {
      return sendError(res, 403, 'FORBIDDEN', 'Cannot create employee outside your department');
    }

    const existingUser = await User.findOne({
      organizationId: req.user!.organizationId,
      email: data.email.toLowerCase(),
      isDeleted: false,
    });
    if (existingUser) {
      return sendError(res, 409, 'DUPLICATE_EMAIL', 'An employee with this email already exists');
    }

    const passwordHash = await bcrypt.hash(data.password || 'Municipal@123', 10);
    const user = await User.create({
      organizationId: req.user!.organizationId,
      email: data.email.toLowerCase(),
      phone: data.phone,
      name: data.name,
      passwordHash,
      role: data.role,
      departmentId: data.departmentId,
    });

    const employee = await Employee.create({
      organizationId: req.user!.organizationId,
      userId: user._id,
      employeeCode: data.employeeCode,
      name: data.name,
      phone: data.phone,
      email: data.email.toLowerCase(),
      role: data.role,
      departmentId: data.departmentId,
      wardId: data.wardId,
      teamId: data.teamId,
      supervisorId: data.supervisorId,
      designation: data.designation,
      dutyStatus: DutyStatus.OFF_DUTY,
    });

    if (data.role === UserRole.SUPERVISOR) {
      await Supervisor.create({
        organizationId: req.user!.organizationId,
        userId: user._id,
        employeeId: employee._id,
        name: data.name,
        departmentId: data.departmentId,
        assignedWards: data.wardId ? [data.wardId] : [],
        assignedTeams: data.teamId ? [data.teamId] : [],
      });
    }

    await EmployeeAssignment.create({
      organizationId: req.user!.organizationId,
      employeeId: employee._id,
      departmentId: data.departmentId,
      wardId: data.wardId,
      teamId: data.teamId,
      supervisorId: data.supervisorId,
      assignedBy: req.user!.id,
    });

    await recordAuditLog({
      organizationId: req.user!.organizationId,
      actor: req.user,
      action: 'CREATE_EMPLOYEE',
      resource: 'Employee',
      resourceId: employee._id.toString(),
      changes: { employeeCode: data.employeeCode, role: data.role },
      ipAddress: req.ip,
    });

    return sendSuccess(res, employee, 201);
  }
);

router.patch(
  '/:id',
  requirePermission(Permission.MANAGE_EMPLOYEES),
  async (req: AuthenticatedRequest, res: Response) => {
    const employee = await Employee.findOne({
      _id: req.params.id,
      organizationId: req.user!.organizationId,
      isDeleted: false,
    });
    if (!employee) return sendError(res, 404, 'NOT_FOUND', 'Employee not found');

    if (
      req.user!.role === UserRole.DEPARTMENT_ADMIN &&
      employee.departmentId.toString() !== req.user!.departmentId
    ) {
      return sendError(res, 403, 'FORBIDDEN', 'Cannot modify employee outside your department');
    }

    Object.assign(employee, req.body);
    await employee.save();
    return sendSuccess(res, employee);
  }
);

router.delete(
  '/:id',
  requirePermission(Permission.MANAGE_EMPLOYEES),
  async (req: AuthenticatedRequest, res: Response) => {
    const employee = await Employee.findOneAndUpdate(
      { _id: req.params.id, organizationId: req.user!.organizationId, isDeleted: false },
      { isDeleted: true, isActive: false },
      { new: true }
    );
    if (!employee) return sendError(res, 404, 'NOT_FOUND', 'Employee not found');
    await User.findByIdAndUpdate(employee.userId, { isDeleted: true, isActive: false });
    return sendSuccess(res, { deleted: true });
  }
);

export default router;

