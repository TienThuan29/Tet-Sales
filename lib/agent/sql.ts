// Guard for the agent's free-form SQL. D1 has no read-only connection, so we only accept
// a single SELECT/WITH statement. Writes never go through here anyway: they need approval.

const FORBIDDEN =
  /\b(insert|update|delete|drop|alter|create|attach|detach|pragma|vacuum|reindex|analyze|savepoint|release|rollback|commit|begin|upsert)\b|\breplace\b(?!\s*\()/i;
const SYSTEM_TABLES = /\b(sqlite_\w+|d1_migrations|_cf_\w+)\b/i;

export const MAX_ROWS = 200;

/** Returns the SQL wrapped with a row limit, or throws a message the model can act on. */
export function readOnlySql(sql: string): string {
  const code = sql
    .replace(/--[^\n]*/g, " ")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/'(?:[^']|'')*'/g, "''") // string literals may contain any word
    .replace(/"(?:[^"]|"")*"/g, '""')
    .trim()
    .replace(/;\s*$/, "");
  if (code.includes(";")) throw new Error("Chỉ được chạy một câu lệnh SQL.");
  if (!/^(select|with)\b/i.test(code)) throw new Error("Chỉ được dùng câu lệnh SELECT (hoặc WITH ... SELECT).");
  const bad = code.match(FORBIDDEN);
  if (bad) throw new Error(`Không được dùng "${bad[0]}": công cụ này chỉ đọc dữ liệu.`);
  if (SYSTEM_TABLES.test(code)) throw new Error("Không được đọc bảng hệ thống.");
  return `SELECT * FROM (${sql.trim().replace(/;\s*$/, "")}) LIMIT ${MAX_ROWS + 1}`;
}
