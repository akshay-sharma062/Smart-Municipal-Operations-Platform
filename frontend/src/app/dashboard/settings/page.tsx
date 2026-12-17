'use client';

import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/useAuthStore';

interface OrgSettings {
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
}

export default function SettingsPage() {
  const { addToast } = useAuthStore();
  const [org, setOrg] = useState<OrgSettings | null>(null);

  useEffect(() => {
    apiFetch<OrgSettings>('/org/settings').then((res) => {
      if (res.success && res.data) setOrg(res.data);
    });
  }, []);

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!org) return;
    const res = await apiFetch('/org/settings', {
      method: 'PATCH',
      body: JSON.stringify(org),
    });
    if (res.success) {
      addToast({ type: 'success', title: 'Organization settings updated' });
    } else {
      addToast({ type: 'error', title: res.error?.message || 'Failed to save settings' });
    }
  };

  if (!org) return <div className="h-64 bg-white rounded-xl animate-pulse" />;

  return (
    <form onSubmit={saveSettings} className="max-w-2xl bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-5">
      <div>
        <h2 className="text-base font-bold text-slate-900">Organization & GPS Engine Settings</h2>
        <p className="text-xs text-slate-500">
          Multi-city tenant boundary configuration and GPS tracking parameters
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 text-sm">
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Organization Name</label>
          <input
            value={org.name}
            onChange={(e) => setOrg({ ...org, name: e.target.value })}
            className="w-full border border-slate-200 rounded-lg px-3 py-2"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Timezone</label>
          <input
            value={org.timezone}
            onChange={(e) => setOrg({ ...org, timezone: e.target.value })}
            className="w-full border border-slate-200 rounded-lg px-3 py-2"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">GPS Interval (sec)</label>
          <input
            type="number"
            value={org.settings.gpsDefaultIntervalSeconds}
            onChange={(e) =>
              setOrg({
                ...org,
                settings: { ...org.settings, gpsDefaultIntervalSeconds: Number(e.target.value) },
              })
            }
            className="w-full border border-slate-200 rounded-lg px-3 py-2"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Min Movement (meters)</label>
          <input
            type="number"
            value={org.settings.gpsMinMovementMeters}
            onChange={(e) =>
              setOrg({
                ...org,
                settings: { ...org.settings, gpsMinMovementMeters: Number(e.target.value) },
              })
            }
            className="w-full border border-slate-200 rounded-lg px-3 py-2"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Stale Threshold (sec)</label>
          <input
            type="number"
            value={org.settings.gpsStaleThresholdSeconds}
            onChange={(e) =>
              setOrg({
                ...org,
                settings: { ...org.settings, gpsStaleThresholdSeconds: Number(e.target.value) },
              })
            }
            className="w-full border border-slate-200 rounded-lg px-3 py-2"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">History Retention (days)</label>
          <input
            type="number"
            value={org.settings.gpsRetentionDays}
            onChange={(e) =>
              setOrg({
                ...org,
                settings: { ...org.settings, gpsRetentionDays: Number(e.target.value) },
              })
            }
            className="w-full border border-slate-200 rounded-lg px-3 py-2"
          />
        </div>
      </div>

      <button
        type="submit"
        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0b1426] text-white text-xs font-semibold hover:bg-[#13203b]"
      >
        <Save className="h-4 w-4" /> Save Configuration
      </button>
    </form>
  );
}

