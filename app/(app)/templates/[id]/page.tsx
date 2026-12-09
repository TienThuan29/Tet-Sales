import { notFound } from "next/navigation";
import { loadItems, loadTemplates } from "@/lib/data";
import { getSettings } from "@/lib/db";
import { Builder } from "./builder";

export default async function TemplatePage({ params }: PageProps<"/templates/[id]">) {
  const id = Number((await params).id);
  const settings = await getSettings();
  const [templates, { items, categories }] = await Promise.all([loadTemplates(settings), loadItems()]);
  const template = templates.find((t) => t.id === id);
  if (!template) notFound();
  return <Builder template={template} items={items} categories={categories} settings={settings} />;
}
