"use client";

// Excel import/export runs in the browser: exceljs is ~1MB and must stay out of the Worker bundle.
import type { CellValue, Workbook, Worksheet } from "exceljs";
import type { Settings } from "@/lib/calc";
import type { ExportData, ImportPayload } from "@/app/(app)/settings/actions";
import { plain } from "@/lib/format";

const loadExcel = async () => (await import("exceljs")).default;

/** [setting key, label prefix in sheet "Thiết lập" (no diacritics), row in our template] */
const SETTING_ROWS: [keyof Settings, string, number][] = [
  ["priceBuffer", "du phong tang gia", 5],
  ["wastage", "hao hut", 6],
  ["shipPerBasket", "tien xang", 7],
  ["targetMarkup", "muc loi mong muon", 8],
  ["minMargin", "loi toi thieu", 9],
  ["depositRate", "ty le coc", 10],
  ["freeshipKm", "ban kinh freeship", 11],
  ["freeshipMinOrder", "don toi thieu", 12],
  ["shipBaseFee", "phi ship co ban", 13],
  ["shipPerKm", "phi moi km", 14],
];

function raw(v: CellValue): unknown {
  if (v === null || v === undefined || v instanceof Date || typeof v !== "object") return v ?? null;
  if ("result" in v) return raw(v.result as CellValue);
  if ("richText" in v) return v.richText.map((t) => t.text).join("");
  if ("text" in v) return String(v.text);
  return null; // errors, shared formulas without result
}
const text = (v: CellValue) => {
  const r = raw(v);
  if (r === null) return null;
  if (r instanceof Date) return r.toISOString().slice(0, 10);
  return String(r).trim() || null;
};
const number = (v: CellValue) => {
  const r = raw(v);
  if (typeof r === "number") return r;
  const s = String(r ?? "").replace(/[^\d.-]/g, "");
  return s && Number.isFinite(Number(s)) ? Number(s) : null;
};
const date = (v: CellValue) => {
  const r = raw(v);
  if (r instanceof Date) return r.toISOString().slice(0, 10);
  if (typeof r === "number") return new Date(Math.round((r - 25569) * 864e5)).toISOString().slice(0, 10); // Excel serial
  const m = String(r ?? "").match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
};

/** Finds the header row containing `marker` and maps header text (no diacritics) -> column number. */
function headers(ws: Worksheet, marker: string) {
  for (let r = 1; r <= 15; r++) {
    const cols = new Map<string, number>();
    ws.getRow(r).eachCell((c, col) => cols.set(plain(text(c.value)), col));
    if (cols.has(plain(marker))) return { row: r, col: (name: string) => [...cols].find(([k]) => k.startsWith(plain(name)))?.[1] };
  }
  return null;
}

export type ParsedWorkbook = ImportPayload & { images: Map<number, Blob> };

export async function parseWorkbook(file: File): Promise<ParsedWorkbook> {
  const ExcelJS = await loadExcel();
  const wb: Workbook = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  const out: ParsedWorkbook = { items: [], templates: [], orders: [], settings: {}, images: new Map() };

  const p = wb.getWorksheet("Bảng giá chợ");
  const ph = p && headers(p, "Tên món");
  if (!p || !ph) throw new Error('Không tìm thấy sheet "Bảng giá chợ" với cột "Tên món"');
  const cell = (ws: Worksheet, r: number, c: number | undefined) => (c ? ws.getRow(r).getCell(c).value : null);
  for (let r = ph.row + 1; r <= p.rowCount; r++) {
    const name = text(cell(p, r, ph.col("Tên món")));
    if (!name) continue;
    out.items.push({
      row: r,
      name,
      category: text(cell(p, r, ph.col("Nhóm"))),
      spec: text(cell(p, r, ph.col("Quy cách"))),
      price: number(cell(p, r, ph.col("Đơn giá"))) ?? 0,
      store: text(cell(p, r, ph.col("Nơi mua"))),
      expiry: date(cell(p, r, ph.col("Hạn dùng"))),
      note: text(cell(p, r, ph.col("Ghi chú"))),
    });
  }
  for (const img of p.getImages()) {
    const media = wb.getImage(Number(img.imageId)) as unknown as { buffer: Uint8Array; extension: string };
    const row = Math.floor(img.range.tl.nativeRow) + 1;
    out.images.set(row, new Blob([media.buffer as BlobPart], { type: `image/${media.extension === "jpg" ? "jpeg" : media.extension}` }));
  }

  const g = wb.getWorksheet("Giá vốn 5 mẫu");
  const gh = g && headers(g, "Tên món");
  if (g && gh) {
    const labelCol = gh.col("Tên món")!;
    let saleRow = 0;
    for (let r = gh.row + 1; r <= g.rowCount; r++) if (plain(text(cell(g, r, labelCol))).startsWith("gia ban chot")) saleRow = r;
    g.getRow(gh.row).eachCell((c, col) => {
      const key = text(c.value);
      if (!plain(key).startsWith("mau ")) return;
      const lines: { row: number; qty: number }[] = [];
      for (let r = gh.row + 1; r <= g.rowCount; r++) {
        const qty = number(cell(g, r, col));
        if (qty && out.items.some((i) => i.row === r)) lines.push({ row: r, qty });
      }
      if (lines.length)
        out.templates.push({
          key: key!,
          name: text(cell(g, gh.row - 1, col)) ?? key!,
          salePrice: saleRow ? number(cell(g, saleRow, col)) : null,
          lines,
        });
    });
  }

  const o = wb.getWorksheet("Đơn hàng");
  const oh = o && headers(o, "Tên khách");
  if (o && oh) {
    for (let r = oh.row + 1; r <= o.rowCount; r++) {
      const get = (h: string) => cell(o, r, oh.col(h));
      const templateKey = text(get("Mẫu"));
      const customerName = text(get("Tên khách"));
      if (!templateKey && !customerName) continue;
      out.orders.push({
        orderDate: date(get("Ngày đặt")),
        customerName,
        phone: text(get("SĐT")),
        address: text(get("Địa chỉ")),
        templateKey,
        qty: number(get("SL giỏ")) ?? 1,
        distanceKm: number(get("Khoảng cách")),
        deliverySlot: text(get("Khung giao")),
        unitPrice: number(get("Đơn giá")),
        shipFee: number(get("Phí ship")),
        paid: number(get("Đã nhận")) ?? 0,
        status: text(get("Trạng thái")) ?? "Chờ cọc",
        note: text(get("Ghi chú")),
      });
    }
  }

  const s = wb.getWorksheet("Thiết lập");
  if (s) {
    for (let r = 1; r <= s.rowCount; r++) {
      const label = plain(text(s.getRow(r).getCell(1).value));
      const hit = SETTING_ROWS.find(([, prefix]) => label.startsWith(prefix));
      const v = number(s.getRow(r).getCell(2).value);
      if (hit && v !== null) (out.settings as Record<string, number>)[hit[0]] = v;
    }
  }
  return out;
}

/** Fills public/templates/gio-qua-tet-template.xlsx (the user's own workbook layout) and downloads it. */
export async function exportWorkbook(data: ExportData) {
  const ExcelJS = await loadExcel();
  const wb: Workbook = new ExcelJS.Workbook();
  await wb.xlsx.load(await (await fetch("/templates/gio-qua-tet-template.xlsx")).arrayBuffer());
  wb.calcProperties.fullCalcOnLoad = true;
  const warnings: string[] = [];
  const asDate = (d: string | null) => (d ? new Date(`${d}T00:00:00Z`) : null);

  // Bảng giá chợ: items, then free-form template lines so the cost sheet can reference them.
  const p = wb.getWorksheet("Bảng giá chợ")!;
  const rowOf = new Map<string, number>();
  const priceRows = [
    ...data.items.map((i) => ({ key: `i${i.id}`, ...i })),
    ...data.templates.flatMap((t) =>
      t.lines.filter((l) => !l.itemId).map((l) => ({ key: `l${l.id}`, name: l.name, category: null, spec: null, price: l.price, store: null, expiry: l.expiry, note: `Món tự do (${t.name})`, outOfStock: false })),
    ),
  ];
  priceRows.forEach((it, i) => {
    const r = 5 + i;
    rowOf.set(it.key, r);
    const row = p.getRow(r);
    row.getCell(1).value = i + 1;
    row.getCell(3).value = it.name;
    row.getCell(4).value = it.category;
    row.getCell(5).value = it.spec;
    row.getCell(6).value = it.price;
    row.getCell(7).value = it.store;
    row.getCell(8).value = asDate(it.expiry);
    row.getCell(8).numFmt = "dd/mm/yyyy";
    row.getCell(9).value = [it.note, it.outOfStock ? "HẾT HÀNG" : null].filter(Boolean).join(" · ") || null;
  });
  if (priceRows.length > 152) warnings.push("Hơn 152 món: các món sau dòng 156 không được tính trong sheet Giá vốn");

  // Giá vốn 5 mẫu
  const g = wb.getWorksheet("Giá vốn 5 mẫu")!;
  const five = [...data.templates].sort((a, b) => a.id - b.id).slice(0, 5);
  if (data.templates.length > 5) warnings.push("File mẫu chỉ có 5 cột mẫu giỏ: đã xuất 5 mẫu tạo sớm nhất");
  five.forEach((t, k) => {
    const col = 5 + k;
    g.getRow(3).getCell(col).value = t.name;
    g.getRow(165).getCell(col).value = t.salePrice;
    for (const l of t.lines) {
      const r = rowOf.get(l.itemId ? `i${l.itemId}` : `l${l.id}`);
      if (r && r <= 156) {
        const c = g.getRow(r).getCell(col);
        c.value = (Number(c.value) || 0) + l.qty;
      }
    }
  });

  // Đơn hàng: J (đơn giá), K (ship), Q (giá vốn) written as values, the rest stays as formulas.
  const o = wb.getWorksheet("Đơn hàng")!;
  data.orders.slice(0, 200).forEach((od, i) => {
    const row = o.getRow(5 + i);
    const k = five.findIndex((t) => t.id === od.templateId);
    row.getCell(2).value = asDate(od.orderDate);
    row.getCell(2).numFmt = "dd/mm/yyyy";
    row.getCell(3).value = od.customerName;
    row.getCell(4).value = od.phone;
    row.getCell(5).value = od.address;
    row.getCell(6).value = k >= 0 ? `Mẫu ${k + 1}` : od.templateName;
    row.getCell(7).value = od.qty;
    row.getCell(8).value = od.distanceKm;
    row.getCell(9).value = od.deliverySlot;
    row.getCell(10).value = od.unitPrice;
    row.getCell(11).value = od.shipFee;
    row.getCell(14).value = od.paid;
    row.getCell(16).value = od.status;
    row.getCell(17).value = od.qty * od.unitCost;
    row.getCell(19).value = od.note;
  });
  if (data.orders.length > 200) warnings.push("File mẫu có 200 dòng đơn: đã xuất 200 đơn đầu");

  const s = wb.getWorksheet("Thiết lập")!;
  for (const [key, , r] of SETTING_ROWS) s.getRow(r).getCell(2).value = data.settings[key] as number;

  const e = wb.addWorksheet("Chi phí phát sinh");
  e.columns = [
    { header: "Ngày", key: "date", width: 12, style: { numFmt: "dd/mm/yyyy" } },
    { header: "Nội dung", key: "name", width: 36 },
    { header: "Nhóm", key: "category", width: 16 },
    { header: "Số tiền (đ)", key: "amount", width: 14, style: { numFmt: "#,##0" } },
    { header: "Ghi chú", key: "note", width: 30 },
  ];
  e.getRow(1).font = { bold: true };
  for (const x of data.expenses) e.addRow({ ...x, date: asDate(x.date) });
  e.addRow({ name: "Tổng", amount: { formula: `SUM(D2:D${data.expenses.length + 1})` } }).font = { bold: true };

  const blob = new Blob([await wb.xlsx.writeBuffer()], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `gio-qua-tet-${new Date().toISOString().slice(0, 10)}.xlsx`;
  a.click();
  URL.revokeObjectURL(a.href);
  return warnings;
}
