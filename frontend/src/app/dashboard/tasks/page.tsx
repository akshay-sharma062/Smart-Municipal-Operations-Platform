'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, Plus, X, XCircle } from 'lucide-react';
import { TaskPriority, TaskStatus } from '@municipal/shared';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/useAuthStore';
import { DataTable } from '@/components/ui/DataTable';
import { PriorityBadge, TaskStatusBadge } from '@/components/ui/Badges';

interface TaskRow {
  _id: string;
  taskCode: string;
  title: string;
  priority: TaskPriority;
  status: TaskStatus;
  workLocation: string;
  deadline: string;
  departmentId?: { name: string };
  assignedWorkers?: Array<{ name: string }>;
}

export default function TasksPage() {
  const { addToast } = useAuthStore();
  const [rows, setRows] = useState<TaskRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [departments, setDepartments] = useState<Array<{ _id: string; name: string }>>([]);
  const [workers, setWorkers] = useState<Array<{ _id: string; name: string }>>([]);

  const [form, setForm] = useState({
    title: '',
    description: '',
    departmentId: '',
    assignedWorkerId: '',
    priority: TaskPriority.HIGH,
    workLocation: 'Sector 4 Main Road, Jaipur',
    latitude: 26.9124,
    longitude: 75.7873,
    deadline: new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 16),
  });

  const loadTasks = async () => {
    setLoading(true);
    const res = await apiFetch<TaskRow[]>('/tasks?limit=50');
    if (res.success && res.data) setRows(res.data);
    setLoading(false);
  };

  useEffect(() => {
    void loadTasks();
    Promise.all([
      apiFetch<Array<{ _id: string; name: string }>>('/org/departments'),
      apiFetch<Array<{ _id: string; name: string }>>('/employees?limit=50'),
    ]).then(([d, w]) => {
      if (d.success && d.data) {
        setDepartments(d.data);
        if (d.data[0]) setForm((f) => ({ ...f, departmentId: d.data![0]._id }));
      }
      if (w.success && w.data) setWorkers(w.data);
    });
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch('/tasks', {
      method: 'POST',
      body: JSON.stringify({
        title: form.title,
        description: form.description,
        departmentId: form.departmentId,
        assignedWorkers: form.assignedWorkerId ? [form.assignedWorkerId] : [],
        priority: form.priority,
        workLocation: form.workLocation,
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        deadline: new Date(form.deadline).toISOString(),
      }),
    });
    if (res.success) {
      addToast({ type: 'success', title: 'Task created and assigned' });
      setShowModal(false);
      void loadTasks();
    } else {
      addToast({ type: 'error', title: res.error?.message || 'Failed to create task' });
    }
  };

  const verifyTask = async (id: string, approved: boolean) => {
    const res = await apiFetch(`/tasks/${id}/verify`, {
      method: 'PATCH',
      body: JSON.stringify({ approved }),
    });
    if (res.success) {
      addToast({ type: 'success', title: approved ? 'Task Verified' : 'Task Rejected' });
      void loadTasks();
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Tasks & Municipal Work Orders</h2>
          <p className="text-xs text-slate-500">
            Assign field tasks, track progress, inspect photos, and verify completion
          </p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0b1426] text-white text-xs font-semibold hover:bg-[#13203b]"
        >
          <Plus className="h-4 w-4" /> Create Work Order
        </button>
      </div>

      <DataTable
        isLoading={loading}
        data={rows}
        columns={[
          { key: 'code', header: 'Task ID', render: (r) => <span className="font-mono text-xs font-bold">{r.taskCode}</span> },
          {
            key: 'title',
            header: 'Work Order',
            render: (r) => (
              <div>
                <p className="font-semibold text-slate-900">{r.title}</p>
                <p className="text-xs text-slate-500">{r.workLocation}</p>
              </div>
            ),
          },
          { key: 'dept', header: 'Department', render: (r) => r.departmentId?.name || '—' },
          {
            key: 'workers',
            header: 'Assigned',
            render: (r) => r.assignedWorkers?.map((w) => w.name).join(', ') || 'Unassigned',
          },
          { key: 'prio', header: 'Priority', render: (r) => <PriorityBadge priority={r.priority} /> },
          { key: 'status', header: 'Status', render: (r) => <TaskStatusBadge status={r.status} /> },
          {
            key: 'actions',
            header: 'Verification',
            render: (r) =>
              r.status === TaskStatus.COMPLETED ? (
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => void verifyTask(r._id, true)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-50 text-emerald-700 text-xs font-semibold hover:bg-emerald-100"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Verify
                  </button>
                  <button
                    onClick={() => void verifyTask(r._id, false)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Reject
                  </button>
                </div>
              ) : (
                <span className="text-xs text-slate-400">—</span>
              ),
          },
        ]}
      />

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">Create Work Order</h3>
              <button onClick={() => setShowModal(false)}><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleCreate} className="grid grid-cols-2 gap-3 text-sm">
              <input
                required
                placeholder="Task Title"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="col-span-2 border border-slate-200 rounded-lg px-3 py-2"
              />
              <textarea
                required
                placeholder="Description & Instructions"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="col-span-2 border border-slate-200 rounded-lg px-3 py-2"
                rows={2}
              />
              <select
                value={form.departmentId}
                onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
                className="border border-slate-200 rounded-lg px-3 py-2"
              >
                {departments.map((d) => (
                  <option key={d._id} value={d._id}>{d.name}</option>
                ))}
              </select>
              <select
                value={form.assignedWorkerId}
                onChange={(e) => setForm({ ...form, assignedWorkerId: e.target.value })}
                className="border border-slate-200 rounded-lg px-3 py-2"
              >
                <option value="">Assign Worker</option>
                {workers.map((w) => (
                  <option key={w._id} value={w._id}>{w.name}</option>
                ))}
              </select>
              <input
                required
                placeholder="Work Location"
                value={form.workLocation}
                onChange={(e) => setForm({ ...form, workLocation: e.target.value })}
                className="col-span-2 border border-slate-200 rounded-lg px-3 py-2"
              />
              <input
                type="datetime-local"
                value={form.deadline}
                onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                className="border border-slate-200 rounded-lg px-3 py-2"
              />
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value as TaskPriority })}
                className="border border-slate-200 rounded-lg px-3 py-2"
              >
                {Object.values(TaskPriority).map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
              <div className="col-span-2 flex justify-end gap-2 mt-2">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 text-xs font-semibold border border-slate-200 rounded-lg">Cancel</button>
                <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#0b1426] text-white rounded-lg">Assign Task</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

