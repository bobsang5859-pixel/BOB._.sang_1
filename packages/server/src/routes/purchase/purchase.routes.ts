import { Router, Response } from 'express';
import { body } from 'express-validator';
import { prisma } from '../../index';
import { validate } from '../../middleware/validate';
import { authenticate, requirePermission, AuthRequest } from '../../middleware/auth';
import { generateDocNo } from '../../services/serial.service';
import { canTransitionPO } from '../../services/state-machine';
import { paginate } from '../../utils/formatters';

const router = Router();
router.use(authenticate);

// GET /api/purchase-orders
router.get('/', requirePermission('PO_CREATE'), async (req: AuthRequest, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const status = req.query.status as string;
    const { skip, take } = paginate(page, limit);

    const where: any = {};
    if (status) where.status = status;

    const [items, total] = await Promise.all([
      prisma.purchaseOrder.findMany({
        where, skip, take,
        include: {
          vendor: { select: { id: true, name: true } },
          items: { include: { purchase_order: false } },
          _count: { select: { receipts: true } },
        },
        orderBy: { created_at: 'desc' },
      }),
      prisma.purchaseOrder.count({ where }),
    ]);

    res.json({ items, total, page, limit });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/purchase-orders/:id
router.get('/:id', requirePermission('PO_CREATE'), async (req: AuthRequest, res: Response) => {
  try {
    const po = await prisma.purchaseOrder.findUnique({
      where: { id: req.params.id },
      include: {
        vendor: true,
        items: true,
        sources: { include: { ward_request: { select: { id: true, request_no: true } } } },
        receipts: { select: { id: true, gr_no: true, status: true } },
      },
    });
    if (!po) return res.status(404).json({ error: '발주서를 찾을 수 없습니다.' });
    res.json(po);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/purchase-orders
router.post(
  '/',
  requirePermission('PO_CREATE'),
  validate([body('vendor_id').isUUID(), body('items').isArray({ min: 1 })]),
  async (req: AuthRequest, res: Response) => {
    try {
      const { vendor_id, items, note, ward_request_ids } = req.body;
      const poNo = await generateDocNo('PO');

      const totalAmount = items.reduce(
        (sum: number, item: any) => sum + (item.ordered_qty || 0) * (item.unit_price || 0),
        0,
      );

      const po = await prisma.purchaseOrder.create({
        data: {
          po_no: poNo,
          vendor_id,
          created_by: req.user!.id,
          total_amount: totalAmount,
          note,
          items: {
            create: items.map((item: any) => ({
              item_id: item.item_id,
              ordered_qty: item.ordered_qty,
              unit_price: item.unit_price || 0,
              line_amount: (item.ordered_qty || 0) * (item.unit_price || 0),
            })),
          },
          sources: ward_request_ids
            ? { create: ward_request_ids.map((id: string) => ({ ward_request_id: id })) }
            : undefined,
        },
        include: { items: true },
      });

      res.status(201).json(po);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },
);

// PUT /api/purchase-orders/:id
router.put('/:id', requirePermission('PO_CREATE'), async (req: AuthRequest, res: Response) => {
  try {
    const existing = await prisma.purchaseOrder.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ error: '발주서를 찾을 수 없습니다.' });
    if (existing.status !== 'DRAFT') {
      return res.status(400).json({ error: '초안 상태에서만 수정할 수 있습니다.' });
    }

    const po = await prisma.purchaseOrder.update({
      where: { id: req.params.id },
      data: req.body,
    });
    res.json(po);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/purchase-orders/:id/send
router.post('/:id/send', requirePermission('PO_SEND'), async (req: AuthRequest, res: Response) => {
  try {
    const po = await prisma.purchaseOrder.findUnique({ where: { id: req.params.id } });
    if (!po) return res.status(404).json({ error: '발주서를 찾을 수 없습니다.' });
    if (!canTransitionPO(po.status, 'SENT')) {
      return res.status(400).json({ error: '발송할 수 없는 상태입니다.' });
    }

    const updated = await prisma.purchaseOrder.update({
      where: { id: req.params.id },
      data: { status: 'SENT', ordered_at: new Date() },
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/purchase-orders/:id
router.delete('/:id', requirePermission('PO_CREATE'), async (req: AuthRequest, res: Response) => {
  try {
    const po = await prisma.purchaseOrder.findUnique({ where: { id: req.params.id } });
    if (!po) return res.status(404).json({ error: '발주서를 찾을 수 없습니다.' });
    if (po.status !== 'DRAFT') {
      return res.status(400).json({ error: '초안 상태에서만 삭제할 수 있습니다.' });
    }

    await prisma.purchaseOrderItem.deleteMany({ where: { purchase_order_id: req.params.id } });
    await prisma.purchaseOrderSource.deleteMany({ where: { po_id: req.params.id } });
    await prisma.purchaseOrder.delete({ where: { id: req.params.id } });

    res.json({ message: '발주서가 삭제되었습니다.' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
