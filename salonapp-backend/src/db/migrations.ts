import { sqlite } from './database';

export function runMigrations(): void {
  const ts = () => new Date().toISOString();
  console.log(`[${ts()}] Running migrations...`);

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS clients (
      id           TEXT PRIMARY KEY,
      first_name   TEXT NOT NULL,
      last_name    TEXT,
      phone        TEXT UNIQUE,
      email        TEXT,
      notes        TEXT,
      created_at   TEXT NOT NULL,
      updated_at   TEXT NOT NULL
    );
  `);

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS appointments (
      id                TEXT PRIMARY KEY,
      client_id         TEXT REFERENCES clients(id),
      appointment_date  TEXT NOT NULL,
      appointment_time  TEXT NOT NULL,
      service           TEXT,
      price             REAL,
      status            TEXT DEFAULT 'planned',
      notes             TEXT,
      raw_text          TEXT,
      ai_confidence     REAL,
      source            TEXT DEFAULT 'ocr',
      created_at        TEXT NOT NULL,
      updated_at        TEXT NOT NULL
    );
  `);

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS ocr_jobs (
      id              TEXT PRIMARY KEY,
      status          TEXT DEFAULT 'pending',
      image_path      TEXT NOT NULL,
      raw_ai_response TEXT,
      parsed_count    INTEGER DEFAULT 0,
      error_message   TEXT,
      created_at      TEXT NOT NULL,
      completed_at    TEXT
    );
  `);

  console.log(`[${ts()}] Migrations complete.`);
}
