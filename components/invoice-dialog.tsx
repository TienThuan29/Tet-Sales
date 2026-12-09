"use client";

import { useCallback, useRef, useState } from "react";
import { DownloadIcon, Share2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { fmtDate } from "@/lib/format";

export type InvoiceRow = { name: string; spec?: string | null; qty: number; expiry?: string | null };

/** Black-on-white receipt without per-item prices, exported as PNG. */
export function InvoiceDialog({
  open,
  onOpenChange,
  shopName,
  shopInfo,
  title,
  info = [],
  rows,
  totals,
  footer,
  fileName,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  shopName: string;
  shopInfo?: string;
  title: string;
  info?: [string, string][];
  rows: InvoiceRow[];
  totals: [string, string][];
  footer?: string;
  fileName: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  // The receipt is always laid out at 560px (that is the exported image); on narrow screens the preview is
  // scaled down to fit instead of scrolling sideways. The scale sits on a wrapper so the export is unaffected.
  const [fit, setFit] = useState<{ scale: number; height?: number }>({ scale: 1 });
  const box = useCallback((el: HTMLDivElement | null) => {
    if (!el || !ref.current) return;
    const receipt = ref.current;
    const ro = new ResizeObserver(() => {
      const scale = Math.min(1, el.clientWidth / receipt.offsetWidth);
      setFit({ scale, height: receipt.offsetHeight * scale });
    });
    ro.observe(el);
    ro.observe(receipt);
    return () => ro.disconnect();
  }, []);

  async function render() {
    const { toBlob } = await import("html-to-image");
    const blob = await toBlob(ref.current!, { pixelRatio: 2, backgroundColor: "#ffffff" });
    if (!blob) throw new Error("Không tạo được ảnh");
    return new File([blob], `${fileName}.png`, { type: "image/png" });
  }

  async function exec(kind: "download" | "share") {
    setBusy(true);
    try {
      const file = await render();
      if (kind === "share" && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title });
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(file);
        a.download = file.name;
        a.click();
        URL.revokeObjectURL(a.href);
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Hóa đơn ảnh</DialogTitle>
        </DialogHeader>
        <div ref={box} className="overflow-hidden rounded-md border" style={{ height: fit.height }}>
          <div className="w-fit origin-top-left" style={{ transform: `scale(${fit.scale})` }}>
            <div ref={ref} className="w-[560px] bg-white p-8 font-sans text-[13px] leading-relaxed text-black">
              <div className="text-center">
                <div className="text-xl font-bold uppercase">{shopName}</div>
                {shopInfo && <div className="text-xs">{shopInfo}</div>}
                <div className="mt-4 text-lg font-bold uppercase">{title}</div>
              </div>
              {info.length > 0 && (
                <div className="mt-4 grid grid-cols-[auto_1fr] gap-x-3">
                  {info.map(([k, v]) => (
                    <div key={k} className="contents">
                      <span>{k}:</span>
                      <span className="font-medium">{v}</span>
                    </div>
                  ))}
                </div>
              )}
              <table className="mt-4 w-full border-collapse">
                <thead>
                  <tr className="border-y-2 border-black text-left">
                    <th className="py-1.5 pr-2 w-8">STT</th>
                    <th className="py-1.5 pr-2">Tên sản phẩm</th>
                    <th className="py-1.5 pr-2 text-center w-12">SL</th>
                    <th className="py-1.5 text-right w-24">Hạn sử dụng</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} className="border-b border-black/30 align-top">
                      <td className="py-1.5 pr-2">{i + 1}</td>
                      <td className="py-1.5 pr-2">
                        {r.name}
                        {r.spec && <span className="text-[11px]"> ({r.spec})</span>}
                      </td>
                      <td className="py-1.5 pr-2 text-center">{r.qty}</td>
                      <td className="py-1.5 text-right">{fmtDate(r.expiry) || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-4 ml-auto w-64 border-t-2 border-black pt-2">
                {totals.map(([k, v], i) => (
                  <div key={k} className={`flex justify-between ${i === 0 ? "text-base font-bold" : ""}`}>
                    <span>{k}</span>
                    <span>{v}</span>
                  </div>
                ))}
              </div>
              <div className="mt-6 text-center text-xs italic">{footer ?? "Cảm ơn quý khách! Chúc mừng năm mới an khang thịnh vượng."}</div>
            </div>
          </div>
        </div>
        <DialogFooter className="flex-row gap-2">
          <Button variant="outline" className="flex-1 sm:flex-none" disabled={busy} onClick={() => exec("share")}>
            <Share2Icon /> Chia sẻ
          </Button>
          <Button className="flex-1 sm:flex-none" disabled={busy} onClick={() => exec("download")}>
            {busy ? <Spinner /> : <DownloadIcon />} Tải ảnh
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
