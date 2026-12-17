import {
  DutyStatus,
  EntityType,
  GpsProtocol,
  GpsSource,
  GpsStatus,
  MovementStatus,
  OnlineStatus,
  UserRole,
  VehicleCategory,
} from './enums';

export interface NormalizedLocationEvent {
  organizationId: string;
  deviceId: string;
  imei?: string;
  vehicleId?: string;
  employeeId?: string;
  entityType: EntityType;
  entityId: string;
  latitude: number;
  longitude: number;
  speed: number;
  heading: number;
  accuracy?: number;
  ignition?: boolean;
  timestamp: string;
  receivedAt: string;
  protocol: GpsProtocol;
  source: GpsSource;
  isSimulated: boolean;
  rawPayload?: Record<string, unknown>;
}

export interface LiveEntityLocation {
  organizationId: string;
  entityType: EntityType;
  entityId: string;
  label: string;
  subLabel?: string;
  departmentId?: string;
  wardId?: string;
  supervisorId?: string;
  teamId?: string;
  vehicleCategory?: VehicleCategory;
  latitude: number;
  longitude: number;
  speed: number;
  heading: number;
  accuracy?: number;
  ignition?: boolean;
  source: GpsSource;
  onlineStatus: OnlineStatus;
  movementStatus: MovementStatus;
  dutyStatus: DutyStatus;
  gpsStatus: GpsStatus;
  timestamp: string;
  receivedAt: string;
  isSimulated: boolean;
}

export interface AuthUserPayload {
  id: string;
  organizationId: string;
  email: string;
  name: string;
  role: UserRole;
  departmentId?: string;
  employeeId?: string;
  supervisorId?: string;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

