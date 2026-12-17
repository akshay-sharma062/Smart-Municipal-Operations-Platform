'use client';

import React, { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { DataTable } from '@/components/ui/DataTable';
import { StatusPill } from '@/components/ui/Badges';

interface AttendanceRow {
  _id: string;
  date: string;
  checkInTime?: string;
  checkOutTime?: string;
  workingMinutes: number;
  lateArrival: boolean;
  status: string;
  employeeId?: { name: string; employeeCode: string; designation: string };
  departmentId?: { name: string };
}

export default function AttendancePage() {
  const [rows, setRows] = useState<AttendanceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateFilter, setDateFilter] = useState('');

  const load = async () => {
    setLoading(true);
    const q = dateFilter ? `&date=${dateFilter}` : '';
    const res = await apiFetch<AttendanceRow[]>(`/attendance?limit=50${q}`);
    if (res.success && res.data) setRows(res.data);
    setLoading(false);
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateFilter]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Attendance & Duty Logs</h2>
          <p className="text-xs text-slate-500">
            GPS-verified check-in/out records with immutable attendance event history
          </p>
        </div>
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="text-xs border border-slate-200 rounded-lg px-3 py-1.5"
        />
      </div>

      <DataTable
        isLoading={loading}
        data={rows}
        columns={[
          { key: 'date', header: 'Date', render: (r) => <span className="font-mono text-xs">{r.date}</span> },
          {
            key: 'emp',
            header: 'Employee',
            render: (r) => (
              <div>
                <p className="font-semibold text-slate-900">{r.employeeId?.name || '—'}</p>
                <p className="text-xs text-slate-500">{r.employeeId?.employeeCode}</p>
              </div>
            ),
          },
          { key: 'dept', header: 'Department', render: (r) => r.departmentId?.name || '—' },
          {
            key: 'in',
            header: 'Check In (IST)',
            render: (r) =>
              r.checkInTime
                ? new Date(r.checkInTime).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })
                : '—',
          },
          {
            key: 'out',
            header: 'Check Out (IST)',
            render: (r) =>
              r.checkOutTime
                ? new Date(r.checkOutTime).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })
                : 'On Duty',
          },
          {
            key: 'hrs',
            header: 'Working Hours',
            render: (r) => `${(r.workingMinutes / 60).toFixed(1)} hrs`,
          },
          {
            key: 'status',
            header: 'Status',
            render: (r) => (
              <StatusPill
                label={r.lateArrival ? 'LATE' : r.status}
                variant={r.lateArrival ? 'warning' : 'success'}
              />
            ),
          },
        ]}
      />
    </div>
  );
}

