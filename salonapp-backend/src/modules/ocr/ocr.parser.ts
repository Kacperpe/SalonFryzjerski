import { z } from 'zod';
import { OcrParseError } from '../../utils/errors';

export const ConfidenceSchema = z.object({
  date: z.number().min(0).max(1).default(0.5),
  time: z.number().min(0).max(1).default(0.5),
  client_name: z.number().min(0).max(1).default(0.5),
  phone: z.number().min(0).max(1).default(0.5),
  service: z.number().min(0).max(1).default(0.5),
});

const DefaultConfidence = ConfidenceSchema.parse({});

export const AppointmentSchema = z.object({
  date: z.string().nullable(),
  time: z.string().nullable(),
  client_name: z.string().nullable(),
  phone: z.string().nullable(),
  service: z.string().nullable(),
  notes: z.string().nullable().optional().default(null),
  confidence: ConfidenceSchema.optional().default(DefaultConfidence),
});

export const OcrResponseSchema = z.object({
  appointments: z.array(AppointmentSchema),
  calendar_date_context: z.string().optional().nullable(),
  total_entries_found: z.number().optional(),
});

export type RawAppointment = z.infer<typeof AppointmentSchema>;

export interface ParsedAppointment extends RawAppointment {
  overall_confidence: number;
}

/**
 * Weighted confidence formula:
 *   phone × 0.30 + date × 0.25 + time × 0.25 + client_name × 0.20
 */
export function calculateOverallConfidence(conf: z.infer<typeof ConfidenceSchema>): number {
  return (
    conf.phone * 0.3 +
    conf.date * 0.25 +
    conf.time * 0.25 +
    conf.client_name * 0.2
  );
}

/**
 * Parse the raw AI text response into an array of ParsedAppointment.
 * Handles JSON wrapped in markdown code fences.
 */
export function parseOcrResponse(rawResponse: string): ParsedAppointment[] {
  // Strip markdown code fences if present
  let cleaned = rawResponse.trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    throw new OcrParseError(
      'Nie udało się sparsować odpowiedzi AI',
      rawResponse
    );
  }

  const validated = OcrResponseSchema.safeParse(parsed);
  if (!validated.success) {
    throw new OcrParseError(
      `Błąd walidacji odpowiedzi AI: ${validated.error.message}`,
      rawResponse
    );
  }

  return validated.data.appointments.map((appt) => ({
    ...appt,
    overall_confidence: calculateOverallConfidence(appt.confidence),
  }));
}
