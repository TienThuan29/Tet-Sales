"use server";

import { eq } from "drizzle-orm";
import { categories } from "@/db/schema";
import { getDb } from "@/lib/db";
import { int, str } from "@/lib/form";
import { safe } from "@/lib/safe";

export async function saveCategory(f: FormData) {
  return safe(async () => {
    const id = int(f, "id");
    const values = { name: str(f, "name") ?? "", sortOrder: int(f, "sortOrder") ?? 0 };
    if (!id) return (await getDb().insert(categories).values(values).returning({ id: categories.id }))[0].id;
    await getDb().update(categories).set(values).where(eq(categories.id, id));
    return id;
  });
}

export async function deleteCategory(id: number) {
  return safe(() => getDb().delete(categories).where(eq(categories.id, id)));
}
