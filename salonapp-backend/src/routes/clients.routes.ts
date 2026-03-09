import { Router, Request, Response, NextFunction } from 'express';
import {
  getClients,
  getClientById,
  createClient,
  updateClient,
} from '../modules/clients/clients.service';
import { findAppointmentsByClientId } from '../modules/appointments/appointments.repository';
import { ValidationError } from '../utils/errors';
import { z } from 'zod';

const router = Router();

const CreateClientSchema = z.object({
  first_name: z.string().min(1),
  last_name: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().email().optional(),
  notes: z.string().optional(),
});

const UpdateClientSchema = CreateClientSchema.partial();

// GET /api/clients?search=...
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const clients = await getClients(search);
    res.json(clients);
  } catch (err) {
    next(err);
  }
});

// GET /api/clients/:id
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const client = await getClientById(req.params.id);
    if (!client) {
      res.status(404).json({ error: { type: 'NotFound', message: 'Klientka nie znaleziona' } });
      return;
    }
    const appointments = await findAppointmentsByClientId(req.params.id);
    res.json({ ...client, appointments });
  } catch (err) {
    next(err);
  }
});

// POST /api/clients
router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = CreateClientSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError(`Nieprawidłowe dane: ${parsed.error.message}`);
    }
    const client = await createClient(parsed.data);
    res.status(201).json(client);
  } catch (err) {
    next(err);
  }
});

// PUT /api/clients/:id
router.put('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = UpdateClientSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError(`Nieprawidłowe dane: ${parsed.error.message}`);
    }
    const client = await updateClient(req.params.id, parsed.data);
    if (!client) {
      res.status(404).json({ error: { type: 'NotFound', message: 'Klientka nie znaleziona' } });
      return;
    }
    res.json(client);
  } catch (err) {
    next(err);
  }
});

export default router;
