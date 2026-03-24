import { Router, Response } from 'express';
import { body } from 'express-validator';
import { prisma } from '../../index';
import { validate } from '../../middleware/validate';
import { authenticate, requirePermission, AuthRequest } from '../../middleware/auth';

const router = Router();
router.use(authenticate);

// GET /api/departments (tree)
router.get('/', async (_req: AuthRequest, res: Response) => {
  try {
    const departments = await prisma.department.findMany({
      where: { deleted_at: null },
      include: { children: { where: { deleted_at: null } } },
      orderBy: { code: 'asc' },
    });
    // Return flat list; client builds tree from parent_id
    res.json(departments);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/departments/:id
router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const dept = await prisma.department.findUnique({
      where: { id: req.params.id },
      include: { children: true, parent: true },
    });
    if (!dept) return res.status(404).json({ error: '부서를 찾을 수 없습니다.' });
    res.json(dept);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/departments
router.post(
  '/',
  requirePermission('MASTER_WRITE'),
  validate([body('code').isString().notEmpty(), body('name').isString().notEmpty()]),
  async (req: AuthRequest, res: Response) => {
    try {
      const { code, name, parent_id, module_id } = req.body;
      const dept = await prisma.department.create({
        data: { code, name, parent_id, module_id },
      });
      res.status(201).json(dept);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },
);

// PUT /api/departments/:id
router.put('/:id', requirePermission('MASTER_WRITE'), async (req: AuthRequest, res: Response) => {
  try {
    const { name, parent_id, module_id, is_active } = req.body;
    const dept = await prisma.department.update({
      where: { id: req.params.id },
      data: {
        ...(name && { name }),
        ...(parent_id !== undefined && { parent_id }),
        ...(module_id !== undefined && { module_id }),
        ...(is_active !== undefined && { is_active }),
      },
    });
    res.json(dept);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/departments/:id (soft delete)
router.delete('/:id', requirePermission('MASTER_WRITE'), async (req: AuthRequest, res: Response) => {
  try {
    await prisma.department.update({
      where: { id: req.params.id },
      data: { deleted_at: new Date(), is_active: false },
    });
    res.json({ message: '부서가 삭제되었습니다.' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
