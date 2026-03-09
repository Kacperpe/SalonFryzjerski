import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock the repository and utils modules
vi.mock('../src/modules/clients/clients.repository', () => ({
  findClientByPhone: vi.fn(),
  getAllClients: vi.fn(),
  searchClientsByName: vi.fn(),
  createClient: vi.fn(),
  updateClient: vi.fn(),
  findClientById: vi.fn(),
  listClients: vi.fn(),
}));

import * as repo from '../src/modules/clients/clients.repository';
import { findOrSuggestClient } from '../src/modules/clients/clients.service';
import { ClientTable } from '../src/db/types';

const mockClient = (overrides: Partial<ClientTable> = {}): ClientTable => ({
  id: 'uuid-1',
  first_name: 'Kasia',
  last_name: 'Nowak',
  phone: '+48601234567',
  email: null,
  notes: null,
  created_at: '2025-01-01T00:00:00.000Z',
  updated_at: '2025-01-01T00:00:00.000Z',
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('findOrSuggestClient', () => {
  it('returns phone_exact match when phones are identical', async () => {
    vi.mocked(repo.findClientByPhone).mockResolvedValue(mockClient());
    vi.mocked(repo.getAllClients).mockResolvedValue([]);
    vi.mocked(repo.searchClientsByName).mockResolvedValue([]);

    const result = await findOrSuggestClient('Kasia Nowak', '+48601234567');

    expect(result).not.toBeNull();
    expect(result?.match_type).toBe('phone_exact');
    expect(result?.confidence).toBe(1.0);
  });

  it('returns phone_fuzzy when last 2 digits differ', async () => {
    vi.mocked(repo.findClientByPhone).mockResolvedValue(undefined);
    vi.mocked(repo.getAllClients).mockResolvedValue([mockClient({ phone: '+48601234567' })]);
    vi.mocked(repo.searchClientsByName).mockResolvedValue([]);

    // Input phone differs in last 2 digits
    const result = await findOrSuggestClient('Kasia Nowak', '+48601234589');

    expect(result).not.toBeNull();
    expect(result?.match_type).toBe('phone_fuzzy');
    expect(result?.confidence).toBe(0.85);
  });

  it('returns name_exact when full name matches (case-insensitive, no diacritics)', async () => {
    vi.mocked(repo.findClientByPhone).mockResolvedValue(undefined);
    vi.mocked(repo.getAllClients).mockResolvedValue([]);
    vi.mocked(repo.searchClientsByName).mockResolvedValue([mockClient()]);

    const result = await findOrSuggestClient('Kasia Nowak', null);

    expect(result).not.toBeNull();
    expect(result?.match_type).toBe('name_exact');
    expect(result?.confidence).toBe(0.95);
  });

  it('returns name_fuzzy when first name has Levenshtein distance ≤ 2', async () => {
    vi.mocked(repo.findClientByPhone).mockResolvedValue(undefined);
    vi.mocked(repo.getAllClients).mockResolvedValue([mockClient({ first_name: 'Kasia' })]);
    vi.mocked(repo.searchClientsByName).mockResolvedValue([]);

    // "Kasie" has distance 2 from "Kasia"
    const result = await findOrSuggestClient('Kasie', null);

    expect(result).not.toBeNull();
    expect(result?.match_type).toBe('name_fuzzy');
    expect(result?.confidence).toBe(0.6);
  });

  it('returns null when there is no match', async () => {
    vi.mocked(repo.findClientByPhone).mockResolvedValue(undefined);
    vi.mocked(repo.getAllClients).mockResolvedValue([]);
    vi.mocked(repo.searchClientsByName).mockResolvedValue([]);

    const result = await findOrSuggestClient('Zygfryd Kowalczyk', null);

    expect(result).toBeNull();
  });
});
