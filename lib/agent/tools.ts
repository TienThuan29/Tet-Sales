import "server-only";
import { tool, type InferUITools, type UIDataTypes, type UIMessage } from "ai";
import { z } from "zod";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { categories, expenses, items, orders, settings, templateItems, templates } from "@/db/schema";
import { materialBudget, ORDER_STATUSES, templateCost } from "@/lib/calc";
import { loadShoppingList, loadTemplates } from "@/lib/data";
import { env, getDb, getSettings, insertMany } from "@/lib/db";
import type { Result } from "@/lib/safe";
import { MAX_ROWS, readOnlySql } from "./sql";
import { WRITE_TOOLS, type ToolName } from "./shared";
import { deleteCategory, saveCategory } from "@/app/(app)/categories/actions";
import { deleteExpense, saveExpense } from "@/app/(app)/expenses/actions";
import { deleteItem, saveItem } from "@/app/(app)/items/actions";
import { deleteOrder, saveOrder, setOrderStatus } from "@/app/(app)/orders/actions";
import { deleteTemplate, generateTemplateImage, updateTemplate } from "@/app/(app)/templates/actions";

// Write tools reuse the app's server actions (same auth check, R2 cleanup and revalidation).

function must<T>(r: Result<T>): T {
  if (!r.ok) throw new Error(r.error);
  return r.data;
}

/** Server actions read FormData; null/undefined fields are left empty, booleans become checkbox values. */
function form(values: Record<string, unknown>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) {
    if (v === null || v === undefined || v === false) continue;
    f.set(k, v === true ? "on" : String(v));
  }
  return f;
}

const defined = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

const summary = z.string().describe("Mô tả ngắn bằng tiếng Việt về thao tác này để người dùng xác nhận");
const date = z.string().describe("YYYY-MM-DD");

const readTools = {
  query_database: tool({
    description: `Chạy MỘT câu SQL SELECT (SQLite/D1) chỉ đọc để trả lời câu hỏi về dữ liệu. Tối đa ${MAX_ROWS} dòng.`,
    inputSchema: z.object({ sql: z.string() }),
    execute: async ({ sql }) => {
      const [columns, ...rows] = await env().DB.prepare(readOnlySql(sql)).raw({ columnNames: true });
      return { columns: columns as string[], rows: rows.slice(0, MAX_ROWS), truncated: rows.length > MAX_ROWS };
    },
  }),
  template_pricing: tool({
    description: "Bảng tính giá (giá vốn, giá đề xuất, giá bán áp dụng, lời, cọc) và các món của một mẫu giỏ quà, hoặc mọi mẫu nếu bỏ trống templateId.",
    inputSchema: z.object({ templateId: z.number().int().optional() }),
    execute: async ({ templateId }) =>
      (await loadTemplates())
        .filter((t) => !templateId || t.id === templateId)
        .map((t) => ({
          id: t.id,
          name: t.name,
          salePrice: t.salePrice,
          images: t.images.length,
          calc: t.calc,
          lines: t.lines.map((l) => ({ lineId: l.id, itemId: l.itemId, name: l.name, qty: l.qty, price: l.price, expiry: l.expiry, outOfStock: l.outOfStock })),
        })),
  }),
  price_basket: tool({
    description:
      "Tính giá cho một danh sách món giả định (chưa lưu) theo công thức của app. Truyền budget (giá bán mong muốn) để biết tiền nguyên liệu tối đa. Dùng khi lên/gợi ý giỏ theo ngân sách.",
    inputSchema: z.object({
      lines: z.array(z.object({ itemId: z.number().int(), qty: z.number() })).default([]),
      salePrice: z.number().optional(),
      budget: z.number().optional(),
    }),
    execute: async ({ lines, salePrice, budget }) => {
      const s = await getSettings();
      const rows = lines.length ? await getDb().select().from(items).where(inArray(items.id, lines.map((l) => l.itemId))) : [];
      const byId = new Map(rows.map((i) => [i.id, i]));
      const priced = lines.map((l) => ({ ...l, name: byId.get(l.itemId)?.name ?? "(không tồn tại)", price: byId.get(l.itemId)?.price ?? 0, outOfStock: byId.get(l.itemId)?.outOfStock ?? true }));
      return {
        lines: priced,
        calc: templateCost(priced, s, salePrice),
        maxMaterialForBudget: budget ? Math.floor(materialBudget(budget, s)) : undefined,
      };
    },
  }),
  shopping_list: tool({
    description: "Danh sách đi chợ: món và tiền cần mua cho các đơn ở trạng thái 'Đã cọc'.",
    inputSchema: z.object({}),
    execute: () => loadShoppingList(),
  }),
};

const writeTools = {
  save_item: tool({
    description: "Thêm món vào Bảng giá chợ (không có id) hoặc sửa món (có id, chỉ truyền field cần đổi).",
    inputSchema: z.object({
      summary,
      id: z.number().int().optional(),
      name: z.string().optional(),
      categoryId: z.number().int().optional(),
      spec: z.string().optional().describe("Quy cách, VD 'Hộp 500g'"),
      price: z.number().optional(),
      store: z.string().optional().describe("Nơi mua"),
      expiry: date.optional().describe("Hạn dùng YYYY-MM-DD"),
      note: z.string().optional(),
      outOfStock: z.boolean().optional().describe("Hết hàng"),
    }),
    execute: async ({ summary: _s, id, ...patch }) => {
      const base = id ? await getDb().query.items.findFirst({ where: eq(items.id, id) }) : {};
      if (!base) throw new Error(`Không có món id ${id}`);
      return { id: must(await saveItem(form({ ...base, ...defined(patch), id }))) };
    },
  }),
  save_category: tool({
    description: "Thêm (không có id) hoặc sửa (có id) nhóm hàng.",
    inputSchema: z.object({ summary, id: z.number().int().optional(), name: z.string().optional(), sortOrder: z.number().int().optional() }),
    execute: async ({ summary: _s, id, ...patch }) => {
      const base = id ? await getDb().query.categories.findFirst({ where: eq(categories.id, id) }) : {};
      if (!base) throw new Error(`Không có nhóm id ${id}`);
      return { id: must(await saveCategory(form({ ...base, ...defined(patch), id }))) };
    },
  }),
  save_expense: tool({
    description: "Thêm (không có id) hoặc sửa (có id) chi phí phát sinh.",
    inputSchema: z.object({
      summary,
      id: z.number().int().optional(),
      date: date.optional(),
      name: z.string().optional(),
      category: z.string().optional(),
      amount: z.number().optional(),
      note: z.string().optional(),
    }),
    execute: async ({ summary: _s, id, ...patch }) => {
      const base = id ? await getDb().query.expenses.findFirst({ where: eq(expenses.id, id) }) : {};
      if (!base) throw new Error(`Không có chi phí id ${id}`);
      return { id: must(await saveExpense(form({ ...base, ...defined(patch), id }))) };
    },
  }),
  save_order: tool({
    description:
      "Thêm đơn (không có id) hoặc sửa đơn (có id, chỉ truyền field cần đổi). Nếu chọn templateId mà không truyền unitPrice/unitCost thì tự lấy giá bán và giá vốn hiện tại của mẫu. Bỏ trống shipFee khi thêm để app tự tính.",
    inputSchema: z.object({
      summary,
      id: z.number().int().optional(),
      orderDate: date.optional(),
      customerName: z.string().optional(),
      phone: z.string().optional(),
      address: z.string().optional(),
      templateId: z.number().int().optional(),
      qty: z.number().int().optional().describe("Số giỏ"),
      distanceKm: z.number().optional(),
      deliverySlot: z.string().optional(),
      unitPrice: z.number().optional().describe("Đơn giá bán / giỏ"),
      unitCost: z.number().optional().describe("Giá vốn / giỏ"),
      shipFee: z.number().optional(),
      paid: z.number().optional().describe("Số tiền đã nhận (cọc + thanh toán)"),
      status: z.enum(ORDER_STATUSES).optional(),
      note: z.string().optional(),
    }),
    execute: async ({ summary: _s, id, ...patch }) => {
      const base = id ? await getDb().query.orders.findFirst({ where: eq(orders.id, id) }) : { qty: 1, status: "Chờ cọc" };
      if (!base) throw new Error(`Không có đơn id ${id}`);
      const merged: Record<string, unknown> = { ...base, ...defined(patch), id };
      if (patch.templateId && (!id || patch.templateId !== (base as { templateId?: number }).templateId)) {
        const t = (await loadTemplates()).find((x) => x.id === patch.templateId);
        if (!t) throw new Error(`Không có mẫu id ${patch.templateId}`);
        merged.unitPrice = patch.unitPrice ?? t.calc.sale;
        merged.unitCost = patch.unitCost ?? Math.round(t.calc.cost);
      }
      return { id: must(await saveOrder(form(merged))) };
    },
  }),
  set_order_status: tool({
    description: "Đổi trạng thái của một hoặc nhiều đơn.",
    inputSchema: z.object({ summary, ids: z.array(z.number().int()).min(1), status: z.enum(ORDER_STATUSES) }),
    execute: async ({ ids, status }) => {
      for (const id of ids) must(await setOrderStatus(id, status));
      return { updated: ids.length };
    },
  }),
  save_template: tool({
    description:
      "Tạo mẫu giỏ quà (không có id, có thể kèm lines) hoặc sửa tên/mô tả/giá bán chốt (có id). salePrice = null để dùng giá đề xuất.",
    inputSchema: z.object({
      summary,
      id: z.number().int().optional(),
      name: z.string().optional(),
      description: z.string().optional(),
      salePrice: z.number().nullable().optional(),
      lines: z.array(z.object({ itemId: z.number().int(), qty: z.number() })).optional().describe("Chỉ dùng khi tạo mới"),
    }),
    execute: async ({ summary: _s, id, lines, ...patch }) => {
      if (id) {
        must(await updateTemplate(id, defined(patch)));
        return { id };
      }
      const [t] = await getDb()
        .insert(templates)
        .values({ name: patch.name ?? "Mẫu mới", description: patch.description, salePrice: patch.salePrice ?? null })
        .returning({ id: templates.id });
      await insertMany(templateItems, (lines ?? []).map((l, i) => ({ templateId: t.id, itemId: l.itemId, qty: l.qty, sortOrder: i })));
      revalidatePath("/", "layout");
      return { id: t.id };
    },
  }),
  edit_template_lines: tool({
    description:
      "Sửa các món trong một mẫu: add (itemId từ Bảng giá chợ, hoặc name + price cho món tự do), update theo lineId (null = lấy lại theo Bảng giá chợ), remove theo lineId. Lấy lineId bằng template_pricing.",
    inputSchema: z.object({
      summary,
      templateId: z.number().int(),
      add: z
        .array(z.object({ itemId: z.number().int().optional(), name: z.string().optional(), price: z.number().optional(), qty: z.number().default(1) }))
        .default([]),
      update: z
        .array(
          z.object({
            lineId: z.number().int(),
            qty: z.number().optional(),
            name: z.string().nullable().optional(),
            price: z.number().nullable().optional(),
            expiry: date.nullable().optional(),
          }),
        )
        .default([]),
      remove: z.array(z.number().int()).default([]),
    }),
    execute: async ({ templateId, add, update, remove }) => {
      const db = getDb();
      const owned = eq(templateItems.templateId, templateId);
      await insertMany(
        templateItems,
        add.map((a, i) => ({
          templateId,
          itemId: a.itemId ?? null,
          name: a.itemId ? null : (a.name ?? "Món khác"),
          price: a.itemId ? (a.price ?? null) : (a.price ?? 0),
          qty: a.qty,
          sortOrder: Date.now() % 1e9 + i,
        })),
      );
      for (const { lineId, ...p } of update)
        await db.update(templateItems).set(defined(p)).where(and(owned, eq(templateItems.id, lineId)));
      if (remove.length) await db.delete(templateItems).where(and(owned, inArray(templateItems.id, remove)));
      revalidatePath("/", "layout");
      return { added: add.length, updated: update.length, removed: remove.length };
    },
  }),
  delete_records: tool({
    description: "Xóa vĩnh viễn các bản ghi theo id. Xóa mẫu sẽ xóa cả ảnh của mẫu; xóa nhóm không xóa món.",
    inputSchema: z.object({
      summary,
      table: z.enum(["items", "categories", "orders", "expenses", "templates"]),
      ids: z.array(z.number().int()).min(1),
    }),
    execute: async ({ table, ids }) => {
      const del: Record<typeof table, (id: number) => Promise<Result<unknown>>> = {
        items: deleteItem,
        categories: deleteCategory,
        orders: deleteOrder,
        expenses: deleteExpense,
        templates: deleteTemplate,
      };
      for (const id of ids) must(await del[table](id));
      return { deleted: ids.length };
    },
  }),
  update_settings: tool({
    description: "Sửa thiết lập. Tỷ lệ là số thập phân (10% = 0.1). Chỉ truyền field cần đổi.",
    inputSchema: z.object({
      summary,
      priceBuffer: z.number().optional().describe("Dự phòng tăng giá"),
      wastage: z.number().optional().describe("Hao hụt"),
      shipPerBasket: z.number().optional().describe("Tiền xăng/giao mỗi giỏ, tính vào giá vốn"),
      includePriceBuffer: z.boolean().optional().describe("Có tính dự phòng tăng giá vào giá vốn"),
      includeWastage: z.boolean().optional().describe("Có tính hao hụt vào giá vốn"),
      includeShipPerBasket: z.boolean().optional().describe("Có tính tiền xăng/giao vào giá vốn"),
      targetMarkup: z.number().optional().describe("Mức lời mong muốn trên giá vốn"),
      minMargin: z.number().optional().describe("Lời tối thiểu trên giá bán"),
      depositRate: z.number().optional().describe("Tỷ lệ cọc"),
      freeshipKm: z.number().optional(),
      freeshipMinOrder: z.number().optional(),
      shipBaseFee: z.number().optional(),
      shipPerKm: z.number().optional(),
      orderDeadline: date.optional().describe("Hạn chót nhận đơn"),
      expiryWarnMonths: z.number().optional(),
      shopName: z.string().optional(),
      shopPhone: z.string().optional(),
      shopAddress: z.string().optional(),
      deliverySlots: z.string().optional().describe("Mỗi dòng một khung giao"),
      expenseCategories: z.string().optional().describe("Mỗi dòng một nhóm chi phí"),
    }),
    execute: async ({ summary: _s, ...patch }) => {
      const data = { ...(await getSettings()), ...defined(patch) };
      await getDb().insert(settings).values({ id: 1, data }).onConflictDoUpdate({ target: settings.id, set: { data } });
      revalidatePath("/", "layout");
      return { ok: true };
    },
  }),
  generate_template_image: tool({
    description: "Dùng Gemini vẽ ảnh minh họa cho một mẫu giỏ quà từ các món trong mẫu; ảnh được thêm vào bộ ảnh của mẫu.",
    inputSchema: z.object({ summary, templateId: z.number().int(), extra: z.string().optional().describe("Yêu cầu thêm về phong cách") }),
    execute: async ({ templateId, extra }) => ({ imageKey: must(await generateTemplateImage(templateId, extra ?? "")) }),
  }),
};

export const agentTools = { ...readTools, ...writeTools } satisfies Record<ToolName, unknown>;
// Compile-time check that shared WRITE_TOOLS lists exactly the write tools.
const _writeNames: Record<keyof typeof writeTools, true> = Object.fromEntries(WRITE_TOOLS.map((n) => [n, true])) as never;
void _writeNames;

export type AgentUIMessage = UIMessage<unknown, UIDataTypes, InferUITools<typeof agentTools>>;
