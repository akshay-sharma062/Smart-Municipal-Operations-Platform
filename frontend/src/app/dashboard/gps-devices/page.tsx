'use client';

import React, { useEffect, useState } from 'react';
import { Cpu, Plus, Radio, X } from 'lucide-react';
import { GpsProtocol } from '@municipal/shared';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/useAuthStore';
import { DataTable } from '@/components/ui/DataTable';
import { StatusPill } from '@/components/ui/Badges';

interface DeviceRow {
  _id: string;
  deviceId: string;
  imei: string;
  manufacturer: string;
  model: string;
  protocol: GpsProtocol;
  status: string;
  lastCommunication?: string;
  assignedVehicleId?: { _id: string; registrationNumber: string };
}

export default function GpsDevicesPage() {
  const { addToast } = useAuthStore();
  const [rows, setRows] = useState<DeviceRow[]>([]);
  const [vehicles, setVehicles] = useState<Array<{ _id: string; registrationNumber: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [createdKey, setCreatedKey] = useState<string | null>(null);

  const [form, setForm] = useState({
    deviceId: '',
    imei: '',
    manufacturer: 'Teltonika',
    model: 'FMB920',
    protocol: GpsProtocol.HTTP_WEBHOOK,
    assignedVehicleId: '',
  });

  const loadDevices = async () => {
    setLoading(true);
    const [devRes, vehRes] = await Promise.all([
      apiFetch<DeviceRow[]>('/gps-devices?limit=50'),
      apiFetch<Array<{ _id: string; registrationNumber: string }>>('/vehicles?limit=100'),
    ]);
    if (devRes.success && devRes.data) setRows(devRes.data);
    if (vehRes.success && vehRes.data) setVehicles(vehRes.data);
    setLoading(false);
  };

  useEffect(() => {
    void loadDevices();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch<{ device: DeviceRow; apiKey: string }>('/gps-devices', {
      method: 'POST',
      body: JSON.stringify({
        ...form,
        assignedVehicleId: form.assignedVehicleId || undefined,
      }),
    });
    if (res.success && res.data) {
      setCreatedKey(res.data.apiKey);
      addToast({ type: 'success', title: 'GPS Device registered' });
      void loadDevices();
    } else {
      addToast({ type: 'error', title: res.error?.message || 'Registration failed' });
    }
  };

  const simulatePacket = async (device: DeviceRow) => {
    if (!device.assignedVehicleId) {
      addToast({ type: 'warning', title: 'Assign this device to a vehicle first' });
      return;
    }
    const res = await apiFetch('/gps-gateway/simulate', {
      method: 'POST',
      body: JSON.stringify({
        deviceId: device.deviceId,
        latitude: 26.9124 + (Math.random() - 0.5) * 0.01,
        longitude: 75.7873 + (Math.random() - 0.5) * 0.01,
        speed: 32,
        heading: 120,
        ignition: true,
        source: 'HARDWARE_GPS',
        isSimulated: false,
      }),
    });
    if (res.success) {
      addToast({
        type: 'success',
        title: `Hardware packet ingested for ${device.assignedVehicleId.registrationNumber}`,
      });
      void loadDevices();
    } else {
      addToast({ type: 'error', title: res.error?.message || 'Simulation failed' });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-sm font-bold text-slate-900">GPS Hardware Device Gateway</h2>
          <p className="text-xs text-slate-500">
            Vendor-independent IMEI registration, API key provisioning, and heartbeat monitoring
          </p>
        </div>
        <button
          onClick={() => {
            setCreatedKey(null);
            setShowModal(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0b1426] text-white text-xs font-semibold hover:bg-[#13203b]"
        >
          <Plus className="h-4 w-4" /> Register GPS Device
        </button>
      </div>

      <DataTable
        isLoading={loading}
        data={rows}
        columns={[
          {
            key: 'id',
            header: 'Device ID',
            render: (r) => (
              <div className="flex items-center gap-2">
                <Cpu className="h-4 w-4 text-slate-400" />
                <span className="font-mono text-xs font-bold">{r.deviceId}</span>
              </div>
            ),
          },
          { key: 'imei', header: 'IMEI', render: (r) => <span className="font-mono text-xs">{r.imei}</span> },
          { key: 'hw', header: 'Hardware', render: (r) => `${r.manufacturer} ${r.model}` },
          { key: 'proto', header: 'Protocol', render: (r) => <span className="text-xs">{r.protocol}</span> },
          {
            key: 'veh',
            header: 'Assigned Vehicle',
            render: (r) => r.assignedVehicleId?.registrationNumber || 'Unassigned',
          },
          {
            key: 'status',
            header: 'Status',
            render: (r) => (
              <StatusPill
                label={r.status}
                variant={r.status === 'ONLINE' ? 'success' : r.status === 'OFFLINE' ? 'danger' : 'neutral'}
              />
            ),
          },
          {
            key: 'actions',
            header: 'Test Packet',
            render: (r) => (
              <button
                onClick={() => void simulatePacket(r)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-sky-50 text-sky-700 hover:bg-sky-100 text-xs font-medium"
              >
                <Radio className="h-3 w-3" /> Send Test Packet
              </button>
            ),
          },
        ]}
      />

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">Register GPS Hardware Device</h3>
              <button onClick={() => setShowModal(false)}><X className="h-5 w-5 text-slate-400" /></button>
            </div>

            {createdKey ? (
              <div className="space-y-3">
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                  <p className="font-bold mb-1">Device Registered! Save this API Key now:</p>
                  <code className="block p-2 bg-white rounded border border-emerald-200 font-mono break-all">
                    {createdKey}
                  </code>
                </div>
                <button
                  onClick={() => setShowModal(false)}
                  className="w-full py-2 rounded-lg bg-[#0b1426] text-white text-xs font-semibold"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleCreate} className="grid grid-cols-2 gap-3 text-sm">
                <input
                  required
                  placeholder="Device ID (e.g. GPS-JNN-205)"
                  value={form.deviceId}
                  onChange={(e) => setForm({ ...form, deviceId: e.target.value })}
                  className="border border-slate-200 rounded-lg px-3 py-2"
                />
                <input
                  required
                  placeholder="IMEI (15 digits)"
                  value={form.imei}
                  onChange={(e) => setForm({ ...form, imei: e.target.value })}
                  className="border border-slate-200 rounded-lg px-3 py-2"
                />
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
                <select
                  value={form.protocol}
                  onChange={(e) => setForm({ ...form, protocol: e.target.value as GpsProtocol })}
                  className="border border-slate-200 rounded-lg px-3 py-2"
                >
                  {Object.values(GpsProtocol).map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
                <select
                  value={form.assignedVehicleId}
                  onChange={(e) => setForm({ ...form, assignedVehicleId: e.target.value })}
                  className="border border-slate-200 rounded-lg px-3 py-2"
                >
                  <option value="">Assign Vehicle (Optional)</option>
                  {vehicles.map((v) => (
                    <option key={v._id} value={v._id}>{v.registrationNumber}</option>
                  ))}
                </select>
                <div className="col-span-2 flex justify-end gap-2 mt-2">
                  <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 text-xs font-semibold border border-slate-200 rounded-lg">Cancel</button>
                  <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#0b1426] text-white rounded-lg">Register Device</button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

