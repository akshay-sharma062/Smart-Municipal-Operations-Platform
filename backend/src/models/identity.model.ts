import mongoose, { Schema, Document } from 'mongoose';
import { DutyStatus, UserRole } from '@municipal/shared';

export interface IUser extends Document {
  organizationId: mongoose.Types.ObjectId;
  email: string;
  phone: string;
  name: string;
  passwordHash: string;
  role: UserRole;
  departmentId?: mongoose.Types.ObjectId;
  refreshTokens: Array<{ tokenHash: string; expiresAt: Date; createdAt: Date }>;
  isActive: boolean;
  isDeleted: boolean;
  lastLoginAt?: Date;
}

const UserSchema = new Schema<IUser>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: Object.values(UserRole), required: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department' },
    refreshTokens: [
      {
        tokenHash: { type: String, required: true },
        expiresAt: { type: Date, required: true },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    isActive: { type: Boolean, default: true },
    isDeleted: { type: Boolean, default: false },
    lastLoginAt: { type: Date },
  },
  { timestamps: true }
);
UserSchema.index({ organizationId: 1, email: 1 }, { unique: true });

export const User = mongoose.model<IUser>('User', UserSchema);

export interface IEmployee extends Document {
  organizationId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  employeeCode: string;
  name: string;
  phone: string;
  email: string;
  role: UserRole;
  departmentId: mongoose.Types.ObjectId;
  teamId?: mongoose.Types.ObjectId;
  supervisorId?: mongoose.Types.ObjectId;
  wardId?: mongoose.Types.ObjectId;
  designation: string;
  dutyStatus: DutyStatus;
  trackingConsent: {
    granted: boolean;
    grantedAt?: Date;
    browserLimitationAcknowledged: boolean;
  };
  dutyStartTime?: Date;
  todayDistanceMeters: number;
  isSimulated: boolean;
  isActive: boolean;
  isDeleted: boolean;
}

const EmployeeSchema = new Schema<IEmployee>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    employeeCode: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    role: { type: String, enum: Object.values(UserRole), required: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
    teamId: { type: Schema.Types.ObjectId, ref: 'Team' },
    supervisorId: { type: Schema.Types.ObjectId, ref: 'Supervisor' },
    wardId: { type: Schema.Types.ObjectId, ref: 'Ward' },
    designation: { type: String, required: true, trim: true },
    dutyStatus: { type: String, enum: Object.values(DutyStatus), default: DutyStatus.OFF_DUTY },
    trackingConsent: {
      granted: { type: Boolean, default: false },
      grantedAt: { type: Date },
      browserLimitationAcknowledged: { type: Boolean, default: false },
    },
    dutyStartTime: { type: Date },
    todayDistanceMeters: { type: Number, default: 0 },
    isSimulated: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    isDeleted: { type: Boolean, default: false },
  },
  { timestamps: true }
);
EmployeeSchema.index({ organizationId: 1, employeeCode: 1 }, { unique: true });
EmployeeSchema.index({ organizationId: 1, departmentId: 1 });
EmployeeSchema.index({ organizationId: 1, supervisorId: 1 });

export const Employee = mongoose.model<IEmployee>('Employee', EmployeeSchema);

export interface ISupervisor extends Document {
  organizationId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  employeeId?: mongoose.Types.ObjectId;
  name: string;
  departmentId: mongoose.Types.ObjectId;
  assignedWards: mongoose.Types.ObjectId[];
  assignedTeams: mongoose.Types.ObjectId[];
  isActive: boolean;
  isDeleted: boolean;
}

const SupervisorSchema = new Schema<ISupervisor>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    employeeId: { type: Schema.Types.ObjectId, ref: 'Employee' },
    name: { type: String, required: true, trim: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
    assignedWards: [{ type: Schema.Types.ObjectId, ref: 'Ward' }],
    assignedTeams: [{ type: Schema.Types.ObjectId, ref: 'Team' }],
    isActive: { type: Boolean, default: true },
    isDeleted: { type: Boolean, default: false },
  },
  { timestamps: true }
);
SupervisorSchema.index({ organizationId: 1, userId: 1 }, { unique: true });

export const Supervisor = mongoose.model<ISupervisor>('Supervisor', SupervisorSchema);

export interface IEmployeeAssignment extends Document {
  organizationId: mongoose.Types.ObjectId;
  employeeId: mongoose.Types.ObjectId;
  departmentId: mongoose.Types.ObjectId;
  teamId?: mongoose.Types.ObjectId;
  supervisorId?: mongoose.Types.ObjectId;
  wardId?: mongoose.Types.ObjectId;
  assignedBy: mongoose.Types.ObjectId;
  startDate: Date;
  endDate?: Date;
  isActive: boolean;
}

const EmployeeAssignmentSchema = new Schema<IEmployeeAssignment>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
    teamId: { type: Schema.Types.ObjectId, ref: 'Team' },
    supervisorId: { type: Schema.Types.ObjectId, ref: 'Supervisor' },
    wardId: { type: Schema.Types.ObjectId, ref: 'Ward' },
    assignedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    startDate: { type: Date, default: Date.now },
    endDate: { type: Date },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);
EmployeeAssignmentSchema.index({ organizationId: 1, employeeId: 1, isActive: 1 });

export const EmployeeAssignment = mongoose.model<IEmployeeAssignment>(
  'EmployeeAssignment',
  EmployeeAssignmentSchema
);

