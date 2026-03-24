import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import path from 'path';
import cron from 'node-cron';
import { PrismaClient } from '@prisma/client';
import { logger } from './utils/logger';

// Routes
import authRoutes from './routes/auth/auth.routes';
import userRoutes from './routes/users/user.routes';
import departmentRoutes from './routes/departments/department.routes';
import itemRoutes from './routes/items/item.routes';
import vendorRoutes from './routes/vendors/vendor.routes';
import baselineRoutes from './routes/baselines/baseline.routes';
import requestRoutes from './routes/requests/request.routes';
import approvalRoutes from './routes/requests/approval.routes';
import purchaseRoutes from './routes/purchase/purchase.routes';
import receiptRoutes from './routes/purchase/receipt.routes';
import inventoryRoutes from './routes/inventory/inventory.routes';
import stockOutRoutes from './routes/inventory/stockout.routes';
import patientRoutes from './routes/patients/patient.routes';
import equipmentRoutes from './routes/equipment/equipment.routes';
import usageRoutes from './routes/usage/usage.routes';
import alertRoutes from './routes/alerts/alert.routes';
import statsRoutes from './routes/stats/stats.routes';
import auditRoutes from './routes/audit/audit.routes';
import systemRoutes from './routes/system/system.routes';
import incinerationRoutes from './routes/system/incineration.routes';
import calendarRoutes from './routes/system/calendar.routes';
import treatmentRoutes from './routes/system/treatment.routes';

// Rules (cron)
import { runDepletionRule } from './rules/depletion.rule';
import { runReorderRule } from './rules/reorder.rule';
import { runAnomalyRule } from './rules/anomaly.rule';
import { generateDailyFeatures } from './rules/feature-snapshot.rule';
import { runBackup } from './services/backup.service';

export const prisma = new PrismaClient();

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT) : 4000;

// ── Middleware ──
app.use(helmet());
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/', limiter as any);

// Auth rate limiting (stricter)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/auth/login', authLimiter as any);

// Static files for uploads
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

// ── API Routes ──
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/departments', departmentRoutes);
app.use('/api/items', itemRoutes);
app.use('/api/vendors', vendorRoutes);
app.use('/api/baselines', baselineRoutes);
app.use('/api/ward-requests', requestRoutes);
app.use('/api/approvals', approvalRoutes);
app.use('/api/purchase-orders', purchaseRoutes);
app.use('/api/receipts', receiptRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/stock-out', stockOutRoutes);
app.use('/api/patients', patientRoutes);
app.use('/api/equipment', equipmentRoutes);
app.use('/api/usage', usageRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/system', systemRoutes);
app.use('/api/incineration', incinerationRoutes);
app.use('/api/dept-calendar', calendarRoutes);
app.use('/api/treatment-types', treatmentRoutes);

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Serve client in production
if (process.env.NODE_ENV === 'production') {
  const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');
  app.use(express.static(clientDist));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

// Error handler
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error('Unhandled error', { error: err.message, stack: err.stack });
  res.status(err.status || 500).json({
    error: process.env.NODE_ENV === 'production' ? '서버 오류가 발생했습니다.' : err.message,
  });
});

// ── Cron Jobs ──
// 매일 02:00 — 자동 백업
cron.schedule('0 2 * * *', () => {
  logger.info('Running scheduled backup');
  runBackup().catch((e) => logger.error('Backup failed', { error: e.message }));
});

// 매일 02:30 — ML용 피처 스냅샷
cron.schedule('30 2 * * *', () => {
  logger.info('Running feature snapshot');
  generateDailyFeatures().catch((e) => logger.error('Feature snapshot failed', { error: e.message }));
});

// 매일 03:00 — 소진 예측
cron.schedule('0 3 * * *', () => {
  logger.info('Running depletion rule');
  runDepletionRule().catch((e) => logger.error('Depletion rule failed', { error: e.message }));
});

// 매일 03:30 — 발주 추천
cron.schedule('30 3 * * *', () => {
  logger.info('Running reorder rule');
  runReorderRule().catch((e) => logger.error('Reorder rule failed', { error: e.message }));
});

// 매일 04:00 — 이상 사용 감지
cron.schedule('0 4 * * *', () => {
  logger.info('Running anomaly rule');
  runAnomalyRule().catch((e) => logger.error('Anomaly rule failed', { error: e.message }));
});

// ── Start ──
app.listen(PORT, () => {
  logger.info(`Server running on port ${PORT}`);
});

export default app;
