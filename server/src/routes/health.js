import { Router } from 'express';
import { getDb } from '../db/database.js';

const router = Router();

router.get('/', (_req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT 1 AS ok').get();
  const medicineRow = db.prepare('SELECT COUNT(*) AS count FROM medicines').get();

  res.status(200).json({
    status: 'ok',
    service: 'medcare-api',
    database: row?.ok === 1 ? 'connected' : 'unknown',
    medicinesCount: medicineRow?.count ?? 0,
    timestamp: new Date().toISOString(),
  });
});

export default router;
