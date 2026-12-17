import mongoose, { Schema, Document } from 'mongoose';
import {
  DutyStatus,
  EntityType,
  GpsSource,
  GpsStatus,
  MovementStatus,
  OnlineStatus,
} from '@municipal/shared';

export interface ILatestLocation extends Document {
  organizationId: mongoose.Types.ObjectId;
  entityType: EntityType;
  entityId: mongoose.Types.ObjectId;
  departmentId?: mongoose.Types.ObjectId;
  wardId?: mongoose.Types.ObjectId;
  supervisorId?: mongoose.Types.ObjectId;
  teamId?: mongoose.Types.ObjectId;
  location: { type: 'Point'; coordinates: [number, number] }; // [lng, lat]
  speed: number;
  heading: number;
  accuracy?: number;
  ignition?: boolean;
  source: GpsSource;
  onlineStatus: OnlineStatus;
  movementStatus: MovementStatus;
  dutyStatus: DutyStatus;
  gpsStatus: GpsStatus;
  sources?: {
    hardware?: {
      latitude: number;
      longitude: number;
      speed: number;
      timestamp: Date;
      deviceId: string;
    };
    mobile?: {
      latitude: number;
      longitude: number;
      speed: number;
      accuracy?: number;
      timestamp: Date;
    };
  };
  todayDistanceMeters: number;
  isSimulated: boolean;
  timestamp: Date;
  receivedAt: Date;
}

const LatestLocationSchema = new Schema<ILatestLocation>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    entityType: { type: String, enum: Object.values(EntityType), required: true },
    entityId: { type: Schema.Types.ObjectId, required: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department' },
    wardId: { type: Schema.Types.ObjectId, ref: 'Ward' },
    supervisorId: { type: Schema.Types.ObjectId, ref: 'Supervisor' },
    teamId: { type: Schema.Types.ObjectId, ref: 'Team' },
    location: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], required: true },
    },
    speed: { type: Number, default: 0 },
    heading: { type: Number, default: 0 },
    accuracy: { type: Number },
    ignition: { type: Boolean },
    source: { type: String, enum: Object.values(GpsSource), required: true },
    onlineStatus: { type: String, enum: Object.values(OnlineStatus), default: OnlineStatus.ONLINE },
    movementStatus: { type: String, enum: Object.values(MovementStatus), default: MovementStatus.IDLE },
    dutyStatus: { type: String, enum: Object.values(DutyStatus), default: DutyStatus.ON_DUTY },
    gpsStatus: { type: String, enum: Object.values(GpsStatus), default: GpsStatus.ACTIVE },
    sources: {
      hardware: {
        latitude: Number,
        longitude: Number,
        speed: Number,
        timestamp: Date,
        deviceId: String,
      },
      mobile: {
        latitude: Number,
        longitude: Number,
        speed: Number,
        accuracy: Number,
        timestamp: Date,
      },
    },
    todayDistanceMeters: { type: Number, default: 0 },
    isSimulated: { type: Boolean, default: false },
    timestamp: { type: Date, required: true },
    receivedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

LatestLocationSchema.index({ organizationId: 1, entityType: 1, entityId: 1 }, { unique: true });
LatestLocationSchema.index({ location: '2dsphere' });
LatestLocationSchema.index({ organizationId: 1, departmentId: 1 });

export const LatestLocation = mongoose.model<ILatestLocation>(
  'LatestLocation',
  LatestLocationSchema
);

export interface ILocationHistory extends Document {
  organizationId: mongoose.Types.ObjectId;
  entityType: EntityType;
  entityId: mongoose.Types.ObjectId;
  location: { type: 'Point'; coordinates: [number, number] };
  speed: number;
  heading: number;
  accuracy?: number;
  ignition?: boolean;
  source: GpsSource;
  tripId?: mongoose.Types.ObjectId;
  isSimulated: boolean;
  timestamp: Date;
  receivedAt: Date;
}

const LocationHistorySchema = new Schema<ILocationHistory>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    entityType: { type: String, enum: Object.values(EntityType), required: true },
    entityId: { type: Schema.Types.ObjectId, required: true },
    location: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], required: true },
    },
    speed: { type: Number, default: 0 },
    heading: { type: Number, default: 0 },
    accuracy: { type: Number },
    ignition: { type: Boolean },
    source: { type: String, enum: Object.values(GpsSource), required: true },
    tripId: { type: Schema.Types.ObjectId, ref: 'Trip' },
    isSimulated: { type: Boolean, default: false },
    timestamp: { type: Date, required: true },
    receivedAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

LocationHistorySchema.index({ organizationId: 1, entityType: 1, entityId: 1, timestamp: -1 });
LocationHistorySchema.index({ location: '2dsphere' });
// Configurable retention (default 90 days = 7776000s)
LocationHistorySchema.index({ timestamp: 1 }, { expireAfterSeconds: 7776000 });

export const LocationHistory = mongoose.model<ILocationHistory>(
  'LocationHistory',
  LocationHistorySchema
);

