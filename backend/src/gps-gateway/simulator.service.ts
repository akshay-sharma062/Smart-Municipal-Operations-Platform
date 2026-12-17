import {
  EntityType,
  GpsProtocol,
  GpsSource,
  VehicleCategory,
} from '@municipal/shared';
import { Employee, GPSDevice, LatestLocation, Vehicle } from '../models';
import { processNormalizedLocation } from '../modules/locations/location.service';

let simTimer: NodeJS.Timeout | null = null;
let simRunning = false;

export function isSimulatorRunning(): boolean {
  return simRunning;
}

export async function runSimulationTick(organizationId: string): Promise<number> {
  const [simVehicles, simEmployees] = await Promise.all([
    Vehicle.find({ organizationId, isSimulated: true, isDeleted: false }).limit(25).lean(),
    Employee.find({ organizationId, isSimulated: true, isDeleted: false }).limit(25).lean(),
  ]);

  let updatedCount = 0;
  const nowIso = new Date().toISOString();

  for (let i = 0; i < simVehicles.length; i++) {
    const v = simVehicles[i];
    const existing = await LatestLocation.findOne({
      organizationId,
      entityType: EntityType.VEHICLE,
      entityId: v._id,
    }).lean();

    const baseLng = existing?.location.coordinates[0] ?? 75.7873 + (i % 10) * 0.008;
    const baseLat = existing?.location.coordinates[1] ?? 26.9124 + Math.floor(i / 10) * 0.008;

    // Make every 5th vehicle idle
    const isIdle = i % 5 === 0;
    const dLat = isIdle ? 0 : (Math.random() - 0.48) * 0.0012;
    const dLng = isIdle ? 0 : (Math.random() - 0.48) * 0.0012;

    const device = await GPSDevice.findById(v.assignedGpsDeviceId).lean();
    const res = await processNormalizedLocation(
      {
        organizationId,
        deviceId: device?.deviceId || `SIM-DEV-${i}`,
        imei: device?.imei,
        vehicleId: v._id.toString(),
        entityType: EntityType.VEHICLE,
        entityId: v._id.toString(),
        latitude: baseLat + dLat,
        longitude: baseLng + dLng,
        speed: isIdle ? 0 : Math.round(15 + Math.random() * 25),
        heading: Math.round(Math.random() * 360),
        ignition: !isIdle,
        timestamp: nowIso,
        receivedAt: nowIso,
        protocol: GpsProtocol.SIMULATOR,
        source: GpsSource.SIMULATOR,
        isSimulated: true,
      },
      { skipGeofence: false }
    );
    if (res.accepted) updatedCount++;
  }

  for (let i = 0; i < simEmployees.length; i++) {
    const emp = simEmployees[i];
    const existing = await LatestLocation.findOne({
      organizationId,
      entityType: EntityType.EMPLOYEE,
      entityId: emp._id,
    }).lean();

    const baseLng = existing?.location.coordinates[0] ?? 75.775 + (i % 8) * 0.007;
    const baseLat = existing?.location.coordinates[1] ?? 26.905 + Math.floor(i / 8) * 0.007;

    const dLat = (Math.random() - 0.5) * 0.0005;
    const dLng = (Math.random() - 0.5) * 0.0005;

    const res = await processNormalizedLocation({
      organizationId,
      deviceId: `SIM-EMP-${i}`,
      employeeId: emp._id.toString(),
      entityType: EntityType.EMPLOYEE,
      entityId: emp._id.toString(),
      latitude: baseLat + dLat,
      longitude: baseLng + dLng,
      speed: Number((2 + Math.random() * 3).toFixed(1)),
      heading: Math.round(Math.random() * 360),
      accuracy: 8,
      timestamp: nowIso,
      receivedAt: nowIso,
      protocol: GpsProtocol.SIMULATOR,
      source: GpsSource.SIMULATOR,
      isSimulated: true,
    });
    if (res.accepted) updatedCount++;
  }

  // Ensure VehicleCategory import is referenced cleanly
  void VehicleCategory;
  return updatedCount;
}

export function startSimulator(organizationId: string, intervalMs = 5000): void {
  if (simTimer) clearInterval(simTimer);
  simRunning = true;
  simTimer = setInterval(() => {
    runSimulationTick(organizationId).catch((err) =>
      console.error('[Simulator] Tick error:', err)
    );
  }, intervalMs);
}

export function stopSimulator(): void {
  if (simTimer) {
    clearInterval(simTimer);
    simTimer = null;
  }
  simRunning = false;
}

