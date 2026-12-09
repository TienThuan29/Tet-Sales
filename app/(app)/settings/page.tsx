import { getSettings } from "@/lib/db";
import { DataCard } from "./data-card";
import { SettingsForm } from "./settings-form";

export default async function SettingsPage() {
  return (
    <div className="flex flex-col gap-4">
      <SettingsForm settings={await getSettings()} />
      <DataCard />
    </div>
  );
}
