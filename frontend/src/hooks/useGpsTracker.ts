'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { GpsStatus, haversineDistanceMeters } from '@municipal/shared';
import { apiFetch } from '@/lib/api';

interface QueuedPoint {
  latitude: number;
  longitude: number;
  accuracy?: number;
  speed?: number;
  heading?: number;
  timestamp: string;
  tripId?: string;
}

const OFFLINE_QUEUE_KEY = 'nagar_nigam_gps_offline_queue';

export function useGpsTracker(options?: {
  intervalSeconds?: number;
  minMovementMeters?: number;
  tripId?: string;
}) {
  const intervalMs = (options?.intervalSeconds ?? 15) * 1000;
  const minMovementMeters = options?.minMovementMeters ?? 10;

  const [isTracking, setIsTracking] = useState(false);
  const [permissionStatus, setPermissionStatus] = useState<
    'prompt' | 'granted' | 'denied' | 'unsupported'
  >('prompt');
  const [gpsStatus, setGpsStatus] = useState<GpsStatus>(GpsStatus.UNAVAILABLE);
  const [lastPosition, setLastPosition] = useState<QueuedPoint | null>(null);
  const [queuedCount, setQueuedCount] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const watchIdRef = useRef<number | null>(null);
  const lastSentAtRef = useRef<number>(0);
  const lastSentPointRef = useRef<QueuedPoint | null>(null);

  const loadQueue = (): QueuedPoint[] => {
    try {
      const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
      return raw ? (JSON.parse(raw) as QueuedPoint[]) : [];
    } catch {
      return [];
    }
  };

  const saveQueue = (q: QueuedPoint[]) => {
    try {
      localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(q.slice(-100)));
      setQueuedCount(q.length);
    } catch {
      // Ignore storage quota errors
    }
  };

  const flushQueue = useCallback(async () => {
    const queue = loadQueue();
    if (queue.length === 0) return;

    const remaining: QueuedPoint[] = [];
    for (const pt of queue) {
      const res = await apiFetch('/locations/mobile', {
        method: 'POST',
        body: JSON.stringify(pt),
      });
      if (!res.success && res.error?.code !== 'DUPLICATE_PACKET') {
        remaining.push(pt);
        break; // Network likely still down
      }
    }
    saveQueue(remaining);
  }, []);

  const sendPoint = useCallback(
    async (pt: QueuedPoint) => {
      try {
        const res = await apiFetch('/locations/mobile', {
          method: 'POST',
          body: JSON.stringify(pt),
        });
        if (!res.success) {
          if (res.error?.code === 'HTTP_500' || !res.error) {
            const q = loadQueue();
            q.push(pt);
            saveQueue(q);
          }
        } else {
          await flushQueue();
        }
      } catch {
        const q = loadQueue();
        q.push(pt);
        saveQueue(q);
      }
    },
    [flushQueue]
  );

  const startTracking = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setPermissionStatus('unsupported');
      setGpsStatus(GpsStatus.UNAVAILABLE);
      setErrorMessage('Geolocation is not supported by this browser.');
      return;
    }

    setErrorMessage(null);
    setIsTracking(true);

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setPermissionStatus('granted');
        setGpsStatus(GpsStatus.ACTIVE);
        setErrorMessage(null);

        const now = Date.now();
        const pt: QueuedPoint = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy ?? undefined,
          speed: pos.coords.speed !== null ? Math.max(0, pos.coords.speed * 3.6) : 0,
          heading: pos.coords.heading ?? 0,
          timestamp: new Date(pos.timestamp).toISOString(),
          tripId: options?.tripId,
        };
        setLastPosition(pt);

        const prev = lastSentPointRef.current;
        const elapsed = now - lastSentAtRef.current;
        const moved = prev
          ? haversineDistanceMeters(prev.latitude, prev.longitude, pt.latitude, pt.longitude)
          : Infinity;

        if (elapsed >= intervalMs || moved >= minMovementMeters) {
          lastSentAtRef.current = now;
          lastSentPointRef.current = pt;
          void sendPoint(pt);
        }
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setPermissionStatus('denied');
          setGpsStatus(GpsStatus.PERMISSION_DENIED);
          setErrorMessage('Location permission denied. Please enable GPS in browser settings.');
          void apiFetch('/locations/status', {
            method: 'POST',
            body: JSON.stringify({ gpsStatus: GpsStatus.PERMISSION_DENIED }),
          });
        } else {
          setGpsStatus(GpsStatus.UNAVAILABLE);
          setErrorMessage(err.message || 'Unable to acquire GPS signal.');
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 15000,
      }
    );
  }, [intervalMs, minMovementMeters, options?.tripId, sendPoint]);

  const stopTracking = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setIsTracking(false);
    setGpsStatus(GpsStatus.UNAVAILABLE);
  }, []);

  useEffect(() => {
    setQueuedCount(loadQueue().length);
    const onOnline = () => void flushQueue();
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('online', onOnline);
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, [flushQueue]);

  return {
    isTracking,
    permissionStatus,
    gpsStatus,
    lastPosition,
    queuedCount,
    errorMessage,
    startTracking,
    stopTracking,
  };
}

