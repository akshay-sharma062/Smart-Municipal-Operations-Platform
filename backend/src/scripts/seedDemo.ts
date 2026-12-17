import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import {
  AttendanceStatus,
  DutyStatus,
  EmergencyStatus,
  EntityType,
  GeofenceType,
  GpsDeviceStatus,
  GpsProtocol,
  GpsSource,
  GpsStatus,
  MovementStatus,
  NotificationEventType,
  NotificationPriority,
  OnlineStatus,
  PrimaryTrackingSource,
  TaskPriority,
  TaskStatus,
  TripStatus,
  UserRole,
  VehicleCategory,
  VehicleStatus,
} from '@municipal/shared';
import {
  Attendance,
  AuditLog,
  Department,
  EmergencyAlert,
  Employee,
  Geofence,
  GPSDevice,
  LatestLocation,
  Notification,
  Organization,
  Route,
  Supervisor,
  Team,
  Task,
  Trip,
  User,
  Vehicle,
  Ward,
  Zone,
} from '../models';
import { connectDatabase, disconnectDatabase } from '../config/database';
import { initRedis, closeRedis } from '../config/redis';

const DEPARTMENTS = [
  { name: 'Solid Waste Management', code: 'SWM' },
  { name: 'Public Works & Roads', code: 'PWD' },
  { name: 'Water Supply & Tankers', code: 'WST' },
  { name: 'Street Lighting & Electrical', code: 'SLE' },
  { name: 'Sanitation & Drainage', code: 'SND' },
  { name: 'Parks & Horticulture', code: 'PRK' },
  { name: 'Health & Fogging', code: 'HLT' },
  { name: 'Enforcement & Vigilance', code: 'ENF' },
];

const VEHICLE_CATEGORIES = Object.values(VehicleCategory);

function makeWardPolygon(centerLng: number, centerLat: number, size = 0.012) {
  return {
    type: 'Polygon' as const,
    coordinates: [
      [
        [centerLng - size, centerLat - size],
        [centerLng + size, centerLat - size],
        [centerLng + size, centerLat + size],
        [centerLng - size, centerLat + size],
        [centerLng - size, centerLat - size],
      ],
    ],
  };
}

export async function ensureQuickSeed(): Promise<void> {
  const existingOrg = await Organization.findOne({ code: 'JNN' }).lean();
  if (existingOrg) return;

  console.log('[Seed] Initializing default Nagar Nigam organization & demo accounts...');
  const passwordHash = await bcrypt.hash('Password@123', 10);

  const org = await Organization.create({
    name: 'Jaipur Nagar Nigam',
    code: 'JNN',
    city: 'Jaipur',
    state: 'Rajasthan',
    timezone: 'Asia/Kolkata',
  });

  const depts = await Department.insertMany(
    DEPARTMENTS.map((d) => ({ organizationId: org._id, name: d.name, code: d.code }))
  );

  const zone = await Zone.create({
    organizationId: org._id,
    name: 'Central Zone',
    code: 'Z-01',
    boundary: makeWardPolygon(75.7873, 26.9124, 0.06),
  });

  const ward = await Ward.create({
    organizationId: org._id,
    zoneId: zone._id,
    wardNumber: 'W-01',
    name: 'Civil Lines Ward',
    boundary: makeWardPolygon(75.7873, 26.9124, 0.015),
    center: { type: 'Point', coordinates: [75.7873, 26.9124] },
  });

  // 1. Super Admin
  await User.create({
    organizationId: org._id,
    email: 'admin@nagarnigam.gov.in',
    phone: '9829000001',
    name: 'Rajesh Sharma (Commissioner)',
    passwordHash,
    role: UserRole.SUPER_ADMIN,
  });

  // 2. Department Admin
  await User.create({
    organizationId: org._id,
    email: 'dept.admin@nagarnigam.gov.in',
    phone: '9829000002',
    name: 'Meena Verma (SWM Head)',
    passwordHash,
    role: UserRole.DEPARTMENT_ADMIN,
    departmentId: depts[0]._id,
  });

  // 3. Supervisor
  const supUser = await User.create({
    organizationId: org._id,
    email: 'supervisor@nagarnigam.gov.in',
    phone: '9829000003',
    name: 'Vikram Singh (Supervisor)',
    passwordHash,
    role: UserRole.SUPERVISOR,
    departmentId: depts[0]._id,
  });
  const sup = await Supervisor.create({
    organizationId: org._id,
    userId: supUser._id,
    name: supUser.name,
    departmentId: depts[0]._id,
    assignedWards: [ward._id],
  });

  // 4. Field Worker
  const workerUser = await User.create({
    organizationId: org._id,
    email: 'worker@nagarnigam.gov.in',
    phone: '9829000004',
    name: 'Ramesh Kumar (Field Worker)',
    passwordHash,
    role: UserRole.FIELD_WORKER,
    departmentId: depts[0]._id,
  });
  const worker = await Employee.create({
    organizationId: org._id,
    userId: workerUser._id,
    employeeCode: 'EMP-0001',
    name: workerUser.name,
    phone: workerUser.phone,
    email: workerUser.email,
    role: UserRole.FIELD_WORKER,
    departmentId: depts[0]._id,
    wardId: ward._id,
    supervisorId: sup._id,
    designation: 'Sanitation Inspector',
    dutyStatus: DutyStatus.OFF_DUTY,
    trackingConsent: { granted: true, grantedAt: new Date(), browserLimitationAcknowledged: true },
  });

  // 5. Vehicle Driver
  const driverUser = await User.create({
    organizationId: org._id,
    email: 'driver@nagarnigam.gov.in',
    phone: '9829000005',
    name: 'Suresh Yadav (Driver)',
    passwordHash,
    role: UserRole.VEHICLE_DRIVER,
    departmentId: depts[0]._id,
  });
  const driver = await Employee.create({
    organizationId: org._id,
    userId: driverUser._id,
    employeeCode: 'DRV-0001',
    name: driverUser.name,
    phone: driverUser.phone,
    email: driverUser.email,
    role: UserRole.VEHICLE_DRIVER,
    departmentId: depts[0]._id,
    wardId: ward._id,
    supervisorId: sup._id,
    designation: 'Heavy Vehicle Driver',
    dutyStatus: DutyStatus.OFF_DUTY,
    trackingConsent: { granted: true, grantedAt: new Date(), browserLimitationAcknowledged: true },
  });

  const vehicle = await Vehicle.create({
    organizationId: org._id,
    registrationNumber: 'RJ-14-NN-1001',
    category: VehicleCategory.GARBAGE_TRUCK,
    manufacturer: 'Tata',
    model: 'Ace Hopper Tipper',
    departmentId: depts[0]._id,
    assignedDriverId: driver._id,
    primaryTrackingSource: PrimaryTrackingSource.HARDWARE_GPS,
    status: VehicleStatus.ACTIVE,
  });

  const rawKey = 'nn_gps_demo_device_key_1001';
  const device = await GPSDevice.create({
    organizationId: org._id,
    deviceId: 'GPS-JNN-1001',
    imei: '860000000001001',
    manufacturer: 'Teltonika',
    model: 'FMB920',
    protocol: GpsProtocol.HTTP_WEBHOOK,
    apiKeyHash: crypto.createHash('sha256').update(rawKey).digest('hex'),
    apiKeyPrefix: rawKey.slice(0, 14),
    assignedVehicleId: vehicle._id,
    status: GpsDeviceStatus.ONLINE,
    lastCommunication: new Date(),
  });
  vehicle.assignedGpsDeviceId = device._id;
  await vehicle.save();

  await Geofence.create({
    organizationId: org._id,
    name: 'Central Depot Geofence',
    type: GeofenceType.CIRCLE,
    center: { type: 'Point', coordinates: [75.7873, 26.9124] },
    radiusMeters: 500,
    departmentId: depts[0]._id,
    alertOnEntry: true,
    alertOnExit: true,
  });

  await Task.create({
    organizationId: org._id,
    taskCode: 'TSK-1001',
    title: 'Clear Main Market Garbage Point',
    description: 'Collect segregated waste from Sector 4 transfer station and transport to depot.',
    departmentId: depts[0]._id,
    wardId: ward._id,
    assignedWorkers: [worker._id],
    assignedVehicleId: vehicle._id,
    createdBy: supUser._id,
    priority: TaskPriority.HIGH,
    workLocation: 'MI Road Main Market, Ward 1',
    location: { type: 'Point', coordinates: [75.792, 26.915] },
    deadline: new Date(Date.now() + 8 * 3600 * 1000),
    status: TaskStatus.ASSIGNED,
  });

  console.log('[Seed] Quick seed complete. Default password for all demo accounts: Password@123');
}

export async function seedFullDemo(): Promise<void> {
  await ensureQuickSeed();
  const org = await Organization.findOne({ code: 'JNN' });
  if (!org) throw new Error('Organization not found');

  const existingSimCount = await Employee.countDocuments({
    organizationId: org._id,
    isSimulated: true,
  });
  if (existingSimCount >= 550) {
    console.log(`[Seed] Full demo data already present (${existingSimCount} simulated employees).`);
    return;
  }

  console.log('[Seed] Generating full 600-employee, 100-vehicle, 30-ward demo dataset...');
  const passwordHash = await bcrypt.hash('Password@123', 10);
  const depts = await Department.find({ organizationId: org._id }).lean();

  // Ensure 3 Zones & 30 Wards
  const zones: Array<{ _id: unknown }> = await Zone.find({ organizationId: org._id }).lean();
  while (zones.length < 3) {
    const idx = zones.length + 1;
    const z = await Zone.create({
      organizationId: org._id,
      name: `Zone ${idx}`,
      code: `Z-0${idx}`,
    });
    zones.push({ _id: z._id });
  }

  const wards: Array<{
    _id: unknown;
    wardNumber: string;
    name: string;
    center?: { coordinates?: number[] };
  }> = await Ward.find({ organizationId: org._id }).lean();
  for (let w = wards.length + 1; w <= 30; w++) {
    const cLng = 75.74 + ((w % 6) * 0.02);
    const cLat = 26.87 + (Math.floor(w / 6) * 0.02);
    const created = await Ward.create({
      organizationId: org._id,
      zoneId: zones[w % zones.length]._id,
      wardNumber: `W-${String(w).padStart(2, '0')}`,
      name: `Ward ${w} Municipal Sector`,
      boundary: makeWardPolygon(cLng, cLat, 0.009),
      center: { type: 'Point', coordinates: [cLng, cLat] },
    });
    wards.push({
      _id: created._id,
      wardNumber: created.wardNumber,
      name: created.name,
      center: created.center,
    });
  }

  // Ensure 20 Supervisors & 20 Teams
  const supervisors: Array<{ _id: unknown }> = await Supervisor.find({
    organizationId: org._id,
  }).lean();
  const teams: Array<{ _id: unknown }> = await Team.find({ organizationId: org._id }).lean();
  for (let s = supervisors.length + 1; s <= 20; s++) {
    const dept = depts[s % depts.length];
    const ward = wards[s % wards.length];
    const u = await User.create({
      organizationId: org._id,
      email: `sim.sup.${s}@nagarnigam.gov.in`,
      phone: `980001${String(s).padStart(4, '0')}`,
      name: `Supervisor ${s}`,
      passwordHash,
      role: UserRole.SUPERVISOR,
      departmentId: dept._id,
    });
    const sup = await Supervisor.create({
      organizationId: org._id,
      userId: u._id,
      name: u.name,
      departmentId: dept._id,
      assignedWards: [ward._id],
    });
    supervisors.push({ _id: sup._id });

    const team = await Team.create({
      organizationId: org._id,
      name: `${dept.code} Team ${s}`,
      departmentId: dept._id,
      wardId: ward._id,
      supervisorId: sup._id,
    });
    teams.push({ _id: team._id });
  }

  // Create 600 simulated employees (100 drivers + 500 field workers)
  const drivers: Array<{ _id: unknown; departmentId: unknown; wardId?: unknown }> = [];
  const workers: Array<{ _id: unknown; departmentId: unknown; wardId?: unknown }> = [];
  const latestLocationsBatch: Array<Record<string, unknown>> = [];

  for (let i = 1; i <= 600; i++) {
    const isDriver = i <= 100;
    const dept = depts[i % depts.length];
    const ward = wards[i % wards.length];
    const sup = supervisors[i % supervisors.length];
    const team = teams[i % teams.length];
    const role = isDriver ? UserRole.VEHICLE_DRIVER : UserRole.FIELD_WORKER;

    const u = await User.create({
      organizationId: org._id,
      email: `sim.emp.${i}@nagarnigam.gov.in`,
      phone: `97000${String(i).padStart(5, '0')}`,
      name: isDriver ? `Driver ${i}` : `Field Worker ${i}`,
      passwordHash,
      role,
      departmentId: dept._id,
    });

    const emp = await Employee.create({
      organizationId: org._id,
      userId: u._id,
      employeeCode: `SIM-${String(i).padStart(4, '0')}`,
      name: u.name,
      phone: u.phone,
      email: u.email,
      role,
      departmentId: dept._id,
      wardId: ward._id,
      supervisorId: sup._id,
      teamId: team._id,
      designation: isDriver ? 'Vehicle Operator' : 'Field Executive',
      dutyStatus: i % 4 === 0 ? DutyStatus.OFF_DUTY : DutyStatus.ON_DUTY,
      trackingConsent: { granted: true, grantedAt: new Date(), browserLimitationAcknowledged: true },
      todayDistanceMeters: Math.round(Math.random() * 8000),
      isSimulated: true,
    });

    if (isDriver) drivers.push(emp);
    else workers.push(emp);

    const cLng = ward.center?.coordinates?.[0] ?? 75.7873;
    const cLat = ward.center?.coordinates?.[1] ?? 26.9124;

    if (!isDriver && i <= 160) {
      latestLocationsBatch.push({
        organizationId: org._id,
        entityType: EntityType.EMPLOYEE,
        entityId: emp._id,
        departmentId: dept._id,
        wardId: ward._id,
        supervisorId: sup._id,
        teamId: team._id,
        location: {
          type: 'Point',
          coordinates: [cLng + (Math.random() - 0.5) * 0.01, cLat + (Math.random() - 0.5) * 0.01],
        },
        speed: i % 3 === 0 ? 0 : 4,
        heading: Math.round(Math.random() * 360),
        accuracy: 10,
        source: GpsSource.SIMULATOR,
        onlineStatus: i % 10 === 0 ? OnlineStatus.OFFLINE : OnlineStatus.ONLINE,
        movementStatus: i % 3 === 0 ? MovementStatus.IDLE : MovementStatus.MOVING,
        dutyStatus: emp.dutyStatus,
        gpsStatus: i % 10 === 0 ? GpsStatus.STALE : GpsStatus.ACTIVE,
        isSimulated: true,
        timestamp: new Date(),
        receivedAt: new Date(),
      });
    }
  }

  // Create 100 Vehicles + 100 GPS Devices
  const vehicles: Array<{ _id: unknown; departmentId: unknown }> = [];
  for (let v = 1; v <= 100; v++) {
    const dept = depts[v % depts.length];
    const driver = drivers[v - 1];
    const cat = VEHICLE_CATEGORIES[v % VEHICLE_CATEGORIES.length];

    const veh = await Vehicle.create({
      organizationId: org._id,
      registrationNumber: `RJ-14-SIM-${String(1000 + v)}`,
      category: cat,
      manufacturer: v % 2 === 0 ? 'Tata' : 'Ashok Leyland',
      model: 'Municipal Carrier',
      departmentId: dept._id,
      assignedDriverId: driver._id,
      primaryTrackingSource: PrimaryTrackingSource.HARDWARE_GPS,
      status: v % 15 === 0 ? VehicleStatus.MAINTENANCE : VehicleStatus.ACTIVE,
      isSimulated: true,
    });

    const devKey = `sim_key_${v}`;
    const dev = await GPSDevice.create({
      organizationId: org._id,
      deviceId: `SIM-GPS-${String(v).padStart(3, '0')}`,
      imei: `86999000000${String(v).padStart(4, '0')}`,
      manufacturer: 'Teltonika',
      model: 'FMB920',
      protocol: GpsProtocol.SIMULATOR,
      apiKeyHash: crypto.createHash('sha256').update(devKey).digest('hex'),
      apiKeyPrefix: devKey.slice(0, 8),
      assignedVehicleId: veh._id,
      status: v % 12 === 0 ? GpsDeviceStatus.OFFLINE : GpsDeviceStatus.ONLINE,
      lastCommunication: new Date(),
      isSimulated: true,
    });
    veh.assignedGpsDeviceId = dev._id;
    await veh.save();
    vehicles.push(veh);

    const ward = wards[v % wards.length];
    const cLng = ward.center?.coordinates?.[0] ?? 75.7873;
    const cLat = ward.center?.coordinates?.[1] ?? 26.9124;

    latestLocationsBatch.push({
      organizationId: org._id,
      entityType: EntityType.VEHICLE,
      entityId: veh._id,
      departmentId: dept._id,
      wardId: ward._id,
      location: {
        type: 'Point',
        coordinates: [cLng + (Math.random() - 0.5) * 0.015, cLat + (Math.random() - 0.5) * 0.015],
      },
      speed: v % 5 === 0 ? 0 : Math.round(18 + Math.random() * 25),
      heading: Math.round(Math.random() * 360),
      ignition: v % 5 !== 0,
      source: GpsSource.SIMULATOR,
      onlineStatus: v % 12 === 0 ? OnlineStatus.OFFLINE : OnlineStatus.ONLINE,
      movementStatus: v % 5 === 0 ? MovementStatus.IDLE : MovementStatus.MOVING,
      dutyStatus: DutyStatus.ON_DUTY,
      gpsStatus: v % 12 === 0 ? GpsStatus.UNAVAILABLE : GpsStatus.ACTIVE,
      isSimulated: true,
      timestamp: new Date(),
      receivedAt: new Date(),
    });
  }

  if (latestLocationsBatch.length > 0) {
    await LatestLocation.insertMany(latestLocationsBatch);
  }

  // Create 50 active tasks
  const adminUser = await User.findOne({ organizationId: org._id, role: UserRole.SUPER_ADMIN }).lean();
  const taskStatuses = [TaskStatus.ASSIGNED, TaskStatus.IN_PROGRESS, TaskStatus.COMPLETED];
  for (let t = 1; t <= 50; t++) {
    const ward = wards[t % wards.length];
    const dept = depts[t % depts.length];
    const wkr = workers[t % workers.length];
    const veh = vehicles[t % vehicles.length];
    const cLng = ward.center?.coordinates?.[0] ?? 75.7873;
    const cLat = ward.center?.coordinates?.[1] ?? 26.9124;

    await Task.create({
      organizationId: org._id,
      taskCode: `SIM-TSK-${String(t).padStart(3, '0')}`,
      title: `Ward ${ward.wardNumber} ${dept.code} Inspection #${t}`,
      description: `Scheduled municipal field operation for ${dept.name}`,
      departmentId: dept._id,
      wardId: ward._id,
      assignedWorkers: [wkr._id as never],
      assignedVehicleId: veh._id as never,
      createdBy: adminUser!._id,
      priority: t % 4 === 0 ? TaskPriority.URGENT : TaskPriority.MEDIUM,
      workLocation: `${ward.name}, Jaipur`,
      location: { type: 'Point', coordinates: [cLng, cLat] },
      deadline: new Date(Date.now() + (t % 2 === 0 ? 6 : -2) * 3600 * 1000),
      status: taskStatuses[t % taskStatuses.length],
    });
  }

  // Seed 40 Attendance records for today
  const todayStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  const attendanceBatch = workers.slice(0, 40).map((w, idx) => {
    const checkIn = new Date(Date.now() - (4 + (idx % 3)) * 3600 * 1000);
    const isLate = idx % 5 === 0;
    return {
      organizationId: org._id,
      employeeId: w._id,
      departmentId: w.departmentId,
      date: todayStr,
      checkInTime: checkIn,
      checkInLocation: { type: 'Point', coordinates: [75.7873, 26.9124] },
      workingMinutes: 240 + (idx % 6) * 30,
      lateArrival: isLate,
      status: isLate ? AttendanceStatus.LATE : AttendanceStatus.PRESENT,
    };
  });
  await Attendance.insertMany(attendanceBatch);

  // Seed 10 Routes & 20 Trips
  const routesBatch = [];
  for (let r = 1; r <= 10; r++) {
    const dept = depts[r % depts.length];
    const ward = wards[r % wards.length];
    const veh = vehicles[r % vehicles.length];
    const cLng = ward.center?.coordinates?.[0] ?? 75.7873;
    const cLat = ward.center?.coordinates?.[1] ?? 26.9124;
    const route = await Route.create({
      organizationId: org._id,
      name: `${ward.wardNumber} ${dept.code} Collection Route ${r}`,
      departmentId: dept._id,
      wardId: ward._id,
      assignedVehicleId: veh._id,
      stops: [
        { name: 'Depot Start', latitude: cLat, longitude: cLng, order: 1 },
        { name: 'Sector Point A', latitude: cLat + 0.005, longitude: cLng + 0.005, order: 2 },
        { name: 'Transfer Station', latitude: cLat + 0.01, longitude: cLng - 0.003, order: 3 },
      ],
      estimatedDistanceKm: Number((4.5 + r * 0.6).toFixed(1)),
    });
    routesBatch.push(route);
  }

  for (let tr = 1; tr <= 20; tr++) {
    const veh = vehicles[tr % vehicles.length];
    const drv = drivers[tr % drivers.length];
    const rt = routesBatch[tr % routesBatch.length];
    const active = tr <= 8;
    await Trip.create({
      organizationId: org._id,
      vehicleId: veh._id,
      driverId: drv._id,
      routeId: rt._id,
      status: active ? TripStatus.IN_PROGRESS : TripStatus.COMPLETED,
      startTime: new Date(Date.now() - tr * 1800 * 1000),
      endTime: active ? undefined : new Date(Date.now() - (tr - 1) * 900 * 1000),
      distanceKm: Number((3.2 + (tr % 7) * 1.4).toFixed(2)),
      idleMinutes: (tr % 4) * 6,
      deviationCount: tr % 6 === 0 ? 1 : 0,
    });
  }

  // Seed Notifications & Emergency SOS Alerts
  await Notification.insertMany([
    {
      organizationId: org._id,
      departmentId: depts[0]._id,
      eventType: NotificationEventType.VEHICLE_OFFLINE,
      priority: NotificationPriority.HIGH,
      title: 'Vehicle GPS Offline: RJ-14-SIM-1012',
      message: 'Hardware GPS device SIM-GPS-012 has not reported for 12 minutes.',
    },
    {
      organizationId: org._id,
      departmentId: depts[0]._id,
      eventType: NotificationEventType.GEOFENCE_EXIT,
      priority: NotificationPriority.MEDIUM,
      title: 'Geofence Exit: Central Depot Geofence',
      message: 'RJ-14-NN-1001 exited Central Depot Geofence on morning shift.',
    },
    {
      organizationId: org._id,
      departmentId: depts[1]._id,
      eventType: NotificationEventType.TASK_OVERDUE,
      priority: NotificationPriority.HIGH,
      title: 'Overdue Work Order: SIM-TSK-003',
      message: 'Ward W-03 PWD Inspection #3 passed scheduled SLA deadline.',
    },
    {
      organizationId: org._id,
      departmentId: depts[2]._id,
      eventType: NotificationEventType.MAINTENANCE_DUE,
      priority: NotificationPriority.MEDIUM,
      title: 'Scheduled Maintenance Due: RJ-14-SIM-1015',
      message: 'Vehicle fitness & oil service due within 5 days.',
    },
  ]);

  await EmergencyAlert.insertMany([
    {
      organizationId: org._id,
      reporterUserId: adminUser!._id,
      reporterName: 'Ramesh Kumar (Field Worker)',
      departmentId: depts[0]._id,
      location: { type: 'Point', coordinates: [75.791, 26.915] },
      message: 'Waterlogging emergency & road blockage near MI Road',
      status: EmergencyStatus.ACTIVE,
    },
    {
      organizationId: org._id,
      reporterUserId: adminUser!._id,
      reporterName: 'Suresh Yadav (Driver)',
      departmentId: depts[0]._id,
      location: { type: 'Point', coordinates: [75.782, 26.908] },
      message: 'Vehicle breakdown on Tonk Road',
      status: EmergencyStatus.RESOLVED,
      resolutionRemarks: 'Recovery vehicle dispatched and cleared',
      resolvedAt: new Date(),
    },
  ]);

  await AuditLog.insertMany([
    {
      organizationId: org._id,
      actorId: adminUser!._id,
      actorEmail: 'admin@nagarnigam.gov.in',
      actorRole: UserRole.SUPER_ADMIN,
      action: 'SEED_DEMO_DATASET',
      resource: 'Organization',
      resourceId: org._id.toString(),
      ipAddress: '127.0.0.1',
      timestamp: new Date(),
    },
  ]);

  console.log('[Seed] Full demo dataset seeded successfully!');
}

if (require.main === module) {
  (async () => {
    await connectDatabase();
    await initRedis();
    await seedFullDemo();
    await closeRedis();
    await disconnectDatabase();
    process.exit(0);
  })().catch((err) => {
    console.error('[Seed] Error:', err);
    process.exit(1);
  });
}
