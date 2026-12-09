export const vnd = (n: number | null | undefined) =>
  `${Math.round(n ?? 0).toLocaleString("vi-VN")} đ`;

export const pct = (n: number) => `${(n * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`;

export const imgUrl = (key: string | null | undefined) => (key ? `/api/images/${key}` : null);

export const today = () => new Date().toISOString().slice(0, 10);

export const fmtDate = (d: string | null | undefined) => (d ? d.split("-").reverse().join("/") : "");

/** Lowercase without Vietnamese diacritics, so "banh keo" finds "Bánh kẹo". */
export const plain = (s: string | null | undefined) =>
  (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
