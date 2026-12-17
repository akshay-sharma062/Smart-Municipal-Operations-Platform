import { Router, Response } from 'express';
import { Permission } from '@municipal/shared';
import { AuditLog } from '../../models';
import { authenticate, AuthenticatedRequest, requirePermission } from '../../middleware/auth.middleware';
import { parsePagination, sendSuccess } from '../../utils/apiResponse';

const router = Router();
router.use(authenticate);
router.use(requirePermission(Permission.VIEW_AUDIT_LOGS));

router.get('/', async (req: AuthenticatedRequest, res: Response) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter: Record<string, unknown> = { organizationId: req.user!.organizationId };
  if (req.query.resource) filter.resource = req.query.resource;
  if (req.query.action) filter.action = req.query.action;

  const [items, total] = await Promise.all([
    AuditLog.find(filter).sort({ timestamp: -1 }).skip(skip).limit(limit).lean(),
    AuditLog.countDocuments(filter),
  ]);

  return sendSuccess(res, items, 200, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  });
});

export default router;

