import { Router, Response } from 'express';
import { body } from 'express-validator';
import { prisma } from '../../index';
import { validate } from '../../middleware/validate';
import { authenticate, requirePermission, AuthRequest } from '../../middleware/auth';
import { generateDocNo } from '../../services/serial.service';
import { canTransitionReceipt } from '../../services/state-machine';
import { updateInventoryOnStockIn } from '../../services/fifo.service';
import { Decimal } from '@prisma/client/runtime/library';
import { paginate } from '../../utils/formatters';

const router = Router();
router.use(authenticate);

// GET /api/receipts
router.get('/', requirePermission('STOCK_IN_EXECUTE'), async (req: AuthRequest, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const status = req.query.status as string;
    const { skip, take } = paginate(page, limit);

    const where: any = {};
    if (status) where.status = status;

    const [items, total] = await Promise.all([
      prisma.goodsReceipt.findMany({
        where, skip, take,
        include: {
          purchase_order: { select: { id: true, po_no: true, vendor: { select: { id: true, name: true } } } },
          items: true,
        },
        orderBy: { created_at: 'desc' },
      }),
      prisma.goodsReceipt.count({ where }),
    ]);

    res.json({ items, total, page, limit });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/receipts
router.post(
  '/',
  requirePermission('STOCK_IN_EXECUTE'),
  validate([body('items').isArray({ min: 1 })]),
  async (req: AuthRequest, res: Response) => {
    try {
      const { purchase_order_id, items, note } = req.body;
      const grNo = await generateDocNo('GR');

      const receipt = await prisma.goodsReceipt.create({
        data: {
          gr_no: grNo,
          purchase_order_id,
          received_by: req.user!.id,
          received_at: new Date(),
          note,
          items: {
            create: items.map((item: any) => ({
              item_id: item.item_id,
              received_qty: item.received_qty,
              expected_qty: item.expected_qty || 0,
              unit_price: item.unit_price || 0,
              location_id: item.location_id,
            })),
          },
        },
        include: { items: true },
      });

      res.status(201).json(receipt);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },
);

// PUT /api/receipts/:id/confirm — 검수 확인 (FIFO lot 생성)
router.put('/:id/confirm', requirePermission('STOCK_IN_EXECUTE'), async (req: AuthRequest, res: Response) => {
  try {
    const receipt = await prisma.goodsReceipt.findUnique({
      where: { id: req.params.id },
      include: { items: true },
    });
    if (!receipt) return res.status(404).json({ error: '입하를 찾을 수 없습니다.' });

    if (receipt.status !== 'PENDING') {
      return res.status(400).json({ error: '대기 상태의 입하만 확인할 수 있습니다.' });
    }

    const confirmed_items = req.body?.confirmed_items || req.body?.items || [];
    let diffCount = 0;

    for (const stockInItem of receipt.items) {
      const confirmed = confirmed_items?.find((c: any) => c.item_id === stockInItem.item_id);
      const confirmedQty = confirmed?.confirmed_qty ?? stockInItem.received_qty;
      const diffQty = confirmedQty - stockInItem.expected_qty;

      if (diffQty !== 0) diffCount++;

      // Update stock in item
      await prisma.stockInItem.update({
        where: { id: stockInItem.id },
        data: {
          confirmed_qty: confirmedQty,
          diff_qty: diffQty,
          diff_note: confirmed?.diff_note,
          confirmed_at: new Date(),
          confirmed_by: req.user!.id,
        },
      });

      // Create inventory lot (FIFO)
      const locationId = stockInItem.location_id || 'WH-MAIN';
      await prisma.inventoryLot.create({
        data: {
          stock_in_item_id: stockInItem.id,
          goods_receipt_id: receipt.id,
          item_id: stockInItem.item_id,
          location_id: locationId,
          vendor_id: receipt.purchase_order_id
            ? (await prisma.purchaseOrder.findUnique({ where: { id: receipt.purchase_order_id } }))?.vendor_id
            : null,
          received_at: receipt.received_at,
          unit_cost: stockInItem.unit_price,
          received_qty: confirmedQty,
          remaining_qty: confirmedQty,
        },
      });

      // Update inventory
      await updateInventoryOnStockIn(
        stockInItem.item_id,
        locationId,
        confirmedQty,
        new Decimal(stockInItem.unit_price),
      );

      // Create follow-up for missing qty
      if (diffQty < 0) {
        await prisma.pendingReceiptFollowUp.create({
          data: {
            goods_receipt_id: receipt.id,
            purchase_order_id: receipt.purchase_order_id,
            item_id: stockInItem.item_id,
            missing_qty: Math.abs(diffQty),
          },
        });
      }
    }

    // Update receipt — determine status from actual diff count
    const newStatus = diffCount > 0 ? 'DIFF_CONFIRMED' : 'CONFIRMED';
    await prisma.goodsReceipt.update({
      where: { id: req.params.id },
      data: {
        status: newStatus as any,
        confirmed_at: new Date(),
        confirmed_by: req.user!.id,
        diff_count: diffCount,
      },
    });

    res.json({ message: '검수가 완료되었습니다.', diff_count: diffCount });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/receipts/follow-ups
router.get('/follow-ups', requirePermission('STOCK_IN_EXECUTE'), async (req: AuthRequest, res: Response) => {
  try {
    const followUps = await prisma.pendingReceiptFollowUp.findMany({
      where: { status: 'OPEN' },
      orderBy: { created_at: 'desc' },
    });
    res.json(followUps);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /api/receipts/follow-ups/:id
router.put('/follow-ups/:id', requirePermission('STOCK_IN_EXECUTE'), async (req: AuthRequest, res: Response) => {
  try {
    const { status, note } = req.body;
    const followUp = await prisma.pendingReceiptFollowUp.update({
      where: { id: req.params.id },
      data: {
        status,
        note,
        resolved_at: status === 'RESOLVED' ? new Date() : undefined,
        resolved_by: status === 'RESOLVED' ? req.user!.id : undefined,
      },
    });
    res.json(followUp);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
