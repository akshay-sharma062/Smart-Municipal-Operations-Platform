'use client';

import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { API_URL, apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/useAuthStore';
import { DataTable } from '@/components/ui/DataTable';

interface ReportPayload {
  title: string;
  columns: string[];
  rows: Array<Record<string, unknown>>;
}

const REPORT_TYPES = [
  { id: 'attendance', label: 'Employee Attendance' },
  { id: 'vehicles', label: 'Vehicle Utilization & Trips' },
  { id: 'tasks', label: 'Tasks & Work Orders' },
  { id: 'gps-devices', label: 'GPS Device Health' },
  { id: 'emergency', label: 'Emergency Incidents' },
  { id: 'workforce', label: 'Workforce Distance' },
];

export default function ReportsPage() {
  const { accessToken } = useAuthStore();
  const [reportType, setReportType] = useState('vehicles');
  const [report, setReport] = useState<ReportPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiFetch<ReportPayload>(`/reports/${reportType}`).then((res) => {
      if (res.success && res.data) setReport(res.data);
      setLoading(false);
    });
  }, [reportType]);

  const downloadExport = async (format: 'csv' | 'xlsx' | 'pdf') => {
    const res = await fetch(`${API_URL}/reports/${reportType}/export?format=${format}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${reportType}-report.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const chartData = (report?.rows || []).slice(0, 10).map((r, idx) => ({
    name: String(r[report?.columns[0] || ''] || `#${idx + 1}`).slice(0, 14),
    value:
      Number(r['Distance (km)'] ?? r['Working Minutes'] ?? r['Today Distance (m)'] ?? r['Total Trips'] ?? 1),
  }));

  return (
    <div className="space-y-6">
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-500">Report:</span>
          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
            className="text-sm font-medium border border-slate-200 rounded-lg px-3 py-1.5"
          >
            {REPORT_TYPES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          {(['csv', 'xlsx', 'pdf'] as const).map((fmt) => (
            <button
              key={fmt}
              onClick={() => void downloadExport(fmt)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold uppercase"
            >
              <Download className="h-3.5 w-3.5" /> {fmt}
            </button>
          ))}
        </div>
      </div>

      {chartData.length > 0 && (
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 mb-4">{report?.title} (Top 10)</h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="value" fill="#0284c7" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <DataTable<Record<string, unknown>>
        isLoading={loading}
        data={report?.rows || []}
        columns={(report?.columns || []).map((col) => ({
          key: col,
          header: col,
          render: (r) => <span>{String(r[col] ?? 'Unavailable')}</span>,
        }))}
      />
    </div>
  );
}

