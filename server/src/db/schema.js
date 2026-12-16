/**
 * Migrate legacy `orders` table if `clarification_needed` status or new columns are missing.
 * Preserves all existing rows inside a transaction.
 * @param {import('node:sqlite').DatabaseSync} db
 */
function migrateOrdersTableIfNeeded(db) {
  const tableRow = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'orders'")
    .get();

  if (!tableRow || !tableRow.sql) {
    return;
  }

  const sqlText = tableRow.sql;
  const hasClarificationStatus = sqlText.includes('clarification_needed');
  const hasClarificationNote = sqlText.includes('clarification_note');
  const hasStockDeducted = sqlText.includes('stock_deducted');

  if (hasClarificationStatus && hasClarificationNote && hasStockDeducted) {
    return;
  }

  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec('BEGIN;');
  try {
    db.exec(`
      CREATE TABLE orders_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        prescription_id INTEGER REFERENCES prescriptions(id) ON DELETE SET NULL,
        items_json TEXT NOT NULL,
        delivery_type TEXT NOT NULL DEFAULT 'delivery' CHECK (delivery_type IN ('delivery', 'pickup')),
        address TEXT,
        total_amount REAL NOT NULL CHECK (total_amount >= 0),
        status TEXT NOT NULL DEFAULT 'pending' CHECK (
          status IN (
            'pending',
            'awaiting_rx_review',
            'clarification_needed',
            'approved',
            'rejected',
            'packed',
            'dispatched',
            'delivered',
            'cancelled'
          )
        ),
        clarification_note TEXT,
        stock_deducted INTEGER NOT NULL DEFAULT 0 CHECK (stock_deducted IN (0, 1)),
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      INSERT INTO orders_new (
        id, user_id, prescription_id, items_json, delivery_type, address,
        total_amount, status, clarification_note, stock_deducted, created_at
      )
      SELECT
        id,
        user_id,
        prescription_id,
        items_json,
        delivery_type,
        address,
        total_amount,
        status,
        NULL,
        CASE WHEN status IN ('approved', 'packed', 'dispatched', 'delivered', 'pending') THEN 1 ELSE 0 END,
        created_at
      FROM orders;

      DROP TABLE orders;
      ALTER TABLE orders_new RENAME TO orders;
      CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);
    `);
    db.exec('COMMIT;');
  } catch (error) {
    db.exec('ROLLBACK;');
    throw error;
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }
}

/**
 * Initialize all MedCare Pharmacy SQLite tables and indexes idempotently.
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function initializeSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'patient' CHECK (role IN ('patient', 'pharmacist', 'admin')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS patient_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL,
      age INTEGER CHECK (age IS NULL OR age >= 0),
      relation TEXT NOT NULL DEFAULT 'Self',
      address TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS medicines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      generic_salt TEXT NOT NULL,
      manufacturer TEXT NOT NULL,
      pack_size TEXT NOT NULL,
      category TEXT NOT NULL,
      rx_required INTEGER NOT NULL DEFAULT 0 CHECK (rx_required IN (0, 1)),
      dosage_tag TEXT,
      storage_tag TEXT,
      mrp REAL NOT NULL CHECK (mrp >= 0),
      selling_price REAL NOT NULL CHECK (selling_price >= 0),
      image_url TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      medicine_id INTEGER NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
      batch_number TEXT NOT NULL,
      expiry_date TEXT NOT NULL,
      stock_qty INTEGER NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (medicine_id, batch_number)
    );

    CREATE TABLE IF NOT EXISTS prescriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      file_url TEXT NOT NULL,
      notes TEXT,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      prescription_id INTEGER REFERENCES prescriptions(id) ON DELETE SET NULL,
      items_json TEXT NOT NULL,
      delivery_type TEXT NOT NULL DEFAULT 'delivery' CHECK (delivery_type IN ('delivery', 'pickup')),
      address TEXT,
      total_amount REAL NOT NULL CHECK (total_amount >= 0),
      status TEXT NOT NULL DEFAULT 'pending' CHECK (
        status IN (
          'pending',
          'awaiting_rx_review',
          'clarification_needed',
          'approved',
          'rejected',
          'packed',
          'dispatched',
          'delivered',
          'cancelled'
        )
      ),
      clarification_note TEXT,
      stock_deducted INTEGER NOT NULL DEFAULT 0 CHECK (stock_deducted IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_patient_profiles_user_id ON patient_profiles(user_id);
    CREATE INDEX IF NOT EXISTS idx_medicines_generic_salt ON medicines(generic_salt);
    CREATE INDEX IF NOT EXISTS idx_medicines_category ON medicines(category);
    CREATE INDEX IF NOT EXISTS idx_batches_medicine_id ON batches(medicine_id);
    CREATE INDEX IF NOT EXISTS idx_prescriptions_user_id ON prescriptions(user_id);
    CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);

    CREATE TABLE IF NOT EXISTS saved_addresses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      label TEXT NOT NULL DEFAULT 'Home',
      recipient_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      address_line TEXT NOT NULL,
      city TEXT NOT NULL,
      pincode TEXT NOT NULL,
      is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS otp_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phone TEXT NOT NULL,
      code TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0 CHECK (used IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_saved_addresses_user_id ON saved_addresses(user_id);
    CREATE INDEX IF NOT EXISTS idx_otp_codes_phone ON otp_codes(phone);
  `);

  migrateOrdersTableIfNeeded(db);
  migrateMedicinesTableIfNeeded(db);
}

/**
 * Add `image_url` column to existing `medicines` table if missing.
 * @param {import('node:sqlite').DatabaseSync} db
 */
function migrateMedicinesTableIfNeeded(db) {
  const columns = db.prepare('PRAGMA table_info(medicines)').all();
  const hasImageUrl = columns.some((col) => col.name === 'image_url');
  if (!hasImageUrl) {
    db.exec('ALTER TABLE medicines ADD COLUMN image_url TEXT;');
  }
}
