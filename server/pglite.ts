/*
 * Local-only database adapter used by tests and offline development.
 * It runs a real PostgreSQL engine in-process (PGlite). Production uses Supabase Postgres.
 */
import type { SqlDb, SqlExecutor } from '../worker/sql';
import { createSqlDb } from '../worker/sql';

export async function createPgliteDb(): Promise<SqlDb> {
  const { PGlite } = await import('@electric-sql/pglite');
  const pg = new PGlite();
  await pg.waitReady;

  const wrap = (res: any) => ({
    rows: (res.rows ?? []) as any[],
    changes: Number(res.affectedRows ?? 0),
  });

  const executor: SqlExecutor = {
    async query(text, params) {
      return wrap(await pg.query(text, params));
    },
    async transaction(fn) {
      return pg.transaction(async (tx: any) => fn(async (text, params) => wrap(await tx.query(text, params))));
    },
  };

  return createSqlDb(executor);
}
