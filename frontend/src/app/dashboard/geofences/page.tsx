'use client';

import React, { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { GeofenceType } from '@municipal/shared';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/useAuthStore';
import { DataTable } from '@/components/ui/DataTable';
import { StatusPill } from '@/components/ui/Badges';

interface GeofenceRow {
  _id: string;
  name: string;
  type: GeofenceType;
  radiusMeters?: number;
  toleranceMeters: number;
  alertOnEntry: boolean;
  alertOnExit: boolean;
  isActive: boolean;
  departmentId?: { name: string };
}

export default function GeofencesPage() {
  const { addToast } = useAuthStore();
  const [rows, setRows] = useState<GeofenceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  const [form, setForm] = useState({
    name: '',
    type: GeofenceType.CIRCLE,
    centerLat: 26.9124,
    centerLng: 75.7873,
    radiusMeters: 300,
    alertOnEntry: true,
    alertOnExit: true,
  });

  const load = async () => {
    setLoading(true);
    const res = await apiFetch<GeofenceRow[]>('/geofences');
    if (res.success && res.data) setRows(res.data);
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch('/geofences', {
      method: 'POST',
      body: JSON.stringify({
        name: form.name,
        type: GeofenceType.CIRCLE,
        center: [Number(form.centerLng), Number(form.centerLat)],
        radiusMeters: Number(form.radiusMeters),
        alertOnEntry: form.alertOnEntry,
        alertOnExit: form.alertOnExit,
      }),
    });
    if (res.success) {
      addToast({ type: 'success', title: 'Geofence created' });
      setShowModal(false);
      void load();
    } else {
      addToast({ type: 'error', title: res.error?.message || 'Failed to create geofence' });
    }
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/geofences/${id}`, { method: 'DELETE' });
    addToast({ type: 'info', title: 'Geofence deleted' });
    void load();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Geofences & Zone Boundaries</h2>
          <p className="text-xs text-slate-500">
            Configure circular and polygon geofences with accuracy-checked entry/exit alerts
          </p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0b1426] text-white text-xs font-semibold hover:bg-[#13203b]"
        >
          <Plus className="h-4 w-4" /> Create Geofence
        </button>
      </div>

      <DataTable
        isLoading={loading}
        data={rows}
        columns={[
          { key: 'name', header: 'Geofence Name', render: (r) => <span className="font-semibold text-slate-900">{r.name}</span> },
          { key: 'type', header: 'Type', render: (r) => <StatusPill label={r.type} variant="info" /> },
          {
            key: 'radius',
            header: 'Radius / Tolerance',
            render: (r) => r.radiusMeters ? `${r.radiusMeters}m (±${r.toleranceMeters}m)` : `Polygon (±${r.toleranceMeters}m)`,
          },
          {
            key: 'alerts',
            header: 'Triggers',
            render: (r) => `${r.alertOnEntry ? 'Entry ' : ''}${r.alertOnExit ? 'Exit' : ''}`,
          },
          {
            key: 'actions',
            header: 'Actions',
            render: (r) => (
              <button
                onClick={() => void handleDelete(r._id)}
                className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            ),
          },
        ]}
      />

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">Create Circular Geofence</h3>
              <button onClick={() => setShowModal(false)}><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3 text-sm">
              <input
                required
                placeholder="Geofence Name (e.g. Ward 5 Dumping Yard)"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-3 py-2"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  step="any"
                  required
                  placeholder="Center Latitude"
                  value={form.centerLat}
                  onChange={(e) => setForm({ ...form, centerLat: Number(e.target.value) })}
                  className="border border-slate-200 rounded-lg px-3 py-2"
                />
                <input
                  type="number"
                  step="any"
                  required
                  placeholder="Center Longitude"
                  value={form.centerLng}
                  onChange={(e) => setForm({ ...form, centerLng: Number(e.target.value) })}
                  className="border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <input
                type="number"
                required
                placeholder="Radius (meters)"
                value={form.radiusMeters}
                onChange={(e) => setForm({ ...form, radiusMeters: Number(e.target.value) })}
                className="w-full border border-slate-200 rounded-lg px-3 py-2"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 text-xs font-semibold border border-slate-200 rounded-lg">Cancel</button>
                <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#0b1426] text-white rounded-lg">Save Geofence</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

