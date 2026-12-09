// FormData helpers for server actions. Every field is optional.
export const str = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "").trim();
  return v === "" ? null : v;
};
export const num = (f: FormData, k: string) => {
  const v = str(f, k);
  const n = v === null ? NaN : Number(v);
  return Number.isFinite(n) ? n : null;
};
export const int = (f: FormData, k: string) => {
  const n = num(f, k);
  return n === null ? null : Math.round(n);
};
