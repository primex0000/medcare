import { Router } from 'express';
import { getDb } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

const BASE_MEDICINE_SELECT = `
  SELECT
    m.id,
    m.name,
    m.generic_salt,
    m.manufacturer,
    m.pack_size,
    m.category,
    m.rx_required,
    m.dosage_tag,
    m.storage_tag,
    m.mrp,
    m.selling_price,
    m.image_url,
    m.created_at,
    COALESCE(SUM(b.stock_qty), 0) AS total_stock,
    MIN(CASE WHEN b.stock_qty > 0 THEN b.expiry_date END) AS nearest_expiry
  FROM medicines m
  LEFT JOIN batches b ON b.medicine_id = m.id
`;

/**
 * GET /api/products
 * List medicines with live stock totals and optional search/category/rx filters.
 */
router.get('/', (req, res) => {
  const { q = '', category = '', rx = 'all' } = req.query;
  const searchTerm = String(q).trim().toLowerCase();
  const categoryFilter = String(category).trim();
  const rxFilter = String(rx).trim().toLowerCase();

  const conditions = [];
  const params = [];

  if (searchTerm) {
    const likePattern = `%${searchTerm}%`;
    conditions.push(
      `(LOWER(m.name) LIKE ? OR LOWER(m.generic_salt) LIKE ? OR LOWER(m.category) LIKE ? OR LOWER(m.manufacturer) LIKE ?)`
    );
    params.push(likePattern, likePattern, likePattern, likePattern);
  }

  if (categoryFilter && categoryFilter !== 'All') {
    conditions.push('m.category = ?');
    params.push(categoryFilter);
  }

  if (rxFilter === 'rx') {
    conditions.push('m.rx_required = 1');
  } else if (rxFilter === 'otc') {
    conditions.push('m.rx_required = 0');
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `
    ${BASE_MEDICINE_SELECT}
    ${whereClause}
    GROUP BY m.id
    ORDER BY m.category ASC, m.name ASC
  `;

  const db = getDb();
  const products = db.prepare(sql).all(...params);

  // Compute lowest selling price per generic_salt across catalog for substitute badges
  const saltLowestRows = db
    .prepare(
      `SELECT LOWER(TRIM(generic_salt)) AS salt_key, MIN(selling_price) AS min_price, COUNT(*) AS variant_count
       FROM medicines
       GROUP BY LOWER(TRIM(generic_salt))`
    )
    .all();

  const saltMap = new Map(
    saltLowestRows.map((row) => [
      row.salt_key,
      { minPrice: Number(row.min_price), variantCount: Number(row.variant_count) },
    ])
  );

  const enrichedProducts = products.map((product) => {
    const saltInfo = saltMap.get(product.generic_salt.trim().toLowerCase());
    const hasCheaperSubstitute =
      Boolean(saltInfo) &&
      saltInfo.variantCount > 1 &&
      saltInfo.minPrice < Number(product.selling_price);

    return {
      ...product,
      total_stock: Number(product.total_stock || 0),
      has_cheaper_substitute: hasCheaperSubstitute,
      cheapest_salt_price: saltInfo ? saltInfo.minPrice : Number(product.selling_price),
    };
  });

  const categories = db
    .prepare('SELECT DISTINCT category FROM medicines ORDER BY category ASC')
    .all()
    .map((row) => row.category);

  res.status(200).json({
    products: enrichedProducts,
    categories,
  });
});

/**
 * GET /api/products/:id
 * Fetch single medicine detail, available stock batches, and same-salt substitutes.
 */
router.get('/:id', (req, res) => {
  const medicineId = Number(req.params.id);
  if (!Number.isInteger(medicineId) || medicineId <= 0) {
    return res.status(400).json({ error: 'Invalid medicine ID.' });
  }

  const db = getDb();
  const medicine = db
    .prepare(
      `
      ${BASE_MEDICINE_SELECT}
      WHERE m.id = ?
      GROUP BY m.id
      `
    )
    .get(medicineId);

  if (!medicine) {
    return res.status(404).json({ error: 'Medicine not found.' });
  }

  const batches = db
    .prepare(
      `SELECT id, batch_number, expiry_date, stock_qty
       FROM batches
       WHERE medicine_id = ?
       ORDER BY expiry_date ASC`
    )
    .all(medicineId);

  const sameSaltMedicines = db
    .prepare(
      `
      ${BASE_MEDICINE_SELECT}
      WHERE LOWER(TRIM(m.generic_salt)) = LOWER(TRIM(?))
        AND m.id != ?
      GROUP BY m.id
      ORDER BY m.selling_price ASC, m.name ASC
      `
    )
    .all(medicine.generic_salt, medicineId);

  const currentPrice = Number(medicine.selling_price);
  const substitutes = sameSaltMedicines.map((sub) => {
    const subPrice = Number(sub.selling_price);
    const savingsAmount = Number((currentPrice - subPrice).toFixed(2));
    const savingsPercent =
      currentPrice > 0 ? Math.round(((currentPrice - subPrice) / currentPrice) * 100) : 0;

    return {
      ...sub,
      total_stock: Number(sub.total_stock || 0),
      is_cheaper: subPrice < currentPrice,
      savings_amount: savingsAmount,
      savings_percent: savingsPercent,
    };
  });

  const cheaperSubstitutes = substitutes.filter((sub) => sub.is_cheaper);

  res.status(200).json({
    medicine: {
      ...medicine,
      total_stock: Number(medicine.total_stock || 0),
    },
    batches,
    cheaperSubstitutes,
    substitutes,
  });
});

export default router;
