#!/usr/bin/env bash
set -euo pipefail

if [[ -z "${DATABASE_URL:-}" || -z "${DIRECT_URL:-}" ]]; then
  echo "ERROR: Please export DATABASE_URL (Supabase pooler :6543) and DIRECT_URL (Supabase direct :5432) first."
  exit 1
fi

echo "==> 1/3 Generating Prisma Client..."
pnpm --filter @qlcv/api prisma:generate

echo "==> 2/3 Pushing 15-table QLCV schema to Supabase PostgreSQL..."
pnpm --filter @qlcv/api prisma:push

echo "==> 3/3 Seeding 13 Quy chế staff, 6 teams, 6 TTHC procedures, holidays, sample tasks & mines..."
DATABASE_URL="$DIRECT_URL" pnpm --filter @qlcv/api prisma:seed

echo "SUCCESS: Supabase database is initialized and ready for Vercel Go-Live!"
