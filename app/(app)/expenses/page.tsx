import { desc } from "drizzle-orm";
import { expenses } from "@/db/schema";
import { getDb, getSettings } from "@/lib/db";
import { lines } from "@/lib/calc";
import { ExpensesClient } from "./expenses-client";

export default async function ExpensesPage() {
  const [rows, s] = await Promise.all([
    getDb().select().from(expenses).orderBy(desc(expenses.date), desc(expenses.id)),
    getSettings(),
  ]);
  return <ExpensesClient expenses={rows} categories={lines(s.expenseCategories)} />;
}
