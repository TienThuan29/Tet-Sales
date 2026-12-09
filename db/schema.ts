import { sql } from "drizzle-orm";
import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

const createdAt = integer("created_at", { mode: "timestamp" })
  .notNull()
  .default(sql`(unixepoch())`);

export const categories = sqliteTable("categories", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().default(""),
  sortOrder: integer("sort_order").notNull().default(0),
});

/** Bảng giá chợ */
export const items = sqliteTable("items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().default(""),
  categoryId: integer("category_id").references(() => categories.id, { onDelete: "set null" }),
  spec: text("spec"), // Quy cách
  price: integer("price").notNull().default(0),
  store: text("store"), // Nơi mua
  expiry: text("expiry"), // Hạn dùng, YYYY-MM-DD
  note: text("note"),
  imageKey: text("image_key"),
  outOfStock: integer("out_of_stock", { mode: "boolean" }).notNull().default(false),
  createdAt,
});

/** Mẫu giỏ quà */
export const templates = sqliteTable("templates", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().default(""),
  description: text("description"),
  salePrice: integer("sale_price"), // null = dùng giá đề xuất
  images: text("images", { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`), // R2 keys, [0] = ảnh bìa
  createdAt,
});

/** Món trong mẫu. name/price/expiry = null nghĩa là lấy theo Bảng giá chợ. */
export const templateItems = sqliteTable("template_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  templateId: integer("template_id")
    .notNull()
    .references(() => templates.id, { onDelete: "cascade" }),
  itemId: integer("item_id").references(() => items.id, { onDelete: "set null" }),
  name: text("name"),
  price: integer("price"),
  expiry: text("expiry"),
  qty: real("qty").notNull().default(1),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const orders = sqliteTable("orders", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  orderDate: text("order_date"),
  customerName: text("customer_name"),
  phone: text("phone"),
  address: text("address"),
  templateId: integer("template_id").references(() => templates.id, { onDelete: "set null" }),
  templateName: text("template_name"),
  qty: integer("qty").notNull().default(1),
  distanceKm: real("distance_km"),
  deliverySlot: text("delivery_slot"),
  unitPrice: integer("unit_price").notNull().default(0), // Đơn giá bán / giỏ (chụp lại lúc tạo đơn)
  unitCost: integer("unit_cost").notNull().default(0), // Giá vốn / giỏ (chụp lại lúc tạo đơn)
  shipFee: integer("ship_fee").notNull().default(0),
  paid: integer("paid").notNull().default(0), // Đã nhận
  status: text("status").notNull().default("Chờ cọc"),
  note: text("note"),
  createdAt,
});

/** Chi phí phát sinh */
export const expenses = sqliteTable("expenses", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  date: text("date"),
  name: text("name").notNull().default(""),
  category: text("category"),
  amount: integer("amount").notNull().default(0),
  note: text("note"),
  createdAt,
});

/** Lịch sử chat với Trợ lý AI. messages = UIMessage[] của AI SDK (giữ nguyên thứ tự khóa JSON). */
export const agentChats = sqliteTable("agent_chats", {
  id: text("id").primaryKey(),
  title: text("title").notNull().default(""),
  messages: text("messages", { mode: "json" }).$type<unknown[]>().notNull().default(sql`'[]'`),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});

/** Một dòng duy nhất (id = 1), giá trị JSON được merge với DEFAULT_SETTINGS. */
export const settings = sqliteTable("settings", {
  id: integer("id").primaryKey(),
  data: text("data", { mode: "json" }).notNull(),
});

export type Item = typeof items.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type Template = typeof templates.$inferSelect;
export type TemplateItem = typeof templateItems.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type Expense = typeof expenses.$inferSelect;
