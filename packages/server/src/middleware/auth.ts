import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../index';

export interface AuthPayload {
  userId: string;
  username: string;
}

export interface AuthRequest extends Request {
  user?: {
    id: string;
    username: string;
    display_name: string;
    department_id: string;
    permissions: string[];
  };
}

import { JWT_ACCESS_SECRET } from '../utils/env';

export function authenticate(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: '인증이 필요합니다.' });
  }

  const token = authHeader.substring(7);
  try {
    const payload = jwt.verify(token, JWT_ACCESS_SECRET) as AuthPayload;

    // Load user with permissions
    prisma.user
      .findUnique({
        where: { id: payload.userId },
        include: {
          roles: {
            include: {
              role: {
                include: {
                  permissions: {
                    include: { permission: true },
                  },
                },
              },
            },
          },
        },
      })
      .then((user) => {
        if (!user || !user.is_active) {
          return res.status(401).json({ error: '비활성 사용자입니다.' });
        }

        // Check if token was issued before logout
        if (user.last_logout_at) {
          const tokenIat = (jwt.decode(token) as any)?.iat;
          if (tokenIat && tokenIat < Math.floor(user.last_logout_at.getTime() / 1000)) {
            return res.status(401).json({ error: '로그아웃된 토큰입니다.' });
          }
        }

        // Collect permissions from roles + direct_permissions
        const rolePermissions = user.roles.flatMap((ur) =>
          ur.role.permissions.map((rp) => rp.permission.key),
        );
        const directPerms = (user.direct_permissions as string[]) || [];
        const allPermissions = [...new Set([...rolePermissions, ...directPerms])];

        req.user = {
          id: user.id,
          username: user.username,
          display_name: user.display_name,
          department_id: user.department_id,
          permissions: allPermissions,
        };
        next();
      })
      .catch(() => {
        return res.status(500).json({ error: '인증 처리 중 오류가 발생했습니다.' });
      });
  } catch {
    return res.status(401).json({ error: '유효하지 않은 토큰입니다.' });
  }
}

export function requirePermission(...keys: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: '인증이 필요합니다.' });
    }
    // SYSTEM_ADMIN bypasses all permission checks
    if (req.user.permissions.includes('SYSTEM_ADMIN')) {
      return next();
    }
    const hasPermission = keys.some((key) => req.user!.permissions.includes(key));
    if (!hasPermission) {
      return res.status(403).json({ error: '권한이 없습니다.' });
    }
    next();
  };
}
