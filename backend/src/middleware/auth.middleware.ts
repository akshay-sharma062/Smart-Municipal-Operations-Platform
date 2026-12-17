import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { AuthUserPayload, Permission, UserRole, hasPermission } from '@municipal/shared';
import { env } from '../config/env';
import { sendError } from '../utils/apiResponse';
import { AuditLog } from '../models';

export interface AuthenticatedRequest extends Request {
  user?: AuthUserPayload;
}

export function authenticate(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    sendError(res, 401, 'UNAUTHORIZED', 'Missing or invalid Authorization header');
    return;
  }

  const token = authHeader.slice(7);
  try {
    const decoded = jwt.verify(token, env.jwtAccessSecret) as AuthUserPayload;
    req.user = decoded;
    next();
  } catch {
    sendError(res, 401, 'TOKEN_EXPIRED', 'Access token is invalid or expired');
  }
}

export function requirePermission(...permissions: Permission[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      sendError(res, 401, 'UNAUTHORIZED', 'Authentication required');
      return;
    }
    const allowed = permissions.some((p) => hasPermission(req.user!.role, p));
    if (!allowed) {
      sendError(res, 403, 'FORBIDDEN', 'Insufficient permissions for this action');
      return;
    }
    next();
  };
}

export function requireRoles(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      sendError(res, 401, 'UNAUTHORIZED', 'Authentication required');
      return;
    }
    if (!roles.includes(req.user.role)) {
      sendError(res, 403, 'FORBIDDEN', 'Role not permitted to access this resource');
      return;
    }
    next();
  };
}

export async function recordAuditLog(params: {
  organizationId: string;
  actor?: AuthUserPayload;
  action: string;
  resource: string;
  resourceId?: string;
  changes?: Record<string, unknown>;
  ipAddress?: string;
}): Promise<void> {
  try {
    await AuditLog.create({
      organizationId: params.organizationId,
      actorId: params.actor?.id,
      actorEmail: params.actor?.email,
      actorRole: params.actor?.role,
      action: params.action,
      resource: params.resource,
      resourceId: params.resourceId,
      changes: params.changes,
      ipAddress: params.ipAddress,
      timestamp: new Date(),
    });
  } catch (err) {
    console.error('[AuditLog] Failed to write audit log:', err);
  }
}

