import { Router, Response } from 'express';
import { body } from 'express-validator';
import { prisma } from '../../index';
import { validate } from '../../middleware/validate';
import { authenticate, requirePermission, AuthRequest } from '../../middleware/auth';
import { paginate } from '../../utils/formatters';

const router = Router();
router.use(authenticate);

// GET /api/equipment
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const department_id = req.query.department_id as string;
    const status = req.query.status as string;
    const item_id = req.query.item_id as string;
    const { skip, take } = paginate(page, limit);

    const where: any = {};
    if (department_id) where.department_id = department_id;
    if (status) where.status = status;
    if (item_id) where.item_id = item_id;

    const [items, total] = await Promise.all([
      prisma.equipmentUnit.findMany({
        where, skip, take,
        include: { repairs: { orderBy: { created_at: 'desc' }, take: 1 } },
        orderBy: { created_at: 'desc' },
      }),
      prisma.equipmentUnit.count({ where }),
    ]);

    res.json({ items, total, page, limit });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/equipment/:id
router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const unit = await prisma.equipmentUnit.findUnique({
      where: { id: req.params.id },
      include: { repairs: { orderBy: { created_at: 'desc' } } },
    });
    if (!unit) return res.status(404).json({ error: '비품을 찾을 수 없습니다.' });
    res.json(unit);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/equipment
router.post(
  '/',
  requirePermission('REPAIR_MANAGE'),
  validate([
    body('serial_no').isString().notEmpty(),
    body('item_id').isString().notEmpty(),
    body('department_id').isUUID(),
  ]),
  async (req: AuthRequest, res: Response) => {
    try {
      const unit = await prisma.equipmentUnit.create({
        data: {
          serial_no: req.body.serial_no,
          item_id: req.body.item_id,
          department_id: req.body.department_id,
          location: req.body.location,
          is_primary: req.body.is_primary,
          notes: req.body.notes,
        },
      });
      res.status(201).json(unit);
    } catch (error: any) {
      if (error.code === 'P2002') return res.status(409).json({ error: '이미 등록된 시리얼 번호입니다.' });
      res.status(500).json({ error: error.message });
    }
  },
);

// PUT /api/equipment/:id
router.put('/:id', requirePermission('REPAIR_MANAGE'), async (req: AuthRequest, res: Response) => {
  try {
    const unit = await prisma.equipmentUnit.update({
      where: { id: req.params.id },
      data: req.body,
    });
    res.json(unit);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/equipment/:id
router.delete('/:id', requirePermission('REPAIR_MANAGE'), async (req: AuthRequest, res: Response) => {
  try {
    await prisma.equipmentUnit.delete({
      where: { id: req.params.id },
    });
    res.json({ message: '비품이 삭제되었습니다.' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/equipment/:id/repairs
router.get('/:id/repairs', async (req: AuthRequest, res: Response) => {
  try {
    const repairs = await prisma.equipmentRepair.findMany({
      where: { equipment_unit_id: req.params.id },
      orderBy: { created_at: 'desc' },
    });
    res.json(repairs);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/equipment/:id/repairs
router.post(
  '/:id/repairs',
  requirePermission('REPAIR_MANAGE'),
  validate([body('description').isString().notEmpty(), body('requesting_dept_id').isUUID()]),
  async (req: AuthRequest, res: Response) => {
    try {
      // Set equipment status to IN_REPAIR
      await prisma.equipmentUnit.update({
        where: { id: req.params.id },
        data: { status: 'IN_REPAIR' },
      });

      const repair = await prisma.equipmentRepair.create({
        data: {
          equipment_unit_id: req.params.id,
          requesting_dept_id: req.body.requesting_dept_id,
          description: req.body.description,
          attachment_urls: req.body.attachment_urls,
        },
      });

      res.status(201).json(repair);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },
);

// PUT /api/equipment/:id/repairs/:repairId
router.put('/:id/repairs/:repairId', requirePermission('REPAIR_MANAGE'), async (req: AuthRequest, res: Response) => {
  try {
    const repair = await prisma.equipmentRepair.update({
      where: { id: req.params.repairId },
      data: req.body,
    });

    // If repair completed, set equipment back to ACTIVE
    if (req.body.status === 'COMPLETED') {
      await prisma.equipmentUnit.update({
        where: { id: req.params.id },
        data: { status: 'ACTIVE' },
      });
    } else if (req.body.status === 'DISPOSED') {
      await prisma.equipmentUnit.update({
        where: { id: req.params.id },
        data: { status: 'DISPOSED' },
      });
    }

    res.json(repair);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
