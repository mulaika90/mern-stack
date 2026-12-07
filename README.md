# MERN Stack Project

Full-stack MERN application with a React/Vite frontend and an Express/MongoDB backend.

## Project Structure

- `frontend/` - React and Vite client
- `Backend-Batch-18/class8/` - Express API and MongoDB backend

## Requirements

- Node.js 18 or newer
- npm
- MongoDB

## Backend Setup

```bash
cd Backend-Batch-18/class8
cp .env.example .env
npm install
npm run dev
```

Update `.env` with your MongoDB connection string and private credentials. The backend runs on `http://localhost:3000` by default.

To seed the database:

```bash
npm run seed
```

## Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

The frontend runs on `http://localhost:5173` by default. Set `VITE_API_URL` in `.env` to the backend API URL:

```env
VITE_API_URL=http://localhost:3000/api
```

## Available Commands

### Backend

- `npm run dev` - start the API with Nodemon
- `npm start` - start the API with Node.js
- `npm run seed` - populate the database

### Frontend

- `npm run dev` - start the Vite development server
- `npm run build` - create a production build
- `npm run preview` - preview the production build

## Environment Variables

Never commit `.env` files or real API keys. Use [Backend-Batch-18/class8/.env.example](Backend-Batch-18/class8/.env.example) as the backend template.

## Vercel Deployment

Deploy the backend as a separate Vercel project with its root directory set to `Backend-Batch-18/class8`. Configure `MONGODB_URI`, `JWT_SECRET` (at least 32 characters), and `FRONTEND_URL` in the backend project's environment variables.

Set `VITE_API_URL` to `http://localhost:3000/api` for development and `https://final-hackathon-of-mern-stack-wark.vercel.app/api` for production. The Vite build validates the production URL and falls back to the deployed backend instead of bundling a localhost URL. Set the same production value in Vercel's project environment variables, then redeploy.
