"use client";

import type { Settings } from "@/lib/calc";
import { useRun } from "@/lib/use-run";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { saveSettings } from "./actions";

type Def = [
  key: keyof Settings,
  label: string,
  hint?: string,
  kind?: "percent" | "money" | "number" | "date" | "text" | "lines",
  /** Boolean setting shown as a "Tính vào giá vốn" checkbox under the input. */
  toggle?: keyof Settings,
];

const GROUPS: [string, string, Def[]][] = [
  ["Tính giá", "Dùng cho bảng tính giá vốn và giá bán của mẫu giỏ quà", [
    ["priceBuffer", "Dự phòng tăng giá gần Tết (%)", "Gợi ý 10–15%", "percent", "includePriceBuffer"],
    ["wastage", "Hao hụt: vỡ, móp, hư (%)", "Gợi ý 3–5% tiền nguyên liệu", "percent", "includeWastage"],
    ["shipPerBasket", "Tiền xăng/giao mỗi giỏ (đ)", "Vì freeship nên tính sẵn vào giá vốn", "money", "includeShipPerBasket"],
    ["targetMarkup", "Mức lời mong muốn (% trên giá vốn)", "Dùng để ra giá bán đề xuất", "percent"],
    ["minMargin", "Lời tối thiểu (% trên giá bán)", "Thấp hơn sẽ bị cảnh báo", "percent"],
    ["depositRate", "Tỷ lệ cọc (%)", "Gợi ý 30–50%", "percent"],
  ]],
  ["Giao hàng", "Phí ship tự tính khi tạo đơn (có thể sửa tay)", [
    ["freeshipKm", "Bán kính freeship (km)", undefined, "number"],
    ["freeshipMinOrder", "Đơn tối thiểu để freeship (đ)", undefined, "money"],
    ["shipBaseFee", "Phí ship cơ bản (đ)", "Khi không được freeship", "money"],
    ["shipPerKm", "Phí mỗi km vượt bán kính (đ)", undefined, "money"],
    ["deliverySlots", "Khung giao", "Mỗi dòng một khung", "lines"],
  ]],
  ["Hạn dùng", "Món có hạn dùng ngắn sẽ được tô đỏ", [
    ["orderDeadline", "Hạn chót nhận đơn", "Để trống = tính từ hôm nay", "date"],
    ["expiryWarnMonths", "Cảnh báo khi hạn dùng còn dưới (tháng)", undefined, "number"],
  ]],
  ["Thông tin shop", "In trên hóa đơn ảnh", [
    ["shopName", "Tên shop", undefined, "text"],
    ["shopPhone", "Số điện thoại", undefined, "text"],
    ["shopAddress", "Địa chỉ", undefined, "text"],
    ["expenseCategories", "Nhóm chi phí phát sinh", "Mỗi dòng một nhóm", "lines"],
  ]],
];

export function SettingsForm({ settings }: { settings: Settings }) {
  const [pending, run] = useRun();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        run(() => saveSettings(form), { success: "Đã lưu thiết lập" });
      }}
      className="flex flex-col gap-4"
    >
      <div className="grid gap-4 lg:grid-cols-2">
        {GROUPS.map(([title, desc, defs]) => (
          <Card key={title}>
            <CardHeader>
              <CardTitle>{title}</CardTitle>
              <CardDescription>{desc}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              {defs.map(([key, label, hint, kind = "text", toggle]) => {
                const v = settings[key];
                const value = kind === "percent" ? Math.round(Number(v) * 1000) / 10 : v;
                return (
                  <Field key={key} className={kind === "lines" || kind === "text" ? "sm:col-span-2" : ""}>
                    <FieldLabel htmlFor={key}>{label}</FieldLabel>
                    {kind === "lines" ? (
                      <Textarea id={key} name={key} rows={3} defaultValue={String(value)} />
                    ) : (
                      <Input
                        id={key}
                        name={key}
                        type={kind === "date" ? "date" : kind === "text" ? "text" : "number"}
                        inputMode={kind === "money" ? "numeric" : kind === "percent" || kind === "number" ? "decimal" : undefined}
                        step={kind === "money" ? 1000 : "any"}
                        defaultValue={String(value)}
                      />
                    )}
                    {toggle && (
                      <div className="flex items-center gap-2">
                        <Checkbox id={toggle} name={toggle} defaultChecked={settings[toggle] as boolean} />
                        <Label htmlFor={toggle} className="font-normal">
                          Tính vào giá vốn
                        </Label>
                      </div>
                    )}
                    {hint && <FieldDescription>{hint}</FieldDescription>}
                  </Field>
                );
              })}
            </CardContent>
          </Card>
        ))}
      </div>
      <Button type="submit" disabled={pending} className="sticky bottom-4 self-start shadow-lg">
        {pending && <Spinner />} Lưu thiết lập
      </Button>
    </form>
  );
}
