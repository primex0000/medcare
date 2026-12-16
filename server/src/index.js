import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { getDb } from './db/database.js';
import { initializeSchema } from './db/schema.js';
import healthRouter from './routes/health.js';
import authRouter from './routes/auth.js';
import accountRouter from './routes/account.js';
import productsRouter from './routes/products.js';
import prescriptionsRouter, { UPLOADS_DIR } from './routes/prescriptions.js';
import ordersRouter from './routes/orders.js';
import pharmacistRouter from './routes/pharmacist.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

const PORT = Number(process.env.PORT) || 5000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

// Initialize SQLite connection and schema idempotently on boot
const db = getDb();
initializeSchema(db);

const app = express();

const allowedOrigins = CLIENT_ORIGIN.split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins.length <= 1 ? allowedOrigins[0] || true : allowedOrigins,
    credentials: true,
  })
);
app.use(express.json());
app.use('/uploads', express.static(UPLOADS_DIR));

app.use('/api/health', healthRouter);
app.use('/api/auth', authRouter);
app.use('/api/account', accountRouter);
app.use('/api/products', productsRouter);
app.use('/api/prescriptions', prescriptionsRouter);
app.use('/api/orders', ordersRouter);
app.use('/api/pharmacist', pharmacistRouter);

app.use(notFoundHandler);
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`MedCare server running on http://localhost:${PORT}`);
});
