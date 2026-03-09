import { Router, Request, Response, NextFunction } from 'express';
import { getAppointments } from '../modules/appointments/appointments.service';

const router = Router();

// GET /api/appointments?date=YYYY-MM-DD&client_id=uuid
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const date = typeof req.query.date === 'string' ? req.query.date : undefined;
    const client_id = typeof req.query.client_id === 'string' ? req.query.client_id : undefined;

    const appointments = await getAppointments({ date, client_id });
    res.json(appointments);
  } catch (err) {
    next(err);
  }
});

export default router;
