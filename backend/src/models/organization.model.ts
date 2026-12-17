import mongoose, { Schema, Document } from 'mongoose';

export interface IOrganization extends Document {
  name: string;
  code: string;
  city: string;
  state: string;
  timezone: string;
  settings: {
    gpsDefaultIntervalSeconds: number;
    gpsMinMovementMeters: number;
    gpsStaleThresholdSeconds: number;
    gpsOfflineThresholdSeconds: number;
    gpsRetentionDays: number;
    requireGeofencedAttendance: boolean;
    demoModeEnabled: boolean;
  };
  isActive: boolean;
}

const OrganizationSchema = new Schema<IOrganization>(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    timezone: { type: String, default: 'Asia/Kolkata' },
    settings: {
      gpsDefaultIntervalSeconds: { type: Number, default: 15 },
      gpsMinMovementMeters: { type: Number, default: 10 },
      gpsStaleThresholdSeconds: { type: Number, default: 120 },
      gpsOfflineThresholdSeconds: { type: Number, default: 300 },
      gpsRetentionDays: { type: Number, default: 90 },
      requireGeofencedAttendance: { type: Boolean, default: false },
      demoModeEnabled: { type: Boolean, default: true },
    },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Organization = mongoose.model<IOrganization>('Organization', OrganizationSchema);

export interface IZone extends Document {
  organizationId: mongoose.Types.ObjectId;
  name: string;
  code: string;
  boundary?: { type: 'Polygon'; coordinates: number[][][] };
  isDeleted: boolean;
}

const ZoneSchema = new Schema<IZone>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, trim: true },
    boundary: {
      type: { type: String, enum: ['Polygon'] },
      coordinates: [[[Number]]],
    },
    isDeleted: { type: Boolean, default: false },
  },
  { timestamps: true }
);
ZoneSchema.index({ organizationId: 1, code: 1 }, { unique: true });
ZoneSchema.index({ boundary: '2dsphere' });

export const Zone = mongoose.model<IZone>('Zone', ZoneSchema);

export interface IWard extends Document {
  organizationId: mongoose.Types.ObjectId;
  zoneId: mongoose.Types.ObjectId;
  wardNumber: string;
  name: string;
  boundary?: { type: 'Polygon'; coordinates: number[][][] };
  center?: { type: 'Point'; coordinates: [number, number] };
  isDeleted: boolean;
}

const WardSchema = new Schema<IWard>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    zoneId: { type: Schema.Types.ObjectId, ref: 'Zone', required: true },
    wardNumber: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    boundary: {
      type: { type: String, enum: ['Polygon'] },
      coordinates: [[[Number]]],
    },
    center: {
      type: { type: String, enum: ['Point'] },
      coordinates: [Number],
    },
    isDeleted: { type: Boolean, default: false },
  },
  { timestamps: true }
);
WardSchema.index({ organizationId: 1, wardNumber: 1 }, { unique: true });
WardSchema.index({ boundary: '2dsphere' });

export const Ward = mongoose.model<IWard>('Ward', WardSchema);

export interface IDepartment extends Document {
  organizationId: mongoose.Types.ObjectId;
  name: string;
  code: string;
  description?: string;
  headUserId?: mongoose.Types.ObjectId;
  isDeleted: boolean;
}

const DepartmentSchema = new Schema<IDepartment>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    description: { type: String },
    headUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    isDeleted: { type: Boolean, default: false },
  },
  { timestamps: true }
);
DepartmentSchema.index({ organizationId: 1, code: 1 }, { unique: true });

export const Department = mongoose.model<IDepartment>('Department', DepartmentSchema);

export interface ITeam extends Document {
  organizationId: mongoose.Types.ObjectId;
  name: string;
  departmentId: mongoose.Types.ObjectId;
  wardId?: mongoose.Types.ObjectId;
  supervisorId?: mongoose.Types.ObjectId;
  isDeleted: boolean;
}

const TeamSchema = new Schema<ITeam>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    name: { type: String, required: true, trim: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
    wardId: { type: Schema.Types.ObjectId, ref: 'Ward' },
    supervisorId: { type: Schema.Types.ObjectId, ref: 'Supervisor' },
    isDeleted: { type: Boolean, default: false },
  },
  { timestamps: true }
);
TeamSchema.index({ organizationId: 1, departmentId: 1 });

export const Team = mongoose.model<ITeam>('Team', TeamSchema);

