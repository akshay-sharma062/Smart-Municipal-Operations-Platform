import mongoose, { Schema, Document } from 'mongoose';
import {
  GpsDeviceStatus,
  GpsProtocol,
  PrimaryTrackingSource,
  VehicleCategory,
  VehicleStatus,
} from '@municipal/shared';

export interface IVehicle extends Omit<Document, 'model'> {
  organizationId: mongoose.Types.ObjectId;
  registrationNumber: string;
  category: VehicleCategory;
  manufacturer: string;
  model: string;
  departmentId: mongoose.Types.ObjectId;
  assignedDriverId?: mongoose.Types.ObjectId;
  assignedGpsDeviceId?: mongoose.Types.ObjectId;
  primaryTrackingSource: PrimaryTrackingSource;
  fuelType: string;
  capacity?: string;
  photoUrl?: string;
  insuranceExpiry?: Date;
  fitnessExpiry?: Date;
  pucExpiry?: Date;
  maintenanceSchedule?: string;
  status: VehicleStatus;
  isSimulated: boolean;
  isDeleted: boolean;
}

const VehicleSchema = new Schema<IVehicle>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    registrationNumber: { type: String, required: true, uppercase: true, trim: true },
    category: { type: String, enum: Object.values(VehicleCategory), required: true },
    manufacturer: { type: String, required: true, trim: true },
    model: { type: String, required: true, trim: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
    assignedDriverId: { type: Schema.Types.ObjectId, ref: 'Employee' },
    assignedGpsDeviceId: { type: Schema.Types.ObjectId, ref: 'GPSDevice' },
    primaryTrackingSource: {
      type: String,
      enum: Object.values(PrimaryTrackingSource),
      default: PrimaryTrackingSource.HARDWARE_GPS,
    },
    fuelType: { type: String, default: 'DIESEL' },
    capacity: { type: String },
    photoUrl: { type: String },
    insuranceExpiry: { type: Date },
    fitnessExpiry: { type: Date },
    pucExpiry: { type: Date },
    maintenanceSchedule: { type: String },
    status: { type: String, enum: Object.values(VehicleStatus), default: VehicleStatus.ACTIVE },
    isSimulated: { type: Boolean, default: false },
    isDeleted: { type: Boolean, default: false },
  },
  { timestamps: true }
);
VehicleSchema.index({ organizationId: 1, registrationNumber: 1 }, { unique: true });
VehicleSchema.index({ organizationId: 1, departmentId: 1 });

export const Vehicle = mongoose.model<IVehicle>('Vehicle', VehicleSchema);

export interface IVehicleAssignment extends Document {
  organizationId: mongoose.Types.ObjectId;
  vehicleId: mongoose.Types.ObjectId;
  driverId: mongoose.Types.ObjectId;
  wardId?: mongoose.Types.ObjectId;
  assignedBy: mongoose.Types.ObjectId;
  startDate: Date;
  endDate?: Date;
  isActive: boolean;
}

const VehicleAssignmentSchema = new Schema<IVehicleAssignment>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    vehicleId: { type: Schema.Types.ObjectId, ref: 'Vehicle', required: true },
    driverId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true },
    wardId: { type: Schema.Types.ObjectId, ref: 'Ward' },
    assignedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    startDate: { type: Date, default: Date.now },
    endDate: { type: Date },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);
VehicleAssignmentSchema.index({ organizationId: 1, vehicleId: 1, isActive: 1 });

export const VehicleAssignment = mongoose.model<IVehicleAssignment>(
  'VehicleAssignment',
  VehicleAssignmentSchema
);

export interface IGPSDevice extends Omit<Document, 'model'> {
  organizationId: mongoose.Types.ObjectId;
  deviceId: string;
  imei: string;
  manufacturer: string;
  model: string;
  protocol: GpsProtocol;
  simNumber?: string;
  simProvider?: string;
  apiKeyHash: string;
  apiKeyPrefix: string;
  assignedVehicleId?: mongoose.Types.ObjectId;
  installationDate?: Date;
  lastCommunication?: Date;
  status: GpsDeviceStatus;
  configuration: {
    reportingIntervalSeconds: number;
    idleSpeedThresholdKmh: number;
    ignitionDetectionEnabled: boolean;
  };
  isSimulated: boolean;
  isDeleted: boolean;
}

const GPSDeviceSchema = new Schema<IGPSDevice>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    deviceId: { type: String, required: true, trim: true },
    imei: { type: String, required: true, trim: true },
    manufacturer: { type: String, required: true, trim: true },
    model: { type: String, required: true, trim: true },
    protocol: { type: String, enum: Object.values(GpsProtocol), default: GpsProtocol.HTTP_WEBHOOK },
    simNumber: { type: String },
    simProvider: { type: String },
    apiKeyHash: { type: String, required: true },
    apiKeyPrefix: { type: String, required: true },
    assignedVehicleId: { type: Schema.Types.ObjectId, ref: 'Vehicle' },
    installationDate: { type: Date },
    lastCommunication: { type: Date },
    status: { type: String, enum: Object.values(GpsDeviceStatus), default: GpsDeviceStatus.UNCONFIGURED },
    configuration: {
      reportingIntervalSeconds: { type: Number, default: 15 },
      idleSpeedThresholdKmh: { type: Number, default: 2 },
      ignitionDetectionEnabled: { type: Boolean, default: true },
    },
    isSimulated: { type: Boolean, default: false },
    isDeleted: { type: Boolean, default: false },
  },
  { timestamps: true }
);
GPSDeviceSchema.index({ organizationId: 1, imei: 1 }, { unique: true });
GPSDeviceSchema.index({ organizationId: 1, deviceId: 1 }, { unique: true });

export const GPSDevice = mongoose.model<IGPSDevice>('GPSDevice', GPSDeviceSchema);

export interface IGPSDeviceEvent extends Document {
  organizationId: mongoose.Types.ObjectId;
  gpsDeviceId: mongoose.Types.ObjectId;
  eventType: string;
  message: string;
  payload?: Record<string, unknown>;
  timestamp: Date;
}

const GPSDeviceEventSchema = new Schema<IGPSDeviceEvent>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    gpsDeviceId: { type: Schema.Types.ObjectId, ref: 'GPSDevice', required: true },
    eventType: { type: String, required: true },
    message: { type: String, required: true },
    payload: { type: Schema.Types.Mixed },
    timestamp: { type: Date, default: Date.now },
  },
  { timestamps: true }
);
GPSDeviceEventSchema.index({ organizationId: 1, gpsDeviceId: 1, timestamp: -1 });

export const GPSDeviceEvent = mongoose.model<IGPSDeviceEvent>(
  'GPSDeviceEvent',
  GPSDeviceEventSchema
);

export interface IVehicleMaintenance extends Document {
  organizationId: mongoose.Types.ObjectId;
  vehicleId: mongoose.Types.ObjectId;
  type: string;
  description: string;
  cost: number;
  scheduledDate: Date;
  completedDate?: Date;
  status: 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED';
  reportedBy?: mongoose.Types.ObjectId;
}

const VehicleMaintenanceSchema = new Schema<IVehicleMaintenance>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    vehicleId: { type: Schema.Types.ObjectId, ref: 'Vehicle', required: true },
    type: { type: String, required: true },
    description: { type: String, required: true },
    cost: { type: Number, default: 0 },
    scheduledDate: { type: Date, required: true },
    completedDate: { type: Date },
    status: { type: String, enum: ['SCHEDULED', 'IN_PROGRESS', 'COMPLETED'], default: 'SCHEDULED' },
    reportedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);
VehicleMaintenanceSchema.index({ organizationId: 1, vehicleId: 1, scheduledDate: -1 });

export const VehicleMaintenance = mongoose.model<IVehicleMaintenance>(
  'VehicleMaintenance',
  VehicleMaintenanceSchema
);
