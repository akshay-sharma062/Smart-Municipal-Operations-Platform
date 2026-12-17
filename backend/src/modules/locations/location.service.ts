import {
  DutyStatus,
  EntityType,
  GpsDeviceStatus,
  GpsSource,
  GpsStatus,
  LiveEntityLocation,
  MovementStatus,
  NormalizedLocationEvent,
  OnlineStatus,
  PrimaryTrackingSource,
  TripStatus,
  haversineDistanceMeters,
  isValidCoordinate,
} from '@municipal/shared';
import {
  Employee,
  GPSDevice,
  LatestLocation,
  LocationHistory,
  Trip,
  Vehicle,
} from '../../models';
import { getRedis } from '../../config/redis';
import { emitLocationUpdate } from '../../config/socket';
import { evaluateGeofencesForEntity } from '../geofences/geofence.service';

export interface ProcessLocationResult {
  accepted: boolean;
  reason?: string;
  latestLocation?: LiveEntityLocation;
}

const LIVE_CACHE_PREFIX = 'live_loc:';

export async function processNormalizedLocation(
  event: NormalizedLocationEvent,
  options?: { tripId?: string; skipGeofence?: boolean }
): Promise<ProcessLocationResult> {
  // 1. Validate coordinates
  if (!isValidCoordinate(event.latitude, event.longitude)) {
    return { accepted: false, reason: 'INVALID_COORDINATES' };
  }

  // 2. Validate timestamp (not NaN, not > 5 minutes in the future)
  const eventTime = new Date(event.timestamp);
  if (Number.isNaN(eventTime.getTime())) {
    return { accepted: false, reason: 'INVALID_TIMESTAMP' };
  }
  if (eventTime.getTime() > Date.now() + 5 * 60 * 1000) {
    return { accepted: false, reason: 'FUTURE_TIMESTAMP_REJECTED' };
  }

  // 3. Duplicate packet detection via Redis
  const redis = getRedis();
  const dedupKey = `dup:${event.entityType}:${event.entityId}:${eventTime.getTime()}:${event.source}`;
  const alreadySeen = await redis.get(dedupKey);
  if (alreadySeen) {
    return { accepted: false, reason: 'DUPLICATE_PACKET' };
  }
  await redis.set(dedupKey, '1', 'EX', 120);

  // 4. Load entity metadata
  let label = event.entityId;
  let subLabel = '';
  let departmentId: string | undefined;
  let wardId: string | undefined;
  let supervisorId: string | undefined;
  let teamId: string | undefined;
  let vehicleCategory: LiveEntityLocation['vehicleCategory'];
  let dutyStatus = DutyStatus.ON_DUTY;
  let primarySource: PrimaryTrackingSource = PrimaryTrackingSource.HARDWARE_GPS;

  if (event.entityType === EntityType.EMPLOYEE) {
    const emp = await Employee.findOne({
      _id: event.entityId,
      organizationId: event.organizationId,
      isDeleted: false,
    }).lean();
    if (!emp) return { accepted: false, reason: 'EMPLOYEE_NOT_FOUND' };
    if (emp.dutyStatus === DutyStatus.OFF_DUTY && !event.isSimulated) {
      return { accepted: false, reason: 'EMPLOYEE_OFF_DUTY' };
    }
    label = emp.name;
    subLabel = `${emp.employeeCode} • ${emp.designation}`;
    departmentId = emp.departmentId.toString();
    wardId = emp.wardId?.toString();
    supervisorId = emp.supervisorId?.toString();
    teamId = emp.teamId?.toString();
    dutyStatus = emp.dutyStatus;
  } else {
    const vehicle = await Vehicle.findOne({
      _id: event.entityId,
      organizationId: event.organizationId,
      isDeleted: false,
    }).lean();
    if (!vehicle) return { accepted: false, reason: 'VEHICLE_NOT_FOUND' };
    label = vehicle.registrationNumber;
    subLabel = `${vehicle.manufacturer} ${vehicle.model}`;
    departmentId = vehicle.departmentId.toString();
    vehicleCategory = vehicle.category;
    primarySource = vehicle.primaryTrackingSource;
  }

  // 5. Check existing LatestLocation for stale packet & source priority enforcement
  const existing = await LatestLocation.findOne({
    organizationId: event.organizationId,
    entityType: event.entityType,
    entityId: event.entityId,
  });

  // Never allow a stale packet to overwrite a newer location!
  if (existing && eventTime.getTime() <= existing.timestamp.getTime()) {
    return { accepted: false, reason: 'STALE_PACKET_IGNORED' };
  }

  // Source priority check for vehicles:
  // If vehicle primaryTrackingSource is HARDWARE_GPS, do not let DRIVER_MOBILE_GPS overwrite a recent hardware location (< 5 min)
  let shouldUpdatePrimary = true;
  if (
    event.entityType === EntityType.VEHICLE &&
    primarySource === PrimaryTrackingSource.HARDWARE_GPS &&
    event.source === GpsSource.DRIVER_MOBILE_GPS &&
    existing?.sources?.hardware?.timestamp
  ) {
    const hwAgeMs = eventTime.getTime() - new Date(existing.sources.hardware.timestamp).getTime();
    if (hwAgeMs < 5 * 60 * 1000) {
      shouldUpdatePrimary = false;
    }
  }

  // 6. Compute distance delta & movement status
  let deltaMeters = 0;
  if (existing && shouldUpdatePrimary) {
    const [prevLng, prevLat] = existing.location.coordinates;
    deltaMeters = haversineDistanceMeters(prevLat, prevLng, event.latitude, event.longitude);
    // Guard against impossible GPS jumps (> 200 km/h implied or > 20 km in a single tick)
    if (deltaMeters > 20000) {
      deltaMeters = 0;
    }
  }

  const speed = Number.isFinite(event.speed) ? Math.max(0, event.speed) : 0;
  const movementStatus =
    speed > 2 || deltaMeters > 15 ? MovementStatus.MOVING : MovementStatus.IDLE;

  // 7. Persist LocationHistory
  await LocationHistory.create({
    organizationId: event.organizationId,
    entityType: event.entityType,
    entityId: event.entityId,
    location: { type: 'Point', coordinates: [event.longitude, event.latitude] },
    speed,
    heading: event.heading || 0,
    accuracy: event.accuracy,
    ignition: event.ignition,
    source: event.source,
    tripId: options?.tripId,
    isSimulated: event.isSimulated,
    timestamp: eventTime,
    receivedAt: new Date(event.receivedAt),
  });

  // Update source diagnostics
  const sourcesUpdate: Record<string, unknown> = existing?.sources ? { ...existing.sources } : {};
  if (event.source === GpsSource.HARDWARE_GPS || event.source === GpsSource.SIMULATOR) {
    sourcesUpdate.hardware = {
      latitude: event.latitude,
      longitude: event.longitude,
      speed,
      timestamp: eventTime,
      deviceId: event.deviceId,
    };
  } else {
    sourcesUpdate.mobile = {
      latitude: event.latitude,
      longitude: event.longitude,
      speed,
      accuracy: event.accuracy,
      timestamp: eventTime,
    };
  }

  if (!shouldUpdatePrimary && existing) {
    existing.sources = sourcesUpdate as typeof existing.sources;
    await existing.save();
    return { accepted: true, reason: 'MOBILE_DIAGNOSTIC_RECORDED_PRIMARY_KEPT' };
  }

  const newDistance = (existing?.todayDistanceMeters || 0) + deltaMeters;

  const updated = await LatestLocation.findOneAndUpdate(
    {
      organizationId: event.organizationId,
      entityType: event.entityType,
      entityId: event.entityId,
    },
    {
      $set: {
        departmentId,
        wardId,
        supervisorId,
        teamId,
        location: { type: 'Point', coordinates: [event.longitude, event.latitude] },
        speed,
        heading: event.heading || 0,
        accuracy: event.accuracy,
        ignition: event.ignition,
        source: event.source,
        onlineStatus: OnlineStatus.ONLINE,
        movementStatus,
        dutyStatus,
        gpsStatus: GpsStatus.ACTIVE,
        sources: sourcesUpdate,
        todayDistanceMeters: newDistance,
        isSimulated: event.isSimulated,
        timestamp: eventTime,
        receivedAt: new Date(event.receivedAt),
      },
    },
    { upsert: true, new: true }
  );

  if (event.entityType === EntityType.EMPLOYEE && deltaMeters > 0) {
    await Employee.findByIdAndUpdate(event.entityId, {
      $inc: { todayDistanceMeters: deltaMeters },
    });
  }

  if (options?.tripId && deltaMeters > 0) {
    await Trip.findOneAndUpdate(
      { _id: options.tripId, status: TripStatus.IN_PROGRESS },
      { $inc: { distanceKm: deltaMeters / 1000 } }
    );
  }

  // Update GPSDevice heartbeat if hardware
  if (event.deviceId && event.entityType === EntityType.VEHICLE) {
    await GPSDevice.findOneAndUpdate(
      { organizationId: event.organizationId, deviceId: event.deviceId },
      { lastCommunication: eventTime, status: GpsDeviceStatus.ONLINE }
    );
  }

  // 8. Cache in Redis & Broadcast via Socket.IO
  const livePayload: LiveEntityLocation = {
    organizationId: event.organizationId,
    entityType: event.entityType,
    entityId: event.entityId,
    label,
    subLabel,
    departmentId,
    wardId,
    supervisorId,
    teamId,
    vehicleCategory,
    latitude: event.latitude,
    longitude: event.longitude,
    speed,
    heading: event.heading || 0,
    accuracy: event.accuracy,
    ignition: event.ignition,
    source: event.source,
    onlineStatus: OnlineStatus.ONLINE,
    movementStatus,
    dutyStatus,
    gpsStatus: GpsStatus.ACTIVE,
    timestamp: eventTime.toISOString(),
    receivedAt: updated.receivedAt.toISOString(),
    isSimulated: event.isSimulated,
  };

  await redis.hset(
    `${LIVE_CACHE_PREFIX}${event.organizationId}`,
    `${event.entityType}:${event.entityId}`,
    JSON.stringify(livePayload)
  );

  emitLocationUpdate(livePayload);

  // 9. Evaluate geofences (non-blocking error handling)
  if (!options?.skipGeofence) {
    evaluateGeofencesForEntity({
      organizationId: event.organizationId,
      entityType: event.entityType,
      entityId: event.entityId,
      entityLabel: label,
      departmentId,
      supervisorId,
      latitude: event.latitude,
      longitude: event.longitude,
      accuracy: event.accuracy,
    }).catch((err) => console.error('[Geofence] Eval error:', err));
  }

  return { accepted: true, latestLocation: livePayload };
}

export async function getLiveLocationsFromCache(
  organizationId: string,
  includeSimulated: boolean
): Promise<LiveEntityLocation[]> {
  const redis = getRedis();
  const hash = await redis.hgetall(`${LIVE_CACHE_PREFIX}${organizationId}`);
  const values = Object.values(hash);

  if (values.length > 0) {
    const parsed = values.map((v) => JSON.parse(v) as LiveEntityLocation);
    return includeSimulated ? parsed : parsed.filter((l) => !l.isSimulated);
  }

  // Fallback warm from MongoDB LatestLocations if Redis is empty
  const docs = await LatestLocation.find({ organizationId }).lean();
  if (docs.length === 0) return [];

  const empIds = docs
    .filter((d) => d.entityType === EntityType.EMPLOYEE)
    .map((d) => d.entityId);
  const vehIds = docs
    .filter((d) => d.entityType === EntityType.VEHICLE)
    .map((d) => d.entityId);

  const [emps, vehs] = await Promise.all([
    empIds.length > 0
      ? Employee.find({ _id: { $in: empIds } })
          .select('name employeeCode designation')
          .lean()
      : [],
    vehIds.length > 0
      ? Vehicle.find({ _id: { $in: vehIds } })
          .select('registrationNumber manufacturer model category')
          .lean()
      : [],
  ]);

  const empMap = new Map(emps.map((e) => [e._id.toString(), e]));
  const vehMap = new Map(vehs.map((v) => [v._id.toString(), v]));

  const enriched: LiveEntityLocation[] = docs.map((d) => {
    const idStr = d.entityId.toString();
    const emp = d.entityType === EntityType.EMPLOYEE ? empMap.get(idStr) : undefined;
    const veh = d.entityType === EntityType.VEHICLE ? vehMap.get(idStr) : undefined;

    return {
      organizationId: d.organizationId.toString(),
      entityType: d.entityType,
      entityId: idStr,
      label: emp ? emp.name : veh ? veh.registrationNumber : idStr,
      subLabel: emp
        ? `${emp.employeeCode} • ${emp.designation}`
        : veh
          ? `${veh.manufacturer} ${veh.model}`
          : undefined,
      departmentId: d.departmentId?.toString(),
      wardId: d.wardId?.toString(),
      supervisorId: d.supervisorId?.toString(),
      teamId: d.teamId?.toString(),
      vehicleCategory: veh?.category,
      latitude: d.location.coordinates[1],
      longitude: d.location.coordinates[0],
      speed: d.speed,
      heading: d.heading,
      accuracy: d.accuracy,
      ignition: d.ignition,
      source: d.source,
      onlineStatus: d.onlineStatus,
      movementStatus: d.movementStatus,
      dutyStatus: d.dutyStatus,
      gpsStatus: d.gpsStatus,
      timestamp: d.timestamp.toISOString(),
      receivedAt: d.receivedAt.toISOString(),
      isSimulated: d.isSimulated,
    };
  });

  // Warm Redis cache
  for (const item of enriched) {
    await redis.hset(
      `${LIVE_CACHE_PREFIX}${organizationId}`,
      `${item.entityType}:${item.entityId}`,
      JSON.stringify(item)
    );
  }

  return includeSimulated ? enriched : enriched.filter((l) => !l.isSimulated);
}

