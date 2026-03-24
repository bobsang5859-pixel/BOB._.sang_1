import { Router, Response } from 'express';
import { body } from 'express-validator';
import { prisma } from '../../index';
import { validate } from '../../middleware/validate';
import { authenticate, requirePermission, AuthRequest } from '../../middleware/auth';
import { paginate } from '../../utils/formatters';

const router = Router();
router.use(authenticate);

// GET /api/vendors
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 50;
    const search = req.query.search as string;
    const { skip, take } = paginate(page, limit);

    const where: any = { deleted_at: null };
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { code: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      prisma.vendor.findMany({ where, skip, take, orderBy: { code: 'asc' } }),
      prisma.vendor.count({ where }),
    ]);

    res.json({ items, total, page, limit });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/vendors/:id
router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const vendor = await prisma.vendor.findUnique({
      where: { id: req.params.id },
      include: { items: { include: { item: { select: { id: true, item_code: true, name: true } } } } },
    });
    if (!vendor) return res.status(404).json({ error: '업체를 찾을 수 없습니다.' });
    res.json(vendor);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/vendors
router.post(
  '/',
  requirePermission('MASTER_WRITE'),
  validate([body('code').isString().notEmpty(), body('name').isString().notEmpty()]),
  async (req: AuthRequest, res: Response) => {
    try {
      const vendor = await prisma.vendor.create({ data: req.body });
      res.status(201).json(vendor);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },
);

// PUT /api/vendors/:id
router.put('/:id', requirePermission('MASTER_WRITE'), async (req: AuthRequest, res: Response) => {
  try {
    const vendor = await prisma.vendor.update({ where: { id: req.params.id }, data: req.body });
    res.json(vendor);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/vendors/:id (soft)
router.delete('/:id', requirePermission('MASTER_WRITE'), async (req: AuthRequest, res: Response) => {
  try {
    await prisma.vendor.update({
      where: { id: req.params.id },
      data: { deleted_at: new Date(), is_active: false },
    });
    res.json({ message: '업체가 삭제되었습니다.' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
