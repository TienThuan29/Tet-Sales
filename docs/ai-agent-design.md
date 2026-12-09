# Thiết kế: Trợ lý AI dạng bong bóng chat

## Tóm tắt yêu cầu (đã xác nhận)

- Bong bóng chat nổi ở mọi trang, thay khung "Hỏi AI" trên Tổng quan.
- Agent: hỏi đáp database (tự viết SQL **chỉ đọc**), tính toán theo công thức của app, CRUD mọi dữ liệu, gợi ý giỏ theo ngân sách, tạo ảnh mẫu bằng Gemini, đọc ảnh người dùng gửi.
- Một người dùng (admin), chủ yếu trên điện thoại.
- Mọi thao tác **ghi** phải được xác nhận bằng thẻ Xác nhận / Hủy; thao tác đọc chạy ngay.
- Chọn được Claude hoặc Gemini và mức suy nghĩ (Thấp / Vừa / Cao).
- Lịch sử chat lưu trong D1, có danh sách cuộc chat cũ.
- Agent biết trang đang mở; ghi xong thì trang tự cập nhật.
- Không làm: nhiều người dùng, giọng nói, chạy theo lịch, Excel qua chat.

## Giả định

1. Tối đa 8 bước AI/tool cho mỗi tin nhắn (giới hạn 50 truy vấn D1 và 50 request ra ngoài mỗi lượt của gói Free).
2. Phản hồi dạng streaming.
3. Gửi cho model tối đa 20 tin nhắn gần nhất; dữ liệu được lấy qua tool khi cần.
4. Ảnh chat được thu nhỏ, lưu R2 (`chat/…`), và thay bằng dữ liệu ảnh thật trước khi gửi cho model.
5. Mặc định Claude, mức Vừa; lựa chọn được nhớ trên máy.
6. SQL chỉ đọc: một câu duy nhất `SELECT`/`WITH`, chặn từ khóa ghi và đổi cấu trúc, chặn bảng hệ thống, tối đa 200 dòng.
7. Giá vốn và giá đề xuất của mẫu, danh sách đi chợ dùng tool tính của app (khớp số liệu trên màn hình).

## Decision log

| # | Quyết định | Phương án khác | Lý do |
|---|---|---|---|
| 1 | Dùng **AI SDK 7** (`ToolLoopAgent`, `useChat`) | Tự viết vòng lặp REST cho 2 hãng; Cloudflare Agents SDK (Durable Objects) | AI SDK lo việc chuyển đổi định dạng tool, thought signature của Gemini, streaming, và có sẵn **tool approval** (ký HMAC). Đổi hãng giữa chừng cuộc chat vẫn chạy vì lịch sử ở dạng UIMessage trung lập. Durable Objects + OpenNext quá phức tạp cho một người dùng. |
| 2 | Xác nhận bằng `toolApproval: 'user-approval'` cho tool ghi, ký bằng `experimental_toolApprovalSecret` | Tự lưu "pending action" trong DB | Có sẵn trong SDK, chặn được việc client giả lập xác nhận. |
| 3 | Lịch sử: bảng `agent_chats` với cột JSON `messages` (UIMessage[]) | Bảng messages riêng | Một người dùng, không ghi đồng thời; một dòng mỗi cuộc chat là đơn giản nhất. |
| 4 | Client chỉ gửi **tin nhắn cuối**; server đọc lịch sử từ D1 rồi `validateUIMessages` | Client gửi cả lịch sử | Lịch sử do server nắm, client không sửa được lịch sử cũ. Khi xác nhận, tin nhắn cuối trùng id với tin đã lưu thì **thay thế**. |
| 5 | Tool ghi gọi lại server action có sẵn (`saveItem`, `saveOrder`, `deleteItem`…); sửa từng phần = đọc dòng cũ rồi gộp với input | Viết lại logic ghi cho agent | Một đường ghi duy nhất (cùng kiểm tra đăng nhập, dọn ảnh R2, revalidate). |
| 6 | Một tool `query_database` (SQL chỉ đọc) thay cho nhiều tool đọc | Nhiều tool đọc cố định | Người dùng chọn SQL tự do. Chỉ giữ thêm 3 tool tính toán cần công thức của app. |
| 7 | Mọi tool ghi có trường bắt buộc `summary` (mô tả tiếng Việt) hiện trên thẻ xác nhận, kèm chi tiết input | Tự sinh mô tả từ input | Dễ đọc trên điện thoại; chi tiết input vẫn hiện để đối chiếu. |
| 8 | Mức suy nghĩ: Claude `providerOptions.anthropic.effort`, Gemini `thinkingConfig.thinkingLevel` (low / medium / high) | Ngân sách token suy nghĩ | Claude 5.x chỉ nhận `effort`; Gemini 3+ dùng `thinkingLevel`. |

## Thiết kế

### Thành phần

- `db/schema.ts`: thêm bảng `agent_chats(id text pk, title, messages json, updated_at)`.
- `lib/agent/sql.ts`: `assertReadOnlySql()` + test.
- `lib/agent/tools.ts`: định nghĩa tool (zod), `WRITE_TOOLS`, kiểu `AgentUIMessage`.
- `app/api/agent/route.ts`: POST: kiểm tra đăng nhập → đọc chat → gộp tin nhắn cuối → validate → cắt 20 tin → đổi ảnh R2 thành dữ liệu ảnh → `ToolLoopAgent` → `createAgentUIStreamResponse` (`onEnd` lưu D1).
- `app/(app)/agent/actions.ts`: `listChats`, `loadChat`, `deleteChat`.
- `components/agent/agent-chat.tsx`: nút bong bóng + cửa sổ chat nổi (không modal, trang phía sau vẫn dùng được): lịch sử, cuộc chat mới, chọn AI và mức suy nghĩ, khung tin nhắn, đính kèm ảnh.

### Tool

| Tool | Loại | Ghi chú |
|---|---|---|
| `query_database` | đọc | SQL chỉ đọc, trả `{columns, rows, truncated}` |
| `template_pricing` | đọc | món + bảng tính giá của 1 hoặc mọi mẫu |
| `price_basket` | đọc | tính giá cho danh sách món giả định, tiền nguyên liệu tối đa theo ngân sách |
| `shopping_list` | đọc | danh sách đi chợ (đơn "Đã cọc") |
| `save_item`, `save_category`, `save_expense` | ghi | có `id` = sửa từng phần, không có = thêm |
| `save_order` | ghi | tự điền đơn giá/giá vốn từ mẫu nếu thiếu |
| `set_order_status` | ghi | nhiều đơn một lần |
| `save_template` | ghi | tạo kèm `lines` (dùng cho gợi ý theo ngân sách) |
| `edit_template_lines` | ghi | thêm / sửa / bỏ món trong mẫu |
| `delete_records` | ghi | items / categories / orders / expenses / templates |
| `update_settings` | ghi | gộp vào thiết lập |
| `generate_template_image` | ghi | Gemini vẽ ảnh, thêm vào bộ ảnh của mẫu |

### Luồng xác nhận

Model gọi tool ghi → SDK phát `approval-requested` → thẻ xác nhận hiện `summary` và chi tiết → người dùng bấm Xác nhận / Hủy (`addToolApprovalResponse`) → `sendAutomaticallyWhen` gửi lại tin nhắn → server kiểm tra chữ ký và chạy tool → model báo kết quả → client gọi `router.refresh()`.

### Lỗi và trường hợp biên

- Thiếu API key, tool lỗi: lỗi trả về cho model để nó báo lại bằng lời; lỗi stream hiện trong chat kèm nút thử lại.
- SQL bị chặn: tool trả lỗi để model viết lại câu khác.
- Bị từ chối xác nhận: lời dặn hệ thống yêu cầu không thử lại thao tác vừa bị hủy.
- Lịch sử lưu không còn khớp schema tool: bỏ lịch sử, bắt đầu lại.

### Kiểm thử

- Test `assertReadOnlySql` (các câu được phép và bị chặn).
- Test thủ công trên trình duyệt: hỏi SQL, tạo/sửa/xóa có xác nhận, hủy, lịch sử, đổi hãng AI.
