import { Router } from 'express';
import { getDb } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

const STORE_PICKUP_ADDRESS =
  'MedCare Pharmacy Store — 100 Feet Road, Indiranagar, Bengaluru 560038';

function formatOrderRow(order, medMetaById = null) {
  let items = [];
  try {
    items = JSON.parse(order.items_json);
  } catch {
    items = [];
  }
  if (medMetaById) {
    items = items.map((item) => {
      const meta = medMetaById.get(Number(item.medicine_id));
      return {
        ...item,
        category: item.category || meta?.category || null,
        dosage_tag: item.dosage_tag || meta?.dosage_tag || null,
        image_url: item.image_url || meta?.image_url || null,
      };
    });
  }
  return {
    id: order.id,
    user_id: order.user_id,
    patient_name: order.patient_name ?? null,
    patient_phone: order.patient_phone ?? null,
    patient_email: order.patient_email ?? null,
    prescription_id: order.prescription_id,
    prescription_status: order.prescription_status ?? null,
    prescription_notes: order.prescription_notes ?? null,
    prescription_file_url: order.prescription_file_url ?? null,
    items,
    delivery_type: order.delivery_type,
    address: order.address,
    total_amount: order.total_amount,
    status: order.status,
    clarification_note: order.clarification_note ?? null,
    stock_deducted: Boolean(order.stock_deducted),
    created_at: order.created_at,
  };
}

/**
 * POST /api/orders
 * Create an order with OTC vs. Rx gatekeeping.
 * OTC / pre-approved orders deduct FEFO batch stock immediately;
 * orders awaiting Rx review reserve verification and deduct stock upon pharmacist approval.
 */
router.post('/', (req, res) => {
  const { items, delivery_type = 'delivery', address = '', prescription_id } = req.body || {};

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Cart is empty. Add at least one medicine.' });
  }

  if (!['delivery', 'pickup'].includes(delivery_type)) {
    return res.status(400).json({ error: 'Delivery type must be delivery or pickup.' });
  }

  const resolvedAddress =
    delivery_type === 'pickup' ? STORE_PICKUP_ADDRESS : String(address || '').trim();

  if (delivery_type === 'delivery' && !resolvedAddress) {
    return res.status(400).json({ error: 'Please select or enter a delivery address.' });
  }

  const db = getDb();
  const findMedicine = db.prepare(`
    SELECT id, name, generic_salt, pack_size, category, dosage_tag, image_url, rx_required, mrp, selling_price
    FROM medicines
    WHERE id = ?
  `);
  const findBatches = db.prepare(`
    SELECT id, batch_number, expiry_date, stock_qty
    FROM batches
    WHERE medicine_id = ? AND stock_qty > 0
    ORDER BY expiry_date ASC, id ASC
  `);
  const deductBatch = db.prepare('UPDATE batches SET stock_qty = stock_qty - ? WHERE id = ?');

  db.exec('BEGIN;');
  try {
    const resolvedItems = [];
    let anyRxRequired = false;
    let totalAmount = 0;

    const qtyByMedicine = new Map();
    for (const rawItem of items) {
      const medId = Number(rawItem.medicine_id ?? rawItem.id);
      const qty = Number(rawItem.qty);
      if (!Number.isInteger(medId) || medId <= 0 || !Number.isInteger(qty) || qty <= 0) {
        db.exec('ROLLBACK;');
        return res.status(400).json({ error: 'Invalid medicine ID or quantity in cart.' });
      }
      qtyByMedicine.set(medId, (qtyByMedicine.get(medId) || 0) + qty);
    }

    const pendingBatchDeductions = [];

    for (const [medId, qty] of qtyByMedicine.entries()) {
      const med = findMedicine.get(medId);
      if (!med) {
        db.exec('ROLLBACK;');
        return res.status(404).json({ error: `Medicine #${medId} not found.` });
      }

      const batches = findBatches.all(medId);
      const available = batches.reduce((sum, b) => sum + Number(b.stock_qty), 0);
      if (available < qty) {
        db.exec('ROLLBACK;');
        return res.status(400).json({
          error: `Insufficient stock for ${med.name}. Available: ${available}, requested: ${qty}.`,
        });
      }

      let remaining = qty;
      const primaryBatch = batches[0] || null;
      for (const batch of batches) {
        if (remaining <= 0) break;
        const take = Math.min(remaining, Number(batch.stock_qty));
        pendingBatchDeductions.push({ batchId: batch.id, take });
        remaining -= take;
      }

      if (med.rx_required === 1) {
        anyRxRequired = true;
      }

      const lineTotal = Number(med.selling_price) * qty;
      totalAmount += lineTotal;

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

    let linkedPrescription = null;
    if (anyRxRequired) {
      const rxId = Number(prescription_id);
      if (!Number.isInteger(rxId) || rxId <= 0) {
        db.exec('ROLLBACK;');
        return res.status(400).json({
          error:
            'Rx Required: Please upload a prescription or choose an existing prescription from your account.',
        });
      }

      linkedPrescription = db
        .prepare('SELECT id, user_id, file_url, notes, status FROM prescriptions WHERE id = ? AND user_id = ?')
        .get(rxId, req.user.id);

      if (!linkedPrescription) {
        db.exec('ROLLBACK;');
        return res.status(400).json({ error: 'Selected prescription was not found in your account.' });
      }
      if (linkedPrescription.status === 'rejected') {
        db.exec('ROLLBACK;');
        return res.status(400).json({
          error: 'This prescription was rejected by a pharmacist. Please upload a valid prescription.',
        });
      }
    } else if (prescription_id) {
      const rxId = Number(prescription_id);
      if (Number.isInteger(rxId) && rxId > 0) {
        linkedPrescription = db
          .prepare('SELECT id, user_id, file_url, notes, status FROM prescriptions WHERE id = ? AND user_id = ?')
          .get(rxId, req.user.id);
      }
    }

    let initialStatus = 'pending';
    let shouldDeductNow = 1;
    if (anyRxRequired) {
      if (linkedPrescription?.status === 'approved') {
        initialStatus = 'approved';
        shouldDeductNow = 1;
      } else {
        initialStatus = 'awaiting_rx_review';
        shouldDeductNow = 0;
      }
    }

    if (shouldDeductNow === 1) {
      for (const { batchId, take } of pendingBatchDeductions) {
        deductBatch.run(take, batchId);
      }
    }

    const roundedTotal = Number(totalAmount.toFixed(2));
    const inserted = db
      .prepare(
        `INSERT INTO orders (
           user_id, prescription_id, items_json, delivery_type, address, total_amount, status, stock_deducted
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         RETURNING id`
      )
      .get(
        req.user.id,
        linkedPrescription ? linkedPrescription.id : null,
        JSON.stringify(resolvedItems),
        delivery_type,
        resolvedAddress,
        roundedTotal,
        initialStatus,
        shouldDeductNow
      );

    db.exec('COMMIT;');

    const fullOrder = db
      .prepare(
        `SELECT o.*, p.status AS prescription_status, p.notes AS prescription_notes, p.file_url AS prescription_file_url
         FROM orders o
         LEFT JOIN prescriptions p ON p.id = o.prescription_id
         WHERE o.id = ?`
      )
      .get(inserted.id);

    return res.status(201).json({ order: formatOrderRow(fullOrder) });
  } catch (error) {
    db.exec('ROLLBACK;');
    throw error;
  }
});

/**
 * GET /api/orders
 * List orders for the authenticated user.
 */
router.get('/', (req, res) => {
  const db = getDb();
  const medMetaById = new Map(
    db
      .prepare('SELECT id, category, dosage_tag, image_url FROM medicines')
      .all()
      .map((m) => [m.id, m])
  );
  const rows = db
    .prepare(
      `SELECT o.*, p.status AS prescription_status, p.notes AS prescription_notes, p.file_url AS prescription_file_url
       FROM orders o
       LEFT JOIN prescriptions p ON p.id = o.prescription_id
       WHERE o.user_id = ?
       ORDER BY o.created_at DESC, o.id DESC`
    )
    .all(req.user.id);

  res.status(200).json({ orders: rows.map((row) => formatOrderRow(row, medMetaById)) });
});

/**
 * GET /api/orders/:id
 * Fetch a single order for tracking (owner or pharmacist/admin).
 */
router.get('/:id', (req, res) => {
  const orderId = Number(req.params.id);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    return res.status(400).json({ error: 'Invalid order ID.' });
  }

  const db = getDb();
  const row = db
    .prepare(
      `SELECT o.*,
              u.name AS patient_name,
              u.phone AS patient_phone,
              u.email AS patient_email,
              p.status AS prescription_status,
              p.notes AS prescription_notes,
              p.file_url AS prescription_file_url
       FROM orders o
       JOIN users u ON u.id = o.user_id
       LEFT JOIN prescriptions p ON p.id = o.prescription_id
       WHERE o.id = ?`
    )
    .get(orderId);

  if (!row) {
    return res.status(404).json({ error: 'Order not found.' });
  }

  const isStaff = ['pharmacist', 'admin'].includes(req.user.role);
  if (row.user_id !== req.user.id && !isStaff) {
    return res.status(403).json({ error: 'You do not have permission to view this order.' });
  }

  const medMetaById = new Map(
    db
      .prepare('SELECT id, category, dosage_tag, image_url FROM medicines')
      .all()
      .map((m) => [m.id, m])
  );

  return res.status(200).json({ order: formatOrderRow(row, medMetaById) });
});

export default router;
