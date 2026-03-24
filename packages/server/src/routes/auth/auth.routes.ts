import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { body } from 'express-validator';
import { prisma } from '../../index';
import { validate } from '../../middleware/validate';
import { authenticate, AuthRequest } from '../../middleware/auth';
import { createAuditEntry } from '../../middleware/audit';
import { getAccessibleMenus } from '../../services/menu-policy.service';

const router = Router();

import { JWT_ACCESS_SECRET, JWT_REFRESH_SECRET } from '../../utils/env';

// POST /api/auth/login
router.post(
  '/login',
  validate([
    body('username').isString().notEmpty(),
    body('password').isString().notEmpty(),
  ]),
  async (req: Request, res: Response) => {
    try {
      const { username, password } = req.body;

      const user = await prisma.user.findUnique({
        where: { username },
        include: {
          department: true,
          roles: {
            include: {
              role: { include: { permissions: { include: { permission: true } } } },
            },
          },
        },
      });

      if (!user || !user.is_active) {
        return res.status(401).json({ error: '아이디 또는 비밀번호가 올바르지 않습니다.' });
      }

      const valid = await bcrypt.compare(password, user.password_hash);
      if (!valid) {
        return res.status(401).json({ error: '아이디 또는 비밀번호가 올바르지 않습니다.' });
      }

      // Generate tokens
      const accessToken = jwt.sign(
        { userId: user.id, username: user.username },
        JWT_ACCESS_SECRET,
        { expiresIn: '1h' },
      );

      const refreshToken = jwt.sign(
        { userId: user.id, username: user.username },
        JWT_REFRESH_SECRET,
        { expiresIn: '7d' },
      );

      // Store refresh token hash
      const refreshHash = await bcrypt.hash(refreshToken, 10);
      const refreshExp = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

      await prisma.user.update({
        where: { id: user.id },
        data: {
          refresh_token_hash: refreshHash,
          refresh_token_exp: refreshExp,
          last_login_at: new Date(),
        },
      });

      // Get permissions
      const permissions = user.roles.flatMap((ur) =>
        ur.role.permissions.map((rp) => rp.permission.key),
      );
      const directPerms = (user.direct_permissions as string[]) || [];
      const allPermissions = [...new Set([...permissions, ...directPerms])];

      // Get menus
      const menus = await getAccessibleMenus(
        user.id,
        allPermissions,
        user.department.module_id,
        user.menu_permissions as string[] | null,
      );

      await createAuditEntry(user.id, 'LOGIN', 'User', user.id, null, null, req.ip);

      res.json({
        accessToken,
        refreshToken,
        user: {
          id: user.id,
          username: user.username,
          display_name: user.display_name,
          department: { id: user.department.id, code: user.department.code, name: user.department.name },
          permissions: allPermissions,
          menus,
        },
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },
);

// POST /api/auth/logout
router.post('/logout', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    await prisma.user.update({
      where: { id: req.user!.id },
      data: {
        refresh_token_hash: null,
        refresh_token_exp: null,
        last_logout_at: new Date(),
      },
    });

    await createAuditEntry(req.user!.id, 'LOGOUT', 'User', req.user!.id, null, null, req.ip);

    res.json({ message: '로그아웃되었습니다.' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/auth/refresh
router.post(
  '/refresh',
  validate([body('refreshToken').isString().notEmpty()]),
  async (req: Request, res: Response) => {
    try {
      const { refreshToken } = req.body;

      const payload = jwt.verify(refreshToken, JWT_REFRESH_SECRET) as any;

      const user = await prisma.user.findUnique({ where: { id: payload.userId } });
      if (!user || !user.is_active || !user.refresh_token_hash) {
        return res.status(401).json({ error: '유효하지 않은 리프레시 토큰입니다.' });
      }

      // Check expiry
      if (user.refresh_token_exp && user.refresh_token_exp < new Date()) {
        return res.status(401).json({ error: '리프레시 토큰이 만료되었습니다.' });
      }

      // Verify hash
      const valid = await bcrypt.compare(refreshToken, user.refresh_token_hash);
      if (!valid) {
        return res.status(401).json({ error: '유효하지 않은 리프레시 토큰입니다.' });
      }

      const accessToken = jwt.sign(
        { userId: user.id, username: user.username },
        JWT_ACCESS_SECRET,
        { expiresIn: '1h' },
      );

      res.json({ accessToken });
    } catch {
      res.status(401).json({ error: '유효하지 않은 리프레시 토큰입니다.' });
    }
  },
);

// GET /api/auth/me
router.get('/me', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      include: {
        department: true,
        roles: {
          include: {
            role: { include: { permissions: { include: { permission: true } } } },
          },
        },
      },
    });

    if (!user) return res.status(404).json({ error: '사용자를 찾을 수 없습니다.' });

    const permissions = user.roles.flatMap((ur) =>
      ur.role.permissions.map((rp) => rp.permission.key),
    );
    const directPerms = (user.direct_permissions as string[]) || [];
    const allPermissions = [...new Set([...permissions, ...directPerms])];

    const menus = await getAccessibleMenus(
      user.id,
      allPermissions,
      user.department.module_id,
      user.menu_permissions as string[] | null,
    );

    res.json({
      id: user.id,
      username: user.username,
      display_name: user.display_name,
      department: { id: user.department.id, code: user.department.code, name: user.department.name },
      permissions: allPermissions,
      menus,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
