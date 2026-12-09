"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftIcon,
  ClipboardListIcon,
  FolderTreeIcon,
  GiftIcon,
  LayoutDashboardIcon,
  LogOutIcon,
  SettingsIcon,
  ShoppingCartIcon,
  StoreIcon,
  WalletIcon,
} from "lucide-react";
import { logout } from "@/app/login/actions";
import { Logo } from "@/components/logo";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarSeparator,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";

const NAV = [
  { href: "/", label: "Tổng quan", icon: LayoutDashboardIcon },
  { href: "/templates", label: "Mẫu giỏ quà", icon: GiftIcon },
  { href: "/orders", label: "Đơn hàng", icon: ClipboardListIcon },
  { href: "/shopping", label: "Danh sách đi chợ", icon: ShoppingCartIcon },
  { href: "/items", label: "Bảng giá chợ", icon: StoreIcon },
  { href: "/categories", label: "Nhóm hàng", icon: FolderTreeIcon },
  { href: "/expenses", label: "Chi phí phát sinh", icon: WalletIcon },
  { href: "/settings", label: "Thiết lập", icon: SettingsIcon },
];

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));

export function AppSidebar() {
  const path = usePathname();
  const { setOpenMobile } = useSidebar();
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link href="/" onClick={() => setOpenMobile(false)}>
                {/* size-8! beats the menu button's [&_svg]:size-4 so the logo fills the collapsed 32px button */}
                <Logo className="size-8! shrink-0" />
                <div className="grid leading-tight group-data-[collapsible=icon]:hidden">
                  <span className="font-semibold">T&amp;N</span>
                  <span className="text-xs text-muted-foreground">Giỏ quà Tết</span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarSeparator />
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {NAV.map((n) => (
                <SidebarMenuItem key={n.href}>
                  <SidebarMenuButton asChild isActive={isActive(path, n.href)} tooltip={n.label}>
                    <Link href={n.href} onClick={() => setOpenMobile(false)}>
                      <n.icon />
                      <span>{n.label}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <form action={logout}>
              <SidebarMenuButton type="submit" tooltip="Đăng xuất">
                <LogOutIcon />
                <span>Đăng xuất</span>
              </SidebarMenuButton>
            </form>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

export function AppHeader() {
  const path = usePathname();
  const title = NAV.find((n) => isActive(path, n.href))?.label ?? "T&N Shop";
  const segments = path.split("/").filter(Boolean);
  const parent = segments.length > 1 ? `/${segments[0]}` : null; // e.g. /templates/12 -> /templates
  return (
    <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="mr-1 data-[orientation=vertical]:h-4" />
      {parent && (
        <Button variant="ghost" size="sm" asChild className="-ml-1">
          <Link href={parent} aria-label={`Quay lại ${title}`}>
            <ArrowLeftIcon /> <span className="sr-only sm:not-sr-only">Quay lại</span>
          </Link>
        </Button>
      )}
      <h1 className="truncate text-base font-semibold">{title}</h1>
    </header>
  );
}
