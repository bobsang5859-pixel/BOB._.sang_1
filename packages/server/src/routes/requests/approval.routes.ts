import { Router, Response } from 'express';
import { body } from 'express-validator';
import { prisma } from '../../index';
import { validate } from '../../middleware/validate';
import { authenticate, requirePermission, AuthRequest } from '../../middleware/auth';
import { processApproval } from '../../services/approval.service';
import { paginate } from '../../utils/formatters';

const router = Router();
router.use(authenticate);

// GET /api/approvals — pending approvals list
router.get('/', requirePermission('APPROVAL_DECIDE'), async (req: AuthRequest, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const { skip, take } = paginate(page, limit);

    const where = { status: 'SUBMITTED' as const };

    const [items, total] = await Promise.all([
      prisma.wardRequest.findMany({
        where, skip, take,
        include: {
          department: { select: { id: true, name: true } },
          requester: { select: { id: true, display_name: true } },
          items: true,
        },
        orderBy: [{ is_emergency: 'desc' }, { submitted_at: 'asc' }],
      }),
      prisma.wardRequest.count({ where }),
    ]);

    res.json({ items, total, page, limit });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/approvals/:id/decide
router.post(
  '/:id/decide',
  requirePermission('APPROVAL_DECIDE'),
  validate([body('action').isIn(['APPROVE', 'ADJUST', 'REJECT'])]),
  async (req: AuthRequest, res: Response) => {
    try {
      const result = await processApproval({
        wardRequestId: req.params.id,
        approverId: req.user!.id,
        action: req.body.action,
        reason: req.body.reason,
        adhocAction: req.body.adhoc_action,
        items: req.body.items,
      });

      res.json(result);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  },
);

export default router;
