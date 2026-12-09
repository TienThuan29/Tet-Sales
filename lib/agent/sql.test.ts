import { test } from "node:test";
import assert from "node:assert/strict";
import { readOnlySql } from "./sql.ts";

test("allows reads", () => {
  for (const q of [
    "select * from orders",
    "SELECT name FROM items WHERE note LIKE '%update; drop%';",
    "WITH t AS (SELECT 1 AS x) SELECT x FROM t",
    "select replace(name, 'a', 'b') from items -- delete me",
  ]) assert.match(readOnlySql(q), /^SELECT \* FROM \(/);
});

test("blocks writes, multiple statements and system tables", () => {
  for (const q of [
    "delete from orders",
    "select 1; delete from orders",
    "WITH x AS (SELECT 1) DELETE FROM orders",
    "select * from orders where id in (select id from orders) /* */ union select 1; drop table items",
    "pragma table_info(orders)",
    "select * from sqlite_master",
    "select * from d1_migrations",
    "replace into items(id) values (1)",
    "update orders set paid = 0",
  ]) assert.throws(() => readOnlySql(q), q);
});
