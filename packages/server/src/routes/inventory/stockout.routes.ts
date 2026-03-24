import { Router, Response } from 'express';
import { body } from 'express-validator';
import { prisma } from '../../index';
import { validate } from '../../middleware/validate';
import { authenticate, requirePermission, AuthRequest } from '../../middleware/auth';
import { generateDocNo } from '../../services/serial.service';
import { allocateFIFO, commitFIFOAllocations, updateInventoryOnStockOut } from '../../services/fifo.service';
import { canTransitionStockOut } from '../../services/state-machine';
import { paginate } from '../../utils/formatters';

const router = Router();
router.use(authenticate);

// GET /api/stock-out/workboard
router.get('/workboard', requirePermission('STOCK_OUT_EXECUTE'), async (req: AuthRequest, res: Response) => {
  try {
    // Approved requests not yet fully issued
    const requests = await prisma.wardRequest.findMany({
      where: {
        status: { in: ['APPROVED', 'PARTIAL_APPROVED'] },
      },
      include: {
        department: { select: { id: true, name: true } },
        items: true,
        stock_outs: { select: { id: true } },
      },
      orderBy: [{ is_emergency: 'desc' }, { submitted_at: 'asc' }],
    });

    res.json(requests);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/stock-out/queue
router.get('/queue', async (req: AuthRequest, res: Response) => {
  try {
    const department_id = req.query.department_id as string || req.user!.department_id;
    const stockOuts = await prisma.stockOut.findMany({
      where: { department_id, status: 'RECEIPT_PENDING' },
      include: { items: true },
      orderBy: { issued_at: 'desc' },
    });
    res.json(stockOuts);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/stock-out — 불출 (FIFO 할당)
router.post(
  '/',
  requirePermission('STOCK_OUT_EXECUTE'),
  validate([
    body('department_id').isString().notEmpty(),
    body('items').isArray({ min: 1 }),
  ]),
  async (req: AuthRequest, res: Response) => {
    try {
      const { department_id, ward_request_id, items, note } = req.body;
      const soNo = await generateDocNo('SO');

      const stockOut = await prisma.$transaction(async (tx) => {
        const so = await tx.stockOut.create({
          data: {
            so_no: soNo,
            department_id,
            ward_request_id,
            issued_by: req.user!.id,
            issued_at: new Date(),
            note,
          },
        });

        for (const item of items) {
          const locationId = item.location_id || 'WH-MAIN';

          // FIFO allocation (tx 전달하여 트랜잭션 내에서 실행)
          const allocations = await allocateFIFO(item.item_id, locationId, item.issued_qty, tx);

          // Create stock out item
          const soItem = await tx.stockOutItem.create({
            data: {
              stock_out_id: so.id,
              item_id: item.item_id,
              issued_qty: item.issued_qty,
              location_id: locationId,
            },
          });

          // Commit FIFO allocations (tx 전달)
          await commitFIFOAllocations(so.id, soItem.id, allocations, tx);

          // Update inventory (tx 전달)
          await updateInventoryOnStockOut(item.item_id, locationId, item.issued_qty, tx);
        }

        return so;
      });

      const result = await prisma.stockOut.findUnique({
        where: { id: stockOut.id },
        include: { items: true, lot_allocations: true },
      });

      res.status(201).json(result);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  },
);

// POST /api/stock-out/:id/confirm-receipt-batch
router.post('/:id/confirm-receipt-batch', async (req: AuthRequest, res: Response) => {
  try {
    const stockOut = await prisma.stockOut.findUnique({
      where: { id: req.params.id },
      include: { items: true },
    });
    if (!stockOut) return res.status(404).json({ error: '불출을 찾을 수 없습니다.' });
    if (!canTransitionStockOut(stockOut.status, 'RECEIPT_CONFIRMED')) {
      return res.status(400).json({ error: '수령확인할 수 없는 상태입니다.' });
    }

    const { items: confirmedItems } = req.body;
    let diffCount = 0;

    for (const soItem of stockOut.items) {
      const confirmed = confirmedItems?.find((c: any) => c.item_id === soItem.item_id);
      const receivedQty = confirmed?.received_qty ?? soItem.issued_qty;

      if (receivedQty !== soItem.issued_qty) diffCount++;

      await prisma.stockOutItem.update({
        where: { id: soItem.id },
        data: {
          received_qty: receivedQty,
          receipt_note: confirmed?.receipt_note,
          receipt_confirmed_at: new Date(),
          receipt_confirmed_by: req.user!.id,
        },
      });

      // Create follow-up for differences
      if (receivedQty !== soItem.issued_qty) {
        const diff = receivedQty - soItem.issued_qty;
        await prisma.stockOutFollowUp.create({
          data: {
            stock_out_id: stockOut.id,
            department_id: stockOut.department_id,
            item_id: soItem.item_id,
            action_type: diff > 0 ? 'COLLECT_BACK' : 'ISSUE_ADD',
            diff_qty: Math.abs(diff),
            created_by: req.user!.id,
          },
        });
      }
    }

    const newStatus = diffCount > 0 ? 'RECEIPT_DIFF' : 'RECEIPT_CONFIRMED';
    await prisma.stockOut.update({
      where: { id: req.params.id },
      data: {
        status: newStatus as any,
        receipt_confirmed_at: new Date(),
        receipt_confirmed_by: req.user!.id,
        receipt_diff_count: diffCount,
      },
    });

    res.json({ message: '수령확인이 완료되었습니다.', diff_count: diffCount });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/stock-out/follow-ups
router.get('/follow-ups', requirePermission('STOCK_OUT_EXECUTE'), async (_req: AuthRequest, res: Response) => {
  try {
    const followUps = await prisma.stockOutFollowUp.findMany({
      where: { status: 'OPEN' },
      orderBy: { created_at: 'desc' },
    });
    res.json(followUps);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /api/stock-out/follow-ups/:id
router.put('/follow-ups/:id', requirePermission('STOCK_OUT_EXECUTE'), async (req: AuthRequest, res: Response) => {
  try {
    const { status, note } = req.body;
    const followUp = await prisma.stockOutFollowUp.update({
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
