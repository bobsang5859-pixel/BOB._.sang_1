import { Router, Response } from 'express';
import { body } from 'express-validator';
import { prisma } from '../../index';
import { validate } from '../../middleware/validate';
import { authenticate, requirePermission, AuthRequest } from '../../middleware/auth';
import { paginate } from '../../utils/formatters';

const router = Router();
router.use(authenticate);

// GET /api/usage
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const { skip, take } = paginate(page, limit);

    const item_id = req.query.item_id as string;
    const department_id = req.query.department_id as string;
    const patient_id = req.query.patient_id as string;
    const date_from = req.query.date_from as string;
    const date_to = req.query.date_to as string;

    const where: any = {};
    if (item_id) where.item_id = item_id;
    if (department_id) where.department_id = department_id;
    if (patient_id) where.patient_id = patient_id;
    if (date_from || date_to) {
      where.used_at = {};
      if (date_from) where.used_at.gte = new Date(date_from);
      if (date_to) where.used_at.lte = new Date(date_to);
    }

    const [items, total] = await Promise.all([
      prisma.usage.findMany({
        where, skip, take,
        include: {
          patient: { select: { id: true, patient_no: true, name: true } },
        },
        orderBy: { used_at: 'desc' },
      }),
      prisma.usage.count({ where }),
    ]);

    res.json({ items, total, page, limit });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/usage
router.post(
  '/',
  requirePermission('STOCK_OUT_EXECUTE', 'WARD_REQUEST_CREATE'),
  validate([
    body('item_id').isString().notEmpty(),
    body('department_id').isString().notEmpty(),
    body('qty').isInt({ min: 1 }),
  ]),
  async (req: AuthRequest, res: Response) => {
    try {
      const usage = await prisma.usage.create({
        data: {
          item_id: req.body.item_id,
          department_id: req.body.department_id,
          patient_id: req.body.patient_id,
          qty: req.body.qty,
          reason: req.body.reason,
          used_by: req.user!.id,
          used_at: req.body.used_at ? new Date(req.body.used_at) : new Date(),
          location_id: req.body.location_id,
        },
      });
      res.status(201).json(usage);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  },
);

// PUT /api/usage/:id
router.put('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const usage = await prisma.usage.findUnique({ where: { id: req.params.id } });
    if (!usage) return res.status(404).json({ error: '사용 기록을 찾을 수 없습니다.' });

    const updated = await prisma.usage.update({
      where: { id: req.params.id },
      data: req.body,
    });
    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/usage/:id
router.delete('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const usage = await prisma.usage.findUnique({ where: { id: req.params.id } });
    if (!usage) return res.status(404).json({ error: '사용 기록을 찾을 수 없습니다.' });

    await prisma.usage.delete({ where: { id: req.params.id } });
    res.json({ message: '사용 기록이 삭제되었습니다.' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/usage/loans
router.get('/loans', async (req: AuthRequest, res: Response) => {
  try {
    const status = req.query.status as string;
    const from_dept_id = req.query.from_dept_id as string;
    const to_dept_id = req.query.to_dept_id as string;

    const where: any = {};
    if (status) where.status = status;
    if (from_dept_id) where.from_dept_id = from_dept_id;
    if (to_dept_id) where.to_dept_id = to_dept_id;

    const loans = await prisma.loan.findMany({
      where,
      orderBy: { loaned_at: 'desc' },
    });

    res.json(loans);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/usage/loans
router.post(
  '/loans',
  validate([
    body('item_id').isString().notEmpty(),
    body('from_dept_id').isUUID(),
    body('to_dept_id').isUUID(),
    body('qty').isInt({ min: 1 }),
  ]),
  async (req: AuthRequest, res: Response) => {
    try {
      const loan = await prisma.loan.create({
        data: {
          ...req.body,
          loaned_by: req.user!.id,
          loaned_at: new Date(),
        },
      });
      res.status(201).json(loan);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  },
);

// PUT /api/usage/loans/:id/return
router.put('/loans/:id/return', async (req: AuthRequest, res: Response) => {
  try {
    const loan = await prisma.loan.findUnique({ where: { id: req.params.id } });
    if (!loan) return res.status(404).json({ error: '대여 기록을 찾을 수 없습니다.' });

    const updated = await prisma.loan.update({
      where: { id: req.params.id },
      data: {
        returned_at: new Date(),
        returned_qty: req.body.returned_qty ?? loan.qty,
        status: 'RETURNED',
      },
    });
    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /api/usage/loans/:id/reverse
router.put('/loans/:id/reverse', async (req: AuthRequest, res: Response) => {
  try {
    const loan = await prisma.loan.findUnique({ where: { id: req.params.id } });
    if (!loan) return res.status(404).json({ error: '대여 기록을 찾을 수 없습니다.' });

    const updated = await prisma.loan.update({
      where: { id: req.params.id },
      data: { status: 'REVERSED' },
    });
    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
