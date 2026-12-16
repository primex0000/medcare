import { randomInt } from 'node:crypto';
import { Router } from 'express';
import { getDb } from '../db/database.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { signToken } from '../utils/token.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

function extractDigits(phone) {
  return String(phone || '').replace(/\D/g, '');
}

function normalizePhone(phone) {
  const digits = extractDigits(phone);
  if (digits.length === 10) {
    return `+91-${digits}`;
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+91-${digits.slice(2)}`;
  }
  return String(phone || '').trim();
}

function findUserByPhone(db, rawPhone) {
  const digits = extractDigits(rawPhone);
  const last10 = digits.length >= 10 ? digits.slice(-10) : digits;
  return db
    .prepare(
      `SELECT id, name, phone, email, role, created_at
       FROM users
       WHERE REPLACE(REPLACE(REPLACE(COALESCE(phone, ''), '-', ''), ' ', ''), '+', '') LIKE ?`
    )
    .get(`%${last10}`);
}

function sanitizeUser(user) {
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    email: user.email,
    role: user.role,
    created_at: user.created_at,
  };
}

/**
 * POST /api/auth/request-otp
 * Generate and store a 6-digit mock/dev OTP for customer mobile sign-in.
 */
router.post('/request-otp', (req, res) => {
  const { phone } = req.body || {};
  const digits = extractDigits(phone);

  if (digits.length < 10 || digits.length > 15) {
    return res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
  }

  const normalizedPhone = normalizePhone(phone);
  const code = String(randomInt(100000, 999999));
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  const db = getDb();
  const existingUser = findUserByPhone(db, normalizedPhone);
  if (existingUser && existingUser.role !== 'patient') {
    return res.status(403).json({
      error: 'Staff accounts must sign in using Staff Login with email and password.',
    });
  }

  db.prepare('UPDATE otp_codes SET used = 1 WHERE phone = ? AND used = 0').run(normalizedPhone);
  db.prepare('INSERT INTO otp_codes (phone, code, expires_at) VALUES (?, ?, ?)').run(
    normalizedPhone,
    code,
    expiresAt
  );

  console.log(`[MedCare DEV OTP] Phone: ${normalizedPhone} | OTP: ${code}`);

  const payload = {
    message: 'OTP generated successfully.',
    phone: normalizedPhone,
    expiresInSeconds: 600,
  };

  if (process.env.NODE_ENV !== 'production') {
    payload.devOtp = code;
  }

  return res.status(200).json(payload);
});

/**
 * POST /api/auth/verify-otp
 * Verify mobile OTP and issue a JWT token for the patient account.
 */
router.post('/verify-otp', (req, res) => {
  const { phone, otp } = req.body || {};
  const digits = extractDigits(phone);
  const cleanOtp = String(otp || '').trim();

  if (digits.length < 10) {
    return res.status(400).json({ error: 'Valid mobile number is required.' });
  }
  if (!/^\d{6}$/.test(cleanOtp)) {
    return res.status(400).json({ error: 'Please enter the 6-digit OTP code.' });
  }

  const normalizedPhone = normalizePhone(phone);
  const db = getDb();

  const otpRecord = db
    .prepare(
      `SELECT id, code, expires_at
       FROM otp_codes
       WHERE phone = ? AND used = 0
       ORDER BY id DESC
       LIMIT 1`
    )
    .get(normalizedPhone);

  if (!otpRecord || otpRecord.code !== cleanOtp) {
    return res.status(401).json({ error: 'Invalid OTP code. Please try again.' });
  }

  if (new Date(otpRecord.expires_at).getTime() < Date.now()) {
    return res.status(401).json({ error: 'OTP has expired. Please request a new code.' });
  }

  db.prepare('UPDATE otp_codes SET used = 1 WHERE id = ?').run(otpRecord.id);

  let user = findUserByPhone(db, normalizedPhone);

  if (user && user.role !== 'patient') {
    return res.status(403).json({
      error: 'Staff accounts must sign in using Staff Login.',
    });
  }

  if (!user) {
    const suffix = digits.slice(-10);
    const placeholderEmail = `patient.${suffix}@mobile.medcare.local`;
    const randomPassHash = hashPassword(`otp-${suffix}-${Date.now()}`);
    const defaultName = `Patient (${suffix.slice(-4)})`;

    db.exec('BEGIN;');
    try {
      const created = db
        .prepare(
          `INSERT INTO users (name, phone, email, password_hash, role)
           VALUES (?, ?, ?, ?, 'patient')
           RETURNING id, name, phone, email, role, created_at`
        )
        .get(defaultName, normalizedPhone, placeholderEmail, randomPassHash);

      db.prepare(
        `INSERT INTO patient_profiles (user_id, full_name, age, relation, address)
         VALUES (?, ?, NULL, 'Self', '')`
      ).run(created.id, defaultName);

      db.exec('COMMIT;');
      user = created;
    } catch (error) {
      db.exec('ROLLBACK;');
      throw error;
    }
  }

  const token = signToken({ sub: user.id, role: user.role });
  return res.status(200).json({
    token,
    user: sanitizeUser(user),
  });
});

/**
 * POST /api/auth/login
 * Sign in with Email & Password for customers or staff (pharmacist/admin).
 */
router.post('/login', (req, res) => {
  const { email, password, loginType = 'patient' } = req.body || {};
  const normalizedEmail = String(email || '').trim().toLowerCase();

  if (!normalizedEmail || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const db = getDb();
  const user = db
    .prepare(
      `SELECT id, name, phone, email, password_hash, role, created_at
       FROM users
       WHERE LOWER(email) = ?`
    )
    .get(normalizedEmail);

  if (!user || !verifyPassword(String(password), user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  if (loginType === 'staff' && !['pharmacist', 'admin'].includes(user.role)) {
    return res.status(403).json({
      error: 'This account is a patient account. Turn off Staff Login to sign in.',
    });
  }

  if (loginType !== 'staff' && user.role !== 'patient') {
    return res.status(403).json({
      error: 'Pharmacist and admin accounts must enable Staff Login.',
    });
  }

  const token = signToken({ sub: user.id, role: user.role });
  return res.status(200).json({
    token,
    user: sanitizeUser(user),
  });
});

/**
 * POST /api/auth/register
 * Register a new customer (patient) account with email and password.
 */
router.post('/register', (req, res) => {
  const { name, phone, email, password } = req.body || {};
  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPhone = phone ? normalizePhone(phone) : null;

  if (!cleanName || !cleanEmail || !password || String(password).length < 6) {
    return res.status(400).json({
      error: 'Name, valid email, and password (at least 6 characters) are required.',
    });
  }

  const db = getDb();
  const existingEmail = db
    .prepare('SELECT id FROM users WHERE LOWER(email) = ?')
    .get(cleanEmail);
  if (existingEmail) {
    return res.status(400).json({ error: 'An account with this email already exists.' });
  }

  if (cleanPhone && findUserByPhone(db, cleanPhone)) {
    return res.status(400).json({ error: 'An account with this mobile number already exists.' });
  }

  const passwordHash = hashPassword(String(password));

  db.exec('BEGIN;');
  try {
    const user = db
      .prepare(
        `INSERT INTO users (name, phone, email, password_hash, role)
         VALUES (?, ?, ?, ?, 'patient')
         RETURNING id, name, phone, email, role, created_at`
      )
      .get(cleanName, cleanPhone, cleanEmail, passwordHash);

    db.prepare(
      `INSERT INTO patient_profiles (user_id, full_name, age, relation, address)
       VALUES (?, ?, NULL, 'Self', '')`
    ).run(user.id, cleanName);

    db.exec('COMMIT;');

    const token = signToken({ sub: user.id, role: user.role });
    return res.status(201).json({
      token,
      user: sanitizeUser(user),
    });
  } catch (error) {
    db.exec('ROLLBACK;');
    throw error;
  }
});

/**
 * GET /api/auth/me
 * Return the currently authenticated user's details.
 */
router.get('/me', requireAuth, (req, res) => {
  res.status(200).json({ user: sanitizeUser(req.user) });
});

export default router;
