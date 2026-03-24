import { Router, Response } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../../index';
import { authenticate, requirePermission, AuthRequest } from '../../middleware/auth';
import { paginate } from '../../utils/formatters';

const router = Router();
router.use(authenticate);

// GET /api/inventory
router.get('/', requirePermission('INVENTORY_VIEW'), async (req: AuthRequest, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 50;
    const location_id = req.query.location_id as string;
    const search = req.query.search as string;
    const { skip, take } = paginate(page, limit);

    // Prisma ORM으로 조회 (Item relation 활용)
    const where: Prisma.InventoryWhereInput = {
      item: { is_active: true, deleted_at: null },
    };

    if (location_id) where.location_id = location_id;

    if (search) {
      where.item = {
        ...where.item as object,
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { item_code: { contains: search, mode: 'insensitive' } },
        ],
      };
    }

    const [items, total] = await Promise.all([
      prisma.inventory.findMany({
        where,
        skip,
        take,
        include: {
          item: {
            select: {
              id: true, item_code: true, name: true, uom: true, category: true,
            },
          },
        },
        orderBy: { item: { item_code: 'asc' } },
      }),
      prisma.inventory.count({ where }),
    ]);

    // Flatten for easier client consumption
    const result = items.map((inv) => ({
      id: inv.id,
      item_id: inv.item_id,
      location_id: inv.location_id,
      on_hand_qty: inv.on_hand_qty,
      avg_unit_cost: inv.avg_unit_cost,
      item_code: inv.item.item_code,
      item_name: inv.item.name,
      uom: inv.item.uom,
      category: inv.item.category,
    }));

    res.json({ items: result, total, page, limit });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/inventory/locations
router.get('/locations', async (_req: AuthRequest, res: Response) => {
  try {
    const locations = await prisma.inventoryLocation.findMany({
      where: { is_active: true },
      orderBy: { code: 'asc' },
    });
    res.json(locations);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/inventory/low-stock
router.get('/low-stock', requirePermission('INVENTORY_VIEW'), async (_req: AuthRequest, res: Response) => {
  try {
    const result = await prisma.$queryRaw`
      SELECT
        inv.item_id, inv.location_id, inv.on_hand_qty,
        i.item_code, i.name AS item_name, i.uom, i.reorder_days_threshold,
        da.days_remaining, da.daily_usage_avg
      FROM "Inventory" inv
      JOIN "Item" i ON i.id = inv.item_id
      LEFT JOIN "DepletionAlert" da ON da.item_id = i.id AND da.is_active = true
      WHERE i.is_active = true
        AND da.days_remaining IS NOT NULL
        AND da.days_remaining <= i.reorder_days_threshold
      ORDER BY da.days_remaining ASC
    `;

    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
