'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  EntityType,
  GpsStatus,
  LiveEntityLocation,
  MovementStatus,
  OnlineStatus,
  VehicleCategory,
} from '@municipal/shared';
import {
  Clock,
  Filter,
  History,
  MapPin,
  Navigation,
  Play,
  RefreshCw,
  Square,
  Truck,
  User,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/useAuthStore';
import { useSocket } from '@/hooks/useSocket';
import { DutyBadge, GpsBadge, MovementBadge, OnlineBadge } from '@/components/ui/Badges';

const DEFAULT_CENTER: [number, number] = [
  Number(process.env.NEXT_PUBLIC_MAP_DEFAULT_LAT || 26.9124),
  Number(process.env.NEXT_PUBLIC_MAP_DEFAULT_LNG || 75.7873),
];

function getStatusColor(loc: LiveEntityLocation): string {
  if (loc.onlineStatus === OnlineStatus.OFFLINE) return '#64748b'; // slate
  if (loc.gpsStatus === GpsStatus.STALE || loc.gpsStatus === GpsStatus.PERMISSION_DENIED)
    return '#ef4444'; // red
  if (loc.movementStatus === MovementStatus.MOVING) return '#10b981'; // emerald
  return '#f59e0b'; // amber idle
}

function getVehicleEmoji(cat?: VehicleCategory): string {
  switch (cat) {
    case VehicleCategory.GARBAGE_TRUCK:
    case VehicleCategory.GARBAGE_AUTO:
      return '🚛';
    case VehicleCategory.WATER_TANKER:
      return '🚰';
    case VehicleCategory.EMERGENCY_VEHICLE:
      return '🚨';
    case VehicleCategory.JCB:
    case VehicleCategory.EXCAVATOR:
    case VehicleCategory.TRACTOR:
      return '🚜';
    default:
      return '🚐';
  }
}

function createEntityIcon(loc: LiveEntityLocation, selected: boolean): L.DivIcon {
  const color = getStatusColor(loc);
  const isVehicle = loc.entityType === EntityType.VEHICLE;
  const symbol = isVehicle ? getVehicleEmoji(loc.vehicleCategory) : '👷';
  const ring = selected ? 'box-shadow: 0 0 0 4px rgba(14,165,233,0.45);' : '';

  return L.divIcon({
    className: 'municipal-marker-icon',
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    html: `<div style="width:34px;height:34px;border-radius:50%;background:#ffffff;border:3px solid ${color};display:flex;align-items:center;justify-content:center;font-size:16px;${ring}box-shadow:0 2px 6px rgba(0,0,0,0.25);">${symbol}</div>`,
  });
}

export function LiveOperationsMap({ heightClass = 'h-[620px]' }: { heightClass?: string }) {
  const { demoMode, addToast } = useAuthStore();
  const { socket } = useSocket();

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const historyPolylineRef = useRef<L.Polyline | null>(null);

  const [locations, setLocations] = useState<LiveEntityLocation[]>([]);
  const [departments, setDepartments] = useState<Array<{ _id: string; name: string; code: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<LiveEntityLocation | null>(null);
  const [historyPoints, setHistoryPoints] = useState<
    Array<{ timestamp: string; speed: number; source: string; location: { coordinates: [number, number] } }>
  >([]);
  const [simRunning, setSimRunning] = useState(false);

  // Filters
  const [entityFilter, setEntityFilter] = useState<'ALL' | EntityType>('ALL');
  const [deptFilter, setDeptFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const fetchInitial = async () => {
    setLoading(true);
    const [locRes, deptRes, simRes] = await Promise.all([
      apiFetch<LiveEntityLocation[]>(`/locations/live?includeSimulated=${demoMode}`),
      apiFetch<Array<{ _id: string; name: string; code: string }>>('/org/departments'),
      apiFetch<{ running: boolean }>('/simulator/status'),
    ]);
    if (locRes.success && locRes.data) setLocations(locRes.data);
    if (deptRes.success && deptRes.data) setDepartments(deptRes.data);
    if (simRes.success && simRes.data) setSimRunning(simRes.data.running);
    setLoading(false);
  };

  useEffect(() => {
    void fetchInitial();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demoMode]);

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const map = L.map(mapContainerRef.current, {
      center: DEFAULT_CENTER,
      zoom: 12,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markersRef.current.clear();
    };
  }, []);

  // Listen to real-time Socket.IO location updates
  useEffect(() => {
    if (!socket) return;
    const onLocUpdate = (incoming: LiveEntityLocation) => {
      if (!demoMode && incoming.isSimulated) return;
      setLocations((prev) => {
        const idx = prev.findIndex(
          (p) => p.entityType === incoming.entityType && p.entityId === incoming.entityId
        );
        if (idx === -1) return [incoming, ...prev];
        const next = [...prev];
        next[idx] = incoming;
        return next;
      });
      setSelected((curr) =>
        curr && curr.entityType === incoming.entityType && curr.entityId === incoming.entityId
          ? incoming
          : curr
      );
    };

    const onSos = (payload: { latitude: number; longitude: number; alert: { reporterName: string } }) => {
      if (mapRef.current) {
        L.circleMarker([payload.latitude, payload.longitude], {
          radius: 14,
          color: '#dc2626',
          fillColor: '#ef4444',
          fillOpacity: 0.7,
        })
          .bindPopup(`<strong>SOS EMERGENCY</strong><br/>${payload.alert.reporterName}`)
          .addTo(mapRef.current)
          .openPopup();
        mapRef.current.setView([payload.latitude, payload.longitude], 15);
      }
    };

    socket.on('location:update', onLocUpdate);
    socket.on('sos:alert', onSos);
    return () => {
      socket.off('location:update', onLocUpdate);
      socket.off('sos:alert', onSos);
    };
  }, [socket, demoMode]);

  const filteredLocations = useMemo(() => {
    return locations.filter((l) => {
      if (entityFilter !== 'ALL' && l.entityType !== entityFilter) return false;
      if (deptFilter !== 'ALL' && l.departmentId !== deptFilter) return false;
      if (statusFilter === 'MOVING' && l.movementStatus !== MovementStatus.MOVING) return false;
      if (statusFilter === 'IDLE' && l.movementStatus !== MovementStatus.IDLE) return false;
      if (statusFilter === 'OFFLINE' && l.onlineStatus !== OnlineStatus.OFFLINE) return false;
      if (statusFilter === 'STALE' && l.gpsStatus !== GpsStatus.STALE) return false;
      return true;
    });
  }, [locations, entityFilter, deptFilter, statusFilter]);

  // Sync markers with filteredLocations
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const activeKeys = new Set<string>();
    for (const loc of filteredLocations) {
      const key = `${loc.entityType}:${loc.entityId}`;
      activeKeys.add(key);
      const isSelected =
        selected?.entityType === loc.entityType && selected?.entityId === loc.entityId;
      const existingMarker = markersRef.current.get(key);

      if (existingMarker) {
        existingMarker.setLatLng([loc.latitude, loc.longitude]);
        existingMarker.setIcon(createEntityIcon(loc, isSelected));
      } else {
        const marker = L.marker([loc.latitude, loc.longitude], {
          icon: createEntityIcon(loc, isSelected),
        });
        marker.on('click', () => {
          setSelected(loc);
          map.panTo([loc.latitude, loc.longitude]);
        });
        marker.addTo(map);
        markersRef.current.set(key, marker);
      }
    }

    for (const [key, marker] of Array.from(markersRef.current.entries())) {
      if (!activeKeys.has(key)) {
        marker.remove();
        markersRef.current.delete(key);
      }
    }
  }, [filteredLocations, selected]);

  // Load history polyline when an entity is selected
  useEffect(() => {
    const map = mapRef.current;
    if (historyPolylineRef.current) {
      historyPolylineRef.current.remove();
      historyPolylineRef.current = null;
    }
    if (!selected) {
      setHistoryPoints([]);
      return;
    }

    apiFetch<
      Array<{
        timestamp: string;
        speed: number;
        source: string;
        location: { coordinates: [number, number] };
      }>
    >(`/locations/history/${selected.entityType}/${selected.entityId}?limit=30`).then((res) => {
      if (res.success && res.data) {
        setHistoryPoints(res.data);
        if (map && res.data.length >= 2) {
          const latlngs = res.data.map(
            (p) => [p.location.coordinates[1], p.location.coordinates[0]] as [number, number]
          );
          historyPolylineRef.current = L.polyline(latlngs, {
            color: '#0284c7',
            weight: 3,
            dashArray: '6 4',
          }).addTo(map);
        }
      }
    });
  }, [selected]);

  const toggleSimulator = async () => {
    const endpoint = simRunning ? '/simulator/stop' : '/simulator/start';
    const res = await apiFetch<{ running: boolean }>(endpoint, { method: 'POST' });
    if (res.success && res.data) {
      setSimRunning(res.data.running);
      addToast({
        type: 'info',
        title: res.data.running ? 'GPS Simulator Started' : 'GPS Simulator Stopped',
      });
    }
  };

  const triggerTick = async () => {
    const res = await apiFetch<{ updatedCount: number }>('/simulator/tick', { method: 'POST' });
    if (res.success && res.data) {
      addToast({
        type: 'success',
        title: `Simulated ${res.data.updatedCount} GPS updates`,
      });
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
      {/* Map Toolbar */}
      <div className="p-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 mr-1">
            <Filter className="h-3.5 w-3.5 text-slate-500" />
            Filters:
          </div>

          <select
            value={entityFilter}
            onChange={(e) => setEntityFilter(e.target.value as 'ALL' | EntityType)}
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white"
          >
            <option value="ALL">All Entities ({locations.length})</option>
            <option value={EntityType.EMPLOYEE}>Employees Only</option>
            <option value={EntityType.VEHICLE}>Vehicles Only</option>
          </select>

          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white"
          >
            <option value="ALL">All Departments</option>
            {departments.map((d) => (
              <option key={d._id} value={d._id}>
                {d.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white"
          >
            <option value="ALL">All Statuses</option>
            <option value="MOVING">Moving</option>
            <option value="IDLE">Idle</option>
            <option value="OFFLINE">Offline</option>
            <option value="STALE">Stale GPS</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={toggleSimulator}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              simRunning
                ? 'bg-red-600 text-white hover:bg-red-700'
                : 'bg-[#0b1426] text-white hover:bg-[#13203b]'
            }`}
          >
            {simRunning ? <Square className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            {simRunning ? 'Stop Sim' : 'Live Sim'}
          </button>
          <button
            onClick={triggerTick}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 bg-white hover:bg-slate-100 text-slate-700"
            title="Step one simulation tick"
          >
            <Navigation className="h-3.5 w-3.5" />
            Step Tick
          </button>
          <button
            onClick={fetchInitial}
            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600"
            title="Refresh map"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Map + Side Panel */}
      <div className={`relative flex ${heightClass}`}>
        <div ref={mapContainerRef} className="flex-1 h-full z-10" />

        {/* Legend */}
        <div className="absolute bottom-3 left-3 z-20 bg-white/95 backdrop-blur rounded-lg border border-slate-200 px-3 py-2 text-[11px] flex items-center gap-3 shadow-sm">
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Moving
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Idle
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-500" /> Offline
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-red-500" /> Stale/Denied
          </span>
        </div>

        {/* Entity Detail Side Panel */}
        {selected && (
          <div className="w-80 lg:w-96 bg-white border-l border-slate-200 h-full overflow-y-auto z-20 p-4 flex flex-col gap-4 shadow-lg">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="h-10 w-10 rounded-lg bg-slate-100 flex items-center justify-center text-slate-700">
                  {selected.entityType === EntityType.VEHICLE ? (
                    <Truck className="h-5 w-5" />
                  ) : (
                    <User className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{selected.label}</h3>
                  <p className="text-xs text-slate-500">{selected.subLabel || selected.entityType}</p>
                </div>
              </div>
              <button
                onClick={() => setSelected(null)}
                className="p-1 rounded hover:bg-slate-100 text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {selected.isSimulated && (
              <div className="px-2.5 py-1.5 rounded bg-amber-50 border border-amber-200 text-[11px] font-medium text-amber-800">
                Simulated Demo Telemetry
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              <OnlineBadge status={selected.onlineStatus} />
              <MovementBadge status={selected.movementStatus} />
              <DutyBadge status={selected.dutyStatus} />
              <GpsBadge status={selected.gpsStatus} />
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs bg-slate-50 p-3 rounded-lg border border-slate-100">
              <div>
                <p className="text-slate-400">GPS Source</p>
                <p className="font-semibold text-slate-800">{selected.source.replace(/_/g, ' ')}</p>
              </div>
              <div>
                <p className="text-slate-400">Speed</p>
                <p className="font-semibold text-slate-800">{Math.round(selected.speed)} km/h</p>
              </div>
              <div>
                <p className="text-slate-400">Coordinates</p>
                <p className="font-mono text-[11px] text-slate-800">
                  {selected.latitude.toFixed(5)}, {selected.longitude.toFixed(5)}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Accuracy</p>
                <p className="font-semibold text-slate-800">
                  {selected.accuracy ? `±${Math.round(selected.accuracy)}m` : 'Hardware Fix'}
                </p>
              </div>
              <div className="col-span-2">
                <p className="text-slate-400 flex items-center gap-1">
                  <Clock className="h-3 w-3" /> Last Update (IST)
                </p>
                <p className="font-medium text-slate-800">
                  {new Date(selected.timestamp).toLocaleString('en-IN', {
                    timeZone: 'Asia/Kolkata',
                  })}
                </p>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 mb-2">
                <History className="h-3.5 w-3.5" /> Recent Activity Timeline
              </h4>
              {historyPoints.length === 0 ? (
                <p className="text-xs text-slate-400">No historical trail recorded yet.</p>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {historyPoints.slice(0, 12).map((pt, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100"
                    >
                      <div className="flex items-center gap-2">
                        <MapPin className="h-3 w-3 text-sky-500 shrink-0" />
                        <span className="font-mono text-[11px] text-slate-600">
                          {pt.location.coordinates[1].toFixed(4)}, {pt.location.coordinates[0].toFixed(4)}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {Math.round(pt.speed)} km/h •{' '}
                        {new Date(pt.timestamp).toLocaleTimeString('en-IN', {
                          timeZone: 'Asia/Kolkata',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

