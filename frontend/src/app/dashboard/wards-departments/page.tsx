'use client';

import React, { useEffect, useState } from 'react';
import { Building2, MapPin } from 'lucide-react';
import { apiFetch } from '@/lib/api';

export default function WardsDepartmentsPage() {
  const [departments, setDepartments] = useState<Array<{ _id: string; name: string; code: string }>>([]);
  const [wards, setWards] = useState<
    Array<{ _id: string; wardNumber: string; name: string; zoneId?: { name: string } }>
  >([]);

  useEffect(() => {
    Promise.all([
      apiFetch<Array<{ _id: string; name: string; code: string }>>('/org/departments'),
      apiFetch<Array<{ _id: string; wardNumber: string; name: string; zoneId?: { name: string } }>>('/org/wards'),
    ]).then(([d, w]) => {
      if (d.success && d.data) setDepartments(d.data);
      if (w.success && w.data) setWards(w.data);
    });
  }, []);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
        <div className="flex items-center gap-2 mb-4">
          <Building2 className="h-5 w-5 text-sky-600" />
          <h2 className="text-sm font-bold text-slate-900">Municipal Departments ({departments.length})</h2>
        </div>
        <div className="divide-y divide-slate-100">
          {departments.map((d) => (
            <div key={d._id} className="py-3 flex items-center justify-between text-sm">
              <span className="font-medium text-slate-800">{d.name}</span>
              <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                {d.code}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
        <div className="flex items-center gap-2 mb-4">
          <MapPin className="h-5 w-5 text-emerald-600" />
          <h2 className="text-sm font-bold text-slate-900">Municipal Wards ({wards.length})</h2>
        </div>
        <div className="divide-y divide-slate-100 max-h-[480px] overflow-y-auto pr-2">
          {wards.map((w) => (
            <div key={w._id} className="py-2.5 flex items-center justify-between text-sm">
              <div>
                <p className="font-medium text-slate-800">{w.name}</p>
                <p className="text-xs text-slate-400">{w.zoneId?.name || 'Central Zone'}</p>
              </div>
              <span className="font-mono text-xs px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">
                {w.wardNumber}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

