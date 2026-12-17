'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertOctagon,
  Bell,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Home,
  LogOut,
  MapPin,
  Navigation,
  Play,
  Square,
  Truck,
  User,
} from 'lucide-react';
import { DutyStatus, TaskStatus, UserRole } from '@municipal/shared';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/useAuthStore';
import { useGpsTracker } from '@/hooks/useGpsTracker';
import { DutyBadge, GpsBadge, TaskStatusBadge } from '@/components/ui/Badges';

interface TaskItem {
  _id: string;
  taskCode: string;
  title: string;
  workLocation: string;
  status: TaskStatus;
  deadline: string;
}

export default function MobileWorkerPage() {
  const router = useRouter();
  const { user, logout, addToast } = useAuthStore();
  const [tab, setTab] = useState<'home' | 'tasks' | 'attendance' | 'notifications' | 'profile'>('home');
  const [dutyStatus, setDutyStatus] = useState<DutyStatus>(DutyStatus.OFF_DUTY);
  const [consentChecked, setConsentChecked] = useState(true);
  const [activeTripId, setActiveTripId] = useState<string | undefined>(undefined);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [attendance, setAttendance] = useState<Array<{ date: string; workingMinutes: number; status: string }>>([]);
  const [notifications, setNotifications] = useState<Array<{ _id: string; title: string; message: string }>>([]);

  const {
    isTracking,
    permissionStatus,
    gpsStatus,
    lastPosition,
    queuedCount,
    errorMessage,
    startTracking,
    stopTracking,
  } = useGpsTracker({ intervalSeconds: 15, minMovementMeters: 10, tripId: activeTripId });

  useEffect(() => {
    if (!user) {
      router.replace('/login');
      return;
    }
    apiFetch<{ employee?: { dutyStatus: DutyStatus } }>('/auth/me').then((res) => {
      if (res.success && res.data?.employee) {
        setDutyStatus(res.data.employee.dutyStatus);
      }
    });
    apiFetch<TaskItem[]>('/tasks').then((res) => {
      if (res.success && res.data) setTasks(res.data);
    });
    apiFetch<Array<{ date: string; workingMinutes: number; status: string }>>('/attendance').then((res) => {
      if (res.success && res.data) setAttendance(res.data);
    });
    apiFetch<{ items: Array<{ _id: string; title: string; message: string }> }>('/notifications').then((res) => {
      if (res.success && res.data) setNotifications(res.data.items);
    });
  }, [user, router]);

  const handleStartDuty = async () => {
    if (!consentChecked) {
      addToast({ type: 'warning', title: 'Please acknowledge GPS tracking consent first' });
      return;
    }
    const res = await apiFetch('/attendance/check-in', {
      method: 'POST',
      body: JSON.stringify({
        latitude: lastPosition?.latitude,
        longitude: lastPosition?.longitude,
        consentGranted: true,
      }),
    });
    if (res.success) {
      setDutyStatus(DutyStatus.ON_DUTY);
      startTracking();
      addToast({ type: 'success', title: 'Duty Started — GPS Tracking Active' });
    } else {
      addToast({ type: 'error', title: res.error?.message || 'Failed to start duty' });
    }
  };

  const handleEndDuty = async () => {
    stopTracking();
    const res = await apiFetch('/attendance/check-out', {
      method: 'POST',
      body: JSON.stringify({
        latitude: lastPosition?.latitude,
        longitude: lastPosition?.longitude,
      }),
    });
    if (res.success) {
      setDutyStatus(DutyStatus.OFF_DUTY);
      addToast({ type: 'info', title: 'Duty Ended — GPS Tracking Stopped' });
    }
  };

  const handleStartTrip = async () => {
    const res = await apiFetch<{ _id: string }>('/fleet/trips/start', {
      method: 'POST',
      body: JSON.stringify({
        latitude: lastPosition?.latitude,
        longitude: lastPosition?.longitude,
      }),
    });
    if (res.success && res.data) {
      setActiveTripId(res.data._id);
      addToast({ type: 'success', title: 'Vehicle Trip Started' });
    } else {
      addToast({ type: 'error', title: res.error?.message || 'Could not start trip' });
    }
  };

  const handleEndTrip = async () => {
    if (!activeTripId) return;
    const res = await apiFetch(`/fleet/trips/${activeTripId}/end`, {
      method: 'POST',
      body: JSON.stringify({
        latitude: lastPosition?.latitude,
        longitude: lastPosition?.longitude,
      }),
    });
    if (res.success) {
      setActiveTripId(undefined);
      addToast({ type: 'info', title: 'Vehicle Trip Completed' });
    }
  };

  const handleSos = async () => {
    const res = await apiFetch('/emergency/sos', {
      method: 'POST',
      body: JSON.stringify({
        latitude: lastPosition?.latitude,
        longitude: lastPosition?.longitude,
        message: 'Field SOS Emergency Button Pressed',
      }),
    });
    if (res.success) {
      addToast({ type: 'error', title: 'SOS ALERT SENT TO CONTROL ROOM' });
    }
  };

  const updateTaskStatus = async (taskId: string, status: TaskStatus) => {
    const res = await apiFetch(`/tasks/${taskId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res.success) {
      addToast({ type: 'success', title: `Task marked ${status}` });
      setTasks((prev) => prev.map((t) => (t._id === taskId ? { ...t, status } : t)));
    }
  };

  const uploadPhoto = async (taskId: string, file: File) => {
    const fd = new FormData();
    fd.append('photo', file);
    fd.append('type', 'AFTER');
    const res = await apiFetch(`/tasks/${taskId}/attachments`, { method: 'POST', body: fd });
    if (res.success) {
      addToast({ type: 'success', title: 'Completion photo uploaded' });
    } else {
      addToast({ type: 'error', title: res.error?.message || 'Photo upload failed' });
    }
  };

  if (!user) return null;

  return (
    <div className="min-h-screen bg-slate-50 pb-20 max-w-md mx-auto border-x border-slate-200 flex flex-col">
      {/* Mobile Header */}
      <header className="bg-[#0b1426] text-white p-4 flex items-center justify-between sticky top-0 z-30">
        <div>
          <p className="text-xs text-sky-400 font-semibold">Nagar Nigam Field App</p>
          <h1 className="text-base font-bold truncate">{user.name}</h1>
        </div>
        <button
          onClick={handleSos}
          className="px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg animate-pulse"
        >
          <AlertOctagon className="h-4 w-4" /> SOS
        </button>
      </header>

      {/* Active Tracking Banner */}
      {isTracking && (
        <div className="bg-emerald-600 text-white px-4 py-2 text-xs font-semibold flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <Navigation className="h-3.5 w-3.5 animate-spin" />
            Duty GPS Tracking Active (15s interval)
          </span>
          {queuedCount > 0 && <span>Queued: {queuedCount}</span>}
        </div>
      )}

      <main className="flex-1 p-4 space-y-4">
        {tab === 'home' && (
          <>
            {/* Duty Card */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 uppercase">Duty Status</span>
                <DutyBadge status={dutyStatus} />
              </div>

              <div className="flex flex-wrap gap-2">
                <GpsBadge status={gpsStatus} />
                <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                  Permission: {permissionStatus}
                </span>
              </div>

              {errorMessage && (
                <p className="text-xs text-red-600 bg-red-50 p-2 rounded-lg">{errorMessage}</p>
              )}

              {lastPosition && (
                <div className="text-xs bg-slate-50 p-2.5 rounded-lg font-mono text-slate-700">
                  <MapPin className="h-3.5 w-3.5 inline mr-1 text-sky-600" />
                  {lastPosition.latitude.toFixed(5)}, {lastPosition.longitude.toFixed(5)} (±
                  {Math.round(lastPosition.accuracy || 0)}m)
                </div>
              )}

              {/* Explicit Consent & Browser Limitation Notice */}
              <label className="flex items-start gap-2 text-[11px] text-slate-600 bg-amber-50/70 p-2.5 rounded-lg border border-amber-100">
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I consent to GPS location tracking during authorized duty hours. Note: Web browsers cannot guarantee background tracking if closed or suspended.
                </span>
              </label>

              {dutyStatus === DutyStatus.OFF_DUTY ? (
                <button
                  onClick={handleStartDuty}
                  className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow"
                >
                  <Play className="h-4 w-4" /> Start Duty & Enable GPS
                </button>
              ) : (
                <button
                  onClick={handleEndDuty}
                  className="w-full py-3.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-sm flex items-center justify-center gap-2"
                >
                  <Square className="h-4 w-4" /> End Duty & Stop Tracking
                </button>
              )}
            </div>

            {/* Driver Trip Controls */}
            {user.role === UserRole.VEHICLE_DRIVER && (
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
                <div className="flex items-center gap-2">
                  <Truck className="h-4 w-4 text-sky-600" />
                  <h2 className="text-sm font-bold text-slate-900">Vehicle Trip Controls</h2>
                </div>
                {!activeTripId ? (
                  <button
                    onClick={handleStartTrip}
                    className="w-full py-3 rounded-xl bg-sky-600 text-white font-semibold text-sm"
                  >
                    Start Vehicle Trip
                  </button>
                ) : (
                  <button
                    onClick={handleEndTrip}
                    className="w-full py-3 rounded-xl bg-amber-600 text-white font-semibold text-sm"
                  >
                    End Current Trip
                  </button>
                )}
              </div>
            )}

            {/* Quick Tasks Preview */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-bold text-slate-900">Assigned Tasks ({tasks.length})</h2>
                <button onClick={() => setTab('tasks')} className="text-xs text-sky-600 font-semibold">
                  View All
                </button>
              </div>
              {tasks.slice(0, 2).map((t) => (
                <div key={t._id} className="py-2 border-t border-slate-100 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-slate-900">{t.title}</p>
                    <p className="text-[11px] text-slate-500">{t.workLocation}</p>
                  </div>
                  <TaskStatusBadge status={t.status} />
                </div>
              ))}
            </div>
          </>
        )}

        {tab === 'tasks' && (
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-slate-900">My Assigned Tasks</h2>
            {tasks.map((t) => (
              <div key={t._id} className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-sm">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-[11px] text-slate-400">{t.taskCode}</p>
                    <h3 className="text-sm font-bold text-slate-900">{t.title}</h3>
                    <p className="text-xs text-slate-500">{t.workLocation}</p>
                  </div>
                  <TaskStatusBadge status={t.status} />
                </div>
                <div className="flex flex-wrap gap-2">
                  {t.status === TaskStatus.ASSIGNED && (
                    <button
                      onClick={() => void updateTaskStatus(t._id, TaskStatus.IN_PROGRESS)}
                      className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-semibold"
                    >
                      Start Work
                    </button>
                  )}
                  {t.status === TaskStatus.IN_PROGRESS && (
                    <button
                      onClick={() => void updateTaskStatus(t._id, TaskStatus.COMPLETED)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Mark Completed
                    </button>
                  )}
                  <label className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer">
                    <Camera className="h-3.5 w-3.5" /> Upload Photo
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void uploadPhoto(t._id, f);
                      }}
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'attendance' && (
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Attendance History</h2>
            {attendance.map((a, idx) => (
              <div key={idx} className="py-2 border-t border-slate-100 flex justify-between text-xs">
                <span className="font-mono">{a.date}</span>
                <span>{a.status}</span>
                <span>{(a.workingMinutes / 60).toFixed(1)} hrs</span>
              </div>
            ))}
          </div>
        )}

        {tab === 'notifications' && (
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Notifications</h2>
            {notifications.map((n) => (
              <div key={n._id} className="py-2 border-t border-slate-100">
                <p className="text-xs font-bold text-slate-900">{n.title}</p>
                <p className="text-xs text-slate-600">{n.message}</p>
              </div>
            ))}
          </div>
        )}

        {tab === 'profile' && (
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Profile</h2>
            <p className="text-xs text-slate-600">Name: {user.name}</p>
            <p className="text-xs text-slate-600">Email: {user.email}</p>
            <p className="text-xs text-slate-600">Role: {user.role}</p>
            <button
              onClick={() => {
                stopTracking();
                logout();
                router.push('/login');
              }}
              className="w-full py-2.5 rounded-lg bg-red-50 text-red-700 font-semibold text-xs flex items-center justify-center gap-2"
            >
              <LogOut className="h-4 w-4" /> Sign Out
            </button>
          </div>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-white border-t border-slate-200 grid grid-cols-5 py-2 z-30">
        {[
          { id: 'home', label: 'Home', icon: Home },
          { id: 'tasks', label: 'My Tasks', icon: ClipboardList },
          { id: 'attendance', label: 'Attendance', icon: ClipboardCheck },
          { id: 'notifications', label: 'Alerts', icon: Bell },
          { id: 'profile', label: 'Profile', icon: User },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id as typeof tab)}
              className={`flex flex-col items-center gap-0.5 text-[10px] font-medium ${
                active ? 'text-sky-600' : 'text-slate-500'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

