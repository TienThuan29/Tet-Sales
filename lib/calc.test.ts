// Numbers come from "Giá vốn 5 mẫu" in Gio_qua_Tet_tinh_gia-final.xlsx (Giỏ 1 - Đỏ).
import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS as s, materialBudget, orderTotals, shipFee, templateCost } from "./calc.ts";

test("template cost matches the Excel sheet", () => {
  const r = templateCost([{ price: 84000, qty: 2 }], s); // tiền nguyên liệu 168.000
  assert.equal(r.material, 168000);
  assert.equal(r.cost, 257200);
  assert.equal(r.suggested, 361000);
  assert.equal(r.profit, 103800);
  assert.equal(r.deposit, 109000);
  assert.equal(r.breakEven, 2);
  assert.equal(r.warning, "OK");
  assert.equal(templateCost([{ price: 100000, qty: 1 }], s, 150000).warning, "LỖ – tăng giá!");
});

test("excluded add-ons leave the cost but not the suggested price", () => {
  const lines = [{ price: 84000, qty: 2 }]; // tiền nguyên liệu 168.000
  const none = { ...s, includePriceBuffer: false, includeWastage: false, includeShipPerBasket: false };
  const r = templateCost(lines, none);
  assert.equal(r.cost, 168000);
  assert.deepEqual([r.wastage, r.buffer, r.ship], [8400, 16800, 64000]); // still shown
  assert.equal(r.suggested, 361000); // unchanged
  assert.equal(r.profit, 361000 - 168000);
  assert.equal(templateCost(lines, { ...s, includeShipPerBasket: false }).cost, 257200 - 64000);
});

test("material budget inverts the markup", () => {
  const m = materialBudget(361000, s);
  assert.ok(Math.abs(templateCost([{ price: m, qty: 1 }], s).suggested - 361000) <= 1000);
});

test("orders and shipping", () => {
  const o = orderTotals({ qty: 2, unitPrice: 361000, unitCost: 257200, shipFee: 0, paid: 100000, status: "Đã cọc" }, s);
  assert.deepEqual([o.total, o.depositNeeded, o.remaining, o.profit], [722000, 217000, 622000, 207600]);
  assert.equal(orderTotals({ qty: 1, unitPrice: 1, unitCost: 1, shipFee: 0, paid: 50000, status: "Hủy" }, s).profit, 50000);
  const ss = { ...s, shipBaseFee: 30000, shipPerKm: 5000 };
  assert.equal(shipFee(10, 500000, ss), 0);
  assert.equal(shipFee(42.5, 500000, ss), 30000 + 3 * 5000);
});
