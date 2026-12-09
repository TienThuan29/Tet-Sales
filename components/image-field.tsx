"use client";

import { useRef, useState } from "react";
import { ImageIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { imgUrl } from "@/lib/format";
import { uploadImage } from "@/lib/upload";

/** Uploads on pick, submits the R2 key via a hidden input named `name`. */
export function ImageField({ name = "imageKey", defaultValue }: { name?: string; defaultValue?: string | null }) {
  const [key, setKey] = useState(defaultValue ?? "");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  return (
    <Field>
      <FieldLabel>Hình ảnh</FieldLabel>
      <input type="hidden" name={name} value={key} />
      <div className="flex items-center gap-3">
        <div className="flex size-20 items-center justify-center overflow-hidden rounded-md border bg-muted">
          {busy ? <Spinner /> : key ? <img src={imgUrl(key)!} alt="" className="size-full object-cover" /> : <ImageIcon className="text-muted-foreground" />}
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => input.current?.click()} disabled={busy}>
          Chọn ảnh
        </Button>
        {key && (
          <Button type="button" variant="ghost" size="icon" aria-label="Bỏ ảnh" onClick={() => setKey("")}>
            <XIcon />
          </Button>
        )}
        <input
          ref={input}
          type="file"
          accept="image/*"
          hidden
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            setBusy(true);
            try {
              setKey(await uploadImage(file));
            } catch (err) {
              toast.error((err as Error).message);
            } finally {
              setBusy(false);
              e.target.value = "";
            }
          }}
        />
      </div>
    </Field>
  );
}
