import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import {
  AuthUserPayload,
  DutyStatus,
  loginSchema,
  refreshTokenSchema,
  UserRole,
} from '@municipal/shared';
import { Employee, Organization, Supervisor, User } from '../../models';
import { env } from '../../config/env';
import { sendError, sendSuccess } from '../../utils/apiResponse';
import { authenticate, AuthenticatedRequest, recordAuditLog } from '../../middleware/auth.middleware';
import { validateBody } from '../../middleware/validate.middleware';

const router = Router();

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

async function buildUserPayload(user: InstanceType<typeof User>): Promise<AuthUserPayload> {
  const payload: AuthUserPayload = {
    id: user._id.toString(),
    organizationId: user.organizationId.toString(),
    email: user.email,
    name: user.name,
    role: user.role,
    departmentId: user.departmentId?.toString(),
  };

  if (user.role === UserRole.FIELD_WORKER || user.role === UserRole.VEHICLE_DRIVER) {
    const emp = await Employee.findOne({ userId: user._id, isDeleted: false }).lean();
    if (emp) {
      payload.employeeId = emp._id.toString();
      payload.supervisorId = emp.supervisorId?.toString();
      if (!payload.departmentId) payload.departmentId = emp.departmentId.toString();
    }
  } else if (user.role === UserRole.SUPERVISOR) {
    const sup = await Supervisor.findOne({ userId: user._id, isDeleted: false }).lean();
    if (sup) {
      payload.supervisorId = sup._id.toString();
      if (!payload.departmentId) payload.departmentId = sup.departmentId.toString();
    }
  }

  return payload;
}

function signTokens(payload: AuthUserPayload) {
  const accessToken = jwt.sign(payload, env.jwtAccessSecret, {
    expiresIn: env.jwtAccessExpiresIn as jwt.SignOptions['expiresIn'],
  });
  const refreshToken = jwt.sign(
    { id: payload.id, organizationId: payload.organizationId },
    env.jwtRefreshSecret,
    { expiresIn: env.jwtRefreshExpiresIn as jwt.SignOptions['expiresIn'] }
  );
  return { accessToken, refreshToken };
}

router.post('/login', validateBody(loginSchema), async (req, res: Response) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email: email.toLowerCase(), isDeleted: false });
  if (!user || !user.isActive) {
    return sendError(res, 401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    return sendError(res, 401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const payload = await buildUserPayload(user);
  const { accessToken, refreshToken } = signTokens(payload);

  // Store hashed refresh token (keep last 5 sessions)
  user.refreshTokens = [
    ...user.refreshTokens.slice(-4),
    {
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      createdAt: new Date(),
    },
  ];
  user.lastLoginAt = new Date();
  await user.save();

  await recordAuditLog({
    organizationId: payload.organizationId,
    actor: payload,
    action: 'LOGIN',
    resource: 'User',
    resourceId: payload.id,
    ipAddress: req.ip,
  });

  const org = await Organization.findById(user.organizationId).lean();
  const employee = payload.employeeId
    ? await Employee.findById(payload.employeeId).lean()
    : null;

  return sendSuccess(res, {
    accessToken,
    refreshToken,
    user: payload,
    employee,
    organization: org,
  });
});

router.post('/refresh', validateBody(refreshTokenSchema), async (req, res: Response) => {
  const { refreshToken } = req.body;
  try {
    const decoded = jwt.verify(refreshToken, env.jwtRefreshSecret) as {
      id: string;
      organizationId: string;
    };
    const user = await User.findById(decoded.id);
    if (!user || !user.isActive || user.isDeleted) {
      return sendError(res, 401, 'INVALID_REFRESH_TOKEN', 'Session is no longer valid');
    }

    const tokenHash = hashToken(refreshToken);
    const existingIdx = user.refreshTokens.findIndex(
      (t) => t.tokenHash === tokenHash && t.expiresAt > new Date()
    );
    if (existingIdx === -1) {
      // Possible token reuse: revoke all sessions
      user.refreshTokens = [];
      await user.save();
      return sendError(res, 401, 'REFRESH_TOKEN_REVOKED', 'Refresh token revoked or expired');
    }

    // Rotate refresh token
    user.refreshTokens.splice(existingIdx, 1);
    const payload = await buildUserPayload(user);
    const tokens = signTokens(payload);
    user.refreshTokens.push({
      tokenHash: hashToken(tokens.refreshToken),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      createdAt: new Date(),
    });
    await user.save();

    return sendSuccess(res, {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: payload,
    });
  } catch {
    return sendError(res, 401, 'INVALID_REFRESH_TOKEN', 'Invalid refresh token');
  }
});

router.post('/logout', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  const { refreshToken } = req.body || {};
  const user = await User.findById(req.user!.id);
  if (user) {
    if (refreshToken) {
      const h = hashToken(refreshToken);
      user.refreshTokens = user.refreshTokens.filter((t) => t.tokenHash !== h);
    } else {
      user.refreshTokens = [];
    }
    await user.save();
  }
  return sendSuccess(res, { message: 'Logged out successfully' });
});

router.get('/me', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  const user = await User.findById(req.user!.id).select('-passwordHash -refreshTokens').lean();
  if (!user) {
    return sendError(res, 404, 'NOT_FOUND', 'User not found');
  }
  const org = await Organization.findById(user.organizationId).lean();
  const employee = req.user!.employeeId
    ? await Employee.findById(req.user!.employeeId)
        .populate('departmentId', 'name code')
        .populate('wardId', 'name wardNumber')
        .lean()
    : null;

  return sendSuccess(res, {
    user: req.user,
    profile: user,
    employee,
    organization: org,
  });
});

router.post('/tracking-consent', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  if (!req.user?.employeeId) {
    return sendError(res, 400, 'NOT_AN_EMPLOYEE', 'Only field workers and drivers have tracking consent');
  }
  const { granted, browserLimitationAcknowledged } = req.body;
  const employee = await Employee.findOneAndUpdate(
    { _id: req.user.employeeId, organizationId: req.user.organizationId },
    {
      trackingConsent: {
        granted: Boolean(granted),
        grantedAt: granted ? new Date() : undefined,
        browserLimitationAcknowledged: Boolean(browserLimitationAcknowledged),
      },
      ...(granted ? {} : { dutyStatus: DutyStatus.OFF_DUTY }),
    },
    { new: true }
  );
  return sendSuccess(res, { employee });
});

export default router;

