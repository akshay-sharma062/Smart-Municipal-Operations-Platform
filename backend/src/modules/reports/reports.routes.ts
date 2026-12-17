import { Router, Response } from 'express';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Permission, UserRole } from '@municipal/shared';
import {
  Attendance,
  EmergencyAlert,
  Employee,
  GPSDevice,
  Task,
  Trip,
  Vehicle,
} from '../../models';
import { authenticate, AuthenticatedRequest, requirePermission } from '../../middleware/auth.middleware';
import { sendError, sendSuccess } from '../../utils/apiResponse';

const router = Router();
router.use(authenticate);
router.use(requirePermission(Permission.VIEW_ANALYTICS));

async function buildReportData(
  type: string,
  orgId: string,
  query: Record<string, unknown>,
  userRole: UserRole,
  userDeptId?: string
): Promise<{ title: string; columns: string[]; rows: Array<Record<string, unknown>> }> {
  const deptFilter =
    userRole === UserRole.DEPARTMENT_ADMIN && userDeptId
      ? userDeptId
      : (query.departmentId as string | undefined);

  switch (type) {
    case 'attendance': {
      const filter: Record<string, unknown> = { organizationId: orgId };
      if (deptFilter) filter.departmentId = deptFilter;
      if (query.date) filter.date = query.date;
      const records = await Attendance.find(filter)
        .populate('employeeId', 'name employeeCode')
        .populate('departmentId', 'name')
        .limit(500)
        .lean();
      return {
        title: 'Employee Attendance Report',
        columns: ['Date', 'Employee', 'Code', 'Department', 'Status', 'Working Minutes', 'Late'],
        rows: records.map((r) => {
          const emp = r.employeeId as unknown as { name?: string; employeeCode?: string } | null;
          const dept = r.departmentId as unknown as { name?: string } | null;
          return {
            Date: r.date,
            Employee: emp?.name || 'Unavailable',
            Code: emp?.employeeCode || 'Unavailable',
            Department: dept?.name || 'Unavailable',
            Status: r.status,
            'Working Minutes': r.workingMinutes,
            Late: r.lateArrival ? 'Yes' : 'No',
          };
        }),
      };
    }

    case 'vehicles': {
      const filter: Record<string, unknown> = { organizationId: orgId, isDeleted: false };
      if (deptFilter) filter.departmentId = deptFilter;
      const vehicles = await Vehicle.find(filter).populate('departmentId', 'name').limit(500).lean();
      const trips = await Trip.find({ organizationId: orgId }).lean();
      return {
        title: 'Vehicle Utilization & Trips Report',
        columns: ['Registration', 'Category', 'Department', 'Status', 'Total Trips', 'Distance (km)'],
        rows: vehicles.map((v) => {
          const vTrips = trips.filter((t) => t.vehicleId.toString() === v._id.toString());
          const dist = vTrips.reduce((s, t) => s + (t.distanceKm || 0), 0);
          const dept = v.departmentId as unknown as { name?: string } | null;
          return {
            Registration: v.registrationNumber,
            Category: v.category,
            Department: dept?.name || 'Unavailable',
            Status: v.status,
            'Total Trips': vTrips.length,
            'Distance (km)': Number(dist.toFixed(2)),
          };
        }),
      };
    }

    case 'tasks': {
      const filter: Record<string, unknown> = { organizationId: orgId, isDeleted: false };
      if (deptFilter) filter.departmentId = deptFilter;
      const tasks = await Task.find(filter).populate('departmentId', 'name').limit(500).lean();
      return {
        title: 'Municipal Tasks & Work Orders Report',
        columns: ['Code', 'Title', 'Department', 'Priority', 'Status', 'Deadline'],
        rows: tasks.map((t) => {
          const dept = t.departmentId as unknown as { name?: string } | null;
          return {
            Code: t.taskCode,
            Title: t.title,
            Department: dept?.name || 'Unavailable',
            Priority: t.priority,
            Status: t.status,
            Deadline: new Date(t.deadline).toISOString().slice(0, 10),
          };
        }),
      };
    }

    case 'gps-devices': {
      const devices = await GPSDevice.find({ organizationId: orgId, isDeleted: false })
        .populate('assignedVehicleId', 'registrationNumber')
        .limit(500)
        .lean();
      return {
        title: 'GPS Device Health Report',
        columns: ['Device ID', 'IMEI', 'Protocol', 'Vehicle', 'Status', 'Last Communication'],
        rows: devices.map((d) => {
          const veh = d.assignedVehicleId as unknown as { registrationNumber?: string } | null;
          return {
            'Device ID': d.deviceId,
            IMEI: d.imei,
            Protocol: d.protocol,
            Vehicle: veh?.registrationNumber || 'Unassigned',
            Status: d.status,
            'Last Communication': d.lastCommunication
              ? new Date(d.lastCommunication).toISOString()
              : 'Never',
          };
        }),
      };
    }

    case 'emergency': {
      const alerts = await EmergencyAlert.find({ organizationId: orgId })
        .sort({ createdAt: -1 })
        .limit(500)
        .lean();
      return {
        title: 'Emergency SOS Incidents Report',
        columns: ['Reporter', 'Status', 'Latitude', 'Longitude', 'Message', 'Resolution'],
        rows: alerts.map((a) => ({
          Reporter: a.reporterName,
          Status: a.status,
          Latitude: a.location.coordinates[1],
          Longitude: a.location.coordinates[0],
          Message: a.message || 'N/A',
          Resolution: a.resolutionRemarks || 'Pending',
        })),
      };
    }

    default: {
      const emps = await Employee.find({ organizationId: orgId, isDeleted: false })
        .populate('departmentId', 'name')
        .limit(500)
        .lean();
      return {
        title: 'Workforce Activity Summary',
        columns: ['Code', 'Name', 'Department', 'Duty Status', 'Today Distance (m)'],
        rows: emps.map((e) => {
          const dept = e.departmentId as unknown as { name?: string } | null;
          return {
            Code: e.employeeCode,
            Name: e.name,
            Department: dept?.name || 'Unavailable',
            'Duty Status': e.dutyStatus,
            'Today Distance (m)': Math.round(e.todayDistanceMeters || 0),
          };
        }),
      };
    }
  }
}

router.get('/:type', async (req: AuthenticatedRequest, res: Response) => {
  const report = await buildReportData(
    String(req.params.type),
    req.user!.organizationId,
    req.query,
    req.user!.role,
    req.user!.departmentId
  );
  return sendSuccess(res, report);
});

router.get('/:type/export', async (req: AuthenticatedRequest, res: Response) => {
  const format = String(req.query.format || 'csv').toLowerCase();
  const report = await buildReportData(
    String(req.params.type),
    req.user!.organizationId,
    req.query,
    req.user!.role,
    req.user!.departmentId
  );

  if (format === 'csv') {
    const ws = XLSX.utils.json_to_sheet(report.rows);
    const csv = XLSX.utils.sheet_to_csv(ws);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${req.params.type}-report.csv"`);
    return res.send(csv);
  }

  if (format === 'xlsx') {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(report.rows);
    XLSX.utils.book_append_sheet(wb, ws, 'Report');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${req.params.type}-report.xlsx"`);
    return res.send(buf);
  }

  if (format === 'pdf') {
    const doc = new jsPDF({ orientation: 'landscape' });
    doc.setFontSize(14);
    doc.text(report.title, 14, 16);
    autoTable(doc, {
      startY: 24,
      head: [report.columns],
      body: report.rows.map((r) => report.columns.map((c) => String(r[c] ?? ''))),
      styles: { fontSize: 8 },
    });
    const arrayBuffer = doc.output('arraybuffer');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${req.params.type}-report.pdf"`);
    return res.send(Buffer.from(arrayBuffer));
  }

  return sendError(res, 400, 'INVALID_FORMAT', 'Supported export formats: csv, xlsx, pdf');
});

export default router;
