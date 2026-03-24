import { Response, NextFunction } from 'express';
import { prisma } from '../index';
import { AuthRequest } from './auth';
import { logger } from '../utils/logger';

interface AuditOptions {
  action: string;
  entityType: string;
  getEntityId?: (req: AuthRequest) => string;
  getBefore?: (req: AuthRequest) => Promise<any>;
}

export function auditLog(options: AuditOptions) {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    const originalJson = res.json.bind(res);
    let beforeData: any = null;

    if (options.getBefore) {
      try {
        beforeData = await options.getBefore(req);
      } catch (e) {
        // Ignore: entity might not exist yet (CREATE)
      }
    }

    res.json = function (body: any) {
      // Only log on success (2xx)
      if (res.statusCode >= 200 && res.statusCode < 300) {
        const entityId = options.getEntityId
          ? options.getEntityId(req)
          : body?.id || req.params.id || 'unknown';

        prisma.auditLog
          .create({
            data: {
              actor_user_id: req.user?.id,
              actor_role_snapshot: req.user?.permissions?.join(','),
              action: options.action,
              entity_type: options.entityType,
              entity_id: entityId,
              before_json: beforeData,
              after_json: body,
              ip: req.ip || req.socket.remoteAddress,
            },
          })
          .catch((e) => logger.error('Audit log failed', { error: e.message }));
      }

      return originalJson(body);
    };

    next();
  };
}

export async function createAuditEntry(
  userId: string | undefined,
  action: string,
  entityType: string,
  entityId: string,
  before?: any,
  after?: any,
  ip?: string,
) {
  try {
    await prisma.auditLog.create({
      data: {
        actor_user_id: userId,
        action,
        entity_type: entityType,
        entity_id: entityId,
        before_json: before,
        after_json: after,
        ip,
      },
    });
  } catch (e: any) {
    logger.error('Audit log creation failed', { error: e.message });
  }
}
