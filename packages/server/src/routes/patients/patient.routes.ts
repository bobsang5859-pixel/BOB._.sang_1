import { Router, Response } from 'express';
import { body } from 'express-validator';
import { prisma } from '../../index';
import { validate } from '../../middleware/validate';
import { authenticate, requirePermission, AuthRequest } from '../../middleware/auth';
import { createAuditEntry } from '../../middleware/audit';
import { paginate } from '../../utils/formatters';

const router = Router();
router.use(authenticate);

// GET /api/patients
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const search = req.query.search as string;
    const status = req.query.status as string;
    const department_id = req.query.department_id as string;
    const { skip, take } = paginate(page, limit);

    const where: any = { deleted_at: null };
    if (status) where.status = status;
    if (department_id) where.department_id = department_id;
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { patient_no: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      prisma.patient.findMany({
        where, skip, take,
        include: { department: { select: { id: true, name: true } } },
        orderBy: { created_at: 'desc' },
      }),
      prisma.patient.count({ where }),
    ]);

    await createAuditEntry(req.user!.id, 'PATIENT_VIEW', 'PatientList', 'list', null, null, req.ip);

    res.json({ items, total, page, limit });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/patients/ward-rooms
router.get('/ward-rooms', async (req: AuthRequest, res: Response) => {
  try {
    const department_id = req.query.department_id as string;
    const where: any = {};
    if (department_id) where.department_id = department_id;

    const rooms = await prisma.wardRoom.findMany({
      where,
      orderBy: { room_no: 'asc' },
    });
    res.json(rooms);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/patients/disease-codes
router.get('/disease-codes', async (_req: AuthRequest, res: Response) => {
  try {
    const codes = await prisma.diseaseCode.findMany({
      orderBy: { code: 'asc' },
    });
    res.json(codes);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/patients/disease-codes
router.post(
  '/disease-codes',
  requirePermission('PATIENT_MANAGE'),
  validate([
    body('code').isString().notEmpty(),
    body('name').isString().notEmpty(),
  ]),
  async (req: AuthRequest, res: Response) => {
    try {
      const diseaseCode = await prisma.diseaseCode.create({
        data: req.body,
      });
      res.status(201).json(diseaseCode);
    } catch (error: any) {
      if (error.code === 'P2002') return res.status(409).json({ error: '이미 등록된 질병코드입니다.' });
      res.status(500).json({ error: error.message });
    }
  },
);

// POST /api/patients/room-boards/date
router.post(
  '/room-boards/date',
  validate([
    body('board_date').isISO8601(),
    body('department_id').isUUID(),
  ]),
  async (req: AuthRequest, res: Response) => {
    try {
      const { board_date, department_id } = req.body;
      const date = new Date(board_date);

      let board = await prisma.wardRoomBoard.findFirst({
        where: { board_date: date, department_id },
      });

      if (!board) {
        // WardRoomBoard requires ward_room_id and bed_no
        return res.status(404).json({ error: '해당 날짜의 병동배치가 없습니다.' });
      }

      res.json(board);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },
);

// GET /api/patients/stats — 부서별/기간별 환자 통계
// NOTE: /:id 보다 먼저 선언해야 'stats'가 id로 해석되지 않음
router.get('/stats', async (req: AuthRequest, res: Response) => {
  try {
    const department_id = req.query.department_id as string;
    const months = parseInt(req.query.months as string) || 6;

    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - months);

    const { Prisma } = require('@prisma/client');
    const conditions = [Prisma.sql`pe.event_date >= ${startDate}`];
    if (department_id) conditions.push(Prisma.sql`pe.department_id = ${department_id}`);
    const whereClause = Prisma.join(conditions, ' AND ');

    const stats = await prisma.$queryRaw`
      SELECT TO_CHAR(pe.event_date, 'YYYY-MM') AS month, pe.event_type, COUNT(*)::int AS count
      FROM "PatientEvent" pe WHERE ${whereClause}
      GROUP BY TO_CHAR(pe.event_date, 'YYYY-MM'), pe.event_type ORDER BY month
    `;

    const currentWhere: any = { status: 'ADMITTED', deleted_at: null };
    if (department_id) currentWhere.department_id = department_id;
    const currentCount = await prisma.patient.count({ where: currentWhere });

    res.json({ stats, currentCount });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/patients/:id
router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const patient = await prisma.patient.findUnique({
      where: { id: req.params.id },
      include: {
        department: true,
        events: { orderBy: { event_date: 'desc' } },
        treatments: { include: { treatment_type: true } },
        disease_codes: { include: { disease_code: true } },
      },
    });
    if (!patient) return res.status(404).json({ error: '환자를 찾을 수 없습니다.' });

    await createAuditEntry(req.user!.id, 'PATIENT_VIEW', 'Patient', patient.id, null, null, req.ip);
    res.json(patient);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/patients
router.post(
  '/',
  requirePermission('PATIENT_MANAGE'),
  validate([
    body('patient_no').isString().notEmpty(),
    body('name').isString().notEmpty(),
    body('department_id').isUUID(),
  ]),
  async (req: AuthRequest, res: Response) => {
    try {
      const patient = await prisma.patient.create({
        data: { ...req.body, created_by: req.user!.id },
      });
      res.status(201).json(patient);
    } catch (error: any) {
      if (error.code === 'P2002') return res.status(409).json({ error: '이미 등록된 환자번호입니다.' });
      res.status(500).json({ error: error.message });
    }
  },
);

// PUT /api/patients/:id
router.put('/:id', requirePermission('PATIENT_MANAGE'), async (req: AuthRequest, res: Response) => {
  try {
    const patient = await prisma.patient.update({
      where: { id: req.params.id },
      data: req.body,
    });
    res.json(patient);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/patients/:id (soft)
router.delete('/:id', requirePermission('PATIENT_MANAGE'), async (req: AuthRequest, res: Response) => {
  try {
    await prisma.patient.update({
      where: { id: req.params.id },
      data: { deleted_at: new Date() },
    });
    res.json({ message: '환자가 삭제되었습니다.' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/patients/:id/events
router.post(
  '/:id/events',
  requirePermission('PATIENT_MANAGE'),
  validate([body('event_type').isString().notEmpty(), body('event_date').isISO8601()]),
  async (req: AuthRequest, res: Response) => {
    try {
      const patient = await prisma.patient.findUnique({ where: { id: req.params.id } });
      if (!patient) return res.status(404).json({ error: '환자를 찾을 수 없습니다.' });

      const event = await prisma.patientEvent.create({
        data: {
          patient_id: req.params.id,
          department_id: patient.department_id,
          event_type: req.body.event_type,
          event_date: new Date(req.body.event_date),
          room_no: req.body.room_no,
          bed_no: req.body.bed_no,
          memo: req.body.memo,
          created_by: req.user!.id,
        },
      });

      // Update patient based on event type
      const eventType = req.body.event_type;
      if (eventType === 'DISCHARGE') {
        await prisma.patient.update({
          where: { id: req.params.id },
          data: { status: 'DISCHARGED', room_no: null, bed_no: null },
        });
      } else if (eventType === 'DEATH') {
        await prisma.patient.update({
          where: { id: req.params.id },
          data: { status: 'DECEASED', room_no: null, bed_no: null },
        });
      } else if (eventType === 'TRANSFER') {
        // 전동: 호실/침대/부서 변경
        const updateData: any = { status: 'ADMITTED' };
        if (req.body.room_no) updateData.room_no = req.body.room_no;
        if (req.body.bed_no) updateData.bed_no = req.body.bed_no;
        if (req.body.department_id) updateData.department_id = req.body.department_id;
        await prisma.patient.update({ where: { id: req.params.id }, data: updateData });
      } else if (eventType === 'ADMISSION') {
        const updateData: any = { status: 'ADMITTED' };
        if (req.body.room_no) updateData.room_no = req.body.room_no;
        if (req.body.bed_no) updateData.bed_no = req.body.bed_no;
        await prisma.patient.update({ where: { id: req.params.id }, data: updateData });
      }

      res.status(201).json(event);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },
);

// GET /api/patients/:id/disease-codes
router.get('/:id/disease-codes', async (req: AuthRequest, res: Response) => {
  try {
    const registrations = await prisma.patientDiseaseCode.findMany({
      where: { patient_id: req.params.id },
      include: { disease_code: true },
      orderBy: { registered_at: 'desc' },
    });
    res.json(registrations);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/patients/:id/disease-codes
router.post(
  '/:id/disease-codes',
  requirePermission('PATIENT_MANAGE'),
  validate([body('disease_code_id').isUUID()]),
  async (req: AuthRequest, res: Response) => {
    try {
      const registration = await prisma.patientDiseaseCode.create({
        data: {
          patient_id: req.params.id,
          disease_code_id: req.body.disease_code_id,
          registered_at: req.body.registered_at ? new Date(req.body.registered_at) : new Date(),
          expires_at: req.body.expires_at ? new Date(req.body.expires_at) : null,
          note: req.body.note,
        },
      });
      res.status(201).json(registration);
    } catch (error: any) {
      if (error.code === 'P2002') return res.status(409).json({ error: '이미 등록된 질병코드입니다.' });
      res.status(500).json({ error: error.message });
    }
  },
);

export default router;
