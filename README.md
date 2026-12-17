# Smart Municipal Operations & Intelligence Platform (Nagar Nigam)

A production-oriented Municipal Workforce, Vehicle Tracking, and Smart City Operations Management Platform built with Next.js App Router, Express.js, TypeScript, MongoDB, Redis, BullMQ, Socket.IO, and Leaflet/OpenStreetMap.

## Architecture Highlights
- **Multi-City Ready**: Single-organization deployment initially (`Asia/Kolkata` timezone) with strict `organizationId` boundaries across all schemas, caches, and API queries.
- **Dual GPS Pipelines**:
  - **Employee Mobile GPS**: Browser Geolocation (`watchPosition`, 15s default interval, offline queue & retry, explicit consent & active-duty indicator). *Honest browser limitation*: Web browsers cannot guarantee background tracking when closed/suspended; APIs are built for future Android/iOS native apps.
  - **Dedicated Vehicle GPS Hardware Gateway**: Vendor-independent adapter layer (`HTTP Webhook`, `MQTT`, `TCP`) with device authentication, duplicate packet detection, timestamp validation, and strict source priority (`HARDWARE_GPS` vs `DRIVER_MOBILE_GPS`).
- **Real-Time Control Room**: Redis `LatestLocations` cache + MongoDB `LocationHistory` (2dsphere geospatial indexes + TTL) + permission-scoped Socket.IO rooms.
- **Complete Municipal Operations**: Attendance & immutable `AttendanceEvents`, Tasks & Work Orders with before/after photo verification, Routes & Trips, Polygon/Circle Geofencing, SOS Emergency Flow, Reports & Exports (CSV/Excel/PDF), Audit Logs, and Demo Simulation Engine (600 employees, 100 vehicles, 30 wards, 8 departments).

## Quick Start

### 1. Environment Setup
```bash
cp .env.example .env
```

### 2. Install Dependencies
```bash
npm --prefix shared install && npm --prefix shared run build
npm --prefix backend install
npm --prefix frontend install
```

### 3. Run with Docker (MongoDB + Redis + App)
```bash
docker-compose up --build
```

### 4. Local Development (with or without external MongoDB/Redis)
If MongoDB/Redis are not running locally, set `USE_IN_MEMORY_DB=true` and `USE_IN_MEMORY_REDIS=true` in `.env` for instant zero-dependency startup:
```bash
# Terminal 1: Backend (runs on http://localhost:5000)
npm --prefix backend run dev

# Terminal 2: Frontend (runs on http://localhost:3000)
npm --prefix frontend run dev
```

### 5. Seed Demo Data (600 employees, 20 supervisors, 8 departments, 30 wards, 100 vehicles, 100 GPS devices, 50 tasks)
```bash
npm --prefix backend run seed:demo
```

### 6. Run Automated Acceptance Tests
```bash
npm --prefix backend test
```

## Documentation
- [Architecture](docs/ARCHITECTURE.md)
- [Database Schema Plan](docs/DATABASE_SCHEMA.md)
- [API & Socket.IO Reference](docs/API_AND_SOCKET.md)
- [GPS Hardware Integration Guide](docs/GPS_HARDWARE_INTEGRATION.md)

