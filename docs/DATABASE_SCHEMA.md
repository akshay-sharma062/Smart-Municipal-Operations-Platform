# Database Schema Plan (MongoDB + Mongoose)

All timestamps are stored in **UTC** and formatted in the organization's configured timezone (initially `Asia/Kolkata`) on the client and in exported reports. Every tenant-scoped collection includes `organizationId` (indexed) and `isDeleted` / `deletedAt` for soft deletion where appropriate.

## Collections Summary (27 Collections)

| # | Collection | Key Fields & References | Key Indexes |
|---|---|---|---|
| 1 | `Organizations` | `name`, `code`, `city`, `state`, `timezone`, `settings` | `code` (unique) |
| 2 | `Users` | `organizationId`, `email`, `phone`, `passwordHash`, `role`, `refreshTokens[]`, `isActive` | `(organizationId, email)` unique |
| 3 | `Employees` | `organizationId`, `userId`, `employeeCode`, `departmentId`, `teamId`, `supervisorId`, `wardId`, `designation`, `dutyStatus`, `trackingConsent` | `(organizationId, employeeCode)` unique, `(organizationId, departmentId)`, `(organizationId, supervisorId)` |
| 4 | `Departments` | `organizationId`, `name`, `code`, `headUserId` | `(organizationId, code)` unique |
| 5 | `Teams` | `organizationId`, `name`, `departmentId`, `wardId`, `supervisorId` | `(organizationId, departmentId)` |
| 6 | `Supervisors` | `organizationId`, `userId`, `employeeId`, `departmentId`, `assignedWards[]`, `assignedTeams[]` | `(organizationId, userId)` unique |
| 7 | `Zones` | `organizationId`, `name`, `code`, `boundary` (GeoJSON) | `(organizationId, code)` unique, `boundary: 2dsphere` |
| 8 | `Wards` | `organizationId`, `zoneId`, `wardNumber`, `name`, `boundary` (GeoJSON Polygon) | `(organizationId, wardNumber)` unique, `boundary: 2dsphere` |
| 9 | `Vehicles` | `organizationId`, `registrationNumber`, `category`, `departmentId`, `assignedDriverId`, `assignedGpsDeviceId`, `primaryTrackingSource`, `status`, `insuranceExpiry`, `fitnessExpiry`, `pucExpiry` | `(organizationId, registrationNumber)` unique, `(organizationId, departmentId)` |
| 10 | `VehicleAssignments` | `organizationId`, `vehicleId`, `driverId`, `wardId`, `assignedBy`, `startDate`, `endDate`, `isActive` | `(organizationId, vehicleId, isActive)` |
| 11 | `EmployeeAssignments` | `organizationId`, `employeeId`, `departmentId`, `teamId`, `supervisorId`, `wardId`, `isActive` | `(organizationId, employeeId, isActive)` |
| 12 | `GPSDevices` | `organizationId`, `deviceId`, `imei`, `manufacturer`, `model`, `protocol`, `apiKeyHash`, `assignedVehicleId`, `lastCommunication`, `status`, `isSimulated` | `(organizationId, imei)` unique, `(organizationId, deviceId)` unique |
| 13 | `GPSDeviceEvents` | `organizationId`, `gpsDeviceId`, `eventType`, `payload`, `timestamp` | `(organizationId, gpsDeviceId, timestamp)` |
| 14 | `LatestLocations` | `organizationId`, `entityType` (`EMPLOYEE`/`VEHICLE`), `entityId`, `location` (GeoJSON Point), `speed`, `heading`, `accuracy`, `source`, `onlineStatus`, `movementStatus`, `dutyStatus`, `gpsStatus`, `sources` (hardware/mobile diagnostics), `isSimulated`, `timestamp` | `(organizationId, entityType, entityId)` unique, `location: 2dsphere` |
| 15 | `LocationHistory` | `organizationId`, `entityType`, `entityId`, `location` (GeoJSON Point), `speed`, `heading`, `accuracy`, `source`, `tripId`, `isSimulated`, `timestamp` | `(organizationId, entityType, entityId, timestamp: -1)`, `location: 2dsphere`, TTL index on `timestamp` |
| 16 | `Attendance` | `organizationId`, `employeeId`, `date` (YYYY-MM-DD), `checkInTime`, `checkInLocation`, `checkOutTime`, `checkOutLocation`, `workingMinutes`, `status`, `lateArrival`, `earlyDeparture`, `breaks[]` | `(organizationId, employeeId, date)` unique |
| 17 | `AttendanceEvents` | `organizationId`, `attendanceId`, `employeeId`, `eventType`, `location`, `timestamp`, `actorId`, `notes` (immutable) | `(organizationId, employeeId, timestamp: -1)` |
| 18 | `Tasks` | `organizationId`, `taskCode`, `title`, `departmentId`, `wardId`, `assignedWorkers[]`, `assignedVehicleId`, `priority`, `location` (GeoJSON Point), `status`, `deadline` | `(organizationId, taskCode)` unique, `(organizationId, status, deadline)`, `location: 2dsphere` |
| 19 | `TaskUpdates` | `organizationId`, `taskId`, `actorId`, `previousStatus`, `newStatus`, `remarks`, `timestamp` | `(organizationId, taskId, timestamp: -1)` |
| 20 | `TaskAttachments` | `organizationId`, `taskId`, `uploadedBy`, `type` (`BEFORE`/`AFTER`/`INSTRUCTION`), `url`, `filename`, `mimeType` | `(organizationId, taskId)` |
| 21 | `Routes` | `organizationId`, `name`, `departmentId`, `wardId`, `stops[]`, `polyline` (GeoJSON LineString), `estimatedDistanceKm` | `(organizationId, departmentId)` |
| 22 | `Trips` | `organizationId`, `vehicleId`, `driverId`, `routeId`, `status`, `startTime`, `endTime`, `startLocation`, `endLocation`, `distanceKm`, `idleMinutes`, `deviationCount` | `(organizationId, vehicleId, startTime: -1)` |
| 23 | `Geofences` | `organizationId`, `name`, `type` (`POLYGON`/`CIRCLE`), `geometry` (GeoJSON Polygon), `center`, `radiusMeters`, `assignedWorkers[]`, `assignedVehicles[]`, `alertOnEntry`, `alertOnExit`, `isActive` | `(organizationId, isActive)`, `geometry: 2dsphere` |
| 24 | `Notifications` | `organizationId`, `recipientId`, `departmentId`, `eventType`, `priority`, `title`, `message`, `metadata`, `isRead`, `acknowledgedBy`, `resolvedBy` | `(organizationId, recipientId, isRead, createdAt: -1)` |
| 25 | `EmergencyAlerts` | `organizationId`, `reporterId`, `entityType`, `entityId`, `location` (GeoJSON Point), `status` (`ACTIVE`/`ACKNOWLEDGED`/`RESOLVED`), `acknowledgedBy`, `resolvedBy`, `resolutionRemarks` | `(organizationId, status, createdAt: -1)`, `location: 2dsphere` |
| 26 | `VehicleMaintenance` | `organizationId`, `vehicleId`, `type`, `description`, `cost`, `scheduledDate`, `completedDate`, `status` | `(organizationId, vehicleId, scheduledDate)` |
| 27 | `AuditLogs` | `organizationId`, `actorId`, `actorRole`, `action`, `resource`, `resourceId`, `changes`, `ipAddress`, `timestamp` | `(organizationId, timestamp: -1)`, `(organizationId, actorId)` |

