import { prisma } from '../index';
import { addDays } from '../utils/formatters';
import { logger } from '../utils/logger';

export async function runDepletionRule() {
  logger.info('Running depletion prediction rule...');

  const items: any[] = await prisma.$queryRaw`
    SELECT
      i.id AS item_id,
      inv.location_id,
      inv.on_hand_qty,
      COALESCE(
        (SELECT SUM(soi.issued_qty)::decimal / 30
         FROM "StockOutItem" soi
         JOIN "StockOut" so ON so.id = soi.stock_out_id
         WHERE soi.item_id = i.id
           AND so.issued_at >= NOW() - INTERVAL '30 days'
           AND so.status IN ('RECEIPT_CONFIRMED', 'POSTED')),
        0
      ) AS daily_avg
    FROM "Item" i
    JOIN "Inventory" inv ON inv.item_id = i.id
    WHERE i.is_active = true AND inv.on_hand_qty > 0
  `;

  let count = 0;
  for (const item of items) {
    if (Number(item.daily_avg) <= 0) continue;

    const daysRemaining = Math.floor(item.on_hand_qty / Number(item.daily_avg));
    const depletionDate = addDays(new Date(), daysRemaining);

    // Deactivate old predictions
    await prisma.depletionAlert.updateMany({
      where: { item_id: item.item_id, is_active: true },
      data: { is_active: false },
    });

    await prisma.depletionAlert.create({
      data: {
        item_id: item.item_id,
        location_id: item.location_id,
        current_qty: item.on_hand_qty,
        daily_usage_avg: item.daily_avg,
        predicted_depletion_date: depletionDate,
        days_remaining: daysRemaining,
        source: 'RULE',
      },
    });
    count++;
  }

  logger.info(`Depletion rule completed: ${count} alerts generated`);
}
