# System Architecture — Smart Municipal Operations & Intelligence Platform

## 1. Overview
The platform is designed as a centralized **Smart City Operations Management System** for a Nagar Nigam / Municipal Corporation (500–1,000 employees, 100+ vehicles, 30+ wards, 8+ departments). It is architected with **organization-level data boundaries** (`organizationId` on every tenant-scoped collection and query) so that it deploys cleanly for a single city initially while supporting multi-city expansion without schema or API rewrites.

## 2. High-Level Architecture

```
+-------------------------------------------------------------------------+
|                           CLIENTS & DEVICES                             |
|  +------------------------+  +-------------------+  +-----------------+ |
|  | Admin / Supervisor Web |  | Worker / Driver   |  | Dedicated GPS   | |
|  | (Next.js App Router)   |  | Mobile Web / PWA  |  | Hardware (IMEI) | |
|  +-----------+------------+  +---------+---------+  +--------+--------+ |
+--------------|-------------------------|---------------------|----------+
               | HTTPS / WSS             | HTTPS / WSS         | HTTP / MQTT / TCP
+--------------v-------------------------v---------------------v----------+
|                        BACKEND API & GATEWAY                            |
|  +-------------------------------------------------------------------+  |
|  | Express.js REST API + Helmet + Rate Limiter + JWT + RBAC + Zod    |  |
|  +---------------------------------+---------------------------------+  |
|                                    |                                    |
|  +------------------------+  +-----v-------------+  +----------------+  |
|  | Socket.IO Server       |  | GPS Ingestion     |  | BullMQ Workers |  |
|  | (Org/Dept/Role Rooms)  |  | Gateway &         |  | - Offline check|  |
|  +-----------+------------+  | Vendor Adapters   |  | - Geofence eval|  |
|              |               +---------+---------+  | - Route dev    |  |
|              |                         |            | - Retention    |  |
|              v                         v            +--------+-------+  |
|  +-----------------------------------------------------------v-------+  |
|  |               Location Processing & Domain Services               |  |
|  |  - Coordinate & Timestamp Validation   - Source Priority Engine   |  |
|  |  - Duplicate Packet Detection          - Distance & Idle Calc     |  |
|  +-------------------------+-------------------------+---------------+  |
+----------------------------|-------------------------|------------------+
                             |                         |
               +-------------v-----------+   +---------v---------------+
               | Redis                   |   | MongoDB (Mongoose)      |
               | - LatestLocations Cache |   | - 2dsphere Geo Indexes  |
               | - Rate Limit / Sessions |   | - LocationHistory (TTL) |
               | - BullMQ Queues         |   | - Domain Collections    |
               +-------------------------+   +-------------------------+
```

## 3. Repository Structure

```
d:\Sunil Bhaiya\Nagar-Nigam\
├── shared/                  # Shared TypeScript types, enums, RBAC matrix, Zod schemas, geo helpers
├── backend/                 # Express + TypeScript + Mongoose + Socket.IO + BullMQ
│   ├── src/
│   │   ├── config/          # Env, DB, Redis, Socket, Logger
│   │   ├── middleware/      # Auth (JWT), RBAC, Org isolation, Rate limit, Upload, Audit
│   │   ├── models/          # 27 Mongoose schemas with compound & 2dsphere indexes
│   │   ├── modules/         # Modular domain controllers, services, routes
│   │   ├── gps-gateway/     # Hardware ingestion gateway, vendor adapters, simulator
│   │   ├── jobs/            # BullMQ queues & workers (offline/stale, geofence, retention)
│   │   ├── utils/           # Geo math, pagination, CSV/export helpers
│   │   └── scripts/         # Demo seed script (600 employees, 100 vehicles, 30 wards)
│   └── tests/               # Automated Jest/Vitest integration & acceptance tests
├── frontend/                # Next.js App Router + Tailwind + Shadcn UI + Leaflet + Recharts
│   ├── public/              # PWA manifest, icons, service worker
│   └── src/
│       ├── app/             # Control Room (/dashboard/*) & Mobile Web (/mobile/*)
│       ├── components/      # Reusable UI, LiveMap, SidePanels, Charts, Modals
│       ├── hooks/           # Socket.IO, Geolocation tracking engine, Auth
│       ├── lib/             # API client (Axios/Fetch + token refresh), offline queue
│       └── store/           # Zustand global state (auth, live map filters, demo mode)
├── docs/                    # Architecture, Database, API, Socket, Hardware docs
├── docker-compose.yml       # MongoDB, Redis, Backend, Frontend
├── .env.example             # Environment configuration template
└── README.md                # Setup, deployment & verification guide
```

## 4. Key Architectural Decisions

### 4.1 Real-Time vs. Historical Data Separation
- **Redis (`LatestLocations`)**: Stores the latest known position, speed, heading, accuracy, status, and source for every active employee and vehicle. Map refreshes read from Redis in O(1)/O(N) without scanning MongoDB history.
- **MongoDB (`LatestLocations` + `LocationHistory`)**: `LatestLocations` mirrors the current state for persistence/geospatial queries; `LocationHistory` stores append-only time-series coordinates with a configurable TTL index (default 90 days) and compound indexes `(organizationId, entityType, entityId, timestamp)`.

### 4.2 Independent GPS Pipelines & Source Priority
- **Employee Mobile GPS**: Browser `navigator.geolocation.watchPosition` (15s default interval, minimum movement filter, offline IndexedDB/localStorage queue with retry).
- **Vehicle GPS**: Supports both **Dedicated Hardware GPS** (via Vendor Adapter Gateway) and **Driver Mobile GPS**.
- **Source Priority**: Each vehicle configures `primaryTrackingSource` (`HARDWARE_GPS` or `DRIVER_MOBILE_GPS`). A stale mobile packet never overwrites a newer hardware packet, and vice versa. Both raw source streams are retained on `LatestLocations.sources` for diagnostics.

### 4.3 Browser Geolocation Limitation & Native App Readiness
Web browsers cannot guarantee continuous background GPS tracking when a tab is closed, minimized on iOS/Android, or the screen is locked. The platform explicitly informs workers of this limitation, displays a persistent active-duty tracking indicator, and requires explicit consent before starting duty. The backend REST/Socket APIs are completely decoupled from the web client so future Android/iOS native apps can use native foreground/background location services against the exact same endpoints.

### 4.4 Demo vs. Production Data Isolation
Every location, device, employee, vehicle, and incident record carries `isSimulated: boolean`. Production queries and real-time map views filter out simulated records unless Demo Mode is explicitly active, and the UI displays a clear **DEMO SIMULATION ACTIVE** banner whenever simulated telemetry is shown.

