import { v4 as uuidv4 } from 'uuid';
import { createAppointment, listAppointments } from './appointments.repository';
import { findOrSuggestClient, createClient } from '../clients/clients.service';
import { normalizePhone } from '../../utils/phone.utils';
import { AppointmentTable } from '../../db/types';

export interface ConfirmAppointmentInput {
  date: string | null;
  time: string | null;
  client_name: string | null;
  phone: string | null;
  service?: string | null;
  notes?: string | null;
  client_id?: string | null;
  create_new_client?: boolean;
  raw_text?: string;
  ai_confidence?: number;
}

export interface ConfirmResult {
  saved: number;
  new_clients_created: number;
  existing_clients_matched: number;
  appointment_ids: string[];
}

export async function confirmAppointments(
  appointments: ConfirmAppointmentInput[]
): Promise<ConfirmResult> {
  const now = new Date().toISOString();
  let newClientsCreated = 0;
  let existingClientsMatched = 0;
  const appointmentIds: string[] = [];

  for (const appt of appointments) {
    let clientId: string | null = appt.client_id ?? null;

    if (!clientId) {
      if (appt.create_new_client) {
        // Explicitly create new client
        const nameParts = appt.client_name?.split(' ') ?? [];
        const newClient = await createClient({
          first_name: nameParts[0] ?? 'Nieznana',
          last_name: nameParts[1] ?? undefined,
          phone: appt.phone ?? undefined,
        });
        clientId = newClient.id;
        newClientsCreated++;
      } else {
        // Try to find existing client
        const normalizedPhone = appt.phone ? normalizePhone(appt.phone) : null;
        const match = await findOrSuggestClient(appt.client_name, normalizedPhone);
        if (match) {
          clientId = match.client.id;
          existingClientsMatched++;
        } else if (appt.client_name) {
          // Auto-create if no match found
          const nameParts = appt.client_name.split(' ');
          const newClient = await createClient({
            first_name: nameParts[0] ?? 'Nieznana',
            last_name: nameParts[1] ?? undefined,
            phone: appt.phone ?? undefined,
          });
          clientId = newClient.id;
          newClientsCreated++;
        }
      }
    } else {
      existingClientsMatched++;
    }

    const appointmentRecord: AppointmentTable = {
      id: uuidv4(),
      client_id: clientId,
      appointment_date: appt.date ?? null,
      appointment_time: appt.time ?? null,
      service: appt.service ?? null,
      price: null,
      status: 'planned',
      notes: appt.notes ?? null,
      raw_text: appt.raw_text ?? null,
      ai_confidence: appt.ai_confidence ?? null,
      source: 'ocr',
      created_at: now,
      updated_at: now,
    };

    await createAppointment(appointmentRecord);
    appointmentIds.push(appointmentRecord.id);
  }

  return {
    saved: appointments.length,
    new_clients_created: newClientsCreated,
    existing_clients_matched: existingClientsMatched,
    appointment_ids: appointmentIds,
  };
}

export async function getAppointments(params: { date?: string; client_id?: string }) {
  return listAppointments(params);
}
