import { Router, Request, Response, NextFunction } from 'express';
import { uploadMiddleware } from '../middleware/upload';
import { extractAppointmentsFromImage } from '../modules/ocr/ocr.service';
import { confirmAppointments } from '../modules/appointments/appointments.service';
import { findOrSuggestClient } from '../modules/clients/clients.service';
import { normalizePhone } from '../utils/phone.utils';
import { ValidationError } from '../utils/errors';
import { z } from 'zod';

const router = Router();

// POST /api/upload
router.post(
  '/',
  uploadMiddleware.single('image'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.file) {
        throw new ValidationError('Brak pliku. Wyślij plik w polu "image".');
      }

      const ts = () => new Date().toISOString();
      console.log(`[${ts()}] Processing upload: ${req.file.path}`);

      const ocrResult = await extractAppointmentsFromImage(req.file.path);

      // Enrich appointments with client matching info
      const enriched = await Promise.all(
        ocrResult.appointments.map(async (appt, idx) => {
          const normalizedPhone = appt.phone ? normalizePhone(appt.phone) : null;
          const match = await findOrSuggestClient(appt.client_name, normalizedPhone);

          return {
            ...appt,
            matched_client: match
              ? {
                  id: match.client.id,
                  first_name: match.client.first_name,
                  last_name: match.client.last_name,
                  phone: match.client.phone,
                  match_type: match.match_type ?? 'unknown',
                }
              : null,
          };
        })
      );

      res.status(200).json({
        job_id: ocrResult.job_id,
        appointments: enriched,
        total_found: ocrResult.total_found,
        needs_review: ocrResult.needs_review,
      });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/upload/confirm
const ConfirmBodySchema = z.object({
  job_id: z.string(),
  appointments: z.array(
    z.object({
      date: z.string().nullable().optional(),
      time: z.string().nullable().optional(),
      client_name: z.string().nullable().optional(),
      phone: z.string().nullable().optional(),
      service: z.string().nullable().optional(),
      notes: z.string().nullable().optional(),
      client_id: z.string().nullable().optional(),
      create_new_client: z.boolean().optional(),
    })
  ),
});

router.post(
  '/confirm',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = ConfirmBodySchema.safeParse(req.body);
      if (!parsed.success) {
        throw new ValidationError(`Nieprawidłowe dane: ${parsed.error.message}`);
      }

      const result = await confirmAppointments(
        parsed.data.appointments.map((a) => ({
          date: a.date ?? null,
          time: a.time ?? null,
          client_name: a.client_name ?? null,
          phone: a.phone ?? null,
          service: a.service ?? null,
          notes: a.notes ?? null,
          client_id: a.client_id ?? null,
          create_new_client: a.create_new_client ?? false,
        }))
      );

      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

export default router;
