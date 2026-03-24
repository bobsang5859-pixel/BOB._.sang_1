import { Router, Response } from 'express';
import { body } from 'express-validator';
import { prisma } from '../../index';
import { validate } from '../../middleware/validate';
import { authenticate, requirePermission, AuthRequest } from '../../middleware/auth';
import { runBackup } from '../../services/backup.service';

const router = Router();

// GET /api/system/public-info — no auth required
router.get('/public-info', async (_req: AuthRequest, res: Response) => {
  try {
    const setting = await prisma.appSetting.findUnique({
      where: { key: 'hospital_name' },
    });
    res.json({ hospital_name: setting?.value || '' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// All routes below require authentication
router.use(authenticate);

// GET /api/system/settings
router.get('/settings', requirePermission('SYSTEM_ADMIN'), async (_req: AuthRequest, res: Response) => {
  try {
    const settings = await prisma.appSetting.findMany({
      orderBy: { key: 'asc' },
    });
    res.json(settings);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /api/system/settings
router.put(
  '/settings',
  requirePermission('SYSTEM_ADMIN'),
  validate([
    body('key').isString().notEmpty(),
    body('value').isString().notEmpty(),
  ]),
  async (req: AuthRequest, res: Response) => {
    try {
      const { key, value } = req.body;
      const setting = await prisma.appSetting.upsert({
        where: { key },
        update: { value },
        create: { key, value },
      });
      res.json(setting);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },
);

// POST /api/system/backup
router.post('/backup', requirePermission('SYSTEM_ADMIN'), async (_req: AuthRequest, res: Response) => {
  try {
    const result = await runBackup();
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/system/restore
router.post('/restore', requirePermission('SYSTEM_ADMIN'), async (req: AuthRequest, res: Response) => {
  try {
    const { backup_id } = req.body;
    if (!backup_id) return res.status(400).json({ error: '백업 ID가 필요합니다.' });

    const record = await prisma.backupRecord.findUnique({ where: { id: backup_id } });
    if (!record) return res.status(404).json({ error: '백업을 찾을 수 없습니다.' });

    const fs = require('fs');
    if (!fs.existsSync(record.file_path)) {
      return res.status(404).json({ error: '백업 파일을 찾을 수 없습니다.' });
    }

    const { execSync } = require('child_process');
    const dbUrl = process.env.DATABASE_URL || '';
    execSync(`psql "${dbUrl}" < "${record.file_path}"`, { timeout: 300000 });

    res.json({ message: '복원이 완료되었습니다.' });
  } catch (error: any) {
    res.status(500).json({ error: `복원 실패: ${error.message}` });
  }
});

// GET /api/system/backups
router.get('/backups', requirePermission('SYSTEM_ADMIN'), async (req: AuthRequest, res: Response) => {
  try {
    const { getBackupRecords } = require('../../services/backup.service');
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const result = await getBackupRecords(page, limit);
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/system/roles
router.get('/roles', requirePermission('SYSTEM_ADMIN'), async (_req: AuthRequest, res: Response) => {
  try {
    const roles = await prisma.role.findMany({
      include: { permissions: { include: { permission: true } } },
    });
    res.json(roles);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/system/permissions
router.get('/permissions', requirePermission('SYSTEM_ADMIN'), async (_req: AuthRequest, res: Response) => {
  try {
    const permissions = await prisma.permission.findMany({ orderBy: { key: 'asc' } });
    res.json(permissions);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
