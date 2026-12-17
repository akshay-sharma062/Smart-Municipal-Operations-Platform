'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Activity, Lock, Mail, ShieldCheck } from 'lucide-react';
import { AuthUserPayload, UserRole } from '@municipal/shared';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/useAuthStore';

const schema = z.object({
  email: z.string().email('Enter a valid municipal email'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

type FormValues = z.infer<typeof schema>;

const DEMO_ACCOUNTS = [
  { label: 'Super Admin (Commissioner)', email: 'admin@nagarnigam.gov.in', role: 'Full Control Room' },
  { label: 'Department Admin (SWM)', email: 'dept.admin@nagarnigam.gov.in', role: 'Department Scope' },
  { label: 'Supervisor', email: 'supervisor@nagarnigam.gov.in', role: 'Team & Verification' },
  { label: 'Field Worker (Mobile)', email: 'worker@nagarnigam.gov.in', role: 'Duty, GPS & Tasks' },
  { label: 'Vehicle Driver (Mobile)', email: 'driver@nagarnigam.gov.in', role: 'Trips, GPS & SOS' },
];

export default function LoginPage() {
  const router = useRouter();
  const { setAuth, addToast } = useAuthStore();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (values: FormValues) => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{
        accessToken: string;
        refreshToken: string;
        user: AuthUserPayload;
      }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(values),
      });

      if (!res.success || !res.data) {
        setError(res.error?.message || 'Login failed');
        setLoading(false);
        return;
      }

      setAuth(res.data);
      addToast({ type: 'success', title: `Welcome, ${res.data.user.name}` });

      if (
        res.data.user.role === UserRole.FIELD_WORKER ||
        res.data.user.role === UserRole.VEHICLE_DRIVER
      ) {
        router.push('/mobile');
      } else {
        router.push('/dashboard');
      }
    } catch {
      setError('Unable to reach backend server. Ensure API is running on port 5000.');
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (email: string) => {
    setValue('email', email);
    setValue('password', 'Password@123');
  };

  return (
    <div className="min-h-screen bg-[#0b1426] flex items-center justify-center p-4">
      <div className="w-full max-w-4xl grid md:grid-cols-2 bg-white rounded-2xl shadow-2xl overflow-hidden">
        {/* Left Branding Panel */}
        <div className="bg-gradient-to-br from-[#0b1426] to-[#13203b] text-white p-8 flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-sky-500/15 border border-sky-400/30 text-sky-300 text-xs font-medium mb-6">
              <Activity className="h-4 w-4" />
              Nagar Nigam Smart Operations
            </div>
            <h1 className="text-2xl font-bold tracking-tight leading-snug">
              Centralized Municipal Workforce & Fleet Intelligence
            </h1>
            <p className="text-slate-300 text-sm mt-3 leading-relaxed">
              Real-time GPS operations, dual hardware/mobile vehicle telemetry, geofencing, task verification, and emergency response.
            </p>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-700/70">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
              Quick Demo Credentials (Password@123)
            </p>
            <div className="space-y-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => fillDemo(acc.email)}
                  className="w-full text-left px-3 py-2 rounded-lg bg-slate-800/60 hover:bg-slate-800 border border-slate-700/60 transition-colors flex items-center justify-between"
                >
                  <div>
                    <p className="text-xs font-semibold text-white">{acc.label}</p>
                    <p className="text-[11px] text-slate-400">{acc.email}</p>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-sky-500/20 text-sky-300">
                    {acc.role}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="p-8 flex flex-col justify-center">
          <div className="mb-6">
            <h2 className="text-xl font-bold text-slate-900">Sign in to Control Room</h2>
            <p className="text-sm text-slate-500 mt-1">
              Enter your municipal credentials to continue
            </p>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  {...register('email')}
                  placeholder="admin@nagarnigam.gov.in"
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                />
              </div>
              {errors.email && (
                <p className="text-xs text-red-600 mt-1">{errors.email.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  {...register('password')}
                  placeholder="••••••••"
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                />
              </div>
              {errors.password && (
                <p className="text-xs text-red-600 mt-1">{errors.password.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-lg bg-[#0b1426] hover:bg-[#13203b] text-white text-sm font-semibold transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
            >
              <ShieldCheck className="h-4 w-4" />
              {loading ? 'Authenticating...' : 'Sign In'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

