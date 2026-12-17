# REST API & Socket.IO Documentation

Base URL: `/api/v1`  
Authentication: `Authorization: Bearer <access_token>` (JWT)  
All responses follow `{ success: boolean, data?: T, error?: { code, message, details? }, meta?: { page, limit, total } }`.

## 1. REST API Endpoints & Permissions

### Auth & Session (`/auth`)
- `POST /auth/login` — Public (rate-limited). Returns `accessToken`, `refreshToken`, `user`.
- `POST /auth/refresh` — Public. Rotates refresh token and issues new pair.
- `POST /auth/logout` — Authenticated. Revokes current refresh token.
- `GET /auth/me` — Authenticated. Returns current user + employee/driver profile.

### Dashboard & Live Operations (`/dashboard`, `/locations`)
- `GET /dashboard/summary` — `SUPER_ADMIN`, `DEPARTMENT_ADMIN`, `SUPERVISOR` (dept/supervisor scoped).
- `GET /locations/live` — `SUPER_ADMIN`, `DEPARTMENT_ADMIN`, `SUPERVISOR` (scoped to org/dept/assigned team).
- `POST /locations/mobile` — `FIELD_WORKER`, `VEHICLE_DRIVER` (only during active duty/trip with consent).
- `GET /locations/history/:entityType/:entityId` — `SUPER_ADMIN`, `DEPARTMENT_ADMIN` (own dept), `SUPERVISOR` (assigned team), or self.
- `GET /locations/timeline/:entityType/:entityId` — Same RBAC as history.

### Administration (`/employees`, `/departments`, `/teams`, `/wards`, `/zones`, `/vehicles`, `/gps-devices`)
- `GET|POST|PATCH|DELETE /employees` — `SUPER_ADMIN`, `DEPARTMENT_ADMIN` (own dept).
- `GET|POST|PATCH|DELETE /departments` — `SUPER_ADMIN` (read for all authenticated).
- `GET|POST|PATCH|DELETE /wards` & `/zones` — `SUPER_ADMIN` (read for all authenticated).
- `GET|POST|PATCH|DELETE /vehicles` — `SUPER_ADMIN`, `DEPARTMENT_ADMIN` (own dept).
- `GET|POST|PATCH|DELETE /gps-devices` — `SUPER_ADMIN`, `DEPARTMENT_ADMIN`.
- `PATCH /vehicles/:id/primary-source` — `SUPER_ADMIN`, `DEPARTMENT_ADMIN`.

### GPS Hardware Gateway (`/gps-gateway`)
- `POST /gps-gateway/webhook/:vendor` — Device API Key (`x-device-api-key`) authenticated.
- `POST /gps-gateway/simulate` — `SUPER_ADMIN` (for demo/testing simulated hardware packets).

### Operations (`/attendance`, `/tasks`, `/routes`, `/trips`, `/geofences`, `/emergency`, `/notifications`, `/reports`, `/audit-logs`, `/settings`)
- `POST /attendance/check-in` & `POST /attendance/check-out` — `FIELD_WORKER`, `VEHICLE_DRIVER`.
- `POST /attendance/break` — `FIELD_WORKER`, `VEHICLE_DRIVER`.
- `POST /attendance/correction` — `FIELD_WORKER`, `VEHICLE_DRIVER`.
- `PATCH /attendance/correction/:id/approve` — `SUPERVISOR`, `DEPARTMENT_ADMIN`, `SUPER_ADMIN`.
- `GET /tasks`, `POST /tasks` — `SUPER_ADMIN`, `DEPARTMENT_ADMIN`, `SUPERVISOR` (workers see assigned).
- `PATCH /tasks/:id/status` — Assigned `FIELD_WORKER` / `VEHICLE_DRIVER` or `SUPERVISOR`+.
- `POST /tasks/:id/attachments` — Multipart upload (before/after photos).
- `PATCH /tasks/:id/verify` — `SUPERVISOR`, `DEPARTMENT_ADMIN`, `SUPER_ADMIN`.
- `POST /trips/start`, `POST /trips/:id/end` — `VEHICLE_DRIVER`, `SUPER_ADMIN`.
- `GET|POST|PATCH|DELETE /geofences` — `SUPER_ADMIN`, `DEPARTMENT_ADMIN`.
- `POST /emergency/sos` — `FIELD_WORKER`, `VEHICLE_DRIVER` (creates SOS incident + notifies).
- `PATCH /emergency/:id/acknowledge` & `/resolve` — `SUPERVISOR`, `DEPARTMENT_ADMIN`, `SUPER_ADMIN`.
- `GET /reports/:type` & `/reports/:type/export?format=csv|xlsx|pdf` — `SUPER_ADMIN`, `DEPARTMENT_ADMIN`, `SUPERVISOR`.
- `GET /audit-logs` — `SUPER_ADMIN`.

## 2. Socket.IO Events

Authentication: Handshake `auth: { token: "<jwt>" }`.  
Rooms joined automatically on connection:
- `org:<organizationId>` (Super Admin only)
- `dept:<organizationId>:<departmentId>` (Department Admin)
- `supervisor:<userId>` (Supervisor)
- `user:<userId>` (Personal notifications)

### Server -> Client Events
- `location:update` — `{ entityType, entityId, latitude, longitude, speed, heading, accuracy, source, onlineStatus, movementStatus, dutyStatus, gpsStatus, timestamp, isSimulated }`
- `sos:alert` — `{ incidentId, reporterName, entityType, entityId, latitude, longitude, timestamp }`
- `sos:updated` — `{ incidentId, status, acknowledgedBy, resolvedBy }`
- `notification:new` — `{ id, eventType, priority, title, message, createdAt }`
- `task:updated` — `{ taskId, status, updatedBy }`
- `device:health` — `{ deviceId, vehicleId, status, lastCommunication }`

