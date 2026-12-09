"use server";

import { desc, eq } from "drizzle-orm";
import { agentChats } from "@/db/schema";
import { getDb } from "@/lib/db";
import { safe } from "@/lib/safe";
import type { AgentUIMessage } from "./tools";

export async function listChats() {
  return safe(
    () =>
      getDb()
        .select({ id: agentChats.id, title: agentChats.title, updatedAt: agentChats.updatedAt })
        .from(agentChats)
        .orderBy(desc(agentChats.updatedAt))
        .limit(30),
    false,
  );
}

export async function loadChat(id: string) {
  return safe(async () => {
    const row = await getDb().query.agentChats.findFirst({ where: eq(agentChats.id, id) });
    return (row?.messages ?? []) as AgentUIMessage[];
  }, false);
}

export async function deleteChat(id: string) {
  return safe(() => getDb().delete(agentChats).where(eq(agentChats.id, id)), false);
}
