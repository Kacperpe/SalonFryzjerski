import { v4 as uuidv4 } from 'uuid';
import { ClientTable } from '../../db/types';
import {
  findClientByPhone,
  searchClientsByName,
  getAllClients,
  createClient as createClientInDb,
  updateClient as updateClientInDb,
  findClientById,
  listClients,
} from './clients.repository';
import { normalizePhone } from '../../utils/phone.utils';
import { levenshteinDistance } from '../../utils/similarity.utils';

export type MatchType =
  | 'phone_exact'
  | 'phone_fuzzy'
  | 'name_exact'
  | 'name_partial'
  | 'name_fuzzy'
  | null;

export interface ClientMatch {
  client: ClientTable;
  match_type: MatchType;
  confidence: number;
}

/**
 * Strips Polish diacritics and lowercases a string for comparison.
 */
function normalizeStr(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Finds an existing client by phone or name, or suggests creating a new one.
 * Algorithm steps (stops at first match):
 *  1. Phone exact match
 *  2. Phone fuzzy (last 2 digits differ)
 *  3. Full name exact (lowercase, no diacritics)
 *  4. First name partial match
 *  5. Levenshtein ≤ 2 between first names
 *  6. null – no match
 */
export async function findOrSuggestClient(
  name: string | null,
  phone: string | null
): Promise<ClientMatch | null> {
  const normalizedPhone = phone ? normalizePhone(phone) : null;

  // Step 1: Phone exact
  if (normalizedPhone) {
    const client = await findClientByPhone(normalizedPhone);
    if (client) {
      return { client, match_type: 'phone_exact', confidence: 1.0 };
    }
  }

  // Step 2: Phone fuzzy (last 2 digits differ)
  if (normalizedPhone) {
    const allClients = await getAllClients();
    const phonePrefix = normalizedPhone.slice(0, -2);
    const fuzzyMatch = allClients.find(
      (c) => c.phone && c.phone.startsWith(phonePrefix) && c.phone.length === normalizedPhone.length
    );
    if (fuzzyMatch) {
      return { client: fuzzyMatch, match_type: 'phone_fuzzy', confidence: 0.85 };
    }
  }

  if (!name) return null;

  const normalizedInput = normalizeStr(name);
  const parts = normalizedInput.split(/\s+/);
  const inputFirst = parts[0] ?? '';
  const inputLast = parts[1] ?? null;

  // Step 3: Name exact (first + last, no diacritics, lowercase)
  const byName = await searchClientsByName(inputFirst);
  for (const client of byName) {
    const clientFirst = normalizeStr(client.first_name);
    const clientLast = client.last_name ? normalizeStr(client.last_name) : null;
    if (inputLast) {
      if (clientFirst === inputFirst && clientLast === inputLast) {
        return { client, match_type: 'name_exact', confidence: 0.95 };
      }
    } else {
      if (clientFirst === inputFirst) {
        return { client, match_type: 'name_exact', confidence: 0.95 };
      }
    }
  }

  // Step 4: First name partial match
  const partialMatches = await searchClientsByName(inputFirst);
  if (partialMatches.length > 0) {
    return { client: partialMatches[0], match_type: 'name_partial', confidence: 0.7 };
  }

  // Step 5: Levenshtein ≤ 2 on first names
  const allClients = await getAllClients();
  for (const client of allClients) {
    const dist = levenshteinDistance(normalizeStr(client.first_name), inputFirst);
    if (dist <= 2) {
      return { client, match_type: 'name_fuzzy', confidence: 0.6 };
    }
  }

  // Step 6: No match
  return null;
}

export async function createClient(data: {
  first_name: string;
  last_name?: string;
  phone?: string;
  email?: string;
  notes?: string;
}): Promise<ClientTable> {
  const now = new Date().toISOString();
  const normalizedPhone = data.phone ? normalizePhone(data.phone) : null;
  return createClientInDb({
    id: uuidv4(),
    first_name: data.first_name,
    last_name: data.last_name ?? null,
    phone: normalizedPhone,
    email: data.email ?? null,
    notes: data.notes ?? null,
    created_at: now,
    updated_at: now,
  });
}

export async function updateClient(
  id: string,
  data: Partial<{
    first_name: string;
    last_name: string;
    phone: string;
    email: string;
    notes: string;
  }>
): Promise<ClientTable | undefined> {
  const now = new Date().toISOString();
  const normalizedPhone = data.phone ? normalizePhone(data.phone) : undefined;
  return updateClientInDb(id, {
    ...data,
    ...(normalizedPhone !== undefined ? { phone: normalizedPhone } : {}),
    updated_at: now,
  });
}

export async function getClientById(id: string): Promise<ClientTable | undefined> {
  return findClientById(id);
}

export async function getClients(search?: string): Promise<ClientTable[]> {
  return listClients(search);
}
