import mongoose, { Schema, Document } from 'mongoose';
import { AttendanceStatus } from '@municipal/shared';

export interface IAttendance extends Document {
  organizationId: mongoose.Types.ObjectId;
  employeeId: mongoose.Types.ObjectId;
  departmentId: mongoose.Types.ObjectId;
  date: string; // YYYY-MM-DD in org timezone
  checkInTime?: Date;
  checkInLocation?: { type: 'Point'; coordinates: [number, number] };
  checkOutTime?: Date;
  checkOutLocation?: { type: 'Point'; coordinates: [number, number] };
  workingMinutes: number;
  lateArrival: boolean;
  earlyDeparture: boolean;
  breaks: Array<{ startTime: Date; endTime?: Date; durationMinutes: number }>;
  status: AttendanceStatus;
  correctionRequest?: {
    requestedBy: mongoose.Types.ObjectId;
    requestedCheckIn?: Date;
    requestedCheckOut?: Date;
    reason: string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED';
    reviewedBy?: mongoose.Types.ObjectId;
    reviewedAt?: Date;
    remarks?: string;
  };
}

const AttendanceSchema = new Schema<IAttendance>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
    date: { type: String, required: true },
    checkInTime: { type: Date },
    checkInLocation: {
      type: { type: String, enum: ['Point'] },
      coordinates: [Number],
    },
    checkOutTime: { type: Date },
    checkOutLocation: {
      type: { type: String, enum: ['Point'] },
      coordinates: [Number],
    },
    workingMinutes: { type: Number, default: 0 },
    lateArrival: { type: Boolean, default: false },
    earlyDeparture: { type: Boolean, default: false },
    breaks: [
      {
        startTime: { type: Date, required: true },
        endTime: { type: Date },
        durationMinutes: { type: Number, default: 0 },
      },
    ],
    status: { type: String, enum: Object.values(AttendanceStatus), default: AttendanceStatus.PRESENT },
    correctionRequest: {
      requestedBy: { type: Schema.Types.ObjectId, ref: 'User' },
      requestedCheckIn: { type: Date },
      requestedCheckOut: { type: Date },
      reason: { type: String },
      status: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED'] },
      reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
      reviewedAt: { type: Date },
      remarks: { type: String },
    },
  },
  { timestamps: true }
);
AttendanceSchema.index({ organizationId: 1, employeeId: 1, date: 1 }, { unique: true });

export const Attendance = mongoose.model<IAttendance>('Attendance', AttendanceSchema);

export interface IAttendanceEvent extends Document {
  organizationId: mongoose.Types.ObjectId;
  attendanceId: mongoose.Types.ObjectId;
  employeeId: mongoose.Types.ObjectId;
  eventType:
    | 'CHECK_IN'
    | 'CHECK_OUT'
    | 'BREAK_START'
    | 'BREAK_END'
    | 'CORRECTION_REQUESTED'
    | 'CORRECTION_APPROVED'
    | 'CORRECTION_REJECTED';
  location?: { type: 'Point'; coordinates: [number, number] };
  timestamp: Date;
  actorId: mongoose.Types.ObjectId;
  notes?: string;
}

const AttendanceEventSchema = new Schema<IAttendanceEvent>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    attendanceId: { type: Schema.Types.ObjectId, ref: 'Attendance', required: true },
    employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true },
    eventType: {
      type: String,
      enum: [
        'CHECK_IN',
        'CHECK_OUT',
        'BREAK_START',
        'BREAK_END',
        'CORRECTION_REQUESTED',
        'CORRECTION_APPROVED',
        'CORRECTION_REJECTED',
      ],
      required: true,
    },
    location: {
      type: { type: String, enum: ['Point'] },
      coordinates: [Number],
    },
    timestamp: { type: Date, default: Date.now, immutable: true },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    notes: { type: String },
  },
  { timestamps: false }
);
AttendanceEventSchema.index({ organizationId: 1, employeeId: 1, timestamp: -1 });

export const AttendanceEvent = mongoose.model<IAttendanceEvent>(
  'AttendanceEvent',
  AttendanceEventSchema
);

