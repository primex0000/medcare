import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SERVER_ROOT = path.resolve(__dirname, '..', '..');

let dbInstance = null;

/**
 * Resolve the SQLite database file path from env or default to /server/data/medcare.db.
 */
export function getDatabasePath() {
  const configuredPath = process.env.DB_PATH || './data/medcare.db';
  return path.isAbsolute(configuredPath)
    ? configuredPath
    : path.resolve(SERVER_ROOT, configuredPath);
}

/**
 * Get (or lazily create) the singleton SQLite DatabaseSync connection.
 * @returns {DatabaseSync}
 */
export function getDb() {
  if (dbInstance) {
    return dbInstance;
  }

  const dbPath = getDatabasePath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  dbInstance = new DatabaseSync(dbPath);
  dbInstance.exec('PRAGMA journal_mode = WAL;');
  dbInstance.exec('PRAGMA foreign_keys = ON;');

  return dbInstance;
}

/**
 * Close the active SQLite connection if open.
 */
export function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}
