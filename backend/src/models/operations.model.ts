import mongoose, { Schema, Document } from 'mongoose';
import { TaskPriority, TaskStatus, TripStatus } from '@municipal/shared';

export interface ITask extends Document {
  organizationId: mongoose.Types.ObjectId;
  taskCode: string;
  title: string;
  description: string;
  departmentId: mongoose.Types.ObjectId;
  wardId?: mongoose.Types.ObjectId;
  assignedTeamId?: mongoose.Types.ObjectId;
  assignedWorkers: mongoose.Types.ObjectId[];
  assignedVehicleId?: mongoose.Types.ObjectId;
  createdBy: mongoose.Types.ObjectId;
  verifiedBy?: mongoose.Types.ObjectId;
  priority: TaskPriority;
  workLocation: string;
  location: { type: 'Point'; coordinates: [number, number] };
  deadline: Date;
  instructions?: string;
  status: TaskStatus;
  completedAt?: Date;
  verifiedAt?: Date;
  isDeleted: boolean;
}

const TaskSchema = new Schema<ITask>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    taskCode: { type: String, required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
    wardId: { type: Schema.Types.ObjectId, ref: 'Ward' },
    assignedTeamId: { type: Schema.Types.ObjectId, ref: 'Team' },
    assignedWorkers: [{ type: Schema.Types.ObjectId, ref: 'Employee' }],
    assignedVehicleId: { type: Schema.Types.ObjectId, ref: 'Vehicle' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    verifiedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    priority: { type: String, enum: Object.values(TaskPriority), default: TaskPriority.MEDIUM },
    workLocation: { type: String, required: true },
    location: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], required: true },
    },
    deadline: { type: Date, required: true },
    instructions: { type: String },
    status: { type: String, enum: Object.values(TaskStatus), default: TaskStatus.ASSIGNED },
    completedAt: { type: Date },
    verifiedAt: { type: Date },
    isDeleted: { type: Boolean, default: false },
  },
  { timestamps: true }
);
TaskSchema.index({ organizationId: 1, taskCode: 1 }, { unique: true });
TaskSchema.index({ organizationId: 1, status: 1, deadline: 1 });
TaskSchema.index({ location: '2dsphere' });

export const Task = mongoose.model<ITask>('Task', TaskSchema);

export interface ITaskUpdate extends Document {
  organizationId: mongoose.Types.ObjectId;
  taskId: mongoose.Types.ObjectId;
  actorId: mongoose.Types.ObjectId;
  previousStatus?: TaskStatus;
  newStatus: TaskStatus;
  remarks?: string;
  timestamp: Date;
}

const TaskUpdateSchema = new Schema<ITaskUpdate>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    taskId: { type: Schema.Types.ObjectId, ref: 'Task', required: true },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    previousStatus: { type: String, enum: Object.values(TaskStatus) },
    newStatus: { type: String, enum: Object.values(TaskStatus), required: true },
    remarks: { type: String },
    timestamp: { type: Date, default: Date.now },
  },
  { timestamps: false }
);
TaskUpdateSchema.index({ organizationId: 1, taskId: 1, timestamp: -1 });

export const TaskUpdate = mongoose.model<ITaskUpdate>('TaskUpdate', TaskUpdateSchema);

export interface ITaskAttachment extends Document {
  organizationId: mongoose.Types.ObjectId;
  taskId: mongoose.Types.ObjectId;
  uploadedBy: mongoose.Types.ObjectId;
  type: 'BEFORE' | 'AFTER' | 'INSTRUCTION' | 'OTHER';
  url: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
}

const TaskAttachmentSchema = new Schema<ITaskAttachment>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    taskId: { type: Schema.Types.ObjectId, ref: 'Task', required: true },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: ['BEFORE', 'AFTER', 'INSTRUCTION', 'OTHER'], default: 'AFTER' },
    url: { type: String, required: true },
    filename: { type: String, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
  },
  { timestamps: true }
);
TaskAttachmentSchema.index({ organizationId: 1, taskId: 1 });

export const TaskAttachment = mongoose.model<ITaskAttachment>(
  'TaskAttachment',
  TaskAttachmentSchema
);

export interface IRoute extends Document {
  organizationId: mongoose.Types.ObjectId;
  name: string;
  departmentId: mongoose.Types.ObjectId;
  wardId?: mongoose.Types.ObjectId;
  assignedVehicleId?: mongoose.Types.ObjectId;
  assignedWorkers: mongoose.Types.ObjectId[];
  stops: Array<{
    name: string;
    latitude: number;
    longitude: number;
    order: number;
    expectedMinutes?: number;
  }>;
  polyline?: { type: 'LineString'; coordinates: number[][] };
  estimatedDistanceKm: number;
  deviationThresholdMeters: number;
  isActive: boolean;
}

const RouteSchema = new Schema<IRoute>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    name: { type: String, required: true, trim: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
    wardId: { type: Schema.Types.ObjectId, ref: 'Ward' },
    assignedVehicleId: { type: Schema.Types.ObjectId, ref: 'Vehicle' },
    assignedWorkers: [{ type: Schema.Types.ObjectId, ref: 'Employee' }],
    stops: [
      {
        name: { type: String, required: true },
        latitude: { type: Number, required: true },
        longitude: { type: Number, required: true },
        order: { type: Number, required: true },
        expectedMinutes: { type: Number },
      },
    ],
    polyline: {
      type: { type: String, enum: ['LineString'] },
      coordinates: [[Number]],
    },
    estimatedDistanceKm: { type: Number, default: 0 },
    deviationThresholdMeters: { type: Number, default: 150 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Route = mongoose.model<IRoute>('Route', RouteSchema);

export interface ITrip extends Document {
  organizationId: mongoose.Types.ObjectId;
  vehicleId: mongoose.Types.ObjectId;
  driverId: mongoose.Types.ObjectId;
  routeId?: mongoose.Types.ObjectId;
  status: TripStatus;
  startTime: Date;
  endTime?: Date;
  startLocation?: { type: 'Point'; coordinates: [number, number] };
  endLocation?: { type: 'Point'; coordinates: [number, number] };
  distanceKm: number;
  idleMinutes: number;
  deviationCount: number;
  notes?: string;
}

const TripSchema = new Schema<ITrip>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    vehicleId: { type: Schema.Types.ObjectId, ref: 'Vehicle', required: true },
    driverId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true },
    routeId: { type: Schema.Types.ObjectId, ref: 'Route' },
    status: { type: String, enum: Object.values(TripStatus), default: TripStatus.IN_PROGRESS },
    startTime: { type: Date, default: Date.now },
    endTime: { type: Date },
    startLocation: {
      type: { type: String, enum: ['Point'] },
      coordinates: [Number],
    },
    endLocation: {
      type: { type: String, enum: ['Point'] },
      coordinates: [Number],
    },
    distanceKm: { type: Number, default: 0 },
    idleMinutes: { type: Number, default: 0 },
    deviationCount: { type: Number, default: 0 },
    notes: { type: String },
  },
  { timestamps: true }
);
TripSchema.index({ organizationId: 1, vehicleId: 1, startTime: -1 });

export const Trip = mongoose.model<ITrip>('Trip', TripSchema);

