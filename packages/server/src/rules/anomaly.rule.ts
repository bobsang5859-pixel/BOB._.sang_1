import { prisma } from '../index';
import { logger } from '../utils/logger';

export async function runAnomalyRule() {
  logger.info('Running usage anomaly detection rule...');

  const anomalies: any[] = await prisma.$queryRaw`
    WITH daily_usage AS (
      SELECT
        so.department_id,
        soi.item_id,
        so.issued_at::date AS usage_date,
        SUM(soi.issued_qty) AS daily_qty
      FROM "StockOutItem" soi
      JOIN "StockOut" so ON so.id = soi.stock_out_id
      WHERE so.issued_at >= NOW() - INTERVAL '8 days'
        AND so.status IN ('RECEIPT_CONFIRMED', 'POSTED')
      GROUP BY so.department_id, soi.item_id, so.issued_at::date
    ),
    avg_7d AS (
      SELECT department_id, item_id,
             AVG(daily_qty) AS avg_qty,
             STDDEV(daily_qty) AS std_qty
      FROM daily_usage
      WHERE usage_date < CURRENT_DATE
      GROUP BY department_id, item_id
      HAVING COUNT(*) >= 3
    ),
    today AS (
      SELECT department_id, item_id, daily_qty
      FROM daily_usage
      WHERE usage_date = CURRENT_DATE
    )
    SELECT
      t.department_id,
      t.item_id,
      a.avg_qty AS expected,
      t.daily_qty AS actual,
      CASE
        WHEN a.avg_qty > 0 THEN ((t.daily_qty - a.avg_qty) / a.avg_qty * 100)
        ELSE 0
      END AS deviation_pct
    FROM today t
    JOIN avg_7d a ON a.department_id = t.department_id AND a.item_id = t.item_id
    WHERE
      (t.daily_qty > a.avg_qty * 2.0)
      OR (t.daily_qty < a.avg_qty * 0.3 AND a.avg_qty >= 3)
  `;

  let count = 0;
  for (const row of anomalies) {
    const deviationPct = Number(row.deviation_pct);
    const type = deviationPct > 0 ? 'SPIKE' : 'DROP';
    const severity =
      Math.abs(deviationPct) > 300 ? 'HIGH'
        : Math.abs(deviationPct) > 150 ? 'MEDIUM'
          : 'LOW';

    const [dept, item] = await Promise.all([
      prisma.department.findUnique({ where: { id: row.department_id } }),
      prisma.item.findUnique({ where: { id: row.item_id } }),
    ]);

    await prisma.usageAnomaly.create({
      data: {
        item_id: row.item_id,
        department_id: row.department_id,
        anomaly_type: type,
        expected_usage: row.expected,
        actual_usage: row.actual,
        deviation_pct: row.deviation_pct,
        description: `${dept?.name ?? '?'} ${item?.name ?? '?'} 사용량이 7일 평균 대비 ${Math.abs(Math.round(deviationPct))}% ${type === 'SPIKE' ? '증가' : '감소'}`,
        severity,
        detected_at: new Date(),
        source: 'RULE',
      },
    });
    count++;
  }

  logger.info(`Anomaly rule completed: ${count} anomalies detected`);
}
