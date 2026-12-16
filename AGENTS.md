# MedCare Pharmacy — Agent & Development Rules

This repository contains the **MedCare Pharmacy** web application, structured as a monorepo with a React frontend in `/client` and a Node.js/Express/SQLite backend in `/server`.

## Tech Stack
- **Frontend (`/client`)**: React (Vite), Tailwind CSS, React Router (`react-router-dom`)
- **Backend (`/server`)**: Node.js, Express, SQLite
- **Environment**: Managed via `.env` files (never commit `.env`; keep `.env.example` up to date)

## Project Structure
```text
medcare/
├── client/                  # Vite + React + Tailwind CSS frontend
│   ├── src/
│   │   ├── components/      # Reusable UI components (Navbar, layouts, etc.)
│   │   ├── pages/           # Route-level pages (Login, Storefront, Cart, PharmacistQueue)
│   │   ├── services/        # API client helpers
│   │   ├── App.jsx          # Router & top-level layout
│   │   ├── main.jsx         # React entry point
│   │   └── index.css        # Tailwind CSS entry
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── server/                  # Node.js + Express + SQLite backend
│   ├── src/
│   │   ├── db/              # SQLite connection, schema initialization, and seed scripts
│   │   ├── middleware/      # Auth, role checks, error handling
│   │   ├── routes/          # Express route modules (health, auth, products, orders, etc.)
│   │   └── index.js         # Express app & server startup
│   ├── .env.example
│   └── package.json
├── .gitignore
└── AGENTS.md
```

## Core Application Pages & Workflows
1. **Login (`/login`)**: Authentication for patients, pharmacists, and admins (role-based access).
2. **Storefront (`/`)**: Medication and pharmacy catalog browsing, search/filtering, OTC vs. prescription indicators, and add-to-cart actions.
3. **Cart (`/cart`)**: Cart management, prescription requirement verification/upload, and order checkout.
4. **Pharmacist Queue (`/pharmacist-queue`)**: Pharmacist-only view to review pending prescription orders, approve/reject orders, and update fulfillment status.

## Coding & Architecture Rules
1. **Separation of Concerns**:
   - Keep frontend code strictly inside `/client` and backend code strictly inside `/server`.
   - In `/client`, keep API calls in `src/services/` rather than scattering raw `fetch` logic inside UI components.
   - In `/server`, organize endpoints into modular routers under `src/routes/` and keep database queries/schema setup under `src/db/`.
2. **API Conventions**:
   - Prefix all backend API routes with `/api` (e.g., `/api/health`, `/api/auth`, `/api/products`, `/api/cart`, `/api/orders`).
   - Return consistent JSON responses and proper HTTP status codes (`200`, `201`, `400`, `401`, `403`, `404`, `500`).
   - Validate request inputs before running database queries.
3. **Database (SQLite) Rules**:
   - Use parameterized SQL queries only—never interpolate user input into SQL strings.
   - Store the SQLite database file inside `/server/data/` (ignored by git via `*.db`/`*.sqlite`).
   - Make schema initialization idempotent (`CREATE TABLE IF NOT EXISTS ...`) so the server boots cleanly on a fresh clone.
4. **UI & Styling**:
   - Use Tailwind CSS utility classes for styling; maintain a clean, accessible healthcare-oriented design (high contrast, clear status badges for OTC vs. Rx and order states).
   - Keep placeholder and production pages responsive across desktop and mobile viewports.
5. **Security & Git Hygiene**:
   - Never commit `.env` files, secrets, `node_modules/`, or local SQLite database files.
   - Protect pharmacist-only endpoints and UI routes with authentication and role checks (`patient`, `pharmacist`, `admin`).

## Development Commands
- **Frontend (`/client`)**:
  - Install: `npm install`
  - Dev server: `npm run dev` (default `http://localhost:5173`, proxies `/api` to the backend)
  - Build: `npm run build`
- **Backend (`/server`)**:
  - Install: `npm install`
  - Seed database: `npm run seed`
  - Dev server: `npm run dev` (default `http://localhost:5000`)
  - Start: `npm start`
