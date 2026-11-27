import { drizzle, type MySql2Database } from "drizzle-orm/mysql2";
import { createPool, type Pool } from "mysql2/promise";
import * as schema from "../../drizzle/schema";

export type NetworkDb = MySql2Database<typeof schema>;

let pool: Pool | null = null;
let db: NetworkDb | null = null;

/**
 * The pool is lazy so importing the REST server never requires credentials. The
 * managed MySQL URL is read at runtime and is never included in an error/log.
 */
export function getNetworkDb(): NetworkDb | null {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  if (!db) {
    pool = createPool({
      uri: url,
      connectionLimit: 10,
      waitForConnections: true,
      enableKeepAlive: true,
      maxIdle: 10,
      idleTimeout: 60_000,
    });
    db = drizzle(pool, { schema, mode: "default" });
  }
  return db;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export async function closeNetworkDbForTests(): Promise<void> {
  if (pool) await pool.end();
  pool = null;
  db = null;
}

export function currentTime(): Date {
  return new Date();
}
