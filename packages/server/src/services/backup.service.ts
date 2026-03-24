import { exec } from 'child_process';
import { promisify } from 'util';
import path from 'path';
import fs from 'fs';
import { prisma } from '../index';
import { logger } from '../utils/logger';

const execAsync = promisify(exec);

const BACKUP_DIR = process.env.BACKUP_DIR || path.join(__dirname, '..', '..', 'backups');

export async function runBackup(): Promise<string> {
  // Ensure backup directory exists
  if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `hospital_supply_${timestamp}.sql`;
  const filepath = path.join(BACKUP_DIR, filename);

  const dbUrl = process.env.DATABASE_URL || '';

  try {
    await execAsync(`pg_dump "${dbUrl}" -f "${filepath}"`);

    const stats = fs.statSync(filepath);

    await prisma.backupRecord.create({
      data: {
        file_path: filepath,
        file_size: stats.size,
        note: 'Scheduled backup',
      },
    });

    // Cleanup old backups
    const retentionDays = parseInt(
      (await prisma.appSetting.findUnique({ where: { key: 'BACKUP_RETENTION_DAYS' } }))?.value || '30',
    );
    await cleanupOldBackups(retentionDays);

    logger.info('Backup completed', { filepath, size: stats.size });
    return filepath;
  } catch (error: any) {
    logger.error('Backup failed', { error: error.message });
    throw error;
  }
}

async function cleanupOldBackups(retentionDays: number) {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - retentionDays);

  const oldRecords = await prisma.backupRecord.findMany({
    where: { created_at: { lt: cutoff } },
  });

  for (const record of oldRecords) {
    try {
      if (fs.existsSync(record.file_path)) {
        fs.unlinkSync(record.file_path);
      }
      await prisma.backupRecord.delete({ where: { id: record.id } });
    } catch (e: any) {
      logger.warn('Failed to cleanup backup', { path: record.file_path, error: e.message });
    }
  }
}

export async function getBackupRecords(page = 1, limit = 20) {
  const [items, total] = await Promise.all([
    prisma.backupRecord.findMany({
      orderBy: { created_at: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.backupRecord.count(),
  ]);
  return { items, total, page, limit };
}
