import { z } from 'zod';
import {
  GeofenceType,
  GpsProtocol,
  PrimaryTrackingSource,
  TaskPriority,
  TaskStatus,
  UserRole,
  VehicleCategory,
} from './enums';

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(10),
});

export const coordinateSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

export const mobileLocationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().min(0).max(5000).optional(),
  speed: z.number().min(0).max(300).optional(),
  heading: z.number().min(0).max(360).optional(),
  timestamp: z.string().datetime().optional(),
  deviceInfo: z.string().max(200).optional(),
  tripId: z.string().optional(),
});

export const createEmployeeSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().min(8).max(20),
  password: z.string().min(6).optional(),
  employeeCode: z.string().min(2).max(40),
  role: z.enum([UserRole.FIELD_WORKER, UserRole.VEHICLE_DRIVER, UserRole.SUPERVISOR, UserRole.DEPARTMENT_ADMIN]).default(UserRole.FIELD_WORKER),
  departmentId: z.string().min(1),
  wardId: z.string().optional(),
  teamId: z.string().optional(),
  supervisorId: z.string().optional(),
  designation: z.string().min(2).max(100),
});

export const createVehicleSchema = z.object({
  registrationNumber: z.string().min(3).max(30),
  category: z.nativeEnum(VehicleCategory),
  manufacturer: z.string().min(1).max(80),
  model: z.string().min(1).max(80),
  departmentId: z.string().min(1),
  assignedDriverId: z.string().optional(),
  primaryTrackingSource: z.nativeEnum(PrimaryTrackingSource).default(PrimaryTrackingSource.HARDWARE_GPS),
  fuelType: z.string().min(1).max(40).default('DIESEL'),
  capacity: z.string().max(60).optional(),
  insuranceExpiry: z.string().datetime().optional(),
  fitnessExpiry: z.string().datetime().optional(),
  pucExpiry: z.string().datetime().optional(),
});

export const registerGpsDeviceSchema = z.object({
  deviceId: z.string().min(2).max(60),
  imei: z.string().min(8).max(25),
  manufacturer: z.string().min(1).max(80),
  model: z.string().min(1).max(80),
  protocol: z.nativeEnum(GpsProtocol).default(GpsProtocol.HTTP_WEBHOOK),
  simNumber: z.string().max(30).optional(),
  simProvider: z.string().max(50).optional(),
  assignedVehicleId: z.string().optional(),
  isSimulated: z.boolean().optional(),
});

export const createTaskSchema = z.object({
  title: z.string().min(3).max(200),
  description: z.string().min(3).max(2000),
  departmentId: z.string().min(1),
  wardId: z.string().optional(),
  assignedTeamId: z.string().optional(),
  assignedWorkers: z.array(z.string()).default([]),
  assignedVehicleId: z.string().optional(),
  priority: z.nativeEnum(TaskPriority).default(TaskPriority.MEDIUM),
  workLocation: z.string().min(2).max(300),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  deadline: z.string().datetime(),
  instructions: z.string().max(2000).optional(),
});

export const updateTaskStatusSchema = z.object({
  status: z.nativeEnum(TaskStatus),
  remarks: z.string().max(1000).optional(),
});

export const createGeofenceSchema = z.object({
  name: z.string().min(2).max(120),
  type: z.nativeEnum(GeofenceType),
  coordinates: z.array(z.tuple([z.number(), z.number()])).optional(), // [lng, lat][] for polygon
  center: z.tuple([z.number(), z.number()]).optional(), // [lng, lat] for circle
  radiusMeters: z.number().min(10).max(50000).optional(),
  departmentId: z.string().optional(),
  assignedWorkers: z.array(z.string()).default([]),
  assignedVehicles: z.array(z.string()).default([]),
  alertOnEntry: z.boolean().default(true),
  alertOnExit: z.boolean().default(true),
  toleranceMeters: z.number().min(0).max(200).default(15),
});

export const sosAlertSchema = z.object({
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  message: z.string().max(500).optional(),
});

