import { desc } from "drizzle-orm";
import { orders } from "@/db/schema";
import { loadTemplates } from "@/lib/data";
import { getDb, getSettings } from "@/lib/db";
import { OrdersClient } from "./orders-client";

export default async function OrdersPage() {
  const settings = await getSettings();
  const [rows, templates] = await Promise.all([
    getDb().select().from(orders).orderBy(desc(orders.orderDate), desc(orders.id)),
    loadTemplates(settings),
  ]);
  return <OrdersClient orders={rows} templates={templates} settings={settings} />;
}
