"use server";

import { and, eq } from "drizzle-orm";
import { templateItems, templates } from "@/db/schema";
import { askText, generateImage, parseJson, type Provider } from "@/lib/ai";
import { materialBudget, templateCost } from "@/lib/calc";
import { loadItems, loadTemplates } from "@/lib/data";
import { env, getDb, getSettings, insertMany } from "@/lib/db";
import { safe } from "@/lib/safe";

export async function createTemplate() {
  return safe(async () => {
    const [row] = await getDb().insert(templates).values({ name: "Mẫu mới" }).returning({ id: templates.id });
    return row.id;
  });
}

export async function updateTemplate(id: number, patch: { name?: string; description?: string | null; salePrice?: number | null }) {
  return safe(() => getDb().update(templates).set(patch).where(eq(templates.id, id)));
}

export async function deleteTemplate(id: number) {
  return safe(async () => {
    const [row] = await getDb().delete(templates).where(eq(templates.id, id)).returning();
    if (row?.images.length) await env().BUCKET.delete(row.images);
  });
}

async function setImages(id: number, change: (images: string[]) => string[]) {
  const db = getDb();
  const t = await db.query.templates.findFirst({ where: eq(templates.id, id), columns: { images: true } });
  if (!t) throw new Error("Không tìm thấy mẫu");
  await db.update(templates).set({ images: change(t.images) }).where(eq(templates.id, id));
}

/** Keys come from /api/upload; appended to the gallery, [0] stays the cover. */
export async function addTemplateImages(id: number, keys: string[]) {
  return safe(() => setImages(id, (images) => [...images, ...keys]));
}

export async function removeTemplateImage(id: number, key: string) {
  return safe(async () => {
    await setImages(id, (images) => images.filter((k) => k !== key));
    await env().BUCKET.delete(key);
  });
}

export async function setTemplateCover(id: number, key: string) {
  return safe(() => setImages(id, (images) => [key, ...images.filter((k) => k !== key)]));
}

export async function duplicateTemplate(id: number) {
  return safe(async () => {
    const db = getDb();
    const t = await db.query.templates.findFirst({ where: eq(templates.id, id) });
    if (!t) throw new Error("Không tìm thấy mẫu");
    const [copy] = await db
      .insert(templates)
      .values({ name: `${t.name} (bản sao)`, description: t.description, salePrice: t.salePrice })
      .returning({ id: templates.id });
    const rows = await db.select().from(templateItems).where(eq(templateItems.templateId, id));
    await insertMany(
      templateItems,
      rows.map((r) => ({ ...r, id: undefined, templateId: copy.id })),
    );
    return copy.id;
  });
}

export async function addLine(templateId: number, itemId: number | null) {
  return safe(async () => {
    const db = getDb();
    if (itemId) {
      const existing = await db.query.templateItems.findFirst({
        where: and(eq(templateItems.templateId, templateId), eq(templateItems.itemId, itemId)),
      });
      if (existing) {
        await db.update(templateItems).set({ qty: existing.qty + 1 }).where(eq(templateItems.id, existing.id));
        return;
      }
    }
    await db.insert(templateItems).values({
      templateId,
      itemId,
      name: itemId ? null : "Món khác",
      price: itemId ? null : 0,
      sortOrder: Date.now() % 1e9,
    });
  });
}

/** null on name/price/expiry = back to the Bảng giá chợ value. */
export async function updateLine(id: number, patch: { qty?: number; name?: string | null; price?: number | null; expiry?: string | null }) {
  return safe(() => getDb().update(templateItems).set(patch).where(eq(templateItems.id, id)));
}

export async function deleteLine(id: number) {
  return safe(() => getDb().delete(templateItems).where(eq(templateItems.id, id)));
}

export async function generateTemplateImage(id: number, extra: string) {
  return safe(async () => {
    const t = (await loadTemplates()).find((x) => x.id === id);
    if (!t) throw new Error("Không tìm thấy mẫu");
    if (!t.lines.length) throw new Error("Mẫu chưa có món nào");
    const bucket = env().BUCKET;
    const refs = [];
    // ponytail: first 10 photos only, the image model accepts a limited number of references.
    for (const l of t.lines.filter((l) => l.imageKey).slice(0, 10)) {
      const obj = await bucket.get(l.imageKey!);
      if (!obj) continue;
      refs.push({
        mimeType: obj.httpMetadata?.contentType ?? "image/jpeg",
        data: Buffer.from(await obj.arrayBuffer()).toString("base64"),
      });
    }
    const list = t.lines.map((l, i) => `${i + 1}. ${l.name}${l.spec ? ` (${l.spec})` : ""} x${l.qty}`).join("\n");
    const prompt = `Create a photorealistic, professional product photo of a Vietnamese Tết (Lunar New Year) gift basket.
The basket contains exactly these products (the attached photos show their real packaging, keep the packaging recognizable):
${list}
Style: products neatly arranged in an elegant gift basket or box, red and gold Tết decorations (ribbon, small apricot/peach blossoms), soft studio lighting, clean light background, vertical 9:16 portrait composition like a phone photo.
Do not add any text, prices or watermarks.${extra ? `\nExtra request: ${extra}` : ""}`;
    const img = await generateImage(prompt, refs);
    const key = `templates/${crypto.randomUUID()}.${img.mimeType.split("/")[1] ?? "png"}`;
    await bucket.put(key, Buffer.from(img.data, "base64"), { httpMetadata: { contentType: img.mimeType } });
    await setImages(id, (images) => [...images, key]);
    return key;
  });
}

export type Suggestion = {
  name: string;
  description: string;
  reason: string;
  lines: { itemId: number; name: string; spec: string | null; price: number; qty: number }[];
  calc: ReturnType<typeof templateCost>;
};

export async function suggestTemplate(provider: Provider, budget: number, note: string) {
  return safe(async () => {
    const [{ items, categories }, s] = await Promise.all([loadItems(), getSettings()]);
    const cat = new Map(categories.map((c) => [c.id, c.name]));
    const stock = items.filter((i) => !i.outOfStock && i.price > 0);
    if (!stock.length) throw new Error("Bảng giá chợ chưa có món còn hàng");
    const maxMaterial = Math.floor(materialBudget(budget, s));
    const catalog = stock
      .map((i) => `${i.id}|${i.name}|${cat.get(i.categoryId ?? -1) ?? ""}|${i.spec ?? ""}|${i.price}|${i.expiry ?? ""}`)
      .join("\n");
    const system =
      "Bạn là người lên mẫu giỏ quà Tết chuyên nghiệp ở Việt Nam. Bạn chỉ chọn món có trong danh sách và trả lời bằng JSON.";
    const prompt = `Lên 1 mẫu giỏ quà Tết để bán với giá khoảng ${budget} đ.
Tổng tiền nguyên liệu (tổng đơn giá x số lượng) phải <= ${maxMaterial} đ và càng sát càng tốt (>= 90%).
Yêu cầu thêm của chủ shop: ${note || "không có"}.
Quy tắc: 4-12 món, đa dạng (hạt, bánh, kẹo, mứt, trà/cà phê, nước...), hài hoà màu sắc, ưu tiên hạn dùng dài, có thể chọn bao bì (giỏ, hộp) nếu có.
Danh sách món (id|tên|nhóm|quy cách|đơn giá|hạn dùng):
${catalog}

Chỉ trả về JSON dạng:
{"name":"tên mẫu ngắn gọn","description":"mô tả 1-2 câu để đăng bán","reason":"giải thích ngắn vì sao chọn","items":[{"id":1,"qty":1}]}`;
    const raw = parseJson<{ name?: string; description?: string; reason?: string; items?: { id: number; qty: number }[] }>(
      await askText(provider, system, prompt, true),
    );
    const byId = new Map(stock.map((i) => [i.id, i]));
    const picked = (raw.items ?? [])
      .filter((x) => byId.has(Number(x.id)) && Number(x.qty) > 0)
      .map((x) => {
        const i = byId.get(Number(x.id))!;
        return { itemId: i.id, name: i.name, spec: i.spec, price: i.price, qty: Math.round(Number(x.qty)) };
      });
    if (!picked.length) throw new Error("AI không chọn được món nào, thử lại nhé");
    return {
      name: raw.name || `Giỏ ${budget.toLocaleString("vi-VN")}đ`,
      description: raw.description ?? "",
      reason: raw.reason ?? "",
      lines: picked,
      calc: templateCost(picked, s),
    } satisfies Suggestion;
  }, false);
}

export async function saveSuggestion(sug: Pick<Suggestion, "name" | "description" | "lines">) {
  return safe(async () => {
    const db = getDb();
    const [t] = await db
      .insert(templates)
      .values({ name: sug.name, description: sug.description })
      .returning({ id: templates.id });
    await insertMany(
      templateItems,
      sug.lines.map((l, i) => ({ templateId: t.id, itemId: l.itemId, qty: l.qty, sortOrder: i })),
    );
    return t.id;
  });
}
