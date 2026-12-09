"use server";

import { eq } from "drizzle-orm";
import { items } from "@/db/schema";
import { env, getDb } from "@/lib/db";
import { int, str } from "@/lib/form";
import { safe } from "@/lib/safe";

async function dropImage(key: string | null | undefined) {
  if (key) await env().BUCKET.delete(key);
}

export async function saveItem(f: FormData) {
  return safe(async () => {
    const db = getDb();
    const id = int(f, "id");
    const values = {
      name: str(f, "name") ?? "",
      categoryId: int(f, "categoryId"),
      spec: str(f, "spec"),
      price: int(f, "price") ?? 0,
      store: str(f, "store"),
      expiry: str(f, "expiry"),
      note: str(f, "note"),
      imageKey: str(f, "imageKey"),
      outOfStock: f.get("outOfStock") === "on",
    };
    if (!id) return (await db.insert(items).values(values).returning({ id: items.id }))[0].id;
    const old = await db.query.items.findFirst({ where: eq(items.id, id) });
    await db.update(items).set(values).where(eq(items.id, id));
    if (old?.imageKey !== values.imageKey) await dropImage(old?.imageKey);
    return id;
  });
}

export async function deleteItem(id: number) {
  return safe(async () => {
    const [row] = await getDb().delete(items).where(eq(items.id, id)).returning();
    await dropImage(row?.imageKey);
  });
}

export async function setOutOfStock(id: number, outOfStock: boolean) {
  return safe(() => getDb().update(items).set({ outOfStock }).where(eq(items.id, id)));
}
