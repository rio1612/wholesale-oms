import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import postgres from "postgres";

type Param = string | number | boolean | null;
export type Query = <T extends object = Record<string, unknown>>(sql: string, params?: Param[]) => Promise<T[]>;
type DB = {
  query: Query;
  transaction<T>(run: (query: Query) => Promise<T>): Promise<T>;
  exec(sql: string): Promise<void>;
};

const globalDb = globalThis as typeof globalThis & {
  odmDatabase?: Promise<DB>;
  odmInitialization?: Map<string, Promise<void>>;
};
const initialization = globalDb.odmInitialization ??= new Map();
const baseSchema = "odm_demo";
let fixtureSql: Promise<string> | undefined;

async function connect(): Promise<DB> {
  const url = process.env.DATABASE_URL?.trim();
  if (url) {
    const sql = postgres(url, { prepare: false, max: 5 });
    // Explicitly use the transaction connection for all queries in one operation.
    const using = (connection: Pick<typeof sql, "unsafe">): Query =>
      async <T extends object>(statement: string, params: Param[] = []) =>
        (await connection.unsafe(statement, params)) as unknown as T[];
    return {
      query: using(sql),
      async transaction<T>(run: (query: Query) => Promise<T>): Promise<T> {
        return await sql.begin(async tx => run(using(tx))) as T;
      },
      async exec(statement) {
        await sql.begin(async tx => { await tx.unsafe(statement).simple(); });
      },
    };
  }

  const pg = await PGlite.create(process.env.ODM_DATA_DIR || "memory://");
  const using = (connection: Pick<typeof pg, "query">): Query =>
    async <T extends object>(statement: string, params: Param[] = []) => (await connection.query<T>(statement, params)).rows;
  return {
    query: using(pg),
    transaction: run => pg.transaction(tx => run(using(tx))),
    async exec(statement) {
      await pg.transaction(async tx => { await tx.exec(statement); });
    },
  };
}

function database() {
  const connection = globalDb.odmDatabase ??= connect();
  return connection.catch(error => {
    if (globalDb.odmDatabase === connection) delete globalDb.odmDatabase;
    throw error;
  });
}

export const sessionCookieName = "sdl_uat";
export const sessionIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function sessionSchema(sessionId: string) {
  if (!sessionIdPattern.test(sessionId)) throw new Error("Invalid UAT session identifier");
  return "uat_" + sessionId.replaceAll("-", "");
}

async function prepare(db: DB, schema: string) {
  const fixture = await (fixtureSql ??= readFile(join(process.cwd(), "seed-data.sql"), "utf8"));
  const schemaSql = fixture
    .replace("BEGIN;", "SELECT pg_advisory_xact_lock(hashtext('" + schema + "'));")
    .replaceAll("odm_demo.", schema + ".")
    .replace("IF NOT EXISTS odm_demo;", "IF NOT EXISTS " + schema + ";");
  const extensions = [
    "ALTER TABLE " + schema + ".sales_orders ADD COLUMN IF NOT EXISTS ship_to text, ADD COLUMN IF NOT EXISTS bill_to text;",
    "CREATE SEQUENCE IF NOT EXISTS " + schema + ".document_numbers START 1001;",
    "CREATE TABLE IF NOT EXISTS " + schema + ".action_requests (request_id uuid PRIMARY KEY, result jsonb);",
    `CREATE TABLE IF NOT EXISTS ${schema}.product_images (
      sku text PRIMARY KEY REFERENCES ${schema}.products (sku),
      version uuid NOT NULL,
      image_bytes bytea NOT NULL
    );`,
  ].join("\n");
  await db.exec(schemaSql.replace(/COMMIT;\s*$/, extensions));
}

async function ensure(db: DB, schema: string) {
  const existing = initialization.get(schema);
  if (existing) return existing;
  const pending = (async () => {
    const [row] = await db.query<{ ready: boolean }>(
      "SELECT to_regclass($1) IS NOT NULL AS ready", [schema + ".product_images"],
    );
    if (!row.ready) await prepare(db, schema);
  })();
  initialization.set(schema, pending);
  try {
    await pending;
  } finally {
    initialization.delete(schema);
  }
}

export async function workspaceDatabase(sessionId: string, writable = false) {
  const db = await database();
  const schema = sessionSchema(sessionId);
  if (writable) {
    await ensure(db, schema);
    return { db, schema };
  }
  const [row] = await db.query<{ ready: boolean }>(
    "SELECT to_regclass($1) IS NOT NULL AS ready", [schema + ".action_requests"],
  );
  if (row.ready) {
    await ensure(db, schema);
    return { db, schema };
  }
  await ensure(db, baseSchema);
  return { db, schema: baseSchema };
}
