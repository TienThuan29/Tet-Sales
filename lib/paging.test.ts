import { test } from "node:test";
import assert from "node:assert/strict";
import { pageList } from "./paging.ts";

test("page list keeps ends and neighbours, gaps become null", () => {
  assert.deepEqual(pageList(1, 1), [1]);
  assert.deepEqual(pageList(1, 3), [1, 2, 3]);
  assert.deepEqual(pageList(1, 8), [1, 2, null, 8]);
  assert.deepEqual(pageList(5, 8), [1, null, 4, 5, 6, null, 8]);
  assert.deepEqual(pageList(8, 8), [1, null, 7, 8]);
  assert.deepEqual(pageList(3, 8), [1, 2, 3, 4, null, 8]);
});
