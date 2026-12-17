import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import http from 'http';
import request from 'supertest';
import { io as ioClient, Socket } from 'socket.io-client';
import {
  DutyStatus,
  EntityType,
  GeofenceType,
  GpsSource,
  TaskPriority,
  TaskStatus,
  UserRole,
  VehicleCategory,
} from '@municipal/shared';
import { connectDatabase, disconnectDatabase } from '../src/config/database';
import { closeRedis, initRedis } from '../src/config/redis';
import { initSocketIO } from '../src/config/socket';
import { createApp } from '../src/app';
import { ensureQuickSeed } from '../src/scripts/seedDemo';
import { Department, Employee, Notification, Supervisor } from '../src/models';

let httpServer: http.Server;
let baseUrl: string;
let adminToken: string;
let deptAdminToken: string;
let supervisorToken: string;
let departmentId: string;
let otherDepartmentId: string;
let supervisorId: string;

let createdEmployeeId: string;
let createdEmployeeToken: string;
let createdVehicleId: string;
let createdDeviceId: string;
let createdDeviceApiKey: string;
let createdTaskId: string;
let createdTripId: string;

beforeAll(async () => {
  process.env.USE_IN_MEMORY_DB = 'true';
  process.env.USE_IN_MEMORY_REDIS = 'true';
  process.env.NODE_ENV = 'test';

  await connectDatabase();
  await initRedis();
  await ensureQuickSeed();

  const app = createApp();
  httpServer = http.createServer(app);
  initSocketIO(httpServer);

  await new Promise<void>((resolve) => {
    httpServer.listen(0, () => {
      const addr = httpServer.address() as { port: number };
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });

  // Login Admin, Dept Admin, Supervisor
  const adminLogin = await request(baseUrl)
    .post('/api/v1/auth/login')
    .send({ email: 'admin@nagarnigam.gov.in', password: 'Password@123' });
  adminToken = adminLogin.body.data.accessToken;

  const deptLogin = await request(baseUrl)
    .post('/api/v1/auth/login')
    .send({ email: 'dept.admin@nagarnigam.gov.in', password: 'Password@123' });
  deptAdminToken = deptLogin.body.data.accessToken;

  const supLogin = await request(baseUrl)
    .post('/api/v1/auth/login')
    .send({ email: 'supervisor@nagarnigam.gov.in', password: 'Password@123' });
  supervisorToken = supLogin.body.data.accessToken;

  const depts = await Department.find({}).lean();
  departmentId = depts[0]._id.toString();
  otherDepartmentId = depts[1]._id.toString();

  const sup = await Supervisor.findOne({}).lean();
  supervisorId = sup!._id.toString();
});

afterAll(async () => {
  await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  await closeRedis();
  await disconnectDatabase();
});

describe('Smart Municipal Operations Platform — 17 Acceptance Tests', () => {
  it('TEST 1: Admin creates an employee and assigns a department and supervisor', async () => {
    const res = await request(baseUrl)
      .post('/api/v1/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Test Field Worker',
        email: 'test.worker@nagarnigam.gov.in',
        phone: '9829999999',
        password: 'Password@123',
        employeeCode: 'EMP-TEST-01',
        role: UserRole.FIELD_WORKER,
        departmentId,
        supervisorId,
        designation: 'Sanitation Worker',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.departmentId).toBe(departmentId);
    expect(res.body.data.supervisorId).toBe(supervisorId);
    createdEmployeeId = res.body.data._id;
  });

  it('TEST 2: Employee logs in, starts duty and grants GPS permission', async () => {
    const login = await request(baseUrl)
      .post('/api/v1/auth/login')
      .send({ email: 'test.worker@nagarnigam.gov.in', password: 'Password@123' });
    expect(login.status).toBe(200);
    createdEmployeeToken = login.body.data.accessToken;

    const checkIn = await request(baseUrl)
      .post('/api/v1/attendance/check-in')
      .set('Authorization', `Bearer ${createdEmployeeToken}`)
      .send({ latitude: 26.9124, longitude: 75.7873, consentGranted: true });

    expect(checkIn.status).toBe(201);
    expect(checkIn.body.data.dutyStatus).toBe(DutyStatus.ON_DUTY);
  });

  it('TEST 3 & 4: Employee location reaches backend, appears on admin map, and broadcasts via Socket.IO', async () => {
    const adminSocket: Socket = ioClient(baseUrl, {
      auth: { token: adminToken },
      transports: ['websocket'],
    });

    await new Promise<void>((resolve) => adminSocket.on('connect', () => resolve()));

    const socketEventPromise = new Promise<Record<string, unknown>>((resolve) => {
      adminSocket.on('location:update', (payload) => {
        if (payload.entityId === createdEmployeeId) {
          resolve(payload);
        }
      });
    });

    const locRes = await request(baseUrl)
      .post('/api/v1/locations/mobile')
      .set('Authorization', `Bearer ${createdEmployeeToken}`)
      .send({
        latitude: 26.9135,
        longitude: 75.7885,
        accuracy: 12,
        speed: 4,
        heading: 90,
      });

    expect(locRes.status).toBe(200);
    const socketPayload = await socketEventPromise;
    expect(socketPayload.entityType).toBe(EntityType.EMPLOYEE);
    expect(socketPayload.latitude).toBeCloseTo(26.9135, 4);

    adminSocket.disconnect();

    const liveRes = await request(baseUrl)
      .get('/api/v1/locations/live')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(liveRes.status).toBe(200);
    const found = liveRes.body.data.find(
      (l: { entityId: string }) => l.entityId === createdEmployeeId
    );
    expect(found).toBeDefined();
    expect(found.latitude).toBeCloseTo(26.9135, 4);
  });

  it('TEST 5: Employee ends duty and tracking stops', async () => {
    const checkOut = await request(baseUrl)
      .post('/api/v1/attendance/check-out')
      .set('Authorization', `Bearer ${createdEmployeeToken}`)
      .send({ latitude: 26.9135, longitude: 75.7885 });
    expect(checkOut.status).toBe(200);
    expect(checkOut.body.data.dutyStatus).toBe(DutyStatus.OFF_DUTY);

    const blockedLoc = await request(baseUrl)
      .post('/api/v1/locations/mobile')
      .set('Authorization', `Bearer ${createdEmployeeToken}`)
      .send({ latitude: 26.914, longitude: 75.789 });
    expect(blockedLoc.status).toBe(403);
    expect(blockedLoc.body.error.code).toBe('DUTY_NOT_STARTED');
  });

  it('TEST 6: Admin registers a GPS device and assigns it to a vehicle', async () => {
    const vehRes = await request(baseUrl)
      .post('/api/v1/vehicles')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        registrationNumber: 'RJ-14-TEST-99',
        category: VehicleCategory.GARBAGE_TRUCK,
        manufacturer: 'Tata',
        model: 'Prima',
        departmentId,
      });
    expect(vehRes.status).toBe(201);
    createdVehicleId = vehRes.body.data._id;

    const devRes = await request(baseUrl)
      .post('/api/v1/gps-devices')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        deviceId: 'GPS-TEST-99',
        imei: '860000000009999',
        manufacturer: 'Teltonika',
        model: 'FMB920',
        assignedVehicleId: createdVehicleId,
      });
    expect(devRes.status).toBe(201);
    createdDeviceId = devRes.body.data.device.deviceId;
    createdDeviceApiKey = devRes.body.data.apiKey;
    expect(createdDeviceApiKey).toMatch(/^nn_gps_/);
  });

  it('TEST 7: Valid hardware packet is received and appears on map with HARDWARE_GPS source', async () => {
    const newerTime = new Date(Date.now() - 5000).toISOString();
    const webhookRes = await request(baseUrl)
      .post('/api/v1/gps-gateway/webhook/generic-json')
      .set('x-device-api-key', createdDeviceApiKey)
      .send({
        deviceId: createdDeviceId,
        lat: 26.9201,
        lon: 75.7955,
        speed: 35,
        heading: 180,
        ignition: true,
        timestamp: newerTime,
      });

    expect(webhookRes.status).toBe(200);
    expect(webhookRes.body.data.source).toBe(GpsSource.HARDWARE_GPS);
    expect(webhookRes.body.data.latestLocation.entityId).toBe(createdVehicleId);
  });

  it('TEST 8: Stale hardware packet cannot overwrite a newer location', async () => {
    const staleTime = new Date(Date.now() - 120_000).toISOString();
    const staleRes = await request(baseUrl)
      .post('/api/v1/gps-gateway/webhook/generic-json')
      .set('x-device-api-key', createdDeviceApiKey)
      .send({
        deviceId: createdDeviceId,
        lat: 26.85,
        lon: 75.75,
        speed: 10,
        timestamp: staleTime,
      });

    expect(staleRes.status).toBe(400);
    expect(staleRes.body.error.code).toBe('STALE_PACKET_IGNORED');
  });

  it('TEST 9: Vehicle driver starts and ends a trip', async () => {
    const driverLogin = await request(baseUrl)
      .post('/api/v1/auth/login')
      .send({ email: 'driver@nagarnigam.gov.in', password: 'Password@123' });
    const driverToken = driverLogin.body.data.accessToken;

    const startRes = await request(baseUrl)
      .post('/api/v1/fleet/trips/start')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ latitude: 26.9124, longitude: 75.7873 });
    expect(startRes.status).toBe(201);
    createdTripId = startRes.body.data._id;

    const endRes = await request(baseUrl)
      .post(`/api/v1/fleet/trips/${createdTripId}/end`)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ latitude: 26.918, longitude: 75.791 });
    expect(endRes.status).toBe(200);
    expect(endRes.body.data.status).toBe('COMPLETED');
  });

  it('TEST 10 & 11: Admin assigns task, worker updates status, uploads photo, supervisor verifies', async () => {
    const taskRes = await request(baseUrl)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Clean Ward 1 Drain',
        description: 'Clear storm water drain near market',
        departmentId,
        assignedWorkers: [createdEmployeeId],
        priority: TaskPriority.HIGH,
        workLocation: 'MI Road',
        latitude: 26.915,
        longitude: 75.79,
        deadline: new Date(Date.now() + 3600_000).toISOString(),
      });
    expect(taskRes.status).toBe(201);
    createdTaskId = taskRes.body.data._id;

    const progRes = await request(baseUrl)
      .patch(`/api/v1/tasks/${createdTaskId}/status`)
      .set('Authorization', `Bearer ${createdEmployeeToken}`)
      .send({ status: TaskStatus.COMPLETED, remarks: 'Drain cleared' });
    expect(progRes.status).toBe(200);
    expect(progRes.body.data.status).toBe(TaskStatus.COMPLETED);

    // Upload completion photo
    const photoRes = await request(baseUrl)
      .post(`/api/v1/tasks/${createdTaskId}/attachments`)
      .set('Authorization', `Bearer ${createdEmployeeToken}`)
      .field('type', 'AFTER')
      .attach('photo', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), {
        filename: 'after.png',
        contentType: 'image/png',
      });
    expect(photoRes.status).toBe(201);

    // Supervisor verifies
    const verifyRes = await request(baseUrl)
      .patch(`/api/v1/tasks/${createdTaskId}/verify`)
      .set('Authorization', `Bearer ${supervisorToken}`)
      .send({ approved: true, remarks: 'Verified with photo' });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.status).toBe(TaskStatus.VERIFIED);
  });

  it('TEST 12: Attendance records are correctly created and reported', async () => {
    const attRes = await request(baseUrl)
      .get('/api/v1/attendance')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(attRes.status).toBe(200);
    expect(attRes.body.data.length).toBeGreaterThanOrEqual(1);

    const repRes = await request(baseUrl)
      .get('/api/v1/reports/attendance')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(repRes.status).toBe(200);
    expect(repRes.body.data.rows.length).toBeGreaterThanOrEqual(1);
  });

  it('TEST 13: Geofence entry and exit generate appropriate alerts', async () => {
    const gfRes = await request(baseUrl)
      .post('/api/v1/geofences')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Test Restricted Zone',
        type: GeofenceType.CIRCLE,
        center: [75.82, 26.95],
        radiusMeters: 200,
        assignedVehicles: [createdVehicleId],
        alertOnEntry: true,
        alertOnExit: true,
      });
    expect(gfRes.status).toBe(201);

    // Move vehicle INSIDE geofence
    await request(baseUrl)
      .post('/api/v1/gps-gateway/webhook/generic-json')
      .set('x-device-api-key', createdDeviceApiKey)
      .send({
        deviceId: createdDeviceId,
        lat: 26.95,
        lon: 75.82,
        speed: 20,
        timestamp: new Date(Date.now() + 1000).toISOString(),
      });

    await new Promise((r) => setTimeout(r, 200));
    const entryNotif = await Notification.findOne({ title: /Geofence Entry: Test Restricted Zone/ }).lean();
    expect(entryNotif).not.toBeNull();

    // Move vehicle OUTSIDE geofence
    await request(baseUrl)
      .post('/api/v1/gps-gateway/webhook/generic-json')
      .set('x-device-api-key', createdDeviceApiKey)
      .send({
        deviceId: createdDeviceId,
        lat: 26.98,
        lon: 75.85,
        speed: 30,
        timestamp: new Date(Date.now() + 3000).toISOString(),
      });

    await new Promise((r) => setTimeout(r, 200));
    const exitNotif = await Notification.findOne({ title: /Geofence Exit: Test Restricted Zone/ }).lean();
    expect(exitNotif).not.toBeNull();
  });

  it('TEST 14: SOS creates emergency incident and notifies authorized users', async () => {
    const sosRes = await request(baseUrl)
      .post('/api/v1/emergency/sos')
      .set('Authorization', `Bearer ${createdEmployeeToken}`)
      .send({ latitude: 26.913, longitude: 75.788, message: 'Need immediate backup' });

    expect(sosRes.status).toBe(201);
    expect(sosRes.body.data.status).toBe('ACTIVE');

    const resolveRes = await request(baseUrl)
      .patch(`/api/v1/emergency/${sosRes.body.data._id}/resolve`)
      .set('Authorization', `Bearer ${supervisorToken}`)
      .send({ remarks: 'Support dispatched' });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.data.status).toBe('RESOLVED');
  });

  it('TEST 15: Unauthorized users cannot access other departments or employees location history', async () => {
    // Field worker cannot access another employee's history
    const otherEmp = await Employee.findOne({ employeeCode: 'DRV-0001' }).lean();
    const workerForbidden = await request(baseUrl)
      .get(`/api/v1/locations/history/EMPLOYEE/${otherEmp!._id}`)
      .set('Authorization', `Bearer ${createdEmployeeToken}`);
    expect(workerForbidden.status).toBe(403);

    // Department admin cannot create employee in another department
    const deptForbidden = await request(baseUrl)
      .post('/api/v1/employees')
      .set('Authorization', `Bearer ${deptAdminToken}`)
      .send({
        name: 'Cross Dept Attempt',
        email: 'cross@nagarnigam.gov.in',
        phone: '9829000999',
        employeeCode: 'EMP-CROSS',
        departmentId: otherDepartmentId,
        designation: 'Inspector',
      });
    expect(deptForbidden.status).toBe(403);
  });

  it('TEST 16 & 17: Dashboard summary responds fast and invalid GPS coordinates are rejected', async () => {
    const start = Date.now();
    const dashRes = await request(baseUrl)
      .get('/api/v1/dashboard/summary')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(dashRes.status).toBe(200);
    expect(Date.now() - start).toBeLessThan(2000);

    // Reject (0,0) null-island hardware packet
    const invalidCoord = await request(baseUrl)
      .post('/api/v1/gps-gateway/webhook/generic-json')
      .set('x-device-api-key', createdDeviceApiKey)
      .send({
        deviceId: createdDeviceId,
        lat: 0,
        lon: 0,
        timestamp: new Date().toISOString(),
      });
    expect(invalidCoord.status).toBe(400);
    expect(invalidCoord.body.error.code).toBe('INVALID_COORDINATES');
  });
});

