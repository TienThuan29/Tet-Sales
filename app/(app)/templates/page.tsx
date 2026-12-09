import { loadTemplates } from "@/lib/data";
import { TemplatesClient } from "./templates-client";

export default async function TemplatesPage() {
  return <TemplatesClient templates={await loadTemplates()} />;
}
