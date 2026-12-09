import Link from "next/link";
import { expenses, orders } from "@/db/schema";
import { expirySoon, ORDER_STATUSES, orderTotals, statusVariant } from "@/lib/calc";
import { loadItems, loadTemplates } from "@/lib/data";
import { getDb, getSettings } from "@/lib/db";
import { vnd } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default async function Dashboard() {
  const settings = await getSettings();
  const db = getDb();
  const [os, ex, templates, { items }] = await Promise.all([
    db.select().from(orders),
    db.select().from(expenses),
    loadTemplates(settings),
    loadItems(),
  ]);

  let revenue = 0, profit = 0, collected = 0, remaining = 0, baskets = 0, activeOrders = 0;
  const sold = new Map<number, { qty: number; profit: number }>();
  for (const o of os) {
    const t = orderTotals(o, settings);
    profit += t.profit;
    collected += o.paid;
    remaining += t.remaining;
    if (t.cancelled) continue;
    activeOrders++;
    revenue += t.total;
    baskets += o.qty;
    if (o.templateId) {
      const s = sold.get(o.templateId) ?? { qty: 0, profit: 0 };
      s.qty += o.qty;
      s.profit += t.profit;
      sold.set(o.templateId, s);
    }
  }
  const expenseTotal = ex.reduce((s, e) => s + e.amount, 0);
  const top = templates
    .map((t) => ({ t, ...(sold.get(t.id) ?? { qty: 0, profit: 0 }) }))
    .sort((a, b) => b.qty - a.qty)
    .slice(0, 5);
  const warnTemplates = templates.filter((t) => t.calc.warning !== "OK");
  const oosInTemplates = templates.filter((t) => t.lines.some((l) => l.outOfStock));
  const expiring = items.filter((i) => !i.outOfStock && expirySoon(i.expiry, settings));

  const kpis = [
    ["Doanh thu", vnd(revenue), `${activeOrders} đơn · ${baskets} giỏ`],
    ["Lời gộp", vnd(profit), "Tổng tiền − giá vốn"],
    ["Chi phí phát sinh", vnd(expenseTotal), `${ex.length} khoản`],
    ["Lời ròng", vnd(profit - expenseTotal), "Lời gộp − chi phí"],
    ["Đã thu", vnd(collected), "Tiền cọc + thanh toán"],
    ["Còn phải thu", vnd(remaining), "Chưa thu của khách"],
    ["Mẫu giỏ quà", String(templates.length), `${warnTemplates.length} mẫu cần xem lại giá`],
    ["Bảng giá chợ", `${items.length} món`, `${items.filter((i) => i.outOfStock).length} món hết hàng`],
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map(([label, value, hint]) => (
          <Card key={label} className="gap-1 py-4">
            <CardHeader className="px-4">
              <CardDescription>{label}</CardDescription>
              <CardTitle className="text-lg sm:text-xl">{value}</CardTitle>
            </CardHeader>
            <CardContent className="px-4 text-xs text-muted-foreground">{hint}</CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Đơn theo trạng thái</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {ORDER_STATUSES.map((s) => {
              const n = os.filter((o) => o.status === s).length;
              return (
                <Link key={s} href="/orders" className="flex items-center gap-3">
                  <Badge variant={statusVariant(s)} className="w-24 justify-center">
                    {s}
                  </Badge>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                    <div className="h-full bg-primary" style={{ width: `${os.length ? (n / os.length) * 100 : 0}%` }} />
                  </div>
                  <span className="w-8 text-right text-sm font-medium">{n}</span>
                </Link>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Mẫu bán chạy</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col divide-y">
            {top.length === 0 && <p className="text-sm text-muted-foreground">Chưa có mẫu.</p>}
            {top.map(({ t, qty, profit }) => (
              <Link key={t.id} href={`/templates/${t.id}`} className="flex justify-between gap-2 py-2 text-sm">
                <span className="truncate">{t.name}</span>
                <span className="shrink-0 text-muted-foreground">
                  {qty} giỏ · lời {vnd(profit)}
                </span>
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Cần chú ý</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm">
            {warnTemplates.map((t) => (
              <Link key={t.id} href={`/templates/${t.id}`} className="flex justify-between gap-2">
                <span className="truncate">{t.name}</span>
                <Badge variant="destructive">{t.calc.warning}</Badge>
              </Link>
            ))}
            {oosInTemplates.map((t) => (
              <Link key={`o${t.id}`} href={`/templates/${t.id}`} className="flex justify-between gap-2">
                <span className="truncate">{t.name}</span>
                <Badge variant="outline">Có món hết hàng</Badge>
              </Link>
            ))}
            {expiring.length > 0 && (
              <Link href="/items" className="flex justify-between gap-2">
                <span>Món sắp hết hạn dùng</span>
                <Badge variant="outline">{expiring.length} món</Badge>
              </Link>
            )}
            {!warnTemplates.length && !oosInTemplates.length && !expiring.length && (
              <p className="text-muted-foreground">Mọi thứ đều ổn.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
