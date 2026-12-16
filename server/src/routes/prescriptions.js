import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';
import multer from 'multer';
import { getDb } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const UPLOADS_DIR = path.resolve(__dirname, '..', '..', 'uploads');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const ALLOWED_MIME_TYPES = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['application/pdf', '.pdf'],
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = ALLOWED_MIME_TYPES.get(file.mimetype) || path.extname(file.originalname) || '.bin';
    cb(null, `rx-${Date.now()}-${randomUUID().slice(0, 8)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      const err = new Error('Only JPG, PNG, WebP images or PDF files are allowed.');
      err.status = 400;
      return cb(err);
    }
    cb(null, true);
  },
});

const router = Router();
router.use(requireAuth);

/**
 * GET /api/prescriptions
 * List prescriptions belonging to the authenticated patient.
 */
router.get('/', (req, res) => {
  const db = getDb();
  const prescriptions = db
    .prepare(
      `SELECT id, user_id, file_url, notes, status, created_at
       FROM prescriptions
       WHERE user_id = ?
       ORDER BY created_at DESC, id DESC`
    )
    .all(req.user.id);

  res.status(200).json({ prescriptions });
});

/**
 * POST /api/prescriptions
 * Upload a prescription image/PDF locally into /server/uploads with pharmacist notes.
 */
router.post('/', (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'Prescription file must be 10 MB or smaller.' });
      }
      return res.status(err.status || 400).json({ error: err.message || 'File upload failed.' });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'Please select an image or PDF prescription file.' });
    }

    const notes = String(req.body?.notes || '').trim();
    const fileUrl = `/uploads/${req.file.filename}`;

    try {
      const db = getDb();
      const prescription = db
        .prepare(
          `INSERT INTO prescriptions (user_id, file_url, notes, status)
           VALUES (?, ?, ?, 'pending')
           RETURNING id, user_id, file_url, notes, status, created_at`
        )
        .get(req.user.id, fileUrl, notes);

      return res.status(201).json({ prescription });
    } catch (dbErr) {
      return next(dbErr);
    }
  });
});

export default router;
