'use client';

import React, { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import gsap from 'gsap';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Clock,
  ShieldAlert,
  Truck,
  Users,
  WifiOff,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/useAuthStore';

const LiveOperationsMap = dynamic(
  () => import('@/components/map/LiveOperationsMap').then((m) => m.LiveOperationsMap),
  { ssr: false, loading: () => <div className="h-[520px] bg-slate-100 rounded-xl animate-pulse" /> }
);

interface DashboardSummary {
  employees: {
    total: number;
    active: number;
    onDuty: number;
    offline: number;
    gpsPermissionDenied: number;
    staleGps: number;
  };
  vehicles: {
    total: number;
    active: number;
    moving: number;
    idle: number;
    offline: number;
    underMaintenance: number;
  };
  operations: {
    tasksAssignedToday: number;
    tasksInProgress: number;
    tasksCompleted: number;
    overdueTasks: number;
    emergencyAlerts: number;
    activeTrips: number;
  };
}

export default function DashboardOverviewPage() {
  const { demoMode } = useAuthStore();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [departments, setDepartments] = useState<Array<{ _id: string; name: string }>>([]);
  const [wards, setWards] = useState<Array<{ _id: string; name: string; wardNumber: string }>>([]);
  const [deptId, setDeptId] = useState('');
  const [wardId, setWardId] = useState('');
  const [date, setDate] = useState('');
  const cardsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch<Array<{ _id: string; name: string }>>('/org/departments'),
      apiFetch<Array<{ _id: string; name: string; wardNumber: string }>>('/org/wards'),
    ]).then(([d, w]) => {
      if (d.success && d.data) setDepartments(d.data);
      if (w.success && w.data) setWards(w.data);
    });
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    params.set('includeSimulated', String(demoMode));
    if (deptId) params.set('departmentId', deptId);
    if (wardId) params.set('wardId', wardId);
    if (date) params.set('date', date);

    apiFetch<DashboardSummary>(`/dashboard/summary?${params.toString()}`).then((res) => {
      if (res.success && res.data) {
        setSummary(res.data);
      }
    });
  }, [demoMode, deptId, wardId, date]);

  useEffect(() => {
    if (!cardsRef.current || !summary) return;
    gsap.fromTo(
      cardsRef.current.children,
      { opacity: 0, y: 8 },
      { opacity: 1, y: 0, duration: 0.35, stagger: 0.04, ease: 'power2.out' }
    );
  }, [summary]);

  return (
    <div className="space-y-6">
      {/* Control Room Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Municipal Control Room</h2>
          <p className="text-xs text-slate-500">
            Live telemetry & operational metrics across all wards and departments
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
          />
          <select
            value={deptId}
            onChange={(e) => setDeptId(e.target.value)}
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d._id} value={d._id}>
                {d.name}
              </option>
            ))}
          </select>
          <select
            value={wardId}
            onChange={(e) => setWardId(e.target.value)}
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
          >
            <option value="">All Wards</option>
            {wards.map((w) => (
              <option key={w._id} value={w._id}>
                {w.wardNumber} — {w.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* KPI Metric Groups */}
      <div ref={cardsRef} className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Workforce Card */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center">
                <Users className="h-4 w-4" />
              </div>
              <h3 className="text-sm font-bold text-slate-800">Workforce Status</h3>
            </div>
            <span className="text-xs font-semibold text-slate-500">
              Total: {summary?.employees.total ?? '—'}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-100">
              <p className="text-lg font-bold text-emerald-700">{summary?.employees.onDuty ?? 0}</p>
              <p className="text-[11px] text-emerald-800 font-medium">On Duty</p>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
              <p className="text-lg font-bold text-slate-700">{summary?.employees.offline ?? 0}</p>
              <p className="text-[11px] text-slate-600 font-medium">Offline</p>
            </div>
            <div className="p-2.5 rounded-lg bg-amber-50/70 border border-amber-100">
              <p className="text-lg font-bold text-amber-700">{summary?.employees.staleGps ?? 0}</p>
              <p className="text-[11px] text-amber-800 font-medium">Stale GPS</p>
            </div>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span className="flex items-center gap-1">
              <Activity className="h-3.5 w-3.5 text-sky-500" />
              Active Accounts: {summary?.employees.active ?? 0}
            </span>
            <span className="flex items-center gap-1 text-red-600">
              <WifiOff className="h-3.5 w-3.5" />
              GPS Denied: {summary?.employees.gpsPermissionDenied ?? 0}
            </span>
          </div>
        </div>

        {/* Fleet Card */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <Truck className="h-4 w-4" />
              </div>
              <h3 className="text-sm font-bold text-slate-800">Municipal Fleet</h3>
            </div>
            <span className="text-xs font-semibold text-slate-500">
              Total: {summary?.vehicles.total ?? '—'}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-100">
              <p className="text-lg font-bold text-emerald-700">{summary?.vehicles.moving ?? 0}</p>
              <p className="text-[11px] text-emerald-800 font-medium">Moving</p>
            </div>
            <div className="p-2.5 rounded-lg bg-amber-50/70 border border-amber-100">
              <p className="text-lg font-bold text-amber-700">{summary?.vehicles.idle ?? 0}</p>
              <p className="text-[11px] text-amber-800 font-medium">Idle</p>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
              <p className="text-lg font-bold text-slate-700">{summary?.vehicles.offline ?? 0}</p>
              <p className="text-[11px] text-slate-600 font-medium">Offline</p>
            </div>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Active Fleet: {summary?.vehicles.active ?? 0}</span>
            <span className="text-amber-700 font-medium">
              Maintenance: {summary?.vehicles.underMaintenance ?? 0}
            </span>
          </div>
        </div>

        {/* Operations Card */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <ClipboardList className="h-4 w-4" />
              </div>
              <h3 className="text-sm font-bold text-slate-800">Daily Operations</h3>
            </div>
            <span className="text-xs font-semibold text-slate-500">
              Active Trips: {summary?.operations.activeTrips ?? 0}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-2.5 rounded-lg bg-sky-50/70 border border-sky-100">
              <p className="text-lg font-bold text-sky-700">
                {summary?.operations.tasksInProgress ?? 0}
              </p>
              <p className="text-[11px] text-sky-800 font-medium">In Progress</p>
            </div>
            <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-100">
              <p className="text-lg font-bold text-emerald-700">
                {summary?.operations.tasksCompleted ?? 0}
              </p>
              <p className="text-[11px] text-emerald-800 font-medium">Completed</p>
            </div>
            <div className="p-2.5 rounded-lg bg-red-50/70 border border-red-100">
              <p className="text-lg font-bold text-red-700">
                {summary?.operations.emergencyAlerts ?? 0}
              </p>
              <p className="text-[11px] text-red-800 font-medium">Active SOS</p>
            </div>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span className="flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              Assigned Today: {summary?.operations.tasksAssignedToday ?? 0}
            </span>
            <span className="flex items-center gap-1 text-red-600 font-medium">
              <AlertTriangle className="h-3.5 w-3.5" />
              Overdue: {summary?.operations.overdueTasks ?? 0}
            </span>
          </div>
        </div>
      </div>

      {/* Primary Feature: Live Operations Map */}
      <div>
        <div className="flex items-center justify-between mb-2.5">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-sky-600" />
            Live Operations Map
          </h3>
          <span className="text-xs text-slate-500 flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" /> Real-time Socket.IO stream (IST)
          </span>
        </div>
        <LiveOperationsMap heightClass="h-[540px]" />
      </div>
    </div>
  );
}

