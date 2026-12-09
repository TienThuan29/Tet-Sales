"use client";

import { useMemo, useState } from "react";
import { ImageIcon, PlusIcon, SearchIcon } from "lucide-react";
import type { Category, Item } from "@/db/schema";
import { expirySoon, type Settings } from "@/lib/calc";
import { fmtDate, imgUrl, plain, vnd } from "@/lib/format";
import { useRun } from "@/lib/use-run";
import { FormDialog } from "@/components/form-dialog";
import { ImageField } from "@/components/image-field";
import { ListPagination } from "@/components/list-pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { deleteItem, saveItem, setOutOfStock } from "./actions";

type Stock = "all" | "in" | "out";

const PAGE_SIZE = 20;

export function ItemsClient({ items, categories, settings }: { items: Item[]; categories: Category[]; settings: Settings }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [stock, setStock] = useState<Stock>("all");
  const [editing, setEditing] = useState<Partial<Item> | null>(null);
  const [page, setPage] = useState(1);
  const [, run] = useRun();
  const catName = new Map(categories.map((c) => [c.id, c.name]));
  const stores = useMemo(() => [...new Set(items.map((i) => i.store).filter(Boolean))] as string[], [items]);

  const shown = items.filter((i) => {
    const text = plain(`${i.name} ${i.spec ?? ""} ${i.store ?? ""} ${i.note ?? ""}`);
    return (
      text.includes(plain(q)) &&
      (cat === "all" || String(i.categoryId) === cat) &&
      (stock === "all" || (stock === "out") === i.outOfStock)
    );
  });

  // ponytail: client-side paging over the already-loaded list; move to server paging if the list grows into thousands.
  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const current = Math.min(page, pages); // clamp after a filter or delete shrinks the list
  const visible = shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <InputGroup className="sm:max-w-xs">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput placeholder="Tìm món, quy cách, nơi mua…" value={q} onChange={(e) => (setQ(e.target.value), setPage(1))} />
        </InputGroup>
        <div className="flex gap-2">
          <Select value={cat} onValueChange={(v) => (setCat(v), setPage(1))}>
            <SelectTrigger className="flex-1 sm:w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả nhóm</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c.id} value={String(c.id)}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={() => setEditing({})}>
            <PlusIcon /> Thêm món
          </Button>
        </div>
      </div>
      <Tabs value={stock} onValueChange={(v) => (setStock(v as Stock), setPage(1))}>
        <TabsList>
          <TabsTrigger value="all">Tất cả ({items.length})</TabsTrigger>
          <TabsTrigger value="in">Còn hàng</TabsTrigger>
          <TabsTrigger value="out">Hết hàng ({items.filter((i) => i.outOfStock).length})</TabsTrigger>
        </TabsList>
      </Tabs>

      {shown.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>Chưa có món nào</EmptyTitle>
            <EmptyDescription>Thêm món mới hoặc nhập từ file Excel ở mục Thiết lập.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <Card className="gap-0 divide-y py-0">
            {visible.map((i) => (
              <div key={i.id} className="flex items-center gap-3 p-3">
                <button type="button" onClick={() => setEditing(i)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                  <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
                    {i.imageKey ? (
                      <img src={imgUrl(i.imageKey)!} alt="" loading="lazy" className={`size-full object-cover ${i.outOfStock ? "opacity-40 grayscale" : ""}`} />
                    ) : (
                      <ImageIcon className="size-5 text-muted-foreground" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className={`truncate font-medium ${i.outOfStock ? "text-muted-foreground line-through" : ""}`}>
                      {i.name || "(Chưa đặt tên)"}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      {[i.spec, i.store].filter(Boolean).join(" · ")}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      <span className="text-sm font-semibold">{vnd(i.price)}</span>
                      {i.categoryId && <Badge variant="secondary">{catName.get(i.categoryId)}</Badge>}
                      {i.expiry && (
                        <Badge variant={expirySoon(i.expiry, settings) ? "destructive" : "outline"}>HSD {fmtDate(i.expiry)}</Badge>
                      )}
                    </div>
                  </div>
                </button>
                <div className="flex shrink-0 flex-col items-center gap-1">
                  <Switch
                    checked={i.outOfStock}
                    aria-label="Hết hàng"
                    onCheckedChange={(v) => run(() => setOutOfStock(i.id, v), { success: v ? "Đã đánh dấu hết hàng" : "Đã bỏ hết hàng" })}
                  />
                  <span className="text-[10px] text-muted-foreground">Hết hàng</span>
                </div>
              </div>
            ))}
          </Card>
          <div className="flex flex-col items-center gap-2">
            <ListPagination page={current} pages={pages} onChange={setPage} />
            <p className="text-xs text-muted-foreground">
              {(current - 1) * PAGE_SIZE + 1}–{Math.min(current * PAGE_SIZE, shown.length)} / {shown.length} món
            </p>
          </div>
        </>
      )}

      {editing && (
        <FormDialog
          open
          onOpenChange={(o) => !o && setEditing(null)}
          title={editing.id ? "Sửa món" : "Thêm món"}
          action={saveItem}
          onDelete={editing.id ? () => deleteItem(editing.id!) : undefined}
        >
          <input type="hidden" name="id" value={editing.id ?? ""} />
          <ImageField defaultValue={editing.imageKey} />
          <Field>
            <FieldLabel htmlFor="name">Tên món</FieldLabel>
            <Input id="name" name="name" defaultValue={editing.name ?? ""} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field>
              <FieldLabel htmlFor="price">Đơn giá (đ)</FieldLabel>
              <Input id="price" name="price" type="number" inputMode="numeric" min={0} step={500} defaultValue={editing.price ?? ""} />
            </Field>
            <Field>
              <FieldLabel>Nhóm</FieldLabel>
              <Select name="categoryId" defaultValue={editing.categoryId ? String(editing.categoryId) : "none"}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Không có</SelectItem>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="spec">Quy cách</FieldLabel>
              <Input id="spec" name="spec" placeholder="Hộp 500g" defaultValue={editing.spec ?? ""} />
            </Field>
            <Field>
              <FieldLabel htmlFor="expiry">Hạn dùng</FieldLabel>
              <Input id="expiry" name="expiry" type="date" defaultValue={editing.expiry ?? ""} />
            </Field>
          </div>
          <Field>
            <FieldLabel htmlFor="store">Nơi mua</FieldLabel>
            <Input id="store" name="store" list="stores" defaultValue={editing.store ?? ""} />
            <datalist id="stores">
              {stores.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </Field>
          <Field>
            <FieldLabel htmlFor="note">Ghi chú</FieldLabel>
            <Textarea id="note" name="note" rows={2} defaultValue={editing.note ?? ""} />
          </Field>
          <div className="flex items-center gap-2">
            <Switch id="outOfStock" name="outOfStock" defaultChecked={editing.outOfStock ?? false} />
            <Label htmlFor="outOfStock">Hết hàng</Label>
          </div>
        </FormDialog>
      )}
    </div>
  );
}
