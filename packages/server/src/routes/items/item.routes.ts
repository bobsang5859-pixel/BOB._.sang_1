import { Router, Response } from 'express';
import { body, query } from 'express-validator';
import multer from 'multer';
import path from 'path';
import { prisma } from '../../index';
import { validate } from '../../middleware/validate';
import { authenticate, requirePermission, AuthRequest } from '../../middleware/auth';
import { paginate } from '../../utils/formatters';
import { sanitizeFilename } from '../../utils/sanitize';

const router = Router();
router.use(authenticate);

const UPLOAD_DIR = path.join(__dirname, '..', '..', '..', 'uploads', 'items');

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (_req, file, cb) => {
      const safe = sanitizeFilename(file.originalname);
      cb(null, `${Date.now()}-${safe}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    // 이미지/엑셀 파일만 허용
    const allowed = /\.(jpg|jpeg|png|gif|webp|xlsx|xls)$/i;
    if (allowed.test(file.originalname)) {
      cb(null, true);
    } else {
      cb(new Error('허용되지 않는 파일 형식입니다.'));
    }
  },
});

// GET /api/items
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const search = req.query.search as string;
    const category = req.query.category as string;
    const stats_bucket = req.query.stats_bucket as string;
    const { skip, take } = paginate(page, limit);

    const where: any = { deleted_at: null, is_active: true };
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { item_code: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (category) where.category = category;
    if (stats_bucket) where.stats_bucket = stats_bucket;

    const [items, total] = await Promise.all([
      prisma.item.findMany({
        where, skip, take,
        include: { vendors: { include: { vendor: { select: { id: true, name: true } } } } },
        orderBy: { item_code: 'asc' },
      }),
      prisma.item.count({ where }),
    ]);

    res.json({ items, total, page, limit });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/items/export — /:id 보다 먼저 선언
router.get('/export', requirePermission('INVENTORY_VIEW'), async (_req: AuthRequest, res: Response) => {
  try {
    const XLSX = require('xlsx');
    const items = await prisma.item.findMany({ where: { deleted_at: null }, orderBy: { item_code: 'asc' } });
    const ws = XLSX.utils.json_to_sheet(items);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '품목');
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=items.xlsx');
    res.send(buffer);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/items/import — /:id 보다 먼저 선언
router.post('/import', requirePermission('MASTER_WRITE'), upload.single('file'), async (req: AuthRequest, res: Response) => {
  try {
    if (!req.file) return res.status(400).json({ error: '엑셀 파일이 필요합니다.' });
    const XLSX = require('xlsx');
    const workbook = XLSX.readFile(req.file.path);
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const data: any[] = XLSX.utils.sheet_to_json(sheet);

    let created = 0;
    for (const row of data) {
      if (!row.item_code || !row.name || !row.category) continue;
      try {
        await prisma.item.create({
          data: {
            item_code: String(row.item_code),
            name: String(row.name),
            category: row.category,
            uom: row.uom || 'EA',
            pack_size: row.pack_size || 1,
          },
        });
        created++;
      } catch { /* Skip duplicates */ }
    }
    res.json({ message: `${created}개 품목이 등록되었습니다.`, created });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/items/:id
router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const item = await prisma.item.findUnique({
      where: { id: req.params.id },
      include: {
        vendors: { include: { vendor: true } },
        price_history: { orderBy: { effective_from: 'desc' }, take: 10 },
        inventory: true,
      },
    });
    if (!item) return res.status(404).json({ error: '품목을 찾을 수 없습니다.' });
    res.json(item);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/items
router.post(
  '/',
  requirePermission('MASTER_WRITE'),
  validate([
    body('item_code').isString().notEmpty(),
    body('name').isString().notEmpty(),
    body('category').isString().notEmpty(),
  ]),
  async (req: AuthRequest, res: Response) => {
    try {
      const item = await prisma.item.create({ data: req.body });
      res.status(201).json(item);
    } catch (error: any) {
      if (error.code === 'P2002') {
        return res.status(409).json({ error: '이미 존재하는 품목코드입니다.' });
      }
      res.status(500).json({ error: error.message });
    }
  },
);

// PUT /api/items/:id
router.put('/:id', requirePermission('MASTER_WRITE'), async (req: AuthRequest, res: Response) => {
  try {
    const item = await prisma.item.update({ where: { id: req.params.id }, data: req.body });
    res.json(item);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/items/:id (soft delete)
router.delete('/:id', requirePermission('MASTER_WRITE'), async (req: AuthRequest, res: Response) => {
  try {
    await prisma.item.update({
      where: { id: req.params.id },
      data: { deleted_at: new Date(), is_active: false },
    });
    res.json({ message: '품목이 삭제되었습니다.' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/items/:id/image
router.post(
  '/:id/image',
  requirePermission('MASTER_WRITE'),
  upload.single('image'),
  async (req: AuthRequest, res: Response) => {
    try {
      if (!req.file) return res.status(400).json({ error: '이미지 파일이 필요합니다.' });
      const imageUrl = `/uploads/items/${req.file.filename}`;
      await prisma.item.update({ where: { id: req.params.id }, data: { image_url: imageUrl } });
      res.json({ image_url: imageUrl });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },
);

// GET /api/items/:id/prices
router.get('/:id/prices', async (req: AuthRequest, res: Response) => {
  try {
    const prices = await prisma.priceHistory.findMany({
      where: { item_id: req.params.id },
      include: { vendor: { select: { id: true, name: true } } },
      orderBy: { effective_from: 'desc' },
    });
    res.json(prices);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/items/:id/prices
router.post(
  '/:id/prices',
  requirePermission('MASTER_WRITE'),
  validate([
    body('vendor_id').isUUID(),
    body('price').isNumeric(),
    body('effective_from').isISO8601(),
  ]),
  async (req: AuthRequest, res: Response) => {
    try {
      const { vendor_id, price, effective_from, effective_to, source } = req.body;
      const priceRecord = await prisma.priceHistory.create({
        data: {
          item_id: req.params.id,
          vendor_id, price,
          effective_from: new Date(effective_from),
          effective_to: effective_to ? new Date(effective_to) : null,
          source: source || 'MANUAL',
        },
      });
      res.status(201).json(priceRecord);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },
);

// GET /api/items/:id/vendors
router.get('/:id/vendors', async (req: AuthRequest, res: Response) => {
  try {
    const maps = await prisma.itemVendorMap.findMany({
      where: { item_id: req.params.id },
      include: { vendor: true },
      orderBy: { priority: 'asc' },
    });
    res.json(maps);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
