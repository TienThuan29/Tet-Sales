"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  CopyIcon,
  ImageIcon,
  PlusIcon,
  ReceiptTextIcon,
  RotateCcwIcon,
  Trash2Icon,
} from "lucide-react";
import type { Category, Item } from "@/db/schema";
import { expirySoon, templateCost, type Settings } from "@/lib/calc";
import type { Line, TemplateFull } from "@/lib/data";
import { imgUrl, pct, plain, vnd } from "@/lib/format";
import { useRun } from "@/lib/use-run";
import { ConfirmButton } from "@/components/confirm-button";
import { InvoiceDialog } from "@/components/invoice-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import {
  addLine,
  deleteLine,
  deleteTemplate,
  duplicateTemplate,
  updateLine,
  updateTemplate,
} from "../actions";
import { WarningBadge } from "../templates-client";
import { TemplateGallery } from "./template-gallery";

type Draft = Record<number, { qty?: number; price?: number }>;

export function Builder({
  template: t,
  items,
  categories,
  settings,
}: {
  template: TemplateFull;
  items: Item[];
  categories: Category[];
  settings: Settings;
}) {
  const router = useRouter();
  const [, run] = useRun();
  const [draft, setDraft] = useState<Draft>({});
  const [sale, setSale] = useState<string>(t.salePrice?.toString() ?? "");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [invoiceOpen, setInvoiceOpen] = useState(false);

  // Recompute locally while typing so the summary reacts like a spreadsheet.
  const live = t.lines.map((l) => ({ ...l, ...draft[l.id] }));
  const calc = templateCost(live, settings, sale === "" ? null : Number(sale));

  const saveLine = (l: Line, patch: Parameters<typeof updateLine>[1]) => run(() => updateLine(l.id, patch));
  const edit = (id: number, k: "qty" | "price", v: string) =>
    setDraft((d) => ({ ...d, [id]: { ...d[id], [k]: Number(v) || 0 } }));

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <Card>
          <CardContent className="flex flex-1 flex-col gap-3">
            <Field>
              <FieldLabel htmlFor="tname">Tên mẫu</FieldLabel>
              <Input
                id="tname"
                defaultValue={t.name}
                onBlur={(e) => e.target.value !== t.name && run(() => updateTemplate(t.id, { name: e.target.value }))}
              />
            </Field>
            <Field className="flex-1">
              <FieldLabel htmlFor="tdesc">Mô tả</FieldLabel>
              <Textarea
                id="tdesc"
                rows={4}
                className="flex-1 resize-none"
                defaultValue={t.description ?? ""}
                onBlur={(e) =>
                  e.target.value !== (t.description ?? "") && run(() => updateTemplate(t.id, { description: e.target.value || null }))
                }
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setInvoiceOpen(true)} disabled={!t.lines.length}>
                <ReceiptTextIcon /> Hóa đơn ảnh
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => run(() => duplicateTemplate(t.id), { success: "Đã nhân bản", onOk: (id) => router.push(`/templates/${id}`) })}
              >
                <CopyIcon /> Nhân bản
              </Button>
              <ConfirmButton
                title="Xóa mẫu này?"
                onConfirm={() => run(() => deleteTemplate(t.id), { success: "Đã xóa", onOk: () => router.replace("/templates") })}
              >
                <Button variant="destructive" size="sm">
                  <Trash2Icon /> Xóa
                </Button>
              </ConfirmButton>
            </div>
          </CardContent>
        </Card>
        <TemplateGallery id={t.id} name={t.name} images={t.images} canGenerate={t.lines.length > 0} />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_340px]">
        <Card className="@container gap-0 pb-0">
          <CardHeader className="border-b pb-4">
            <CardTitle>Các món ({t.lines.length})</CardTitle>
            <CardAction className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => run(() => addLine(t.id, null))}>
                Món tự do
              </Button>
              <Button size="sm" onClick={() => setPickerOpen(true)}>
                <PlusIcon /> Thêm món
              </Button>
            </CardAction>
          </CardHeader>
          {t.lines.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">Bấm &quot;Thêm món&quot; để chọn từ Bảng giá chợ.</p>
          ) : (
            // A table when the card is wide enough; in a narrow card (phones, beside the sidebar) each row stacks into a
            // small card so qty/price/total stay visible without scrolling sideways.
            <Table className="@max-2xl:block @2xl:min-w-[640px]">
              <TableHeader className="@max-2xl:hidden">
                <TableRow>
                  <TableHead className="pl-4">Món</TableHead>
                  <TableHead className="w-20">SL</TableHead>
                  <TableHead className="w-32">Đơn giá (đ)</TableHead>
                  <TableHead className="w-28 text-right">Thành tiền</TableHead>
                  <TableHead className="w-40">Hạn dùng</TableHead>
                  <TableHead className="w-20 pr-4">
                    <span className="sr-only">Thao tác</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="@max-2xl:block">
                {t.lines.map((l) => {
                  const qty = draft[l.id]?.qty ?? l.qty;
                  const price = draft[l.id]?.price ?? l.price;
                  const overridden = l.itemId && (l.overridden.name || l.overridden.price || l.overridden.expiry);
                  return (
                    <TableRow key={l.id} className={STACK_ROW}>
                      <TableCell className="pl-4 @max-2xl:col-span-3 @max-2xl:p-0">
                        <div className="flex min-w-48 items-center gap-2">
                          <div className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded border bg-muted">
                            {l.imageKey ? (
                              <img src={imgUrl(l.imageKey)!} alt="" className="size-full object-cover" />
                            ) : (
                              <ImageIcon className="size-4 text-muted-foreground" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <Input
                              key={`n${l.id}-${l.name}`}
                              defaultValue={l.name}
                              aria-label="Tên món"
                              className="h-8"
                              onBlur={(e) => e.target.value !== l.name && saveLine(l, { name: e.target.value })}
                            />
                            <div className="mt-1 flex max-w-72 items-center gap-1 text-xs text-muted-foreground">
                              <span className="truncate">{[l.spec, l.store].filter(Boolean).join(" · ") || (l.itemId ? "" : "Món tự do")}</span>
                              {l.outOfStock && <Badge variant="destructive">Hết hàng</Badge>}
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className={STACK_CELL}>
                        <MobileLabel>SL</MobileLabel>
                        <Input
                          key={`q${l.id}-${l.qty}`}
                          type="number"
                          inputMode="decimal"
                          min={0}
                          step="any"
                          aria-label="Số lượng"
                          className="h-8 @2xl:w-16"
                          defaultValue={l.qty}
                          onChange={(e) => edit(l.id, "qty", e.target.value)}
                          onBlur={(e) => Number(e.target.value) !== l.qty && saveLine(l, { qty: Number(e.target.value) || 0 })}
                        />
                      </TableCell>
                      <TableCell className={STACK_CELL}>
                        <MobileLabel>Đơn giá (đ)</MobileLabel>
                        <Input
                          key={`p${l.id}-${l.price}`}
                          type="number"
                          inputMode="numeric"
                          min={0}
                          step={500}
                          aria-label="Đơn giá"
                          className="h-8 @2xl:w-28"
                          defaultValue={l.price}
                          onChange={(e) => edit(l.id, "price", e.target.value)}
                          onBlur={(e) => Number(e.target.value) !== l.price && saveLine(l, { price: Number(e.target.value) || 0 })}
                        />
                      </TableCell>
                      <TableCell className={`${STACK_CELL} text-right font-medium tabular-nums @max-2xl:pb-2`}>
                        <MobileLabel>Thành tiền</MobileLabel>
                        {vnd(qty * price)}
                      </TableCell>
                      <TableCell className={`${STACK_CELL} @max-2xl:col-span-2`}>
                        <MobileLabel>Hạn dùng</MobileLabel>
                        <Input
                          key={`e${l.id}-${l.expiry}`}
                          type="date"
                          aria-label="Hạn dùng"
                          defaultValue={l.expiry ?? ""}
                          className={`h-8 @2xl:w-36 ${expirySoon(l.expiry, settings) ? "border-destructive text-destructive" : ""}`}
                          onBlur={(e) => e.target.value !== (l.expiry ?? "") && saveLine(l, { expiry: e.target.value || null })}
                        />
                      </TableCell>
                      <TableCell className="pr-4 @max-2xl:self-end @max-2xl:p-0">
                        <div className="flex justify-end gap-1">
                          {overridden && (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label="Lấy lại theo Bảng giá chợ"
                              title="Lấy lại theo Bảng giá chợ"
                              onClick={() => {
                                setDraft((d) => ({ ...d, [l.id]: {} }));
                                saveLine(l, { name: null, price: null, expiry: null });
                              }}
                            >
                              <RotateCcwIcon />
                            </Button>
                          )}
                          <ConfirmButton
                            title="Bỏ món khỏi mẫu?"
                            description={`"${l.name}" sẽ bị bỏ khỏi mẫu này (món vẫn còn trong Bảng giá chợ).`}
                            confirmText="Bỏ món"
                            onConfirm={() => run(() => deleteLine(l.id))}
                          >
                            <Button variant="destructive" size="icon-sm" aria-label="Bỏ món" title="Bỏ món">
                              <Trash2Icon />
                            </Button>
                          </ConfirmButton>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
              <TableFooter className="@max-2xl:block">
                <TableRow className="@max-2xl:flex @max-2xl:justify-between">
                  <TableCell className="pl-4">Tiền nguyên liệu / giỏ</TableCell>
                  <TableCell className="tabular-nums @max-2xl:hidden">{live.reduce((n, l) => n + (l.qty || 0), 0)}</TableCell>
                  <TableCell className="@max-2xl:hidden" />
                  <TableCell className="text-right tabular-nums @max-2xl:pr-4">{vnd(calc.material)}</TableCell>
                  <TableCell colSpan={2} className="@max-2xl:hidden" />
                </TableRow>
              </TableFooter>
            </Table>
          )}
        </Card>

        <div className="flex flex-col gap-4 lg:sticky lg:top-20">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                Bảng tính <WarningBadge warning={calc.warning} />
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-1.5 text-sm">
              <Row label="Tiền nguyên liệu" value={vnd(calc.material)} />
              <Row label={`Hao hụt (${pct(settings.wastage)})`} value={vnd(calc.wastage)} excluded={!settings.includeWastage} />
              <Row label={`Dự phòng tăng giá (${pct(settings.priceBuffer)})`} value={vnd(calc.buffer)} excluded={!settings.includePriceBuffer} />
              <Row label="Ship mỗi giỏ" value={vnd(calc.ship)} excluded={!settings.includeShipPerBasket} />
              <Separator className="my-1" />
              <Row label="Giá vốn / giỏ" value={vnd(calc.cost)} strong />
              <Row label={`Giá đề xuất (lời ${pct(settings.targetMarkup)})`} value={vnd(calc.suggested)} />
              <Field className="my-2">
                <FieldLabel htmlFor="sale">Giá bán chốt (đ)</FieldLabel>
                <Input
                  id="sale"
                  type="number"
                  inputMode="numeric"
                  step={1000}
                  placeholder={String(calc.suggested)}
                  value={sale}
                  onChange={(e) => setSale(e.target.value)}
                  onBlur={() => {
                    const v = sale === "" ? null : Number(sale);
                    if (v !== t.salePrice) run(() => updateTemplate(t.id, { salePrice: v }));
                  }}
                />
                <FieldDescription>Để trống = dùng giá đề xuất</FieldDescription>
              </Field>
              <Row label="Giá bán áp dụng" value={vnd(calc.sale)} strong />
              <Row label="Lời / giỏ" value={`${vnd(calc.profit)} (${pct(calc.margin)})`} strong />
              <Row label="Tiền cọc / giỏ" value={vnd(calc.deposit)} />
              <Row label="Tiền làm 1 giỏ mẫu" value={vnd(calc.material)} />
              <Row label="Số giỏ để gỡ tiền mẫu" value={calc.breakEven === null ? "Không gỡ được" : String(calc.breakEven)} />
            </CardContent>
          </Card>

        </div>
      </div>

      <CommandDialog open={pickerOpen} onOpenChange={setPickerOpen} title="Chọn món" description="Chọn món từ Bảng giá chợ">
        <Command>
          <CommandInput placeholder="Tìm món…" />
          <CommandList className="max-h-[60svh]">
            <CommandEmpty>Không tìm thấy món.</CommandEmpty>
            {[...categories, { id: null, name: "Khác (không có nhóm)" }].map((c) => {
              const list = items.filter((i) => i.categoryId === c.id);
              if (!list.length) return null;
              return (
                <CommandGroup key={c.id ?? "none"} heading={c.name}>
                  {list.map((i) => (
                    <CommandItem
                      key={i.id}
                      value={`${i.id} ${i.name}`}
                      keywords={[plain(i.name), plain(i.spec)]}
                      disabled={i.outOfStock}
                      onSelect={() => run(() => addLine(t.id, i.id), { success: `Đã thêm ${i.name}` })}
                    >
                      {i.imageKey ? (
                        <img src={imgUrl(i.imageKey)!} alt="" loading="lazy" className="size-8 rounded object-cover" />
                      ) : (
                        <ImageIcon />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="truncate">{i.name}</div>
                        <div className="truncate text-xs text-muted-foreground">{i.spec}</div>
                      </div>
                      {i.outOfStock ? <Badge variant="destructive">Hết hàng</Badge> : <span className="text-xs font-medium">{vnd(i.price)}</span>}
                    </CommandItem>
                  ))}
                </CommandGroup>
              );
            })}
          </CommandList>
        </Command>
      </CommandDialog>

      <InvoiceDialog
        open={invoiceOpen}
        onOpenChange={setInvoiceOpen}
        shopName={settings.shopName}
        shopInfo={[settings.shopPhone, settings.shopAddress].filter(Boolean).join(" · ")}
        title={t.name}
        rows={t.lines.map((l) => ({ name: l.name, spec: l.spec, qty: l.qty, expiry: l.expiry }))}
        totals={[["Giá bán", vnd(calc.sale)]]}
        fileName={plain(t.name).replace(/\W+/g, "-") || "gio-qua"}
      />
    </div>
  );
}

const STACK_ROW = "@max-2xl:grid @max-2xl:grid-cols-[4.5rem_1fr_1fr] @max-2xl:items-end @max-2xl:gap-2 @max-2xl:p-3";
const STACK_CELL = "@max-2xl:flex @max-2xl:flex-col @max-2xl:gap-1 @max-2xl:p-0";

/** Column name shown above a cell only when the table is stacked (phones), where the header row is hidden. */
function MobileLabel({ children }: { children: ReactNode }) {
  return <span className="text-xs font-normal text-muted-foreground @2xl:hidden">{children}</span>;
}

/** excluded: shown for reference but not added to "Giá vốn / giỏ" (still priced into the suggested price). */
function Row({ label, value, strong, excluded }: { label: string; value: string; strong?: boolean; excluded?: boolean }) {
  if (excluded)
    return (
      <div className="flex justify-between gap-2 text-muted-foreground">
        <span>
          {label} <span className="text-xs">· không tính</span>
        </span>
        <span className="text-right line-through">{value}</span>
      </div>
    );
  return (
    <div className={`flex justify-between gap-2 ${strong ? "font-semibold" : ""}`}>
      <span className={strong ? "" : "text-muted-foreground"}>{label}</span>
      <span className="text-right">{value}</span>
    </div>
  );
}
