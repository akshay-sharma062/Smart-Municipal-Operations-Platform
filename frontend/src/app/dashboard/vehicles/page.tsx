'use client';

import React, { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { PrimaryTrackingSource, VehicleCategory } from '@municipal/shared';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/useAuthStore';
import { DataTable } from '@/components/ui/DataTable';
import { StatusPill } from '@/components/ui/Badges';

interface VehicleRow {
  _id: string;
  registrationNumber: string;
  category: VehicleCategory;
  manufacturer: string;
  model: string;
  primaryTrackingSource: PrimaryTrackingSource;
  status: string;
  departmentId?: { name: string };
  assignedDriverId?: { name: string; employeeCode: string };
  assignedGpsDeviceId?: { deviceId: string; status: string };
}

export default function VehiclesPage() {
  const { addToast } = useAuthStore();
  const [rows, setRows] = useState<VehicleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [showModal, setShowModal] = useState(false);
  const [departments, setDepartments] = useState<Array<{ _id: string; name: string }>>([]);

  const [form, setForm] = useState({
    registrationNumber: '',
    category: VehicleCategory.GARBAGE_TRUCK,
    manufacturer: 'Tata',
    model: 'Ace Hopper',
    departmentId: '',
    primaryTrackingSource: PrimaryTrackingSource.HARDWARE_GPS,
    fuelType: 'DIESEL',
  });

  const loadVehicles = async () => {
    setLoading(true);
    const res = await apiFetch<VehicleRow[]>(`/vehicles?page=${page}&limit=20`);
    if (res.success && res.data) {
      setRows(res.data);
      setTotalPages(res.meta?.totalPages || 1);
    }
    setLoading(false);
  };

  useEffect(() => {
    void loadVehicles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  useEffect(() => {
    apiFetch<Array<{ _id: string; name: string }>>('/org/departments').then((res) => {
      if (res.success && res.data) {
        setDepartments(res.data);
        if (res.data[0]) setForm((f) => ({ ...f, departmentId: res.data![0]._id }));
      }
    });
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch('/vehicles', {
      method: 'POST',
      body: JSON.stringify(form),
    });
    if (res.success) {
      addToast({ type: 'success', title: 'Vehicle added to fleet' });
      setShowModal(false);
      void loadVehicles();
    } else {
      addToast({ type: 'error', title: res.error?.message || 'Failed to add vehicle' });
    }
  };

  const toggleSource = async (v: VehicleRow) => {
    const next =
      v.primaryTrackingSource === PrimaryTrackingSource.HARDWARE_GPS
        ? PrimaryTrackingSource.DRIVER_MOBILE_GPS
        : PrimaryTrackingSource.HARDWARE_GPS;
    const res = await apiFetch(`/vehicles/${v._id}/primary-source`, {
      method: 'PATCH',
      body: JSON.stringify({ primaryTrackingSource: next }),
    });
    if (res.success) {
      addToast({ type: 'info', title: `Primary GPS source switched to ${next}` });
      void loadVehicles();
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Municipal Fleet Management</h2>
          <p className="text-xs text-slate-500">
            Manage vehicles, driver assignments, and primary GPS source priority
          </p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0b1426] text-white text-xs font-semibold hover:bg-[#13203b]"
        >
          <Plus className="h-4 w-4" /> Register Vehicle
        </button>
      </div>

      <DataTable
        isLoading={loading}
        data={rows}
        page={page}
        totalPages={totalPages}
        onPageChange={setPage}
        columns={[
          {
            key: 'reg',
            header: 'Registration',
            render: (r) => <span className="font-mono font-bold text-slate-900">{r.registrationNumber}</span>,
          },
          {
            key: 'cat',
            header: 'Category',
            render: (r) => (
              <div>
                <p className="font-medium text-slate-800">{r.category.replace(/_/g, ' ')}</p>
                <p className="text-xs text-slate-500">{r.manufacturer} {r.model}</p>
              </div>
            ),
          },
          { key: 'dept', header: 'Department', render: (r) => r.departmentId?.name || '—' },
          {
            key: 'driver',
            header: 'Assigned Driver',
            render: (r) => r.assignedDriverId ? `${r.assignedDriverId.name}` : 'Unassigned',
          },
          {
            key: 'gps',
            header: 'GPS Device',
            render: (r) =>
              r.assignedGpsDeviceId ? (
                <span className="font-mono text-xs">{r.assignedGpsDeviceId.deviceId}</span>
              ) : (
                <span className="text-xs text-slate-400">None</span>
              ),
          },
          {
            key: 'source',
            header: 'Primary Source',
            render: (r) => (
              <button
                onClick={() => void toggleSource(r)}
                className="text-xs font-medium px-2 py-1 rounded border border-slate-200 hover:bg-slate-100"
                title="Click to toggle primary source"
              >
                {r.primaryTrackingSource.replace(/_/g, ' ')}
              </button>
            ),
          },
          {
            key: 'status',
            header: 'Status',
            render: (r) => (
              <StatusPill
                label={r.status}
                variant={r.status === 'ACTIVE' ? 'success' : 'warning'}
              />
            ),
          },
        ]}
      />

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">Register Municipal Vehicle</h3>
              <button onClick={() => setShowModal(false)}><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleCreate} className="grid grid-cols-2 gap-3 text-sm">
              <input
                required
                placeholder="Registration (e.g. RJ-14-NN-2025)"
                value={form.registrationNumber}
                onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })}
                className="col-span-2 border border-slate-200 rounded-lg px-3 py-2"
              />
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as VehicleCategory })}
                className="border border-slate-200 rounded-lg px-3 py-2"
              >
                {Object.values(VehicleCategory).map((c) => (
                  <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>
                ))}
              </select>
              <select
                required
                value={form.departmentId}
                onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
                className="border border-slate-200 rounded-lg px-3 py-2"
              >
                {departments.map((d) => (
                  <option key={d._id} value={d._id}>{d.name}</option>
                ))}
              </select>
              <input
                required
                placeholder="Manufacturer"
                value={form.manufacturer}
                onChange={(e) => setForm({ ...form, manufacturer: e.target.value })}
                className="border border-slate-200 rounded-lg px-3 py-2"
              />
              <input
                required
                placeholder="Model"
                value={form.model}
                onChange={(e) => setForm({ ...form, model: e.target.value })}
                className="border border-slate-200 rounded-lg px-3 py-2"
              />
              <div className="col-span-2 flex justify-end gap-2 mt-2">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 text-xs font-semibold border border-slate-200 rounded-lg">Cancel</button>
                <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#0b1426] text-white rounded-lg">Save Vehicle</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

