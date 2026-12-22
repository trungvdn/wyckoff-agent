---
paths:
  - "web/**"
---

# Giao diện (`web/`)

Next 16 App Router, React 19, Tailwind 4, biểu đồ dùng `lightweight-charts`.

## Luồng dữ liệu

- `app/**/page.tsx` là server component, gọi FastAPI qua biến `WYCKOFF_API_URL`.
- Phía trình duyệt gọi `/api/*`, `next.config.ts` rewrite sang FastAPI: không thêm CORS, không gọi thẳng `http://127.0.0.1:8000`.
- Kiểu dữ liệu API khai báo trong `lib/types.ts`, hàm gọi API trong `lib/api.ts`. Đổi view model ở `wyckoff/web/viewmodel.py` thì cập nhật `lib/types.ts` cùng lúc.
- Giao diện chỉ hiển thị con số API trả về, không tự tính chỉ báo hay sự kiện Wyckoff. Ngoại lệ: lọc cổ phiếu chạy ở trình duyệt (`lib/screener.ts`) trên kết quả quét đã lưu.
- Thao tác có tác động ra ngoài (gửi Telegram, bắt đầu quét) gửi thân JSON `{confirm: true}` và cần người dùng bấm xác nhận.

## Hiển thị

- Mọi số và ngày đi qua `lib/format.ts` (`fmtPrice`, `fmtPct`, `fmtDate`...): kiểu Việt Nam `1.725,36`, `06/11/2026`, giá tính bằng nghìn đồng, giá trị thiếu hiển thị `—`. Không dùng `toFixed` hay `toLocaleString` trực tiếp. Ngoại lệ: Đầu tư giả lập và tính năng giao dịch theo `money.md` (giá `25.45`, tiền đủ đồng, lãi lỗ kèm %).
- Màu lấy từ token trong `app/globals.css` (`@theme static`: `bg-surface`, `text-muted`, `text-pos`, `text-neg`, `text-event`...), không hard-code mã hex trong component. Cần màu mới thì thêm token có comment công dụng.
- Breakpoint `wide` (> 1080px) khai báo trong `globals.css`; giao diện phải dùng được ở màn hình hẹp.
- Dùng lại `components/ui` (`Button`, `Card`, `Skeleton`) trước khi viết thành phần mới.
- Chữ trên giao diện viết tiếng Việt. Không có lời khuyên mua bán hay xếp hạng "mã tốt nhất": chỉ mô tả trạng thái và quy tắc đạt hay chưa (ngoại lệ: khung Kế hoạch của hệ thống ở Hồ sơ Wyckoff, bất biến 6 trong `CLAUDE.md`).
- Trang `/danh-muc`, `/loc-co-phieu` và các trang `/khoa-hoc` tự có hàng tiêu đề nên `Header` trả `null` ở các trang này; thêm trang tương tự thì cập nhật `Header`.
- Ô nhập mã của `Header` chỉ hiện ở trang `/co-phieu/[symbol]`; trang khác chỉ có pill trạng thái. Không gắn `key={symbol}` để dựng lại ô mã: bản production giữ lại form cũ khi gửi trong transition, header hiện hai ô.
- Trang `/dang-nhap` không có `Sidebar` và `Header`. `proxy.ts` chỉ điều hướng; dữ liệu do FastAPI khóa. Trang server gọi API qua `lib/api.ts` để cookie phiên được chuyển tiếp, không tự `fetch` thẳng FastAPI.

## Chống giật và chớp nháy cho khung Đặt lệnh (Order Panel Stability Rules)

Bắt buộc với mọi phần thêm vào khung Đặt lệnh (`web/components/paper/PaperTicket.tsx`, `DepthColumn`, form lệnh
DNSE `components/portfolio/OrderTicket.tsx`) và các khung đặt lệnh sau này:

- **Không reset khi đổi mã (Zero-Reset on Symbol Change).** Đổi mã (bấm dòng Danh mục, ô tìm mã) thì không đưa giá
  trị, badge, trạng thái phụ thuộc API (sàn, Tham chiếu/Trần/Sàn, badge Margin, công tắc Dùng Margin, Sức mua...) về
  null, `—` hay trạng thái tắt trong lúc chờ tải. Giữ giá trị của mã cũ (làm mờ nếu cần) tới khi mã mới về
  (keepPreviousData), hoặc điền ngay từ dữ liệu đã có (cache báo giá theo mã, mã đang giữ trong Danh mục tải trước).
  Phần hiển thị dùng giá trị giữ lại; tính toán và lệnh gửi đi chỉ dùng dữ liệu của đúng mã đang nhập (như `shownQuote`
  / `quote`, `shownMarginOn` / `marginOn` của `PaperTicket`).
- **Khóa cứng slot và chiều cao (Fixed-Height Slots).** Mọi badge động, công tắc tùy chọn, dòng thông báo lỗi mới nằm
  trong vùng có chiều cao và vị trí cố định (`h-5`, `h-6`, `min-h-6`, `shrink-0`); chưa có dữ liệu thì giữ chỗ bằng
  `invisible`, không bỏ khỏi layout. Thêm, bớt, đổi nội dung không được đổi tổng chiều cao khung hay đẩy nút Đặt lệnh
  Mua/Bán dù 1px.

## Kiểm tra trước khi xong

```bash
cd web && npm run typecheck && npm run lint && npm run build
```

Thay đổi nhìn thấy được thì chạy `python serve.py --no-llm` và `npm run dev`, mở trang trong trình duyệt để kiểm tra. Đặc tả giao diện và bảng API: `docs/handoff-dashboard.md`.
