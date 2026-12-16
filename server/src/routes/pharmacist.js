import { Router } from 'express';
import { getDb } from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth, requireRole('pharmacist', 'admin'));

const ALLOWED_ORDER_STATUSES = [
  'pending',
  'awaiting_rx_review',
  'clarification_needed',
  'approved',
  'rejected',
  'packed',
  'dispatched',
  'delivered',
  'cancelled',
];

function getMedicineCatalogWithStock(db) {
  return db
    .prepare(
      `SELECT m.id, m.name, m.generic_salt, m.manufacturer, m.pack_size, m.category,
              m.dosage_tag, m.image_url, m.rx_required, m.mrp, m.selling_price,
              COALESCE(SUM(b.stock_qty), 0) AS live_stock
       FROM medicines m
       LEFT JOIN batches b ON b.medicine_id = m.id
       GROUP BY m.id
       ORDER BY m.name ASC`
    )
    .all()
    .map((m) => ({ ...m, live_stock: Number(m.live_stock || 0) }));
}

function getBatchesByMedicine(db) {
  const rows = db
    .prepare(
      `SELECT id, medicine_id, batch_number, expiry_date, stock_qty
       FROM batches
       ORDER BY expiry_date ASC, id ASC`
    )
    .all();

  const map = new Map();
  for (const row of rows) {
    if (!map.has(row.medicine_id)) {
      map.set(row.medicine_id, []);
    }
    map.get(row.medicine_id).push(row);
  }
  return map;
}

function enrichOrderRow(db, row, catalogById, substitutesBySalt, batchesMap) {
  let rawItems = [];
  try {
    rawItems = JSON.parse(row.items_json);
  } catch {
    rawItems = [];
  }

  const items = rawItems.map((item) => {
    const med = catalogById.get(Number(item.medicine_id));
    const saltKey = String(item.generic_salt || med?.generic_salt || '')
      .trim()
      .toLowerCase();
    const sameSalt = (substitutesBySalt.get(saltKey) || []).filter(
      (sub) => sub.id !== Number(item.medicine_id)
    );

    return {
      ...item,
      category: item.category || med?.category || null,
      dosage_tag: item.dosage_tag || med?.dosage_tag || null,
      image_url: item.image_url || med?.image_url || null,
      live_stock: med ? med.live_stock : 0,
      batches: batchesMap.get(Number(item.medicine_id)) || [],
      substitutes: sameSalt.map((sub) => ({
        id: sub.id,
        name: sub.name,
        manufacturer: sub.manufacturer,
        pack_size: sub.pack_size,
        category: sub.category,
        dosage_tag: sub.dosage_tag,
        image_url: sub.image_url || null,
        generic_salt: sub.generic_salt,
        selling_price: Number(sub.selling_price),
        mrp: Number(sub.mrp),
        rx_required: sub.rx_required === 1,
        live_stock: sub.live_stock,
      })),
    };
  });

  return {
    id: row.id,
    user_id: row.user_id,
    patient_name: row.patient_name,
    patient_phone: row.patient_phone,
    patient_email: row.patient_email,
    prescription_id: row.prescription_id,
    prescription_file_url: row.prescription_file_url,
    prescription_notes: row.prescription_notes,
    prescription_status: row.prescription_status,
    items,
    delivery_type: row.delivery_type,
    address: row.address,
    total_amount: row.total_amount,
    status: row.status,
    clarification_note: row.clarification_note ?? null,
    stock_deducted: Boolean(row.stock_deducted),
    created_at: row.created_at,
  };
}

function fetchEnrichedOrderById(db, orderId) {
  const row = db
    .prepare(
      `SELECT o.*,
              u.name AS patient_name,
              u.phone AS patient_phone,
              u.email AS patient_email,
              p.file_url AS prescription_file_url,
              p.notes AS prescription_notes,
              p.status AS prescription_status
       FROM orders o
       JOIN users u ON u.id = o.user_id
       LEFT JOIN prescriptions p ON p.id = o.prescription_id
       WHERE o.id = ?`
    )
    .get(orderId);

  if (!row) return null;

  const catalog = getMedicineCatalogWithStock(db);
  const catalogById = new Map(catalog.map((m) => [m.id, m]));
  const substitutesBySalt = new Map();
  for (const med of catalog) {
    const key = med.generic_salt.trim().toLowerCase();
    if (!substitutesBySalt.has(key)) substitutesBySalt.set(key, []);
    substitutesBySalt.get(key).push(med);
  }
  const batchesMap = getBatchesByMedicine(db);

  return enrichOrderRow(db, row, catalogById, substitutesBySalt, batchesMap);
}

function restoreOrderStock(db, itemsJson) {
  let items = [];
  try {
    items = JSON.parse(itemsJson);
  } catch {
    items = [];
  }

  const restoreBatch = db.prepare(
    'UPDATE batches SET stock_qty = stock_qty + ? WHERE medicine_id = ? AND batch_number = ?'
  );
  const restoreFallback = db.prepare(`
    UPDATE batches
    SET stock_qty = stock_qty + ?
    WHERE id = (
      SELECT id FROM batches WHERE medicine_id = ? ORDER BY expiry_date ASC, id ASC LIMIT 1
    )
  `);

  for (const item of items) {
    const qty = Number(item.qty || 0);
    const medId = Number(item.medicine_id);
    if (!Number.isInteger(qty) || qty <= 0 || !Number.isInteger(medId)) continue;

    if (item.batch_number) {
      const res = restoreBatch.run(qty, medId, item.batch_number);
      if (res.changes > 0) continue;
    }
    restoreFallback.run(qty, medId);
  }
}

/**
 * Resolve & validate edited items against authoritative medicines table.
 * Optionally deducts FEFO batch stock when deductStock === true.
 */
function resolveAndMaybeDeductItems(db, rawItems, { deductStock }) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    const err = new Error('Order must contain at least one medicine.');
    err.status = 400;
    throw err;
  }

  const findMed = db.prepare(
    'SELECT id, name, generic_salt, pack_size, category, dosage_tag, image_url, rx_required, mrp, selling_price FROM medicines WHERE id = ?'
  );
  const findBatches = db.prepare(
    'SELECT id, batch_number, expiry_date, stock_qty FROM batches WHERE medicine_id = ? AND stock_qty > 0 ORDER BY expiry_date ASC, id ASC'
  );
  const deductBatch = db.prepare('UPDATE batches SET stock_qty = stock_qty - ? WHERE id = ?');

  const qtyByMed = new Map();
  for (const item of rawItems) {
    const medId = Number(item.medicine_id ?? item.id);
    const qty = Number(item.qty);
    if (!Number.isInteger(medId) || medId <= 0 || !Number.isInteger(qty) || qty <= 0) {
      const err = new Error('Invalid medicine ID or quantity.');
      err.status = 400;
      throw err;
    }
    qtyByMed.set(medId, (qtyByMed.get(medId) || 0) + qty);
  }

  const resolvedItems = [];
  let totalAmount = 0;

  for (const [medId, qty] of qtyByMed.entries()) {
    const med = findMed.get(medId);
    if (!med) {
      const err = new Error(`Medicine #${medId} not found.`);
      err.status = 404;
      throw err;
    }

    const batches = findBatches.all(medId);
    const available = batches.reduce((sum, b) => sum + Number(b.stock_qty), 0);
    if (deductStock && available < qty) {
      const err = new Error(
        `Insufficient stock for ${med.name} (available: ${available}, needed: ${qty}). Swap for an in-stock same-salt substitute first.`
      );
      err.status = 400;
      throw err;
    }

    const primaryBatch = batches[0] || null;
    if (deductStock) {
      let remaining = qty;
      for (const batch of batches) {
        if (remaining <= 0) break;
        const take = Math.min(remaining, Number(batch.stock_qty));
        deductBatch.run(take, batch.id);
        remaining -= take;
      }
    }

    totalAmount += Number(med.selling_price) * qty;
    resolvedItems.push({
      medicine_id: med.id,
      name: med.name,
      generic_salt: med.generic_salt,
      pack_size: med.pack_size,
      category: med.category,
      dosage_tag: med.dosage_tag,
      image_url: med.image_url || null,
      batch_number: primaryBatch?.batch_number || 'STD-01',
      expiry_date: primaryBatch?.expiry_date || '',
      hsn_code:
        med.rx_required === 1
          ? '300420'
          : med.category === 'Medical Equipment & Devices'
            ? '901890'
            : med.category === 'First Aid & Surgical'
              ? '300590'
              : '300490',
      qty,
      mrp: Number(med.mrp),
      unit_price: Number(med.selling_price),
      rx_required: med.rx_required === 1,
    });
  }

  return {
    resolvedItems,
    totalAmount: Number(totalAmount.toFixed(2)),
  };
}

/**
 * GET /api/pharmacist/queue
 * Fetch orders enriched with live batch stock & same-salt substitutes, prescriptions, and inventory.
 */
router.get('/queue', (_req, res) => {
  const db = getDb();

  const orderRows = db
    .prepare(
      `SELECT o.*,
              u.name AS patient_name,
              u.phone AS patient_phone,
              u.email AS patient_email,
              p.file_url AS prescription_file_url,
              p.notes AS prescription_notes,
              p.status AS prescription_status
       FROM orders o
       JOIN users u ON u.id = o.user_id
       LEFT JOIN prescriptions p ON p.id = o.prescription_id
       ORDER BY
         CASE o.status
           WHEN 'awaiting_rx_review' THEN 0
           WHEN 'pending' THEN 1
           WHEN 'clarification_needed' THEN 2
           WHEN 'approved' THEN 3
           WHEN 'packed' THEN 4
           WHEN 'dispatched' THEN 5
           ELSE 6
         END,
         o.created_at DESC,
         o.id DESC`
    )
    .all();

  const catalog = getMedicineCatalogWithStock(db);
  const catalogById = new Map(catalog.map((m) => [m.id, m]));
  const substitutesBySalt = new Map();
  for (const med of catalog) {
    const key = med.generic_salt.trim().toLowerCase();
    if (!substitutesBySalt.has(key)) substitutesBySalt.set(key, []);
    substitutesBySalt.get(key).push(med);
  }
  const batchesMap = getBatchesByMedicine(db);

  const orders = orderRows.map((row) =>
    enrichOrderRow(db, row, catalogById, substitutesBySalt, batchesMap)
  );

  const prescriptions = db
    .prepare(
      `SELECT p.*,
              u.name AS patient_name,
              u.phone AS patient_phone,
              u.email AS patient_email
       FROM prescriptions p
       JOIN users u ON u.id = p.user_id
       ORDER BY
         CASE p.status WHEN 'pending' THEN 0 ELSE 1 END,
         p.created_at DESC,
         p.id DESC`
    )
    .all();

  const inventory = db
    .prepare(
      `SELECT b.id AS batch_id,
              b.batch_number,
              b.expiry_date,
              b.stock_qty,
              m.id AS medicine_id,
              m.name AS medicine_name,
              m.generic_salt,
              m.pack_size,
              m.category,
              m.dosage_tag,
              m.image_url,
              m.rx_required,
              m.mrp,
              m.selling_price
       FROM batches b
       JOIN medicines m ON m.id = b.medicine_id
       ORDER BY b.stock_qty ASC, b.expiry_date ASC`
    )
    .all();

  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() + 365);
  const expiringCutoffIso = cutoffDate.toISOString().slice(0, 10);

  const lowStockBatchesCount = inventory.filter((b) => Number(b.stock_qty) < 50).length;
  const expiringSoonBatchesCount = inventory.filter(
    (b) => b.expiry_date && b.expiry_date <= expiringCutoffIso
  ).length;
  const alertBatchesCount = inventory.filter(
    (b) => Number(b.stock_qty) < 50 || (b.expiry_date && b.expiry_date <= expiringCutoffIso)
  ).length;

  const stats = {
    pendingReviewCount: orders.filter((o) =>
      ['awaiting_rx_review', 'pending'].includes(o.status)
    ).length,
    clarificationNeededCount: orders.filter((o) => o.status === 'clarification_needed').length,
    readyToPackCount: orders.filter((o) => ['approved', 'packed'].includes(o.status)).length,
    pendingRxCount: prescriptions.filter((rx) => rx.status === 'pending').length,
    lowStockBatchesCount,
    expiringSoonBatchesCount,
    alertBatchesCount,
    expiringCutoffIso,
  };

  res.status(200).json({ orders, prescriptions, inventory, catalog, stats });
});

/**
 * PATCH /api/pharmacist/orders/:id/items
 * Edit order items (swap out-of-stock medicine for same-salt substitute, adjust qty, or remove).
 */
router.patch('/orders/:id/items', (req, res) => {
  const orderId = Number(req.params.id);
  const { items } = req.body || {};

  if (!Number.isInteger(orderId) || orderId <= 0) {
    return res.status(400).json({ error: 'Invalid order ID.' });
  }

  const db = getDb();
  const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  if (!existing) {
    return res.status(404).json({ error: 'Order not found.' });
  }

  db.exec('BEGIN;');
  try {
    if (existing.stock_deducted === 1) {
      restoreOrderStock(db, existing.items_json);
    }

    const { resolvedItems, totalAmount } = resolveAndMaybeDeductItems(db, items, {
      deductStock: existing.stock_deducted === 1,
    });

    db.prepare('UPDATE orders SET items_json = ?, total_amount = ? WHERE id = ?').run(
      JSON.stringify(resolvedItems),
      totalAmount,
      orderId
    );
    db.exec('COMMIT;');

    return res.status(200).json({ order: fetchEnrichedOrderById(db, orderId) });
  } catch (error) {
    db.exec('ROLLBACK;');
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    throw error;
  }
});

/**
 * POST /api/pharmacist/orders/:id/clarify
 * Send a clarification message to the patient and move order to clarification_needed.
 */
router.post('/orders/:id/clarify', (req, res) => {
  const orderId = Number(req.params.id);
  const message = String(req.body?.message || '').trim();

  if (!Number.isInteger(orderId) || orderId <= 0) {
    return res.status(400).json({ error: 'Invalid order ID.' });
  }
  if (!message) {
    return res.status(400).json({ error: 'Please enter a clarification message for the patient.' });
  }

  const db = getDb();
  const existing = db.prepare('SELECT id FROM orders WHERE id = ?').get(orderId);
  if (!existing) {
    return res.status(404).json({ error: 'Order not found.' });
  }

  db.prepare(
    "UPDATE orders SET status = 'clarification_needed', clarification_note = ? WHERE id = ?"
  ).run(message, orderId);

  return res.status(200).json({ order: fetchEnrichedOrderById(db, orderId) });
});

/**
 * POST /api/pharmacist/orders/:id/approve
 * Confirm edited items, approve prescription + order, and deduct FEFO batch stock.
 */
router.post('/orders/:id/approve', (req, res) => {
  const orderId = Number(req.params.id);
  const { items } = req.body || {};

  if (!Number.isInteger(orderId) || orderId <= 0) {
    return res.status(400).json({ error: 'Invalid order ID.' });
  }

  const db = getDb();
  const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  if (!existing) {
    return res.status(404).json({ error: 'Order not found.' });
  }

  let inputItems = items;
  if (!inputItems) {
    try {
      inputItems = JSON.parse(existing.items_json);
    } catch {
      inputItems = [];
    }
  }

  db.exec('BEGIN;');
  try {
    if (existing.stock_deducted === 1) {
      restoreOrderStock(db, existing.items_json);
    }

    const { resolvedItems, totalAmount } = resolveAndMaybeDeductItems(db, inputItems, {
      deductStock: true,
    });

    db.prepare(
      `UPDATE orders
       SET items_json = ?, total_amount = ?, status = 'approved', stock_deducted = 1, clarification_note = NULL
       WHERE id = ?`
    ).run(JSON.stringify(resolvedItems), totalAmount, orderId);

    if (existing.prescription_id) {
      db.prepare("UPDATE prescriptions SET status = 'approved' WHERE id = ?").run(
        existing.prescription_id
      );
    }

    db.exec('COMMIT;');
    return res.status(200).json({ order: fetchEnrichedOrderById(db, orderId) });
  } catch (error) {
    db.exec('ROLLBACK;');
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    throw error;
  }
});

/**
 * PATCH /api/pharmacist/prescriptions/:id
 */
router.patch('/prescriptions/:id', (req, res) => {
  const rxId = Number(req.params.id);
  const { status, notes } = req.body || {};

  if (!Number.isInteger(rxId) || rxId <= 0) {
    return res.status(400).json({ error: 'Invalid prescription ID.' });
  }
  if (!['approved', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'Status must be approved or rejected.' });
  }

  const db = getDb();
  const existing = db.prepare('SELECT * FROM prescriptions WHERE id = ?').get(rxId);
  if (!existing) {
    return res.status(404).json({ error: 'Prescription not found.' });
  }

  const nextNotes =
    typeof notes === 'string' && notes.trim() ? notes.trim() : existing.notes;

  db.exec('BEGIN;');
  try {
    const updatedRx = db
      .prepare('UPDATE prescriptions SET status = ?, notes = ? WHERE id = ? RETURNING *')
      .get(status, nextNotes, rxId);

    const linkedOrders = db
      .prepare(
        "SELECT * FROM orders WHERE prescription_id = ? AND status IN ('awaiting_rx_review', 'clarification_needed')"
      )
      .all(rxId);

    if (status === 'approved') {
      for (const order of linkedOrders) {
        if (order.stock_deducted === 0) {
          let parsed = [];
          try {
            parsed = JSON.parse(order.items_json);
          } catch {
            parsed = [];
          }
          const { resolvedItems, totalAmount } = resolveAndMaybeDeductItems(db, parsed, {
            deductStock: true,
          });
          db.prepare(
            "UPDATE orders SET items_json = ?, total_amount = ?, status = 'approved', stock_deducted = 1 WHERE id = ?"
          ).run(JSON.stringify(resolvedItems), totalAmount, order.id);
        } else {
          db.prepare("UPDATE orders SET status = 'approved' WHERE id = ?").run(order.id);
        }
      }
    } else if (status === 'rejected') {
      for (const order of linkedOrders) {
        if (order.stock_deducted === 1) {
          restoreOrderStock(db, order.items_json);
        }
        db.prepare(
          "UPDATE orders SET status = 'rejected', stock_deducted = 0 WHERE id = ?"
        ).run(order.id);
      }
    }

    db.exec('COMMIT;');
    res.status(200).json({ prescription: updatedRx });
  } catch (error) {
    db.exec('ROLLBACK;');
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    throw error;
  }
});

/**
 * PATCH /api/pharmacist/orders/:id/status
 * Update fulfillment or rejection status safely respecting stock_deducted.
 */
router.patch('/orders/:id/status', (req, res) => {
  const orderId = Number(req.params.id);
  const { status, note } = req.body || {};

  if (!Number.isInteger(orderId) || orderId <= 0) {
    return res.status(400).json({ error: 'Invalid order ID.' });
  }
  if (!ALLOWED_ORDER_STATUSES.includes(status)) {
    return res.status(400).json({ error: 'Invalid order status.' });
  }

  const db = getDb();
  const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  if (!existing) {
    return res.status(404).json({ error: 'Order not found.' });
  }

  const willBeCancelledOrRejected = ['rejected', 'cancelled'].includes(status);
  const willBeFulfilled = ['approved', 'packed', 'dispatched', 'delivered'].includes(status);

  db.exec('BEGIN;');
  try {
    let nextStockDeducted = existing.stock_deducted;

    if (existing.stock_deducted === 1 && willBeCancelledOrRejected) {
      restoreOrderStock(db, existing.items_json);
      nextStockDeducted = 0;
    } else if (existing.stock_deducted === 0 && willBeFulfilled) {
      let parsed = [];
      try {
        parsed = JSON.parse(existing.items_json);
      } catch {
        parsed = [];
      }
      const { resolvedItems, totalAmount } = resolveAndMaybeDeductItems(db, parsed, {
        deductStock: true,
      });
      db.prepare('UPDATE orders SET items_json = ?, total_amount = ? WHERE id = ?').run(
        JSON.stringify(resolvedItems),
        totalAmount,
        orderId
      );
      nextStockDeducted = 1;
    }

    if (existing.prescription_id && status === 'approved') {
      db.prepare("UPDATE prescriptions SET status = 'approved' WHERE id = ?").run(
        existing.prescription_id
      );
    }

    if (existing.prescription_id && status === 'rejected') {
      const rxNoteUpdate =
        typeof note === 'string' && note.trim()
          ? `Rejected: ${note.trim()}`
          : 'Rejected by pharmacist during order verification';
      db.prepare("UPDATE prescriptions SET status = 'rejected', notes = ? WHERE id = ?").run(
        rxNoteUpdate,
        existing.prescription_id
      );
    }

    db.prepare('UPDATE orders SET status = ?, stock_deducted = ? WHERE id = ?').run(
      status,
      nextStockDeducted,
      orderId
    );
    db.exec('COMMIT;');

    return res.status(200).json({ order: fetchEnrichedOrderById(db, orderId) });
  } catch (error) {
    db.exec('ROLLBACK;');
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    throw error;
  }
});

/**
 * Helper: parse a CSV string (handles quoted commas) into header-keyed row objects.
 */
function parseCsvRows(csvText) {
  const lines = String(csvText || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return [];
  }

  const splitLine = (line) => {
    const out = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        out.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    out.push(current.trim());
    return out;
  };

  const headers = splitLine(lines[0]).map((h) => h.toLowerCase().replace(/\s+/g, '_'));
  return lines.slice(1).map((line) => {
    const values = splitLine(line);
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = values[idx] ?? '';
    });
    return obj;
  });
}

/**
 * POST /api/pharmacist/inventory/restock
 * Quick 2-click restock for an existing batch row.
 */
router.post('/inventory/restock', (req, res) => {
  const batchId = Number(req.body?.batch_id);
  const addQty = Number(req.body?.add_qty);

  if (!Number.isInteger(batchId) || batchId <= 0) {
    return res.status(400).json({ error: 'Valid batch ID is required.' });
  }
  if (!Number.isInteger(addQty) || addQty <= 0) {
    return res.status(400).json({ error: 'Restock quantity must be a positive whole number.' });
  }

  const db = getDb();
  const updated = db
    .prepare('UPDATE batches SET stock_qty = stock_qty + ? WHERE id = ? RETURNING *')
    .get(addQty, batchId);

  if (!updated) {
    return res.status(404).json({ error: 'Batch record not found.' });
  }

  return res.status(200).json({ batch: updated });
});

/**
 * POST /api/pharmacist/inventory/add-stock
 * Add a new batch to an existing medicine OR create a new product + batch.
 */
router.post('/inventory/add-stock', (req, res) => {
  const {
    medicine_id,
    name,
    generic_salt,
    manufacturer = 'MedCare Pharmacy',
    pack_size = '1 Unit / Strip',
    category = 'OTC Medicines',
    rx_required = 0,
    dosage_tag = 'Tablet',
    storage_tag = 'Store in cool, dry place',
    mrp,
    selling_price,
    image_url = null,
    batch_number,
    expiry_date,
    stock_qty,
  } = req.body || {};

  const cleanBatch = String(batch_number || '').trim().toUpperCase();
  const cleanExpiry = String(expiry_date || '').trim();
  const qty = Number(stock_qty);

  if (!cleanBatch) {
    return res.status(400).json({ error: 'Batch number is required.' });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanExpiry)) {
    return res.status(400).json({ error: 'Expiry date must be in YYYY-MM-DD format.' });
  }
  if (!Number.isInteger(qty) || qty <= 0) {
    return res.status(400).json({ error: 'Stock quantity must be a positive whole number.' });
  }

  const db = getDb();
  db.exec('BEGIN;');
  try {
    let targetMedId = Number(medicine_id);

    if (Number.isInteger(targetMedId) && targetMedId > 0) {
      const existingMed = db.prepare('SELECT id FROM medicines WHERE id = ?').get(targetMedId);
      if (!existingMed) {
        db.exec('ROLLBACK;');
        return res.status(404).json({ error: 'Selected medicine/product not found.' });
      }
    } else {
      const cleanName = String(name || '').trim();
      const cleanSalt = String(generic_salt || '').trim();
      const numMrp = Number(mrp);
      const numPrice = Number(selling_price);

      if (!cleanName || !cleanSalt) {
        db.exec('ROLLBACK;');
        return res.status(400).json({
          error: 'Product name and active salt / description are required for a new item.',
        });
      }
      if (!Number.isFinite(numMrp) || numMrp <= 0 || !Number.isFinite(numPrice) || numPrice <= 0) {
        db.exec('ROLLBACK;');
        return res.status(400).json({ error: 'Valid positive MRP and selling price are required.' });
      }

      const upsertedMed = db
        .prepare(
          `INSERT INTO medicines (
             name, generic_salt, manufacturer, pack_size, category,
             rx_required, dosage_tag, storage_tag, mrp, selling_price, image_url
           )
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(name) DO UPDATE SET
             generic_salt = excluded.generic_salt,
             manufacturer = excluded.manufacturer,
             pack_size = excluded.pack_size,
             category = excluded.category,
             rx_required = excluded.rx_required,
             dosage_tag = excluded.dosage_tag,
             storage_tag = excluded.storage_tag,
             mrp = excluded.mrp,
             selling_price = excluded.selling_price,
             image_url = COALESCE(excluded.image_url, medicines.image_url)
           RETURNING id`
        )
        .get(
          cleanName,
          cleanSalt,
          String(manufacturer || 'MedCare Pharmacy').trim(),
          String(pack_size || '1 Unit / Strip').trim(),
          String(category || 'Pain & Fever').trim(),
          rx_required === true || Number(rx_required) === 1 ? 1 : 0,
          String(dosage_tag || 'Tablet').trim(),
          String(storage_tag || 'Cool & dry place').trim(),
          numMrp,
          numPrice,
          image_url ? String(image_url).trim() : null
        );
      targetMedId = upsertedMed.id;
    }

    const batch = db
      .prepare(
        `INSERT INTO batches (medicine_id, batch_number, expiry_date, stock_qty)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(medicine_id, batch_number) DO UPDATE SET
           expiry_date = excluded.expiry_date,
           stock_qty = batches.stock_qty + excluded.stock_qty
         RETURNING *`
      )
      .get(targetMedId, cleanBatch, cleanExpiry, qty);

    db.exec('COMMIT;');
    return res.status(201).json({ medicine_id: targetMedId, batch });
  } catch (error) {
    db.exec('ROLLBACK;');
    throw error;
  }
});

/**
 * POST /api/pharmacist/inventory/import-csv
 * Bulk import products & batches from CSV text or parsed row array.
 */
router.post('/inventory/import-csv', (req, res) => {
  const rawRows = Array.isArray(req.body?.rows)
    ? req.body.rows
    : parseCsvRows(req.body?.csvText || '');

  if (rawRows.length === 0) {
    return res.status(400).json({
      error:
        'No valid CSV rows found. Include header row: name,generic_salt,manufacturer,pack_size,category,rx_required,dosage_tag,storage_tag,mrp,selling_price,batch_number,expiry_date,stock_qty',
    });
  }

  const db = getDb();
  const upsertMed = db.prepare(`
    INSERT INTO medicines (
      name, generic_salt, manufacturer, pack_size, category,
      rx_required, dosage_tag, storage_tag, mrp, selling_price, image_url
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(name) DO UPDATE SET
      generic_salt = excluded.generic_salt,
      manufacturer = excluded.manufacturer,
      pack_size = excluded.pack_size,
      category = excluded.category,
      rx_required = excluded.rx_required,
      dosage_tag = excluded.dosage_tag,
      storage_tag = excluded.storage_tag,
      mrp = excluded.mrp,
      selling_price = excluded.selling_price
    RETURNING id
  `);

  const upsertBatch = db.prepare(`
    INSERT INTO batches (medicine_id, batch_number, expiry_date, stock_qty)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(medicine_id, batch_number) DO UPDATE SET
      expiry_date = excluded.expiry_date,
      stock_qty = batches.stock_qty + excluded.stock_qty
  `);

  db.exec('BEGIN;');
  try {
    let importedCount = 0;

    for (let idx = 0; idx < rawRows.length; idx += 1) {
      const r = rawRows[idx];
      const name = String(r.name || r.medicine_name || '').trim();
      const salt = String(r.generic_salt || r.salt || '').trim();
      const batchNo = String(r.batch_number || '').trim().toUpperCase();
      const expiry = String(r.expiry_date || '').trim();
      const qty = Number(r.stock_qty);
      const mrp = Number(r.mrp);
      const sellingPrice = Number(r.selling_price || r.price || r.mrp);

      if (!name || !salt || !batchNo || !/^\d{4}-\d{2}-\d{2}$/.test(expiry)) {
        db.exec('ROLLBACK;');
        return res.status(400).json({
          error: `Row ${idx + 1} (${name || 'unnamed'}) is missing required fields (name, generic_salt, batch_number, YYYY-MM-DD expiry_date).`,
        });
      }
      if (!Number.isInteger(qty) || qty <= 0 || !Number.isFinite(mrp) || mrp <= 0 || !Number.isFinite(sellingPrice) || sellingPrice <= 0) {
        db.exec('ROLLBACK;');
        return res.status(400).json({
          error: `Row ${idx + 1} (${name}) must have positive mrp, selling_price, and integer stock_qty.`,
        });
      }

      const rxFlag =
        String(r.rx_required || '0')
          .trim()
          .toLowerCase();
      const rxVal = rxFlag === '1' || rxFlag === 'true' || rxFlag === 'yes' ? 1 : 0;

      const { id: medId } = upsertMed.get(
        name,
        salt,
        String(r.manufacturer || 'MedCare Pharmacy').trim(),
        String(r.pack_size || '1 Pack').trim(),
        String(r.category || 'Pain & Fever').trim(),
        rxVal,
        String(r.dosage_tag || 'Tablet').trim(),
        String(r.storage_tag || 'Cool & dry place').trim(),
        mrp,
        sellingPrice,
        r.image_url ? String(r.image_url).trim() : null
      );

      upsertBatch.run(medId, batchNo, expiry, qty);
      importedCount += 1;
    }

    db.exec('COMMIT;');
    return res.status(200).json({ importedCount });
  } catch (error) {
    db.exec('ROLLBACK;');
    throw error;
  }
});

export default router;
