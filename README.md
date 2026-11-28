# TECH30

Monorepo containing the Socializ teaser site and its backend API.

## Layout

- `socializ-teaser/`: Next.js frontend (port 3000)
- `backend_api/`: Next.js API with Prisma and Supabase (port 4000)

## Prerequisites

- Node.js 20 or newer
- A Supabase project and a Postgres database (for the backend)

## Setup

    npm run install:all
    cp backend_api/.env.local.example backend_api/.env.local

Fill in `backend_api/.env.local`: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_APP_URL`, `DATABASE_URL`, `DIRECT_URL`. Never commit this file.

For a new database, run once:

    npm --prefix backend_api run db:migrate

## Run both apps

    npm run dev

Frontend: http://localhost:3000  Backend: http://localhost:4000

## Run one app

    npm --prefix socializ-teaser run dev -- -p 3000
    npm --prefix backend_api run dev -- -p 4000
