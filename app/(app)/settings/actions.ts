"use server";

import { asc, desc } from "drizzle-orm";
import { categories, expenses, items, orders, settings, templateItems, templates } from "@/db/schema";
import { DEFAULT_SETTINGS, shipFee, templateCost, type Settings } from "@/lib/calc";
import { loadItems, loadTemplates } from "@/lib/data";
import { env, getDb, getSettings, insertMany } from "@/lib/db";
import { num, str } from "@/lib/form";
import { safe } from "@/lib/safe";

async function writeSettings(data: Settings) {
  await getDb().insert(settings).values({ id: 1, data }).onConflictDoUpdate({ target: settings.id, set: { data } });
}

const PERCENT_KEYS = ["priceBuffer", "wastage", "targetMarkup", "minMargin", "depositRate"] as const;

export async function saveSettings(f: FormData) {
  return safe(async () => {
    const next = { ...(await getSettings()) } as Record<string, unknown>;
    for (const [k, def] of Object.entries(DEFAULT_SETTINGS)) {
      if (typeof def === "boolean") next[k] = f.get(k) === "on"; // checkbox: absent = unchecked
      else if (typeof def === "number") {
        const v = num(f, k);
        next[k] = v === null ? def : (PERCENT_KEYS as readonly string[]).includes(k) ? v / 100 : v;
      } else next[k] = str(f, k) ?? "";
    }
    await writeSettings(next as Settings);
  });
}

export type ImportPayload = {
  items: { row: number; name: string; category: string | null; spec: string | null; price: number; store: string | null; expiry: string | null; note: string | null; imageKey?: string | null }[];
  templates: { key: string; name: string; salePrice: number | null; lines: { row: number; qty: number }[] }[];
  orders: {
    orderDate: string | null;
    customerName: string | null;
    phone: string | null;
    address: string | null;
    templateKey: string | null;
    qty: number;
    distanceKm: number | null;
    deliverySlot: string | null;
    unitPrice: number | null;
    shipFee: number | null;
    paid: number;
    status: string;
    note: string | null;
  }[];
  settings: Partial<Settings>;
};

export async function importData(p: ImportPayload, replace: boolean) {
  return safe(async () => {
    const db = getDb();
    if (replace) {
      const [oldItems, oldTpls] = await Promise.all([db.select().from(items), db.select().from(templates)]);
      const keys = [...oldItems.map((x) => x.imageKey), ...oldTpls.flatMap((x) => x.images)].filter(Boolean) as string[];
      if (keys.length) await env().BUCKET.delete(keys);
      await db.delete(orders);
      await db.delete(templates); // cascades template_items
      await db.delete(items);
    }
    const s = { ...(await getSettings()), ...p.settings };
    await writeSettings(s);

    const cats = await db.select().from(categories);
    const catId = new Map(cats.map((c) => [c.name, c.id]));
    const newCats = [...new Set(p.items.map((i) => i.category).filter((c): c is string => !!c && !catId.has(c)))];
    const catIds = await insertMany(categories, newCats.map((name, i) => ({ name, sortOrder: cats.length + i + 1 })));
    newCats.forEach((name, i) => catId.set(name, catIds[i]));

    const itemIds = await insertMany(
      items,
      p.items.map((i) => ({
        name: i.name,
        categoryId: i.category ? catId.get(i.category) ?? null : null,
        spec: i.spec,
        price: i.price,
        store: i.store,
        expiry: i.expiry,
        note: i.note,
        imageKey: i.imageKey ?? null,
      })),
    );
    const byRow = new Map(p.items.map((i, k) => [i.row, { id: itemIds[k], price: i.price }]));

    const tplIds = await insertMany(templates, p.templates.map((t) => ({ name: t.name, salePrice: t.salePrice })));
    await insertMany(
      templateItems,
      p.templates.flatMap((t, k) =>
        t.lines.filter((l) => byRow.has(l.row)).map((l, i) => ({ templateId: tplIds[k], itemId: byRow.get(l.row)!.id, qty: l.qty, sortOrder: i })),
      ),
    );
    const tplByKey = new Map(
      p.templates.map((t, k) => [
        t.key,
        { id: tplIds[k], name: t.name, calc: templateCost(t.lines.map((l) => ({ qty: l.qty, price: byRow.get(l.row)?.price ?? 0 })), s, t.salePrice) },
      ]),
    );

    await insertMany(
      orders,
      p.orders.map((o) => {
        const t = o.templateKey ? tplByKey.get(o.templateKey) : undefined;
        const unitPrice = o.unitPrice ?? t?.calc.sale ?? 0;
        return {
          orderDate: o.orderDate,
          customerName: o.customerName,
          phone: o.phone,
          address: o.address,
          templateId: t?.id ?? null,
          templateName: t?.name ?? o.templateKey,
          qty: o.qty,
          distanceKm: o.distanceKm,
          deliverySlot: o.deliverySlot,
          unitPrice,
          unitCost: Math.round(t?.calc.cost ?? 0),
          shipFee: o.shipFee ?? shipFee(o.distanceKm, o.qty * unitPrice, s),
          paid: o.paid,
          status: o.status,
          note: o.note,
        };
      }),
    );
    return { items: itemIds.length, templates: tplIds.length, orders: p.orders.length };
  });
}

export async function getExportData() {
  return safe(async () => {
    const s = await getSettings();
    const db = getDb();
    const [{ items: its, categories: cats }, tpls, os, ex] = await Promise.all([
      loadItems(),
      loadTemplates(s),
      db.select().from(orders).orderBy(asc(orders.orderDate), asc(orders.id)),
      db.select().from(expenses).orderBy(desc(expenses.date)),
    ]);
    const cat = new Map(cats.map((c) => [c.id, c.name]));
    return {
      settings: s,
      items: its.map((i) => ({ ...i, category: i.categoryId ? cat.get(i.categoryId) ?? null : null })),
      templates: tpls,
      orders: os,
      expenses: ex,
    };
  }, false);
}

export type ExportData = Extract<Awaited<ReturnType<typeof getExportData>>, { ok: true }>["data"];
