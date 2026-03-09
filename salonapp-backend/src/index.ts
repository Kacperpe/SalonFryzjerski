import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cors from 'cors';
import path from 'path';
import { runMigrations } from './db/migrations';
import uploadRouter from './routes/upload.routes';
import clientsRouter from './routes/clients.routes';
import appointmentsRouter from './routes/appointments.routes';
import { errorHandler } from './middleware/errorHandler';

const app = express();
const PORT = parseInt(process.env.PORT ?? '3001', 10);

// Middleware
app.use(cors({ origin: '*' }));
app.use(express.json());

// Serve frontend
const frontendDir = path.resolve(__dirname, '../../salonapp-frontend');
app.use(express.static(frontendDir));

// Routes
app.use('/api/upload', uploadRouter);
app.use('/api/clients', clientsRouter);
app.use('/api/appointments', appointmentsRouter);

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Rate limit status (Gemini) / provider info
app.get('/api/status', (_req, res) => {
  const provider = process.env.OCR_PROVIDER ?? 'gemini';
  if (provider === 'gemini') {
    const { getRateLimitStatus } = require('./modules/ocr/rate-limiter');
    res.json({ provider, ...getRateLimitStatus() });
  } else if (provider === 'lmstudio') {
    res.json({
      provider,
      url:   process.env.LMSTUDIO_URL   ?? 'http://localhost:1234/v1',
      model: process.env.LMSTUDIO_MODEL ?? 'local-model',
    });
  } else {
    res.json({ provider, model: process.env.OPENAI_MODEL ?? 'gpt-4o' });
  }
});

// Global error handler (must be last)
app.use(errorHandler);

// Start server – run migrations first
const ts = () => new Date().toISOString();
runMigrations();
app.listen(PORT, '0.0.0.0', () => {
  console.log(`[${ts()}] SalonApp backend running on port ${PORT}`);
});

export default app;
