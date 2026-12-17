'use client';

import React from 'react';
import {
  DutyStatus,
  GpsStatus,
  MovementStatus,
  OnlineStatus,
  TaskPriority,
  TaskStatus,
} from '@municipal/shared';

export function StatusPill({
  label,
  variant = 'neutral',
}: {
  label: string;
  variant?: 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'purple';
}) {
  const styles: Record<string, string> = {
    success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    warning: 'bg-amber-50 text-amber-700 border-amber-200',
    danger: 'bg-red-50 text-red-700 border-red-200',
    info: 'bg-sky-50 text-sky-700 border-sky-200',
    purple: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${styles[variant]}`}
    >
      {label}
    </span>
  );
}

export function OnlineBadge({ status }: { status: OnlineStatus | string }) {
  return (
    <StatusPill
      label={status}
      variant={status === OnlineStatus.ONLINE ? 'success' : 'neutral'}
    />
  );
}

export function MovementBadge({ status }: { status: MovementStatus | string }) {
  return (
    <StatusPill
      label={status}
      variant={status === MovementStatus.MOVING ? 'info' : 'warning'}
    />
  );
}

export function DutyBadge({ status }: { status: DutyStatus | string }) {
  return (
    <StatusPill
      label={status.replace('_', ' ')}
      variant={
        status === DutyStatus.ON_DUTY
          ? 'success'
          : status === DutyStatus.ON_BREAK
            ? 'warning'
            : 'neutral'
      }
    />
  );
}

export function GpsBadge({ status }: { status: GpsStatus | string }) {
  const map: Record<string, 'success' | 'warning' | 'danger' | 'neutral'> = {
    [GpsStatus.ACTIVE]: 'success',
    [GpsStatus.STALE]: 'warning',
    [GpsStatus.PERMISSION_DENIED]: 'danger',
    [GpsStatus.UNAVAILABLE]: 'neutral',
  };
  return <StatusPill label={`GPS: ${status.replace('_', ' ')}`} variant={map[status] || 'neutral'} />;
}

export function TaskStatusBadge({ status }: { status: TaskStatus | string }) {
  const map: Record<string, 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'purple'> = {
    [TaskStatus.ASSIGNED]: 'neutral',
    [TaskStatus.ACCEPTED]: 'info',
    [TaskStatus.IN_PROGRESS]: 'purple',
    [TaskStatus.ON_HOLD]: 'warning',
    [TaskStatus.COMPLETED]: 'info',
    [TaskStatus.VERIFIED]: 'success',
    [TaskStatus.REJECTED]: 'danger',
  };
  return <StatusPill label={status.replace('_', ' ')} variant={map[status] || 'neutral'} />;
}

export function PriorityBadge({ priority }: { priority: TaskPriority | string }) {
  const map: Record<string, 'success' | 'warning' | 'danger' | 'info' | 'neutral'> = {
    [TaskPriority.LOW]: 'neutral',
    [TaskPriority.MEDIUM]: 'info',
    [TaskPriority.HIGH]: 'warning',
    [TaskPriority.URGENT]: 'danger',
  };
  return <StatusPill label={priority} variant={map[priority] || 'neutral'} />;
}

