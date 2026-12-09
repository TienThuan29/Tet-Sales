"use server";

import { eq } from "drizzle-orm";
import { expenses } from "@/db/schema";
import { getDb } from "@/lib/db";
import { int, str } from "@/lib/form";
import { safe } from "@/lib/safe";

export async function saveExpense(f: FormData) {
  return safe(async () => {
    const id = int(f, "id");
    const values = {
      date: str(f, "date"),
      name: str(f, "name") ?? "",
      category: str(f, "category"),
      amount: int(f, "amount") ?? 0,
      note: str(f, "note"),
    };
    if (!id) return (await getDb().insert(expenses).values(values).returning({ id: expenses.id }))[0].id;
    await getDb().update(expenses).set(values).where(eq(expenses.id, id));
    return id;
  });
}

export async function deleteExpense(id: number) {
  return safe(() => getDb().delete(expenses).where(eq(expenses.id, id)));
}
