# Handoff Spec: Mamola – Dashboard phân tích một mã

Thiết kế gốc: canvas "Wyckoff Agent Dashboard" (artboard 1440px + 390px).
Mã nguồn: API `wyckoff/web/` (FastAPI, `python serve.py`); giao diện `web/` (Next.js App Router + Tailwind, `npm run dev`).

### Cấu trúc giao diện Next.js

| Thành phần | File | Loại |
|---|---|---|
| Layout gốc: font, Sidebar, Header, Footer, StatusProvider | `app/layout.tsx` | Server |
| Sidebar (skip link, logo, menu Hôm nay / Thị trường / Danh mục (mục con Nắm giữ, Theo dõi, Sổ lệnh khi rộng từ 1280px và đang ở trang `/danh-muc/*`, #71) / Đầu tư giả lập (mục con Tổng quan, Sổ lệnh, Lịch sử ở trang `/dau-tu-gia-lap/*`, #85; màn hẹp ghi "Giả lập") / Lọc cổ phiếu / Phân tích cổ phiếu (mục con Phân tích cơ bản `/co-phieu/<mã>/co-ban`, mặc định của menu, rồi Phương pháp Wyckoff `/co-phieu/<mã>` ở trang `/co-phieu/*`, 02/12/2026; màn hẹp ghi "Phân tích") / Khóa học, thẻ tài khoản) | `components/layout/Sidebar.tsx` | Client: đọc đường dẫn, `/api/auth/session`, `/api/subscription`, `/api/broker/dnse/trading` (chỉ admin, ở trang Danh mục) |
| Thẻ tài khoản (#50): email, gói và số ngày còn lại; menu Tài khoản / Gói dịch vụ và hóa đơn / Thông báo / Quản trị / Đăng xuất | `components/account/AccountMenu.tsx` | Client |
| Trang Tài khoản `/tai-khoan` (Tổng quan) và `/tai-khoan/thong-bao` | `app/tai-khoan/`, `components/account/*` | Server + client (đổi mật khẩu, đăng xuất thiết bị khác, cài đặt thông báo) |
| Header (ô mã, khung thời gian, nút Mua, Bán (#72) và Theo dõi ở trang cổ phiếu, pill trạng thái) | `components/layout/Header.tsx`, `components/portfolio/TradeButtons.tsx` | Client: đọc mã / khung từ URL; `/api/broker/dnse/trading` cho nút Mua, Bán |
| Hộp đặt lệnh (#72) và phần dùng chung với Sổ lệnh (#20): form, hộp xác nhận, OTP; chiều Bán có khối Quy tắc bán của mã (#77, `SellRules.tsx`, dùng `StatusChip`, `RuleBadges` của `RulesPanel.tsx`) | `components/portfolio/OrderTicket.tsx` | Client: `/api/portfolio/{symbol}/rules` khi chọn Bán |
| Sổ lệnh (#20): form, Lệnh hôm nay, nhật ký; dải nhắc lệnh khớp chưa đồng bộ, nút Đồng bộ Nắm giữ mở `BrokerSyncDialog` (`fresh`) ngay trên trang (#74, [chi tiết](broker-dnse.md#đặt-lệnh-20)); thẻ Giới hạn an toàn: hai trần, đã dùng hôm nay, hộp Sửa có ô xác nhận lại khi tăng trần (#76, `components/portfolio/TradingLimits.tsx`) | `components/portfolio/OrderBookView.tsx` | Client: `/api/broker/dnse/orders`, `/api/broker/dnse/preview?refresh=true`, `/api/broker/dnse/limits`, `/api/auth/reauth` |
| Footer (dòng miễn trừ) | `components/layout/Footer.tsx` | Server |
| Card, CardHeader, Eyebrow / Button / Skeleton | `components/ui/*` | Dùng chung |
| Dashboard (lưới 2/3 – 1/3, hàng dưới) | `components/dashboard/Dashboard.tsx` | Server |
| PriceChart (Lightweight Charts: zoom, kéo, nút khoảng thời gian, bàn phím); chartPrimitives (vùng giao dịch, nhãn sự kiện) | `components/dashboard/PriceChart.tsx` | Client |
| StagePhaseCard, EventsCard, Banner | `components/dashboard/*` | Server |
| ScenarioCard, AskAgent (dùng chung diễn giải qua ExplanationContext) | `components/dashboard/*` | Client |
| Trang Hôm nay (trang chủ `/`) | `app/(hom-nay)/page.tsx`, `components/today/TodayView.tsx`, `lib/today.ts` | Server |
| Trang văn bản pháp lý (`/dieu-khoan`, `/quyen-rieng-tu`, `/mien-tru`) và trang đồng ý `/dong-y` | `app/dieu-khoan/` ..., `app/dong-y/`, `components/legal/*` | Server + client (form đồng ý) |
| Trang Gói dịch vụ và phiếu thu | `app/goi-dang-ky/`, `components/billing/*` | Server + client (thanh toán) |
| Trang quản trị `/quan-tri` (chỉ admin) | `app/quan-tri/`, `components/admin/AdminView.tsx` | Server + client (lọc, hộp chi tiết, thao tác) |
| Trang mã: kiểm tra mã, URL chuẩn, gọi API | `app/co-phieu/[symbol]/page.tsx` | Server, động |
| Phân tích cơ bản: tab Tổng quan (`components/fundamental/FundamentalOverview.tsx`: đầu trang giá và thay đổi, bốn thẻ Bức tranh nhanh 12 tháng có sparkline bấm mở tab chi tiết, Định giá P/E, P/B, EPS, vốn hóa, Giao dịch KLTB 20 phiên, ATR, 1T/3T, Room ngoại; `/api/stocks/{mã}/summary` và `overview` của `/api/stocks/{mã}/financials`) và bốn tab báo cáo tài chính ([financials.md](financials.md#trang)); không tính vào số mã xem phân tích mỗi ngày. Nhãn bài học ở góc mỗi thẻ mở bài khóa Cơ bản trong ngăn bên (`?bai=`, `components/fundamental/LessonDrawer.tsx`); mở từ bài học thì `?hinh=` cuộn tới thẻ và viền sáng, `?tu-bai=` hiện thanh quay lại bài; bài khóa Cơ bản có thẻ "Thực hành trên mã thật" (`components/course/PracticeCard.tsx`) ([financials.md](financials.md#nối-với-khóa-học)). Hàng tab Phân tích cơ bản / Phương pháp Wyckoff ở `Header` (`StockTabs`), đổi mã ở trang này thì ở lại mục con | `app/co-phieu/[symbol]/co-ban/page.tsx`, `components/dashboard/FundamentalView.tsx` | Server kiểm tra mã; client tải số liệu |
| Khóa học: danh sách khóa, mục lục, bài học (slide, bài đọc, sơ đồ Wyckoff) | `app/khoa-hoc/page.tsx`, `app/khoa-hoc/[course]/page.tsx`, `app/khoa-hoc/[course]/[lesson]/page.tsx`, `app/khoa-hoc/[course]/bai-tap/**`, `components/course/*`, `lib/course.ts` | Server; `CourseCatalog`, `CourseOverview`, `LessonView`, `LessonLink`, `ExerciseView`, `QuizView` là Client |
| Đang tải / lỗi / 404 | `loading.tsx`, `error.tsx`, `app/not-found.tsx` | – |

Token màu, font và breakpoint `wide` (> 1080px) khai báo trong `app/globals.css` (`@theme`); tên lớp Tailwind theo token:
`bg-surface`, `text-muted`, `border-line`...

## Overview

Nhà đầu tư cá nhân nhập một mã, xem trên một màn hình: biểu đồ nến kèm vùng giao dịch và sự kiện Wyckoff, pha hiện tại,
bằng chứng từng sự kiện, kịch bản xác nhận / vô hiệu / mục tiêu, và hỏi agent bằng ngôn ngữ tự nhiên.
Nguyên tắc của engine giữ nguyên: **code tính mọi con số, LLM chỉ diễn giải**. Giao diện không tự tính chỉ báo;
mọi số hiển thị lấy từ API.

### Khác với bản thiết kế (có chủ đích)

| Thiết kế | Bản chạy thật | Lý do |
|---|---|---|
| Độ tin cậy `[xx]%` | Chip mức (`thấp` / `trung bình` / `cao`) + "điểm N · thang quy tắc", mở rộng xem từng yếu tố | Engine tính điểm theo quy tắc, không phải xác suất. Hiển thị % sẽ gây hiểu nhầm |
| Nút 15 phút / Giờ hoạt động | Hiện nhưng `disabled`, viền đứt nét, tooltip "Chưa hỗ trợ" | Chưa có dữ liệu trong ngày và ngưỡng hiệu chỉnh cho khung nhỏ |
| Khung Tuần | Gộp từ nến ngày + banner "chỉ để tham khảo" | Ngưỡng detector hiệu chỉnh cho khung ngày |
| Một nút "Phân tích lại" | Thêm nút "Gửi" để hỏi; "Phân tích lại" tải lại dữ liệu và diễn giải | Tách hai hành động khác nhau: hỏi và chạy lại |
| Nhãn kháng cự / hỗ trợ trên đường đứt nét | Thẻ giá ở cột trục phải, tên trong `<title>` và chú giải | Nhãn trong vùng vẽ đè lên nhãn sự kiện ở dữ liệu thật |
| Mục tiêu P&F một con số | Khoảng "thận trọng – tích cực", thẻ "tạm tính" khi chưa có SOS | Đếm ngang chuẩn Wyckoff: chiếu từ đáy cấu trúc và từ đường đếm |

## Layout

- Menu: cột trái rộng 220px, cố định khi cuộn, từ 1280px trở lên, thẻ tài khoản ở cuối; hẹp hơn thì thành logo, nút tài khoản tròn bên phải và hàng sáu tab ở đầu trang (điện thoại: hai hàng ba tab, chỉ chữ, "Lọc cổ phiếu" rút thành "Lọc mã").
- Mục con của Danh mục (#71): chỉ ở cột trái và chỉ mở khi đang ở `/danh-muc` hoặc `/danh-muc/*`, trang khác chỉ còn mục Danh mục. Thứ tự Nắm giữ, Theo dõi, Sổ lệnh (Giả lập mua bán bỏ ở #85); Sổ lệnh cùng điều kiện với tab của #20 (`GET /api/broker/dnse/trading` trả `enabled`: admin, máy chủ bật `WYCKOFF_DNSE_TRADING`) hoặc khi đang ở chính trang đó. Hook `useDnseTradingEnabled` (`lib/dnseTrading.ts`) nhớ kết quả trong lần tải trang, dùng chung cho menu, hàng tab và nút Mua, Bán của trang cổ phiếu (`useDnseTradingStatus`, #72). Màn hẹp dưới 1280px không có mục con: dùng hàng tab ở đầu trang Danh mục (`PortfolioTabs`, có cả Bộ quy tắc)
- Container nội dung (`#content`, `app/layout.tsx`, chuẩn chung theo trang Bảng giá, 29/11/2026): tràn hết chiều ngang còn lại cạnh thanh bên, không giới hạn bề rộng, không căn giữa; padding ngang 16px ở mọi cỡ màn hình, trên `24px`, dưới `32px` (từ `sm`), khoảng cách khối `--sp-5` (20px). Trang đọc chữ dài (thể lệ, điều khoản, bài học) tự giới hạn bề rộng ở chính trang.
- Hàng tab chuẩn (`web/components/ui/UnderlineTabs.tsx`, kiểu hàng tab Đầu tư giả lập, 29/11/2026): chữ trơn cao 44px, đường kẻ ngang hết chiều rộng, vạch nhấn 2px màu `pos` trượt theo tab chọn, phần `trailing` bên phải. Dùng cho Đầu tư giả lập, Thị trường, Danh mục, Tài khoản, Nắm giữ (Đang giữ / Đã chốt), nhóm vị thế Giả lập mua bán, tab trang Hôm nay; tab kiểu nút có `role=tab` và mũi tên trái phải. Trang mới có hàng tab thì dùng lại thành phần này.
- Hàng chính: grid `minmax(0,2fr) minmax(0,1fr)`: biểu đồ (≈2/3) | cột phải (Pha hiện tại, Sự kiện).
- Dưới biểu đồ: thẻ Kịch bản rộng hết hàng, rồi Hỏi Agent.
- Cột phải: flex dọc, thẻ Sự kiện `flex: 1` để đáy thẳng hàng với thẻ biểu đồ.
- Biểu đồ: cao 540px (480 ≤1080px, 400 ≤640px); vùng giá 78%, khối lượng 22% (kéo được đường phân cách); hàng nút khoảng thời gian cao 44px phía trên.

## Design Tokens Used

Khai báo trong `web/app/globals.css` (`@theme`, tên lớp Tailwind: bỏ tiền tố `--color-`, vd. `bg-surface`; `--surface-sunken` → `bg-sunken`, `--border` → `border-line`). Bảng dưới là bộ Tối (mặc định). Bộ Sáng (#73) ghi đè cùng tên token ở `:root[data-theme="light"]` cuối `globals.css`, màu tín hiệu (pos, neg, event, EMA, pha) đậm hơn để đủ tương phản trên nền trắng; token mới phải có giá trị ở cả hai bộ.

Chọn giao diện (#73): `app/layout.tsx` đọc cookie `wyckoff_theme` (`dark` | `light` | `system`, API đặt lúc lưu cài đặt và lúc đăng nhập), đặt `<html data-theme-choice>` và chạy `THEME_SCRIPT` (`lib/theme.ts`) trong `<head>` để `data-theme` (`dark` | `light`, bộ màu thực dùng) đúng trước khi vẽ, không nháy màu. Theo hệ thống thì script theo `prefers-color-scheme` và đổi ngay khi máy đổi; lúc in luôn dùng bộ Sáng. `themeColor` và `colorScheme` của viewport theo lựa chọn. Root layout đọc cookie nên mọi trang render động. Biểu đồ `lightweight-charts` (`PriceChart`, `MarketChart`, `ExerciseView`) đọc màu từ biến CSS lúc dựng nên dùng `useTheme()` (`lib/useTheme.ts`) làm dependency để dựng lại khi đổi giao diện. `/khung-slide` (dựng video) luôn ép bộ Tối.

| Token | Value | Usage |
|---|---|---|
| `--bg` | #0B1015 | Nền trang |
| `--surface` | #121A21 | Thẻ, ô mã, nút khung thời gian |
| `--surface-sunken` | #0F161C | Ô nhập câu hỏi, bong bóng agent |
| `--surface-raised` | #1A2730 | Bong bóng người dùng, tooltip, thẻ giá trên trục |
| `--border` / `--border-strong` | #22303A / #2A3741 | Viền thẻ, đường phân cách / viền control |
| `--text` / `--text-2` | #E6EDF3 / #C3CDD5 | Chữ chính / chữ mô tả |
| `--muted` / `--faint` | #9AA7B2 / #7F8D99 | Eyebrow, meta (≈7:1 trên surface) / nhãn trục, placeholder (≈5:1) |
| `--pos` | #2DD4BF | Nến tăng, nút chính, xác nhận, pha hiện tại, focus ring |
| `--pos-dim` | #1F6F67 | Pha đã qua |
| `--on-pos` | #062A26 | Chữ trên nền `--pos` |
| `--event` | #F5B841 | Nhãn sự kiện Wyckoff, đường TB20, mục tiêu |
| `--neg` | #F87171 | Nến giảm, vô hiệu, lỗi |
| `--vol` | #4A5866 | Cột khối lượng thường (SC đỏ, SOS xanh) |
| `--ref` | #FACC15 (Sáng #A16207) | Bảng giá giao dịch (`money.md`): đứng giá tham chiếu, lãi lỗ bằng 0, đường Tham chiếu (TC) trên biểu đồ Đầu tư giả lập. Không dùng `--event` cho việc này |
| `--ceiling` | #C084FC (Sáng #9333EA) | Giá trần: giá thị trường chạm trần, đường và nhãn Trần |
| `--floor` | #06B6D4 (Sáng #0E7490) | Giá sàn: giá thị trường chạm sàn, đường và nhãn Sàn |
| `--live` | #E6EDF3 (Sáng #22303B) | Nến realtime đang hình thành (#70): viền, bấc, cột khối lượng; nút và nhãn Trực tiếp |
| `--font-sans` | IBM Plex Sans 400–700 | Mọi chữ |
| `--font-mono` | IBM Plex Mono 400–600, `tabular-nums` | Giá, tỉ số, ngày, mã |
| `--fs-xs … --fs-2xl` | 12 / 13 / 14 / 18 / 24 / 26px | Meta / nhãn / thân / mục tiêu / – / tên pha |
| `--sp-1 … --sp-7` | 4 / 8 / 12 / 16 / 20 / 24 / 28px | Khoảng cách |
| `--r-sm` / `--r-md` / `--r-lg` | 8 / 10 / 12px | Control / bong bóng / thẻ |
| `--control-h` | 44px | Chiều cao tối thiểu mọi nút và ô nhập |
| `--dur` / `--ease` | 150ms / cubic-bezier(.2,0,0,1) | Chuyển trạng thái hover/focus |

## Components

| Component | Variant | Props / dữ liệu (API) | Notes |
|---|---|---|---|
| Ô mã | – | `symbol` | Tự viết hoa; kiểm tra `^[A-Z0-9]{3,10}$` ở cả client và server; Enter hoặc nút kính lúp để phân tích |
| Nút khung | selected / default / disabled | `data-tf` | `aria-pressed`; 15m, 1H luôn disabled |
| Pill trạng thái | loading / ok / error | – | `role=status`; chấm hổ phách nhấp nháy khi tải |
| Banner | notice / warning | `notices[]`, `warnings[]` | Ẩn khi rỗng; cảnh báo màu `--event` |
| Biểu đồ nến | – | `bars[]`, `view_from`, `ranges[]`, `chart_events[]` | TradingView Lightweight Charts (canvas, Apache 2.0, giữ logo ghi công); màu đọc từ biến CSS |
| Dải pha | A, B, C, D, E, vô hiệu | `phase_segments[]` | Nền màu phủ hết chiều cao vùng giá, tên pha ở đỉnh dải (ẩn nếu dải hẹp hơn chữ; dòng OHLC vẫn ghi pha của nến dưới con trỏ). Dải mở từ phiên xác nhận nên có thể bắt đầu sau ngày sự kiện. Màu: token `--color-phase-*`, độ đậm 13% |
| Vùng giao dịch | hiện tại / cũ | `ranges[]` | Nền `--color-pos` 24% / 16%, viền 90% / 45% để nổi trên mọi dải pha |
| Nút khoảng thời gian | Mặc định, 3T, 6T, 1N, 3N, Tất cả; + / − | `aria-pressed` | "Mặc định" = khung nhìn quanh cấu trúc hiện tại; zoom hoặc kéo tay thì bỏ chọn |
| Readout OHLC | – | nến dưới con trỏ, mặc định nến cuối | % thay đổi xanh/đỏ |
| Nến realtime (#70) | live / waiting / held / closed; nút Trực tiếp bật / tắt | `/api/realtime`, `/api/realtime/{symbol}?tf=` (`lib/useRealtime.ts`) | Chỉ admin trên máy chủ bật `WYCKOFF_REALTIME=1`; không có thì không hiện nút. Nút **Trực tiếp** (`aria-pressed`) cuối thanh điều khiển, mặc định bật, nhớ bằng `localStorage` khóa `wyckoff_realtime`. Nến hôm nay thân rỗng (màu `--surface`), viền, bấc và cột khối lượng màu `--live`; khung 1W thay nến tuần cuối khi cùng tuần (API đã gộp). Không có nhãn sự kiện, pha, giai đoạn trên nến này. Nhãn cạnh tiêu đề: "Trực tiếp · cập nhật 11:30:00", "Chờ lệnh khớp đầu tiên", "Giá hôm nay đã điều chỉnh, chờ đồng bộ", ẩn khi `closed`. Có `quote` thì thay nhãn bằng dòng giá trực tiếp (#89, `components/dashboard/LiveQuote.tsx`) dưới tiêu đề: mã, giá khớp `--pos` / `--neg` / `--event` theo tham chiếu, nền nháy `animate-flash-up` / `-down` khi giá đổi, ▲▼ chênh và %, nhãn Trực tiếp kèm giờ khớp; hàng dưới KL khớp (màu theo bên chủ động), Tổng KL, Tổng GT, TC. Biểu đồ Đầu tư giả lập dùng bản gọn một dòng cạnh tiêu đề. Readout của nến này và chú giải ghi "Nến đang hình thành, chưa dùng cho phân tích". Mã DEMO không hỏi |
| Thẻ Giai đoạn (`StagePhaseCard`) | range / Markup / Markdown / chưa có xu hướng | `stage`, `phase`, `confidence` | Mỗi lúc chỉ hiện một giai đoạn. **Trong range:** giả thuyết chính (`stage.primary`: cấu trúc còn hiệu lực; không thì mức cao hơn, rồi tỷ lệ bằng chứng đạt, rồi hướng nghiêng, cuối cùng là phía tích lũy) kèm dải pha A đến E; bằng chứng nằm trong `<details>`, giả thuyết còn lại gập thành dòng "Giả thuyết khác (1)", bấm mới hiện pha và bằng chứng. Điểm tin cậy và yếu tố tin cậy luôn đi cùng khối pha tích lũy. **Markup:** dải bốn trạng thái Early, Established, Extended, Weakening (`stage.trend_steps`), chỉ tô trạng thái hiện tại vì Markup không đi tuần tự; không hiện dòng Market State. **Markup, Markdown:** dòng "Điều kiện …: đạt m/n" gập lại, bấm mới hiện từng tiêu chí và sự kiện hỗ trợ. Tên pha (Pha A đến E, theo sơ đồ tích lũy hoặc phân phối) mở bài học của pha đó; trong phần bằng chứng có dòng "Bài học: …" theo loại cấu trúc (#45) |
| Dòng sự kiện | – | `events[]` | Tên (hổ phách, mono; gạch chân chấm khi có bài học, bấm để mở bài, #45) · mô tả · ngày · KL ×TB20 · biên độ ×ATR · vị trí đóng cửa · ngày xác nhận nếu khác |
| Kịch bản (`ScenarioCard`, #51) | Markup / Markdown / range / chưa có xu hướng | `scenarios.items[]` (`letter`, `title`, `narrative`, `evidence[]` có `seen`, `current`, `badge`), `scenarios.note`; `levels[]`, `target`, diễn giải LLM theo `level_id` | Bảng ba cột Kịch bản, Diễn biến dự kiến, Bằng chứng cần quan sát (≤ `sm` xếp dọc từng kịch bản). Kịch bản do `wyckoff/web/scenarios.py` chọn theo trạng thái engine, mẫu câu tất định, không con số, không xác suất; trong range giả thuyết chính đứng đầu. Bằng chứng: ✓ điều kiện engine đã đạt, ○ chưa đạt, – engine không theo dõi trực tiếp. Kịch bản ứng với nhận định hiện tại có nhãn "Engine đang theo dõi". Mức xác nhận, vô hiệu và mục tiêu P&F nằm trong `<details>` "Mức giá tham chiếu"; diễn giải LLM chèn vào sau khi `/api/explanation` trả về |
| Chat | agent / user / pending / error / hết lượt | `/api/explanation`, `/api/ask`, `/api/usage` | Tối đa 500 ký tự; khung chat cao tối đa 360px, tự cuộn. Dưới ô nhập: "Còn 42/50 lượt hỏi hôm nay" (thêm số còn trong tháng khi ít hơn); hết lượt thì khóa nút Gửi và hiện ngày đặt lại; admin không có phần lượt ([#41](llm-usage.md)). Hội thoại nhiều lượt (#8): lịch sử nằm trong sessionStorage của tab, khóa `wyckoff:ask:<mã>:<khung>` (`lib/askHistory.ts`), tải lại trang vẫn còn, đóng tab hoặc Đăng xuất thì mất; mỗi câu hỏi gửi kèm 6 cặp hỏi–đáp gần nhất. Câu trả lời dùng từ 2 mã trở lên có dòng "Dữ liệu: HPG · HSG" cạnh tên Agent; mã bị bỏ vì quá 3 mã thì ghi dưới câu trả lời. Dưới ô nhập: "Agent nhớ 6 lượt gần nhất trong tab này, so sánh tối đa 3 mã mỗi câu hỏi" và nút "Cuộc hỏi mới" (xóa lịch sử của trang). Placeholder gợi ý so sánh với một mã khác ([llm-usage.md](llm-usage.md#hội-thoại-nhiều-lượt)) |

## States and Interactions

| Element | State | Behavior |
|---|---|---|
| Toàn trang | Loading lần đầu | Skeleton shimmer ở biểu đồ, thẻ pha, sự kiện, kịch bản; pill "Đang phân tích HPG…" |
| Toàn trang | Đổi mã / khung | Điều hướng tới `/co-phieu/<MÃ>[?tf=1W]`; skeleton (`loading.tsx`) hiện ngay; Back / Forward hoạt động |
| Biểu đồ | Hover / chạm | Crosshair + nhãn trên hai trục; dòng OHLC đầu thẻ đổi theo nến dưới con trỏ (gồm KL, ×TB20) |
| Biểu đồ | Zoom / kéo | Con lăn hoặc pinch để zoom, kéo ngang để xem ngày cũ, kéo trục giá để co giãn (nhấp đúp trục để về tự động). Điện thoại: vuốt dọc vẫn cuộn trang |
| Biểu đồ | Bàn phím (focus) | ←/→ từng nến, PageUp/PageDown 20 nến, Home/End, +/− zoom, Esc bỏ con trỏ; khung nhìn tự cuộn theo con trỏ |
| Biểu đồ | Lỗi | Thông báo `role=alert` + nút "Thử lại"; các thẻ khác hiện "—" |
| Nến realtime | Hỏi định kỳ | Mỗi 3 giây khi nút Trực tiếp bật, `market_open` và tab đang hiện; tab ẩn thì dừng, hiện lại thì hỏi tiếp. `closed` thì dừng tới lần tải trang sau. Ngoài giờ hỏi lại `/api/realtime` mỗi 60 giây để tự bắt đầu lúc 09:00. Lỗi mạng thì thử lại sau 15 giây. Tắt nút thì bỏ nến realtime, vẽ lại dữ liệu đã đóng |
| Nút chính | Hover | `--pos` → `--pos-hover` |
| "Phân tích lại" | Loading | Disabled, nhãn "Đang phân tích…"; bỏ cache 5 phút ở server, cập nhật dữ liệu tăng dần, diễn giải lại |
| "Gửi" | Pending | Disabled; bong bóng agent "Agent đang trả lời…" (`aria-busy`) |
| Agent | Không có LLM / LLM sai số liệu | Trả lời theo mẫu + ghi chú phụ; nguồn hiển thị ở góc thẻ ("Diễn giải bởi <model>" / "theo mẫu") |
| Ô nhập | Focus | Viền `--pos`; mọi control có `:focus-visible` 2px `--pos` |

## Responsive Behavior

| Breakpoint | Changes |
|---|---|
| > 1080px | Layout như thiết kế 1440 |
| ≤ 1080px | Hai hàng grid thành một cột: biểu đồ → pha → sự kiện → kịch bản → hỏi agent; biểu đồ cao 480px |
| ≤ 640px | Thanh trên xếp dọc; ô mã full width; 4 nút khung thành grid 4 cột; padding 16px; biểu đồ 400px, 4 nhãn ngày và 4 mức giá; nhãn trục kháng cự/hỗ trợ chỉ hiện giá; nút Gửi / Phân tích lại chia đôi hàng dưới ô nhập |

Không cuộn ngang ở 375px (đã kiểm tra).

## Edge Cases

- **Chưa có cấu trúc**: tiêu đề "Chưa có cấu trúc", không có bước pha hiện tại, danh sách sự kiện "Chưa có sự kiện nào thuộc cấu trúc hiện tại", mục tiêu "Chưa đủ điều kiện".
- **Cấu trúc vô hiệu** (UTAD, thoát xuống, thủng Spring): tiêu đề "Cấu trúc vô hiệu", tin cậy "không áp dụng".
- **Mã sai / không có dữ liệu**: 422 (sai định dạng, thiếu nến), 404 (không có dữ liệu), 502 (nguồn vnstock lỗi). Thông báo tiếng Việt từ server hiện trong vùng biểu đồ.
- **Thiếu dữ liệu chỉ số**: banner "bỏ qua bối cảnh thị trường"; phân tích vẫn chạy.
- **Chữ dài**: điều kiện kịch bản (mono) `overflow-wrap: anywhere`; câu trả lời agent ≤ 1.200 ký tự (server kiểm tra); câu hỏi ≤ 500 ký tự.
- **Nhiều sự kiện gần nhau**: chữ nhãn đè nhau được đẩy xuống / lên tầng tiếp theo (14px/tầng), chữ sát mép được kéo vào trong vùng vẽ. Nhìn rộng hơn 250 nến: sự kiện của cấu trúc cũ chỉ còn tam giác mờ.
- **Lịch sử biểu đồ**: API trả toàn bộ dữ liệu đã phân tích (khung ngày từ giữa 2019, khoảng 1.800 nến, khoảng 180 KB JSON với HPG). Khung nhìn mặc định `view_from`: 160 nến ngày / 156 nến tuần, mở rộng để thấy trọn cấu trúc hiện tại (tối đa 400 nến). "Phân tích lại" giữ nguyên khung nhìn đang xem.
- **Mạng chậm**: phân tích (nhanh, có cache) và diễn giải LLM (chậm) là hai request riêng; dashboard hiện ngay, agent điền sau.
- **Trước 15:00**: engine bỏ nến hôm nay (chưa hoàn tất); pill trạng thái ghi "dữ liệu đến <ngày>".

## Animation / Motion

| Element | Trigger | Animation | Duration | Easing |
|---|---|---|---|---|
| Control (nút, ô nhập) | Hover / focus | Đổi nền, viền | 150ms | `--ease` |
| Skeleton | Đang tải | Shimmer ngang | 1.4s lặp | linear |
| Chấm trạng thái, "…" của agent | Đang tải / đang trả lời | Nhấp nháy opacity | 1s lặp | ease-in-out |

`prefers-reduced-motion: reduce` tắt toàn bộ animation và transition.

## Accessibility Notes

- Thứ tự focus: link "Bỏ qua tới ô hỏi agent" → ô mã → nút tìm → khung thời gian → biểu đồ (`tabindex=0`) → chi tiết tin cậy → ô câu hỏi → Gửi → Phân tích lại.
- Biểu đồ: `role=img` với `aria-label` tóm tắt (mã, số nến, pha, hỗ trợ / kháng cự, hướng dẫn phím). Danh sách sự kiện và thẻ kịch bản là bản văn bản tương đương.
- Tiến trình pha: `<ol>` với `aria-current="step"` và chữ ẩn "(đã qua)" / "(chưa tới)".
- Khung chat `aria-live="polite"`: câu trả lời mới được đọc; pill trạng thái `role=status`; lỗi biểu đồ `role=alert`.
- Ô nhập có `<label>` (ẩn trực quan cho ô câu hỏi); nút icon có `aria-label`.
- Tương phản (ước tính theo WCAG): chữ chính ≈14:1, `--muted` ≈7:1, `--faint` ≈5:1 trên `--surface`; chữ trên nút chính ≈8:1.
- Màu không phải kênh duy nhất: nến tăng/giảm khác vị trí thân (open/close), xác nhận / vô hiệu có tiêu đề chữ, mức tin cậy ghi bằng chữ.

## API

| Method | Path | Trả về |
|---|---|---|
| GET | `/api/health` | Trạng thái, LLM có sẵn không, mã mặc định. Không cần đăng nhập |
| GET | `/api/auth/session` | `{enabled, authenticated, username}`; chơi thử (#88): `trial` (`{name, expires}` hoặc `null`), `trial_enabled`, `trial_capital`. Không cần đăng nhập |
| POST | `/api/trial/start` | Chơi thử không cần đăng ký (#88): `{name, confirm: true}`, đặt cookie `wyckoff_trial` tới 23:59 hôm nay, trả `{name, expires}`; 404 khi chưa bật `WYCKOFF_TRIAL`, 409 khi đã đăng nhập. Phiên chơi thử chỉ gọi được `/api/paper*` và GET `/api/market`, `/api/macro*`; route khác trả 401 `trial_limited` ([chi tiết](trial.md#api)) |
| POST | `/api/auth/login` | `{username, password}` (JSON); đặt cookie `wyckoff_session`. Tài khoản đã bật hai lớp (#78) thì trả `{mfa_required: true}` và cookie chờ `wyckoff_mfa` thay vì phiên. 401 sai tên hoặc mật khẩu, 429 kèm `Retry-After` khi đang bị khóa, 409 nếu máy chủ chưa bật đăng nhập |
| POST | `/api/auth/logout` | Xóa phiên và cookie; trả 204 |
| GET | `/api/analysis/{symbol}?tf=1D\|1W&refresh=` | View model: `bars`, `view_from`, `ranges`, `chart_events`, `phase`, `confidence`, `events`, `scenarios`, `levels`, `target`, `market`, `notices`, `warnings` |
| GET | `/api/market?refresh=` | Trang thị trường: `close`, `change_pct`, `trend`, `conditions`, `returns`, `drawdown`, `bars`, `trend_segments`, `notices` |
| GET | `/api/macro?region=vn\|world` | Vĩ mô (#83): `as_of`, `updated` (ngày công bố mới nhất), `indicators` (mỗi thẻ: `latest` kèm `published`, `published_est`; `prev`, `change`, `change_kind` pt/pct/abs, `streak`, `extreme`, `spark` 24 kỳ, `source`) theo bố cục của tài khoản, `layout` (`cards`, `custom`, `defaults`), `catalog` (mọi chỉ số thêm được: `key`, `name`, `unit`, `freq`, `desc`), `summary` (Tóm tắt kỳ này mới nhất tới hôm nay: `day`, `points` (3 ý: `topic`, `label`, `tone` positive/cautious/event/neutral, `text`, `indicators`; bản cũ không có), `sentences`, `indicators`, `source` llm/template, `model`, `created`; null khi chưa có), `calendar` (Lịch công bố: `upcoming` 60 ngày tới, tăng dần, mỗi dòng `item`, `name`, `card`, `date`, `period`, `freq` M/Q/E, `estimated`, `source`, `note`, `days`; `recent` 30 ngày qua, mới nhất trước, thêm `status` published/missing/held và với published `value`, `unit`, `change`, `change_kind`; `ahead`, `back`, [macro.md](macro.md#lịch-công-bố)). Chỉ số đã công bố tới hôm nay. 422 vùng lạ |
| PUT | `/api/macro/layout` | Thân `{region, cards}`: bố cục thẻ theo thứ tự, `cards: null` về mặc định. Trả lại như `GET /api/macro`. 422 khi rỗng, trùng, mã ngoài danh mục của vùng ([macro.md](macro.md#bố-cục-thẻ)) |
| GET | `/api/macro/series/{key}?mode=month\|year&start=YYYY-MM&end=YYYY-MM` | Chuỗi cho biểu đồ: `points` (`period`, `value`, `count`, `partial`; theo năm có `annual: true` khi là số cả năm của nguồn, GDP; `bar` là giá trị cột), `available`, `bar` (chuỗi vẽ thành cột ở trục trái khi xem theo năm: quy mô GDP tỷ USD, null với chỉ số khác), `stats` (kỳ cuối, cao nhất, thấp nhất, thay đổi; theo năm chỉ tính năm đủ kỳ, `partial_excluded`). Số ngày gộp theo tháng, theo năm gộp bằng `year_agg`. 404 mã lạ, 422 tham số sai |
| GET | `/api/portfolio` | Danh mục: `summary`, `rows` (mỗi dòng có `buys`: lệnh mua thêm, mới trước), `as_of`, `notices`, `warnings` |
| POST | `/api/portfolio` | `{symbol, quantity, cost, bought_on}`; 409 nếu mã đã có hoặc đã đủ số mã của gói (`code: "portfolio_full"`), 404 nếu mã không có dữ liệu |
| GET | `/api/watchlist` | Danh sách theo dõi (#43): `rows`, `count`, `limit`, `as_of`, `notices` ([chi tiết](watchlist.md)) |
| GET | `/api/watchlist/symbols` | `{symbols, limit}` cho nút Theo dõi, không phân tích |
| GET | `/api/journey` | Hành trình đầu tư (#95): XP, Ngọc đã nhận, chuỗi ngày học, 5 chặng với trạng thái và nhiệm vụ, rương kho báu ([chi tiết](journey.md#api)) |
| POST | `/api/feedback` | Hỗ trợ và góp ý (#99): lưu câu hỏi, đề xuất, báo lỗi kèm trang đang mở; cần `confirm: true`, chơi thử gửi được ([chi tiết](feedback.md#api)) |
| POST | `/api/journey/{stage}/claim` | Nhận thưởng chặng đã xong hoặc mở rương đã tới (409 khi chưa xong, nhận lại không cộng thêm) |
| POST, DELETE | `/api/watchlist`, `/api/watchlist/{symbol}` | Thêm `{symbol}` (409 nếu đã có hoặc `watchlist_full`), bỏ một mã |
| GET | `/api/partners` | Mở tài khoản thật (#87): đối tác đang bật xếp theo tên `{code, name, description, syncs}` (không có link), `connected` (đã kết nối DNSE thì giao diện ẩn lời mời), `can_connect` (chỉ admin thấy phần kết nối, đồng bộ danh mục), `eligible` (đã dùng Đầu tư giả lập đều đặn: 4 ngày mở trang trong 30 ngày và có lệnh khớp tập luyện, hoặc admin; false thì ẩn mọi lời mời), `banner` (chỉ khi `eligible`; hiện banner trên trang Đầu tư giả lập: 20 lệnh khớp ở tài khoản tập luyện, chưa đóng trong 30 ngày) ([chi tiết](referral.md#api)) |
| POST | `/api/partners/banner/dismiss` | Đóng banner Chuyển sang tài khoản thật (204); 30 ngày sau mới hiện lại |
| GET | `/api/partners/go/{partner}?vi-tri=` | Ghi lượt bấm (`sidebar`, `paper_account`, `paper_footer`, `paper_banner`), chuyển hướng 302 tới cổng đăng ký của CTCK với token ngẫu nhiên làm sub ID; đối tác tắt thì 404 |
| GET, PUT, DELETE | `/api/broker/dnse` | Kết nối DNSE chỉ đọc (#19): trạng thái, kết nối `{api_key, api_secret, confirm: true}` (kiểm tra với DNSE rồi mới lưu, mã hóa), ngắt kết nối. Không trả lại key hay secret ([chi tiết](broker-dnse.md#api)) |
| GET, PUT | `/api/broker/dnse/accounts`, `/api/broker/dnse/account` | Tiểu khoản của key đã lưu; đổi tiểu khoản `{account_no}` |
| GET, POST | `/api/broker/dnse/preview`, `/api/broker/dnse/sync` | Xem trước so DNSE với Nắm giữ (`rows`, `balances`, `history`; mỗi dòng có `method`, `steps` khớp với lịch sử lệnh, #69); đồng bộ các mã đã chọn `{symbols, confirm: true}` |
| GET | `/api/broker/dnse/trading` | Đặt lệnh qua DNSE (#20): `{enabled, sandbox, connected, account_no, token_expires}`; chỉ admin và máy chủ bật `WYCKOFF_DNSE_TRADING` mới `enabled` ([chi tiết](broker-dnse.md#đặt-lệnh-20)) |
| POST | `/api/broker/dnse/otp`, `/api/broker/dnse/trading-token` | Gửi Email OTP `{confirm: true}`; đổi OTP lấy phiên đặt lệnh 8 giờ `{otp_type, passcode, confirm: true}` (mã OTP không lưu, token không trả về) |
| POST | `/api/broker/dnse/orders/check`, `/api/broker/dnse/orders` | Kiểm tra lệnh LO `{symbol, side, price, quantity}` (lô 100, bước giá, trần/sàn, sức mua, trần một lệnh `order_cap` và trần trong ngày `daily_cap` của #76); gửi lệnh kèm `confirm: true`, mục không đạt thì 400 `dnse_order_blocked` |
| GET, PUT | `/api/broker/dnse/limits` | Giới hạn an toàn (#76, [chi tiết](broker-dnse.md#giới-hạn-an-toàn-76)): `{order_max_vnd, daily_max_vnd, updated_at, used_today_vnd, required, complete}`, đồng. PUT `{order_max_vnd, daily_max_vnd, confirm: true}`, null là bỏ trần; tăng hoặc bỏ trần cần xác nhận lại (403 `reauth_required`). Chỉ admin |
| GET, PUT, POST | `/api/broker/dnse/orders`, `/api/broker/dnse/orders/{id}`, `/api/broker/dnse/orders/{id}/cancel` | Sổ lệnh hôm nay và nhật ký; mỗi lệnh có `unsynced` và tổng `unsynced_count` (lệnh khớp chưa đồng bộ vào Nắm giữ, #74); sửa `{price, quantity, confirm: true}`; hủy `{confirm: true}` |
| GET | `/api/realtime` | Nến realtime (#70), chỉ admin (người khác 403 `admin_required`): `{enabled, market_open}` |
| GET | `/api/realtime/{symbol}?tf=1D\|1W` | `{status, bar, updated, note, quote}`: `quote` dòng giá trực tiếp (#89) `{price, ref, ceiling, floor, change, change_pct, qty, side, volume, value, updated}` khi `live`, `held`; `status` là `live`, `waiting`, `closed` hoặc `held`; `bar` `{t, o, h, l, c, v}` cùng chuẩn `bars`, khung 1W đã gộp vào nến tuần. Tắt thì 403 `realtime_disabled`; gọi mỗi 3 giây ([broker-dnse.md](broker-dnse.md#nến-realtime-70)) |
| GET | `/api/realtime/{symbol}/depth` | Bước giá (#89), chỉ admin: `status` (`live`, `waiting`, `closed`), `updated`, `exchange`, `ref`, `ceiling`, `floor`, `bid[]`, `offer[]` (`price` nghìn đồng, `qty` cổ phiếu, tốt nhất trước), `total_bid`, `total_offer`, `totals_from_levels` (HOSE: cộng các mức), `trade` (`price`, `qty`, `open`, `high`, `low`, `avg`, `volume` cổ phiếu, `value` đồng, `side`), `foreign` (`buy`, `sell`, `room`) hoặc null, `trades[]` (`time`, `price`, `qty`, `side`, `seq` KL cộng dồn, `change`; 50 lệnh mới nhất đã lưu của phiên), `price_levels[]` (`price`, `qty`, `buy`, `sell`), `active` (`buy`, `sell`), `count` (số lệnh khớp đã lưu), `coverage[]` (`from`, `to`: các khoảng máy chủ nghe liên tục), `since` (giờ bắt đầu lưu), `session_day` (phiên của số liệu; ngoài giờ là phiên gần nhất có ảnh chụp cuối phiên, null khi chưa có) ([chi tiết](paper-trading.md#ảnh-chụp-cuối-phiên)) |
| GET | `/api/realtime/{symbol}/trades` | Lệnh khớp cũ hơn của Bước giá (#89), chỉ admin: `?before=<seq>&limit=100` (tối đa 500), trả `trades[]` cùng dạng trên, mới nhất trước ([chi tiết](paper-trading.md#lệnh-khớp-cả-ngày)) |
| GET | `/api/symbols` | Ô tìm cổ phiếu (#90): `symbols[]` (`symbol`, `exchange`, `name`, `alias`), mọi mã có dữ liệu giá trong `cache/` trừ chỉ số, cộng `DEMO`; tên, sàn, tên thường gọi từ `config/symbols.csv` (cập nhật bằng `scripts/sync_symbols.py`), mã chưa có tên thì `name`, `exchange` là null. Phiên chơi thử (#88) đọc được. Trình duyệt tải một lần và tự lọc |
| GET | `/api/paper` | Đầu tư giả lập (#85): `capital`, `cash`, `locked`, `pending_cash`, `available_cash`, `stock_value` (đóng cửa gần nhất trong cache, giá khớp trực tiếp khi `live_prices`), `total`, `pnl_vnd`, `pnl_pct`, `positions[]` (`quantity`, `available`, `pending`, `locked`, `avg_cost` gồm phí mua, `close`, `price` (giá dùng để tính: giá khớp trực tiếp khi có), `price_source` (`live` / `close`), `price_at`, `market_value`, `unrealized_vnd`, `realized_vnd`, `day_pnl_vnd` (lãi lỗ trong phiên), `rule_count`, `exit` nhãn Chốt lãi / Chốt lỗ), `orders[]` (lệnh chờ và lệnh đặt, chốt hôm nay; mỗi lệnh có `tag`, `tag_label` lý do vào lệnh, `live_until` mốc khớp trong phiên), `resets`, `live_matching` (lệnh LO khớp trong phiên qua WebSocket, [chi tiết](paper-trading.md#khớp-trong-phiên)), `live_prices` (giá danh mục đang theo giá khớp trực tiếp), `day_pnl_vnd` (lãi lỗ trong phiên của danh mục, `null` khi thiếu giá trực tiếp), `config` (có `reason_tags.buy[]`, `reason_tags.sell[]` gồm `id`, `label`); tạo tài khoản 100 triệu ở lần gọi đầu. Tiền tính bằng đồng ([chi tiết](paper-trading.md)) |
| GET | `/api/paper/quote/{symbol}?kind=LO` | Sàn, phiên áp dụng, `not_before`, giá tham chiếu (`ref_source`: `secdef` của DNSE cho phiên hôm nay, `close` là đóng cửa phiên trước trong cache), trần, sàn, loại lệnh sàn nhận; 422 chưa xác định được sàn hoặc chưa có giá đóng cửa phiên trước |
| POST | `/api/paper/orders/check` | Kiểm tra lệnh `{symbol, side, kind, price?, quantity}` không lưu: `checks[]` (`kind`, `lot`, `tick`, `band`, `power`, `open`; tài khoản giải thêm `contest` đầu danh sách khi lệnh ngoài thời gian giải), `ok`, `lock_vnd`, `lock_shares`, `quote` |
| POST | `/api/paper/orders` | Đặt lệnh `{symbol, side, kind, price?, quantity, tag?}` (201, lệnh `pending`); `tag` là lý do vào lệnh theo chiều ([chi tiết](paper-trading.md#lý-do-vào-lệnh)), sai chiều trả 422; 422 kèm lý do khi không qua kiểm tra; tối đa 60 lần một phút |
| DELETE | `/api/paper/orders/{id}` | Hủy: trước giờ áp dụng thì `canceled` ngay, trong phiên thì ghi `canceled_at`, job sau phiên chốt; 404 không phải của mình |
| POST | `/api/paper/orders/{id}/modify/check` | Kiểm tra sửa lệnh LO đang chờ, không lưu: thân `{price, quantity}` (`quantity` là tổng muốn có); trả `{checks, ok, lock_vnd, lock_shares}`; 409 khi không sửa được (đã khớp xong, đã hủy, không phải LO, phiên đã đóng) ([chi tiết](paper-trading.md#sửa-lệnh)) |
| POST | `/api/paper/orders/{id}/modify` | Sửa lệnh: thân `{price, quantity, confirm: true}`; hủy phần chưa khớp của lệnh cũ, trả lệnh mới 201 (`replaces` là id lệnh cũ); lệnh trong `/api/paper`, `/api/paper/orders` có thêm `replaced_by` |
| GET | `/api/paper/orders?status=all\|open\|done` | Sổ lệnh của tài khoản ảo hiện tại |
| GET | `/api/paper/history` | `ledger[]` (sổ cái tiền: `at`, `kind`, `amount`, `order_id`, `fill_id`, `symbol`, `side`, `quantity`, `price` của lần khớp cho cột Chi tiết), `fills[]`, `realized[]`, `realized_total`, `reasons` (`rows[]`: `tag`, `label`, `orders`, `closed`, `wins`, `realized_vnd` theo FIFO; `realized_total`, `min_closed`) |
| GET | `/api/market/indices-intraday` | Thẻ 4 chỉ số trên Bảng giá: `session_day`, `session_status` (`live`, `closed`), `bucket_minutes`, `indices[]` (`id` VNINDEX, VN30, HNX30, HNXINDEX; `group` lọc Bảng giá; `ref_index`, `current_index`, `change`, `change_pct`, `total_volume`, `total_value` (đồng, ước tính, null khi khác phiên), `breadth` (`advances`, `ceilings`, `unchanged`, `declines`, `floors`), `breadth_session`, `stale`, `points[]` (`t` HH:MM, `index`, `volume`), `points_day`, `previous_session` (hôm nay chưa có nến: đường điểm và số của phiên liền trước), `source` (`realtime`: số trong phiên từ WebSocket DNSE, giá trị thật `value_estimated: false`, độ rộng trong phiên; `rest`), `updated`); nến phút chỉ số DNSE, độ rộng từ giá cuối phiên trong `cache/` ([paper-trading.md](paper-trading.md#thẻ-chỉ-số)) |
| GET | `/api/paper/board?group=&list=&account=` | Tab Bảng giá (`group`: `all`, `vn30`, `hose`, `hnx`, `upcom`, `held`, `list` kèm `list=<id danh mục hoặc held>`): `liquidity` (ngưỡng thanh khoản HNX, UPCOM), `session_day`, `rows[]` (`symbol`, `name`, `exchange`, `session`, `stale`, `price`, `ref`, `floor`, `ceiling`, `change`, `change_pct`, `volume`, `high`, `low`, `price_state`, `high_state`, `low_state`, `bid[]` / `offer[]` (3 mức `price`, `qty`, `state`), `last_qty`, `foreign` (`buy`, `sell`, `room`), `live`, `held`, `vn30`), giá cuối phiên từ `cache/`, bước giá và nước ngoài từ ảnh chụp cuối phiên cùng phiên (trong phiên admin thấy trực tiếp) ([paper-trading.md](paper-trading.md#bảng-giá)) |
| GET | `/api/paper/lists?account=` | Danh mục ở Bảng giá: `lists[]` (`id`, `name`, `locked`, `count`, `symbols[]`) với Nắm giữ (`id` = `held`, khóa) đứng đầu rồi danh mục tự tạo; `limits` (`lists`, `symbols`, `name`) ([paper-trading.md](paper-trading.md#danh-mục-bảng-giá)) |
| POST | `/api/paper/lists` | Tạo danh mục `{name}` (201); 409 trùng tên, đủ 10 danh mục, tên "Nắm giữ"; 422 tên rỗng hoặc quá dài |
| PUT, DELETE | `/api/paper/lists/{id}` | Đổi tên `{name}`, xóa (204); `held` trả 409, danh mục của người khác trả 404 |
| POST, DELETE | `/api/paper/lists/{id}/symbols`, `/api/paper/lists/{id}/symbols/{mã}` | Thêm `{symbol}` (mã phải có trong bảng giá, 422 nếu không; 409 trùng hoặc đủ 100 mã), bỏ mã; trả danh mục sau khi đổi |
| GET | `/api/paper/assets?period=&account=` | Tab Tài sản (`period`: `7d`, `1m`, `3m`, `quarter`, `all`; mặc định `1m`): `series[]` (`date`, `nav`, `vnindex` quy đổi), `kpi` (`nav`, `change`, `change_pct`, `peak`, `peak_date`, `max_drawdown_pct`, `index_change_pct`), `allocation` (`slices[]` cổ phiếu, tiền khả dụng, chờ về, phong tỏa; `gross`, `debt`, `nav`, `holdings[]`), `attribution` (`rows[]` đã chốt, tạm tính, phí thuế, lãi vay cộng bằng `total`; `by_symbol[]`), `daily[]` mới nhất trước ([paper-trading.md](paper-trading.md#tài-sản)) |
| — | Margin (#85) | Không có route riêng: lệnh mua gửi `margin: true` ở `/api/paper/orders` và `/orders/check` (tài khoản Tập luyện, mã được cấp margin; khác thì dòng kiểm tra `margin` không đạt), lệnh trả `use_margin`. `GET /api/paper` có `margin` (dư nợ, lãi tạm tính một ngày `daily_interest`, NAV, `rtt_pct`, `status` `safe` / `call` / `force_sell`, `power_marginable`, ngưỡng; `allowed` false ở tài khoản giải), `debt` và `margin_debt` từng vị thế; báo giá, kiểm tra lệnh có `margin_ratio_pct`, `margin_vnd`; sổ cái có `margin_symbol` ([paper-trading.md#margin](paper-trading.md#margin)) |
| POST | `/api/paper/reset` | Đặt lại vốn `{confirm: true}`: hủy lệnh chờ, đóng tài khoản cũ (giữ lịch sử), mở tài khoản mới |
| GET | `/api/stocks/{symbol}/summary` | Tab Thông tin của Đầu tư giả lập: `name`, `exchange`, `industry`, `shares`, `market_cap` (đồng), `eps_ttm` (đồng), `eps_period`, `pe` (null khi EPS ≤ 0 hoặc chưa có), `fundamentals_updated`, `price`, `as_of`, `low_52w`, `high_52w` (nghìn đồng), `avg_vol_20d`, `atr` (nghìn đồng), `atr_pct`, `perf_1m`, `perf_3m` (%); cho tab Tổng quan của Phân tích cơ bản thêm `change`, `change_pct` (so với phiên trước), `book_value_per_share` (đồng), `pb` (null khi chưa có báo cáo tài chính hoặc vốn chủ âm). Cơ bản từ `cache/fundamentals.csv`, còn lại từ nến ngày đã đóng trong `cache/`; 404 mã chưa có dữ liệu hoặc chỉ số, 422 mã sai. Phiên chơi thử (#88) đọc được |
| GET | `/api/stocks/{symbol}/financials?period=quarter\|year` | Trang Phân tích cơ bản (#100, [financials.md](financials.md)): `available` (false khi mã chưa có báo cáo), `template`, `supported` (chỉ `DN`), `periods` (8 quý hoặc 5 năm), `income` (`waterfall` mỗi bước kèm `per100`, `series`, `kpis`), `balance` (`assets`, `sources` kèm `pct`, `series`, `history`), `cashflow` (`bridge`, `series`, `cfo_ttm`, `net_profit_ttm`, `cfo_to_profit`), `ratios` (ROE, ROA), `signals` (`status` flag/ok/na, `metrics`, `rule`, `lesson`), `overview` (thẻ Bức tranh nhanh của tab Tổng quan: số 12 tháng, so cùng kỳ, ROE, ROA, `flagged`, `spark` 8 kỳ; null khi không có kỳ), `tables` (ba báo cáo đầy đủ). Tiền bằng đồng (số nguyên); 422 `period` sai |
| GET | `/api/paper/rules/preview` | Xem trước quy tắc chưa lưu: `?symbol&kind&value&side&vol_min&min_sessions&period`, như `/api/rules/preview` của Nắm giữ nhưng theo vị thế của tài khoản ảo (`?account=`). Thêm `held`, `as_of`, `cost` (giá vốn đang dùng), `close`, `near_pct`, `assumed_cost` (chưa giữ mã, loại theo giá vốn: tính như mua ở giá đóng cửa gần nhất); chưa giữ mà loại cần ngày mua thì chỉ có `note`. Không lưu; 422 loại không tính từ chuỗi giá, giá trị sai, mã chưa có dữ liệu |
| GET | `/api/paper/rules/{symbol}` | Quy tắc bán của mã trong tài khoản ảo (#85 bước 6): `rules[]` (như quy tắc ở Nắm giữ, có `met`, `near`, `threshold`), `exit`, `as_of`, `held` (đang giữ thì chấm từ phiên mua đầu, theo giá vốn ảo), `max`, `catalog` (chỉ loại tính từ chuỗi giá) |
| POST | `/api/paper/rules` | `{symbol, kind, value?, side?, vol_min?, min_sessions?, period?}` (201); 422 loại không tính từ chuỗi giá, giá trị sai, quá 10 quy tắc một mã; trùng hệt thì trả quy tắc cũ |
| DELETE | `/api/paper/rules/{id}` | 204; 404 không phải của mình |
| GET | `/api/paper/export/orders`, `/api/paper/export/fills` | CSV sổ lệnh, lệnh khớp của tài khoản ảo hiện tại (`dau-tu-gia-lap-so-lenh-<ngày>.csv`, `dau-tu-gia-lap-lenh-khop-<ngày>.csv`; [chi tiết](paper-trading.md#xuất-csv)) |
| GET | `/api/paper/chart/{symbol}` | Biểu đồ: `bars` (toàn bộ lịch sử như trang Cổ phiếu, `t, o, h, l, c, v`), `fills` của chính người dùng, `pending` (giá đặt lệnh chờ), `avg_cost`, `quote` (trần, sàn) |
| GET | `/api/paper/accounts` | Tài khoản giải đã tham gia (#86): `accounts[]` (`code`, `name`, `status`, `closed`, `start_day`, `end_day`, `capital` đồng). Mọi route `/api/paper*` nhận `?account=<mã giải>` để dùng tài khoản giải; 404 chưa tham gia, 409 đặt lại vốn hoặc lệnh ngoài thời gian giải ([chi tiết](contests.md#api)) |
| GET | `/api/contests` | Giải đấu (#86): `contests[]` (trạng thái, thời gian, số người, `joined`, `me`), `menu`, `profile`, `prizes`, `min_active_sessions`, `capital_vnd`, `late_join_sessions`, `freeze_sessions` (số cho hộp Hướng dẫn), `rules_version` |
| GET | `/api/contests/rules` | Thể lệ giải: `title`, `version`, `updated`, `body` |
| GET | `/api/contests/{code}` | Chi tiết giải: top 100 `rows` (hạng, biệt danh, ROI, số phiên có lệnh), `me`, `history` của mình; không có mã, lệnh, tổng tài sản |
| POST | `/api/contests/{code}/join`, `/leave` | Tham gia `{accept_rules: true, rules_version}` (409 thể lệ đã đổi); rời `{confirm: true}` |
| PUT | `/api/contests/profile` | Biệt danh `{nickname}`; 422 kèm lý do |
| GET, PUT | `/api/contests/avatar` | Nhân vật ở lễ trao giải (#86 bước 7b): `{avatar, profile, locked}`, lưu `{skin, hair, cloth, style, outfit, acc}`; 422 lựa chọn sai, 409 lễ đang diễn ra ([chi tiết](contests.md#nhân-vật)) |
| GET | `/api/contests/{code}/ceremony` | Trang lễ trao giải (#86 bước 7c, 7d): `{contest, ceremony, show, hall, avatar, profile, is_admin, speech, reactions}`; `show` là kịch bản hội trường (null khi lễ chưa diễn ra); chi tiết giải cũng có `ceremony`, `frozen` ([chi tiết](contests.md#hội-trường)) |
| POST | `/api/contests/{code}/ceremony/presence` | Tín hiệu đang xem, 5 giây một lần `{clap, reaction}` (icon cảm xúc) → `{ceremony, show, hall}`; 409 lễ không diễn ra |
| PUT | `/api/contests/{code}/ceremony/speech` | Lời phát biểu của 3 hạng đầu `{text}` trước giờ lễ, chờ admin duyệt ([chi tiết](contests.md#hội-trường)) |
| GET | `/api/contests/{code}/ceremony/audio/{key}.mp3`, `/api/contests/ceremony/music/{name}` | File thuyết minh của một câu, file nhạc lễ |
| PUT | `/api/contests/{code}/ceremony/rsvp` | Nhắc tôi `{on}`; 409 lễ chưa có lịch hoặc đã bắt đầu |
| POST | `/api/contests/{code}/share` | Tạo thẻ chia sẻ `{confirm: true}` (201): số liệu phiên mới nhất đã xếp hạng, kèm `views`, `signups`; `DELETE /api/contests/shares/{token}` thu hồi |
| GET | `/api/share/{token}` | Công khai (#86 bước 6, tiền tố `/api/share/` không cần đăng nhập): biệt danh, giải, ngày, ROI, hạng, số người, phân vị, số phiên; 404 đã thu hồi. `POST /api/share/{token}/open` đếm lượt mở |
| GET | `/api/forward-test` | Giả lập mua bán (#60, giao diện bỏ ở #85, API giữ): `rows` (nhãn `exit`, tín hiệu `signal`, lệnh chốt `sale`, `comparison`, kỷ luật bán `discipline`), `summary` (tổng giá vốn, lợi nhuận, so với giữ tiếp và với bán theo quy tắc, `discipline` của #62), `limit`, `rule_catalog`, `rule_sets`, `cost_pct` ([chi tiết](forward-test.md)); mọi người dùng, không cần gói |
| POST | `/api/forward-test` | Thêm vị thế giả định `{symbol, quantity, buy_price, buy_date, rules[], rule_set_id?}`; mỗi quy tắc có `kind`, `value`, `side`, `vol_min`, `min_sessions`, `period` như `/api/rules`; 409 `forward_full` |
| DELETE | `/api/forward-test/{id}` | Xóa vị thế giả định |
| POST | `/api/forward-test/{id}/sell` | Chốt lãi hoặc chốt lỗ thủ công `{side, sell_date?, sell_price?, note?}` (mặc định phiên mới nhất, giá đóng cửa; `note` là ghi chú lý do chốt của #66, tối đa 500 ký tự); 409 đã chốt. Hệ thống không tự bán |
| DELETE | `/api/forward-test/{id}/sell` | Bỏ lệnh chốt (ghi chú bỏ theo) |
| PUT | `/api/forward-test/{id}/note` | Sửa hoặc xóa ghi chú lý do chốt `{note}` (#66); 404 vị thế chưa chốt |
| GET | `/api/forward-test/export` | File CSV mọi vị thế giả định kèm ghi chú (#66, [định dạng](forward-test.md#xuất-csv)) |
| PUT, DELETE | `/api/portfolio/{symbol}` | Sửa `{quantity, cost, bought_on}` hoặc xóa một mã |
| GET | `/api/rules/preview?symbol=&kind=&value=` | Trạng thái của một quy tắc, không lưu; kèm `close` (giá đóng cửa phiên cuối), `near_pct` để hộp thêm quy tắc tính lại ngay khi đổi mức % |
| POST | `/api/portfolio/{symbol}/close` | Chốt lãi hoặc chốt lỗ (#61) `{side, sell_date?, sell_price?, quantity?, note?}` (`note`: ghi chú lý do chốt, #66; mặc định phiên mới nhất, giá đóng cửa, toàn bộ số lượng): bán toàn bộ thì mã rời danh mục, quy tắc và bộ quy tắc gắn với mã lưu kèm lệnh chốt; `quantity` nhỏ hơn số đang giữ là bán một phần (#63), mã ở lại với số còn lại. Trả `quantity`, `remaining`; 404 mã không có, 409 ngày bán trước ngày mua, 422 số lượng ngoài khoảng 1 tới số đang giữ |
| POST | `/api/portfolio/{symbol}/buy` | Mua thêm (#65) `{buy_date, quantity, price}`: cộng số lượng, giá vốn bình quân gia quyền, ngày mua đầu giữ nguyên. Trả lệnh mua (`quantity_before`, `cost_before`, `quantity_after`, `cost_after`); 404 mã không có, 422 ngày sau hôm nay hoặc trước ngày mua đầu |
| DELETE | `/api/portfolio/buys/{id}` | Bỏ lệnh mua thêm: số lượng, giá vốn về như trước lệnh; 409 nếu mã đã đổi sau lệnh (chốt, sửa, mua thêm), 404 không có |
| GET | `/api/portfolio/closed` | Lịch sử chốt: `rows`, `summary` cùng dạng `/api/forward-test` (so với giữ tiếp ở 5/20/60 phiên, hiện tại và với bán theo quy tắc; ghi chú ở `sale.note`), `cost_pct`, `as_of` |
| PUT | `/api/portfolio/closed/{id}/note` | Sửa hoặc xóa ghi chú lý do chốt `{note}` (#66); 404 không có |
| GET | `/api/portfolio/export/holdings`, `/api/portfolio/export/closed` | File CSV danh mục Nắm giữ, lịch sử chốt kèm ghi chú (#66, [định dạng](forward-test.md#xuất-csv)) |
| DELETE | `/api/portfolio/closed/{id}` | Bỏ lệnh chốt: mã trở lại danh mục cùng quy tắc và bộ quy tắc còn tồn tại; 409 nếu mã đang có trong danh mục hoặc đã đủ số mã của gói (`portfolio_full`). Lệnh bán một phần (#63): cộng lại số lượng vào mã đang giữ, giá vốn bình quân gia quyền; 409 nếu mã đã bán hết |
| PUT | `/api/portfolio/{symbol}/alerts` | Bật/tắt thông báo của một mã: `{enabled}` |
| GET | `/api/alerts/preview` | Nội dung sẽ gửi, số mã bật/tắt, `configured` (người gọi có kênh nhận chưa), `channels` |
| POST | `/api/alerts/send` | `{confirm: true}`: gửi tình trạng hiện tại tới các kênh của người gọi; 503 khi chưa có kênh ([hướng dẫn](alerts.md)) |
| GET, PUT | `/api/alerts/settings` | Cài đặt thông báo của người gọi: `telegram` (`can_link`, `linked`, `name`, `linked_at`, `enabled`, `via_env`), `email` (`address`, `available`, `enabled`, `smtp`), `near_enabled`, `forward_enabled` (#64), `fills` (#75: `enabled`, `since` lúc bật, `allowed` gói có `broker`, `connected` đã kết nối DNSE). PUT nhận `{telegram_enabled?, email_enabled?, near_enabled?, forward_enabled?, fills_enabled?}`; 422 khi bật email mà chưa có email đã xác minh hoặc chưa có SMTP, khi bật báo lệnh khớp mà chưa kết nối DNSE |
| POST | `/api/alerts/telegram/link` | `{confirm: true}`: trả `{url, expires_in}`, link mở bot kèm mã dùng một lần; 429 khi quá 5 lần trong 15 phút, 503 khi chưa có bot |
| POST | `/api/alerts/telegram/check` | Đọc tin mới của bot, hoàn tất liên kết đang chờ, trả cài đặt |
| DELETE | `/api/alerts/telegram` | Hủy liên kết, xóa chat ID, trả cài đặt |
| POST | `/api/rules` | `{symbol, kind, value}`; 409 nếu trùng, 404 nếu mã chưa có trong danh mục |
| PUT, DELETE | `/api/rules/{id}` | Sửa `{kind, value}` hoặc xóa một quy tắc |
| GET, POST | `/api/rule-sets` | Bộ quy tắc của người gọi (#38): `sets` (`id`, `name`, `symbols` đang gắn, `rules` kèm `label`), `limit`, `rule_limit`, `rule_catalog`, `symbols` trong danh mục. POST `{name}`; 409 nếu trùng tên hoặc đã đủ 10 bộ |
| PUT, DELETE | `/api/rule-sets/{id}` | Đổi tên `{name}` hoặc xóa bộ (gỡ khỏi mọi mã đang gắn); 404 nếu không phải bộ của người gọi |
| POST, PUT, DELETE | `/api/rule-sets/{id}/rules`, `/api/rule-sets/{id}/rules/{rule_id}` | Thêm, sửa, xóa quy tắc trong bộ, cùng thân với `/api/rules` (không có `symbol`); 409 nếu trùng hoặc đã đủ 10 quy tắc |
| GET | `/api/portfolio/{symbol}/rules` | Quy tắc bán của một mã cho form lệnh Bán (#77): `{symbol, held, as_of, rules, exit, exit_groups}` cùng dạng dòng của `/api/portfolio`, không có số lượng, giá vốn, lãi lỗ; mã không nắm giữ thì `held: false`, `rules: []` |
| PUT | `/api/portfolio/{symbol}/rule-sets` | Gắn bộ cho một mã `{set_ids}` (thay toàn bộ danh sách); 404 nếu mã chưa có trong danh mục hoặc có bộ không tồn tại |
| GET | `/api/scan`, `/api/scan/status`; POST `/api/scan`, `/api/scan/stop` | Lọc cổ phiếu: kết quả quét, chạy quét nền ([chi tiết](screener.md#api)) |
| GET, POST, PUT, DELETE | `/api/filters`, `/api/filters/{id}` | Bộ lọc đã lưu |
| GET | `/api/account` | Trang Tài khoản (#50): `enabled`, `login`, `email`, `role`, `status`, `verified_at`, `created`, `can_change_password` (false với admin trong `.env`), `sessions` (`count`, `current_expires`), số mã `holdings`, `watchlist`. Không có chuỗi băm hay token ([chi tiết](accounts.md#trang-tài-khoản)) |
| GET, PUT | `/api/account/settings` | Cài đặt cá nhân (#73): `{theme, themes}`, `theme` là `dark` (mặc định) \| `light` \| `system`. PUT `{theme}` lưu theo tài khoản (bảng `user_settings`, `wyckoff/user_settings.py`) và đặt cookie `wyckoff_theme` (httponly, 400 ngày); đăng nhập cũng đặt cookie này từ giá trị đã lưu. Giá trị khác: 422 |
| POST | `/api/auth/login/mfa`, `/api/auth/reauth` | Hai lớp (#78, [accounts.md](accounts.md#xác-thực-hai-lớp)). Bước hai `{code}` (mã 6 số hoặc mã khôi phục): 400 `mfa_code_invalid`, 401 `mfa_challenge_expired`, 429 sau 5 lần sai. Xác nhận lại `{code}` hoặc `{password}` trả `{reauth_until}`, có hiệu lực 10 phút; route nhạy cảm trả 403 `reauth_required` khi hết hạn |
| GET, POST | `/api/account/mfa`, `/api/account/mfa/setup`, `/enable`, `/recovery`, `/disable` | Trạng thái `{available, enabled, enabled_at, recovery_left, required, enforced}`; tạo khóa `{confirm: true}` trả `{secret, uri, qr_svg}`; bật `{code}` trả `recovery_codes` một lần; tạo lại mã và tắt `{confirm: true}`. Khi `WYCKOFF_MFA_ENFORCE=1`: 403 `mfa_setup_required` với admin chưa bật và với `/api/broker/*` |
| POST | `/api/account/password`, `/api/account/logout-others` | Đổi mật khẩu `{current, password}`: đăng xuất mọi phiên rồi cấp phiên mới cho thiết bị này; 400 `wrong_password`, 403 `admin_env_password`, 422 mật khẩu mới không hợp lệ, 429 sau 5 lần sai. Đăng xuất thiết bị khác `{confirm: true}` trả `{closed, sessions}` |
| POST | `/api/auth/signup`, `/api/auth/verify`, `/api/auth/resend`, `/api/auth/forgot`, `/api/auth/reset/info`, `/api/auth/reset`, `/api/auth/invite-request` | Xin mã mời (#59), đăng ký bằng email, xác minh, gửi lại link, quên và đặt lại mật khẩu. Không cần đăng nhập, có giới hạn tần suất; lỗi có mã trả `{detail, code}` ([chi tiết](accounts.md)). Chế độ mã mời (#98): xác minh, đặt lại trả `activation_required` khi còn bước nhập mã |
| GET, POST | `/api/auth/activate`, `/api/auth/activate/resend` | #98: trang `/kich-hoat`: email che bớt, đã đủ chỗ chưa; nhập mã mời tự gửi (đúng thì đăng nhập); gửi lại mã. Cookie `wyckoff_activate`, không cần đăng nhập ([chi tiết](accounts.md#kích-hoạt-bằng-mã-mời)) |
| GET | `/api/courses`, `/api/courses/{course_id}`, `/api/courses/{course_id}/{lesson_id}` | Khóa học: danh sách khóa; mục lục một khóa; slide và nguyên văn một bài ([chi tiết](course.md#api)). Bài khóa `co-ban` có thêm `practice: {tab, chart, symbols}` hoặc null: hình để thực hành bài trên trang Phân tích cơ bản ([financials.md](financials.md#nối-với-khóa-học)) |
| GET | `/api/courses/{course_id}/links` | Nhãn sự kiện, pha, loại cấu trúc trên dashboard -> bài học ([chi tiết](course.md#liên-kết-từ-dashboard)); nhóm `charts` của khóa `co-ban`: id thẻ trên trang Phân tích cơ bản -> bài ([financials.md](financials.md#nối-với-khóa-học)) |
| GET, PUT | `/api/courses/{course_id}/progress` | Tiến độ học của người dùng đang đăng nhập (`done`, `last`, `quiz`, `practice`); PUT `{lesson_id, slide, finished}` |
| POST | `/api/courses/{course_id}/progress/import` | Gộp tiến độ cũ ở `localStorage` của trình duyệt `{done, last}` |
| GET | `/api/courses/{course_id}/exercises`, `/api/courses/{course_id}/exercises/{exercise_id}` | Bài tập đánh dấu SC, Spring, SOS (bộ tích lũy) và BC, UTAD, SOW (bộ phân phối): danh sách đề kèm `sets`; một đề đã ẩn mã, ngày, đáp án ([chi tiết](course.md#bài-tập)) |
| POST | `/api/courses/{course_id}/exercises/{exercise_id}/attempts` | Nộp bài `{marks: [{i, kind}]}`: kết quả so với engine, mã và ngày của đoạn |
| GET | `/api/courses/{course_id}/chapters/{number}/quiz` | Kiểm tra cuối chương: câu hỏi và lựa chọn, không có đáp án và bài nguồn; kết quả lần trước ([chi tiết](course.md#kiểm-tra-cuối-chương)) |
| POST | `/api/courses/{course_id}/chapters/{number}/quiz/attempts` | Nộp `{answers}`: như quiz của bài, mỗi câu kèm bài nguồn để ôn lại |
| GET | `/api/courses/{course_id}/{lesson_id}/quiz` | Quiz của bài: câu hỏi và lựa chọn, không có đáp án; kết quả lần trước ([chi tiết](course.md#quiz)) |
| POST | `/api/courses/{course_id}/{lesson_id}/quiz/attempts` | Nộp quiz `{answers}`: số câu đúng, đáp án, giải thích, câu trích từ bài |
| GET | `/api/courses/co-ban/{lesson_id}/practice?ma=<mã>` | Tab Thực hành của bài khóa Cơ bản (#100 giai đoạn 3): 2–3 câu sinh từ báo cáo tài chính của mã, không có đáp án, kèm `key` và kết quả lần gần nhất; 404 bài không có thực hành hoặc mã chưa đủ số liệu ([financials.md](financials.md#thực-hành-trên-số-liệu-thật)) |
| POST | `/api/courses/co-ban/{lesson_id}/practice/attempts` | Nộp `{symbol, key, answers}`: chấm phía server, đáp án, ghi chú vì sao phương án đã chọn sai, cách tính; đạt từ 70% thì bài tính đã học; 409 khi số liệu vừa đổi |
| GET | `/api/courses/{course_id}/{lesson_id}/video.mp4`, `.vtt` | Video bài giảng và phụ đề; 404 khi chưa dựng hoặc lỗi thời ([chi tiết](course.md#video)) |
| GET | `/api/legal`, `/api/legal/{slug}` | Văn bản pháp lý (bản nháp). Không cần đăng nhập ([chi tiết](legal.md)) |
| GET, POST | `/api/legal/consent` | Văn bản còn phải đồng ý; ghi đồng ý `{confirm: true, versions}`. Chưa đồng ý bản hiện hành thì các route dữ liệu trả 403 `consent_required` |
| GET | `/api/billing` | Trang Gói dịch vụ: `user`, `gateway`, `sandbox`, `today`, `subscription`, `access`, `plans`, `free` (bản Miễn phí: `name`, `access`), `orders` ([chi tiết](subscription.md)) |
| GET | `/api/plans`, `/api/subscription` | Bảng giá kèm `per_day`, `savings_pct`, `badge`, `perks`, `new_end`, `access` (quyền của gói); gói hiện tại `{status, plan_name, start, end, days_left, total_days, access}` |
| – | Route cần gói | 403 `{detail, code: "plan_required", feature, chapter}` khi gói hiện tại chưa mở tính năng hoặc chương đó ([phân quyền](subscription.md#phân-quyền)) |
| GET, POST | `/api/orders` | Lịch sử đơn; tạo đơn `{plan_id, confirm: true}` → đơn kèm `qr`, `transfer_note`, `expires` |
| GET | `/api/orders/{id}` | Trạng thái đơn (`pending`, `paid`, `expired`, `canceled`, `failed`), trang hỏi lại mỗi 3 giây |
| POST | `/api/orders/{id}/cancel`, `/api/orders/{id}/simulate-paid` | Hủy đơn đang chờ; giả lập đã nhận tiền `{confirm: true}` (chỉ cổng giả lập và chỉ admin; `/api/billing` có `can_simulate`) |
| POST | `/api/payments/webhook` | Cổng thanh toán báo kết quả; chỉ nhận chữ ký hợp lệ (400 nếu sai). Không cần đăng nhập |
| GET | `/api/invoices/{id}` | Phiếu thu của đơn đã thanh toán |
| GET | `/api/quote/{symbol}` | Giá đóng cửa gần nhất: `{symbol, close, as_of}` |
| GET | `/api/explanation/{symbol}?tf=` | Diễn giải (LLM / cache / theo mẫu) theo schema prompt v4 |
| POST | `/api/ask` | `{symbol, timeframe, question, history?}` → `{answer, event_ids, source, model, errors, symbols, dropped_symbols, max_symbols, history_used, quota}`. `history`: tối đa 20 lượt `{question ≤ 500, answer ≤ 1.800 ký tự}`, chỉ 6 lượt cuối được dùng. `symbols`: mã đã dùng, mã của trang đứng đầu, tối đa 3; `event_ids` dạng `"HPG:ev_3"`. 422 `unknown_symbol` khi mã được nhắc không phân tích được (không gọi LLM, không tính lượt); 429 `ask_quota_exceeded` khi hết lượt ([llm-usage.md](llm-usage.md#hội-thoại-nhiều-lượt)) |
| GET | `/api/usage` | Hạn mức hỏi Agent của người đang đăng nhập: `{tier, unlimited, day, month}` |
| GET | `/api/admin`, `/api/admin/users/{login}` | Trang quản trị: tổng quan, người dùng, doanh thu, lượt dùng Agent, nhật ký; chi tiết một tài khoản. 403 `admin_required` với người không phải admin ([admin.md](admin.md#api)) |
| POST | `/api/admin/users/{login}/lock`, `/unlock`, `/grant` | Khóa (đăng xuất mọi phiên), mở khóa, gia hạn bằng tay `{plan_id, days?}`; đều cần `{confirm: true}` và ghi nhật ký |
| POST | `/api/admin/invite-requests/{id}/approve`, `/reject` | Duyệt (tạo mã gắn email, gửi email) hoặc từ chối yêu cầu mã mời (#59); cần `{confirm: true}`, ghi nhật ký |
| GET | `/api/admin/contests`, `/api/admin/contests/{code}`, `/orders?login=` | Trao thưởng giải đấu (#86 bước 7a): danh sách giải, bảng phiên cuối kèm giải và lý do không nhận, lệnh của một người (ghi nhật ký) |
| POST | `/api/admin/contests/{code}/disqualify`, `/prizes` | Loại, bỏ loại `{login, reason}` (người thắng chọn lại); trao thưởng (cộng gói `source=contest`, email); cần `{confirm: true}`, ghi nhật ký ([contests.md](contests.md#api)) |
| PUT, POST | `/api/admin/contests/{code}/ceremony`, `/ceremony/cancel`, `/ceremony/pause`, `/ceremony/resume`, `/ceremony/speech`, `/reveal` | Đặt, đổi, hủy lịch lễ (kèm nhạc); tạm dừng, chạy tiếp kịch bản (7d); duyệt, ẩn lời phát biểu; công bố bảng đang đóng băng (#86 bước 7c); cần `{confirm: true}`, ghi nhật ký ([contests.md](contests.md#lịch-lễ)) |

OpenAPI: `/api/docs`. Cấu hình qua biến môi trường `WYCKOFF_CONFIG`, `WYCKOFF_CACHE_DIR`, `WYCKOFF_OUT_DIR`, `WYCKOFF_DATABASE_URL` (Postgres, bắt buộc; [database.md](database.md)),
`WYCKOFF_MODEL`, `WYCKOFF_NO_LLM`, `WYCKOFF_NO_MARKET`, `WYCKOFF_TTL_S`, `WYCKOFF_DEFAULT_SYMBOL`; LLM cần `ANTHROPIC_API_KEY`. Biến đăng nhập ở mục dưới, biến gói đăng ký ở [subscription.md](subscription.md#cấu-hình).

Khi đã bật đăng nhập, mọi đường dẫn khác (gồm `/api/docs`) trả 401 `{detail}` nếu thiếu cookie phiên hợp lệ.

## Trang đăng nhập

**Logo Mamola (2/12/2026):** nhận diện mới theo file logo chính thức (mầm hai lá xanh ngọc bóng, chữ "Mam" xanh ngọc, "ola" trắng). Ảnh nền trong suốt tách từ logo gốc nằm ở `web/public/images/`: `logo-mamola.png` (cả logo, dùng nơi cần một ảnh), `logo-mamola-mark.png` (hình mầm), `logo-mamola-wordmark.png` và `logo-mamola-wordmark-light.png` (chữ với "ola" trắng cho giao diện Tối, "ola" tối cho giao diện Sáng); favicon là `web/app/icon.png`. `MamolaLogo` ghép hình mầm với chữ, CSS `.logo-word-*` trong `globals.css` chọn bản chữ theo `data-theme` (khung tài khoản luôn Tối); thẻ ảnh chia sẻ nhúng hình mầm. Email vẫn là chữ thuần (không ảnh ngoài); video khóa học dùng logo riêng ở `remotion/`.

Đường dẫn `/dang-nhap`. Mã nguồn `app/dang-nhap/page.tsx`, `components/auth/LoginForm.tsx`, `components/auth/LogoutButton.tsx`, `web/proxy.ts`; phía API ở `wyckoff/web/auth.py`. Cách đặt tài khoản: [deploy.md](deploy.md#đăng-nhập).

| Thành phần | Hành vi |
|---|---|
| Form | Ô Tên đăng nhập, ô Mật khẩu, nút Đăng nhập; không có menu trái và thanh mã. Sai thì hiện thông báo của API ngay dưới ô mật khẩu và xóa ô mật khẩu. Đúng thì tải lại toàn trang tới `?next=` (chỉ nhận đường dẫn trong trang) hoặc `/` |
| Điều hướng (`proxy.ts`) | Mỗi lần mở trang, hỏi `/api/auth/session`: chưa đăng nhập thì chuyển về `/dang-nhap?next=<trang đang mở>`; đã đăng nhập mà mở `/dang-nhap` thì chuyển về trang đích. API không phản hồi thì cho qua, trang tự báo lỗi kết nối. Đây chỉ là điều hướng, việc khóa dữ liệu do API làm |
| Phiên hết hạn giữa chừng | Lời gọi API nhận 401 thì `lib/api.ts` chuyển về `/dang-nhap` (cả ở server lẫn trình duyệt) |
| Đăng xuất | Nút cuối menu trái (màn hình rộng) hoặc cạnh logo (màn hình hẹp); chỉ hiện khi máy chủ bật đăng nhập. Xóa phiên rồi về `/dang-nhap` |
| Chuyển tiếp cookie | Trang server gọi thẳng FastAPI nên `lib/api.ts` đọc cookie của request và gửi kèm; trình duyệt gọi qua rewrite nên cookie tự đi theo |

Quy tắc phía API:

- Một tài khoản: `WYCKOFF_AUTH_USER` và `WYCKOFF_AUTH_PASSWORD_HASH` (chuỗi `scrypt:N:r:p:salt:hash`). Để trống cả hai thì không bật đăng nhập; đặt thiếu một trong hai hoặc chuỗi băm sai thì máy chủ không khởi động.
- `serve.py --host` khác `127.0.0.1` đặt `WYCKOFF_AUTH_REQUIRED=1`: chưa có tài khoản thì không khởi động.
- Phiên: token ngẫu nhiên, chỉ lưu bản băm SHA-256 trong bảng `sessions` của Postgres, hạn `WYCKOFF_AUTH_SESSION_DAYS` (mặc định 30). Đổi tên hoặc mật khẩu thì mọi phiên cũ hết hiệu lực.
- Cookie `wyckoff_session`: `HttpOnly`, `SameSite=Lax`, thêm `Secure` khi `WYCKOFF_AUTH_COOKIE_SECURE=1`.
- Sai 5 lần liên tiếp thì khóa đăng nhập 60 giây (đếm trong bộ nhớ, đặt lại khi khởi động lại). Đây chưa phải giới hạn tần suất chung (roadmap #23).

**Sau đăng nhập và menu mặc định (30/11/2026):** không có `?next=` hợp lệ thì `safeNext` (`web/lib/market.ts`) đưa vào Đầu tư giả lập, tab Bảng giá, thay cho trang Hôm nay. Dock menu trái mặc định thu gọn khi người dùng chưa chọn; lựa chọn (kể cả mở rộng) lưu ở `localStorage` khóa `wyckoff_dock` (`web/lib/dock.ts`). Người từng chọn mở rộng trước ngày này (khi đó chưa lưu khóa) sẽ thấy thu gọn một lần, mở lại bằng nút cạnh logo.

## Trang Hôm nay

Đường dẫn `/` (trước đây chuyển hướng sang mã mặc định; mã mặc định vẫn mở qua `/co-phieu`). Mã nguồn `app/(hom-nay)/` (route group để `loading.tsx`, `error.tsx` chỉ áp cho trang này), `components/today/TodayView.tsx`, logic chọn và so sánh ở `lib/today.ts`. Không có endpoint mới: trang gọi song song `/api/market`, `/api/portfolio`, `/api/watchlist`, `/api/scan` (phiên mới nhất và phiên quét liền trước), `/api/filters`, `/api/paper` (tài khoản tập luyện), `/api/contests`, `/api/courses` (khóa đầu tiên, dàn bài và tiến độ). Mỗi khối tự báo lỗi nếu API của nó lỗi, các khối khác vẫn hiện.

Bố cục (28/11/2026): hàng chào (lời chào theo giờ Việt Nam, một dòng VN-Index; bên phải pill "Dữ liệu đến", nút Bảng giá, Đặt lệnh; `Header` chung trả `null` ở `/`), rồi hai cột từ 1080px, mỗi cột ba thẻ, thẻ cuối mỗi cột giãn (`wide:flex-1`) để hai cột cao bằng nhau. Màn hẹp một cột theo thứ tự cột trái rồi cột phải.

| Cột | Thẻ | Nội dung | Trạng thái trống |
|---|---|---|---|
| Trái | Thị trường · VN-Index | Điểm chỉ số, thay đổi phiên, nhãn xu hướng kèm ngày bắt đầu, sparkline đóng cửa 20 phiên kèm SMA50 nét đứt (cùng thang), lợi suất 20/60/120 phiên, mức giảm so với đỉnh 250 phiên, mốc SMA gần nhất làm hết xu hướng | Chưa đủ lịch sử: "Chưa đủ dữ liệu"; chỉ số tắt: thông báo lỗi trong khối |
| Trái | Tài sản & danh mục giả lập | NAV, lãi/lỗ trong phiên, tiền khả dụng (`fmtMoney`, `fmtPnl`); tối đa 6 mã đang giữ: khối lượng, giá (`fmtBoardPrice`, màu `price_state`), lãi/lỗ trong phiên. Bấm dòng mở `/dau-tu-gia-lap?ma=<mã>` | Chưa giữ mã nào |
| Trái | Quy tắc bán & bảo vệ vị thế | Hai mục tách theo nguồn, mục không giữ mã nào thì ẩn: Danh mục thật (Nắm giữ) và Đầu tư giả lập. Trong mỗi mục mỗi mã một dòng: đạt hoặc gần đạt (Nắm giữ như tin Telegram, Giả lập nhãn Chốt lỗ / Chốt lãi / Gần đạt), hoặc chưa có quy tắc kèm nút + Thiết lập (Giả lập mở `/dau-tu-gia-lap?ma=<mã>&quy-tac=1`, hộp thêm quy tắc mở sẵn; Nắm giữ mở `/danh-muc`); mã đã có quy tắc mà chưa đạt chỉ đếm số | Chưa giữ mã nào |
| Phải | Biến động danh mục & theo dõi | `changes` của mã ở Nắm giữ và Theo dõi (đổi giai đoạn, pha xếp trước cắt mức giá), tối đa 6 mã; 5 mã theo dõi biến động giá phiên cuối lớn nhất theo trị tuyệt đối (chỉ mô tả) | Chưa có mã; không có thay đổi |
| Phải | Mã mới khớp bộ lọc Wyckoff | Một bảng thống nhất: nhóm giai đoạn Accumulation (gồm Re-accumulation), Markup rồi các bộ lọc đã lưu (lọc bằng `matches()`, tên mở `/loc-co-phieu?bo-loc=<id>`), mỗi dòng số mã và số mã mới vào so với phiên quét trước. Dưới bảng một danh sách chip mã mới gộp từ mọi dòng, mỗi mã một lần, nhãn nhỏ là nhóm đầu tiên (+N), đủ tên ở tooltip (tối đa 12 chip) | Chưa có lượt quét; mới có một phiên quét; chưa lưu bộ lọc |
| Phải | Giải đấu & khóa học | Giải đang tham gia (hạng, ROI, số phiên), không có thì giải sắp mở (đếm ngày tới ngày bắt đầu) hoặc đang diễn ra; nút Vào giải đấu. Bài dang dở (bài mở gần nhất chưa xong, hoặc bài chưa xong kế tiếp), thanh tiến độ slide, nút Học tiếp | Ẩn phần giải khi `menu` false; chưa có giải; đã học hết |

Lượt quét cũ hơn phiên giá mới nhất của thị trường hoặc danh mục thì khối bộ lọc có dòng nhắc quét lại. Trang chỉ mô tả, không xếp hạng và không khuyến nghị mua bán; dữ liệu danh mục vẫn chỉ đọc từ API cục bộ.

## Trang thị trường

Đường dẫn `/thi-truong`, mã nguồn `app/thi-truong/` và `components/market/`, số liệu từ `market_overview` (`wyckoff/market.py`). Trang không có ô nhập mã; muốn phân tích một mã thì vào menu Phân tích cổ phiếu.

| Khối | Nội dung | Ghi chú |
|---|---|---|
| Tóm tắt | Điểm chỉ số, thay đổi phiên, nhãn xu hướng, ngày bắt đầu và số phiên | Thiếu lịch sử: "Chưa đủ dữ liệu", ẩn hai thẻ điều kiện |
| Bốn ô số | Lợi suất 20/60/120 phiên; giảm so với đỉnh 250 phiên | Đỉnh tính theo `high`, cùng định nghĩa với bối cảnh thị trường ở trang cổ phiếu |
| Biểu đồ | Nến, EMA9 và EMA21 (chỉ để vẽ, không thuộc quy tắc xu hướng), SMA50, SMA200, dấu đỉnh, khối lượng (xanh/đỏ theo nến) kèm TB20, dải xu hướng dưới cùng (`stage_segments`; dải Accumulation từ SC tới LPS đầu tiên, Distribution từ BC tới LPSY đầu tiên, `docs/stage-definitions.md`). Sự kiện SOS, SOW trong range ghi nhãn "SOS nội bộ", "SOW nội bộ" | Mặc định 1N, 6T khi vùng vẽ hẹp hơn 560px; không có logo nổi vì che dải xu hướng, ghi công TradingView bằng dòng chữ có link |
| Thẻ điều kiện | Giảm: "Vì sao là xu hướng giảm" và "Điều kiện đảo chiều tăng" kèm khoảng cách và mốc gần nhất. Tăng: đối xứng. Đi ngang: điều kiện của cả hai chiều | Đây là quy tắc đặt nhãn của `market_regime`, trang ghi rõ chưa phải tín hiệu đã kiểm định |

Chưa đưa pha Wyckoff của chỉ số vào trang vì ngưỡng detector chưa hiệu chỉnh cho chỉ số. `WYCKOFF_NO_MARKET` hoặc `market.enabled: false`: API trả 404, trang hiện thông báo lỗi.

### Vĩ mô (#83)

Tab trong `/thi-truong` (`app/thi-truong/layout.tsx`, `components/macro/MarketTabs.tsx`): **VN-Index** (`/thi-truong`), **Vĩ mô Việt Nam** (`/thi-truong/vi-mo`), **Thế giới** (`/thi-truong/the-gioi`). Menu Thị trường sáng ở cả ba trang. Mã nguồn `components/macro/`, định dạng ở `lib/macro.ts`, số liệu từ `wyckoff/macro_view.py` ([macro.md](macro.md#giao-diện)). Mọi người dùng đã đăng nhập, không phân gói.

| Khối | Nội dung | Ghi chú |
|---|---|---|
| Tóm tắt kỳ này | Thẻ đầu trang: tiêu đề "Tóm tắt kỳ này", và "Cập nhật dd/mm/yyyy" (không còn nhãn LLM, dòng "Mọi con số đã kiểm tra" và dòng miễn trừ). Bốn ý của `summary.points` thành bốn ô nền `raised`, lưới `grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3`: đầu mỗi ô là nhãn sắc thái (Tích cực `text-pos`, Thận trọng `text-ref`, Ổn định `text-macro`, Sự kiện hoặc Số liệu của bản theo mẫu màu trung tính, luôn có chữ) và tên nhóm, dưới là lời giải thích; số, ngày, kỳ tô `text-fg` đậm hơn. Bản cũ chưa có `points` thì hiện `summary.sentences` từng dòng. Chân thẻ: nhóm chip "Xem biểu đồ:" theo `summary.indicators` (bấm thì chọn thẻ và cuộn tới biểu đồ), luôn có chip Lãi suất tái cấp vốn (Việt Nam) hoặc Lãi suất Fed (Thế giới) ở đầu dãy | Không có `summary` thì không hiện. Chip chỉ gồm chỉ số đang có thẻ. Viết theo thẻ mặc định, không theo bố cục riêng ([macro.md](macro.md#tóm-tắt-kỳ-này)) |
| Thẻ chỉ số | Tên, kỳ, giá trị, thay đổi so với kỳ trước, đường diễn biến 24 kỳ, mô tả ("Cao nhất 24 tháng, tăng 5 tháng liên tiếp"), nguồn và ngày công bố ("khoảng" khi là ước tính). Là nút `aria-pressed`, bấm để chọn chỉ số cho biểu đồ | "triệu USD" hiển thị thành tỷ USD; thay đổi của chỉ số % ghi "điểm %". Mặc định chọn chỉ số đầu tiên có từ hai kỳ. Chỉ số giữ mức (`step`, lãi suất tái cấp vốn): đầu thẻ ghi "Hiện hành", dòng dưới giá trị "Áp dụng từ dd/mm/yyyy", mô tả "Giữ nguyên N tháng", biểu đồ bậc thang |
| Tùy chỉnh | Nút **Tùy chỉnh** cạnh tiêu đề "Chỉ số chính". Khi sửa: mỗi thẻ có thanh `role=group` "Sửa thẻ …" với số thứ tự, nút ← → (đổi chỗ) và × (bỏ, tắt khi chỉ còn một thẻ); ô viền đứt **Thêm thẻ** cuối lưới mở danh sách chỉ số chưa có (tên, mô tả); nút **Khôi phục mặc định** (tắt khi đang là mặc định) và **Xong**. Mỗi thao tác gọi `PUT /api/macro/layout` rồi vẽ lại theo kết quả | Thẻ thứ 9 trở đi xuống hàng mới. Lỗi lưu hiện dòng `role=alert` |
| Biểu đồ | Đường theo tháng (theo quý với GDP), cột theo năm; năm chưa đủ kỳ trong khoảng tô `macro-dim`. Khoảng: 12 tháng, 3, 5 (mặc định), 10 năm, Tất cả, hoặc ô Từ / đến (`input type=month`) | Theo năm, nút khoảng bắt đầu từ tháng 1 để năm đầu đủ kỳ |
| Bốn ô số | Kỳ cuối, cao nhất, thấp nhất (kèm kỳ), thay đổi trong khoảng | Theo năm chỉ tính năm đủ kỳ, có ghi chú dưới biểu đồ |
| Lịch công bố | Thẻ cuối trang (`role=region` "Lịch công bố"): hai cột từ breakpoint `wide`, **Sắp công bố (60 ngày tới)** và **Vừa công bố (30 ngày qua)**. Mỗi dòng: ngày (kèm "còn N ngày" ở phần sắp tới), tên và kỳ, ghi chú, nguồn và "Lịch chính thức" / "Dự kiến khoảng"; phần vừa công bố thêm số và thay đổi bên phải, hoặc nhãn tròn "Chưa có số" / "Đã họp". Chân thẻ: dòng miễn trừ không có số dự báo | Dòng có thẻ (đang có số) trên trang là nút: chọn thẻ và cuộn tới biểu đồ. Hiện cả khi chưa có số liệu vĩ mô (họp FOMC) ([macro.md](macro.md#lịch-công-bố)) |

Màu trung tính: token `macro`, `macro-dim` cho đường, cột, viền thẻ đang chọn; không tô xanh đỏ theo chiều tăng giảm. Chưa có số liệu thì trang hiện hướng dẫn chạy `scripts/sync_macro.py --backfill`.

## Danh mục nắm giữ

Đường dẫn `/danh-muc`, mã nguồn `app/danh-muc/` và `components/portfolio/`, logic và lưu trữ ở `wyckoff/portfolio.py`. Dữ liệu nằm trong Postgres theo từng tài khoản ([database.md](database.md), [accounts.md](accounts.md)) và không gửi cho LLM. Mỗi mã một dòng với giá vốn trung bình.

| Khối | Nội dung | Ghi chú |
|---|---|---|
| Tổng quan | Giá trị, tổng vốn, lãi/lỗ tạm tính, thay đổi trong phiên | Mã không tải được dữ liệu không tính vào tổng, có cảnh báo trên đầu trang |
| Bảng (thẻ khi ≤ 640px) | SL, giá vốn, giá, % trong phiên, lãi/lỗ, giai đoạn, pha, mức gần nhất ở dưới và trên giá, ô Quy tắc | Mặc định mã có quy tắc vừa đạt trước, rồi theo giá trị; bấm tiêu đề Mã, Giá, Lãi/lỗ để đổi cách xếp |
| Mức gần nhất | Ưu tiên mức vô hiệu, xác nhận; không có thì dùng hỗ trợ, kháng cự | Vô hiệu nằm trên giá: "đã thủng". Hỗ trợ nằm trên giá: "của range cũ" |
| Thẻ Đang giữ, Đã chốt | Đang giữ: các khối trên. Đã chốt (#61): lịch sử chốt lãi, chốt lỗ như thẻ Đã chốt của [Giả lập mua bán](forward-test.md) (tổng lợi nhuận sau chi phí, khối Kỷ luật bán của #62, so với giữ tiếp và với bán theo quy tắc, lọc theo mã, quy tắc, sắp xếp, nút Bỏ lệnh chốt; dòng "Ghi chú: …" với nút Sửa ghi chú, #66). Hàng nút cạnh tiêu đề trang: chuông Cài đặt thông báo, Gửi thông báo, Xuất CSV (`ExportLink`, tải danh mục hay lịch sử chốt theo thẻ đang xem), Thêm mã; cùng cao 44px, mỗi nút có icon trước chữ (`components/ui/Icons.tsx`), màn hẹp các nút viền chỉ còn icon, Thêm mã chiếm phần còn lại | Lọc, sắp xếp nhớ ở trình duyệt. CSV tải qua link `/api/portfolio/export/*` ([định dạng](forward-test.md#xuất-csv)) |
| Chốt lãi, Chốt lỗ (#61) | Hai nút có icon mũi tên lên, xuống cạnh ô Quy tắc của từng mã (trong bảng và thẻ mã trên điện thoại); bấm thì mở hộp thoại số lượng bán (nút Một nửa, Toàn bộ; dòng "Còn lại sau khi bán"), ngày bán, giá bán, ô "Ghi chú lý do chốt (không bắt buộc)" có bộ đếm 500 ký tự (#66) | Bán toàn bộ thì mã rời Nắm giữ và thôi cảnh báo; bán một phần (#63) thì mã ở lại với số còn lại, thẻ lệnh chốt có nhãn "Một phần 1.000/2.000 cp". Chỉ quy tắc theo giá so được với bán theo quy tắc |
| Đồng bộ DNSE (#19) | Nút Đồng bộ DNSE (icon hai mũi tên vòng) trong hàng nút và ở màn hình chưa có mã; hộp thoại `BrokerSyncDialog` (`components/portfolio/BrokerSync.tsx`): dòng tiền mặt, rút được, nợ; bảng Mã, Trên DNSE, Trong Nắm giữ, Việc (Thêm mới, Cập nhật, Đã khớp, Không có trên DNSE) với ô chọn cho Thêm mới, Cập nhật và Không có trên DNSE khi khớp được lệnh bán (mặc định chọn, trừ Cập nhật chỉ lệch giá vốn); dưới cột Việc là "Theo lịch sử lệnh" kèm từng lệnh Mua thêm, Chốt lãi, Chốt lỗ (số lượng, giá, ngày) và giá vốn sau khi ghi nếu lệch DNSE, hoặc "Sửa thẳng số lượng, giá vốn" (#69); dòng báo khi lịch sử lệnh thiếu hay không đọc được; nút Lấy lại, Hủy, "Đồng bộ N mã"; xong thì hiện kết quả từng mã và tải lại trang | Chưa kết nối thì có link sang `/tai-khoan/ket-noi`; không có gói thì thẻ Cần gói dịch vụ. Cập nhật giữ ngày mua; mã chỉ rời Nắm giữ qua lệnh Chốt khớp từ lịch sử lệnh ([chi tiết](broker-dnse.md#đồng-bộ-vào-nắm-giữ)) |
| Mua thêm (#65) | Nút ⋯ cuối dòng (bảng và thẻ điện thoại) mở menu "Sửa hoặc xóa" / "Mua thêm" (`RowMenu`, popover của trình duyệt nên không bị khung cuộn của bảng cắt; mã lỗi dữ liệu chỉ có Sửa hoặc xóa); hộp thoại ngày mua, số lượng, giá mua, dòng "Sau lệnh: … cp, giá vốn …" (`components/portfolio/BuyMore.tsx`). Khối "Lệnh mua thêm của HPG" dưới khối quy tắc bán, lệnh mới nhất có nút Bỏ lệnh | Giá vốn bình quân gia quyền, ngày mua đầu giữ nguyên nên quy tắc theo thời gian nắm giữ không đặt lại ([chi tiết](forward-test.md#mua-thêm)) |
| Form (`<dialog>`) | Mã, số lượng, giá vốn, ngày mua; xem trước tổng vốn và giá gần nhất | Nhận "2.000" và "22,40". Mã không có dữ liệu thì không lưu. Sửa không đổi được mã. Xóa có bước xác nhận |

Lãi/lỗ chưa tính phí và thuế. Trang chỉ mô tả, không gợi ý mua bán; mức vô hiệu chưa phải tín hiệu bán đã kiểm chứng.

API vẫn trả `changes` của từng mã (giai đoạn, pha đổi; giá đóng cửa vừa cắt qua một mức) dù trang không còn hiện, để #17 và #6 dùng lại.

## Quy tắc bán

Nằm trên trang `/danh-muc`, logic ở `wyckoff/portfolio.py`, giao diện ở `components/portfolio/RulesPanel.tsx` và `RuleDialog.tsx`. Hệ thống chỉ báo đạt hay chưa kèm con số, không khuyến nghị mua bán.

| Nhóm | Quy tắc | Đạt khi |
|---|---|---|
| Theo giá vốn | Lỗ quá X%, lãi đạt X% | Đóng cửa ≤ giá vốn × (1 − X%), hoặc ≥ giá vốn × (1 + X%) |
| Theo giá vốn | Lãi dưới X% (#38) | Đóng cửa < giá vốn × (1 + X%), tính cả khi đang lỗ; X nhận 0 và số âm. Đặt cùng "Nắm giữ đủ N phiên" để dừng theo thời gian |
| Theo đỉnh và thời gian nắm giữ | Giảm X% từ đỉnh kể từ lúc mua (#38) | Đóng cửa ≤ đóng cửa cao nhất từ ngày mua × (1 − X%). Đỉnh tính đến từng phiên nên "đạt từ" đúng với đỉnh lúc đó; ghi đỉnh và ngày đỉnh |
| Theo đỉnh và thời gian nắm giữ | Nắm giữ đủ N phiên (#38) | Số phiên từ ngày mua ≥ N. Gần đạt: còn không quá 3 phiên (`HOLD_NEAR_SESSIONS`). Hiện "18/20 phiên", đạt rồi thì "đã nắm giữ 21 phiên" |
| Theo mức giá | Đóng cửa dưới mức tự nhập | Đóng cửa < mức đó |
| Theo đường trung bình | Đóng cửa dưới SMA50, SMA200, EMA9, EMA21, hoặc SMA chu kỳ tự chọn (`below_sma_n`, 2 đến 250 phiên, ví dụ SMA9), kèm mức % (mặc định 0) | Đóng cửa < đường cùng phiên × (1 + %). 0%: chỉ cần dưới đường; -4%: dưới đường 4%. API chỉ nhận 0 hoặc số âm; hộp thêm quy tắc cho nhập số dương (4 là dưới đường 4%, gõ -4 cũng hiểu là 4) rồi gửi số âm (27/11/2026) |
| Theo cấu trúc Wyckoff | Đóng cửa dưới mức vô hiệu | Đóng cửa < mức vô hiệu cao nhất của phiên cuối |
| Theo cấu trúc Wyckoff | Đóng cửa dưới hỗ trợ của trading range (#38) | Đóng cửa < hỗ trợ của range hiện tại (`phase.support`); không có range thì ghi chú |
| Theo cấu trúc Wyckoff | Giai đoạn là Distribution, Markdown | Đoạn cuối của dải giai đoạn đã xác nhận; "tiềm năng" và "đang hình thành" chưa tính |
| Theo khối lượng và khoảng trống giá | Phiên giảm có khối lượng từ X lần trung bình (#38) | Trong 5 phiên gần nhất (`VOLUME_WINDOW`, không trước ngày mua) có phiên đóng cửa giảm với `vr` ≥ X. Quá 5 phiên thì về Chưa đạt; không có gần đạt |
| Theo khối lượng và khoảng trống giá | Phiên khối lượng lớn nhất từ lúc mua là phiên giảm (#38) | Phiên có khối lượng lớn nhất từ ngày mua đóng cửa thấp hơn phiên trước. Chỉ xét khi đã nắm giữ từ 10 phiên (`MAX_VOLUME_MIN_HELD`) |
| Theo khối lượng và khoảng trống giá | Đóng cửa dưới đáy phiên giảm có khối lượng lớn nhất (#38) | Đóng cửa < giá thấp nhất của phiên giảm có khối lượng lớn nhất từ ngày mua, xét các phiên sau phiên đó |
| Theo khối lượng và khoảng trống giá | Khoảng trống kiệt sức sau đợt tăng X% (#38) | Gap tăng (đáy phiên > đỉnh phiên trước) có khối lượng từ 1,5 lần trung bình, sau khi đóng cửa tăng ≥ X% so với đáy đóng cửa 20 phiên trước gap, rồi đóng cửa dưới đỉnh phiên trước gap trong 5 phiên. Gap chưa lấp: gần đạt khi giá cách mép gap ≤ 2%; quá 5 phiên chưa lấp thì bỏ. Mô tả theo mẫu hình, chưa được kiểm định |
| Theo thị trường | RS yếu so với chỉ số (#38) | RS (giá / chỉ số) dưới SMA50 của RS và RS 60 phiên giảm quá X% (mặc định 0: chỉ cần giảm). Gần đạt: RS đã dưới đường hoặc cách đường ≤ 2%. Chuỗi RS (`bars[].rs`, `rs_sma`) chỉ nằm trong view model, không vào payload LLM; tắt bối cảnh thị trường thì ghi chú "Chưa có dữ liệu RS" |
| Điều kiện thêm (#38) | Khối lượng phiên xuống dưới từ x lần, nằm dưới ít nhất N phiên | Cho mọi quy tắc "đóng cửa dưới một mức" (mức tự nhập, đường trung bình, mức vô hiệu, hỗ trợ, đáy phiên khối lượng lớn). Khối lượng xét ở phiên đầu tiên thực sự xuống dưới mức (kể cả trước ngày mua); đạt khi đã dưới mức liên tục N phiên, "đạt từ" là phiên thứ N. Dưới mức mà chưa đủ N phiên: gần đạt. Khối lượng không đủ: chưa đạt cho tới khi giá lên lại rồi xuống lần nữa |

| Thành phần | Hành vi |
|---|---|
| Ô Quy tắc trong bảng | Nút bấm: "1/3 đạt", "vừa đạt 1" hoặc "Chưa đặt". Chọn mã nào thì khối dưới hiện quy tắc của mã đó; mặc định mã đầu tiên, không nhớ qua lần tải lại |
| Khối quy tắc | Tách hai nhóm Chốt lãi, Chốt lỗ. Mỗi nhóm xếp vừa đạt, đã đạt, gần đạt, rồi chưa đạt theo độ gần ngưỡng. Điện thoại: mở ngay trong thẻ của mã đang chọn |
| Chốt lãi / chốt lỗ | Người dùng chọn cho từng quy tắc. "Lãi đạt" luôn là chốt lãi, "Lỗ quá" luôn là chốt lỗ; loại khác mặc định chốt lỗ |
| Đủ điều kiện chốt | Khi đạt toàn bộ quy tắc trong nhóm, hoặc khi một quy tắc "Đạt là đủ" đạt (chỉ tác dụng trong nhóm của nó). Chốt lãi xanh (`--pos`), chốt lỗ đỏ (`--neg`): dấu tích, nhãn đặc màu, dòng tô nền nhạt. Luôn có chữ, không chỉ dựa vào màu |
| Quy tắc đạt khi nhóm chưa đủ | Nhãn viền trung tính "Đạt" hoặc "Vừa đạt", không tô màu chốt |
| Gần đạt | Từng quy tắc: giá còn cách ngưỡng không quá 2% (`NEAR_RULE_PCT`), hoặc giai đoạn đang "tiềm năng": tam giác cảnh báo hổ phách, tô nền dòng. Cả nhóm "gần đủ": chưa đủ, nhưng mọi quy tắc còn lại đều gần đạt, hoặc có một quy tắc "Đạt là đủ" gần đạt |
| Bảng các mã | Dòng tô theo mức cần chú ý nhất (đủ chốt lỗ, đủ chốt lãi, gần đủ), có biểu tượng cạnh mã và nhãn "Chốt lỗ", "Chốt lãi", "Gần chốt lỗ", "Gần chốt lãi". Thứ tự: vừa đủ, đã đủ, gần đủ, còn lại |
| "Đạt từ" | Phiên đầu của chuỗi đạt liên tục đến nay, không sớm hơn ngày mua. Mức vô hiệu tính theo mức của phiên cuối vì không lưu mức của các phiên trước |
| "Vừa đạt" | Quy tắc giá: chuỗi đạt dài 1 phiên. Quy tắc giai đoạn: phiên trước chưa đạt. Không lưu lịch sử; giá quay lại thì về "Chưa đạt" |
| Chi tiết (#38) | `detail`: con số kèm theo viết thành câu (đỉnh, số phiên, khối lượng, RS, số phiên nằm dưới), hiện dưới tên quy tắc và trong tin cảnh báo. `now_type` thêm `sessions` (số phiên) và `ratio` (lần khối lượng trung bình) |
| Bộ quy tắc (#38) | Trang `/danh-muc/bo-quy-tac` (tab thứ ba cạnh Nắm giữ, Theo dõi; `components/portfolio/RuleSetsView.tsx`): tạo bộ có tên, đổi tên, xóa (bước xác nhận ghi các mã đang gắn), thêm và sửa quy tắc trong bộ bằng cùng form, xem trước trên một mã trong danh mục. Tối đa 10 bộ, mỗi bộ 10 quy tắc. Ở trang Nắm giữ, nút "Gắn bộ quy tắc" chọn nhiều bộ cho một mã (`AttachSetsDialog.tsx`). Mỗi bộ là một nhóm riêng: khối quy tắc hiện "Quy tắc riêng" rồi từng bộ với tiêu đề "Bộ: tên · 1/2 đạt" và link sửa bộ. Một phía đủ điều kiện khi nhóm quy tắc riêng hoặc một bộ bất kỳ đủ; "vừa đủ" khi mọi nhóm đang đủ đều vừa đủ. Quy tắc của nhóm làm phía đó đủ có `in_ready`; mỗi quy tắc có `set_id`, `set_name`, `key`; mỗi dòng có `exit_groups`. Bảng `user_rule_sets`, `user_rule_set_items`, `user_symbol_rule_sets` (bước 9 của `portfolio.py`); xóa mã khỏi danh mục thì gỡ bộ khỏi mã, bộ vẫn còn |
| Form | Chọn mã, loại, giá trị, xem trước qua `/api/rules/preview` trước khi lưu. Sửa không đổi được mã; xóa có bước xác nhận; xóa một mã thì xóa luôn quy tắc của mã đó. Loại có `below_options` hiện thêm hai ô "Khối lượng từ (lần TB)" (tính ở phiên đầu tiên xuống dưới mức, trống là không xét) và "Nằm dưới ít nhất (phiên)" (mặc định 1), gửi kèm `vol_min`, `min_sessions`. Cùng mã, cùng loại, cùng giá trị chỉ đặt được một quy tắc, đổi điều kiện thêm thì sửa quy tắc đó |

## Mở tài khoản thật (#87)

Mã nguồn `components/referral/` (`OpenRealAccountModal.tsx`, `RealAccountEntry.tsx`), danh sách đối tác dùng chung ở `lib/referral.ts` (gọi `/api/partners` một lần mỗi lần tải trang). Thiết kế: [referral.md](referral.md#giao-diện).

| Chỗ mở hộp | Hình thức |
|---|---|
| Đáy menu trái, trên thẻ tài khoản (từ 1280px) | Thẻ "Mở tài khoản thật · Tại công ty chứng khoán"; dock thu gọn thì nút icon `BadgeCheck` kèm nhãn nổi |
| Hàng đầu trang Đầu tư giả lập: từ 1024px ở mép phải cùng (bên phải ô chọn tài khoản); dưới 1024px nhóm nút chiếm trọn một dòng và link có dòng riêng trên cùng. Nút Đặt lại vốn và ô chọn tài khoản vẽ sau ở client nên chỉ mọc thêm về bên trái hoặc bên dưới, không đẩy link | Link chữ "Mở tài khoản thật ↗", hiện ở mọi tab kể cả Bảng giá |
| Dòng cuối trang Đầu tư giả lập | "Sẵn sàng giao dịch bằng tiền thật? Chuyển sang tài khoản thật ↗" |
| Banner dưới hàng đầu trang Đầu tư giả lập (`PaperRealAccountBanner`) | Khi `banner` của `/api/partners`: cờ `Flag`, "Bạn đã có 20 lệnh khớp ở tài khoản tập luyện…", nút Xem (mở hộp) và × (gọi `/api/partners/banner/dismiss`, ẩn ngay). Dữ liệu tải ở server nên không đẩy layout |

Không hiện với người chơi thử (#88), khi admin tắt link giới thiệu (`config/partners.yaml`) hoặc khi người dùng đã kết nối DNSE. Hộp **Chuyển sang tài khoản thật** là `<dialog>` theo thiết kế gốc của #87 (28/11/2026):

- Hai cột từ 768px (2 : 3): **Đã có tài khoản chứng khoán** (lời giải thích, nút viền Kết nối DNSE tới `/tai-khoan/ket-noi`, "Hiện chỉ hỗ trợ DNSE.") và **Chọn công ty chứng khoán** (mỗi đối tác một thẻ con `rounded-xl border-line bg-bg/60 p-3.5`, cách nhau `gap-3`, rê chuột viền `pos/40` nền `raised/60`; biểu tượng `size-10 rounded-xl` là chữ cái đầu của mã vẽ bằng nét SVG (`PartnerMark`, không phải logo chính thức) màu theo `brand` trong `config/partners.yaml` (DNSE nền xanh đậm chữ D xanh ngọc, VPS nền đỏ chữ V trắng; không có `brand` thì nền `fg/5` viền `line-strong`); tên ngắn một dòng, tên pháp lý `legal_name` trong tooltip; nhãn "Đồng bộ danh mục được" nếu `syncs`, mô tả một dòng trung lập không lặp tên (`config/partners.yaml`), nút "Mở tài khoản ↗" nền `pos/15` viền `pos/40` chữ `pos`, hover tô đặc `bg-pos text-on-pos`, mở tab mới với `rel="noopener noreferrer"`; với admin thêm dòng ⓘ eKYC ở trang CTCK). Dưới 768px xếp chồng, nút Mở tài khoản rộng hết hàng dưới 640px.
- Cột Đã có tài khoản và nhãn Đồng bộ danh mục chỉ hiện với admin (`can_connect`). Người dùng khác vẫn có hai cột (`52rem`); cột trái của họ là **Mở tài khoản bằng CCCD (eKYC)**: chuẩn bị CCCD gắn chip, số điện thoại, email; chụp hai mặt CCCD và xác thực khuôn mặt trên trang CTCK; Mamola không nhận ảnh CCCD hay dữ liệu khuôn mặt (dòng ⓘ cột phải chỉ admin thấy).
- Không có thẻ Trước khi đầu tư thật (người dùng bỏ ngày 28/11/2026).
- Đầu hộp chỉ có tiêu đề và nút đóng, không có đoạn giới thiệu (người dùng bỏ ngày 28/11/2026). Dòng cuối: mở tài khoản, eKYC, điều khoản và phí do CTCK quản lý; Mamola không phải CTCK, không khuyến nghị mua bán; Mamola nhận hoa hồng khi mở tài khoản qua các link này (công bố hoa hồng gộp vào đây, bỏ dòng ⓘ "Xếp theo tên…" ngày 28/11/2026). Esc hoặc bấm nền thì đóng.

## Trang tài khoản

Roadmap #34, quy tắc ở [accounts.md](accounts.md). Mã nguồn `app/dang-ky`, `app/xac-minh-email`, `app/quen-mat-khau`, `app/dat-lai-mat-khau`, `app/kich-hoat` (#98, `ActivateForm.tsx`: ô dán mã mời, chú thích mã đã gửi tới email, ô đồng ý điều khoản khi tài khoản tạo thẳng từ Google, nút Gửi lại mã sau 60 giây, màn hết chỗ; kích hoạt xong sang `/dau-tu-gia-lap/bang-gia?huong-dan=1` mở hộp Hướng dẫn), `components/auth/*` (khung chung `AuthShell`). Đăng nhập bằng Google (#34 phần 2): nút ở `LoginForm`, `SignupForm`; trang `app/dang-ky/google` (`GoogleSignup.tsx`) cho người dùng mới; mục Google ở trang tài khoản (liên kết, hủy liên kết, đặt mật khẩu), `ReauthDialog` xác nhận lại bằng Google khi chưa có mật khẩu; thông báo lỗi từ `?google=<mã>` ([accounts.md](accounts.md#đăng-nhập-bằng-google)). Các trang này không có menu trái và thanh mã, và xem được khi chưa đăng nhập. Đã đăng nhập mà mở `/dang-ky` hay `/quen-mat-khau` thì `proxy.ts` chuyển về trang đích. Trang mặc định sau khi đăng nhập, kích hoạt, xác minh hay đặt lại mật khẩu là Đầu tư giả lập, tab Bảng giá (`PAPER_BOARD_HREF`, phía API `DEFAULT_HOME`). Từ 01/12/2026 Cổ phiếu, Lọc cổ phiếu, Danh mục chưa mở cho người dùng (`isSoonPage`): menu trái hiện icon và chữ xám, hơ chuột thì chữ đổi thành "Sắp ra mắt" màu vàng (`SoonItem` trong `Sidebar.tsx`), ô Tìm nhanh ẩn, `proxy.ts` chuyển các trang này về Bảng giá; admin vẫn vào bình thường. Bật tắt bằng `WYCKOFF_SOON_PAGES` (mặc định bật, `0` mở lại; test giao diện đặt `0`), phiên báo `soon_pages`. Từ 03/12/2026 Phân tích cổ phiếu mở lại cho người dùng nhưng chỉ mã `DEMO`, chờ hợp đồng nguồn dữ liệu (`WYCKOFF_ANALYSIS_DEMO_ONLY`, mặc định bật, `0` mở mọi mã; admin không giới hạn; phiên báo `analysis_demo_only`): `isSoonPage(pathname, demoOnly)` thôi chặn `/co-phieu`, menu trái và ô Tìm nhanh hiện lại, `/co-phieu` và mục con mặc định mở `DEMO`. Mã khác (kể cả chỉ số) thì `/api/analysis`, `/api/explanation`, `/api/stocks/{mã}/financials`, `/api/ask` trả 403 `demo_only` trước khi phân tích, trang Phương pháp Wyckoff và Phân tích cơ bản hiện thẻ `DemoOnlyPanel` (`components/dashboard/DemoOnlyPanel.tsx`) với câu "Đang đàm phán nguồn dữ liệu, vui lòng thử lại sau!" và nút Xem mã DEMO. `/api/stocks/{mã}/summary` vẫn mở mọi mã vì tab Thông tin của Đặt lệnh dùng chung. Kiểm tra DEMO trên server: `scripts/sync_demo.py` ([deploy.md](deploy.md#mã-demo)).

| Trang | Hành vi |
|---|---|
| `/dang-nhap` | Ô Email (nhận cả tên admin), Mật khẩu; link "Quên mật khẩu?" và "Đăng ký" (ẩn khi `signup` là `off`). Chưa xác minh email thì hiện lỗi kèm nút "Gửi lại link xác minh" |
| `/bat-dau` | Chơi thử (#88): hình minh họa động, link Đăng nhập góc phải, ô "Bạn tên là gì?", nút Bắt đầu sang `/dau-tu-gia-lap`. Không có menu trái ([trial.md](trial.md#trang-và-menu)) |
| `/dang-ky` | Mã mời (khi `signup` là `invite` và không có phiên chơi thử), Email, Mật khẩu kèm thanh độ dài (từ 10 ký tự), ô đồng ý ba văn bản (mở ở thẻ mới). Nút "Tạo tài khoản" chỉ bấm được khi đủ điều kiện. Xong thì sang màn hình "Kiểm tra email của bạn" với nút gửi lại (mỗi lần cách 60 giây). `signup` là `off` thì báo đăng ký đang đóng |
| `/xac-minh-email?token=` | Gửi token một lần rồi xóa khỏi thanh địa chỉ. Đúng: "Email đã được xác minh", nút vào app. Sai, đã dùng, hết hạn: "Link không còn hiệu lực" kèm ô xin link mới |
| `/quen-mat-khau` | Ô Email; luôn báo "Nếu email này có tài khoản, link đặt lại đã được gửi" |
| `/dat-lai-mat-khau?token=` | Hiện email của tài khoản, Mật khẩu mới kèm thanh độ dài, Nhập lại; báo khi hai ô khác nhau. Lưu xong thì vào trang chủ. Link hỏng thì có link nhận link mới |

### Trang Tài khoản (#50)

Mã nguồn `app/tai-khoan/`, `components/account/*`. Trang tự có hàng tiêu đề nên `Header` trả `null`. Hàng tab: Tổng quan, Thông báo, Kết nối DNSE, Cài đặt, Gói dịch vụ (mở `/goi-dang-ky`).

| Khối | Hành vi |
|---|---|
| Thẻ tài khoản ở menu | Màn hình rộng: cuối cột trái, chữ cái đầu của email, email, "tên gói · còn N ngày" (Khách mời cũng hiện ở đây); tô màu cảnh báo khi sắp hết hoặc đã hết hạn. Bấm mở menu nổi phía trên. Màn hẹp: nút tròn cạnh logo (chấm vàng khi sắp hết hạn), mở bảng từ dưới lên có nền tối. Esc, bấm ra ngoài hay chọn mục thì đóng. Chưa bật đăng nhập: "Máy này", không có Đăng xuất |
| Thông tin tài khoản | Email kèm nhãn Đã xác minh, vai trò, ngày tạo, cách đăng nhập |
| Gói dịch vụ | Gói đang dùng và ngày hết hạn, lượt hỏi Agent hôm nay (thanh tiến độ, hoặc Không giới hạn), số mã Nắm giữ · Theo dõi so với giới hạn của gói, các tính năng đã mở; nút Gia hạn hoặc đổi gói |
| Bảo mật (`#bao-mat`) | Xác thực hai lớp (#78, `MfaPanel`): trạng thái, bật bằng QR hoặc khóa nhập tay, 10 mã khôi phục hiện một lần (tải về, sao chép, phải đánh dấu đã lưu), tạo mã mới, tắt; `?hai-lop=1` hiện lời nhắc lý do bị chuyển tới ([chi tiết](accounts.md#xác-thực-hai-lớp)). Đổi mật khẩu (mật khẩu hiện tại, mới, nhập lại; báo khi hai ô khác nhau); admin trong `.env` chỉ có dòng hướng dẫn `scripts/set_password.py`. Số phiên đang mở, hạn phiên này; "Đăng xuất thiết bị khác" cần bấm xác nhận, tắt khi chỉ có một phiên; nút Đăng xuất |
| Điều khoản và dữ liệu (`#dieu-khoan`) | Ba văn bản kèm bản và ngày đã đồng ý gần nhất |
| `/tai-khoan/thong-bao` | Nội dung hộp thoại Cài đặt thông báo cũ (Telegram, Email, Nội dung) thành ba thẻ. Nút chuông ở trang Danh mục mở trang này. Thẻ Nội dung có công tắc Báo lệnh DNSE khớp (#75) khi gói có `broker`; chưa kết nối DNSE thì công tắc khóa và có link sang `/tai-khoan/ket-noi` ([chi tiết](alerts.md#lệnh-dnse-khớp)) |
| `/tai-khoan/cai-dat` (#73) | `SettingsPanel`: thẻ Giao diện, ba lựa chọn dạng radio có icon (Tối · Mặc định, Sáng, Theo hệ thống). Chọn là áp ngay rồi `PUT /api/account/settings`; lỗi thì trả về lựa chọn đã lưu và báo lỗi. Lúc mở trang đọc lựa chọn của tài khoản (có thể khác cookie nếu đổi ở máy khác) và áp lại. Menu tài khoản có mục Cài đặt. Chỗ cho các tùy chọn cá nhân về sau |
| `/tai-khoan/ket-noi` (#19) | `BrokerPanel`: chưa kết nối thì ba bước tạo key trên Entrade X, ô API key, API secret (kiểu mật khẩu), nút Kết nối ("Đang kiểm tra với DNSE…"). Đã kết nối: "…1234" (4 ký tự cuối của key), ngày kết nối, lần đồng bộ cuối; Tiểu khoản kèm nút Đổi tiểu khoản (mở ô chọn); Ngắt kết nối cần bấm xác nhận. Không có gói thì thẻ Cần gói dịch vụ ([chi tiết](broker-dnse.md)) |

## Văn bản pháp lý và trang đồng ý

Roadmap #40, quy tắc ở [legal.md](legal.md). Các trang này không có menu trái và thanh mã (`isBarePage` trong `lib/market.ts`).

| Thành phần | Hành vi |
|---|---|
| `/dieu-khoan`, `/quyen-rieng-tu`, `/mien-tru` | Xem được khi chưa đăng nhập. Hàng link giữa ba văn bản và về trang chủ; băng "Bản nháp"; cảnh báo khi chưa điền đơn vị vận hành, email liên hệ; tiêu đề, phiên bản, ngày cập nhật; nội dung Markdown (`components/legal/Markdown.tsx`: tiêu đề, đoạn, danh sách, bảng, đậm, link; không chèn HTML) |
| `/dong-y` | Đăng nhập xong mà chưa đồng ý bản hiện hành thì `proxy.ts` chuyển tới đây (kèm `?next=`). Ba văn bản mở ở thẻ mới, nhãn "Mới" cho văn bản vừa tăng phiên bản; ô tích "Tôi đã đọc và đồng ý..." bật nút "Đồng ý và tiếp tục"; nút Đăng xuất. Đã đồng ý thì trang tự chuyển tiếp |
| API trả 403 `consent_required` giữa chừng | `lib/api.ts` chuyển tới `/dong-y?next=<trang đang mở>` |
| Chân trang | Dòng miễn trừ và link tới ba văn bản, trên mọi trang |

## Gói dịch vụ

Đường dẫn `/goi-dang-ky` và `/goi-dang-ky/hoa-don/[id]` (roadmap #35). Mã nguồn `app/goi-dang-ky/`, `components/billing/BillingView.tsx`, `components/billing/QrCode.tsx`. Quy tắc hạn dùng, thanh toán và cấu hình ở [subscription.md](subscription.md). Trang tự có hàng tiêu đề nên `Header` trả `null`.

| Khối / trạng thái | Hành vi |
|---|---|
| Tiêu đề | "Gói dịch vụ", nhãn viền đứt "Chế độ thử: không trừ tiền thật" khi dùng cổng giả lập |
| Gói hiện tại | Nhãn trạng thái (Đang dùng, Sắp hết hạn, Đã hết hạn, Chưa có gói), tên gói (chưa có gói hoặc đã hết hạn: tên bản Miễn phí, kèm dòng Gói trước khi hết hạn), bắt đầu, hết hạn, số ngày còn lại kèm thanh tiến độ, dòng "Không tự động trừ tiền". Sắp hết hạn, đã hết hạn: viền và nền thẻ ngả vàng hoặc đỏ nhẹ (thay cho băng cảnh báo riêng, bỏ ngày 29/11/2026). Chưa có gói: một dòng hướng dẫn |
| Chọn gói / Gia hạn | Ba cột, xếp dọc dưới 768px. Cột đầu là bản Miễn phí (`free` của `/api/billing`): `0 đ / vĩnh viễn`, "Dùng trọn đời, không cần thẻ", nhãn Đang dùng (hạng hiện tại là `free`) hoặc Mặc định, không có radio, không đưa xuống thanh thanh toán; ghi thêm ✓ Đầu tư giả lập, ✓ Thị trường. Dòng ✕ của cột này là nút: rê chuột hoặc focus thì ✕ đổi thành ổ khóa lắc nhẹ, chữ sáng lên, hiện "Có ở <gói> →"; bấm thì chọn gói rẻ nhất mở được dòng đó và focus nút thanh toán. Hai cột sau là các gói đang bán (radio): giá, số ngày, giá mỗi ngày; cạnh radio có nhãn `badge` của gói ("Phổ biến nhất", viền xanh) và "Tiết kiệm N%" so với gói tháng (nền vàng). Danh sách quyền: lượt hỏi Agent, chương khóa học, mọi tính năng có ở ít nhất một gói (gói thiếu thì dấu ✕ xám, chữ gạch ngang), `perks` của gói (tô vàng nhẹ), số mã Nắm giữ, Theo dõi. Mặc định chọn gói đang dùng, chưa có thì gói tháng; thanh thanh toán luôn là gói trả phí đang chọn |
| Phân tích Wyckoff (#94) | Thẻ mỗi gói có dòng "Phân tích Wyckoff: N mã/ngày" hoặc "không giới hạn" (`access.analysis_max`). Trang cổ phiếu của bản miễn phí: dòng "Đã xem N/5 mã hôm nay" trên biểu đồ; quá số mã (403 `view_limit`) thì thẻ `ViewLimitPanel` (`components/billing/AnalysisQuota.tsx`): lý do, link mở lại mã đã xem, nút Xem các gói ([chi tiết](subscription.md#giới-hạn-mã-xem-phân-tích)) |
| Thanh thanh toán | Khung riêng nền `raised` dưới ba thẻ: bên trái gói đang chọn, hạn mới nếu mua hôm nay và cách tính (cộng tiếp hay từ ngày thanh toán); bên phải ô Mã giảm giá kèm nút Áp dụng (chưa có chương trình giảm giá: báo không áp dụng được, đơn luôn theo giá gói) và nút "Đăng ký · <giá>" (hoặc "Gia hạn"). Bấm nút thì hiện bước xác nhận ngay trong khung, rồi mới tạo đơn |
| Chờ thanh toán | Mã QR (vẽ bằng `qrcode`, SVG theo token), gói, số tiền, nội dung chuyển khoản kèm nút Sao chép, thời gian QR còn lại; tự hỏi trạng thái đơn mỗi 3 giây. Nút Hủy đơn; nút "Giả lập đã thanh toán" chỉ có ở cổng giả lập. QR hết hạn thì quay về phần chọn gói kèm thông báo |
| Đã thanh toán | Số tiền và thời điểm nhận, hạn mới (kèm hạn trước đó khi gia hạn), nút Xem phiếu thu, Về trang gói. Menu trái tải lại hạn dùng |
| Lịch sử | Bảng thời gian, mã đơn, gói, số tiền, trạng thái, link phiếu thu; cuộn ngang trên màn hình hẹp |
| Phiếu thu | Số, ngày, mã đơn, người mua, cổng và mã giao dịch, nội dung, thời hạn, tổng tiền; ghi chú chưa phải hóa đơn điện tử |
| Danh sách theo dõi (#43) | Trang `/danh-muc/theo-doi` (`components/watchlist/WatchlistView.tsx`), hàng tab Nắm giữ / Theo dõi ở đầu cả hai trang Danh mục (`components/portfolio/PortfolioTabs.tsx`), nút ☆ Theo dõi ở trang cổ phiếu và hàng Lọc cổ phiếu (`components/watchlist/WatchButton.tsx`) ([chi tiết](watchlist.md)) |
| Đầu tư giả lập (#85) | `/dau-tu-gia-lap` (`components/paper/`): hàng tab Tổng quan, Sổ lệnh, Lịch sử (`PaperTabs`). Cạnh tiêu đề có nút Video hướng dẫn (`GuideVideo.tsx`: hộp phát video YouTube hoặc mp4, các chương bấm để tua, [chi tiết](paper-trading.md#video-hướng-dẫn)). Tổng quan: bốn thẻ Tổng tài sản, Lãi lỗ so với vốn, Tiền khả dụng (phong tỏa, chờ về), Giá trị cổ phiếu; đầu thẻ biểu đồ có ô tìm `SymbolSearch` (#90, `components/search/`: gõ mã hoặc tên công ty, không phân biệt dấu, tối đa 8 kết quả theo thứ tự đúng mã, mã bắt đầu bằng chữ gõ, tên có từ bắt đầu bằng chữ gõ, tên chứa chữ gõ, cùng nhóm xếp A-Z; ↑/↓, Enter, Esc; chọn thì đổi biểu đồ và form như bấm dòng Danh mục); biểu đồ `PaperChart` (component bọc duy nhất gọi Lightweight Charts: nến, khối lượng, mũi tên Mua dưới nến và Bán trên nến tại phiên khớp, đường giá vốn nét đứt dài và lệnh chờ nét đứt có nhãn ở mép trái, trần, tham chiếu, sàn chấm, khung 3T/6T/1N/3N/Tất cả); bảng Danh mục (bấm dòng đổi biểu đồ và form); thẻ `PaperTradeCard` (`PaperDepth.tsx`) gộp Đặt lệnh và Bước giá (#89): khi admin và máy chủ bật realtime có hàng tab [Đặt lệnh] [Bước giá]; tab Bước giá có 3 mức giá mua bán kèm khối lượng, thanh Dư mua/Dư bán, khối Giá (Sàn, TC, Trần; Thấp, TB, Cao) và khối Giao dịch (giá khớp, tổng KL, GT; nước ngoài khi có), mỗi khối 3 cột, rồi Lệnh khớp với tab con [Thời gian] [Mức giá] và thanh Khớp chủ động; bấm giá điền vào ô Giá, chuyển về LO và về tab Đặt lệnh; hỏi lại mỗi 2 giây trong phiên; không có quyền thì chỉ có form; form `PaperTicket` (Mua/Bán tô màu đặc, mã, loại lệnh theo sàn, giá (gợi ý là đóng cửa phiên mới nhất), khối lượng, dòng quy đổi `= 20.400 đ/cp · Giá trị lệnh`, cảnh báo giá ngoài trần sàn có nút Đặt bằng giá trần/sàn, badge sàn trong ô Mã, Tham chiếu / Trần / Sàn 3 cột bấm để điền giá, bấm Sức mua hoặc Khả dụng để điền khối lượng tối đa, tổng tiền dự kiến, dòng thu gọn Lý do vào lệnh, dấu (?) `HelpTip` giải thích thuật ngữ, một nút Đặt lệnh mở hộp xác nhận có tóm tắt và tiêu chí kiểm tra của server; chiều Bán có thanh `PaperRules` một dòng trên bảng tính tiền: số quy tắc bấm để xổ danh sách chip Đạt, Gần đạt, Chưa đạt và nút Xóa, "+ Thêm quy tắc" mở `RuleDialog` của Nắm giữ; nút chính "Đặt lệnh Mua" xanh, "Đặt lệnh Bán" đỏ); nhãn Chốt lãi / Chốt lỗ cạnh mã ở bảng Danh mục; nút Xuất CSV ở Sổ lệnh và ở thẻ Lệnh đã khớp của Lịch sử; bảng Lệnh trong ngày có nút Hủy; nút Đặt lại vốn (hộp xác nhận). Sổ lệnh: lọc Tất cả, Chờ khớp, Đã đóng. Lịch sử: lãi lỗ đã chốt, kết quả theo lý do vào lệnh, lệnh đã khớp, sổ cái tiền. Màn ≥ 1080px form ở cột phải 360px | Mọi số do `/api/paper*` tính. Không điền sẵn giá hay khối lượng từ tín hiệu Wyckoff ([chi tiết](paper-trading.md)) |
| Giải đấu (#86) | `/giai-dau` (`components/contests/`): mục menu sau Đầu tư giả lập, chỉ hiện khi `menu` của `/api/contests` đúng (không cho người chơi thử); thẻ từng giải (pill Sắp mở, Đang diễn ra, Chờ duyệt, Đã trao thưởng; hạng, ROI, phiên có lệnh của mình; nút Xem bảng xếp hạng, Giao dịch trong giải hoặc Tham gia mở hộp biệt danh và đồng ý thể lệ). `/giai-dau/<mã>`: bảng xếp hạng (dòng của mình tô `bg-raised`, ngoài top 100 thì "…" rồi dòng của mình), đường ROI theo phiên (SVG), giải thưởng, Rời giải. `/giai-dau/the-le`: thể lệ. Ô chọn tài khoản `PaperAccountPicker` trên hàng tab Đầu tư giả lập (`?tai-khoan=`) | Không hiện mã, lệnh, tổng tài sản của ai; `Header` trả `null` ở các trang này ([chi tiết](contests.md#giao-diện)) |
| Thẻ chia sẻ (#86) | Trang chi tiết giải có thẻ Thẻ chia sẻ (`ShareCards`: nút Tạo thẻ chia sẻ qua hộp xác nhận, mỗi thẻ có câu "Top 7% Giải tháng 11/2026 · ROI +8,3% sau 16 phiên", lượt mở, lượt đăng ký, nút Sao chép link, Mở, Tải ảnh dọc, Thu hồi). `/chia-se/<token>` công khai, không menu (`isBarePage`): thẻ ROI và Xếp hạng, ngày tính, dòng tiền ảo, nút Tham gia giải tháng sau (`/dang-ky?chia-se=`); ảnh 1200 × 630 (`opengraph-image`) và 1080 × 1920 (`anh-doc`) | Ảnh dùng màu cố định của bản tối (`SHARE_COLORS`), font IBM Plex Sans trong `public/fonts` ([chi tiết](contests.md#thẻ-chia-sẻ)) |
| Giả lập mua bán (#60) | Bỏ khỏi giao diện ở #85: `/danh-muc/kiem-tra-quy-tac-ban` chuyển hướng sang `/dau-tu-gia-lap`. Trước đó là trang (`components/forward/ForwardTestView.tsx`, `ForwardDialog.tsx`), mục con thứ tư của Danh mục trong hàng tab và menu trái: thẻ tổng hợp hiệu suất, hai thẻ Đang giữ và Đã chốt (sắp xếp, lọc theo mã và quy tắc), thẻ từng vị thế (nhãn Chốt lãi / Chốt lỗ như Nắm giữ, tín hiệu quy tắc, nút Chốt lãi và Chốt lỗ, sau khi chốt thì so với giữ tiếp ở 5/20/60 phiên, hiện tại và với bán theo quy tắc), form thêm vị thế. Hộp chốt có ô ghi chú lý do chốt, lệnh đã chốt hiện ghi chú và nút Sửa ghi chú; nút Xuất CSV (icon tải về, màn hẹp chỉ icon) cạnh nút Thêm vị thế giả định (icon dấu cộng), cùng kiểu với hàng nút của Nắm giữ (#66). Hệ thống không tự bán ([chi tiết](forward-test.md)) |
| Cần gói (#36) | Trang Danh mục, Lọc cổ phiếu, Bài tập, bài và kiểm tra của chương chưa mở hiện thẻ "Cần gói dịch vụ" (`components/billing/PlanRequired.tsx`): lý do từ API, nút Xem các gói. Thẻ chọn gói ghi quyền của từng gói. Menu trái có biểu tượng khóa cạnh mục chưa mở; mục lục khóa học khóa chương chưa mở ([phân quyền](subscription.md#phân-quyền)) |
| Menu trái | Từ #50 không còn mục "Gói dịch vụ" riêng: mở từ thẻ tài khoản (Gói dịch vụ và hóa đơn) hoặc tab Gói dịch vụ của trang Tài khoản. Thẻ tài khoản hiện gói, số ngày còn lại, tô màu cảnh báo khi sắp hết hoặc đã hết hạn ([Trang Tài khoản](#trang-tài-khoản-50)) |

## Trang quản trị

Đường dẫn `/quan-tri` (roadmap #42), chỉ admin; người khác thấy "Trang này chỉ dành cho admin". Mã nguồn `app/quan-tri/`, `components/admin/AdminView.tsx`. Nội dung, thao tác và API ở [admin.md](admin.md). Trang tự có hàng tiêu đề nên `Header` trả `null`.

| Khối / trạng thái | Hành vi |
|---|---|
| Tổng quan | Bốn ô: tài khoản, có gói còn hạn, doanh thu tháng này (so với tháng trước, kèm tiền thử), chi phí Agent tháng này và hôm nay |
| Người dùng | Ô tìm theo email và ô chọn bộ lọc; bảng cuộn ngang trên màn hình hẹp; nhãn trạng thái Đang dùng, Chưa xác minh, Bị khóa; nút Chi tiết |
| Hộp chi tiết | Gói, hạn mức hỏi Agent, chi phí 30 ngày, bảng kỳ hạn và đơn. Gia hạn (chọn gói, số ngày tùy chọn), Khóa / Mở khóa (ẩn với chính mình và admin). Bấm thao tác thì hiện dòng xác nhận ngay trong hộp; xong hiện thông báo, tải lại chi tiết và trang |
| Doanh thu, Lượt dùng, Nhật ký | Bảng theo tháng và theo gói (cột Thử cho cổng giả lập); bảng 30 ngày theo ngày và theo model; 50 thao tác gần nhất |
| Menu trái | Mục Quản trị (biểu tượng khiên) chỉ hiện cho admin: màn hình rộng nằm trên ô hạn dùng, màn hình hẹp chỉ có biểu tượng cạnh nút Đăng xuất |

## Lọc cổ phiếu

Đường dẫn `/loc-co-phieu`; điều kiện lọc, cách quét và API ở [screener.md](screener.md).

## Khóa học

Đường dẫn `/khoa-hoc` (danh sách khóa dạng thẻ), `/khoa-hoc/<mã khóa>` và `/khoa-hoc/<mã khóa>/<mã bài>`; các trang này không có `Header` (ô mã, pill trạng thái). Bài tập đánh dấu sự kiện ở `/khoa-hoc/<mã khóa>/bai-tap` (danh sách đề) và `/khoa-hoc/<mã khóa>/bai-tap/<mã đề>` (biểu đồ nến và khối lượng, công cụ đánh dấu, kết quả). Bài đã dựng video thêm tab Video (`LessonVideo`: video có phụ đề, danh sách slide kèm thời điểm để nhảy tới); trang `/khung-slide` (không có `Sidebar`, `Header`, không cần đăng nhập) chỉ để script chụp slide. Bài có quiz thêm tab Quiz cạnh Slide và Bài đọc (`QuizView`: câu hỏi dạng nhóm radio, nộp xong tô đáp án và lựa chọn sai, kèm giải thích); mục lục ghi nhãn Quiz và điểm cao nhất. Kiểm tra cuối chương ở `/khoa-hoc/<mã khóa>/kiem-tra/<số chương>` (`ChapterQuizView` dùng lại `QuizView`, kết quả có link bài nguồn), mở từ dòng cuối mỗi chương trong mục lục và thẻ dưới bài cuối chương. Cách tách bài, kiểu slide, lệnh sinh slide, bài tập, quiz và API ở [course.md](course.md). Menu có bảy mục (thêm Khóa học cạnh Gói dịch vụ): dưới 640px xếp hai hàng, bốn và ba tab.

## Chưa làm (cần quyết định trước khi mở ra Internet)

- Giới hạn tần suất chung cho `/api/ask`; hạn mức lượt hỏi theo gói đã có ở #41 ([llm-usage.md](llm-usage.md)), đăng nhập đã có, xem mục Trang đăng nhập.
- Khung 15 phút / giờ: cần nguồn dữ liệu trong ngày và hiệu chỉnh lại ngưỡng.
- Content-Security-Policy cho giao diện Next.js (cần nonce cho script nội tuyến của Next); hiện chỉ đặt `X-Frame-Options`, `nosniff`, `Referrer-Policy`.
