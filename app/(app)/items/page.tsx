import { loadItems } from "@/lib/data";
import { getSettings } from "@/lib/db";
import { ItemsClient } from "./items-client";

export default async function ItemsPage() {
  const [{ items, categories }, settings] = await Promise.all([loadItems(), getSettings()]);
  return <ItemsClient items={items} categories={categories} settings={settings} />;
}
