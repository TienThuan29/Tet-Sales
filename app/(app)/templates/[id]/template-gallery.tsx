"use client";

import { useRef, useState } from "react";
import { DownloadIcon, ImageIcon, ImagePlusIcon, SparklesIcon, StarIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { imgUrl } from "@/lib/format";
import { uploadImage } from "@/lib/upload";
import { useRun } from "@/lib/use-run";
import { cn } from "@/lib/utils";
import { ConfirmButton } from "@/components/confirm-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { addTemplateImages, generateTemplateImage, removeTemplateImage, setTemplateCover } from "../actions";

/** Photos of a gift-basket template: uploads (several at once) + Gemini renders. images[0] is the cover shown in the list. */
export function TemplateGallery({ id, name, images, canGenerate }: { id: number; name: string; images: string[]; canGenerate: boolean }) {
  const [sel, setSel] = useState(0);
  const [uploading, setUploading] = useState("");
  const [extra, setExtra] = useState("");
  const [, run] = useRun();
  const [aiPending, runAi] = useRun();
  const input = useRef<HTMLInputElement>(null);
  const index = Math.min(sel, images.length - 1);
  const current = images[index];
  const busy = aiPending || uploading !== "";

  async function upload(files: File[]) {
    if (!files.length) return;
    let done = 0;
    setUploading(`0/${files.length}`);
    try {
      const keys = await Promise.all(
        files.map(async (f) => {
          const key = await uploadImage(f, "templates", 1600);
          setUploading(`${++done}/${files.length}`);
          return key;
        }),
      );
      const first = images.length;
      run(() => addTemplateImages(id, keys), { success: `Đã thêm ${keys.length} ảnh`, onOk: () => setSel(first) });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setUploading("");
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Ảnh mẫu giỏ quà</CardTitle>
        <CardAction>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => input.current?.click()}>
            <ImagePlusIcon /> Tải ảnh
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="relative aspect-[3/4] overflow-hidden rounded-md border bg-muted">
          {current ? (
            <a href={imgUrl(current)!} target="_blank" rel="noreferrer">
              <img src={imgUrl(current)!} alt={name} className="size-full object-contain" />
            </a>
          ) : (
            <div className="flex size-full flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
              <ImageIcon className="size-8" />
              Chưa có ảnh
            </div>
          )}
          {busy && (
            <div className="absolute inset-0 flex items-center justify-center gap-2 bg-background/70 text-sm">
              <Spinner /> {aiPending ? "Gemini đang vẽ…" : `Đang tải ${uploading}`}
            </div>
          )}
          {current && (
            <div className="absolute top-2 right-2 flex gap-1">
              {index === 0 ? (
                <Badge>Ảnh bìa</Badge>
              ) : (
                <Button
                  size="icon-sm"
                  variant="secondary"
                  aria-label="Đặt làm ảnh bìa"
                  title="Đặt làm ảnh bìa"
                  onClick={() => run(() => setTemplateCover(id, current), { success: "Đã đặt làm ảnh bìa", onOk: () => setSel(0) })}
                >
                  <StarIcon />
                </Button>
              )}
              <Button size="icon-sm" variant="secondary" asChild>
                <a href={imgUrl(current)!} download={`${name}-${index + 1}`} aria-label="Tải về" title="Tải về">
                  <DownloadIcon />
                </a>
              </Button>
              <ConfirmButton title="Xóa ảnh này?" onConfirm={() => run(() => removeTemplateImage(id, current), { success: "Đã xóa ảnh" })}>
                <Button size="icon-sm" variant="destructive" aria-label="Xóa ảnh" title="Xóa ảnh" className="bg-background hover:bg-background/90">
                  <Trash2Icon />
                </Button>
              </ConfirmButton>
            </div>
          )}
        </div>

        {images.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {images.map((k, i) => (
              <button
                key={k}
                type="button"
                onClick={() => setSel(i)}
                aria-label={`Ảnh ${i + 1}`}
                className={cn(
                  "relative size-14 shrink-0 overflow-hidden rounded-md border-2",
                  i === index ? "border-primary" : "border-transparent opacity-70",
                )}
              >
                <img src={imgUrl(k)!} alt="" loading="lazy" className="size-full object-cover" />
                {i === 0 && <StarIcon className="absolute top-0.5 left-0.5 size-3 fill-background text-background" />}
              </button>
            ))}
          </div>
        )}

        <div className="flex gap-2">
          <Input placeholder="Yêu cầu cho AI: giỏ mây, nền đỏ…" value={extra} onChange={(e) => setExtra(e.target.value)} />
          <Button
            disabled={busy || !canGenerate}
            title={canGenerate ? undefined : "Thêm món vào mẫu trước"}
            onClick={() =>
              runAi(() => generateTemplateImage(id, extra), { success: "Đã tạo ảnh", onOk: () => setSel(images.length) })
            }
          >
            <SparklesIcon /> Tạo ảnh AI
          </Button>
        </div>
        <input
          ref={input}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = "";
            upload(files);
          }}
        />
      </CardContent>
    </Card>
  );
}
