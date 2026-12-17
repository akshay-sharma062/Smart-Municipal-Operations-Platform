import mongoose, { Schema, Document } from 'mongoose';
import {
  EmergencyStatus,
  GeofenceType,
  NotificationEventType,
  NotificationPriority,
} from '@municipal/shared';

export interface IGeofence extends Document {
  organizationId: mongoose.Types.ObjectId;
  name: string;
  type: GeofenceType;
  geometry?: { type: 'Polygon'; coordinates: number[][][] };
  center?: { type: 'Point'; coordinates: [number, number] };
  radiusMeters?: number;
  toleranceMeters: number;
  departmentId?: mongoose.Types.ObjectId;
  assignedWorkers: mongoose.Types.ObjectId[];
  assignedVehicles: mongoose.Types.ObjectId[];
  alertOnEntry: boolean;
  alertOnExit: boolean;
  isActive: boolean;
}

const GeofenceSchema = new Schema<IGeofence>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: Object.values(GeofenceType), required: true },
    geometry: {
      type: { type: String, enum: ['Polygon'] },
      coordinates: [[[Number]]],
    },
    center: {
      type: { type: String, enum: ['Point'] },
      coordinates: [Number],
    },
    radiusMeters: { type: Number },
    toleranceMeters: { type: Number, default: 15 },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department' },
    assignedWorkers: [{ type: Schema.Types.ObjectId, ref: 'Employee' }],
    assignedVehicles: [{ type: Schema.Types.ObjectId, ref: 'Vehicle' }],
    alertOnEntry: { type: Boolean, default: true },
    alertOnExit: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);
GeofenceSchema.index({ geometry: '2dsphere' });

export const Geofence = mongoose.model<IGeofence>('Geofence', GeofenceSchema);

export interface INotification extends Document {
  organizationId: mongoose.Types.ObjectId;
  recipientId?: mongoose.Types.ObjectId;
  departmentId?: mongoose.Types.ObjectId;
  eventType: NotificationEventType;
  priority: NotificationPriority;
  title: string;
  message: string;
  metadata?: Record<string, unknown>;
  isRead: boolean;
  readAt?: Date;
  acknowledgedBy?: mongoose.Types.ObjectId;
  acknowledgedAt?: Date;
  resolvedBy?: mongoose.Types.ObjectId;
  resolvedAt?: Date;
}

const NotificationSchema = new Schema<INotification>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    recipientId: { type: Schema.Types.ObjectId, ref: 'User' },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department' },
    eventType: { type: String, enum: Object.values(NotificationEventType), required: true },
    priority: {
      type: String,
      enum: Object.values(NotificationPriority),
      default: NotificationPriority.MEDIUM,
    },
    title: { type: String, required: true },
    message: { type: String, required: true },
    metadata: { type: Schema.Types.Mixed },
    isRead: { type: Boolean, default: false },
    readAt: { type: Date },
    acknowledgedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    acknowledgedAt: { type: Date },
    resolvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    resolvedAt: { type: Date },
  },
  { timestamps: true }
);
NotificationSchema.index({ organizationId: 1, recipientId: 1, isRead: 1, createdAt: -1 });

export const Notification = mongoose.model<INotification>('Notification', NotificationSchema);

export interface IEmergencyAlert extends Document {
  organizationId: mongoose.Types.ObjectId;
  reporterUserId: mongoose.Types.ObjectId;
  reporterEmployeeId?: mongoose.Types.ObjectId;
  reporterName: string;
  departmentId?: mongoose.Types.ObjectId;
  location: { type: 'Point'; coordinates: [number, number] };
  message?: string;
  status: EmergencyStatus;
  acknowledgedBy?: mongoose.Types.ObjectId;
  acknowledgedAt?: Date;
  resolvedBy?: mongoose.Types.ObjectId;
  resolvedAt?: Date;
  resolutionRemarks?: string;
}

const EmergencyAlertSchema = new Schema<IEmergencyAlert>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    reporterUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    reporterEmployeeId: { type: Schema.Types.ObjectId, ref: 'Employee' },
    reporterName: { type: String, required: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department' },
    location: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], required: true },
    },
    message: { type: String },
    status: { type: String, enum: Object.values(EmergencyStatus), default: EmergencyStatus.ACTIVE },
    acknowledgedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    acknowledgedAt: { type: Date },
    resolvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    resolvedAt: { type: Date },
    resolutionRemarks: { type: String },
  },
  { timestamps: true }
);
EmergencyAlertSchema.index({ organizationId: 1, status: 1, createdAt: -1 });
EmergencyAlertSchema.index({ location: '2dsphere' });

export const EmergencyAlert = mongoose.model<IEmergencyAlert>(
  'EmergencyAlert',
  EmergencyAlertSchema
);

export interface IAuditLog extends Document {
  organizationId: mongoose.Types.ObjectId;
  actorId?: mongoose.Types.ObjectId;
  actorEmail?: string;
  actorRole?: string;
  action: string;
  resource: string;
  resourceId?: string;
  changes?: Record<string, unknown>;
  ipAddress?: string;
  timestamp: Date;
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    actorId: { type: Schema.Types.ObjectId, ref: 'User' },
    actorEmail: { type: String },
    actorRole: { type: String },
    action: { type: String, required: true },
    resource: { type: String, required: true },
    resourceId: { type: String },
    changes: { type: Schema.Types.Mixed },
    ipAddress: { type: String },
    timestamp: { type: Date, default: Date.now },
  },
  { timestamps: false }
);
AuditLogSchema.index({ organizationId: 1, timestamp: -1 });
AuditLogSchema.index({ organizationId: 1, actorId: 1 });

export const AuditLog = mongoose.model<IAuditLog>('AuditLog', AuditLogSchema);

