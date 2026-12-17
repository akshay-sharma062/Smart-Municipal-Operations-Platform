import { Router, Response } from 'express';
import { UserRole } from '@municipal/shared';
import { Notification } from '../../models';
import { authenticate, AuthenticatedRequest } from '../../middleware/auth.middleware';
import { parsePagination, sendSuccess } from '../../utils/apiResponse';

const router = Router();
router.use(authenticate);

router.get('/', async (req: AuthenticatedRequest, res: Response) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter: Record<string, unknown> = { organizationId: req.user!.organizationId };

  if (req.user!.role === UserRole.FIELD_WORKER || req.user!.role === UserRole.VEHICLE_DRIVER) {
    filter.recipientId = req.user!.id;
  } else if (req.user!.role === UserRole.DEPARTMENT_ADMIN && req.user!.departmentId) {
    filter.$or = [{ departmentId: req.user!.departmentId }, { recipientId: req.user!.id }];
  }

  if (req.query.isRead !== undefined) filter.isRead = req.query.isRead === 'true';

  const [items, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ ...filter, isRead: false }),
  ]);

  return sendSuccess(res, { items, unreadCount }, 200, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  });
});

router.patch('/:id/read', async (req: AuthenticatedRequest, res: Response) => {
  const notif = await Notification.findOneAndUpdate(
    { _id: req.params.id, organizationId: req.user!.organizationId },
    { isRead: true, readAt: new Date() },
    { new: true }
  );
  return sendSuccess(res, notif);
});

router.post('/mark-all-read', async (req: AuthenticatedRequest, res: Response) => {
  await Notification.updateMany(
    { organizationId: req.user!.organizationId, isRead: false },
    { isRead: true, readAt: new Date() }
  );
  return sendSuccess(res, { ok: true });
});

export default router;

