import BetterSqlite3 from 'better-sqlite3';
import { Kysely, SqliteDialect } from 'kysely';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';
import { Database } from './types';

dotenv.config();

const dbPath = process.env.DATABASE_PATH ?? './data/salon.db';
const dbDir = path.dirname(dbPath);

if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const sqlite = new BetterSqlite3(dbPath);
sqlite.pragma('journal_mode = WAL');

export const db = new Kysely<Database>({
  dialect: new SqliteDialect({
    database: sqlite,
  }),
});

export { sqlite };
