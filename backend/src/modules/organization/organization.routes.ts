import { Router, Response } from 'express';
import { Permission } from '@municipal/shared';
import { Department, Organization, Supervisor, Team, Ward, Zone } from '../../models';
import { authenticate, AuthenticatedRequest, recordAuditLog, requirePermission } from '../../middleware/auth.middleware';
import { sendError, sendSuccess } from '../../utils/apiResponse';

const router = Router();
router.use(authenticate);

// Organization Settings
router.get('/settings', async (req: AuthenticatedRequest, res: Response) => {
  const org = await Organization.findById(req.user!.organizationId).lean();
  return sendSuccess(res, org);
});

router.patch(
  '/settings',
  requirePermission(Permission.MANAGE_SETTINGS),
  async (req: AuthenticatedRequest, res: Response) => {
    const org = await Organization.findByIdAndUpdate(
      req.user!.organizationId,
      { $set: { settings: req.body.settings, name: req.body.name, timezone: req.body.timezone } },
      { new: true }
    );
    await recordAuditLog({
      organizationId: req.user!.organizationId,
      actor: req.user,
      action: 'UPDATE_SETTINGS',
      resource: 'Organization',
      resourceId: req.user!.organizationId,
      changes: req.body,
      ipAddress: req.ip,
    });
    return sendSuccess(res, org);
  }
);

// Departments
router.get('/departments', async (req: AuthenticatedRequest, res: Response) => {
  const departments = await Department.find({
    organizationId: req.user!.organizationId,
    isDeleted: false,
  })
    .sort({ name: 1 })
    .lean();
  return sendSuccess(res, departments);
});

router.post(
  '/departments',
  requirePermission(Permission.MANAGE_DEPARTMENTS),
  async (req: AuthenticatedRequest, res: Response) => {
    const { name, code, description } = req.body;
    if (!name || !code) return sendError(res, 400, 'VALIDATION_ERROR', 'Name and code are required');
    const dept = await Department.create({
      organizationId: req.user!.organizationId,
      name,
      code,
      description,
    });
    return sendSuccess(res, dept, 201);
  }
);

// Zones
router.get('/zones', async (req: AuthenticatedRequest, res: Response) => {
  const zones = await Zone.find({
    organizationId: req.user!.organizationId,
    isDeleted: false,
  }).lean();
  return sendSuccess(res, zones);
});

router.post(
  '/zones',
  requirePermission(Permission.MANAGE_WARDS_ZONES),
  async (req: AuthenticatedRequest, res: Response) => {
    const zone = await Zone.create({
      organizationId: req.user!.organizationId,
      name: req.body.name,
      code: req.body.code,
      boundary: req.body.boundary,
    });
    return sendSuccess(res, zone, 201);
  }
);

// Wards
router.get('/wards', async (req: AuthenticatedRequest, res: Response) => {
  const wards = await Ward.find({
    organizationId: req.user!.organizationId,
    isDeleted: false,
  })
    .populate('zoneId', 'name code')
    .sort({ wardNumber: 1 })
    .lean();
  return sendSuccess(res, wards);
});

router.post(
  '/wards',
  requirePermission(Permission.MANAGE_WARDS_ZONES),
  async (req: AuthenticatedRequest, res: Response) => {
    const ward = await Ward.create({
      organizationId: req.user!.organizationId,
      zoneId: req.body.zoneId,
      wardNumber: req.body.wardNumber,
      name: req.body.name,
      boundary: req.body.boundary,
      center: req.body.center,
    });
    return sendSuccess(res, ward, 201);
  }
);

// Teams & Supervisors
router.get('/teams', async (req: AuthenticatedRequest, res: Response) => {
  const filter: Record<string, unknown> = {
    organizationId: req.user!.organizationId,
    isDeleted: false,
  };
  if (req.query.departmentId) filter.departmentId = req.query.departmentId;
  const teams = await Team.find(filter)
    .populate('departmentId', 'name code')
    .populate('wardId', 'name wardNumber')
    .populate('supervisorId', 'name')
    .lean();
  return sendSuccess(res, teams);
});

router.post(
  '/teams',
  requirePermission(Permission.MANAGE_EMPLOYEES),
  async (req: AuthenticatedRequest, res: Response) => {
    const team = await Team.create({
      organizationId: req.user!.organizationId,
      name: req.body.name,
      departmentId: req.body.departmentId,
      wardId: req.body.wardId,
      supervisorId: req.body.supervisorId,
    });
    return sendSuccess(res, team, 201);
  }
);

router.get('/supervisors', async (req: AuthenticatedRequest, res: Response) => {
  const filter: Record<string, unknown> = {
    organizationId: req.user!.organizationId,
    isDeleted: false,
  };
  if (req.query.departmentId) filter.departmentId = req.query.departmentId;
  const supervisors = await Supervisor.find(filter)
    .populate('departmentId', 'name code')
    .populate('assignedWards', 'name wardNumber')
    .lean();
  return sendSuccess(res, supervisors);
});

export default router;

