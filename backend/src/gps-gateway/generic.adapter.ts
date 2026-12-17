import { EntityType, GpsProtocol, GpsSource, NormalizedLocationEvent } from '@municipal/shared';
import { IGPSDevice } from '../models';
import { IGpsVendorAdapter } from './adapter.interface';

/**
 * Generic JSON / Traccar OsmAnd / Teltonika HTTP Adapter
 * Normalizes vendor-specific fields (lat/latitude, lon/lng/longitude, spd/speed, etc.)
 */
export class GenericVendorAdapter implements IGpsVendorAdapter {
  constructor(
    public readonly vendorName: string,
    public readonly protocol: GpsProtocol = GpsProtocol.HTTP_WEBHOOK
  ) {}

  parse(rawPayload: unknown, device: IGPSDevice): NormalizedLocationEvent {
    const payload = (rawPayload || {}) as Record<string, unknown>;
    const lat = Number(payload.latitude ?? payload.lat);
    const lng = Number(payload.longitude ?? payload.lon ?? payload.lng);
    const speed = Number(payload.speed ?? payload.spd ?? 0);
    const heading = Number(payload.heading ?? payload.bearing ?? payload.course ?? 0);
    const accuracy = payload.accuracy !== undefined ? Number(payload.accuracy) : undefined;
    const ignition =
      payload.ignition !== undefined
        ? Boolean(payload.ignition)
        : payload.acc !== undefined
          ? Boolean(payload.acc)
          : undefined;

    const timestamp = payload.timestamp
      ? new Date(String(payload.timestamp)).toISOString()
      : new Date().toISOString();

    if (!device.assignedVehicleId) {
      throw new Error(`GPS device ${device.deviceId} is not assigned to any vehicle`);
    }

    return {
      organizationId: device.organizationId.toString(),
      deviceId: device.deviceId,
      imei: device.imei,
      vehicleId: device.assignedVehicleId.toString(),
      entityType: EntityType.VEHICLE,
      entityId: device.assignedVehicleId.toString(),
      latitude: lat,
      longitude: lng,
      speed,
      heading,
      accuracy,
      ignition,
      timestamp,
      receivedAt: new Date().toISOString(),
      protocol: this.protocol,
      source: device.isSimulated ? GpsSource.SIMULATOR : GpsSource.HARDWARE_GPS,
      isSimulated: Boolean(device.isSimulated),
      rawPayload: payload,
    };
  }
}

