# Sahulat

Sahulat is a role-based home-services marketplace built with React, Express, MongoDB, Server-Sent Events, and ImageKit. Customers request services, verified providers manage jobs, and admins review provider applications and monitor marketplace activity.

## Features

- Customer, provider, and admin accounts with cookie-based authentication.
- Provider verification document uploads (PDF, JPG, PNG) backed by ImageKit.
- Admin-created provider accounts that enter pending document review.
- Booking creation, provider acceptance, lifecycle tracking, cancellation, and status history.
- Real-time booking updates and persisted notifications delivered with Server-Sent Events.
- Simulated Sahulat Wallet charges and payment receipts (no real payment processing).
- Admin booking filters and status, category, area, and simulated revenue summaries.
- Responsive dashboards with persistent light/dark themes.

## Local setup

Requirements: Node.js, MongoDB, and an ImageKit private key to use provider document uploads.

1. Copy `Backend-Batch-18/class8/.env.example` to `Backend-Batch-18/class8/.env` and set `MONGODB_URI`, a strong `JWT_SECRET`, `ADMIN_INVITE_CODE`, `SEED_PASSWORD`, `SEED_ADMIN_PASSWORD`, and `IMAGEKIT_PRIVATE_KEY`.
2. Install backend dependencies and start the API:

   ```powershell
   cd Backend-Batch-18/class8
   npm install
   npm run dev
   ```

3. In a second terminal, install frontend dependencies and start Vite:

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

   The frontend uses `http://localhost:3000/api` by default. Set `VITE_API_URL` in `frontend/.env` if the API runs elsewhere.

4. Optional local demo data: set `MONGODB_URI` to a local MongoDB instance and configure the seed passwords, then run `npm run seed` from `Backend-Batch-18/class8`. The script refuses non-local MongoDB hosts, creates three demo accounts, and inserts sample bookings. Re-running it does not overwrite existing sample bookings or customer wallet transactions, but it resets demo account passwords to their seed password environment variables.

## Vercel deployment

The root `vercel.json` builds and serves the Vite frontend. Keep the Vercel project root set to the repository root. Deploy the Express backend separately to a Node.js host that supports long-lived Server-Sent Events; the current event hub is in-memory and expects one backend instance.

- Set `VITE_API_URL` in Vercel to the deployed backend API URL ending in `/api` (for example, `https://your-api.example.com/api`). This URL is public frontend configuration; do not put secrets in `VITE_` variables.
- On the backend host, set `FRONTEND_URL` to the deployed Vercel origin and configure the backend secrets from a secure environment-variable manager. Do not upload or commit `.env` files.
- If Google sign-in is enabled, set `GOOGLE_CALLBACK_URL` to `https://your-api.example.com/api/auth/google/callback` and register that callback with Google.

Demo sign-in emails:

| Role | Email |
| --- | --- |
| Customer | `customer@sahulat.demo` |
| Provider | `provider@sahulat.demo` |
| Admin | `admin@gmail.com` |

Use `SEED_PASSWORD` for the customer/provider accounts and `SEED_ADMIN_PASSWORD` for the admin. Seeded accounts and data are for local demonstrations only; the seeded provider is marked verified so the complete booking lifecycle can be demonstrated without a real identity document.

## Configuration

- `FRONTEND_URL` must match the browser origin for credentialed API and Server-Sent Events connections.
- Google sign-in is optional; configure `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_CALLBACK_URL` to enable it.
- Admin registration requires the private `ADMIN_INVITE_CODE`.
- Provider document uploads need `IMAGEKIT_PRIVATE_KEY`; uploads are limited to 5 MB.
- Wallet funds and revenue are simulated. No card or bank payments are taken.

## API reference

The importable Postman collection is `docs/Sahulat.postman_collection.json`. It covers authentication, provider documents and creation, bookings, admin provider review, wallet receipts, and notifications. Postman retains the HTTP-only auth cookie after login.

## Architecture

See [`docs/architecture.mmd`](docs/architecture.mmd) for the application component and event-flow diagram.
