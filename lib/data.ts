import "server-only";
import { asc, desc, eq } from "drizzle-orm";
import { categories, items, orders, templateItems, templates } from "@/db/schema";
import { getDb, getSettings } from "@/lib/db";
import { templateCost, type Settings } from "@/lib/calc";

export type Line = {
  id: number;
  itemId: number | null;
  name: string;
  price: number;
  expiry: string | null;
  qty: number;
  spec: string | null;
  store: string | null;
  imageKey: string | null;
  outOfStock: boolean;
  overridden: { name: boolean; price: boolean; expiry: boolean };
};

export async function loadItems() {
  const db = getDb();
  const [rows, cats] = await Promise.all([
    db.select().from(items).orderBy(asc(items.id)),
    db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.name)),
  ]);
  return { items: rows, categories: cats };
}

/** Templates with their lines resolved against Bảng giá chợ and the cost breakdown. */
export async function loadTemplates(settings?: Settings) {
  const db = getDb();
  const [tpls, lines, allItems, s] = await Promise.all([
    db.select().from(templates).orderBy(desc(templates.id)),
    db.select().from(templateItems).orderBy(asc(templateItems.sortOrder), asc(templateItems.id)),
    db.select().from(items),
    settings ?? getSettings(),
  ]);
  const byId = new Map(allItems.map((i) => [i.id, i]));
  return tpls.map((t) => {
    const resolved: Line[] = lines
      .filter((l) => l.templateId === t.id)
      .map((l) => {
        const it = l.itemId ? byId.get(l.itemId) : undefined;
        return {
          id: l.id,
          itemId: l.itemId,
          name: l.name ?? it?.name ?? "",
          price: l.price ?? it?.price ?? 0,
          expiry: l.expiry ?? it?.expiry ?? null,
          qty: l.qty,
          spec: it?.spec ?? null,
          store: it?.store ?? null,
          imageKey: it?.imageKey ?? null,
          outOfStock: it?.outOfStock ?? false,
          overridden: { name: l.name !== null, price: l.price !== null, expiry: l.expiry !== null },
        };
      });
    return { ...t, lines: resolved, calc: templateCost(resolved, s, t.salePrice) };
  });
}

export type TemplateFull = Awaited<ReturnType<typeof loadTemplates>>[number];

/** Mirrors "SL cần mua theo đơn" / "Tiền cần mang đi chợ": baskets with deposit paid but not yet bought. */
export async function loadShoppingList(settings?: Settings) {
  const [paidOrders, templates] = await Promise.all([
    getDb().select().from(orders).where(eq(orders.status, "Đã cọc")),
    loadTemplates(settings),
  ]);
  const baskets = new Map<number, number>();
  for (const o of paidOrders) if (o.templateId) baskets.set(o.templateId, (baskets.get(o.templateId) ?? 0) + o.qty);

  const need = new Map<string, { name: string; spec: string | null; store: string; price: number; qty: number }>();
  for (const t of templates) {
    const n = baskets.get(t.id);
    if (!n) continue;
    for (const l of t.lines) {
      const key = l.itemId ? `i${l.itemId}` : `n${l.name}`;
      const row = need.get(key) ?? { name: l.name, spec: l.spec, store: l.store || "Chưa rõ nơi mua", price: l.price, qty: 0 };
      row.qty += l.qty * n;
      need.set(key, row);
    }
  }
  const rows = [...need.values()];
  return {
    baskets: templates.filter((t) => baskets.get(t.id)).map((t) => ({ id: t.id, name: t.name, qty: baskets.get(t.id)! })),
    rows,
    total: rows.reduce((s, r) => s + r.qty * r.price, 0),
  };
}
