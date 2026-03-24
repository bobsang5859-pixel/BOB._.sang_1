import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import { body, param, query } from 'express-validator';
import { prisma } from '../../index';
import { validate } from '../../middleware/validate';
import { authenticate, requirePermission, AuthRequest } from '../../middleware/auth';
import { paginate } from '../../utils/formatters';

const router = Router();

router.use(authenticate);

// GET /api/users
router.get('/', requirePermission('USER_MANAGE'), async (req: AuthRequest, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const search = req.query.search as string;
    const { skip, take } = paginate(page, limit);

    const where: any = {};
    if (search) {
      where.OR = [
        { username: { contains: search, mode: 'insensitive' } },
        { display_name: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: {
          id: true, username: true, display_name: true, is_active: true,
          department: { select: { id: true, code: true, name: true } },
          roles: { include: { role: { select: { id: true, name: true } } } },
          last_login_at: true, created_at: true,
        },
        orderBy: { created_at: 'desc' },
        skip, take,
      }),
      prisma.user.count({ where }),
    ]);

    res.json({ items, total, page, limit });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/users/directory
router.get('/directory', async (_req: AuthRequest, res: Response) => {
  try {
    const users = await prisma.user.findMany({
      where: { is_active: true },
      select: { id: true, username: true, display_name: true, department_id: true },
      orderBy: { display_name: 'asc' },
    });
    res.json(users);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/users/:id
router.get('/:id', requirePermission('USER_MANAGE'), async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.params.id },
      select: {
        id: true, username: true, display_name: true, is_active: true,
        department: true, menu_permissions: true, direct_permissions: true,
        roles: { include: { role: true } },
        last_login_at: true, created_at: true, updated_at: true,
      },
    });
    if (!user) return res.status(404).json({ error: '사용자를 찾을 수 없습니다.' });
    res.json(user);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/users
router.post(
  '/',
  requirePermission('USER_MANAGE'),
  validate([
    body('username').isString().notEmpty(),
    body('password').isString().isLength({ min: 6 }),
    body('display_name').isString().notEmpty(),
    body('department_id').isUUID(),
  ]),
  async (req: AuthRequest, res: Response) => {
    try {
      const { username, password, display_name, department_id } = req.body;

      const existing = await prisma.user.findUnique({ where: { username } });
      if (existing) return res.status(409).json({ error: '이미 사용 중인 아이디입니다.' });

      const hash = await bcrypt.hash(password, 12);
      const user = await prisma.user.create({
        data: { username, password_hash: hash, display_name, department_id },
      });

      res.status(201).json({ id: user.id, username: user.username, display_name: user.display_name });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },
);

// PUT /api/users/:id
router.put(
  '/:id',
  requirePermission('USER_MANAGE'),
  validate([param('id').isUUID()]),
  async (req: AuthRequest, res: Response) => {
    try {
      const { display_name, department_id, is_active, menu_permissions, direct_permissions } = req.body;
      const user = await prisma.user.update({
        where: { id: req.params.id },
        data: {
          ...(display_name && { display_name }),
          ...(department_id && { department_id }),
          ...(is_active !== undefined && { is_active }),
          ...(menu_permissions !== undefined && { menu_permissions }),
          ...(direct_permissions !== undefined && { direct_permissions }),
        },
      });
      res.json(user);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },
);

// PUT /api/users/:id/password
router.put(
  '/:id/password',
  validate([param('id').isUUID(), body('password').isString().isLength({ min: 6 })]),
  async (req: AuthRequest, res: Response) => {
    try {
      // Users can change their own password; USER_MANAGE can change any
      if (req.user!.id !== req.params.id && !req.user!.permissions.includes('USER_MANAGE')) {
        return res.status(403).json({ error: '권한이 없습니다.' });
      }
      const hash = await bcrypt.hash(req.body.password, 12);
      await prisma.user.update({ where: { id: req.params.id }, data: { password_hash: hash } });
      res.json({ message: '비밀번호가 변경되었습니다.' });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },
);

// PUT /api/users/:id/roles
router.put(
  '/:id/roles',
  requirePermission('USER_MANAGE'),
  validate([param('id').isUUID(), body('role_ids').isArray()]),
  async (req: AuthRequest, res: Response) => {
    try {
      const { role_ids } = req.body;
      // Delete existing, create new
      await prisma.userRole.deleteMany({ where: { user_id: req.params.id } });
      await prisma.userRole.createMany({
        data: role_ids.map((roleId: string) => ({ user_id: req.params.id, role_id: roleId })),
      });
      res.json({ message: '역할이 할당되었습니다.' });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },
);

// DELETE /api/users/:id
router.delete('/:id', requirePermission('USER_MANAGE'), async (req: AuthRequest, res: Response) => {
  try {
    await prisma.user.update({ where: { id: req.params.id }, data: { is_active: false } });
    res.json({ message: '사용자가 비활성화되었습니다.' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
