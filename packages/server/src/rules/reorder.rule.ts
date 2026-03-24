import { prisma } from '../index';
import { addDays } from '../utils/formatters';
import { logger } from '../utils/logger';
import { Decimal } from '@prisma/client/runtime/library';

export async function runReorderRule() {
  logger.info('Running reorder recommendation rule...');

  const alerts = await prisma.depletionAlert.findMany({
    where: { is_active: true },
    include: {
      item: {
        include: {
          price_history: { orderBy: { effective_from: 'desc' }, take: 1 },
        },
      },
    },
  });

  let count = 0;
  for (const alert of alerts) {
    const item = alert.item;
    if (alert.days_remaining > item.reorder_days_threshold) continue;

    // Check if already has a pending recommendation
    const existing = await prisma.reorderRecommendation.findFirst({
      where: { item_id: item.id, status: 'PENDING' },
    });
    if (existing) continue;

    // Get vendor lead time
    let leadTime = 3;
    if (item.default_vendor_id) {
      const vendor = await prisma.vendor.findUnique({ where: { id: item.default_vendor_id } });
      if (vendor) leadTime = vendor.lead_time_days;
    }

    // Calculate usage stddev for safety stock
    const usageStdDev = await calculateUsageStdDev(item.id, 30);

    // Safety stock: z * σ * √L (z=1.645 for 95% service level)
    const safetyStock = Math.ceil(1.645 * usageStdDev * Math.sqrt(leadTime));

    // ROP: avg daily usage * lead time + safety stock
    const dailyAvg = Number(alert.daily_usage_avg);
    const rop = Math.ceil(dailyAvg * leadTime + safetyStock);

    // EOQ: √(2DS/H)
    const annualDemand = dailyAvg * 365;
    const orderCost = 10000;
    const latestPrice = item.price_history[0]?.price
      ? Number(item.price_history[0].price)
      : 1000;
    const holdingCost = latestPrice * 0.2;
    const eoq = Math.ceil(Math.sqrt((2 * annualDemand * orderCost) / Math.max(holdingCost, 1)));
    const orderQty = Math.max(eoq, item.min_order_qty);

    // Urgency
    const urgency =
      alert.days_remaining <= 3 ? 'CRITICAL'
        : alert.days_remaining <= 7 ? 'HIGH'
          : alert.days_remaining <= 14 ? 'NORMAL'
            : 'LOW';

    await prisma.reorderRecommendation.create({
      data: {
        item_id: item.id,
        recommended_qty: orderQty,
        recommended_date: addDays(new Date(), Math.max(0, alert.days_remaining - leadTime)),
        estimated_cost: new Decimal(orderQty * latestPrice),
        reason:
          `일평균 ${dailyAvg.toFixed(1)}개 사용, 현재고 ${alert.current_qty}개, ` +
          `${alert.days_remaining}일 후 소진 예상. ` +
          `안전재고 ${safetyStock}개, 리드타임 ${leadTime}일 기준 EOQ ${eoq}개.`,
        urgency,
        safety_stock_qty: safetyStock,
        reorder_point: rop,
        lead_time_days: leadTime,
        avg_daily_usage: alert.daily_usage_avg,
        source: 'RULE',
      },
    });
    count++;
  }

  logger.info(`Reorder rule completed: ${count} recommendations generated`);
}

async function calculateUsageStdDev(itemId: string, days: number): Promise<number> {
  const result: any[] = await prisma.$queryRaw`
    SELECT COALESCE(STDDEV(daily_qty), 0) AS std_dev
    FROM (
      SELECT so.issued_at::date AS usage_date, SUM(soi.issued_qty) AS daily_qty
      FROM "StockOutItem" soi
      JOIN "StockOut" so ON so.id = soi.stock_out_id
      WHERE soi.item_id = ${itemId}
        AND so.issued_at >= NOW() - INTERVAL '${days} days'
        AND so.status IN ('RECEIPT_CONFIRMED', 'POSTED')
      GROUP BY so.issued_at::date
    ) daily
  `;
  return Number(result[0]?.std_dev ?? 0);
}
