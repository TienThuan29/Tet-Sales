import { cookies } from "next/headers";
import { requireAuth } from "@/lib/auth";
import { AppHeader, AppSidebar } from "@/components/app-sidebar";
import { AgentChat } from "@/components/agent/agent-chat";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  await requireAuth();
  const open = (await cookies()).get("sidebar_state")?.value !== "false";
  return (
    <SidebarProvider defaultOpen={open}>
      <AppSidebar />
      <SidebarInset>
        <AppHeader />
        <div className="mx-auto w-full max-w-6xl flex-1 p-3 pb-24 sm:p-4 md:p-6">{children}</div>
      </SidebarInset>
      <AgentChat />
    </SidebarProvider>
  );
}
