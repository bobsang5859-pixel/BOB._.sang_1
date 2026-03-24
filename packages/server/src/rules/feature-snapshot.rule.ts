import { prisma } from '../index';
import { startOfDay } from '../utils/formatters';
import { logger } from '../utils/logger';

export async function generateDailyFeatures() {
  logger.info('Generating daily AI feature snapshots...');

  const targetDate = startOfDay(new Date());

  const features: any[] = await prisma.$queryRaw`
    WITH usage_agg AS (
      SELECT
        soi.item_id,
        SUM(CASE WHEN so.issued_at >= NOW() - INTERVAL '7 days' THEN soi.issued_qty ELSE 0 END) AS usage_7d,
        SUM(CASE WHEN so.issued_at >= NOW() - INTERVAL '14 days' THEN soi.issued_qty ELSE 0 END) AS usage_14d,
        SUM(CASE WHEN so.issued_at >= NOW() - INTERVAL '30 days' THEN soi.issued_qty ELSE 0 END) AS usage_30d,
        SUM(soi.issued_qty) AS usage_90d
      FROM "StockOutItem" soi
      JOIN "StockOut" so ON so.id = soi.stock_out_id
      WHERE so.issued_at >= NOW() - INTERVAL '90 days'
        AND so.status IN ('RECEIPT_CONFIRMED', 'RECEIPT_DIFF')
      GROUP BY soi.item_id
    ),
    trend AS (
      SELECT
        soi.item_id,
        (SUM(CASE WHEN so.issued_at >= NOW() - INTERVAL '7 days'
                  THEN soi.issued_qty ELSE 0 END) / 7.0)
        - (SUM(CASE WHEN so.issued_at BETWEEN NOW() - INTERVAL '14 days'
                    AND NOW() - INTERVAL '7 days'
                  THEN soi.issued_qty ELSE 0 END) / 7.0) AS trend_slope
      FROM "StockOutItem" soi
      JOIN "StockOut" so ON so.id = soi.stock_out_id
      WHERE so.issued_at >= NOW() - INTERVAL '14 days'
      GROUP BY soi.item_id
    ),
    patient_cnt AS (
      SELECT COUNT(*) AS cnt FROM "Patient"
      WHERE status = 'ADMITTED' AND deleted_at IS NULL
    )
    SELECT
      inv.item_id,
      COALESCE(u.usage_7d, 0) AS usage_7d,
      COALESCE(u.usage_14d, 0) AS usage_14d,
      COALESCE(u.usage_30d, 0) AS usage_30d,
      COALESCE(u.usage_90d, 0) AS usage_90d,
      COALESCE(t.trend_slope, 0) AS trend_slope,
      (SELECT cnt FROM patient_cnt) AS patient_count,
      EXTRACT(DOW FROM NOW())::int AS weekday,
      EXTRACT(MONTH FROM NOW())::int AS month,
      inv.on_hand_qty AS current_stock
    FROM "Inventory" inv
    JOIN "Item" i ON i.id = inv.item_id
    LEFT JOIN usage_agg u ON u.item_id = inv.item_id
    LEFT JOIN trend t ON t.item_id = inv.item_id
    WHERE inv.on_hand_qty > 0 AND i.is_active = true
  `;

  let count = 0;
  for (const f of features) {
    await prisma.aiFeatureSnapshot.upsert({
      where: {
        item_id_snapshot_date: { item_id: f.item_id, snapshot_date: targetDate },
      },
      update: {
        usage_7d: f.usage_7d,
        usage_14d: f.usage_14d,
        usage_30d: f.usage_30d,
        usage_90d: f.usage_90d,
        trend_slope: f.trend_slope,
        patient_count: Number(f.patient_count),
        weekday: f.weekday,
        month: f.month,
        current_stock: f.current_stock,
      },
      create: {
        item_id: f.item_id,
        snapshot_date: targetDate,
        usage_7d: f.usage_7d,
        usage_14d: f.usage_14d,
        usage_30d: f.usage_30d,
        usage_90d: f.usage_90d,
        trend_slope: f.trend_slope,
        patient_count: Number(f.patient_count),
        weekday: f.weekday,
        month: f.month,
        current_stock: f.current_stock,
      },
    });
    count++;
  }

  logger.info(`Feature snapshot completed: ${count} items recorded`);
}
