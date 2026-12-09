"use client";

import { useRef, useState } from "react";
import { FileDownIcon, FileUpIcon } from "lucide-react";
import { toast } from "sonner";
import { exportWorkbook, parseWorkbook } from "@/lib/excel";
import { uploadImage } from "@/lib/upload";
import { ConfirmButton } from "@/components/confirm-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { getExportData, importData } from "./actions";

export function DataCard() {
  const input = useRef<HTMLInputElement>(null);
  const [replace, setReplace] = useState(true);
  const [status, setStatus] = useState("");
  const busy = status !== "";

  async function onImport(file: File) {
    try {
      setStatus("Đang đọc file…");
      const parsed = await parseWorkbook(file);
      const { images, ...payload } = parsed;
      let done = 0;
      const queue = payload.items.filter((i) => images.has(i.row));
      // 4 uploads at a time: fast enough, gentle on mobile data.
      await Promise.all(
        Array.from({ length: 4 }, async () => {
          for (let it = queue.shift(); it; it = queue.shift()) {
            it.imageKey = await uploadImage(images.get(it.row)!).catch(() => null);
            setStatus(`Đang tải ảnh ${++done}/${images.size}…`);
          }
        }),
      );
      setStatus("Đang lưu dữ liệu…");
      const r = await importData(payload, replace);
      if (!r.ok) throw new Error(r.error);
      toast.success(`Đã nhập ${r.data.items} món, ${r.data.templates} mẫu, ${r.data.orders} đơn`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setStatus("");
    }
  }

  async function onExport() {
    try {
      setStatus("Đang xuất file…");
      const r = await getExportData();
      if (!r.ok) throw new Error(r.error);
      const warnings = await exportWorkbook(r.data);
      warnings.forEach((w) => toast.warning(w));
      toast.success("Đã xuất file Excel");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setStatus("");
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Dữ liệu Excel</CardTitle>
        <CardDescription>
          Nhập/xuất theo đúng mẫu file &quot;Giỏ quà Tết tính giá&quot; (Bảng giá chợ, Giá vốn 5 mẫu, Đơn hàng, Thiết lập). Ảnh trong
          Bảng giá chợ được tải lên kho ảnh.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <Checkbox id="replace" checked={replace} onCheckedChange={(v) => setReplace(v === true)} />
          <Label htmlFor="replace">Khi nhập: xóa bảng giá, mẫu giỏ và đơn hàng hiện có</Label>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          {replace ? (
            <ConfirmButton
              title="Nhập và thay toàn bộ dữ liệu?"
              description="Bảng giá chợ, mẫu giỏ quà, đơn hàng và ảnh hiện có sẽ bị xóa vĩnh viễn rồi thay bằng dữ liệu trong file. Bỏ tick ở trên nếu chỉ muốn thêm vào dữ liệu hiện có."
              confirmText="Xóa và chọn file"
              onConfirm={() => input.current?.click()}
            >
              <Button variant="outline" disabled={busy}>
                <FileUpIcon /> Nhập từ Excel
              </Button>
            </ConfirmButton>
          ) : (
            <Button variant="outline" disabled={busy} onClick={() => input.current?.click()}>
              <FileUpIcon /> Nhập từ Excel
            </Button>
          )}
          <Button disabled={busy} onClick={onExport}>
            <FileDownIcon /> Xuất Excel
          </Button>
        </div>
        {busy && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner /> {status}
          </p>
        )}
        <input
          ref={input}
          type="file"
          accept=".xlsx"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) onImport(f);
          }}
        />
      </CardContent>
    </Card>
  );
}
