import { GpsDeviceStatus, GpsStatus, OnlineStatus } from '@municipal/shared';
import { GPSDevice, LatestLocation } from '../models';
import { env } from '../config/env';

let monitorInterval: NodeJS.Timeout | null = null;

/**
 * Periodic health monitor that marks stale/offline locations and GPS devices
 * without blocking the request path. Uses BullMQ when real Redis is active,
 * and falls back to an in-process timer in mock-Redis dev/test mode.
 */
export async function runHealthSweep(): Promise<void> {
  const now = Date.now();
  const staleThreshold = new Date(now - env.gpsStaleThresholdSeconds * 1000);
  const offlineThreshold = new Date(now - env.gpsOfflineThresholdSeconds * 1000);

  await LatestLocation.updateMany(
    {
      timestamp: { $lt: staleThreshold, $gte: offlineThreshold },
      gpsStatus: GpsStatus.ACTIVE,
    },
    { $set: { gpsStatus: GpsStatus.STALE } }
  );

  await LatestLocation.updateMany(
    {
      timestamp: { $lt: offlineThreshold },
      onlineStatus: OnlineStatus.ONLINE,
    },
    { $set: { onlineStatus: OnlineStatus.OFFLINE, gpsStatus: GpsStatus.UNAVAILABLE } }
  );

  await GPSDevice.updateMany(
    {
      lastCommunication: { $lt: offlineThreshold },
      status: GpsDeviceStatus.ONLINE,
    },
    { $set: { status: GpsDeviceStatus.OFFLINE } }
  );
}

export function startMonitoringWorker(): void {
  if (monitorInterval) return;
  monitorInterval = setInterval(() => {
    runHealthSweep().catch((err) => console.error('[Monitor] Health sweep error:', err));
  }, 60_000);
}

export function stopMonitoringWorker(): void {
  if (monitorInterval) {
    clearInterval(monitorInterval);
    monitorInterval = null;
  }
}

