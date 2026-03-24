import { prisma } from '../index';

export interface AlertSummary {
  depletionAlerts: {
    critical: number; // 3일 이내
    high: number;     // 7일 이내
    total: number;
  };
  reorderRecommendations: {
    pending: number;
    critical: number;
    total: number;
  };
  usageAnomalies: {
    unresolved: number;
    high: number;
    total: number;
  };
}

export async function getAlertSummary(): Promise<AlertSummary> {
  const [depCritical, depHigh, depTotal] = await Promise.all([
    prisma.depletionAlert.count({ where: { is_active: true, days_remaining: { lte: 3 } } }),
    prisma.depletionAlert.count({ where: { is_active: true, days_remaining: { lte: 7 } } }),
    prisma.depletionAlert.count({ where: { is_active: true } }),
  ]);

  const [reorderPending, reorderCritical, reorderTotal] = await Promise.all([
    prisma.reorderRecommendation.count({ where: { status: 'PENDING' } }),
    prisma.reorderRecommendation.count({ where: { status: 'PENDING', urgency: 'CRITICAL' } }),
    prisma.reorderRecommendation.count({ where: { status: 'PENDING' } }),
  ]);

  const [anomalyUnresolved, anomalyHigh, anomalyTotal] = await Promise.all([
    prisma.usageAnomaly.count({ where: { resolved: false } }),
    prisma.usageAnomaly.count({ where: { resolved: false, severity: 'HIGH' } }),
    prisma.usageAnomaly.count({ where: { resolved: false } }),
  ]);

  return {
    depletionAlerts: { critical: depCritical, high: depHigh, total: depTotal },
    reorderRecommendations: { pending: reorderPending, critical: reorderCritical, total: reorderTotal },
    usageAnomalies: { unresolved: anomalyUnresolved, high: anomalyHigh, total: anomalyTotal },
  };
}

export async function getDepletionAlerts(options?: {
  maxDays?: number;
  page?: number;
  limit?: number;
}) {
  const maxDays = options?.maxDays ?? 30;
  const page = options?.page ?? 1;
  const limit = Math.min(options?.limit ?? 50, 100);

  const [items, total] = await Promise.all([
    prisma.depletionAlert.findMany({
      where: { is_active: true, days_remaining: { lte: maxDays } },
      include: { item: { select: { id: true, item_code: true, name: true, uom: true } } },
      orderBy: { days_remaining: 'asc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.depletionAlert.count({
      where: { is_active: true, days_remaining: { lte: maxDays } },
    }),
  ]);

  return { items, total, page, limit };
}

export async function getReorderRecommendations(options?: {
  status?: string;
  page?: number;
  limit?: number;
}) {
  const status = options?.status ?? 'PENDING';
  const page = options?.page ?? 1;
  const limit = Math.min(options?.limit ?? 50, 100);

  const where: any = {};
  if (status !== 'ALL') where.status = status;

  const [items, total] = await Promise.all([
    prisma.reorderRecommendation.findMany({
      where,
      include: { item: { select: { id: true, item_code: true, name: true, uom: true, min_order_qty: true } } },
      orderBy: [{ urgency: 'desc' }, { recommended_date: 'asc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.reorderRecommendation.count({ where }),
  ]);

  return { items, total, page, limit };
}

export async function getUsageAnomalies(options?: {
  resolved?: boolean;
  page?: number;
  limit?: number;
}) {
  const resolved = options?.resolved ?? false;
  const page = options?.page ?? 1;
  const limit = Math.min(options?.limit ?? 50, 100);

  const [items, total] = await Promise.all([
    prisma.usageAnomaly.findMany({
      where: { resolved },
      include: { item: { select: { id: true, item_code: true, name: true } } },
      orderBy: { detected_at: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.usageAnomaly.count({ where: { resolved } }),
  ]);

  return { items, total, page, limit };
}
