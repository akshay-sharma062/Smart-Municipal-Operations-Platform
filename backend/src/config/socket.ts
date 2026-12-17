import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { AuthUserPayload, LiveEntityLocation, UserRole } from '@municipal/shared';
import { env } from './env';

let io: Server | null = null;

export function initSocketIO(httpServer: HttpServer): Server {
  io = new Server(httpServer, {
    cors: {
      origin: env.corsOrigin.split(',').map((s) => s.trim()),
      credentials: true,
    },
    pingTimeout: 30000,
    pingInterval: 15000,
  });

  io.use((socket: Socket, next) => {
    const token =
      (socket.handshake.auth?.token as string | undefined) ||
      (socket.handshake.headers.authorization?.replace('Bearer ', '') as string | undefined);

    if (!token) {
      return next(new Error('Authentication token required'));
    }

    try {
      const decoded = jwt.verify(token, env.jwtAccessSecret) as AuthUserPayload;
      socket.data.user = decoded;
      return next();
    } catch {
      return next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const user = socket.data.user as AuthUserPayload;

    // Join personal room
    socket.join(`user:${user.id}`);

    // Scoped rooms based on role so we never broadcast all packets to unauthorized users
    if (user.role === UserRole.SUPER_ADMIN) {
      socket.join(`org:${user.organizationId}`);
    } else if (user.role === UserRole.DEPARTMENT_ADMIN && user.departmentId) {
      socket.join(`dept:${user.organizationId}:${user.departmentId}`);
    } else if (user.role === UserRole.SUPERVISOR) {
      if (user.supervisorId) {
        socket.join(`supervisor:${user.supervisorId}`);
      }
      if (user.departmentId) {
        socket.join(`dept:${user.organizationId}:${user.departmentId}`);
      }
    }

    socket.on('disconnect', () => {
      // Rooms are automatically cleaned up by Socket.IO
    });
  });

  return io;
}

export function getIO(): Server | null {
  return io;
}

export function emitLocationUpdate(location: LiveEntityLocation): void {
  if (!io) return;
  const rooms = [`org:${location.organizationId}`];
  if (location.departmentId) {
    rooms.push(`dept:${location.organizationId}:${location.departmentId}`);
  }
  if (location.supervisorId) {
    rooms.push(`supervisor:${location.supervisorId}`);
  }
  io.to(rooms).emit('location:update', location);
}

export function emitScopedEvent(
  event: string,
  payload: unknown,
  scope: { organizationId: string; departmentId?: string; supervisorId?: string; userId?: string }
): void {
  if (!io) return;
  const rooms = [`org:${scope.organizationId}`];
  if (scope.departmentId) {
    rooms.push(`dept:${scope.organizationId}:${scope.departmentId}`);
  }
  if (scope.supervisorId) {
    rooms.push(`supervisor:${scope.supervisorId}`);
  }
  if (scope.userId) {
    rooms.push(`user:${scope.userId}`);
  }
  io.to(rooms).emit(event, payload);
}

