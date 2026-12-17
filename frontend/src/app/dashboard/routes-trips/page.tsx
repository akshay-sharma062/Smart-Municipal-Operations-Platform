'use client';

import React, { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { DataTable } from '@/components/ui/DataTable';
import { StatusPill } from '@/components/ui/Badges';

interface TripRow {
  _id: string;
  status: string;
  startTime: string;
  endTime?: string;
  distanceKm: number;
  idleMinutes: number;
  deviationCount: number;
  vehicleId?: { registrationNumber: string; category: string };
  driverId?: { name: string; employeeCode: string };
  routeId?: { name: string };
}

export default function RoutesTripsPage() {
  const [trips, setTrips] = useState<TripRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<TripRow[]>('/fleet/trips?limit=50').then((res) => {
      if (res.success && res.data) setTrips(res.data);
      setLoading(false);
    });
  }, []);

  return (
    <div className="space-y-4">
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <h2 className="text-sm font-bold text-slate-900">Routes & Vehicle Trips</h2>
        <p className="text-xs text-slate-500">
          Planned municipal collection routes, active trips, distance travelled, and route deviations
        </p>
      </div>

      <DataTable
        isLoading={loading}
        data={trips}
        columns={[
          {
            key: 'veh',
            header: 'Vehicle',
            render: (r) => (
              <div>
                <p className="font-mono font-bold text-slate-900">
                  {r.vehicleId?.registrationNumber || '—'}
                </p>
                <p className="text-xs text-slate-500">{r.vehicleId?.category}</p>
              </div>
            ),
          },
          { key: 'driver', header: 'Driver', render: (r) => r.driverId?.name || '—' },
          { key: 'route', header: 'Assigned Route', render: (r) => r.routeId?.name || 'Ad-hoc Trip' },
          {
            key: 'start',
            header: 'Start Time (IST)',
            render: (r) => new Date(r.startTime).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
          },
          {
            key: 'dist',
            header: 'Distance',
            render: (r) => `${(r.distanceKm || 0).toFixed(2)} km`,
          },
          {
            key: 'status',
            header: 'Trip Status',
            render: (r) => (
              <StatusPill
                label={r.status}
                variant={r.status === 'IN_PROGRESS' ? 'info' : 'success'}
              />
            ),
          },
        ]}
      />
    </div>
  );
}

