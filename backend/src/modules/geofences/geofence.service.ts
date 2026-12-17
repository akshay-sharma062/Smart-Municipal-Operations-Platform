import {
  EntityType,
  GeofenceType,
  NotificationEventType,
  NotificationPriority,
  isPointInCircle,
  isPointInPolygon,
} from '@municipal/shared';
import { Geofence, Notification } from '../../models';
import { getRedis } from '../../config/redis';
import { emitScopedEvent } from '../../config/socket';

export async function evaluateGeofencesForEntity(params: {
  organizationId: string;
  entityType: EntityType;
  entityId: string;
  entityLabel: string;
  departmentId?: string;
  supervisorId?: string;
  latitude: number;
  longitude: number;
  accuracy?: number;
}): Promise<void> {
  // Skip geofence evaluation if GPS accuracy is too poor (>100m) to avoid false alerts
  if (params.accuracy !== undefined && params.accuracy > 100) {
    return;
  }

  const query: Record<string, unknown> = {
    organizationId: params.organizationId,
    isActive: true,
    $or:
      params.entityType === EntityType.EMPLOYEE
        ? [{ assignedWorkers: params.entityId }, { assignedWorkers: { $size: 0 } }]
        : [{ assignedVehicles: params.entityId }, { assignedVehicles: { $size: 0 } }],
  };

  const geofences = await Geofence.find(query).lean();
  if (geofences.length === 0) return;

  const redis = getRedis();

  for (const gf of geofences) {
    // If department-scoped geofence and entity belongs to another dept, skip when unassigned
    if (
      gf.departmentId &&
      params.departmentId &&
      gf.departmentId.toString() !== params.departmentId &&
      gf.assignedWorkers.length === 0 &&
      gf.assignedVehicles.length === 0
    ) {
      continue;
    }

    let isInside = false;
    const tolerance = gf.toleranceMeters ?? 15;

    if (gf.type === GeofenceType.CIRCLE && gf.center?.coordinates && gf.radiusMeters) {
      const [cLng, cLat] = gf.center.coordinates;
      isInside = isPointInCircle(
        params.latitude,
        params.longitude,
        cLat,
        cLng,
        gf.radiusMeters,
        tolerance
      );
    } else if (gf.type === GeofenceType.POLYGON && gf.geometry?.coordinates?.[0]) {
      const ring = gf.geometry.coordinates[0] as Array<[number, number]>;
      isInside = isPointInPolygon(params.latitude, params.longitude, ring);
    }

    const stateKey = `gf_state:${gf._id}:${params.entityType}:${params.entityId}`;
    const prevState = await redis.get(stateKey); // 'INSIDE' | 'OUTSIDE' | null
    const nextState = isInside ? 'INSIDE' : 'OUTSIDE';

    if (prevState === nextState) {
      continue; // Deduplicate: no state transition
    }

    await redis.set(stateKey, nextState, 'EX', 86400);

    // Only emit alert on actual transition (or first entry if alertOnEntry)
    if (nextState === 'INSIDE' && gf.alertOnEntry && (prevState === 'OUTSIDE' || prevState === null)) {
      const notif = await Notification.create({
        organizationId: params.organizationId,
        departmentId: params.departmentId,
        eventType: NotificationEventType.GEOFENCE_ENTRY,
        priority: NotificationPriority.MEDIUM,
        title: `Geofence Entry: ${gf.name}`,
        message: `${params.entityLabel} entered geofence "${gf.name}"`,
        metadata: {
          geofenceId: gf._id.toString(),
          entityType: params.entityType,
          entityId: params.entityId,
          latitude: params.latitude,
          longitude: params.longitude,
        },
      });
      emitScopedEvent('notification:new', notif, {
        organizationId: params.organizationId,
        departmentId: params.departmentId,
        supervisorId: params.supervisorId,
      });
    } else if (nextState === 'OUTSIDE' && gf.alertOnExit && prevState === 'INSIDE') {
      const notif = await Notification.create({
        organizationId: params.organizationId,
        departmentId: params.departmentId,
        eventType: NotificationEventType.GEOFENCE_EXIT,
        priority: NotificationPriority.HIGH,
        title: `Geofence Exit: ${gf.name}`,
        message: `${params.entityLabel} exited geofence "${gf.name}"`,
        metadata: {
          geofenceId: gf._id.toString(),
          entityType: params.entityType,
          entityId: params.entityId,
          latitude: params.latitude,
          longitude: params.longitude,
        },
      });
      emitScopedEvent('notification:new', notif, {
        organizationId: params.organizationId,
        departmentId: params.departmentId,
        supervisorId: params.supervisorId,
      });
    }
  }
}

