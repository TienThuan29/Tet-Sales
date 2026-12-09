import { loadItems } from "@/lib/data";
import { CategoriesClient } from "./categories-client";

export default async function CategoriesPage() {
  const { items, categories } = await loadItems();
  const counts = Object.fromEntries(categories.map((c) => [c.id, items.filter((i) => i.categoryId === c.id).length]));
  return <CategoriesClient categories={categories} counts={counts} />;
}
