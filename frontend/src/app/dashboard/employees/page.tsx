'use client';

import React, { useEffect, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { UserRole } from '@municipal/shared';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/useAuthStore';
import { DataTable } from '@/components/ui/DataTable';
import { DutyBadge } from '@/components/ui/Badges';

interface EmployeeRow {
  _id: string;
  employeeCode: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  designation: string;
  dutyStatus: string;
  todayDistanceMeters: number;
  departmentId?: { _id: string; name: string };
  supervisorId?: { _id: string; name: string };
  wardId?: { _id: string; name: string; wardNumber: string };
}

export default function EmployeesPage() {
  const { demoMode, addToast } = useAuthStore();
  const [rows, setRows] = useState<EmployeeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);

  const [departments, setDepartments] = useState<Array<{ _id: string; name: string }>>([]);
  const [supervisors, setSupervisors] = useState<Array<{ _id: string; name: string }>>([]);
  const [wards, setWards] = useState<Array<{ _id: string; name: string; wardNumber: string }>>([]);

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    employeeCode: '',
    role: UserRole.FIELD_WORKER,
    departmentId: '',
    supervisorId: '',
    wardId: '',
    designation: 'Field Worker',
    password: 'Password@123',
  });

  const loadEmployees = async () => {
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      limit: '20',
    });
    if (!demoMode) params.set('isSimulated', 'false');
    if (search) params.set('search', search);

    const res = await apiFetch<EmployeeRow[]>(`/employees?${params.toString()}`);
    if (res.success && res.data) {
      setRows(res.data);
      setTotalPages(res.meta?.totalPages || 1);
    }
    setLoading(false);
  };

  useEffect(() => {
    void loadEmployees();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, demoMode]);

  useEffect(() => {
    Promise.all([
      apiFetch<Array<{ _id: string; name: string }>>('/org/departments'),
      apiFetch<Array<{ _id: string; name: string }>>('/org/supervisors'),
      apiFetch<Array<{ _id: string; name: string; wardNumber: string }>>('/org/wards'),
    ]).then(([d, s, w]) => {
      if (d.success && d.data) {
        setDepartments(d.data);
        if (d.data[0]) setForm((f) => ({ ...f, departmentId: f.departmentId || d.data![0]._id }));
      }
      if (s.success && s.data) setSupervisors(s.data);
      if (w.success && w.data) setWards(w.data);
    });
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch('/employees', {
      method: 'POST',
      body: JSON.stringify({
        ...form,
        supervisorId: form.supervisorId || undefined,
        wardId: form.wardId || undefined,
      }),
    });
    if (res.success) {
      addToast({ type: 'success', title: 'Employee created successfully' });
      setShowModal(false);
      void loadEmployees();
    } else {
      addToast({ type: 'error', title: res.error?.message || 'Failed to create employee' });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void loadEmployees()}
              placeholder="Search name, code, email..."
              className="pl-9 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg w-64"
            />
          </div>
          <button
            onClick={() => void loadEmployees()}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 hover:bg-slate-50"
          >
            Search
          </button>
        </div>

        <button
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0b1426] text-white text-xs font-semibold hover:bg-[#13203b]"
        >
          <Plus className="h-4 w-4" /> Add Employee
        </button>
      </div>

      <DataTable
        isLoading={loading}
        data={rows}
        page={page}
        totalPages={totalPages}
        onPageChange={setPage}
        columns={[
          { key: 'code', header: 'Code', render: (r) => <span className="font-mono text-xs font-semibold">{r.employeeCode}</span> },
          {
            key: 'name',
            header: 'Employee',
            render: (r) => (
              <div>
                <p className="font-semibold text-slate-900">{r.name}</p>
                <p className="text-xs text-slate-500">{r.designation}</p>
              </div>
            ),
          },
          { key: 'dept', header: 'Department', render: (r) => r.departmentId?.name || '—' },
          { key: 'sup', header: 'Supervisor', render: (r) => r.supervisorId?.name || '—' },
          { key: 'ward', header: 'Ward', render: (r) => r.wardId ? `${r.wardId.wardNumber}` : '—' },
          { key: 'duty', header: 'Duty Status', render: (r) => <DutyBadge status={r.dutyStatus} /> },
          {
            key: 'dist',
            header: 'Today Distance',
            render: (r) => `${((r.todayDistanceMeters || 0) / 1000).toFixed(2)} km`,
          },
        ]}
      />

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">Create Municipal Employee</h3>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="grid grid-cols-2 gap-3 text-sm">
              <input
                required
                placeholder="Full Name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="col-span-2 border border-slate-200 rounded-lg px-3 py-2"
              />
              <input
                required
                type="email"
                placeholder="Email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="border border-slate-200 rounded-lg px-3 py-2"
              />
              <input
                required
                placeholder="Phone"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="border border-slate-200 rounded-lg px-3 py-2"
              />
              <input
                required
                placeholder="Employee Code (e.g. EMP-105)"
                value={form.employeeCode}
                onChange={(e) => setForm({ ...form, employeeCode: e.target.value })}
                className="border border-slate-200 rounded-lg px-3 py-2"
              />
              <input
                required
                placeholder="Designation"
                value={form.designation}
                onChange={(e) => setForm({ ...form, designation: e.target.value })}
                className="border border-slate-200 rounded-lg px-3 py-2"
              />
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
                className="border border-slate-200 rounded-lg px-3 py-2"
              >
                <option value={UserRole.FIELD_WORKER}>Field Worker</option>
                <option value={UserRole.VEHICLE_DRIVER}>Vehicle Driver</option>
                <option value={UserRole.SUPERVISOR}>Supervisor</option>
                <option value={UserRole.DEPARTMENT_ADMIN}>Department Admin</option>
              </select>
              <select
                required
                value={form.departmentId}
                onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
                className="border border-slate-200 rounded-lg px-3 py-2"
              >
                <option value="">Select Department</option>
                {departments.map((d) => (
                  <option key={d._id} value={d._id}>{d.name}</option>
                ))}
              </select>
              <select
                value={form.supervisorId}
                onChange={(e) => setForm({ ...form, supervisorId: e.target.value })}
                className="border border-slate-200 rounded-lg px-3 py-2"
              >
                <option value="">Assign Supervisor (Optional)</option>
                {supervisors.map((s) => (
                  <option key={s._id} value={s._id}>{s.name}</option>
                ))}
              </select>
              <select
                value={form.wardId}
                onChange={(e) => setForm({ ...form, wardId: e.target.value })}
                className="border border-slate-200 rounded-lg px-3 py-2"
              >
                <option value="">Assign Ward (Optional)</option>
                {wards.map((w) => (
                  <option key={w._id} value={w._id}>{w.wardNumber} — {w.name}</option>
                ))}
              </select>
              <div className="col-span-2 flex justify-end gap-2 mt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-xs font-semibold border border-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold bg-[#0b1426] text-white rounded-lg"
                >
                  Create Employee
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

