'use client';

import React, { useEffect, useState } from 'react';
import { AlertOctagon, CheckCircle2, ShieldAlert } from 'lucide-react';
import { EmergencyStatus } from '@municipal/shared';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/useAuthStore';
import { StatusPill } from '@/components/ui/Badges';

interface EmergencyRow {
  _id: string;
  reporterName: string;
  message?: string;
  status: EmergencyStatus;
  createdAt: string;
  location: { coordinates: [number, number] };
}

interface NotifRow {
  _id: string;
  title: string;
  message: string;
  eventType: string;
  priority: string;
  isRead: boolean;
  createdAt: string;
}

export default function NotificationsPage() {
  const { addToast } = useAuthStore();
  const [emergencies, setEmergencies] = useState<EmergencyRow[]>([]);
  const [notifications, setNotifications] = useState<NotifRow[]>([]);

  const load = async () => {
    const [eRes, nRes] = await Promise.all([
      apiFetch<EmergencyRow[]>('/emergency'),
      apiFetch<{ items: NotifRow[] }>('/notifications?limit=50'),
    ]);
    if (eRes.success && eRes.data) setEmergencies(eRes.data);
    if (nRes.success && nRes.data) setNotifications(nRes.data.items);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSosAction = async (id: string, action: 'acknowledge' | 'resolve') => {
    const res = await apiFetch(`/emergency/${id}/${action}`, {
      method: 'PATCH',
      body: JSON.stringify({ remarks: 'Handled by Control Room' }),
    });
    if (res.success) {
      addToast({ type: 'success', title: `SOS ${action}d` });
      void load();
    }
  };

  const markAllRead = async () => {
    await apiFetch('/notifications/mark-all-read', { method: 'POST' });
    void load();
  };

  return (
    <div className="space-y-6">
      {/* Emergency SOS Incidents */}
      <div className="bg-white rounded-xl border border-red-200 p-5 shadow-sm">
        <div className="flex items-center gap-2 mb-4">
          <AlertOctagon className="h-5 w-5 text-red-600" />
          <h2 className="text-sm font-bold text-slate-900">Emergency SOS Incidents</h2>
        </div>
        {emergencies.length === 0 ? (
          <p className="text-xs text-slate-500">No SOS incidents recorded.</p>
        ) : (
          <div className="space-y-3">
            {emergencies.map((e) => (
              <div
                key={e._id}
                className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{e.reporterName}</span>
                    <StatusPill
                      label={e.status}
                      variant={
                        e.status === EmergencyStatus.ACTIVE
                          ? 'danger'
                          : e.status === EmergencyStatus.ACKNOWLEDGED
                            ? 'warning'
                            : 'success'
                      }
                    />
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {e.message} • ({e.location.coordinates[1].toFixed(5)},{' '}
                    {e.location.coordinates[0].toFixed(5)})
                  </p>
                </div>
                {e.status !== EmergencyStatus.RESOLVED && (
                  <div className="flex items-center gap-2">
                    {e.status === EmergencyStatus.ACTIVE && (
                      <button
                        onClick={() => void handleSosAction(e._id, 'acknowledge')}
                        className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold"
                      >
                        Acknowledge
                      </button>
                    )}
                    <button
                      onClick={() => void handleSosAction(e._id, 'resolve')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                    >
                      Resolve
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* System Notifications */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-sky-600" />
            <h2 className="text-sm font-bold text-slate-900">Operational Alerts & Notifications</h2>
          </div>
          <button
            onClick={markAllRead}
            className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 hover:underline"
          >
            <CheckCircle2 className="h-3.5 w-3.5" /> Mark all read
          </button>
        </div>
        <div className="divide-y divide-slate-100">
          {notifications.map((n) => (
            <div key={n._id} className="py-3 flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                <p className="text-xs text-slate-600">{n.message}</p>
              </div>
              <span className="text-[11px] text-slate-400 shrink-0">
                {new Date(n.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

