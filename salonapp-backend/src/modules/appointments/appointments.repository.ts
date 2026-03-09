import { db } from '../../db/database';
import { AppointmentTable } from '../../db/types';

export async function createAppointment(data: AppointmentTable): Promise<AppointmentTable> {
  await db.insertInto('appointments').values(data).execute();
  return data;
}

export async function findAppointmentsByDate(date: string): Promise<AppointmentTable[]> {
  return db
    .selectFrom('appointments')
    .selectAll()
    .where('appointment_date', '=', date)
    .orderBy('appointment_time', 'asc')
    .execute();
}

export async function findAppointmentsByClientId(clientId: string): Promise<AppointmentTable[]> {
  return db
    .selectFrom('appointments')
    .selectAll()
    .where('client_id', '=', clientId)
    .orderBy('appointment_date', 'desc')
    .execute();
}

export async function listAppointments(params: {
  date?: string;
  client_id?: string;
}): Promise<AppointmentTable[]> {
  let query = db.selectFrom('appointments').selectAll();

  if (params.date) {
    query = query.where('appointment_date', '=', params.date);
  }
  if (params.client_id) {
    query = query.where('client_id', '=', params.client_id);
  }

  return query.orderBy('appointment_date', 'asc').orderBy('appointment_time', 'asc').execute();
}
