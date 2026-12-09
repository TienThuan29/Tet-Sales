# T&N Shop: Quản lý bán giỏ quà Tết

Web app cá nhân (mobile-first) thay cho file `Gio_qua_Tet_tinh_gia.xlsx`.

**Stack:** Next.js 16 · shadcn/ui · Tailwind 4 · Cloudflare Workers (OpenNext) · D1 (SQLite, Drizzle) · R2 (ảnh) · GitHub Actions.

## Tính năng

| Màn hình | Nội dung |
| --- | --- |
| Tổng quan | Doanh thu, lời gộp/ròng, đã thu/còn phải thu, đơn theo trạng thái, mẫu bán chạy, cảnh báo |
| **Trợ lý AI** (bong bóng góc phải, mọi trang) | Hỏi đáp database (AI tự viết SQL chỉ đọc), thêm/sửa/xóa mọi dữ liệu bằng câu lệnh (**mọi thao tác ghi đều có thẻ Xác nhận/Hủy**), gợi ý giỏ theo ngân sách, tạo ảnh mẫu, đọc ảnh bảng giá/tin nhắn chốt đơn. Chọn Claude/Gemini và mức suy nghĩ; lịch sử chat lưu trong D1. Thiết kế: [docs/ai-agent-design.md](docs/ai-agent-design.md) |
| Mẫu giỏ quà | Nhiều ảnh mẫu (ảnh bìa hiện ở danh sách), chọn món từ Bảng giá chợ, sửa SL/giá/tên/hạn dùng từng món, bảng tính giống sheet *Giá vốn 5 mẫu* (hao hụt, dự phòng, ship, giá đề xuất, giá chốt, lời, cọc, số giỏ gỡ vốn mẫu); **hóa đơn ảnh** đen trắng không có giá từng món, có hạn sử dụng; **ảnh mẫu bằng Gemini**; **AI gợi ý giỏ theo ngân sách**; nhân bản mẫu |
| Đơn hàng | CRUD đơn, tự điền giá từ mẫu, tự tính ship / cọc / còn thu / lời, đổi trạng thái nhanh, hóa đơn ảnh cho khách |
| Danh sách đi chợ | Món cần mua và tiền cần mang theo cho các đơn "Đã cọc", nhóm theo nơi mua |
| Bảng giá chợ | CRUD món có ảnh, nút **Hết hàng**, lọc theo nhóm, tìm không dấu, tô đỏ hạn dùng ngắn |
| Nhóm hàng, Chi phí phát sinh | CRUD |
| Thiết lập | Các thông số của sheet *Thiết lập* + phí ship, hạn chót nhận đơn, thông tin shop; **Nhập/Xuất Excel** theo đúng mẫu file cũ |

Mọi field đều optional. Công thức tính nằm ở [lib/calc.ts](lib/calc.ts), test ở [lib/calc.test.ts](lib/calc.test.ts) (đối chiếu số liệu của file Excel gốc).

## Chạy local

```bash
npm install
cp .env.example .env              # điền ADMIN_PASSWORD, AUTH_SECRET, API key AI
npm run db:migrate:local          # tạo D1 local trong .wrangler/
npm run dev
```

Mở http://localhost:3000, đăng nhập bằng tài khoản trong `.env`, vào **Thiết lập → Nhập từ Excel** để nạp file `Gio_qua_Tet_tinh_gia-final.xlsx` (kể cả ảnh).

> Mạng công ty chặn TLS: chạy với `NODE_OPTIONS=--use-system-ca`.
> Trên Windows, `npm run preview` / `npm run deploy` cần WSL hoặc Developer Mode (OpenNext tạo symlink). CI chạy trên Linux nên không bị.

## Triển khai Cloudflare (gói Free) lần đầu

```bash
npx wrangler login
npx wrangler d1 create tn-giftbox          # copy database_id vào wrangler.jsonc
npx wrangler r2 bucket create tn-giftbox-images
npm run db:migrate:remote

# Secrets của Worker (không commit)
npx wrangler secret put ADMIN_USERNAME
npx wrangler secret put ADMIN_PASSWORD
npx wrangler secret put AUTH_SECRET        # chuỗi ngẫu nhiên dài
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put ANTHROPIC_API_KEY

npm run deploy                             # hoặc push lên main để CI deploy
```

Model AI đổi được qua biến `GEMINI_TEXT_MODEL`, `GEMINI_IMAGE_MODEL`, `CLAUDE_MODEL` (xem `.env.example`).

## CI/CD

[.github/workflows/deploy.yml](.github/workflows/deploy.yml): mọi PR/push chạy lint, typecheck, test; push lên `main` thì chạy migrate D1 và deploy.
Cần 2 GitHub secrets: `CLOUDFLARE_API_TOKEN` (quyền Workers Scripts, D1, R2 Edit) và `CLOUDFLARE_ACCOUNT_ID`.

## Ghi chú

- Đăng nhập: token ký HMAC, không hết hạn; đổi `AUTH_SECRET` hoặc mật khẩu là đăng xuất mọi nơi. Trình duyệt giới hạn cookie tối đa 400 ngày.
- Xuất Excel dùng [public/templates/gio-qua-tet-template.xlsx](public/templates/gio-qua-tet-template.xlsx) (file gốc đã xóa dữ liệu, sửa công thức phí ship bị `#REF!`, thêm 3 dòng thiết lập ship). File mẫu có 5 cột mẫu giỏ, 152 dòng món, 200 dòng đơn: vượt quá thì app báo.
- Đổi schema: sửa [db/schema.ts](db/schema.ts) → `npm run db:generate` → migrate.
