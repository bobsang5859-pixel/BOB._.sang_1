import { Router, Response } from 'express';
import { body } from 'express-validator';
import { prisma } from '../../index';
import { validate } from '../../middleware/validate';
import { authenticate, AuthRequest } from '../../middleware/auth';

const router = Router();
router.use(authenticate);

// GET /api/incineration
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const from = req.query.from as string;
    const to = req.query.to as string;
    const department_id = req.query.department_id as string;

    const where: any = {};
    if (department_id) where.department_id = department_id;
    if (from || to) {
      where.entry_date = {};
      if (from) where.entry_date.gte = new Date(from);
      if (to) where.entry_date.lte = new Date(to);
    }

    const entries = await prisma.incinerationEntry.findMany({
      where,
      orderBy: { entry_date: 'desc' },
    });

    res.json(entries);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/incineration
router.post(
  '/',
  validate([
    body('entry_date').isISO8601(),
    body('department_id').isString().notEmpty(),
    body('weight_kg').isNumeric(),
  ]),
  async (req: AuthRequest, res: Response) => {
    try {
      const entry = await prisma.incinerationEntry.upsert({
        where: {
          entry_date_department_id: {
            entry_date: new Date(req.body.entry_date),
            department_id: req.body.department_id,
          },
        },
        update: {
          weight_kg: req.body.weight_kg,
          note: req.body.note,
        },
        create: {
          entry_date: new Date(req.body.entry_date),
          department_id: req.body.department_id,
          weight_kg: req.body.weight_kg,
          note: req.body.note,
          created_by: req.user!.id,
        },
      });
      res.status(201).json(entry);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },
);

// GET /api/incineration/trend — 월별 추이
router.get('/trend', async (req: AuthRequest, res: Response) => {
  try {
    const months = parseInt(req.query.months as string) || 6;
    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - months);

    const trend = await prisma.$queryRaw`
      SELECT
        TO_CHAR(entry_date, 'YYYY-MM') AS month,
        SUM(weight_kg)::numeric AS total_kg
      FROM "IncinerationEntry"
      WHERE entry_date >= ${startDate}
      GROUP BY TO_CHAR(entry_date, 'YYYY-MM')
      ORDER BY month
    `;

    res.json(trend);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
