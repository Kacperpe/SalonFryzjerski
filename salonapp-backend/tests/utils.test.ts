import { describe, it, expect } from 'vitest';
import { normalizePhone } from '../src/utils/phone.utils';
import { levenshteinDistance } from '../src/utils/similarity.utils';

describe('normalizePhone', () => {
  it('normalizes number with spaces and country code', () => {
    expect(normalizePhone('+48 601 234 567')).toBe('+48601234567');
  });

  it('adds +48 to 9-digit number', () => {
    expect(normalizePhone('601234567')).toBe('+48601234567');
  });

  it('replaces leading 0 with +48', () => {
    expect(normalizePhone('0601234567')).toBe('+48601234567');
  });

  it('adds + to number starting with 48', () => {
    expect(normalizePhone('48601234567')).toBe('+48601234567');
  });

  it('does not modify already normalized number', () => {
    expect(normalizePhone('+48601234567')).toBe('+48601234567');
  });
});

describe('levenshteinDistance', () => {
  it('returns 1 for Kasia vs Kasiu', () => {
    expect(levenshteinDistance('Kasia', 'Kasiu')).toBe(1);
  });

  it('returns 0 for identical strings', () => {
    expect(levenshteinDistance('Anna', 'Anna')).toBe(0);
  });

  it('returns correct distance for completely different strings', () => {
    expect(levenshteinDistance('abc', 'xyz')).toBe(3);
  });

  it('handles empty string', () => {
    expect(levenshteinDistance('', 'abc')).toBe(3);
    expect(levenshteinDistance('abc', '')).toBe(3);
  });
});
