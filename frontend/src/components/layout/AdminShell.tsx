'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  BarChart3,
  Bell,
  Building2,
  ClipboardCheck,
  ClipboardList,
  Cpu,
  FileSearch,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Radio,
  Route as RouteIcon,
  Search,
  Settings,
  ShieldAlert,
  Truck,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { UserRole } from '@municipal/shared';
import { useAuthStore } from '@/store/useAuthStore';
import { useSocket } from '@/hooks/useSocket';
import { apiFetch } from '@/lib/api';

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { href: '/dashboard/live-tracking', label: 'Live Tracking', icon: MapPin },
  { href: '/dashboard/employees', label: 'Employees', icon: Users },
  { href: '/dashboard/vehicles', label: 'Vehicles', icon: Truck },
  { href: '/dashboard/gps-devices', label: 'GPS Devices', icon: Cpu },
  { href: '/dashboard/tasks', label: 'Tasks & Work Orders', icon: ClipboardList },
  { href: '/dashboard/attendance', label: 'Attendance', icon: ClipboardCheck },
  { href: '/dashboard/routes-trips', label: 'Routes & Trips', icon: RouteIcon },
  { href: '/dashboard/geofences', label: 'Geofences', icon: ShieldAlert },
  { href: '/dashboard/wards-departments', label: 'Wards & Departments', icon: Building2 },
  { href: '/dashboard/notifications', label: 'Notifications', icon: Bell },
  { href: '/dashboard/reports', label: 'Reports & Analytics', icon: BarChart3 },
  { href: '/dashboard/audit-logs', label: 'Audit Logs', icon: FileSearch, adminOnly: true },
  { href: '/dashboard/settings', label: 'Settings', icon: Settings, adminOnly: true },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, demoMode, setDemoMode, addToast } = useAuthStore();
  const { socket, connected } = useSocket();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user) {
      router.replace('/login');
      return;
    }
    if (user.role === UserRole.FIELD_WORKER || user.role === UserRole.VEHICLE_DRIVER) {
      router.replace('/mobile');
    }
  }, [user, router]);

  useEffect(() => {
    if (!user) return;
    apiFetch<{ unreadCount: number }>('/notifications?limit=1').then((res) => {
      if (res.success && res.data) setUnreadCount(res.data.unreadCount);
    });
  }, [user, pathname]);

  useEffect(() => {
    if (!socket) return;
    const onSos = (data: { alert: { reporterName: string; message?: string } }) => {
      addToast({
        type: 'error',
        title: `SOS EMERGENCY: ${data.alert.reporterName}`,
        description: data.alert.message || 'Immediate attention required on Live Map',
      });
      setUnreadCount((c) => c + 1);
    };
    const onNotif = (notif: { title: string; message: string }) => {
      addToast({ type: 'warning', title: notif.title, description: notif.message });
      setUnreadCount((c) => c + 1);
    };
    socket.on('sos:alert', onSos);
    socket.on('notification:new', onNotif);
    return () => {
      socket.off('sos:alert', onSos);
      socket.off('notification:new', onNotif);
    };
  }, [socket, addToast]);

  const handleLogout = async () => {
    await apiFetch('/auth/logout', { method: 'POST' });
    logout();
    router.push('/login');
  };

  if (!user) return null;

  const activeNav = NAV_ITEMS.find((n) => n.href === pathname);

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Dark Navy Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex flex-col bg-[#0b1426] text-slate-300 transition-all duration-200 lg:static ${
          collapsed ? 'w-20' : 'w-64'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="h-16 flex items-center justify-between px-4 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="h-9 w-9 rounded-lg bg-sky-500/20 border border-sky-400/30 flex items-center justify-center shrink-0">
              <Activity className="h-5 w-5 text-sky-400" />
            </div>
            {!collapsed && (
              <div className="leading-tight truncate">
                <p className="text-sm font-bold text-white tracking-tight">Nagar Nigam</p>
                <p className="text-[11px] text-sky-400 font-medium">Smart Operations</p>
              </div>
            )}
          </div>
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden text-slate-400 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-0.5">
          {NAV_ITEMS.filter(
            (item) => !item.adminOnly || user.role === UserRole.SUPER_ADMIN
          ).map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`}
                title={collapsed ? item.label : undefined}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800/80">
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="hidden lg:flex w-full items-center justify-center py-2 rounded-lg text-xs text-slate-400 hover:bg-slate-800/70 hover:text-white"
          >
            {collapsed ? 'Expand →' : '← Collapse Sidebar'}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <span>Control Room</span>
                <span>/</span>
                <span className="text-slate-600 font-medium">
                  {activeNav?.label || 'Dashboard'}
                </span>
              </div>
              <h1 className="text-base font-semibold text-slate-900 leading-tight">
                {activeNav?.label || 'Municipal Operations'}
              </h1>
            </div>
          </div>

          <div className="hidden md:flex items-center flex-1 max-w-md mx-4">
            <div className="relative w-full">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && globalSearch.trim()) {
                    router.push(`/dashboard/employees?search=${encodeURIComponent(globalSearch)}`);
                  }
                }}
                placeholder="Search employees, vehicles, wards..."
                className="w-full pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Demo Mode Toggle / Indicator */}
            <button
              onClick={() => setDemoMode(!demoMode)}
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                demoMode
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
              }`}
              title="Toggle Demo Simulation visibility"
            >
              <Radio className="h-3.5 w-3.5" />
              {demoMode ? 'Demo Data: ON' : 'Live Production Only'}
            </button>

            {/* Socket Status */}
            <div
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${
                connected ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
              }`}
              title={connected ? 'Real-time Socket Connected' : 'Reconnecting...'}
            >
              {connected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              <span className="hidden xl:inline">{connected ? 'Live' : 'Offline'}</span>
            </div>

            {/* Notifications */}
            <Link
              href="/dashboard/notifications"
              className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 h-4 min-w-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </Link>

            {/* User Profile & Logout */}
            <div className="flex items-center gap-2.5 pl-2 border-l border-slate-200">
              <div className="hidden sm:block text-right leading-tight">
                <p className="text-xs font-semibold text-slate-800">{user.name}</p>
                <p className="text-[11px] text-slate-500">{user.role.replace('_', ' ')}</p>
              </div>
              <button
                onClick={handleLogout}
                className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors"
                title="Sign Out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        {demoMode && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-1.5 text-xs text-amber-900 flex items-center justify-between">
            <span>
              <strong>DEMO MODE ACTIVE:</strong> Simulated workforce & vehicle telemetry is displayed alongside real GPS records and clearly labeled <code>SIMULATED</code>.
            </span>
          </div>
        )}

        <main className="flex-1 p-4 lg:p-6 overflow-x-hidden">{children}</main>
      </div>
    </div>
  );
}

