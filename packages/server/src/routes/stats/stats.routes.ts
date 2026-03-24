import { Router, Response } from 'express';
import { prisma } from '../../index';
import { authenticate, AuthRequest } from '../../middleware/auth';
import { paginate } from '../../utils/formatters';

const router = Router();
router.use(authenticate);

// GET /api/stats/summary
router.get('/summary', async (_req: AuthRequest, res: Response) => {
  try {
    const [
      total_items,
      low_stock_count,
      pending_requests,
      pending_approvals,
      recent_stock_outs,
      depletion_critical,
      reorder_pending,
      anomaly_unresolved,
    ] = await Promise.all([
      prisma.item.count({ where: { deleted_at: null, is_active: true } }),
      prisma.inventory.count({ where: { on_hand_qty: { lte: 0 } } }),
      prisma.wardRequest.count({ where: { status: 'DRAFT' } }),
      prisma.wardRequest.count({ where: { status: 'SUBMITTED' } }),
      prisma.stockOut.count({
        where: {
          issued_at: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
        },
      }),
      prisma.depletionAlert.count({ where: { is_active: true, days_remaining: { lte: 3 } } }),
      prisma.reorderRecommendation.count({ where: { status: 'PENDING' } }),
      prisma.usageAnomaly.count({ where: { resolved: false } }),
    ]);

    res.json({
      total_items,
      low_stock_count,
      pending_requests,
      pending_approvals,
      recent_stock_outs,
      alert_summary: {
        depletion_critical,
        reorder_pending,
        anomaly_unresolved,
      },
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/stats/cost/statistics
router.get('/cost/statistics', async (req: AuthRequest, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const { skip, take } = paginate(page, limit);

    const year_month = req.query.year_month as string;
    const department_id = req.query.department_id as string;

    const where: any = {};
    if (year_month) where.year_month = year_month;
    if (department_id) where.department_id = department_id;

    const [items, total] = await Promise.all([
      prisma.costStatistic.findMany({
        where, skip, take,
        orderBy: { year_month: 'desc' },
      }),
      prisma.costStatistic.count({ where }),
    ]);

    res.json({ items, total, page, limit });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/stats/usage-trend — 품목별 월간 사용량 추이
router.get('/usage-trend', async (req: AuthRequest, res: Response) => {
  try {
    const item_id = req.query.item_id as string;
    const department_id = req.query.department_id as string;
    const months = parseInt(req.query.months as string) || 3;

    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - months);

    const where: any = {
      issued_at: { gte: startDate },
      status: { in: ['RECEIPT_CONFIRMED', 'RECEIPT_DIFF', 'POSTED'] },
    };
    if (department_id) where.department_id = department_id;

    const itemWhere: any = {};
    if (item_id) itemWhere.item_id = item_id;

    // Build query with Prisma.sql to avoid nested $queryRaw
    const { Prisma } = require('@prisma/client');
    const conditions = [
      Prisma.sql`so.issued_at >= ${startDate}`,
      Prisma.sql`so.status IN ('RECEIPT_CONFIRMED', 'RECEIPT_DIFF', 'POSTED')`,
    ];
    if (item_id) conditions.push(Prisma.sql`soi.item_id = ${item_id}`);
    if (department_id) conditions.push(Prisma.sql`so.department_id = ${department_id}`);

    const whereClause = Prisma.join(conditions, ' AND ');

    const trend = await prisma.$queryRaw`
      SELECT
        TO_CHAR(so.issued_at, 'YYYY-MM') AS month,
        SUM(soi.issued_qty)::int AS total_qty
      FROM "StockOutItem" soi
      JOIN "StockOut" so ON so.id = soi.stock_out_id
      WHERE ${whereClause}
      GROUP BY TO_CHAR(so.issued_at, 'YYYY-MM')
      ORDER BY month
    `;

    res.json(trend);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/stats/cost/materialize
router.post('/cost/materialize', async (req: AuthRequest, res: Response) => {
  try {
    const year_month = req.body.year_month ||
      new Date().toISOString().slice(0, 7);

    const startDate = new Date(`${year_month}-01`);
    const endDate = new Date(startDate);
    endDate.setMonth(endDate.getMonth() + 1);

    // Use raw query for aggregation
    const results: any[] = await prisma.$queryRaw`
      SELECT
        so.department_id,
        soi.item_id,
        SUM(soi.issued_qty)::int AS issued_qty,
        SUM(soi.issued_qty * COALESCE(sola.unit_cost, 0))::decimal AS issued_amount
      FROM "StockOut" so
      JOIN "StockOutItem" soi ON soi.stock_out_id = so.id
      LEFT JOIN "StockOutLotAllocation" sola ON sola.stock_out_item_id = soi.id
      WHERE so.issued_at >= ${startDate} AND so.issued_at < ${endDate}
        AND so.status NOT IN ('REVERSED')
      GROUP BY so.department_id, soi.item_id
    `;

    let upserted = 0;
    for (const entry of results) {
      const avgPrice = entry.issued_qty > 0
        ? Number(entry.issued_amount) / entry.issued_qty
        : 0;

      await prisma.costStatistic.upsert({
        where: {
          year_month_department_id_item_id: {
            year_month,
            department_id: entry.department_id,
            item_id: entry.item_id,
          },
        },
        update: {
          issued_qty: entry.issued_qty,
          issued_amount: entry.issued_amount,
          avg_unit_price: avgPrice,
        },
        create: {
          year_month,
          department_id: entry.department_id,
          item_id: entry.item_id,
          issued_qty: entry.issued_qty,
          issued_amount: entry.issued_amount,
          avg_unit_price: avgPrice,
        },
      });
      upserted++;
    }

    res.json({ message: `${year_month} 비용 통계가 생성되었습니다.`, upserted });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/stats/supply-analytics — 공급 퍼널 + 리드타임
router.get('/supply-analytics', async (req: AuthRequest, res: Response) => {
  try {
    const from = req.query.from as string || new Date(Date.now() - 90 * 86400000).toISOString();
    const to = req.query.to as string || new Date().toISOString();
    const fromDate = new Date(from);
    const toDate = new Date(to);

    const [requestCount, approvedCount, poCount, receiptCount, stockOutCount] = await Promise.all([
      prisma.wardRequest.count({ where: { submitted_at: { gte: fromDate, lte: toDate } } }),
      prisma.wardRequest.count({ where: { status: { in: ['APPROVED', 'PARTIAL_APPROVED'] }, submitted_at: { gte: fromDate, lte: toDate } } }),
      prisma.purchaseOrder.count({ where: { created_at: { gte: fromDate, lte: toDate } } }),
      prisma.goodsReceipt.count({ where: { received_at: { gte: fromDate, lte: toDate } } }),
      prisma.stockOut.count({ where: { issued_at: { gte: fromDate, lte: toDate } } }),
    ]);

    const rejectedCount = await prisma.wardRequest.count({
      where: { status: 'REJECTED', submitted_at: { gte: fromDate, lte: toDate } },
    });

    const approvalRate = requestCount > 0 ? Math.round((approvedCount / requestCount) * 100) : 0;

    // Lead times
    const leadTimes = await prisma.$queryRaw`
      SELECT
        i.name AS item_name,
        ROUND(AVG(EXTRACT(EPOCH FROM (gr.received_at - po.ordered_at)) / 86400)::numeric, 1) AS avg_days,
        ROUND(MIN(EXTRACT(EPOCH FROM (gr.received_at - po.ordered_at)) / 86400)::numeric, 1) AS min_days,
        ROUND(MAX(EXTRACT(EPOCH FROM (gr.received_at - po.ordered_at)) / 86400)::numeric, 1) AS max_days
      FROM "GoodsReceipt" gr
      JOIN "PurchaseOrder" po ON po.id = gr.purchase_order_id
      JOIN "StockInItem" si ON si.goods_receipt_id = gr.id
      JOIN "Item" i ON i.id = si.item_id
      WHERE po.ordered_at >= ${fromDate} AND po.ordered_at <= ${toDate}
        AND po.ordered_at IS NOT NULL
      GROUP BY i.name
      ORDER BY avg_days DESC
      LIMIT 20
    `;

    res.json({
      funnel: { requestCount, approvedCount, rejectedCount, poCount, receiptCount, stockOutCount },
      approvalRate,
      leadTimes,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/stats/request-stats — 신청 통계
router.get('/request-stats', async (req: AuthRequest, res: Response) => {
  try {
    const from = req.query.from as string;
    const to = req.query.to as string;
    const fromDate = from ? new Date(from) : new Date(Date.now() - 90 * 86400000);
    const toDate = to ? new Date(to) : new Date();

    // 유형별 건수
    const byType = await prisma.wardRequest.groupBy({
      by: ['request_type'],
      _count: true,
      where: { submitted_at: { gte: fromDate, lte: toDate } },
    });

    // 부서별 승인율
    const byDept = await prisma.$queryRaw`
      SELECT
        d.name AS department_name,
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE wr.status IN ('APPROVED', 'PARTIAL_APPROVED'))::int AS approved,
        COUNT(*) FILTER (WHERE wr.status = 'REJECTED')::int AS rejected
      FROM "WardRequest" wr
      JOIN "Department" d ON d.id = wr.department_id
      WHERE wr.submitted_at >= ${fromDate} AND wr.submitted_at <= ${toDate}
      GROUP BY d.name
      ORDER BY total DESC
    `;

    // 반려 사유 TOP 5
    const topRejectReasons = await prisma.$queryRaw`
      SELECT aa.reason, COUNT(*)::int AS count
      FROM "ApprovalAction" aa
      WHERE aa.action = 'REJECT' AND aa.created_at >= ${fromDate}
        AND aa.reason IS NOT NULL AND aa.reason != ''
      GROUP BY aa.reason
      ORDER BY count DESC
      LIMIT 5
    `;

    res.json({ byType, byDept, topRejectReasons });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/stats/inventory-stats — 재고 통계
router.get('/inventory-stats', async (req: AuthRequest, res: Response) => {
  try {
    const totalItems = await prisma.item.count({ where: { is_active: true, deleted_at: null } });

    // 총 재고액
    const totalValue = await prisma.$queryRaw<{ total: number }[]>`
      SELECT COALESCE(SUM(on_hand_qty * avg_unit_cost), 0)::numeric AS total
      FROM "Inventory"
    `;

    // 부족 품목 (소진 7일 이내)
    const lowStockCount = await prisma.depletionAlert.count({
      where: { is_active: true, days_remaining: { lte: 7 } },
    });

    // 카테고리별 재고 금액
    const byCategory = await prisma.$queryRaw`
      SELECT i.category, SUM(inv.on_hand_qty * inv.avg_unit_cost)::numeric AS value
      FROM "Inventory" inv
      JOIN "Item" i ON i.id = inv.item_id
      WHERE i.is_active = true
      GROUP BY i.category
      ORDER BY value DESC
    `;

    // FIFO 로트 현황 (업체별)
    const lotsByVendor = await prisma.$queryRaw`
      SELECT
        v.name AS vendor_name,
        COUNT(*)::int AS lot_count,
        SUM(il.remaining_qty)::int AS total_qty,
        SUM(il.remaining_qty * il.unit_cost)::numeric AS total_value
      FROM "InventoryLot" il
      JOIN "Vendor" v ON v.id = il.vendor_id
      WHERE il.remaining_qty > 0
      GROUP BY v.name
      ORDER BY total_value DESC
    `;

    res.json({
      totalItems,
      totalValue: Number(totalValue[0]?.total || 0),
      lowStockCount,
      byCategory,
      lotsByVendor,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/stats/stockout-stats — 불출 통계
router.get('/stockout-stats', async (req: AuthRequest, res: Response) => {
  try {
    const from = req.query.from as string;
    const to = req.query.to as string;
    const fromDate = from ? new Date(from) : new Date(Date.now() - 90 * 86400000);
    const toDate = to ? new Date(to) : new Date();

    // 월별 불출 금액
    const monthly = await prisma.$queryRaw`
      SELECT
        TO_CHAR(so.issued_at, 'YYYY-MM') AS month,
        SUM(sola.line_amount)::numeric AS total_amount,
        SUM(soi.issued_qty)::int AS total_qty
      FROM "StockOut" so
      JOIN "StockOutItem" soi ON soi.stock_out_id = so.id
      LEFT JOIN "StockOutLotAllocation" sola ON sola.stock_out_id = so.id
      WHERE so.issued_at >= ${fromDate} AND so.issued_at <= ${toDate}
      GROUP BY TO_CHAR(so.issued_at, 'YYYY-MM')
      ORDER BY month
    `;

    // 부서별 비중
    const byDept = await prisma.$queryRaw`
      SELECT d.name AS department_name, SUM(soi.issued_qty)::int AS total_qty
      FROM "StockOut" so
      JOIN "StockOutItem" soi ON soi.stock_out_id = so.id
      JOIN "Department" d ON d.id = so.department_id
      WHERE so.issued_at >= ${fromDate} AND so.issued_at <= ${toDate}
      GROUP BY d.name
      ORDER BY total_qty DESC
    `;

    // 수령확인율
    const totalSO = await prisma.stockOut.count({
      where: { issued_at: { gte: fromDate, lte: toDate } },
    });
    const confirmedSO = await prisma.stockOut.count({
      where: {
        issued_at: { gte: fromDate, lte: toDate },
        status: { in: ['RECEIPT_CONFIRMED', 'POSTED'] },
      },
    });
    const confirmRate = totalSO > 0 ? Math.round((confirmedSO / totalSO) * 100) : 0;

    res.json({ monthly, byDept, confirmRate, totalSO, confirmedSO });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
