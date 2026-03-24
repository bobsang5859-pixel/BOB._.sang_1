import { Router, Response } from 'express';
import { body } from 'express-validator';
import multer from 'multer';
import path from 'path';
import { prisma } from '../../index';
import { validate } from '../../middleware/validate';
import { authenticate, requirePermission, AuthRequest } from '../../middleware/auth';
import { generateDocNo } from '../../services/serial.service';
import { canTransitionRequest } from '../../services/state-machine';
import { paginate } from '../../utils/formatters';
import { sanitizeFilename } from '../../utils/sanitize';

const router = Router();
router.use(authenticate);

const upload = multer({
  storage: multer.diskStorage({
    destination: path.join(__dirname, '..', '..', '..', 'uploads', 'attachments'),
    filename: (_req, file, cb) => cb(null, `${Date.now()}-${sanitizeFilename(file.originalname)}`),
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
});

// GET /api/ward-requests
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const status = req.query.status as string;
    const department_id = req.query.department_id as string;
    const { skip, take } = paginate(page, limit);

    const where: any = {};
    if (status) where.status = status;

    // Non-admins see only their department's requests
    if (!req.user!.permissions.includes('WARD_REQUEST_VIEW_ALL') && !req.user!.permissions.includes('SYSTEM_ADMIN')) {
      where.department_id = req.user!.department_id;
    } else if (department_id) {
      where.department_id = department_id;
    }

    const [items, total] = await Promise.all([
      prisma.wardRequest.findMany({
        where, skip, take,
        include: {
          department: { select: { id: true, name: true } },
          requester: { select: { id: true, display_name: true } },
          items: true,
        },
        orderBy: { created_at: 'desc' },
      }),
      prisma.wardRequest.count({ where }),
    ]);

    res.json({ items, total, page, limit });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/ward-requests/schedules — 신청주기 조회
// NOTE: /:id 보다 먼저 선언해야 'schedules'가 id로 해석되지 않음
router.get('/schedules', async (req: AuthRequest, res: Response) => {
  try {
    const request_type = req.query.request_type as string;
    const active = req.query.active as string;

    const where: any = {};
    if (request_type) where.request_type = request_type;
    if (active === 'true') {
      const now = new Date();
      where.open_from = { lte: now };
      where.open_to = { gte: now };
    }

    const schedules = await prisma.requestSchedule.findMany({
      where,
      orderBy: { open_from: 'desc' },
    });
    res.json(schedules);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/ward-requests/schedules — 신청주기 생성
router.post('/schedules', requirePermission('SYSTEM_ADMIN'), async (req: AuthRequest, res: Response) => {
  try {
    const schedule = await prisma.requestSchedule.create({
      data: {
        request_type: req.body.request_type,
        open_from: new Date(req.body.open_from),
        open_to: new Date(req.body.open_to),
        period_label: req.body.period_label,
        note: req.body.note,
        created_by: req.user!.id,
      },
    });
    res.status(201).json(schedule);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/ward-requests/:id
router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const request = await prisma.wardRequest.findUnique({
      where: { id: req.params.id },
      include: {
        department: true,
        requester: { select: { id: true, display_name: true } },
        items: true,
        approval_actions: { include: { approver: { select: { id: true, display_name: true } }, items: true } },
        stock_outs: { select: { id: true, so_no: true, status: true } },
      },
    });
    if (!request) return res.status(404).json({ error: '신청서를 찾을 수 없습니다.' });
    res.json(request);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/ward-requests
router.post(
  '/',
  requirePermission('WARD_REQUEST_CREATE'),
  validate([body('request_type').isString().notEmpty(), body('items').isArray({ min: 1 })]),
  async (req: AuthRequest, res: Response) => {
    try {
      const { request_type, items, period_type, period_start, period_end, is_emergency, note } = req.body;
      const requestNo = await generateDocNo('REQ');

      const request = await prisma.wardRequest.create({
        data: {
          request_no: requestNo,
          department_id: req.user!.department_id,
          requester_id: req.user!.id,
          request_type,
          period_type,
          period_start: period_start ? new Date(period_start) : null,
          period_end: period_end ? new Date(period_end) : null,
          is_emergency: is_emergency || false,
          note,
          items: {
            create: items.map((item: any) => ({
              item_id: item.item_id || null,
              custom_name: item.custom_name,
              custom_spec: item.custom_spec,
              custom_link: item.custom_link,
              requested_qty: item.requested_qty,
              baseline_qty: item.baseline_qty,
              diff_pct: item.diff_pct,
              policy_flags: item.policy_flags,
              note: item.note,
            })),
          },
        },
        include: { items: true },
      });

      res.status(201).json(request);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },
);

// PUT /api/ward-requests/:id
router.put('/:id', requirePermission('WARD_REQUEST_CREATE'), async (req: AuthRequest, res: Response) => {
  try {
    const existing = await prisma.wardRequest.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ error: '신청서를 찾을 수 없습니다.' });
    if (existing.status !== 'DRAFT') {
      return res.status(400).json({ error: '초안 상태의 신청서만 수정할 수 있습니다.' });
    }

    const { items, ...data } = req.body;
    const request = await prisma.wardRequest.update({
      where: { id: req.params.id },
      data: {
        ...data,
        ...(items && {
          items: {
            deleteMany: {},
            create: items,
          },
        }),
      },
      include: { items: true },
    });

    res.json(request);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/ward-requests/:id/submit
router.post('/:id/submit', requirePermission('WARD_REQUEST_CREATE'), async (req: AuthRequest, res: Response) => {
  try {
    const existing = await prisma.wardRequest.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ error: '신청서를 찾을 수 없습니다.' });
    if (!canTransitionRequest(existing.status, 'SUBMITTED')) {
      return res.status(400).json({ error: '제출할 수 없는 상태입니다.' });
    }

    // RequestSchedule 검증 (ADHOC, EQUIPMENT는 제외)
    if (!['ADHOC', 'EQUIPMENT'].includes(existing.request_type)) {
      const now = new Date();
      const schedule = await prisma.requestSchedule.findFirst({
        where: {
          request_type: existing.request_type,
          open_from: { lte: now },
          open_to: { gte: now },
        },
      });
      if (!schedule) {
        const typeLabel: Record<string, string> = {
          CONSUMABLE_REGULAR: '정기소모품',
          CONSUMABLE_MEDICAL: '의료소모품',
          DIAPER: '기저귀',
          NIGHT_SNACK: '야간간식',
        };
        return res.status(400).json({
          error: `현재 ${typeLabel[existing.request_type] || existing.request_type} 신청 가능 기간이 아닙니다. 신청주기를 확인해주세요.`,
        });
      }
    }

    const request = await prisma.wardRequest.update({
      where: { id: req.params.id },
      data: { status: 'SUBMITTED', submitted_at: new Date() },
    });

    res.json(request);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/ward-requests/:id
router.delete('/:id', requirePermission('WARD_REQUEST_CREATE'), async (req: AuthRequest, res: Response) => {
  try {
    const existing = await prisma.wardRequest.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ error: '신청서를 찾을 수 없습니다.' });
    if (existing.status !== 'DRAFT') {
      return res.status(400).json({ error: '초안 상태의 신청서만 삭제할 수 있습니다.' });
    }

    await prisma.wardRequestItem.deleteMany({ where: { ward_request_id: req.params.id } });
    await prisma.wardRequest.delete({ where: { id: req.params.id } });

    res.json({ message: '신청서가 삭제되었습니다.' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/ward-requests/upload-attachment
router.post('/upload-attachment', authenticate, upload.single('file'), async (req: AuthRequest, res: Response) => {
  if (!req.file) return res.status(400).json({ error: '파일이 필요합니다.' });
  res.json({ url: `/uploads/attachments/${req.file.filename}` });
});

export default router;
