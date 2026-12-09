"use client";

import { useState } from "react";
import { PlusIcon, ReceiptTextIcon, SearchIcon } from "lucide-react";
import type { Order } from "@/db/schema";
import { lines, ORDER_STATUSES, orderTotals, shipFee, statusVariant, type Settings } from "@/lib/calc";
import type { TemplateFull } from "@/lib/data";
import { fmtDate, plain, today, vnd } from "@/lib/format";
import { useRun } from "@/lib/use-run";
import { FormDialog } from "@/components/form-dialog";
import { InvoiceDialog } from "@/components/invoice-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { deleteOrder, saveOrder, setOrderStatus } from "./actions";

export function OrdersClient({ orders, templates, settings }: { orders: Order[]; templates: TemplateFull[]; settings: Settings }) {
  const [tab, setTab] = useState("all");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Partial<Order> | null>(null);
  const [invoice, setInvoice] = useState<Order | null>(null);
  const [, run] = useRun();

  const shown = orders.filter(
    (o) =>
      (tab === "all" || o.status === tab) &&
      plain(`${o.customerName} ${o.phone} ${o.address} ${o.templateName} ${o.note}`).includes(plain(q)),
  );
  const sum = shown.reduce(
    (acc, o) => {
      const t = orderTotals(o, settings);
      if (!t.cancelled) acc.total += t.total;
      acc.remaining += t.remaining;
      acc.baskets += t.cancelled ? 0 : o.qty;
      return acc;
    },
    { total: 0, remaining: 0, baskets: 0 },
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <InputGroup className="sm:max-w-xs">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput placeholder="Tìm khách, SĐT, địa chỉ…" value={q} onChange={(e) => setQ(e.target.value)} />
        </InputGroup>
        <Button className="sm:ml-auto" onClick={() => setEditing({ orderDate: today(), qty: 1, status: "Chờ cọc" })}>
          <PlusIcon /> Thêm đơn
        </Button>
      </div>
      {/* Swipe sideways through the statuses on phones, without a visible scrollbar. */}
      <div className="-mx-3 overflow-x-auto overflow-y-hidden px-3 [scrollbar-width:none] sm:mx-0 sm:px-0">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="all">Tất cả</TabsTrigger>
            {ORDER_STATUSES.map((s) => (
              <TabsTrigger key={s} value={s}>
                {s} ({orders.filter((o) => o.status === s).length})
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center text-sm">
        <Card className="gap-0 py-3">
          <div className="text-xs text-muted-foreground">Số giỏ</div>
          <div className="font-semibold">{sum.baskets}</div>
        </Card>
        <Card className="gap-0 py-3">
          <div className="text-xs text-muted-foreground">Tổng tiền</div>
          <div className="font-semibold">{vnd(sum.total)}</div>
        </Card>
        <Card className="gap-0 py-3">
          <div className="text-xs text-muted-foreground">Còn phải thu</div>
          <div className="font-semibold">{vnd(sum.remaining)}</div>
        </Card>
      </div>

      <Card className="gap-0 divide-y py-0">
        {shown.length === 0 && <p className="p-4 text-sm text-muted-foreground">Chưa có đơn nào.</p>}
        {shown.map((o) => {
          const t = orderTotals(o, settings);
          return (
            <div key={o.id} className="flex gap-2 p-3">
              <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setEditing(o)}>
                <div className="truncate font-medium">{o.customerName || "(Khách lẻ)"}</div>
                <div className="truncate text-sm">
                  {o.templateName ?? "—"} <span className="text-muted-foreground">x{o.qty}</span>
                </div>
                <div className="truncate text-xs text-muted-foreground">
                  {[fmtDate(o.orderDate), o.deliverySlot, o.phone].filter(Boolean).join(" · ")}
                </div>
              </button>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="font-semibold">{vnd(t.total)}</span>
                {!t.cancelled && t.remaining > 0 && <span className="text-xs text-muted-foreground">Còn {vnd(t.remaining)}</span>}
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="icon-xs" aria-label="Hóa đơn ảnh" onClick={() => setInvoice(o)}>
                    <ReceiptTextIcon />
                  </Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button type="button" aria-label="Đổi trạng thái">
                        <Badge variant={statusVariant(o.status)}>{o.status}</Badge>
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuLabel>Trạng thái</DropdownMenuLabel>
                      <DropdownMenuRadioGroup value={o.status} onValueChange={(s) => run(() => setOrderStatus(o.id, s), { success: `Đã chuyển: ${s}` })}>
                        {ORDER_STATUSES.map((s) => (
                          <DropdownMenuRadioItem key={s} value={s}>
                            {s}
                          </DropdownMenuRadioItem>
                        ))}
                      </DropdownMenuRadioGroup>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            </div>
          );
        })}
      </Card>

      {editing && (
        <OrderForm order={editing} templates={templates} settings={settings} onClose={() => setEditing(null)} />
      )}
      {invoice && <OrderInvoice order={invoice} templates={templates} settings={settings} onClose={() => setInvoice(null)} />}
    </div>
  );
}

function OrderForm({
  order,
  templates,
  settings,
  onClose,
}: {
  order: Partial<Order>;
  templates: TemplateFull[];
  settings: Settings;
  onClose: () => void;
}) {
  const [v, setV] = useState({
    templateId: order.templateId ? String(order.templateId) : "none",
    qty: String(order.qty ?? 1),
    unitPrice: String(order.unitPrice ?? ""),
    unitCost: String(order.unitCost ?? ""),
    distanceKm: String(order.distanceKm ?? ""),
    shipFee: order.id ? String(order.shipFee ?? "") : "",
    paid: String(order.paid ?? ""),
    status: order.status ?? "Chờ cọc",
  });
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value });
  const n = (s: string) => Number(s) || 0;
  const autoShip = shipFee(v.distanceKm ? n(v.distanceKm) : null, n(v.qty) * n(v.unitPrice), settings);
  const t = orderTotals(
    { qty: n(v.qty), unitPrice: n(v.unitPrice), unitCost: n(v.unitCost), shipFee: v.shipFee === "" ? autoShip : n(v.shipFee), paid: n(v.paid), status: v.status },
    settings,
  );

  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={order.id ? "Sửa đơn" : "Thêm đơn"}
      action={saveOrder}
      onDelete={order.id ? () => deleteOrder(order.id!) : undefined}
    >
      <input type="hidden" name="id" value={order.id ?? ""} />
      <input type="hidden" name="templateName" value={order.templateName ?? ""} />
      <div className="grid grid-cols-2 gap-3">
        <Field className="col-span-2">
          <FieldLabel htmlFor="customerName">Tên khách</FieldLabel>
          <Input id="customerName" name="customerName" defaultValue={order.customerName ?? ""} />
        </Field>
        <Field>
          <FieldLabel htmlFor="phone">SĐT</FieldLabel>
          <Input id="phone" name="phone" type="tel" inputMode="tel" defaultValue={order.phone ?? ""} />
        </Field>
        <Field>
          <FieldLabel htmlFor="orderDate">Ngày đặt</FieldLabel>
          <Input id="orderDate" name="orderDate" type="date" defaultValue={order.orderDate ?? ""} />
        </Field>
        <Field className="col-span-2">
          <FieldLabel htmlFor="address">Địa chỉ</FieldLabel>
          <Input id="address" name="address" defaultValue={order.address ?? ""} />
        </Field>
        <Field className="col-span-2">
          <FieldLabel>Mẫu giỏ quà</FieldLabel>
          <Select
            name="templateId"
            value={v.templateId}
            onValueChange={(id) => {
              const tpl = templates.find((x) => String(x.id) === id);
              setV({ ...v, templateId: id, ...(tpl && { unitPrice: String(tpl.calc.sale), unitCost: String(Math.round(tpl.calc.cost)) }) });
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">{order.templateName && !order.templateId ? order.templateName : "Không chọn"}</SelectItem>
              {templates.map((x) => (
                <SelectItem key={x.id} value={String(x.id)}>
                  {x.name} · {vnd(x.calc.sale)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel htmlFor="qty">SL giỏ</FieldLabel>
          <Input id="qty" name="qty" type="number" inputMode="numeric" min={1} value={v.qty} onChange={set("qty")} />
        </Field>
        <Field>
          <FieldLabel htmlFor="distanceKm">Khoảng cách (km)</FieldLabel>
          <Input id="distanceKm" name="distanceKm" type="number" inputMode="decimal" step="any" value={v.distanceKm} onChange={set("distanceKm")} />
        </Field>
        <Field>
          <FieldLabel htmlFor="unitPrice">Đơn giá bán (đ)</FieldLabel>
          <Input id="unitPrice" name="unitPrice" type="number" inputMode="numeric" value={v.unitPrice} onChange={set("unitPrice")} />
        </Field>
        <Field>
          <FieldLabel htmlFor="unitCost">Giá vốn / giỏ (đ)</FieldLabel>
          <Input id="unitCost" name="unitCost" type="number" inputMode="numeric" value={v.unitCost} onChange={set("unitCost")} />
        </Field>
        <Field>
          <FieldLabel htmlFor="shipFee">Phí ship (đ)</FieldLabel>
          <Input id="shipFee" name="shipFee" type="number" inputMode="numeric" placeholder={`Tự tính: ${autoShip}`} value={v.shipFee} onChange={set("shipFee")} />
        </Field>
        <Field>
          <FieldLabel htmlFor="deliverySlot">Khung giao</FieldLabel>
          <Input id="deliverySlot" name="deliverySlot" list="slots" defaultValue={order.deliverySlot ?? ""} />
          <datalist id="slots">
            {lines(settings.deliverySlots).map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </Field>
        <Field>
          <FieldLabel htmlFor="paid">Đã nhận (đ)</FieldLabel>
          <Input id="paid" name="paid" type="number" inputMode="numeric" value={v.paid} onChange={set("paid")} />
          <FieldDescription>Cọc cần thu: {vnd(t.depositNeeded)}</FieldDescription>
        </Field>
        <Field>
          <FieldLabel>Trạng thái</FieldLabel>
          <Select name="status" value={v.status} onValueChange={(s) => setV({ ...v, status: s })}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ORDER_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field className="col-span-2">
          <FieldLabel htmlFor="note">Ghi chú</FieldLabel>
          <Textarea id="note" name="note" rows={2} defaultValue={order.note ?? ""} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-1 rounded-md bg-muted p-3 text-sm">
        <span>Tổng tiền</span>
        <span className="text-right font-semibold">{vnd(t.total)}</span>
        <span>Còn phải thu</span>
        <span className="text-right">{vnd(t.remaining)}</span>
        <span>Giá vốn</span>
        <span className="text-right">{vnd(t.cost)}</span>
        <span>Lời</span>
        <span className="text-right font-semibold">{vnd(t.profit)}</span>
      </div>
    </FormDialog>
  );
}

function OrderInvoice({ order: o, templates, settings, onClose }: { order: Order; templates: TemplateFull[]; settings: Settings; onClose: () => void }) {
  const tpl = templates.find((t) => t.id === o.templateId);
  const t = orderTotals(o, settings);
  return (
    <InvoiceDialog
      open
      onOpenChange={(v) => !v && onClose()}
      shopName={settings.shopName}
      shopInfo={[settings.shopPhone, settings.shopAddress].filter(Boolean).join(" · ")}
      title="Hóa đơn bán hàng"
      info={[
        ["Khách hàng", o.customerName ?? ""],
        ["SĐT", o.phone ?? ""],
        ["Địa chỉ", o.address ?? ""],
        ["Ngày đặt", fmtDate(o.orderDate)],
        ["Khung giao", o.deliverySlot ?? ""],
        ["Mẫu", `${o.templateName ?? ""} x ${o.qty} giỏ`],
      ].filter(([, v]) => v) as [string, string][]}
      rows={(tpl?.lines ?? []).map((l) => ({ name: l.name, spec: l.spec, qty: l.qty * o.qty, expiry: l.expiry }))}
      totals={[
        ["Tổng tiền", vnd(t.total)],
        ...(o.shipFee ? [["Trong đó phí ship", vnd(o.shipFee)] as [string, string]] : []),
        ["Đã nhận", vnd(o.paid)],
        ["Còn phải thu", vnd(t.remaining)],
      ]}
      fileName={`hoa-don-${o.id}`}
    />
  );
}
