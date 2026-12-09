// Pure pricing logic ported from the Excel sheets "Giá vốn 5 mẫu", "Đơn hàng", "Thiết lập".
// Shared by server and client, so no imports here.

export type Settings = {
  priceBuffer: number; // Dự phòng tăng giá gần Tết (tỷ lệ)
  wastage: number; // Hao hụt (tỷ lệ)
  shipPerBasket: number; // Tiền xăng/giao trung bình mỗi giỏ (đ), tính vào giá vốn
  includePriceBuffer: boolean; // Có tính dự phòng tăng giá vào giá vốn không
  includeWastage: boolean; // Có tính hao hụt vào giá vốn không
  includeShipPerBasket: boolean; // Có tính tiền xăng/giao vào giá vốn không
  targetMarkup: number; // Mức lời mong muốn (% trên giá vốn)
  minMargin: number; // Lời tối thiểu chấp nhận (% trên giá bán)
  depositRate: number; // Tỷ lệ cọc
  freeshipKm: number; // Bán kính freeship (km)
  freeshipMinOrder: number; // Đơn tối thiểu để freeship (đ)
  shipBaseFee: number; // Phí ship cơ bản khi không freeship (đ)
  shipPerKm: number; // Phí mỗi km vượt bán kính (đ)
  orderDeadline: string; // Hạn chót nhận đơn (YYYY-MM-DD)
  expiryWarnMonths: number; // Cảnh báo hạn dùng còn dưới N tháng tính từ hạn chót nhận đơn
  shopName: string;
  shopPhone: string;
  shopAddress: string;
  deliverySlots: string; // Các khung giao, mỗi dòng một mục
  expenseCategories: string; // Nhóm chi phí, mỗi dòng một mục
};

export const DEFAULT_SETTINGS: Settings = {
  priceBuffer: 0.1,
  wastage: 0.05,
  shipPerBasket: 64000,
  includePriceBuffer: true,
  includeWastage: true,
  includeShipPerBasket: true,
  targetMarkup: 0.4,
  minMargin: 0.2,
  depositRate: 0.3,
  freeshipKm: 40,
  freeshipMinOrder: 0,
  shipBaseFee: 0,
  shipPerKm: 0,
  orderDeadline: "",
  expiryWarnMonths: 4,
  shopName: "T&N Shop",
  shopPhone: "",
  shopAddress: "",
  deliverySlots: "6h–8h sáng\n20h–23h tối\nGửi Grab/Ahamove",
  expenseCategories: "Bao bì\nGiỏ mẫu\nXăng xe\nQuảng cáo\nKhác",
};

export const ORDER_STATUSES = ["Chờ cọc", "Đã cọc", "Đã mua hàng", "Đã giao", "Hủy"] as const;

export const statusVariant = (s: string) =>
  s === "Hủy" ? "destructive" : s === "Đã giao" ? "default" : s === "Chờ cọc" ? "outline" : "secondary";

export const lines = (s: string) =>
  s.split("\n").map((x) => x.trim()).filter(Boolean);

const roundUpThousand = (n: number) => Math.ceil(Math.round(n) / 1000) * 1000;

export type TemplateLine = { price: number; qty: number };

export function templateCost(lineItems: TemplateLine[], s: Settings, salePrice?: number | null) {
  const material = lineItems.reduce((sum, l) => sum + (l.price || 0) * (l.qty || 0), 0);
  const wastage = material * s.wastage;
  const buffer = material * s.priceBuffer;
  const ship = s.shipPerBasket;
  // The suggested price always prices in every add-on; an add-on left out of the cost
  // ("Tính vào giá vốn" unticked) only lowers the cost, so it ends up as extra profit.
  const fullCost = material + wastage + buffer + ship;
  const cost =
    material +
    (s.includeWastage ? wastage : 0) +
    (s.includePriceBuffer ? buffer : 0) +
    (s.includeShipPerBasket ? ship : 0);
  const suggested = roundUpThousand(fullCost * (1 + s.targetMarkup));
  const sale = salePrice ?? suggested;
  const profit = sale - cost;
  const margin = sale === 0 ? 0 : profit / sale;
  const warning = profit <= 0 ? "LỖ – tăng giá!" : margin < s.minMargin ? "Lời thấp" : "OK";
  const deposit = roundUpThousand(sale * s.depositRate);
  const breakEven = profit <= 0 ? null : Math.ceil(material / profit); // Số giỏ bán để gỡ tiền làm mẫu
  return { material, wastage, buffer, ship, cost, suggested, sale, profit, margin, warning, deposit, breakEven };
}

/** Ngược lại: muốn bán `budget` thì tiền nguyên liệu tối đa là bao nhiêu. */
export function materialBudget(budget: number, s: Settings) {
  return Math.max(0, (budget / (1 + s.targetMarkup) - s.shipPerBasket) / (1 + s.wastage + s.priceBuffer));
}

export function shipFee(distanceKm: number | null | undefined, goodsTotal: number, s: Settings) {
  const km = distanceKm ?? 0;
  if (km <= s.freeshipKm && goodsTotal >= s.freeshipMinOrder) return 0;
  return s.shipBaseFee + Math.max(0, Math.ceil(km - s.freeshipKm)) * s.shipPerKm;
}

export type OrderLike = {
  qty: number;
  unitPrice: number;
  unitCost: number;
  shipFee: number;
  paid: number;
  status: string;
};

export function orderTotals(o: OrderLike, s: Settings) {
  const cancelled = o.status === "Hủy";
  const total = o.qty * o.unitPrice + o.shipFee;
  const depositNeeded = roundUpThousand(total * s.depositRate);
  const remaining = cancelled ? 0 : total - o.paid;
  const cost = o.qty * o.unitCost;
  const profit = cancelled ? o.paid : total - cost;
  return { total, depositNeeded, remaining, cost, profit, cancelled };
}

/** Hạn dùng có ngắn hơn ngưỡng cảnh báo không. */
export function expirySoon(expiry: string | null | undefined, s: Settings, today = new Date()) {
  if (!expiry) return false;
  const base = s.orderDeadline ? new Date(s.orderDeadline) : today;
  const limit = new Date(base);
  limit.setMonth(limit.getMonth() + s.expiryWarnMonths);
  return new Date(expiry) < limit;
}
