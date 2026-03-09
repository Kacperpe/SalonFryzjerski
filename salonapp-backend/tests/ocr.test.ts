import { describe, it, expect } from 'vitest';
import { parseOcrResponse, calculateOverallConfidence } from '../src/modules/ocr/ocr.parser';
import { OcrParseError } from '../src/utils/errors';

const validAppointment = {
  date: '2025-03-14',
  time: '10:30',
  client_name: 'Kasia Nowak',
  phone: '+48601234567',
  service: 'strzyżenie',
  notes: null,
  confidence: {
    date: 0.98,
    time: 0.95,
    client_name: 0.87,
    phone: 0.99,
    service: 0.78,
  },
};

const buildResponse = (appointments: unknown[]) =>
  JSON.stringify({ appointments, total_entries_found: appointments.length });

describe('parseOcrResponse', () => {
  it('returns ParsedAppointment[] for valid JSON', () => {
    const result = parseOcrResponse(buildResponse([validAppointment]));

    expect(result).toHaveLength(1);
    expect(result[0].client_name).toBe('Kasia Nowak');
    expect(result[0].overall_confidence).toBeGreaterThan(0);
  });

  it('works when JSON is wrapped in markdown backticks', () => {
    const wrapped = `\`\`\`json\n${buildResponse([validAppointment])}\n\`\`\``;
    const result = parseOcrResponse(wrapped);

    expect(result).toHaveLength(1);
    expect(result[0].date).toBe('2025-03-14');
  });

  it('throws OcrParseError for invalid JSON', () => {
    expect(() => parseOcrResponse('not valid json {')).toThrow(OcrParseError);
  });

  it('returns empty array for appointments: []', () => {
    const result = parseOcrResponse(buildResponse([]));
    expect(result).toEqual([]);
  });

  it('calculates overall_confidence with correct weighted formula', () => {
    const conf = {
      phone: 0.99,
      date: 0.98,
      time: 0.95,
      client_name: 0.87,
      service: 0.78,
    };
    const expected = conf.phone * 0.3 + conf.date * 0.25 + conf.time * 0.25 + conf.client_name * 0.2;
    const result = parseOcrResponse(buildResponse([{ ...validAppointment, confidence: conf }]));

    expect(result[0].overall_confidence).toBeCloseTo(expected, 10);
  });

  it('accepts appointments with null fields', () => {
    const nullAppt = {
      ...validAppointment,
      date: null,
      client_name: null,
      confidence: {
        date: 0.0,
        time: 0.95,
        client_name: 0.0,
        phone: 0.99,
        service: 0.0,
      },
    };
    const result = parseOcrResponse(buildResponse([nullAppt]));
    expect(result[0].date).toBeNull();
    expect(result[0].client_name).toBeNull();
  });
});

describe('calculateOverallConfidence', () => {
  it('applies the correct weighted formula', () => {
    const conf = { phone: 1.0, date: 1.0, time: 1.0, client_name: 1.0, service: 0.0 };
    expect(calculateOverallConfidence(conf)).toBeCloseTo(1.0);
  });

  it('weights phone at 0.30, date 0.25, time 0.25, name 0.20', () => {
    const conf = { phone: 0.8, date: 0.6, time: 0.4, client_name: 0.2, service: 1.0 };
    const expected = 0.8 * 0.3 + 0.6 * 0.25 + 0.4 * 0.25 + 0.2 * 0.2;
    expect(calculateOverallConfidence(conf)).toBeCloseTo(expected);
  });
});
