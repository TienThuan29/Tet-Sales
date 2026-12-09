"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { GiftIcon, PlusIcon, SparklesIcon } from "lucide-react";
import type { Provider } from "@/lib/ai";
import type { TemplateFull } from "@/lib/data";
import { imgUrl, pct, vnd } from "@/lib/format";
import { useRun } from "@/lib/use-run";
import { ProviderSelect } from "@/components/provider-select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { createTemplate, saveSuggestion, suggestTemplate, type Suggestion } from "./actions";

export function WarningBadge({ warning }: { warning: string }) {
  return <Badge variant={warning === "OK" ? "secondary" : "destructive"}>{warning}</Badge>;
}

export function TemplatesClient({ templates }: { templates: TemplateFull[] }) {
  const router = useRouter();
  const [pending, run] = useRun();
  const [aiOpen, setAiOpen] = useState(false);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={() => setAiOpen(true)}>
          <SparklesIcon /> AI gợi ý theo ngân sách
        </Button>
        <Button disabled={pending} onClick={() => run(createTemplate, { onOk: (id) => router.push(`/templates/${id}`) })}>
          {pending ? <Spinner /> : <PlusIcon />} Tạo mẫu
        </Button>
      </div>

      {templates.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <GiftIcon />
            </EmptyMedia>
            <EmptyTitle>Chưa có mẫu giỏ quà</EmptyTitle>
            <EmptyDescription>Tạo mẫu mới, chọn món từ Bảng giá chợ hoặc để AI gợi ý theo ngân sách.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {templates.map((t) => (
            <Link key={t.id} href={`/templates/${t.id}`}>
              <Card className="h-full gap-2 overflow-hidden py-0 transition-shadow hover:shadow-md">
                <div className="relative">
                  <Thumb t={t} />
                  <div className="absolute top-2 left-2">
                    <WarningBadge warning={t.calc.warning} />
                  </div>
                  {t.images.length > 1 && (
                    <Badge variant="secondary" className="absolute right-2 bottom-2">
                      {t.images.length} ảnh
                    </Badge>
                  )}
                </div>
                <CardHeader className="gap-1 px-3">
                  <CardTitle className="line-clamp-2 text-sm leading-snug sm:text-base">{t.name || "(Chưa đặt tên)"}</CardTitle>
                  <CardDescription className="text-xs">
                    {t.lines.length} món · vốn {vnd(t.calc.cost)}
                  </CardDescription>
                </CardHeader>
                <CardContent className="mt-auto px-3 pb-3">
                  <div className="text-base font-semibold sm:text-lg">{vnd(t.calc.sale)}</div>
                  <div className="text-xs text-muted-foreground">
                    Lời {vnd(t.calc.profit)} ({pct(t.calc.margin)})
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
      <SuggestDialog open={aiOpen} onOpenChange={setAiOpen} />
    </div>
  );
}

/** Gift-basket photos are usually portrait phone shots, so the card image is 9:16. */
function Thumb({ t }: { t: TemplateFull }) {
  if (t.images.length)
    return <img src={imgUrl(t.images[0])!} alt="" loading="lazy" className="aspect-[9/16] w-full bg-muted object-cover" />;
  const pics = t.lines.filter((l) => l.imageKey).slice(0, 4);
  if (!pics.length)
    return (
      <div className="flex aspect-[9/16] items-center justify-center bg-muted">
        <GiftIcon className="size-10 text-muted-foreground" />
      </div>
    );
  return (
    <div className="grid aspect-[9/16] grid-cols-2 grid-rows-2 gap-px overflow-hidden bg-border">
      {pics.map((l) => (
        <img
          key={l.id}
          src={imgUrl(l.imageKey)!}
          alt=""
          loading="lazy"
          className={`size-full min-h-0 bg-white object-cover ${pics.length === 1 ? "col-span-2 row-span-2" : ""}`}
        />
      ))}
    </div>
  );
}

function SuggestDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const [provider, setProvider] = useState<Provider>("claude");
  const [budget, setBudget] = useState("300000");
  const [note, setNote] = useState("");
  const [sug, setSug] = useState<Suggestion | null>(null);
  const [pending, run] = useRun();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>AI gợi ý giỏ quà</DialogTitle>
          <DialogDescription>Chọn món còn hàng trong Bảng giá chợ sao cho giá bán đề xuất sát ngân sách.</DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <div className="flex gap-2">
            <Field>
              <FieldLabel htmlFor="budget">Giá bán mong muốn (đ)</FieldLabel>
              <Input id="budget" type="number" inputMode="numeric" step={10000} value={budget} onChange={(e) => setBudget(e.target.value)} />
            </Field>
            <Field className="w-auto">
              <FieldLabel>AI</FieldLabel>
              <ProviderSelect value={provider} onChange={setProvider} />
            </Field>
          </div>
          <Field>
            <FieldLabel htmlFor="note">Yêu cầu thêm</FieldLabel>
            <Textarea id="note" rows={2} placeholder="VD: tặng sếp, nhiều hạt, không có nước ngọt…" value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <Button disabled={pending || !Number(budget)} onClick={() => run(() => suggestTemplate(provider, Number(budget), note), { onOk: setSug })}>
            {pending ? <Spinner /> : <SparklesIcon />} {sug ? "Gợi ý lại" : "Gợi ý"}
          </Button>
        </FieldGroup>

        {sug && (
          <Card className="gap-3 py-4">
            <CardHeader className="px-4">
              <CardTitle>{sug.name}</CardTitle>
              <CardDescription>{sug.description}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 px-4 text-sm">
              <ul className="divide-y rounded-md border">
                {sug.lines.map((l) => (
                  <li key={l.itemId} className="flex justify-between gap-2 px-3 py-2">
                    <span>
                      {l.name} <span className="text-muted-foreground">x{l.qty}</span>
                    </span>
                    <span className="shrink-0">{vnd(l.price * l.qty)}</span>
                  </li>
                ))}
              </ul>
              <div className="grid grid-cols-2 gap-1">
                <span className="text-muted-foreground">Tiền nguyên liệu</span>
                <span className="text-right">{vnd(sug.calc.material)}</span>
                <span className="text-muted-foreground">Giá vốn</span>
                <span className="text-right">{vnd(sug.calc.cost)}</span>
                <span className="text-muted-foreground">Giá bán đề xuất</span>
                <span className="text-right font-semibold">{vnd(sug.calc.suggested)}</span>
                <span className="text-muted-foreground">Lời / giỏ</span>
                <span className="text-right">
                  {vnd(sug.calc.profit)} ({pct(sug.calc.margin)})
                </span>
              </div>
              {sug.reason && <p className="text-muted-foreground">{sug.reason}</p>}
            </CardContent>
          </Card>
        )}
        {sug && (
          <DialogFooter>
            <Button disabled={pending} onClick={() => run(() => saveSuggestion(sug), { success: "Đã lưu mẫu", onOk: (id) => router.push(`/templates/${id}`) })}>
              Lưu thành mẫu
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
