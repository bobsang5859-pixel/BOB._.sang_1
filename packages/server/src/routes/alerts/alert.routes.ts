import { Router, Response } from 'express';
import { body } from 'express-validator';
import { prisma } from '../../index';
import { validate } from '../../middleware/validate';
import { authenticate, requirePermission, AuthRequest } from '../../middleware/auth';
import { paginate } from '../../utils/formatters';
import { runDepletionRule } from '../../rules/depletion.rule';

const router = Router();
router.use(authenticate);

// GET /api/alerts/depletion
router.get('/depletion', requirePermission('ALERT_VIEW'), async (req: AuthRequest, res: Response) => {
  try {
    const threshold = parseInt(req.query.threshold as string) || 7;

    const alerts = await prisma.depletionAlert.findMany({
      where: {
        is_active: true,
        days_remaining: { lte: threshold },
      },
      include: {
        item: { select: { id: true, name: true, item_code: true } },
      },
      orderBy: { days_remaining: 'asc' },
    });

    res.json(alerts);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/alerts/depletion/run
router.post('/depletion/run', requirePermission('ALERT_MANAGE'), async (_req: AuthRequest, res: Response) => {
  try {
    const result = await runDepletionRule();
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/alerts/reorder
router.get('/reorder', requirePermission('ALERT_VIEW'), async (req: AuthRequest, res: Response) => {
  try {
    const status = req.query.status as string;

    const where: any = {};
    if (status) where.status = status;

    const recommendations = await prisma.reorderRecommendation.findMany({
      where,
      include: {
        item: { select: { id: true, name: true, item_code: true } },
      },
      orderBy: { created_at: 'desc' },
    });

    res.json(recommendations);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /api/alerts/reorder/:id
router.put(
  '/reorder/:id',
  requirePermission('ALERT_MANAGE'),
  validate([body('status').isIn(['ACCEPTED', 'REJECTED'])]),
  async (req: AuthRequest, res: Response) => {
    try {
      const recommendation = await prisma.reorderRecommendation.findUnique({
        where: { id: req.params.id },
      });
      if (!recommendation) return res.status(404).json({ error: '추천을 찾을 수 없습니다.' });

      const updated = await prisma.reorderRecommendation.update({
        where: { id: req.params.id },
        data: {
          status: req.body.status,
          decided_by: req.user!.id,
          decided_at: new Date(),
        },
      });
      res.json(updated);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },
);

// GET /api/alerts/anomalies
router.get('/anomalies', requirePermission('ALERT_VIEW'), async (req: AuthRequest, res: Response) => {
  try {
    const resolved = req.query.resolved as string;
    const department_id = req.query.department_id as string;
    const severity = req.query.severity as string;

    const where: any = {};
    if (resolved !== undefined) where.resolved = resolved === 'true';
    if (department_id) where.department_id = department_id;
    if (severity) where.severity = severity;

    const anomalies = await prisma.usageAnomaly.findMany({
      where,
      include: {
        item: { select: { id: true, name: true, item_code: true } },
      },
      orderBy: { detected_at: 'desc' },
    });

    res.json(anomalies);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /api/alerts/anomalies/:id/resolve
router.put(
  '/anomalies/:id/resolve',
  requirePermission('ALERT_MANAGE'),
  validate([body('resolve_note').isString().notEmpty()]),
  async (req: AuthRequest, res: Response) => {
    try {
      const anomaly = await prisma.usageAnomaly.findUnique({
        where: { id: req.params.id },
      });
      if (!anomaly) return res.status(404).json({ error: '이상 탐지를 찾을 수 없습니다.' });

      const updated = await prisma.usageAnomaly.update({
        where: { id: req.params.id },
        data: {
          resolved: true,
          resolved_at: new Date(),
          resolved_by: req.user!.id,
          resolve_note: req.body.resolve_note,
        },
      });
      res.json(updated);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },
);

// GET /api/alerts/dashboard
router.get('/dashboard', requirePermission('ALERT_VIEW'), async (_req: AuthRequest, res: Response) => {
  try {
    const [depletion_critical, reorder_pending, anomaly_unresolved] = await Promise.all([
      prisma.depletionAlert.count({
        where: { is_active: true, days_remaining: { lte: 3 } },
      }),
      prisma.reorderRecommendation.count({
        where: { status: 'PENDING' },
      }),
      prisma.usageAnomaly.count({
        where: { resolved: false },
      }),
    ]);

    res.json({ depletion_critical, reorder_pending, anomaly_unresolved });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
