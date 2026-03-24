import { Router, Response } from 'express';
import { prisma } from '../../index';
import { authenticate, requirePermission, AuthRequest } from '../../middleware/auth';
import { paginate } from '../../utils/formatters';

const router = Router();
router.use(authenticate);

// GET /api/audit
router.get('/', requirePermission('AUDIT_VIEW'), async (req: AuthRequest, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const { skip, take } = paginate(page, limit);

    const entity_type = req.query.entity_type as string;
    const entity_id = req.query.entity_id as string;
    const actor_user_id = req.query.actor_user_id as string;
    const action = req.query.action as string;
    const date_from = req.query.date_from as string;
    const date_to = req.query.date_to as string;

    const where: any = {};
    if (entity_type) where.entity_type = entity_type;
    if (entity_id) where.entity_id = entity_id;
    if (actor_user_id) where.actor_user_id = actor_user_id;
    if (action) where.action = action;
    if (date_from || date_to) {
      where.occurred_at = {};
      if (date_from) where.occurred_at.gte = new Date(date_from);
      if (date_to) where.occurred_at.lte = new Date(date_to);
    }

    const [items, total] = await Promise.all([
      prisma.auditLog.findMany({
        where, skip, take,
        orderBy: { occurred_at: 'desc' },
      }),
      prisma.auditLog.count({ where }),
    ]);

    res.json({ items, total, page, limit });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
