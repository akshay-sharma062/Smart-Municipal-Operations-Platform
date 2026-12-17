import express, { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { env } from './config/env';
import { sendError, sendSuccess } from './utils/apiResponse';

import authRoutes from './modules/auth/auth.routes';
import organizationRoutes from './modules/organization/organization.routes';
import employeesRoutes from './modules/employees/employees.routes';
import vehiclesRoutes from './modules/vehicles/vehicles.routes';
import gpsDevicesRoutes from './modules/gps-devices/gpsDevices.routes';
import locationsRoutes from './modules/locations/locations.routes';
import gpsGatewayRoutes from './gps-gateway/gateway.routes';
import attendanceRoutes from './modules/attendance/attendance.routes';
import tasksRoutes from './modules/tasks/tasks.routes';
import routesTripsRoutes from './modules/routes-trips/routesTrips.routes';
import geofencesRoutes from './modules/geofences/geofences.routes';
import emergencyRoutes from './modules/emergency/emergency.routes';
import notificationsRoutes from './modules/notifications/notifications.routes';
import dashboardRoutes from './modules/dashboard/dashboard.routes';
import reportsRoutes from './modules/reports/reports.routes';
import auditRoutes from './modules/audit/audit.routes';
import { isSimulatorRunning, runSimulationTick, startSimulator, stopSimulator } from './gps-gateway/simulator.service';
import { authenticate, AuthenticatedRequest, requirePermission } from './middleware/auth.middleware';
import { Permission } from '@municipal/shared';

export function createApp() {
  const app = express();

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin: env.corsOrigin.split(',').map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(compression());
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true }));

  if (env.nodeEnv !== 'test') {
    app.use(morgan('dev'));
  }

  // Rate limiting on auth endpoints
  const authLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.use('/uploads', express.static(env.localUploadDir));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'municipal-backend', timestamp: new Date().toISOString() });
  });

  const api = env.apiPrefix;
  app.use(`${api}/auth`, authLimiter, authRoutes);
  app.use(`${api}/org`, organizationRoutes);
  app.use(`${api}/employees`, employeesRoutes);
  app.use(`${api}/vehicles`, vehiclesRoutes);
  app.use(`${api}/gps-devices`, gpsDevicesRoutes);
  app.use(`${api}/locations`, locationsRoutes);
  app.use(`${api}/gps-gateway`, gpsGatewayRoutes);
  app.use(`${api}/attendance`, attendanceRoutes);
  app.use(`${api}/tasks`, tasksRoutes);
  app.use(`${api}/fleet`, routesTripsRoutes);
  app.use(`${api}/geofences`, geofencesRoutes);
  app.use(`${api}/emergency`, emergencyRoutes);
  app.use(`${api}/notifications`, notificationsRoutes);
  app.use(`${api}/dashboard`, dashboardRoutes);
  app.use(`${api}/reports`, reportsRoutes);
  app.use(`${api}/audit-logs`, auditRoutes);

  // Simulator control endpoints
  app.get(`${api}/simulator/status`, authenticate, (_req, res) => {
    return sendSuccess(res, { running: isSimulatorRunning() });
  });
  app.post(
    `${api}/simulator/start`,
    authenticate,
    requirePermission(Permission.MANAGE_GPS_DEVICES),
    (req: AuthenticatedRequest, res) => {
      startSimulator(req.user!.organizationId, 5000);
      return sendSuccess(res, { running: true });
    }
  );
  app.post(
    `${api}/simulator/stop`,
    authenticate,
    requirePermission(Permission.MANAGE_GPS_DEVICES),
    (_req, res) => {
      stopSimulator();
      return sendSuccess(res, { running: false });
    }
  );
  app.post(
    `${api}/simulator/tick`,
    authenticate,
    requirePermission(Permission.MANAGE_GPS_DEVICES),
    async (req: AuthenticatedRequest, res) => {
      const count = await runSimulationTick(req.user!.organizationId);
      return sendSuccess(res, { updatedCount: count });
    }
  );

  // Global error handler
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[API Error]', err);
    sendError(res, 500, 'INTERNAL_ERROR', err.message || 'Internal server error');
  });

  return app;
}

