/*
 * Small database layer over Supabase Postgres (hosted PostgreSQL).
 * It keeps the prepare / bind / first / all / run / batch shape, so the API routes stay small.
 * One place holds the SQL logic; Postgres (worker/sql.ts) and the local test engine
 * (server/pglite.ts) only supply a tiny executor.
 */
import postgres from 'postgres';

export interface SqlResult<T = any> {
  results: T[];
  meta: { changes: number };
}

export interface SqlPrepared {
  bind(...params: unknown[]): SqlPrepared;
  first<T = any>(): Promise<T | null>;
  all<T = any>(): Promise<SqlResult<T>>;
  run(): Promise<SqlResult>;
}

export interface SqlDb {
  prepare(sql: string): SqlPrepared;
  batch(statements: SqlPrepared[]): Promise<SqlResult[]>;
}

export type SqlQuery = (text: string, params: unknown[]) => Promise<{ rows: any[]; changes: number }>;

export interface SqlExecutor {
  query: SqlQuery;
  transaction<T>(fn: (query: SqlQuery) => Promise<T>): Promise<T>;
}

/** Turns `?` placeholders (outside of string literals) into `$1`, `$2`, ... */
export function toPgPlaceholders(sql: string): string {
  let out = '';
  let index = 0;
  let inQuote = false;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      inQuote = !inQuote;
      out += ch;
      continue;
    }
    if (ch === '?' && !inQuote) {
      index += 1;
      out += `$${index}`;
      continue;
    }
    out += ch;
  }
  return out;
}

class Prepared implements SqlPrepared {
  constructor(
    private readonly db: SqlDbImpl,
    readonly sql: string,
    readonly params: unknown[] = [],
  ) {}

  bind(...params: unknown[]): SqlPrepared {
    return new Prepared(this.db, this.sql, params);
  }

  async first<T = any>(): Promise<T | null> {
    const rows = await this.db.select<T>(this.sql, this.params);
    return rows[0] ?? null;
  }

  async all<T = any>(): Promise<SqlResult<T>> {
    const rows = await this.db.select<T>(this.sql, this.params);
    return { results: rows, meta: { changes: rows.length } };
  }

  async run(): Promise<SqlResult> {
    const changes = await this.db.change(this.sql, this.params);
    return { results: [], meta: { changes } };
  }
}

class SqlDbImpl implements SqlDb {
  constructor(private readonly executor: SqlExecutor) {}

  prepare(sql: string): SqlPrepared {
    return new Prepared(this, sql);
  }

  async select<T = any>(sql: string, params: unknown[]): Promise<T[]> {
    const result = await this.executor.query(toPgPlaceholders(sql), params);
    return result.rows as T[];
  }

  async change(sql: string, params: unknown[]): Promise<number> {
    const result = await this.executor.query(toPgPlaceholders(sql), params);
    return result.changes;
  }

  async batch(statements: SqlPrepared[]): Promise<SqlResult[]> {
    const out: SqlResult[] = [];
    await this.executor.transaction(async (query) => {
      for (const statement of statements) {
        if (!(statement instanceof Prepared)) throw new Error('Batch received a foreign statement.');
        const result = await query(toPgPlaceholders(statement.sql), statement.params);
        out.push({ results: result.rows, meta: { changes: result.changes } });
      }
    });
    return out;
  }
}

export function createSqlDb(executor: SqlExecutor): SqlDb {
  return new SqlDbImpl(executor);
}

/** Real connection to Supabase Postgres using the connection string from the dashboard. */
export function createPgExecutor(url: string): SqlExecutor {
  const client = postgres(url, {
    ssl: 'require',
    prepare: false,
    max: 5,
    idle_timeout: 20,
    connect_timeout: 15,
  });

  const wrap = (result: any) => ({
    rows: Array.from(result ?? []) as any[],
    changes: Number(result?.count ?? 0),
  });

  return {
    async query(text, params) {
      return wrap(await client.unsafe(text, params as any[]));
    },
    async transaction(fn) {
      return client.begin(async (tx) => fn(async (text, params) => wrap(await tx.unsafe(text, params as any[]))));
    },
  };
}
