'use client';

import React, { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { DataTable } from '@/components/ui/DataTable';

interface AuditRow {
  _id: string;
  actorEmail?: string;
  actorRole?: string;
  action: string;
  resource: string;
  resourceId?: string;
  ipAddress?: string;
  timestamp: string;
}

export default function AuditLogsPage() {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    setLoading(true);
    apiFetch<AuditRow[]>(`/audit-logs?page=${page}&limit=25`).then((res) => {
      if (res.success && res.data) {
        setRows(res.data);
        setTotalPages(res.meta?.totalPages || 1);
      }
      setLoading(false);
    });
  }, [page]);

  return (
    <div className="space-y-4">
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <h2 className="text-sm font-bold text-slate-900">Security & Operational Audit Logs</h2>
        <p className="text-xs text-slate-500">
          Immutable log of logins, employee/vehicle changes, task verifications, and SOS resolutions
        </p>
      </div>

      <DataTable
        isLoading={loading}
        data={rows}
        page={page}
        totalPages={totalPages}
        onPageChange={setPage}
        columns={[
          {
            key: 'time',
            header: 'Timestamp (IST)',
            render: (r) =>
              new Date(r.timestamp).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
          },
          { key: 'actor', header: 'Actor', render: (r) => r.actorEmail || 'System' },
          { key: 'role', header: 'Role', render: (r) => r.actorRole || '—' },
          { key: 'action', header: 'Action', render: (r) => <span className="font-mono text-xs font-bold">{r.action}</span> },
          { key: 'resource', header: 'Resource', render: (r) => r.resource },
          { key: 'ip', header: 'IP', render: (r) => r.ipAddress || '—' },
        ]}
      />
    </div>
  );
}

