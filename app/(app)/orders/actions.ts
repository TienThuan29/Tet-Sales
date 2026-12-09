"use server";

import { eq } from "drizzle-orm";
import { orders, templates } from "@/db/schema";
import { shipFee } from "@/lib/calc";
import { getDb, getSettings } from "@/lib/db";
import { int, num, str } from "@/lib/form";
import { safe } from "@/lib/safe";

export async function saveOrder(f: FormData) {
  return safe(async () => {
    const db = getDb();
    const id = int(f, "id");
    const templateId = int(f, "templateId");
    const tpl = templateId ? await db.query.templates.findFirst({ where: eq(templates.id, templateId) }) : undefined;
    const qty = int(f, "qty") ?? 1;
    const unitPrice = int(f, "unitPrice") ?? 0;
    const distanceKm = num(f, "distanceKm");
    const values = {
      orderDate: str(f, "orderDate"),
      customerName: str(f, "customerName"),
      phone: str(f, "phone"),
      address: str(f, "address"),
      templateId: tpl?.id ?? null,
      templateName: tpl?.name ?? str(f, "templateName"),
      qty,
      distanceKm,
      deliverySlot: str(f, "deliverySlot"),
      unitPrice,
      unitCost: int(f, "unitCost") ?? 0,
      shipFee: int(f, "shipFee") ?? shipFee(distanceKm, qty * unitPrice, await getSettings()),
      paid: int(f, "paid") ?? 0,
      status: str(f, "status") ?? "Chờ cọc",
      note: str(f, "note"),
    };
    if (!id) return (await db.insert(orders).values(values).returning({ id: orders.id }))[0].id;
    await db.update(orders).set(values).where(eq(orders.id, id));
    return id;
  });
}

export async function deleteOrder(id: number) {
  return safe(() => getDb().delete(orders).where(eq(orders.id, id)));
}

export async function setOrderStatus(id: number, status: string) {
  return safe(() => getDb().update(orders).set({ status }).where(eq(orders.id, id)));
}
