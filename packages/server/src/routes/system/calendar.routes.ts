import { Router, Response } from 'express';
import { body } from 'express-validator';
import { prisma } from '../../index';
import { validate } from '../../middleware/validate';
import { authenticate, AuthRequest } from '../../middleware/auth';

const router = Router();
router.use(authenticate);

// GET /api/dept-calendar
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const department_id = req.query.department_id as string;
    const year = parseInt(req.query.year as string) || new Date().getFullYear();
    const month = parseInt(req.query.month as string) || new Date().getMonth() + 1;

    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0, 23, 59, 59);

    const where: any = {
      event_date: { gte: startDate, lte: endDate },
    };
    if (department_id) where.department_id = department_id;

    const events = await prisma.deptCalendarEvent.findMany({
      where,
      orderBy: { event_date: 'asc' },
    });

    res.json(events);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/dept-calendar
router.post(
  '/',
  validate([
    body('department_id').isString().notEmpty(),
    body('title').isString().notEmpty(),
    body('event_date').isISO8601(),
  ]),
  async (req: AuthRequest, res: Response) => {
    try {
      const event = await prisma.deptCalendarEvent.create({
        data: {
          ...req.body,
          event_date: new Date(req.body.event_date),
          end_date: req.body.end_date ? new Date(req.body.end_date) : null,
          created_by: req.user!.id,
        },
      });
      res.status(201).json(event);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },
);

// PUT /api/dept-calendar/:id
router.put('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const event = await prisma.deptCalendarEvent.update({
      where: { id: req.params.id },
      data: {
        ...req.body,
        ...(req.body.event_date && { event_date: new Date(req.body.event_date) }),
        ...(req.body.end_date && { end_date: new Date(req.body.end_date) }),
      },
    });
    res.json(event);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/dept-calendar/:id
router.delete('/:id', async (req: AuthRequest, res: Response) => {
  try {
    await prisma.deptCalendarEvent.delete({ where: { id: req.params.id } });
    res.json({ message: '일정이 삭제되었습니다.' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
