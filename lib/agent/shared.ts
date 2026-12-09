// Shared by server (tools) and client (chat UI).

export const TOOL_LABELS = {
  query_database: "Truy vấn dữ liệu",
  template_pricing: "Xem bảng tính mẫu",
  price_basket: "Tính giá giỏ",
  shopping_list: "Danh sách đi chợ",
  save_item: "Lưu món",
  save_category: "Lưu nhóm hàng",
  save_expense: "Lưu chi phí",
  save_order: "Lưu đơn hàng",
  set_order_status: "Đổi trạng thái đơn",
  save_template: "Lưu mẫu giỏ quà",
  edit_template_lines: "Sửa món trong mẫu",
  delete_records: "Xóa dữ liệu",
  update_settings: "Sửa thiết lập",
  generate_template_image: "Tạo ảnh mẫu (Gemini)",
} as const;

export type ToolName = keyof typeof TOOL_LABELS;

/** Tools that change data: always need the user's approval. */
export const WRITE_TOOLS: ToolName[] = [
  "save_item",
  "save_category",
  "save_expense",
  "save_order",
  "set_order_status",
  "save_template",
  "edit_template_lines",
  "delete_records",
  "update_settings",
  "generate_template_image",
];

export const PROVIDERS = ["claude", "gemini"] as const;
export const EFFORTS = ["low", "medium", "high"] as const;
export type AgentProvider = (typeof PROVIDERS)[number];
export type AgentEffort = (typeof EFFORTS)[number];
