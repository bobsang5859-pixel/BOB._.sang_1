import { Router, Response } from 'express';
import { body } from 'express-validator';
import { prisma } from '../../index';
import { validate } from '../../middleware/validate';
import { authenticate, requirePermission, AuthRequest } from '../../middleware/auth';

const router = Router();
router.use(authenticate);

// GET /api/baselines
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const item_id = req.query.item_id as string;
    const where: any = {};
    if (item_id) where.item_id = item_id;

    const baselines = await prisma.usageBaseline.findMany({
      where,
      include: { item: { select: { id: true, item_code: true, name: true } } },
      orderBy: [{ item_id: 'asc' }, { version: 'desc' }],
    });
    res.json(baselines);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/baselines
router.post(
  '/',
  requirePermission('BASELINE_WRITE'),
  validate([
    body('item_id').isUUID(),
    body('period_type').isString().notEmpty(),
    body('qty_per_patient').isNumeric(),
    body('effective_from').isISO8601(),
  ]),
  async (req: AuthRequest, res: Response) => {
    try {
      const { item_id, department_scope, period_type, qty_per_patient, effective_from } = req.body;

      // Get next version
      const latest = await prisma.usageBaseline.findFirst({
        where: { item_id, department_scope: department_scope || 'ALL', period_type },
        orderBy: { version: 'desc' },
      });

      const version = (latest?.version || 0) + 1;

      // Close previous version
      if (latest) {
        await prisma.usageBaseline.update({
          where: { id: latest.id },
          data: { effective_to: new Date(effective_from) },
        });
      }

      const baseline = await prisma.usageBaseline.create({
        data: {
          item_id,
          department_scope: department_scope || 'ALL',
          period_type,
          qty_per_patient,
          version,
          effective_from: new Date(effective_from),
        },
      });

      res.status(201).json(baseline);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },
);

// DELETE /api/baselines/:id
router.delete('/:id', requirePermission('BASELINE_WRITE'), async (req: AuthRequest, res: Response) => {
  try {
    await prisma.usageBaseline.delete({ where: { id: req.params.id } });
    res.json({ message: '기준선이 삭제되었습니다.' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
