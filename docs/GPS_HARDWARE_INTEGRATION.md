# GPS Hardware Integration & Onboarding Guide

## 1. Architecture Overview

```
[Physical GPS Tracker (IMEI)]
        │  (HTTP Webhook / MQTT / TCP Raw Packet)
        ▼
[GPS Ingestion Gateway] (/api/v1/gps-gateway/ingest/:protocol)
        │  - Device Authentication (x-device-key / IMEI lookup)
        │  - Rate Limiting & Replay Protection
        ▼
[Vendor-Specific Adapter] (IGpsVendorAdapter)
        │  - Parses vendor-specific JSON, CSV, or binary frame
        │  - Maps to NormalizedLocationEvent
        ▼
[Payload & Coordinate Validation]
        │  - Rejects NaN, (0,0), out-of-bounds lat/lng, future >5m timestamps
        │  - Duplicate packet detection (deviceId + timestamp hash in Redis)
        ▼
[Location Processing Service]
        │  - Checks Vehicle primaryTrackingSource & timestamp precedence
        │  - Updates Redis cache + MongoDB LatestLocations + LocationHistory
        │  - Updates GPSDevice.lastCommunication & heartbeat status
        │  - Triggers Geofence & Route Deviation evaluation
        ▼
[Socket.IO Broadcast] ──► Authorized Org/Dept/Supervisor Rooms
```

## 2. Normalized Location Event Format

Every vendor adapter must emit a `NormalizedLocationEvent`:

```typescript
export interface NormalizedLocationEvent {
  organizationId: string;
  deviceId: string;           // Internal GPSDevice ID or IMEI
  imei?: string;
  vehicleId: string;
  latitude: number;           // -90 to 90
  longitude: number;          // -180 to 180
  speed: number;              // km/h (>= 0)
  heading: number;            // 0 to 360 degrees
  accuracy?: number;          // meters
  ignition?: boolean;         // true = ON, false = OFF
  timestamp: string;          // ISO-8601 UTC from device
  receivedAt: string;         // ISO-8601 UTC at gateway
  protocol: 'HTTP_WEBHOOK' | 'MQTT' | 'TCP_GT06' | 'TCP_TELTONIKA' | 'REST_POLL' | 'SIMULATOR';
  source: 'HARDWARE_GPS' | 'SIMULATOR';
  rawPayload?: Record<string, unknown>;
}
```

## 3. Supported Integration Patterns

1. **HTTP Webhook Ingestion (`POST /api/v1/gps-gateway/webhook/:vendor`)**:
   - Header `x-device-api-key: <device_secret>`
   - Built-in adapters: `generic-json`, `traccar-osmand`, `teltonika-http`, `concox-http`.
2. **MQTT Ingestion (`MqttGpsListener`)**:
   - Subscribes to `municipal/+/gps/+` when `GPS_MQTT_BROKER_URL` is configured.
3. **TCP Socket Ingestion (`TcpGpsServer`)**:
   - Listener interface for binary/ASCII protocols (e.g., GT06, Teltonika Codec 8) on `GPS_TCP_PORT` (default `5055`).
4. **Vendor REST API Polling**:
   - Scheduled BullMQ job interface for fleet vendors that only expose a cloud pull API.

> **Important Note on Real Hardware**: Real physical GPS hardware integration requires the vendor's protocol specification, IMEI provisioning, and device credentials. Until actual hardware is connected, use the built-in **Hardware Simulator** (`POST /api/v1/gps-gateway/simulate`) which routes through the exact same `NormalizedLocationEvent` pipeline while tagging events with `isSimulated: true`.

## 4. How to Onboard a New GPS Hardware Provider

1. **Create an Adapter** in `backend/src/gps-gateway/adapters/<vendor>.adapter.ts` implementing `IGpsVendorAdapter`:
   ```ts
   export interface IGpsVendorAdapter {
     readonly vendorName: string;
     readonly protocol: GpsProtocol;
     parse(rawPayload: unknown, device: IGpsDeviceDoc): NormalizedLocationEvent;
   }
   ```
2. **Register the Adapter** in `backend/src/gps-gateway/adapterRegistry.ts`.
3. **Register Devices in Admin UI**:
   - Navigate to **GPS Devices -> Register Device**.
   - Enter `deviceId`, `imei`, `manufacturer`, `model`, `protocol`, `simNumber`, and assign to a `vehicle`.
   - Copy the generated **Device API Key** and configure the hardware/vendor webhook to point to `POST /api/v1/gps-gateway/webhook/<vendor>` with `x-device-api-key`.
4. **Verify Heartbeat**:
   - Check the **GPS Devices** page or **Vehicle Side Panel** to confirm `lastCommunication`, `protocol`, and `source: HARDWARE_GPS`.

