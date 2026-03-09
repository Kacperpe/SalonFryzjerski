import fs from 'fs';
import path from 'path';
import { GoogleGenerativeAI } from '@google/generative-ai';
import OpenAI from 'openai';
import dotenv from 'dotenv';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../../db/database';
import { parseOcrResponse, ParsedAppointment } from './ocr.parser';
import { CALENDAR_EXTRACTION_PROMPT } from './ocr.prompts';
import { OpenAiError } from '../../utils/errors';
import { acquireRateLimitSlot, getRateLimitStatus } from './rate-limiter';

dotenv.config();

// ── Provider selection ────────────────────────────────────────────────────────
// Set OCR_PROVIDER=gemini (default) | openai | lmstudio  in .env
type OcrProvider = 'gemini' | 'openai' | 'lmstudio';
const OCR_PROVIDER: OcrProvider = (() => {
  const v = process.env.OCR_PROVIDER ?? 'gemini';
  if (v === 'openai' || v === 'lmstudio') return v;
  return 'gemini';
})();

const GEMINI_MODEL   = process.env.GEMINI_MODEL    ?? 'gemini-2.5-flash';
const LMSTUDIO_URL   = process.env.LMSTUDIO_URL    ?? 'http://localhost:1234/v1';
const LMSTUDIO_MODEL = process.env.LMSTUDIO_MODEL  ?? 'local-model';

// Lazy-init clients – only created when first used
let geminiClient:   GoogleGenerativeAI | null = null;
let openaiClient:   OpenAI | null = null;
let lmstudioClient: OpenAI | null = null;

function getGeminiClient(): GoogleGenerativeAI {
  if (!geminiClient) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) throw new OpenAiError('Brak GEMINI_API_KEY w pliku .env');
    geminiClient = new GoogleGenerativeAI(key);
  }
  return geminiClient;
}

function getOpenAiClient(): OpenAI {
  if (!openaiClient) {
    const key = process.env.OPENAI_API_KEY;
    if (!key) throw new OpenAiError('Brak OPENAI_API_KEY w pliku .env');
    openaiClient = new OpenAI({ apiKey: key });
  }
  return openaiClient;
}

function getLmStudioClient(): OpenAI {
  if (!lmstudioClient) {
    // LM Studio nie wymaga prawdziwego klucza – używamy dummy
    lmstudioClient = new OpenAI({
      apiKey: process.env.LMSTUDIO_API_KEY ?? 'lm-studio',
      baseURL: LMSTUDIO_URL,
    });
  }
  return lmstudioClient;
}

// ── Gemini call ───────────────────────────────────────────────────────────────
async function callGemini(imagePath: string): Promise<string> {
  // Wait for rate limit slot (handles 5 RPM / 20 RPD automatically)
  await acquireRateLimitSlot();

  const client = getGeminiClient();
  const model  = client.getGenerativeModel({ model: GEMINI_MODEL });

  const imageBuffer = fs.readFileSync(imagePath);
  const base64      = imageBuffer.toString('base64');
  const ext         = path.extname(imagePath).toLowerCase().replace('.', '');
  const mimeType    = ext === 'png' ? 'image/png' : 'image/jpeg';

  try {
    const result = await model.generateContent([
      { text: CALENDAR_EXTRACTION_PROMPT },
      { inlineData: { data: base64, mimeType } },
    ]);
    return result.response.text();
  } catch (err: unknown) {
    const e = err as { status?: number; message?: string };
    if (e?.status === 429) throw new OpenAiError('Gemini rate limit (429). Spróbuj za chwilę.');
    throw new OpenAiError(`Błąd Gemini API: ${e?.message ?? String(err)}`);
  }
}

// ── LM Studio call ──────────────────────────────────────────────────────────
// LM Studio exposes an OpenAI-compatible API at localhost:1234
// Requires a vision-capable model loaded (e.g. llava, qwen2-vl, minicpm-v)
async function callLmStudio(imagePath: string): Promise<string> {
  const client = getLmStudioClient();

  const imageBuffer = fs.readFileSync(imagePath);
  const base64      = imageBuffer.toString('base64');
  const ext         = path.extname(imagePath).toLowerCase().replace('.', '');
  const mimeType    = ext === 'png' ? 'image/png' : 'image/jpeg';

  try {
    const response = await client.chat.completions.create({
      model: LMSTUDIO_MODEL,
      max_tokens: 4096,
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: CALENDAR_EXTRACTION_PROMPT },
          { type: 'image_url', image_url: { url: `data:${mimeType};base64,${base64}` } },
        ],
      }],
    });
    return response.choices[0]?.message?.content ?? '';
  } catch (err: unknown) {
    const e = err as { code?: string; message?: string };
    if (e?.code === 'ECONNREFUSED') {
      throw new OpenAiError(`LM Studio nie działa pod adresem ${LMSTUDIO_URL}. Uruchom LM Studio i załaduj model z obsługą vision.`);
    }
    throw new OpenAiError(`Błąd LM Studio: ${e?.message ?? String(err)}`);
  }
}

// ── OpenAI call ───────────────────────────────────────────────────────────────
async function callOpenAi(imagePath: string): Promise<string> {
  const client = getOpenAiClient();

  const imageBuffer = fs.readFileSync(imagePath);
  const base64      = imageBuffer.toString('base64');
  const ext         = path.extname(imagePath).toLowerCase().replace('.', '');
  const mimeType    = ext === 'png' ? 'image/png' : 'image/jpeg';

  try {
    const response = await client.chat.completions.create({
      model: process.env.OPENAI_MODEL ?? 'gpt-4o',
      max_tokens: 4096,
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: CALENDAR_EXTRACTION_PROMPT },
          { type: 'image_url', image_url: { url: `data:${mimeType};base64,${base64}`, detail: 'high' } },
        ],
      }],
    });
    return response.choices[0]?.message?.content ?? '';
  } catch (err: unknown) {
    const e = err as { status?: number; message?: string };
    if (e?.status === 429) throw new OpenAiError('OpenAI rate limit (429). Spróbuj za chwilę.');
    throw new OpenAiError(`Błąd OpenAI API: ${e?.message ?? String(err)}`);
  }
}

// ── Public interface ──────────────────────────────────────────────────────────

export interface OcrResult {
  job_id: string;
  provider: string;
  rate_limit_status?: ReturnType<typeof getRateLimitStatus>;
  appointments: (ParsedAppointment & {
    matched_client?: {
      id: string;
      first_name: string;
      last_name: string | null;
      phone: string | null;
      match_type: string;
    } | null;
  })[];
  total_found: number;
  needs_review: string[];
}

export async function extractAppointmentsFromImage(imagePath: string): Promise<OcrResult> {
  const jobId = uuidv4();
  const now   = new Date().toISOString();
  const ts    = () => new Date().toISOString();

  await db.insertInto('ocr_jobs').values({
    id: jobId,
    status: 'processing',
    image_path: imagePath,
    raw_ai_response: null,
    parsed_count: 0,
    error_message: null,
    created_at: now,
    completed_at: null,
  }).execute();

  let rawResponse = '';

  try {
    const modelName = OCR_PROVIDER === 'gemini' ? GEMINI_MODEL
      : OCR_PROVIDER === 'lmstudio' ? LMSTUDIO_MODEL
      : (process.env.OPENAI_MODEL ?? 'gpt-4o');
    console.log(`[${ts()}] OCR provider: ${OCR_PROVIDER} · model: ${modelName}`);

    rawResponse = OCR_PROVIDER === 'gemini'   ? await callGemini(imagePath)
      : OCR_PROVIDER === 'lmstudio'           ? await callLmStudio(imagePath)
      : await callOpenAi(imagePath);

    const appointments = parseOcrResponse(rawResponse);

    const needs_review: string[] = [];
    appointments.forEach((appt, idx) => {
      if (appt.overall_confidence < 0.7)
        needs_review.push(`wpis nr ${idx + 1} – niska pewność ogólna: ${appt.overall_confidence.toFixed(2)}`);
      if (appt.confidence.client_name < 0.7 && appt.client_name)
        needs_review.push(`wpis nr ${idx + 1} – niska pewność imienia: ${appt.confidence.client_name.toFixed(2)}`);
    });

    await db.updateTable('ocr_jobs').set({
      status: 'done',
      raw_ai_response: rawResponse,
      parsed_count: appointments.length,
      completed_at: new Date().toISOString(),
    }).where('id', '=', jobId).execute();

    return {
      job_id: jobId,
      provider: OCR_PROVIDER,
      rate_limit_status: OCR_PROVIDER === 'gemini' ? getRateLimitStatus() : undefined,
      appointments,
      total_found: appointments.length,
      needs_review,
    };
  } catch (err) {
    await db.updateTable('ocr_jobs').set({
      status: 'error',
      raw_ai_response: rawResponse || null,
      error_message: err instanceof Error ? err.message : String(err),
      completed_at: new Date().toISOString(),
    }).where('id', '=', jobId).execute();

    throw err;
  } finally {
    try {
      if (fs.existsSync(imagePath)) fs.unlinkSync(imagePath);
    } catch {
      console.warn(`[${ts()}] Nie udało się usunąć pliku: ${imagePath}`);
    }
  }
}
