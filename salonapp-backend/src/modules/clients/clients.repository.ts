import { db } from '../../db/database';
import { ClientTable } from '../../db/types';

export async function findClientById(id: string): Promise<ClientTable | undefined> {
  return db.selectFrom('clients').selectAll().where('id', '=', id).executeTakeFirst();
}

export async function findClientByPhone(phone: string): Promise<ClientTable | undefined> {
  return db.selectFrom('clients').selectAll().where('phone', '=', phone).executeTakeFirst();
}

export async function searchClientsByName(name: string): Promise<ClientTable[]> {
  return db
    .selectFrom('clients')
    .selectAll()
    .where((eb) =>
      eb.or([
        eb('first_name', 'like', `%${name}%`),
        eb('last_name', 'like', `%${name}%`),
      ])
    )
    .execute();
}

export async function listClients(search?: string): Promise<ClientTable[]> {
  if (search) {
    return db
      .selectFrom('clients')
      .selectAll()
      .where((eb) =>
        eb.or([
          eb('first_name', 'like', `%${search}%`),
          eb('last_name', 'like', `%${search}%`),
          eb('phone', 'like', `%${search}%`),
        ])
      )
      .orderBy('first_name', 'asc')
      .execute();
  }
  return db.selectFrom('clients').selectAll().orderBy('first_name', 'asc').execute();
}

export async function createClient(
  data: Omit<ClientTable, 'created_at' | 'updated_at'> & { created_at: string; updated_at: string }
): Promise<ClientTable> {
  await db.insertInto('clients').values(data).execute();
  return data as ClientTable;
}

export async function updateClient(
  id: string,
  data: Partial<Omit<ClientTable, 'id' | 'created_at'>> & { updated_at: string }
): Promise<ClientTable | undefined> {
  await db.updateTable('clients').set(data).where('id', '=', id).execute();
  return findClientById(id);
}

export async function getAllClients(): Promise<ClientTable[]> {
  return db.selectFrom('clients').selectAll().execute();
}
