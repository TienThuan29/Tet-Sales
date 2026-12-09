import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { drizzle } from "drizzle-orm/d1";
import { eq, getTableColumns, getTableName } from "drizzle-orm";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";
import * as schema from "@/db/schema";
import { DEFAULT_SETTINGS, type Settings } from "@/lib/calc";

export const env = () => getCloudflareContext().env;
export const getDb = () => drizzle(env().DB, { schema });

export async function getSettings(): Promise<Settings> {
  const row = await getDb().query.settings.findFirst({ where: eq(schema.settings.id, 1) });
  return { ...DEFAULT_SETTINGS, ...((row?.data as Partial<Settings>) ?? {}) };
}

/**
 * Inserts all rows with ONE query: rows travel as a single JSON parameter.
 * Sidesteps D1's 100 bound-parameter limit and the free plan's 50 queries per request.
 */
export async function insertMany<T extends SQLiteTable>(table: T, rows: T["$inferInsert"][]): Promise<number[]> {
  if (!rows.length) return [];
  const columns = getTableColumns(table) as Record<string, { name: string }>;
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const data = rows.map((r) =>
    keys.map((k) => {
      const v = (r as Record<string, unknown>)[k];
      return typeof v === "boolean" ? Number(v) : v ?? null;
    }),
  );
  const cols = keys.map((k) => `"${columns[k].name}"`).join(", ");
  const picks = keys.map((_, i) => `json_extract(value, '$[${i}]')`).join(", ");
  const sql = `INSERT INTO "${getTableName(table)}" (${cols}) SELECT ${picks} FROM json_each(?) ORDER BY key RETURNING id`;
  const res = await env().DB.prepare(sql).bind(JSON.stringify(data)).all<{ id: number }>();
  return res.results.map((r) => r.id);
}
