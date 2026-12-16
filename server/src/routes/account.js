import { Router } from 'express';
import { getDb } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

function getAddressesForUser(db, userId) {
  return db
    .prepare(
      `SELECT id, user_id, label, recipient_name, phone, address_line, city, pincode, is_default, created_at
       FROM saved_addresses
       WHERE user_id = ?
       ORDER BY is_default DESC, id DESC`
    )
    .all(userId);
}

/**
 * GET /api/account
 * Return authenticated patient's profile, saved addresses, prescriptions, and order history.
 */
router.get('/', (req, res) => {
  const db = getDb();
  const userId = req.user.id;

  const profile = db
    .prepare(
      `SELECT id, user_id, full_name, age, relation, address, created_at
       FROM patient_profiles
       WHERE user_id = ?
       ORDER BY id ASC
       LIMIT 1`
    )
    .get(userId);

  const addresses = getAddressesForUser(db, userId);

  const prescriptions = db
    .prepare(
      `SELECT id, user_id, file_url, notes, status, created_at
       FROM prescriptions
       WHERE user_id = ?
       ORDER BY created_at DESC, id DESC`
    )
    .all(userId);

  const rawOrders = db
    .prepare(
      `SELECT o.id, o.user_id, o.prescription_id, o.items_json, o.delivery_type,
              o.address, o.total_amount, o.status, o.clarification_note, o.created_at,
              p.status AS prescription_status, p.notes AS prescription_notes
       FROM orders o
       LEFT JOIN prescriptions p ON p.id = o.prescription_id
       WHERE o.user_id = ?
       ORDER BY o.created_at DESC, o.id DESC`
    )
    .all(userId);

  const medMetaRows = db
    .prepare('SELECT id, category, dosage_tag, image_url FROM medicines')
    .all();
  const medMetaById = new Map(medMetaRows.map((m) => [m.id, m]));

  const orders = rawOrders.map((order) => {
    let items = [];
    try {
      items = JSON.parse(order.items_json);
    } catch {
      items = [];
    }
    const enrichedItems = items.map((item) => {
      const meta = medMetaById.get(Number(item.medicine_id));
      return {
        ...item,
        category: item.category || meta?.category || null,
        dosage_tag: item.dosage_tag || meta?.dosage_tag || null,
        image_url: item.image_url || meta?.image_url || null,
      };
    });
    return {
      id: order.id,
      user_id: order.user_id,
      prescription_id: order.prescription_id,
      prescription_status: order.prescription_status,
      prescription_notes: order.prescription_notes,
      items: enrichedItems,
      delivery_type: order.delivery_type,
      address: order.address,
      total_amount: order.total_amount,
      status: order.status,
      clarification_note: order.clarification_note ?? null,
      created_at: order.created_at,
    };
  });

  res.status(200).json({
    user: req.user,
    profile: profile || null,
    addresses,
    prescriptions,
    orders,
  });
});

/**
 * PUT /api/account/profile
 * Update user account details and primary patient_profiles record.
 */
router.put('/profile', (req, res) => {
  const { name, phone, full_name, age, relation, address } = req.body || {};
  const cleanName = String(full_name || name || '').trim();
  const cleanPhone = phone ? String(phone).trim() : null;
  const cleanRelation = String(relation || 'Self').trim() || 'Self';
  const cleanAddress = String(address || '').trim();
  const parsedAge = age === '' || age === null || age === undefined ? null : Number(age);

  if (!cleanName) {
    return res.status(400).json({ error: 'Full name is required.' });
  }
  if (parsedAge !== null && (!Number.isInteger(parsedAge) || parsedAge < 0 || parsedAge > 130)) {
    return res.status(400).json({ error: 'Please enter a valid age.' });
  }

  const db = getDb();
  const userId = req.user.id;

  if (cleanPhone) {
    const conflict = db
      .prepare('SELECT id FROM users WHERE phone = ? AND id != ?')
      .get(cleanPhone, userId);
    if (conflict) {
      return res.status(400).json({ error: 'That phone number is already in use.' });
    }
  }

  db.exec('BEGIN;');
  try {
    const updatedUser = db
      .prepare(
        `UPDATE users
         SET name = ?, phone = ?
         WHERE id = ?
         RETURNING id, name, phone, email, role, created_at`
      )
      .get(String(name || cleanName).trim(), cleanPhone, userId);

    const existingProfile = db
      .prepare('SELECT id FROM patient_profiles WHERE user_id = ? ORDER BY id ASC LIMIT 1')
      .get(userId);

    let updatedProfile;
    if (existingProfile) {
      updatedProfile = db
        .prepare(
          `UPDATE patient_profiles
           SET full_name = ?, age = ?, relation = ?, address = ?
           WHERE id = ?
           RETURNING id, user_id, full_name, age, relation, address, created_at`
        )
        .get(cleanName, parsedAge, cleanRelation, cleanAddress, existingProfile.id);
    } else {
      updatedProfile = db
        .prepare(
          `INSERT INTO patient_profiles (user_id, full_name, age, relation, address)
           VALUES (?, ?, ?, ?, ?)
           RETURNING id, user_id, full_name, age, relation, address, created_at`
        )
        .get(userId, cleanName, parsedAge, cleanRelation, cleanAddress);
    }

    db.exec('COMMIT;');
    res.status(200).json({ user: updatedUser, profile: updatedProfile });
  } catch (error) {
    db.exec('ROLLBACK;');
    throw error;
  }
});

/**
 * GET /api/account/addresses
 */
router.get('/addresses', (req, res) => {
  const db = getDb();
  res.status(200).json({ addresses: getAddressesForUser(db, req.user.id) });
});

/**
 * POST /api/account/addresses
 * Add a saved delivery address for the authenticated user.
 */
router.post('/addresses', (req, res) => {
  const { label, recipient_name, phone, address_line, city, pincode, is_default } = req.body || {};

  const cleanLabel = String(label || 'Home').trim() || 'Home';
  const cleanRecipient = String(recipient_name || '').trim();
  const cleanPhone = String(phone || '').trim();
  const cleanAddressLine = String(address_line || '').trim();
  const cleanCity = String(city || '').trim();
  const cleanPincode = String(pincode || '').trim();

  if (!cleanRecipient || !cleanPhone || !cleanAddressLine || !cleanCity || !cleanPincode) {
    return res.status(400).json({
      error: 'Recipient name, phone, address line, city, and pincode are required.',
    });
  }

  const db = getDb();
  const userId = req.user.id;
  const existingCount = db
    .prepare('SELECT COUNT(*) AS count FROM saved_addresses WHERE user_id = ?')
    .get(userId).count;

  const makeDefault = Boolean(is_default) || existingCount === 0 ? 1 : 0;

  db.exec('BEGIN;');
  try {
    if (makeDefault === 1) {
      db.prepare('UPDATE saved_addresses SET is_default = 0 WHERE user_id = ?').run(userId);
    }

    const address = db
      .prepare(
        `INSERT INTO saved_addresses (
           user_id, label, recipient_name, phone, address_line, city, pincode, is_default
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         RETURNING id, user_id, label, recipient_name, phone, address_line, city, pincode, is_default, created_at`
      )
      .get(
        userId,
        cleanLabel,
        cleanRecipient,
        cleanPhone,
        cleanAddressLine,
        cleanCity,
        cleanPincode,
        makeDefault
      );

    db.exec('COMMIT;');
    res.status(201).json({ address, addresses: getAddressesForUser(db, userId) });
  } catch (error) {
    db.exec('ROLLBACK;');
    throw error;
  }
});

/**
 * PATCH /api/account/addresses/:id/default
 */
router.patch('/addresses/:id/default', (req, res) => {
  const addressId = Number(req.params.id);
  if (!Number.isInteger(addressId)) {
    return res.status(400).json({ error: 'Invalid address id.' });
  }

  const db = getDb();
  const userId = req.user.id;
  const existing = db
    .prepare('SELECT id FROM saved_addresses WHERE id = ? AND user_id = ?')
    .get(addressId, userId);

  if (!existing) {
    return res.status(404).json({ error: 'Address not found.' });
  }

  db.exec('BEGIN;');
  try {
    db.prepare('UPDATE saved_addresses SET is_default = 0 WHERE user_id = ?').run(userId);
    db.prepare('UPDATE saved_addresses SET is_default = 1 WHERE id = ? AND user_id = ?').run(
      addressId,
      userId
    );
    db.exec('COMMIT;');
  } catch (error) {
    db.exec('ROLLBACK;');
    throw error;
  }

  res.status(200).json({ addresses: getAddressesForUser(db, userId) });
});

/**
 * DELETE /api/account/addresses/:id
 */
router.delete('/addresses/:id', (req, res) => {
  const addressId = Number(req.params.id);
  if (!Number.isInteger(addressId)) {
    return res.status(400).json({ error: 'Invalid address id.' });
  }

  const db = getDb();
  const userId = req.user.id;
  const result = db
    .prepare('DELETE FROM saved_addresses WHERE id = ? AND user_id = ?')
    .run(addressId, userId);

  if (result.changes === 0) {
    return res.status(404).json({ error: 'Address not found.' });
  }

  res.status(200).json({ addresses: getAddressesForUser(db, userId) });
});

export default router;
