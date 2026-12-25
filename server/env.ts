/* Builds the runtime environment for the Node server from process.env. */
import type { SqlDb } from '../worker/sql';
import { createPgExecutor, createSqlDb } from '../worker/sql';
import { createLocalAssets } from './assets';

const ENV_KEYS = [
  'GOOGLE_CLIENT_ID',
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET',
  'CLOUDINARY_URL',
  'UPI_ID',
  'ADMIN_PHONE',
  'ADMIN_PASSWORD',
  'ADMIN_NAME',
  'DEMO_SEED',
  'TEST_ALLOW_ORDERS',
] as const;

let dbPromise: Promise<SqlDb> | null = null;

function getDb(): Promise<SqlDb> {
  if (!dbPromise) {
    const url = (process.env.SUPABASE_DB_URL ?? process.env.DATABASE_URL ?? '').trim();
    if (!url) {
      if (process.env.USE_PGLITE === '1') {
        // Local test database (real Postgres engine in-process). Never used in production.
        dbPromise = import('./pglite').then((mod) => mod.createPgliteDb());
      } else {
        throw new Error('SUPABASE_DB_URL is not set. Add your Supabase Postgres connection string.');
      }
    } else {
      dbPromise = Promise.resolve(createSqlDb(createPgExecutor(url)));
    }
  }
  return dbPromise;
}

export async function buildEnv() {
  const env: Record<string, any> = {};
  for (const key of ENV_KEYS) {
    const value = process.env[key];
    if (value !== undefined && value !== '') env[key] = value;
  }
  env.DB = await getDb();
  env.ASSETS = createLocalAssets();
  return env;
}
