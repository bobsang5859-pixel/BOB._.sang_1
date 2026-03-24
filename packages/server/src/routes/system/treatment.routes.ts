import { Router, Response } from 'express';
import { body } from 'express-validator';
import { prisma } from '../../index';
import { validate } from '../../middleware/validate';
import { authenticate, requirePermission, AuthRequest } from '../../middleware/auth';

const router = Router();
router.use(authenticate);

// GET /api/treatment-types
router.get('/', async (_req: AuthRequest, res: Response) => {
  try {
    const types = await prisma.treatmentType.findMany({
      where: { is_active: true },
      include: { supply_maps: true },
      orderBy: { code: 'asc' },
    });
    res.json(types);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/treatment-types
router.post(
  '/',
  requirePermission('MASTER_WRITE'),
  validate([body('code').isString().notEmpty(), body('name').isString().notEmpty()]),
  async (req: AuthRequest, res: Response) => {
    try {
      const type = await prisma.treatmentType.create({ data: req.body });
      res.status(201).json(type);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },
);

// GET /api/treatment-types/:id/supply-maps
router.get('/:id/supply-maps', async (req: AuthRequest, res: Response) => {
  try {
    const maps = await prisma.treatmentSupplyMap.findMany({
      where: { treatment_type_id: req.params.id },
    });
    res.json(maps);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/treatment-types/:id/supply-maps
router.post(
  '/:id/supply-maps',
  requirePermission('MASTER_WRITE'),
  validate([body('item_id').isString().notEmpty()]),
  async (req: AuthRequest, res: Response) => {
    try {
      const map = await prisma.treatmentSupplyMap.create({
        data: {
          treatment_type_id: req.params.id,
          item_id: req.body.item_id,
          qty_per_day: req.body.qty_per_day,
          qty_per_week: req.body.qty_per_week,
          note: req.body.note,
        },
      });
      res.status(201).json(map);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },
);

// DELETE /api/treatment-types/:typeId/supply-maps/:mapId
router.delete('/:typeId/supply-maps/:mapId', requirePermission('MASTER_WRITE'), async (req: AuthRequest, res: Response) => {
  try {
    await prisma.treatmentSupplyMap.delete({ where: { id: req.params.mapId } });
    res.json({ message: '매핑이 삭제되었습니다.' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
