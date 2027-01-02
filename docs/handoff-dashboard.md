# Handoff Spec: Mamola – Dashboard phân tích một mã

Thiết kế gốc: canvas "Wyckoff Agent Dashboard" (artboard 1440px + 390px).
Mã nguồn: API `wyckoff/web/` (FastAPI, `python serve.py`); giao diện `web/` (Next.js App Router + Tailwind, `npm run dev`).

### Cấu trúc giao diện Next.js

| Thành phần | File | Loại |
|---|---|---|
| Layout gốc: font, Sidebar, Header, Footer, StatusProvider | `app/layout.tsx` | Server |
| Sidebar (skip link, logo, menu Hôm nay / Thị trường / Danh mục (mục con Nắm giữ, Theo dõi, Sổ lệnh khi rộng từ 1280px và đang ở trang `/danh-muc/*`, #71) / Đầu tư giả lập (mục con Bảng giá, Đặt lệnh, Danh mục, Sổ lệnh, Tài sản, Lịch sử ở trang `/dau-tu-gia-lap/*`, #85; màn hẹp ghi "Giả lập") / Lọc cổ phiếu / Phân tích cổ phiếu (mục con Phân tích cơ bản `/co-phieu/<mã>/co-ban`, mặc định của menu, rồi Phương pháp Wyckoff `/co-phieu/<mã>` ở trang `/co-phieu/*`, 02/12/2026; màn hẹp ghi "Phân tích") / Khóa học, thẻ tài khoản) | `components/layout/Sidebar.tsx` | Client: đọc đường dẫn, `/api/auth/session`, `/api/subscription`, `/api/broker/dnse/trading` (chỉ admin, ở trang Danh mục) |
| Thẻ tài khoản (#50): email, gói và số ngày còn lại; menu Tài khoản / Gói dịch vụ và hóa đơn / Thông báo / Quản trị / Đăng xuất | `components/account/AccountMenu.tsx` | Client |
| Trang Tài khoản `/tai-khoan` (Tổng quan) và `/tai-khoan/thong-bao` | `app/tai-khoan/`, `components/account/*` | Server + client (đổi mật khẩu, đăng xuất thiết bị khác, cài đặt thông báo) |
| Header (ô mã, khung thời gian, nút Mua, Bán (#72) và Theo dõi ở trang cổ phiếu, pill trạng thái) | `components/layout/Header.tsx`, `components/portfolio/TradeButtons.tsx` | Client: đọc mã / khung từ URL; `/api/broker/dnse/trading` cho nút Mua, Bán |
| Hộp đặt lệnh (#72) và phần dùng chung với Sổ lệnh (#20): form, hộp xác nhận, OTP; chiều Bán có khối Quy tắc bán của mã (#77, `SellRules.tsx`, dùng `StatusChip`, `RuleBadges` của `RulesPanel.tsx`) | `components/portfolio/OrderTicket.tsx` | Client: `/api/portfolio/{symbol}/rules` khi chọn Bán |
| Sổ lệnh (#20): form, Lệnh hôm nay, nhật ký; dải nhắc lệnh khớp chưa đồng bộ, nút Đồng bộ Nắm giữ mở `BrokerSyncDialog` (`fresh`) ngay trên trang (#74, [chi tiết](broker-dnse.md#đặt-lệnh-20)); thẻ Giới hạn an toàn: hai trần, đã dùng hôm nay, hộp Sửa có ô xác nhận lại khi tăng trần (#76, `components/portfolio/TradingLimits.tsx`) | `components/portfolio/OrderBookView.tsx` | Client: `/api/broker/dnse/orders`, `/api/broker/dnse/preview?refresh=true`, `/api/broker/dnse/limits`, `/api/auth/reauth` |
| Footer (dòng miễn trừ) | `components/layout/Footer.tsx` | Server |
| Card, CardHeader, Eyebrow / Button / Skeleton | `components/ui/*` | Dùng chung |
| Trang Phương pháp Wyckoff `/co-phieu/<mã>` (mockup Wyckoff Pro V4, 29/12/2026): [Trang Phương pháp Wyckoff](#trang-phương-pháp-wyckoff) | `components/dashboard/WorkspaceLayout.tsx` giữ khung khi đổi mã, `components/wyckoff-pro/*`, `lib/wyckoffPro.ts` | Server tải dữ liệu, client vẽ |
| Trang Hôm nay (trang chủ `/`) | `app/(hom-nay)/page.tsx`, `components/today/*`, `lib/today.ts` | Server gọi `/api/today`; client tự làm mới |
| Trang văn bản pháp lý (`/dieu-khoan`, `/quyen-rieng-tu`, `/mien-tru`) và trang đồng ý `/dong-y` | `app/dieu-khoan/` ..., `app/dong-y/`, `components/legal/*` | Server + client (form đồng ý) |
| Trang Gói dịch vụ và phiếu thu | `app/goi-dang-ky/`, `components/billing/*` | Server + client (thanh toán) |
| Trang quản trị `/quan-tri` (chỉ admin) | `app/quan-tri/`, `components/admin/` | Server + client (lọc, hộp chi tiết, thao tác) |
| Trang mã: kiểm tra mã, URL chuẩn, gọi API | `app/co-phieu/[symbol]/page.tsx` | Server, động |
| Phân tích cơ bản: tab Tổng quan (`components/fundamental/FundamentalOverview.tsx`: thanh mã, câu chuyện 12 tháng cạnh ba hình chung trục quý (`TrendPanels.tsx`), tách ROE, lợi nhuận so với tiền thật, dấu hiệu cần đọc kỹ, định giá và giao dịch; `/api/stocks/{mã}/summary` và `brief` của `/api/stocks/{mã}/financials`), bốn tab báo cáo tài chính (`components/fundamental/reports/`, hình 3D ở `reports/three/`, [financials.md](financials.md#bốn-tab-báo-cáo)), tab Định giá ngược (`ImpliedGrowthPanel.tsx`) và Luận điểm của bạn (`ThesisPanel.tsx`) ([financials.md](financials.md#trang)); không tính vào số mã xem phân tích mỗi ngày. Nhãn bài học ở góc mỗi thẻ mở bài khóa Cơ bản trong ngăn bên (`?bai=`, `components/fundamental/LessonDrawer.tsx`); mở từ bài học thì `?hinh=` cuộn tới thẻ và viền sáng, `?tu-bai=` hiện thanh quay lại bài; bài khóa Cơ bản có thẻ "Thực hành trên mã thật" (`components/course/PracticeCard.tsx`) ([financials.md](financials.md#nối-với-khóa-học)). Hàng tab Phân tích cơ bản / Phương pháp Wyckoff ở `Header` (`StockTabs`), đổi mã ở trang này thì ở lại mục con | `app/co-phieu/[symbol]/co-ban/page.tsx`, `components/dashboard/FundamentalView.tsx` | Server kiểm tra mã; client tải số liệu |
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

- Menu (cấu hình chung `web/components/layout/navItems.ts`: bốn nhóm Tổng quan, Đầu tư, Phân tích, Kiến thức; mục đang chọn tính từ đường dẫn): từ 1280px mặc định là dock kính nổi bên trái (mở rộng hoặc thu gọn chỉ còn icon, vạch mảnh ngăn nhóm, mục con khi ở trang của mục, thẻ tài khoản ở đáy). Dưới 1280px, hoặc khi người dùng chọn menu hàng trên cùng, là thanh trên cùng `TopNav.tsx` cao 60px: logo; menu chính chữ kèm icon Lucide 16px, vạch mảnh ngăn nhóm, mục đang chọn chữ `pos` và gạch chân 2px trượt sát đáy thanh; mục thiếu chỗ vào nút Thêm theo `priority` (đo bề ngang thật, mục đang chọn nằm trong Thêm thì nút Thêm được tô); vùng tiện ích (làm lại 22/12/2026, chỉ ô tìm và nút chính có nền sẵn): Tìm mã (Ctrl K, rộng 216px từ 1500px, hẹp hơn chỉ còn kính lúp); ô tài khoản giả lập `components/account/PaperAccountChip.tsx` (tổng tài sản, % lãi lỗ từ 1024px, token `nav-pos` / `nav-neg` / `nav-ref`), bấm mở bảng có sức mua, giá trị cổ phiếu, dư nợ Margin nếu có, lãi lỗ trong phiên, đổi tài khoản Tập luyện và các giải (`?tai-khoan=`), nút ẩn số tiền (nhớ ở `localStorage`), tab Thật mở hộp Chuyển sang tài khoản thật (chỉ khi link giới thiệu mở cho người dùng, `docs/referral.md`); số lấy từ `GET /api/paper`, `lib/paperSummary.ts` giữ chung với trang Đặt lệnh, Tài sản nên không gọi thêm khi trang vừa tải, trong phiên hỏi lại mỗi phút; Thông báo (số chưa đọc, không hiện khi bằng 0), ảnh đại diện viền mảnh, nút Đặt lệnh (chỉ ở Bảng giá, từ 1024px). Ví Hạt Mầm, Giọt Sương nằm trong bảng tài khoản (`SeedWalletRow.tsx`). Nhãn nổi sau 0,5 giây (`components/ui/HoverTip.tsx`). Hộp tìm mã hiển thị kết quả ngay dưới ô nhập, hỗ trợ ↑/↓, Enter và Esc. Bảng thông báo ưu tiên nhóm có tin chưa đọc và có bộ lọc Tất cả / Chưa đọc. Bảng tài khoản hiển thị ảnh, tên và thông tin gói theo quyền. Dưới 768px: logo (chỉ biểu tượng dưới 640px), ô tài khoản, thông báo, ảnh đại diện và nút ☰ (vùng chạm mở rộng) mở ngăn kéo từ mép phải với ô Tìm mã cổ phiếu và đủ mục theo nhóm và mục con của trang đang mở (Esc, bấm nền hoặc đổi trang thì đóng).
- Mục con của Danh mục (#71): chỉ ở cột trái và chỉ mở khi đang ở `/danh-muc` hoặc `/danh-muc/*`, trang khác chỉ còn mục Danh mục. Thứ tự Nắm giữ, Theo dõi, Sổ lệnh (Giả lập mua bán bỏ ở #85); Sổ lệnh cùng điều kiện với tab của #20 (`GET /api/broker/dnse/trading` trả `enabled`: admin, máy chủ bật `WYCKOFF_DNSE_TRADING`) hoặc khi đang ở chính trang đó. Hook `useDnseTradingEnabled` (`lib/dnseTrading.ts`) nhớ kết quả trong lần tải trang, dùng chung cho menu, hàng tab và nút Mua, Bán của trang cổ phiếu (`useDnseTradingStatus`, #72). Màn hẹp dưới 1280px không có mục con: dùng hàng tab ở đầu trang Danh mục (`PortfolioTabs`, có cả Bộ quy tắc)
- Container nội dung (`#content`, `app/layout.tsx`, chuẩn chung theo trang Bảng giá, 29/11/2026): tràn hết chiều ngang còn lại cạnh thanh bên, không giới hạn bề rộng, không căn giữa; padding ngang 16px ở mọi cỡ màn hình, trên `24px`, dưới `32px` (từ `sm`), khoảng cách khối `--sp-5` (20px). Trang đọc chữ dài (thể lệ, điều khoản, bài học) tự giới hạn bề rộng ở chính trang.
- Hàng tab chuẩn (`web/components/ui/UnderlineTabs.tsx`, kiểu hàng tab Đầu tư giả lập, 29/11/2026): chữ trơn cao 44px, đường kẻ ngang hết chiều rộng, vạch nhấn 2px màu `pos` trượt theo tab chọn, phần `trailing` bên phải. Dùng cho Đầu tư giả lập, Thị trường, Danh mục, Tài khoản, Nắm giữ (Đang giữ / Đã chốt), nhóm vị thế Giả lập mua bán; tab kiểu nút có `role=tab` và mũi tên trái phải. Trang mới có hàng tab thì dùng lại thành phần này.
- [Trang Phương pháp Wyckoff](#trang-phương-pháp-wyckoff) có bố cục riêng: ba cột trong một lưới, vừa một màn hình ở máy tính.

## Design Tokens Used

Khai báo trong `web/app/globals.css` (`@theme`, tên lớp Tailwind: bỏ tiền tố `--color-`, vd. `bg-surface`; `--surface-sunken` → `bg-sunken`, `--border` → `border-line`). Bảng dưới là bộ Tối (mặc định). Bộ Sáng (#73) ghi đè cùng tên token ở `:root[data-theme="light"]` cuối `globals.css`, màu tín hiệu (pos, neg, event, EMA, pha) đậm hơn để đủ tương phản trên nền trắng; token mới phải có giá trị ở cả hai bộ.

Chọn giao diện (#73): `app/layout.tsx` đọc cookie `wyckoff_theme` (`dark` | `light` | `system`, API đặt lúc lưu cài đặt và lúc đăng nhập), đặt `<html data-theme-choice>` và chạy `THEME_SCRIPT` (`lib/theme.ts`) trong `<head>` để `data-theme` (`dark` | `light`, bộ màu thực dùng) đúng trước khi vẽ, không nháy màu. Theo hệ thống thì script theo `prefers-color-scheme` và đổi ngay khi máy đổi; lúc in luôn dùng bộ Sáng. `themeColor` và `colorScheme` của viewport theo lựa chọn. Root layout đọc cookie nên mọi trang render động. Biểu đồ `lightweight-charts` (`PriceChart`, `ExerciseView`) và `MarketChart` đọc màu từ biến CSS lúc dựng nên dùng `useTheme()` (`lib/useTheme.ts`) làm dependency để dựng lại (riêng `PriceChart` áp màu mới lên biểu đồ đang có) khi đổi giao diện. `/khung-slide` (dựng video) luôn ép bộ Tối.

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
| Hàng tiêu đề trang cổ phiếu (`StockBar` trong `PageTitle`) | tab Wyckoff / tab Cơ bản | – | Ô mã, Mua / Bán (#72), Theo dõi. Trang Phương pháp Wyckoff ẩn hàng này bằng CSS (`data-stock-title`), chỉ hiện lại khi trang đang ở bảng lỗi, chỉ mã DEMO hoặc hết lượt xem (`data-ws-error`), để còn chỗ đổi mã |
| Pill trạng thái | loading / ok / error | – | `role=status`; chấm hổ phách nhấp nháy khi tải |
| Banner | notice / warning | `notices[]`, `warnings[]` | Ẩn khi rỗng; cảnh báo màu `--event` |
| Nến realtime (#70) | live / waiting / held / closed; nút Trực tiếp bật / tắt | `/api/realtime`, `/api/realtime/{symbol}?tf=` (`lib/useRealtime.ts`) | Chỉ admin trên máy chủ bật `WYCKOFF_REALTIME=1`; không có thì không hiện nút. Nút **Trực tiếp** (`aria-pressed`) trên hàng công cụ của biểu đồ, mặc định bật, nhớ bằng `localStorage` khóa `wyckoff_realtime`. Nến hôm nay thân rỗng (màu `--surface`), viền, bấc và cột khối lượng màu `--live`; khung 1W thay nến tuần cuối khi cùng tuần (API đã gộp). Không có nhãn sự kiện, pha, giai đoạn trên nến này. Trang cổ phiếu: giá khớp (`quote`) và nhãn "Trực tiếp · 11:30:00", "Chờ lệnh khớp đầu tiên", "Giá hôm nay đã điều chỉnh, chờ đồng bộ" nằm ở thanh tiêu đề (xem dòng Thanh tiêu đề), không còn dòng giá riêng trong thẻ biểu đồ. Biểu đồ Đầu tư giả lập vẫn dùng `components/dashboard/LiveQuote.tsx` bản gọn một dòng cạnh tiêu đề (#89). Readout của nến này và chú giải ghi "Nến đang hình thành, chưa dùng cho phân tích". Mã DEMO không hỏi |
| Cung cầu & RS (`SupplyDemand`) | có / không có dữ liệu | `stage.strength`, `events[]`, `bars[]` (`vr`, `rs`, `rs_sma`), `market` | Bốn thẻ: Sức mạnh cung cầu (chỉ khi có xu hướng; thanh tỷ trọng KL phiên tăng, tín hiệu ▲▼, nhịp điều chỉnh), Sức mạnh tương đối (RS 60 phiên so với chỉ số, RS trên / dưới trung bình, đường RS 120 phiên vẽ SVG; VN30 và nhóm ngành ghi chưa có dữ liệu), Effort vs Result theo sự kiện (bảng cuộn ngang dưới 560px; cách đọc theo ngưỡng hiển thị KL ≥ 1,5× / ≤ 0,8×, biên độ ≥ 1,5× / ≤ 0,8×), Phiên khối lượng đột biến (60 phiên, ≥ 2× TB20). Thẻ cuối ghi engine chưa nhận diện No Demand, No Supply, Absorption |
| Đa khung (`MultiTimeframe`) | đang tải / lỗi / có dữ liệu | `/api/analysis/{mã}?tf=` khung còn lại | Ba cột Tuần (khung lớn), Ngày (khung trung gian), 4 giờ (chưa hỗ trợ, viền đứt). Mỗi cột: hướng, giai đoạn pha, xu hướng, cấu trúc range, chất lượng cấu trúc, sự kiện mới nhất, độ tin cậy, rủi ro cấu trúc (cùng mô hình thống nhất); nút "Mở khung này". Khối Mức đồng thuận: kết luận (đồng thuận 2/2 khung có dữ liệu, lệch khung, hoặc chưa đồng thuận khi một khung "Chưa rõ hướng"), Khung đồng thuận, Khung lệch, Khung chi phối (khung tuần), Chờ xác nhận (sự kiện mới nhất chưa xác nhận hoặc điều kiện đầu tiên còn chờ ở từng khung); 4 giờ không tính vào đồng thuận. Lỗi tải hiện nguyên thông báo API |
| Chat (tab Hỏi Agent) | agent / user / pending / error / hết lượt | `/api/explanation`, `/api/ask`, `/api/usage` | Tối đa 500 ký tự; khung chat cao tối đa 360px, tự cuộn. Dưới ô nhập: "Còn 42/50 lượt hỏi hôm nay" (thêm số còn trong tháng khi ít hơn); hết lượt thì khóa nút Gửi và hiện ngày đặt lại; admin không có phần lượt ([#41](llm-usage.md)). Hội thoại nhiều lượt (#8): lịch sử nằm trong sessionStorage của tab, khóa `wyckoff:ask:<mã>:<khung>` (`lib/askHistory.ts`), tải lại trang vẫn còn, đóng tab hoặc Đăng xuất thì mất; mỗi câu hỏi gửi kèm 6 cặp hỏi–đáp gần nhất. Câu trả lời dùng từ 2 mã trở lên có dòng "Dữ liệu: HPG · HSG" cạnh tên Agent; mã bị bỏ vì quá 3 mã thì ghi dưới câu trả lời. Dưới ô nhập: "Agent nhớ 6 lượt gần nhất trong tab này, so sánh tối đa 3 mã mỗi câu hỏi" và nút "Cuộc hỏi mới" (xóa lịch sử của trang). Placeholder gợi ý so sánh với một mã khác ([llm-usage.md](llm-usage.md#hội-thoại-nhiều-lượt)). Câu hỏi gợi ý dạng chip (bấm là gửi) ghép từ báo cáo hiện tại (`suggestQuestions`: giai đoạn, sự kiện mới nhất, kịch bản đang theo dõi, mức vô hiệu). Mỗi câu trả lời có nhãn `AI` hoặc `MẪU` |

## States and Interactions

| Element | State | Behavior |
|---|---|---|
| Toàn trang | Loading lần đầu | Skeleton cùng ba cột; Watchlist hiện ngay vì nằm ở layout |
| Toàn trang | Đổi mã / khung | Điều hướng tới `/co-phieu/<MÃ>[?tf=1W]`; số cũ mờ đi, vạch tiến trình ở đầu thẻ biểu đồ, không dựng lại khung; Back / Forward hoạt động |
| Biểu đồ | Hover / chạm | Crosshair + nhãn trên hai trục; dòng OHLC đầu biểu đồ đổi theo nến dưới con trỏ; ở vùng dự đoán ghi "Dự đoán minh họa · Không có dữ liệu giao dịch" |
| Biểu đồ | Zoom / kéo | Con lăn hoặc pinch để zoom, kéo ngang để xem ngày cũ, kéo trục giá để co giãn (nhấp đúp trục để về tự động). Điện thoại: vuốt dọc vẫn cuộn trang |
| Biểu đồ | Bàn phím (focus) | ←/→ từng nến, PageUp/PageDown 20 nến, Home/End, +/− zoom, Esc bỏ con trỏ; khung nhìn tự cuộn theo con trỏ |
| Biểu đồ | Lỗi | Thông báo `role=alert` + nút "Thử lại"; các thẻ khác hiện "—" |
| Nến realtime | Hỏi định kỳ | Mỗi 3 giây khi nút Trực tiếp bật, `market_open` và tab đang hiện; tab ẩn thì dừng, hiện lại thì hỏi tiếp. `closed` thì dừng tới lần tải trang sau. Ngoài giờ hỏi lại `/api/realtime` mỗi 60 giây để tự bắt đầu lúc 09:00. Lỗi mạng thì thử lại sau 15 giây. Tắt nút thì bỏ nến realtime, vẽ lại dữ liệu đã đóng |
| Nút chính | Hover | `--pos` → `--pos-hover` |
| "Phân tích lại" (nút tròn cạnh Phiên gần nhất) | Loading | Disabled, biểu tượng quay; bỏ cache 5 phút ở server, cập nhật dữ liệu tăng dần, diễn giải lại |
| "Gửi" | Pending | Disabled; bong bóng agent "Agent đang trả lời…" (`aria-busy`) |
| Agent | Không có LLM / LLM sai số liệu | Trả lời theo mẫu + ghi chú phụ; nguồn hiển thị ở góc thẻ ("Diễn giải bởi <model>" / "theo mẫu") |
| Ô nhập | Focus | Viền `--pos`; mọi control có `:focus-visible` 2px `--pos` |

## Responsive Behavior

| Breakpoint | Changes |
|---|---|
| Trang Phương pháp Wyckoff | Theo bề rộng khung chứa, bảng ở [Trang Phương pháp Wyckoff](#trang-phương-pháp-wyckoff) |
| ≤ 640px | Thanh trên xếp dọc; padding 16px; nút chính cao từ 40px |

Không cuộn ngang ở 375px (đã kiểm tra).

## Edge Cases

- **Chưa có cấu trúc**: "Bản đồ sự kiện" lấy sự kiện trong 120 nến cuối, không có thì ghi "Chưa có sự kiện nào của cấu trúc hiện tại"; không vẽ vùng giá.
- **Cấu trúc vô hiệu** (UTAD, thoát xuống, thủng Spring): dải năm pha không sáng ô nào, nhãn ghi tên trạng thái. Từ 22/12/2026 thoát xuống không còn hiện nhãn này: đang Markdown thì là pha E hoặc "Thoát xuống, chờ xác nhận".
- **Giá ra ngoài biên range** (`phase` = `potential`): tiêu đề "Dưới hỗ trợ, chờ xác nhận", "Trên kháng cự, chờ xác nhận", "Thoát xuống, chờ xác nhận" hoặc "Thoát lên, chờ xác nhận".
- **Trading Range chưa phân định:** hai giả thuyết ngang nhau; tiêu đề ghi nguyên văn, vùng giá vẫn vẽ màu trung tính.
- **Mã sai / không có dữ liệu**: 422 (sai định dạng, thiếu nến), 404 (không có dữ liệu), 502 (nguồn vnstock lỗi). Thông báo tiếng Việt từ server hiện trong vùng biểu đồ.
- **Thiếu dữ liệu chỉ số**: banner "bỏ qua bối cảnh thị trường"; phân tích vẫn chạy.
- **Chữ dài**: điều kiện kịch bản (mono) `overflow-wrap: anywhere`; câu trả lời agent ≤ 1.200 ký tự (server kiểm tra); câu hỏi ≤ 500 ký tự.
- **Nhiều sự kiện gần nhau**: nhãn tránh nến lân cận và xếp tối đa bốn tầng, có đường dẫn về nến; hết chỗ thì ẩn nhãn cũ hơn trước.
- **Lịch sử biểu đồ**: API trả toàn bộ dữ liệu đã phân tích (khung ngày từ giữa 2019, khoảng 1.800 nến). Khung nhìn ban đầu thấy trọn cấu trúc hiện tại; zoom hoặc kéo tay thì có nút **Về khung nhìn ban đầu** ở góc giao của trục giá và trục ngày, nên thanh nút không đổi và nến không bị che.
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

- Thứ tự focus trang Phương pháp Wyckoff: thanh mã và năm nút → công cụ biểu đồ → biểu đồ (`tabindex=0`) → hai thẻ kịch bản → cột phân tích → Watchlist (đứng sau trong DOM để không phải đi qua cả danh sách mã, chỗ trên màn do `grid-area` đặt). Hộp thoại là `<dialog>`: Esc, nút ×, bấm ra ngoài đều đóng và trả focus về nút đã mở.
- Biểu đồ: `role=img` với `aria-label` tóm tắt (mã, số nến, pha, hỗ trợ / kháng cự, hướng dẫn phím). Danh sách sự kiện và thẻ kịch bản là bản văn bản tương đương.
- Dải pha trên biểu đồ chỉ vẽ pha của cấu trúc đang có khung vùng giá (`ranges[].drawn`: range của cấu trúc hiện tại, hoặc range mà pha cuối thuộc về khi giá vừa thoát và chưa có cấu trúc mới) (`web/lib/structurePhases.ts`), từ pha A tới phiên cuối; không có khung thì vẽ mọi đoạn. `phase_segments` của API vẫn đủ lịch sử.
- Khung vùng giá sau khi giá thoát (#116, mẫu duyệt 01/01/2027): khi có `pro.box_exit` (`{i, date, direction}`, `box_exit` ở `wyckoff/web/wyckoff_pro.py`) thì khung chuyển xám, hai biên dừng ở phiên thoát, không còn thẻ giá của hai biên trên trục, có nhãn "Đã thoát xuống 19/11/2026" (hết chỗ thì "Thoát 19/11" rồi bỏ). Phiên thoát cùng mốc mở pha E và chỉ có khi lần thoát đã được xác nhận; giá đã quay lại vùng cũ thì vẫn vẽ là đã thoát tới khi có khung mới. Chưa thoát thì hai biên kéo tới trục giá như cũ. Đặt ngoài `viewmodel.py` để không đổi `engine_id`.
- Dải pha A–E ở cột phân tích đánh dấu ô hiện tại bằng `aria-current="step"`; bộ lọc, lớp biểu đồ, thẻ kịch bản dùng `aria-pressed`.
- Khung chat `aria-live="polite"`: câu trả lời mới được đọc; pill trạng thái `role=status`; lỗi biểu đồ `role=alert`.
- Ô nhập có `<label>` (ẩn trực quan cho ô câu hỏi); nút icon có `aria-label`.
- Tương phản (ước tính theo WCAG): chữ chính ≈14:1, `--muted` ≈7:1, `--faint` ≈5:1 trên `--surface`; chữ trên nút chính ≈8:1.
- Màu không phải kênh duy nhất: nến tăng/giảm khác vị trí thân (open/close), xác nhận / vô hiệu có tiêu đề chữ, mức tin cậy ghi bằng chữ.

## API

| Method | Path | Trả về |
|---|---|---|
| GET | `/api/health` | Trạng thái, LLM có sẵn không, mã mặc định. Không cần đăng nhập |
| GET | `/api/telemetry` | Cấu hình SDK Application Insights của trình duyệt: `{connection_string, user}` (ID ẩn danh, `null` khi chưa đăng nhập), `{}` khi máy chủ chưa bật. Không cần đăng nhập (`docs/monitoring.md#trình-duyệt`) |
| GET | `/api/auth/session` | `{enabled, authenticated, username}`; chơi thử (#88): `trial` (`{name, expires}` hoặc `null`), `trial_enabled`, `trial_capital`. Không cần đăng nhập |
| POST | `/api/trial/start` | Chơi thử không cần đăng ký (#88): `{name, confirm: true}`, đặt cookie `wyckoff_trial` tới 23:59 hôm nay, trả `{name, expires}`; 404 khi chưa bật `WYCKOFF_TRIAL`, 409 khi đã đăng nhập. Phiên chơi thử chỉ gọi được `/api/paper*` và GET `/api/market`, `/api/macro*`; route khác trả 401 `trial_limited` ([chi tiết](trial.md#api)) |
| POST | `/api/auth/login` | `{username, password}` (JSON); đặt cookie `wyckoff_session`. Tài khoản đã bật hai lớp (#78) thì trả `{mfa_required: true}` và cookie chờ `wyckoff_mfa` thay vì phiên. 401 sai tên hoặc mật khẩu, 429 kèm `Retry-After` khi đang bị khóa, 409 nếu máy chủ chưa bật đăng nhập |
| POST | `/api/auth/logout` | Xóa phiên và cookie; trả 204 |
| GET | `/api/analysis/{symbol}?tf=1D\|1W&refresh=` | View model: `bars`, `view_from`, `ranges`, `chart_events`, `phase`, `confidence`, `events`, `scenarios`, `levels`, `target`, `market`, `notices`, `warnings`, `pro` (số liệu của trang Phương pháp Wyckoff, `wyckoff/web/wyckoff_pro.py::build_pro`; `pro.scenarios[]` có `status`, `checks`, `pro.lead` có `opening`) |
| GET | `/api/analysis/{symbol}/frames` | Hộp Đa khung: 30 nến ngày, tuần, tháng gộp từ nến ngày; `place`, `range`, `frames[]` (`change`, `low`, `high`, `volume`, `trend`, `open`: kỳ cuối chưa kết thúc theo lịch nghỉ). Tính lượt xem như phân tích |
| GET | `/api/analysis/{symbol}/after-events?kind=&sessions=&scope=` | Hộp Kiểm chứng lịch sử: giá sau mỗi sự kiện của nhật ký causal (`result.events`), khung ngày; `sessions` 1, 5, 10, 20; `scope` `symbol` hoặc `watchlist` (403 `plan_required` với hạng có `analysis_max`; quá 30 lần mỗi phút thì 429). `kinds`, `stats`, `baseline` (cùng phép đo ở mọi phiên), `spread` (trung vị, tứ phân vị, `mae` giảm sâu nhất so với giá đầu, `bins` khi đủ `min_n` 10 mẫu), `rows` (có `mae`), `pending`, `failed` |
| GET | `/api/analysis/{symbol}/plan` | Kế hoạch của bạn (#106): `status` (`open`, `locked`, `index`), `as_of`, `close`, `confirm`, `my_plan`; lưu bằng PUT, xóa bằng DELETE ([wyckoff-reading.md](wyckoff-reading.md#api-và-phân-quyền)) |
| GET | `/api/analysis/{symbol}/quick` | Popup Phân tích Wyckoff ở biểu đồ Đặt lệnh: `headline`, `meter`, `line`, `band`, `marks`, `phase`, `rows`, `next`, `locked`, `metered`; tính lượt xem như `/api/analysis` ([chi tiết](paper-trading.md#phân-tích-nhanh)) |
| GET | `/api/stocks/{symbol}/financials/quick` | Popup Phân tích cơ bản: `status` (`ok`, `missing`, `unsupported`), `headline`, `quarters`, `rows`, `note` ([chi tiết](paper-trading.md#phân-tích-nhanh)) |
| GET | `/api/wyckoff/overview` | Toàn cảnh Wyckoff (#106): `zones` (số mã từng vùng chu kỳ), `totals`, `rows`, `index`, `changes` (đổi trạng thái giữa hai lượt quét cùng bộ quy tắc), `plans` (kế hoạch của bạn), `locked`; dòng của `rows`, `changes` có `day_state` (màu của % trong phiên); hạng có `analysis_max` không nhận tên mã chưa xem ([chi tiết](wyckoff-overview.md)) |
| GET | `/api/wyckoff/breadth` | Tỷ lệ giai đoạn của Toàn cảnh Wyckoff (#7): `history[]` 250 phiên (`day`, `index` VN-Index, `liquid`, `all` là số mã [Markup, chưa rõ, Markdown]), `sectors[]` (`count`, `stages` là số mã [Accumulation, Markup, Distribution, Markdown, chưa phân định] theo `liquid`, `all`; `rs60`, `rs20` điểm %), `compare_sessions`, `liquid_bn`, `locked`; hạng có `analysis_max` nhận `sectors: null` ([chi tiết](wyckoff-overview.md#tỷ-lệ-giai-đoạn)) |
| GET | `/api/stocks/{symbol}/holding?sessions=120` | Thử nắm giữ (#108): `horizons` (thống kê 5 thời gian giữ), `data` (kết quả và lúc lỗ sâu nhất của từng ngày mua, `band`, `tolerance`, `exit`; `null` khi chưa đủ dữ liệu); mọi tỷ lệ là % đã trừ phí, thuế, không nhận số tiền ([chi tiết](holding-test.md)) |
| GET | `/api/stocks/{symbol}/dividends-vs-deposit?years=5&reinvest=true&tax=true&rate=` | Cổ tức hay gửi tiết kiệm (#110): `stock` (`total`, `price_only`, `dividends`, `pending`, `pending_day`), `bank` (`total`, `interest`), `periods[]` từng kỳ 12 tháng (kèm `moves[]` từng bước tính, `held`, `principal` cho ngăn Cách tính), `series` theo phiên, `rights_days` (ngày chốt quyền mua trong kỳ), `symbols[]` kèm `max_years`; mọi số là tỷ lệ trên vốn, không nhận số tiền; 409 `dividends_stale` khi có đợt chia chưa nhập, 404 `dividends_short` khi giá chưa đủ số năm ([chi tiết](dividend-deposit.md)) |
| POST | `/api/analysis/{symbol}/position-size` | Khối lượng theo mức lỗ chịu được, thân `{entry, stop, capital_vnd, risk_pct}`; chỉ tính, không lưu |
| GET, POST | `/api/analysis/{symbol}/notes` | Ghi chú của bạn trên biểu đồ (#113): đọc `{symbol, notes}`; thêm `{day, text, pos?, collapsed?, created?}`, `pos` là `{"1D"\|"1W": {bars, ratio}}`; 409 khi đủ 2.000 ghi chú |
| PATCH, DELETE | `/api/analysis/{symbol}/notes/{id}` | Sửa một phần (`text`, `day`, `pos`, `collapsed`), xóa; 404 khi không phải của mình |
| PUT | `/api/analysis/{symbol}/notes/collapsed` | Thu gọn hoặc mở mọi ghi chú của mã `{collapsed}` |
| POST | `/api/chart-notes/import` | Chuyển ghi chú cũ của trình duyệt `{notes: [{symbol, day, text}]}`, tối đa 200 mỗi lần, gọi lại không sinh bản trùng |
| GET, POST | `/api/analysis/{symbol}/drawings` | Nét vẽ của bạn trên biểu đồ (#106): đọc `?tf=1D\|1W` trả `{symbol, timeframe, drawings}`; lưu phần thay đổi `{tf, put: [{id, kind, a, b?, plain?, text?, dx?, size?, color?, box?}], remove: [id]}`, điểm là `{t, price, ref?}`; gửi lại không tạo trùng; 409 khi đủ 50 nét mỗi khung |
| PUT, DELETE | `/api/analysis/{symbol}/plan` | Lưu, xóa Kế hoạch của bạn theo tài khoản, thân `{entry, stop, risk_pct, notify_confirm, notify_stop, notify_change}`, không vốn; đọc bằng GET cùng đường dẫn, trường `my_plan` ([chi tiết](wyckoff-reading.md#lưu-và-báo-tin)) |
| GET | `/api/market?refresh=` | Trang thị trường: `close`, `change_pct`, `trend`, `conditions`, `returns`, `drawdown` (kèm `trough`, `trough_date`, `from_trough_pct`), `ytd` (`pct`, `from_close`, `from_date`: so đóng cửa cuối năm trước), `levels[]` (mốc kỹ thuật `ema_fast`, `ema_slow`, `sma_fast`, `sma_slow`, `peak`, `trough`, `ref`: `value`, `date`, `dist_pct` đóng cửa so mốc chia cho mốc, `reach_pct` mức cần đổi để chạm mốc chia cho đóng cửa), `bars`, `trend_segments`, `notices`, `cache_as_of`, `extended_days` (phiên đã đóng nối từ nến ngày DNSE khi `cache/` chậm hơn, cần khóa `WYCKOFF_DNSE_MD_*`) |
| GET | `/api/market/breadth` | Toàn thị trường cho trang VN-Index, từ giá cuối phiên trong `cache/` (`wyckoff/market_breadth.py`; phiên mới nhất có dưới 80% số mã của phiên trước, tức đang đồng bộ dở, thì vẫn dùng phiên trước, cả ở `/api/market/structure`): `session_day`, `stocks[]` (`s`, `n`, `ex`, `vn30`, `sec`, `c`, `r`, `p` %, `v`, `val` đồng ước tính bằng giá × khối lượng, `cap`, `st` trạng thái giá, `ctb` điểm đóng góp ước tính, `vr` khối lượng so TB20, `k` 20 giá đóng cửa gần nhất cho Xem nhanh), `scopes` (HOSE, VN30, UPCOM: trần, tăng, tham chiếu, giảm, sàn, `value`, `missing`), `sectors[]` (ngành theo `config/sectors.yaml`: `change` 1d/1w/1m, `value`, `value_ratio` so TB20, `rs` chênh % 1 phiên so VN-Index (điểm %), số mã tăng giảm, `spark`), `index_change` (% VN-Index các khung 1d/1w/1m), `perf` (bảng hiệu suất cùng kỳ của Xem nhanh: `index` % VN-Index 1/20/60 phiên, `to` ngày cuối, `windows` ngày đầu từng cửa sổ; cùng ngày đầu, ngày cuối với `stocks[].pf` của mã và `sectors[].perf` của ngành theo vốn hóa), `history` (60 phiên HOSE: tăng, giảm, `up_pct` % mã tăng, % trên MA20/50/200, `value` GTGD ước tính, `value_ratio` so TB20 của 20 phiên trước, tính ở server cho tab Sức khỏe), `health` (mã trên MA, đỉnh/đáy 250 phiên, thanh khoản so TB20, tỷ trọng 10 mã, số ngành tăng, phiên phân phối), `contribution` (`estimated` theo vốn hóa từ `cache/fundamentals.csv` so `actual` của VN-Index, `gainers`, `losers`), `foreign: null` (chưa có nguồn khối ngoại toàn thị trường), `brief` (nhận định phiên tất định từ số liệu trên: `day`, `title`, `summary`, `tone`, `items[]` loại `movers` / `breadth` / `liquidity` / `level`) |
| GET | `/api/market/foreign` | Khối ngoại toàn HOSE (#11, [data-source.md](data-source.md#khối-ngoại)), đồng, gồm thỏa thuận: `available`, `exchange`, `session_day`, `last` và `prev` (`buy`, `sell`, `net`; `prev` thêm `day`), `windows` (`5`, `20`, `60` phiên, null khi chưa đủ), `streak` (`side`, `sessions`, `net`, `at_least` khi chuỗi chạm phiên đầu có số), `gap` (phiên thiếu số gần nhất; `prev`, `windows`, `streak` không nối qua phiên này), `sessions[]` (tối đa 60 phiên), `top_buy[]` / `top_sell[]` (5 mã: `symbol`, `name`, `net`), `buyers`, `sellers`, `missing`. Chỉ phiên đã tải đủ mã |
| GET | `/api/market/structure` | Phía sau VN-Index, từ giá cuối phiên trong `cache/` (`wyckoff/market_structure.py`, đệm tới khi file nến đổi): `session_day`; `largest` (`s`, `weight_pct` vốn hóa HOSE); `windows[]` các mốc `ytd`, `peak`, `trough` (đóng cửa cao nhất, thấp nhất 250 phiên), `year` (mốc dưới 5 phiên thì bỏ), mỗi mốc có `t` và ba mảng % từ phiên gốc `index`, `median` (trung vị mã HOSE), `without_largest` (rổ vốn hóa bỏ mã lớn nhất, ước tính), `down_pct`, `below_index`, `up` / `down` mã tác động nhiều nhất (`points`, `pct`, `path` % từ phiên gốc, tối đa 60 điểm cho đường giá nhỏ), `estimated` và `actual` (điểm); `distribution` theo 1, 20, 60 phiên; `breadth_rank` (tỷ lệ mã trên SMA50 so 200 phiên); `rotation[]` ngành trừ VN-Index 60 và 20 phiên kèm `trail`; `drawdowns[]` đợt giảm từ 10% theo đóng cửa. Thiếu dữ liệu thì mảng rỗng, `largest` null |
| GET | `/api/macro?region=vn\|world` | Vĩ mô (#83): `as_of`, `updated` (ngày công bố mới nhất), `indicators` (mỗi thẻ: `latest` kèm `published`, `published_est`; `prev`, `change`, `change_kind` pt/pct/abs, `streak`, `extreme`, `spark` 24 kỳ, `source`) theo bố cục của tài khoản, `layout` (`cards`, `custom`, `defaults`), `catalog` (mọi chỉ số thêm được: `key`, `name`, `unit`, `freq`, `desc`), `summary` (Tóm tắt kỳ này mới nhất tới hôm nay: `day`, `points` (3 ý: `topic`, `label`, `tone` positive/cautious/event/neutral, `text`, `indicators`; bản cũ không có), `sentences`, `indicators`, `source` llm/template, `model`, `created`; null khi chưa có), `calendar` (Lịch công bố: `upcoming` 60 ngày tới, tăng dần, mỗi dòng `item`, `name`, `card`, `date`, `period`, `freq` M/Q/E, `estimated`, `source`, `note`, `days`; `recent` 30 ngày qua, mới nhất trước, thêm `status` published/missing/held và với published `value`, `unit`, `change`, `change_kind`; `ahead`, `back`, [macro.md](macro.md#lịch-công-bố)), `story` (Tổng quan: `headline`, `lead`, `caveat`; Việt Nam thêm `path`, `trade`, `position`; Thế giới thêm `moves`, `gap`, `curve`; [macro.md](macro.md#vĩ-mô-20)). Chỉ số đã công bố tới hôm nay. 422 vùng lạ |
| PUT | `/api/macro/layout` | Thân `{region, cards}`: bố cục thẻ theo thứ tự, `cards: null` về mặc định. Trả lại như `GET /api/macro`. 422 khi rỗng, trùng, mã ngoài danh mục của vùng ([macro.md](macro.md#bố-cục-thẻ)) |
| GET | `/api/macro/lab/{key}` | Tab Chỉ số: chuỗi theo tháng hoặc quý, thống kê từng khoảng 1, 3, 5, 10 năm và tất cả, các kỳ gần nhất; `key` nhận cả `vnindex`; 404 khi mã lạ ([macro.md](macro.md#chỉ-số-1)) |
| GET | `/api/macro/heat?region=vn\|world` | Bản đồ nhiệt: `lead`, `rows` với ô `[tháng, giá trị, bậc mức, bậc thay đổi, %, thay đổi]` ([macro.md](macro.md#bản-đồ-nhiệt)) |
| GET | `/api/macro/impact` | Tab Tác động: `factors`, `sectors`, `labels` ([macro.md](macro.md#tác-động)) |
| GET | `/api/macro/agenda` | Tab Lịch: `events` cả hai khu vực, `lead` ([macro.md](macro.md#lịch)) |
| GET | `/api/macro/series/{key}?mode=month\|year&start=YYYY-MM&end=YYYY-MM` | Chuỗi cho biểu đồ: `points` (`period`, `value`, `count`, `partial`; theo năm có `annual: true` khi là số cả năm của nguồn, GDP; `bar` là giá trị cột), `available`, `bar` (chuỗi vẽ thành cột ở trục trái khi xem theo năm: quy mô GDP tỷ USD, null với chỉ số khác), `stats` (kỳ cuối, cao nhất, thấp nhất, thay đổi; theo năm chỉ tính năm đủ kỳ, `partial_excluded`). Số ngày gộp theo tháng, theo năm gộp bằng `year_agg`. 404 mã lạ, 422 tham số sai |
| GET | `/api/today` | Trang Hôm nay trong một lần gọi: `as_of`, `session`, `headline`, `todos` (`items`, `count`, `partial`), `upcoming` (`rows`, `partial`) và các phần `account`, `market`, `symbols`, `cycle`, `learn`, `pulse`, `contest` dạng `{ok, data}` hoặc `{ok: false, detail, code}` ([chi tiết](#trang-hôm-nay)) |
| GET | `/api/portfolio` | Danh mục: `summary`, `rows` (mỗi dòng có `buys`: lệnh mua thêm, mới trước; `day_state`: màu của % trong phiên), `as_of`, `notices`, `warnings` |
| POST | `/api/portfolio` | `{symbol, quantity, cost, bought_on}`; 409 nếu mã đã có hoặc đã đủ số mã của gói (`code: "portfolio_full"`), 404 nếu mã không có dữ liệu |
| GET | `/api/watchlist` | Danh sách theo dõi (#43): `rows`, `count`, `limit`, `as_of`, `notices` ([chi tiết](watchlist.md)) |
| GET | `/api/watchlist/symbols` | `{symbols, limit}` cho nút Theo dõi, không phân tích |
| GET | `/api/watchlist/lists`, `/api/watchlist/lists/{id}` | Các danh sách của cột trái trang Phương pháp Wyckoff và nội dung một danh sách theo lượt quét mới nhất ([chi tiết](watchlist.md#các-danh-sách-ở-cột-trái)) |
| GET | `/api/journey` | Hành trình đầu tư (#95): XP, Ngọc đã nhận, chuỗi ngày học, lịch học 16 tuần, 5 chặng với trạng thái và nhiệm vụ, thưởng giữa đường ([chi tiết](journey.md#api)) |
| POST | `/api/feedback` | Hỗ trợ và góp ý (#99): lưu câu hỏi, đề xuất, báo lỗi kèm trang đang mở; cần `confirm: true`, chơi thử gửi được ([chi tiết](feedback.md#api)) |
| GET | `/api/notifications/summary` | Chuông thông báo (#101): số tin chưa đọc, từng nhóm kèm tin mới nhất ([chi tiết](notifications.md#api)) |
| GET | `/api/notifications` | Tin theo trang: `?nhom=&q=&trang-thai=&sap-xep=&truoc=&sau=&limit=` (trạng thái `chua-doc`, `da-doc`; `sap-xep=cu` cũ trước), trả `{items, next, total}` |
| GET | `/api/notifications/{id}` | Một tin kèm `data` chi tiết; tin của người khác: 404 |
| POST | `/api/notifications/{id}/read` | Đánh dấu đã đọc |
| POST | `/api/notifications/read-all` | Thân `{nhom?}`: đọc hết một nhóm hoặc tất cả, trả `{updated, ids}` |
| POST | `/api/notifications/unread` | Thân `{ids}`: hoàn tác đọc hết, đưa các tin về chưa đọc, trả `{updated}` |
| POST | `/api/journey/{stage}/claim` | Nhận thưởng chặng đã xong, kèm thưởng giữa đường (409 khi chưa xong, nhận lại không cộng thêm) |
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
| GET | `/api/paper` | Đầu tư giả lập (#85): `capital`, `cash`, `locked`, `pending_cash`, `available_cash`, `stock_value` (đóng cửa gần nhất trong cache, giá khớp trực tiếp khi `live_prices`), `total`, `pnl_vnd`, `pnl_pct`, `positions[]` (`quantity`, `available`, `pending`, `locked`, `avg_cost` gồm phí mua, `close`, `price` (giá dùng để tính: giá khớp trực tiếp khi có), `price_source` (`live` / `close`), `price_at`, `market_value`, `unrealized_vnd`, `realized_vnd`, `day_pnl_vnd` (lãi lỗ trong phiên), `rule_count`, `exit` nhãn Chốt lãi / Chốt lỗ), `orders[]` (lệnh chờ và lệnh đặt, chốt hôm nay; mỗi lệnh có `tag`, `tag_label` lý do vào lệnh, `live_until` mốc khớp trong phiên, `limit_price` giá LO của phần còn lại khi lệnh MTL đã gặp giá thị trường), `resets`, `live_matching` (lệnh LO, MTL khớp trong phiên qua WebSocket, [chi tiết](paper-trading.md#khớp-trong-phiên)), `live_prices` (giá danh mục đang theo giá khớp trực tiếp), `day_pnl_vnd` (lãi lỗ trong phiên của danh mục, `null` khi thiếu giá trực tiếp), `config` (có `reason_tags.buy[]`, `reason_tags.sell[]` gồm `id`, `label`); tạo tài khoản 100 triệu ở lần gọi đầu. Tiền tính bằng đồng ([chi tiết](paper-trading.md)) |
| GET | `/api/paper/quote/{symbol}?kind=LO` | Sàn, phiên áp dụng, `not_before`, giá tham chiếu (`ref_source`: `secdef` của DNSE cho phiên hôm nay, `close` là đóng cửa phiên trước trong cache), trần, sàn, loại lệnh sàn nhận (`kinds`: LO, MTL, ATO, ATC), `kind_issue` (vì sao lúc này chưa nhận MTL, còn lại null); 422 chưa xác định được sàn hoặc chưa có giá đóng cửa phiên trước |
| POST | `/api/paper/orders/check` | Kiểm tra lệnh `{symbol, side, kind, price?, quantity}` không lưu: `checks[]` (`kind`, `lot`, `tick`, `band`, `power`, `open`; MTL thêm `session` giờ nhận lệnh; tài khoản giải thêm `contest` đầu danh sách khi lệnh ngoài thời gian giải), `ok`, `lock_vnd`, `lock_shares`, `quote`. Gửi kèm `loss_pct`, `profit_pct` (tùy chọn) để tính mức chốt; trả thêm `impact`: tiền, khối lượng, giá vốn, tỷ trọng trước và sau, giá hòa vốn, lãi lỗ ở mức chốt ([chi tiết](paper-trading.md#ảnh-hưởng-của-lệnh)) |
| POST | `/api/paper/orders` | Đặt lệnh `{symbol, side, kind, price?, quantity, tag?}` (201, lệnh `pending`); `tag` là lý do vào lệnh theo chiều ([chi tiết](paper-trading.md#lý-do-vào-lệnh)), sai chiều trả 422; 422 kèm lý do khi không qua kiểm tra; tối đa 60 lần một phút |
| DELETE | `/api/paper/orders/{id}` | Hủy: trước giờ áp dụng thì `canceled` ngay, trong phiên thì ghi `canceled_at`, job sau phiên chốt; 404 không phải của mình |
| POST | `/api/paper/orders/{id}/modify/check` | Kiểm tra sửa lệnh LO đang chờ, không lưu: thân `{price, quantity}` (`quantity` là tổng muốn có); trả `{checks, ok, lock_vnd, lock_shares}`; 409 khi không sửa được (đã khớp xong, đã hủy, không phải LO, phiên đã đóng, `quantity` không lớn hơn phần đã khớp `done`) ([chi tiết](paper-trading.md#sửa-lệnh)) |
| POST | `/api/paper/orders/{id}/modify` | Sửa lệnh: thân `{price, quantity, confirm: true}`; hủy phần chưa khớp của lệnh cũ, trả lệnh mới 201 (`replaces` là id lệnh cũ); 422 khi lệnh cũ vừa khớp thêm lúc sửa làm lệnh mới không còn đủ tiền, cổ phiếu hay vượt tỷ trọng (không ghi gì); 409 như lúc kiểm tra. Lệnh trong `/api/paper`, `/api/paper/orders` có thêm `replaced_by`, `prior_filled` (phần các lệnh cũ trong chuỗi sửa đã khớp), `done` (`prior_filled` + `filled`, số ở cột Đã khớp); `remaining`, `lock_vnd`, `lock_shares` chỉ tính phần còn khớp được |
| GET | `/api/paper/orders?status=all\|open\|done` | Sổ lệnh của tài khoản ảo hiện tại |
| GET | `/api/paper/history?period=&symbol=` | `review` (số liệu, thương vụ theo kỳ `1m`, `3m`, `quarter`, `all` và mã; [chi tiết](paper-trading.md#lịch-sử)), `statement[]` (sao kê có số dư), `as_of`, `ledger[]` (sổ cái tiền: `at`, `kind`, `amount`, `order_id`, `fill_id`, `symbol`, `side`, `quantity`, `price` của lần khớp cho cột Chi tiết), `fills[]`, `realized[]`, `realized_total`, `reasons` (`rows[]`: `tag`, `label`, `orders`, `closed`, `wins`, `realized_vnd` theo FIFO; `realized_total`, `min_closed`) |
| GET | `/api/market/session` | Phiên hiện tại của VN-Index cho trang Thị trường (`wyckoff/market_session.py`): `session_day`, `current_day`, `session_status` (`live`, `closed`), `as_of`, `unit` (`shares`), `bucket_minutes` (5), `prev_day`, `first_t` (mốc đầu tiên có dữ liệu, sau 09:15 thì trang ghi "Dữ liệu từ HH:mm"), `liquidity` (khối lượng khớp cộng dồn theo mốc 5 phút: `labels`, `today`, `prev`, `avg` trung bình 20 phiên trước cùng mốc, null khi dưới 10 phiên; `sessions` số phiên có dữ liệu, `sessions_target` 20; `compare` là mọi số so sánh lấy tại cùng một mốc: khung 5 phút đã chạy xong gần nhất trước giờ hiện tại trừ 5 phút, gồm `t` (giờ bắt đầu khung), `until` (giờ kết thúc khung, nhãn "tới HH:mm" trên trang; từ 14:45 là ATC nên bằng `t`), `volume`, `avg`, `prev`, `avg_sessions` (số phiên thật tại mốc đó), `ratio_pct`, `vs_prev_pct` (hiện tại ÷ mốc × 100), `avg_change_pct`, `prev_change_pct` (mức chênh = tỷ lệ − 100, tính từ số gốc; câu trên trang "đạt 87,6% TB20 cùng giờ, thấp hơn 12,4%" dùng chung `vs_base` / `fmtVsBase`), `diff_avg`, `diff_prev`; null khi chưa có khung nào xong; `live` là số mới nhất gồm khung đang chạy `t`–`until`, `volume`, `complete`, chỉ để xem, không đem chia), `brief` (nhận định tất định của phiên: `day`, `at`, `title`, `summary`, `tone`, `assess[]` mức đánh giá `index` / `breadth` / `liquidity` gồm `label`, `value`, `tone`, `detail`, `watch[]` tối đa 3 điều kiện quan sát dạng "Chủ đề: câu hỏi có số" (Độ rộng, Thanh khoản, Kỹ thuật: mốc EMA/SMA gần nhất trong 3%, khoảng cách = (mốc − điểm hiện tại) ÷ điểm hiện tại; trong phiên hỏi "tới cuối phiên", sau đóng cửa hỏi "ở phiên kế tiếp"); số thanh khoản lấy từ `compare`; độ rộng chỉ dùng khi cùng phiên; giữ sau giờ đóng cửa; null khi thẻ khác phiên). Nến phút chỉ số DNSE, phiên đã đóng giữ trong RAM |
| GET | `/api/market/profile?from=&to=` | Khối lượng theo vùng điểm của VN-Index cho biểu đồ kỹ thuật (`wyckoff/market.py::volume_profile`): `from`, `to` (phiên thật trong khoảng), `sessions`, `low`, `step`, `volumes[]` (36 vùng từ thấp lên cao), `top` (`low`, `high` của vùng nhiều nhất). Ước tính: khối lượng mỗi phiên rải đều trên biên độ cao thấp. Không có phiên nào thì 404 |
| GET | `/api/market/intraday-5d` | Khung 5D của biểu đồ VN-Index (`wyckoff/market_session.py::multi_day_view`): `bucket_minutes` (15), `requested` (5), `complete` (false khi nguồn thiếu phiên, không tự điền), `session_status`, `as_of`, `sessions[]` (cũ trước: `day`, `points[]` `t` HH:MM đầu khung, `open`, `high`, `low`, `close`, `volume`). Phiên đã đóng dùng chung đệm nến phút với `/api/market/session`, phiên hôm nay ghép REST và luồng; không có khung nghỉ trưa. Từ 14:30 tới trước 14:45 nguồn ghi chỉ số tạm tính của đợt ATC, server chỉ giữ giá mở phút 14:30 (`market_indices.settled`, dùng cho cả thẻ chỉ số). Không vẽ EMA, SMA trên khung này (các đường tính theo phiên ngày) |
| GET | `/api/market/indices-intraday` | Thẻ 4 chỉ số trên Bảng giá: `session_day`, `session_status` (`live`, `closed`), `bucket_minutes`, `indices[]` (`id` VNINDEX, VN30, VN100, UPCOMINDEX; `group` lọc Bảng giá; `ref_index`, `current_index`, `change`, `change_pct`, `total_volume`, `total_value` (đồng, ước tính, null khi khác phiên), `breadth` (`advances`, `ceilings`, `unchanged`, `declines`, `floors`), `breadth_session`, `stale`, `points[]` (`t` HH:MM đầu khung, `index` đóng cửa khung, `open`, `high`, `low` của khung, `volume`), `points_day`, `day_ohlc` (`open`, `high`, `low` trong phiên: nến phút REST ghép cao, thấp của tick realtime), `extremes` (`high`, `low`: `value` bằng `day_ohlc`, `t` khung 5 phút đầu tiên chạm mức đó, null khi mức chỉ có trong số của sàn mà không nến phút nào chạm tới, thường trước 09:15; biểu đồ 1D vẽ dấu tại đúng mức giá khi có `t`, không thì đường ngang nét đứt), `previous_session` (hôm nay chưa có nến: đường điểm và số của phiên liền trước), `source` (`realtime`: số trong phiên từ WebSocket DNSE, giá trị thật `value_estimated: false`, độ rộng trong phiên; `rest`), `updated`); nến phút chỉ số DNSE, độ rộng từ giá cuối phiên trong `cache/` ([paper-trading.md](paper-trading.md#thẻ-chỉ-số)) |
| GET | `/api/paper/board?group=&list=&account=` | Tab Bảng giá (`group`: `all`, `vn30`, `vn100` (rổ `vn100_symbols`), `hose`, `upcom`, `held`, `list` kèm `list=<id danh mục hoặc held>`): `liquidity` (ngưỡng thanh khoản UPCOM và mã từ HNX sang), `session_day`, `rows[]` (`symbol`, `name`, `exchange`, `session`, `stale`, `price`, `ref`, `floor`, `ceiling`, `change`, `change_pct`, `volume`, `high`, `low`, `price_state`, `high_state`, `low_state`, `bid[]` / `offer[]` (3 mức `price`, `qty`, `state`), `last_qty`, `foreign` (`buy`, `sell`, `room`), `live`, `held`, `vn30`, `sector`, `volume_pct`, `value`, `bid_total`, `offer_total`, `foreign_net`), giá cuối phiên từ `cache/`, bước giá và nước ngoài từ ảnh chụp cuối phiên cùng phiên (trong phiên admin thấy trực tiếp) ([paper-trading.md](paper-trading.md#bảng-giá)) |
| GET | `/api/paper/lists?account=` | Danh mục ở Bảng giá: `lists[]` (`id`, `name`, `locked`, `count`, `symbols[]`) với Nắm giữ (`id` = `held`, khóa) đứng đầu rồi danh mục tự tạo; `limits` (`lists`, `symbols`, `name`) ([paper-trading.md](paper-trading.md#danh-mục-bảng-giá)) |
| POST | `/api/paper/lists` | Tạo danh mục `{name}` (201); 409 trùng tên, đủ 10 danh mục, tên "Nắm giữ"; 422 tên rỗng hoặc quá dài |
| PUT, DELETE | `/api/paper/lists/{id}` | Đổi tên `{name}`, xóa (204); `held` trả 409, danh mục của người khác trả 404 |
| POST, DELETE | `/api/paper/lists/{id}/symbols`, `/api/paper/lists/{id}/symbols/{mã}` | Thêm `{symbol}` (mã phải có trong bảng giá, 422 nếu không; 409 trùng hoặc đủ 100 mã), bỏ mã; trả danh mục sau khi đổi |
| GET | `/api/paper/portfolio?account=` | Tab Danh mục: số tổng như `/api/paper`, `cash_pct`, `by_symbol[]` (như `allocation` của tab Tài sản), `capital`, `pnl_vnd`, `pnl_pct`, `pending_cash`, `stock_pct`, `nav[]` (`date`, `nav`, tối đa 30 phiên), `review[]` (`kind`: `loss_met`, `profit_met`, `loss_near`, `profit_near`, `unchecked`, `no_loss`; `symbols`, `label`, `trigger`, `value`), `positions[]` (vị thế như `/api/paper` thêm `exchange`, `rules` (như `/api/paper/rules`), `rules_as_of`, `unchecked`, `loss`, `profit` với `trigger`, `pct`, `gap_pct`, `pnl_vnd`, `pnl_pct`; `opened`, `sessions`, `arrives_at`, `beta`, `chart[]` 90 phiên (`date`, `close`, `volume`, `up`), `marks[]`), `closed`, `max_rules`, `near_pct`, `fee_pct`, `sell_tax_pct` ([chi tiết](paper-trading.md#danh-mục)) |
| GET | `/api/paper/rebalance?account=` | Cân tỷ trọng theo tỷ trọng đã lưu: `rows[]` (`symbol`, `current_pct`, `target_pct`, `waiting`, `side`, `quantity`, `price`, `value`, `cost`, `status`: `none`, `small`, `not_arrived`, `no_price`, `order`; `limited`, `after_pct`), `buy_vnd`, `sell_vnd`, `cost_vnd`, `repay_vnd`, `cash_now`, `waiting_sell_vnd`, `cash_after`, `cash_after_pct`, `orders`, `target_sum`, `over`, `ok`, `wait_sell`, `saved`. Không đặt lệnh; tài khoản giải đã đóng trả 409 ([chi tiết](paper-trading.md#cân-tỷ-trọng)) |
| POST, PUT | `/api/paper/rebalance?account=` | Thân `{targets: {mã: %}}` (0 tới 100, mã không giữ thì bỏ qua). POST chỉ tính, PUT lưu (thay toàn bộ); trả như GET |
| GET | `/api/paper/scenario?account=` | Thử kịch bản: `symbols[]` (`symbol`, `value`, `beta`), `missing[]`, `steps[]` (`shock` -20 tới 20, `values[]`, `total`, `total_pct`, `nav`, `index_level`), `correlation` (`symbols`, `matrix`, `top`), `held`, `effective` ([chi tiết](paper-trading.md#thử-kịch-bản)) |
| GET | `/api/paper/assets?period=&account=` | Tab Tài sản (`period`: `7d`, `1m`, `3m`, `quarter`, `all`; mặc định `1m`): `series[]` (`date`, `nav`, `vnindex` quy đổi, `pct`, `index_pct`, `drawdown_pct`, `index_drawdown_pct`), `opened`, `traded`, `trades[]`, `incoming[]`, `risk`, `kpi` (`nav`, `change`, `change_pct`, `peak`, `peak_date`, `max_drawdown_pct`, `max_drawdown_date`, `index_change_pct`, `gap_pct`, `index_date`, `day` phiên mới nhất), `allocation` (`slices[]` cổ phiếu, tiền khả dụng, chờ về, phong tỏa; `by_symbol[]` cho biểu đồ tròn, `top3_pct`, `gross`, `debt`, `nav`, `holdings[]` kèm tên công ty), `attribution` (`rows[]` đã chốt, tạm tính, phí thuế, lãi vay cộng bằng `total`; `by_symbol[]`), `daily[]` mới nhất trước ([paper-trading.md](paper-trading.md#tài-sản)) |
| — | Margin (#85) | Không có route riêng: lệnh mua gửi `margin: true` ở `/api/paper/orders` và `/orders/check` (tài khoản Tập luyện, mã được cấp margin; khác thì dòng kiểm tra `margin` không đạt), lệnh trả `use_margin`. `GET /api/paper` có `margin` (dư nợ, lãi tạm tính một ngày `daily_interest`, NAV, `rtt_pct`, `status` `safe` / `call` / `force_sell`, `power_marginable`, ngưỡng; `allowed` false ở tài khoản giải), `debt` và `margin_debt` từng vị thế; báo giá, kiểm tra lệnh có `margin_ratio_pct`, `margin_vnd`; sổ cái có `margin_symbol` ([paper-trading.md#margin](paper-trading.md#margin)) |
| POST | `/api/paper/reset` | Đặt lại vốn `{confirm: true}`: hủy lệnh chờ, đóng tài khoản cũ (giữ lịch sử), mở tài khoản mới |
| GET | `/api/stocks/{symbol}/summary` | Popup Thông tin trên biểu đồ Đặt lệnh: `name`, `exchange`, `industry`, `shares`, `market_cap` (đồng), `eps_ttm` (đồng), `eps_period`, `pe` (null khi EPS ≤ 0 hoặc chưa có), `fundamentals_updated`, `price`, `as_of`, `low_52w`, `high_52w` (nghìn đồng), `avg_vol_20d`, `atr` (nghìn đồng), `atr_pct`, `perf_1m`, `perf_3m` (%); cho tab Tổng quan của Phân tích cơ bản thêm `change`, `change_pct` (so với phiên trước), `book_value_per_share` (đồng), `pb` (null khi chưa có báo cáo tài chính hoặc vốn chủ âm). Cơ bản từ `cache/fundamentals.csv`, còn lại từ nến ngày đã đóng trong `cache/`; 404 mã chưa có dữ liệu hoặc chỉ số, 422 mã sai. Phiên chơi thử (#88) đọc được |
| GET | `/api/stocks/{symbol}/foreign` | Khối ngoại của một mã (#11): các trường chung của `/api/market/foreign` (`available` tới `sessions`), `since` (phiên đầu có số, không trước nến đầu tiên của mã), `synthetic` (mã DEMO). Chỉ số và mã ngoài `cache/` trả 404 |
| GET | `/api/stocks/{symbol}/financials?period=quarter\|year` | Trang Phân tích cơ bản (#100, [financials.md](financials.md)): `available` (false khi mã chưa có báo cáo), `template`, `supported` (chỉ `DN`), `periods` (8 quý hoặc 5 năm), `detail` (bốn tab báo cáo theo từng kỳ: `periods` mỗi kỳ có `income`, `balance`, `cash`; `margins`, `cash_series`, `signals`, `ratios`; null khi chưa có kỳ nào), `income` (`waterfall` mỗi bước kèm `per100`, `series`, `kpis`), `balance` (`assets`, `sources` kèm `pct`, `series`, `history`), `cashflow` (`bridge`, `series`, `cfo_ttm`, `net_profit_ttm`, `cfo_to_profit`), `ratios` (ROE, ROA), `signals` (`status` flag/ok/na, `metrics`, `rule`, `lesson`), `overview` (thẻ Bức tranh nhanh của tab Tổng quan: số 12 tháng, so cùng kỳ, ROE, ROA, `flagged`, `spark` 8 kỳ; null khi không có kỳ), `brief` (chế độ quý: `story`, `dupont`, `quality` cho tab Tổng quan, null khi chưa hỗ trợ), `tables` (ba báo cáo đầy đủ). Tiền bằng đồng (số nguyên); 422 `period` sai |
| GET | `/api/stocks/{symbol}/implied-growth` | Tab Định giá ngược ([financials.md](financials.md#định-giá-ngược)): `available` (false kèm `reason` `missing` / `loss`), `price`, `eps_ttm`, `pe`, `past_growth`, `returns`, `pes`, `years`, `grid[năm][mức lãi][P/E]` (% lợi nhuận phải tăng mỗi năm), `defaults`, `table_returns`, `table_pes`; 404 mã chưa có giá |
| GET, PUT, DELETE | `/api/stocks/{symbol}/thesis` | Luận điểm của mình ([financials.md](financials.md#luận-điểm-của-bạn)). GET: `metrics` (chỉ số, số hiện tại), `label`, `thesis` hoặc null. PUT thân `{note, conditions: [{metric, op: gte\|lte, value}]}`; 422 khi rỗng, thừa trường, quá dài; 409 quá 50 mã. DELETE trả 204, chưa có thì 404 |
| GET | `/api/paper/rules/preview` | Xem trước quy tắc chưa lưu: `?symbol&kind&value&side&vol_min&min_sessions&period`, như `/api/rules/preview` của Nắm giữ nhưng theo vị thế của tài khoản ảo (`?account=`). Thêm `held`, `as_of`, `cost` (giá vốn đang dùng), `close`, `near_pct`, `assumed_cost` (chưa giữ mã, loại theo giá vốn: tính như mua ở giá đóng cửa gần nhất), `trigger`, `trigger_mode` và `tick_bands` (mức kích hoạt làm tròn theo bước giá, xem `/api/paper/rules`); chưa giữ mà loại cần ngày mua thì chỉ có `note`. Không lưu; 422 loại không tính từ chuỗi giá, giá trị sai, mã chưa có dữ liệu |
| GET | `/api/paper/rules/{symbol}` | Quy tắc bán của mã trong tài khoản ảo (#85 bước 6): `rules[]` (như quy tắc ở Nắm giữ, có `met`, `near`, `threshold`), `exit`, `as_of`, `held` (đang giữ thì chấm từ phiên mua đầu, theo giá vốn ảo), `max`, `catalog` (chỉ loại tính từ chuỗi giá) |
| POST | `/api/paper/rules` | `{symbol, kind, value?, side?, vol_min?, min_sessions?, period?}` (201); 422 loại không tính từ chuỗi giá, giá trị sai, quá 10 quy tắc một mã; 409 tài khoản giải đã đóng; trùng hệt thì trả quy tắc cũ |
| GET | `/api/paper/rules` | Tab Quy tắc bán: mỗi quy tắc có giá có thêm `trigger` (mức kích hoạt làm tròn theo bước giá của sàn, chỉ để hiển thị; `met`, `near`, `gap_pct` vẫn theo `threshold`) và `trigger_mode` (`up`, `down`, `below`); `positions[]` (mã đang giữ của tài khoản `?account=`: `name` (tên công ty, có thể null), `quantity`, `available`, `avg_cost`, `close`, `opened`, `pnl_vnd`, `pnl_pct` và trạng thái như `/api/paper/rules/{symbol}`), `pending[]` (mã có quy tắc đặt trước, chưa giữ), `max`, `near_pct`, `closed` (tài khoản giải đã đóng), `catalog` |
| PUT | `/api/paper/rules/{id}` | Sửa thông số quy tắc của tài khoản `?account=`, cùng thân với POST; mã không đổi (khác mã 422). 404 không phải của mình hoặc của tài khoản khác; 409 tài khoản giải đã đóng; 422 trùng hệt quy tắc khác của mã, loại không tính từ chuỗi giá, giá trị sai |
| DELETE | `/api/paper/rules/{id}` | 204, theo tài khoản `?account=`; 404 không phải của mình hoặc của tài khoản khác; 409 tài khoản giải đã đóng |
| GET | `/api/paper/trades/{id}` | Một thương vụ (id lệnh mua) kèm `prices[]` quanh lúc giữ, `unit_cost`, `after`; không phải của mình: 404 |
| PUT | `/api/paper/trades/{id}/note` | `{note}` tối đa 500 ký tự, trống là xóa |
| GET | `/api/paper/export/orders`, `/api/paper/export/fills`, `/api/paper/export/trades?period=&symbol=`, `/api/paper/export/assets?period=` | CSV sổ lệnh, lệnh khớp, tài sản ròng từng phiên của tài khoản ảo hiện tại (`dau-tu-gia-lap-so-lenh-<ngày>.csv`, `dau-tu-gia-lap-lenh-khop-<ngày>.csv`; [chi tiết](paper-trading.md#xuất-csv)) |
| GET | `/api/paper/chart/{symbol}` | Biểu đồ: `bars` (toàn bộ lịch sử như trang Cổ phiếu, `t, o, h, l, c, v`), `fills` của chính người dùng, `pending` (giá đặt lệnh chờ), `avg_cost`, `quote` (trần, sàn); thêm `ema` (EMA 20, 50 do server tính) và `quantity` ở mỗi lệnh chờ; `day_state`: trần, sàn của phiên cuối trong `bars`, để tô màu giá khi không có giá trực tiếp |
| GET | `/api/paper/candles/{mã}` | `symbol`, `candles` (`t`, `o`, `h`, `l`, `c`, `v`): 60 nến ngày đã đóng gần nhất từ `cache/` cho ngăn chi tiết của Bảng giá; không có nến thì 404 |
| GET | `/api/paper/sparks?symbols=HPG,FPT` | `sparks`: giá đóng cửa các phiên gần nhất theo mã (tối đa 100 mã, mã không có nến thì bỏ), không có dữ liệu tài khoản; cho đường giá nhỏ ở cột mã trang Đặt lệnh |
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
| GET, POST | `/api/leagues` | Giải nhóm (#102): danh sách của tôi `{leagues, nickname, options}`; tạo giải `{name, description?, duration, start?, capital, format, max_weight_pct, late_join, max_members, crest?}` (201; `crest` 0 – 7 là huy hiệu nhóm) ([chi tiết](private-league.md#api)) |
| GET, PATCH | `/api/leagues/{code}` | Trang giải, sảnh chờ: luật, `member_list`, `agreed`, mã mời (chủ giải); sửa luật trước phiên đầu (chủ giải); 404 khi không phải thành viên |
| GET | `/api/leagues/invite/{mã mời}` | Trang mời: thông tin giải, `joined`, `can_join`, `join_issue`; 20 lần một giờ |
| POST | `/api/leagues/invite/{mã mời}/join`, `/api/leagues/{code}/rules` | Vào giải, đồng ý luật mới `{accept_rules: true, rules_version}`; 409 luật đã đổi hoặc không còn nhận người |
| POST | `/api/leagues/{code}/invite-code`, `/kick`, `/leave`, `/end`, `/cancel` | `{confirm: true}`: mã mời mới, mời ra `{nickname}`, rời giải, kết thúc sớm, hủy giải |
| GET | `/api/leagues/{code}/board` | Bảng phiên mới nhất: biệt danh, hạng, điểm, ROI, sụt giảm, huy hiệu, VN-Index cùng kỳ; không có tổng tài sản, mã, lệnh |
| GET | `/api/leagues/{code}/feed` | Bảng tin `{items, reactions, phrases}`: tin vào giải, khớp lệnh, lên hạng, huy hiệu kèm cảm xúc, câu chọn sẵn; không có mã, giá, tài khoản |
| POST | `/api/leagues/{code}/feed/react` | `{key, kind}`: bật, tắt cảm xúc hoặc câu chọn sẵn, trả tin sau khi đổi; 404 tin không có |
| GET | `/api/leagues/{code}/summary` | Tổng kết sau khi giải đóng (409 khi chưa): bảng chung cuộc, `best_trade`, `lessons`, `portfolios` (mã, tỷ trọng % của người tự bật), `show_portfolio`, `shares` |
| PUT | `/api/leagues/{code}/me` | `{show_portfolio}`: cho nhóm xem danh mục cuối giải |
| POST, GET | `/api/leagues/{code}/share`, `/shares` | Thẻ chia sẻ giải nhóm (`{confirm: true}`), thẻ của mình |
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
| GET | `/api/scan`, `/api/scan/history`, `/api/scan/candles`, `/api/scan/status`; POST `/api/scan`, `/api/scan/stop` | Lọc cổ phiếu: kết quả quét, lịch sử các phiên quét, nến nhỏ, chạy quét nền ([chi tiết](screener.md#api)) |
| GET, POST, PUT, DELETE | `/api/filters`, `/api/filters/{id}`; PUT `/api/filters/{id}/notify` | Bộ lọc đã lưu, công tắc [báo ở chuông](screener.md#báo-ở-chuông) |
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
| POST | `/api/courses/{course_id}/{lesson_id}/quiz/check`, `.../chapters/{number}/quiz/check` | Chấm một câu `{question, choice}` để hiện phản hồi ngay, không lưu ([course.md](course.md#api)) |
| GET, PUT | `/api/account/course-waitlist` | Nhận thông báo khi mở khóa sắp ra mắt: `{courses}`; PUT `{course, on}` ([course.md](course.md#giao-diện)) |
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

## Trang Phương pháp Wyckoff

`/co-phieu/<mã>`, dựng lại ngày 29/12/2026 theo mockup Wyckoff Pro V4 người dùng chọn (hoàn thiện theo bản V4.1), thay bố cục Wyckoff Workspace (10/12/2026). Mã nguồn `web/components/wyckoff-pro/`; số liệu ở khóa `pro` của view model, do `wyckoff/web/wyckoff_pro.py` tính hết, giao diện chỉ hiện. Lớp chỉ ghi nhận: không đổi pha, tin cậy hay backtest; đặt ngoài `viewmodel.py` vì sửa file đó là đổi `engine_id` của lượt quét.

Bố cục là một lưới (`Pro.module.css`), từ trên xuống:

1. **Thanh mã** (`QuoteBar`): mã, sàn, ngôi sao theo dõi cùng hàng, tên công ty ở dưới, giá (màu bảng điện: trần tím, sàn xanh lơ, từ `pro.quote.state`, chỉ 1D), Cao / Thấp, Khối lượng, So với TB20, Phiên gần nhất. Cạnh giá là Mua / Bán (#72, chỉ khi bật). Bên phải luôn là một hàng năm nút theo đúng thứ tự **Đa khung**, **Backtest**, **Scanner**, **Ghi chú**, **Tạo cảnh báo**; hẹp thì cả hàng xuống dưới giá, không tách làm hai hàng. Trong phiên hoặc giữa tuần (khung 1W) ô TB20 ghi "Chờ hết phiên", "Chờ hết tuần" vì khối lượng chưa đủ để so. Không có hàng menu riêng của trang.
2. **Watchlist** (`ProWatchlist`, cột trái): ô chọn danh sách (Theo dõi, VN30, Nắm giữ, Nắm giữ giả lập, danh mục tự tạo, ngành; [watchlist.md](watchlist.md#các-danh-sách-ở-cột-trái)), ô tìm mã, lọc theo pha, nút Quét tín hiệu. Danh sách trống có nút để làm tiếp (Thêm mã đang xem, Xem VN30, Xóa bộ lọc).
3. **Biểu đồ** (`ProChart`): khung 1D / 1W, năm lớp Vùng giá, Sự kiện, Khối lượng, Mẫu hình ([LTSR](ltsr.md#hiển-thị), mặc định tắt), Pha, nút [Chỉ báo](#chỉ-báo-trên-biểu-đồ), Trực tiếp (#70, chỉ khi bật), **Tập trung** (phím F, Esc để thoát). Dòng OHLC có trạng thái dữ liệu (Trực tiếp, Mất kết nối, Dữ liệu cuối phiên, Dữ liệu dừng ở ngày nào, Dữ liệu tổng hợp) và nút Phân tích lại. Rê hoặc bấm nhãn sự kiện thì hiện tên, giá, khối lượng và một câu giải thích; [ký hiệu trên cột khối lượng](#ký-hiệu-khối-lượng) cũng vậy.
4. **Thanh công cụ vẽ** (`DrawRail`, cạnh trái biểu đồ): xem [Công cụ vẽ](#công-cụ-vẽ).
5. **Hai thẻ kịch bản** (`ScenarioCards`): điểm hỗ trợ, điều kiện theo giá đóng cửa và khối lượng, dòng "Điểm hỗ trợ theo quy tắc" luôn hiện cạnh thanh điểm, trạng thái (`status`), khoảng cách từ giá đóng cửa tới mốc, ba nút Căn cứ, Ẩn / Vẽ đường, Cảnh báo. Hai thẻ và hai đường nét đứt trong vùng "DỰ ĐOÁN" bên phải nến cuối **mặc định ẩn**; bấm "Hiện hai kịch bản" ở chân biểu đồ mới hiện cả hai, "Ẩn tất cả" thì ẩn lại (30/12/2026). Đổi mã giữ nguyên lựa chọn, tải lại trang thì về ẩn. Màn hẹp: mục Kịch bản của thanh chuyển vẫn hiện thẻ, đường chưa vẽ. Đường này là hình minh họa tới mốc giá, không phải dự báo; dòng chú thích dưới biểu đồ và dòng OHLC khi rê vào vùng đó đều nói vậy.
6. **Cột phân tích** (`AnalysisPanel`): **Tổng quan** (giai đoạn, vòng điểm của kịch bản ưu tiên, năm pha, thẻ kịch bản ưu tiên kèm Điều kiện còn thiếu, Cán cân cung cầu chia theo màu nến, Dữ liệu đối chiếu, hai sự kiện mới nhất), **3 quy luật** (`diagnosis.laws`, cuối tab là mục [Động lượng](#động-lượng-rsi-macd)), **Mức giá** (khoảng cách từ giá đóng cửa tới kháng cự, hỗ trợ, đỉnh và đáy 20 phiên), **Sự kiện** (đủ bản đồ sự kiện, Thuật ngữ). Nút Hỏi Wyckoff AI ở đáy cột; mở hộp đó mới gọi phần diễn giải. Tab thứ năm **Mẫu hình** (`PatternPanel`) là [mẫu hình LTSR](ltsr.md#hiển-thị), nhận link `?mau-hinh=1`.

### Chỉ báo trên biểu đồ

Nút **Chỉ báo** ở hàng nút biểu đồ (kèm số đang dùng) mở hộp chọn có ô tìm, danh sách Đang dùng (đổi chu kỳ, xóa) và danh sách để thêm. Mặc định không dùng chỉ báo nào; lựa chọn nhớ trên trình duyệt (`wyckoff:pro:indicators`), áp cho mọi mã, khung 1D và 1W.

| Chỉ báo | Chỗ vẽ | Tham số mặc định |
|---|---|---|
| EMA cặp nhanh và chậm (nhiều cặp) | Vùng nến, chấm tại phiên hai đường cắt nhau | 10/20 (thêm tiếp: 20/50, 50/200) |
| SMA (nhiều đường) | Vùng nến | 50 (thêm tiếp: 20, 200) |
| Dải Bollinger | Vùng nến | 20 phiên, 2 độ lệch chuẩn; đường giữa nét đứt |
| Volume Profile | Cột ngang theo mức giá ở mép trái vùng nến, đường POC | 120 nến, 24 mức |
| RSI, MACD | Làn dưới khối lượng | 14 / 12, 26, 9 (% giá) |

Volume Profile là ước tính (khối lượng mỗi nến rải đều trên biên độ cao thấp, cùng hàm với biểu đồ VN-Index), tính trên số nến cuối đã chọn (20–500, 10–60 mức), không đổi theo đoạn đang xem; cột đậm màu xanh là vùng giá trị chứa 70% khối lượng quanh mức nhiều nhất (POC).

Tối đa 8 chỉ báo, chu kỳ 2–250, độ lệch chuẩn 0,5–5. Số do server tính: `GET /api/analysis/{mã}/indicators?tf=&ids=ema-10-20,bb-20-2,macd-12-26-9` (`wyckoff/chart_indicators.py`), cùng thứ tự với `bars`, tính lượt xem như `/api/analysis`. Tên và số của đường trên giá tại nến dưới con trỏ ghi ở góc trên bên trái, đang tải hay lỗi (kèm Thử lại) cũng báo ở đó; nến đang khớp ghi "—". Chỉ để đối chiếu: không vào pha, sự kiện hay điểm hỗ trợ.

Dấu chấm của EMA nằm trên đường chậm tại phiên đường nhanh đổi phía: xanh là cắt lên, đỏ là cắt xuống (`cross` trong phản hồi, server tính, chỉ dùng giá tới phiên đó). Chỉ mô tả, không phải tín hiệu mua bán.

### Động lượng (RSI, MACD)

Mockup duyệt ngày 30/12/2026 (#112). Khóa `momentum` của `/api/analysis/{mã}` do `wyckoff/momentum.py` tính từ giá đóng cửa, cùng thứ tự với `bars`; null khi không tính được, khi đó hai nút tắt và tab ghi cách thử lại. Lớp chỉ ghi nhận, để đối chiếu: không vào sự kiện, pha, tin cậy, điểm hỗ trợ, backtest, LLM hay `engine_id`.

- **RSI 14** làm mượt kiểu Wilder. **MACD 12, 26, 9** chia cho EMA26 (% giá, như PPO) để so được giữa các mã; đường tín hiệu là EMA9 của chính số đó. Đủ 15 nến mới có RSI, 26 nến có MACD, 34 nến có đường tín hiệu. RSI khởi đầu khác tài liệu gốc (EMA từ phiên đầu thay vì trung bình cộng 14 phiên), lệch tối đa 0,03 điểm từ phiên thứ 250.
- **Trên biểu đồ:** hai làn dưới khối lượng, thứ tự luôn là Khối lượng, RSI, MACD (`applyLanes`, `LaneFrame`). RSI có dải 30–70, MACD có mốc 0 ở giữa làn. Tên làn hiện số của nến dưới con trỏ; nến đang khớp ghi "—". Kéo mép trên của làn (vạch nhỏ ở giữa, hoặc focus rồi bấm mũi tên lên, xuống) để mở rộng hay thu hẹp; chỗ thêm lấy của vùng nến, làn khác giữ nguyên, vùng nến còn ít nhất 110px, làn ít nhất 44px. Chiều cao nhớ trên trình duyệt (`wyckoff:pro:lanes`, tỷ lệ so với chiều cao vẽ). Điện thoại chỉ vẽ một làn mỗi lúc (làn thêm sau); nút Chỉ báo nằm cạnh 1D, 1W.
- **Mục Động lượng** ở cuối tab 3 quy luật: số ở nến đã đóng cuối cùng, một câu mô tả cho mỗi chỉ số (`rsi_text`, `macd_text`), ghi rõ "Chỉ để đối chiếu".

Không cộng vào điểm vì hai chỉ số phần lớn lặp lại điều sự kiện đã nói. Số khám phá ngày 30/12/2026 trên 311 mã, chỉ đo tại phiên sự kiện, không đo giá về sau: RSI trung vị tại SC là 28, tại SOS là 71; khi giá tạo đáy thấp hơn, tỷ lệ có phân kỳ RSI ở Spring là 46% so với 45% ở mọi phiên và 52–58% trên giá xáo trộn, ở ST là 71% so với 69–78% trên giá xáo trộn. Muốn dùng phân kỳ làm tín hiệu thì phải đăng ký giả thuyết riêng ([quy trình](h8-investigation.md)).

### Ký hiệu khối lượng

Mẫu duyệt ngày 30/12/2026. Khóa `volume_marks` của `/api/analysis/{mã}` do `wyckoff/volume_marks.py` tính, cả 1D và 1W; null khi không tính được, khi đó biểu đồ không có ký hiệu. Lớp chỉ ghi nhận, mô tả riêng một nến: không vào sự kiện, pha, tin cậy, điểm hỗ trợ, LTSR, backtest, LLM hay `engine_id`, không phải tín hiệu mua bán.

Mọi ký hiệu cần khối lượng từ 1,5 lần trung bình 20 nến trước. ATR tính tới nến trước; đỉnh, đáy 20 nến không gồm nến đang xét, nên ký hiệu không đổi khi có thêm dữ liệu. Mỗi nến một ký hiệu; hợp nhiều loại thì lấy loại đứng trước trong bảng. Cột cuối là số lần trung bình của một mã trong 250 phiên gần nhất, đo trên 160 mã giao dịch từ 5 tỷ đồng mỗi phiên.

| Ký hiệu | `kind` | Tên | Điều kiện | Lần |
|---|---|---|---|---|
| ◆ cam | `buying_climax` | Cao trào mua, giá quay đầu | Đã tăng từ 3 ATR so với đáy 20 nến, giá cao nhất chạm vùng đỉnh (cách tối đa 0,5 ATR), nến giảm, đóng cửa ở 40% dưới, biên độ từ 1 ATR | 2,2 |
| ■ tím | `selling_climax` | Cao trào bán, giá bật lại | Đã giảm từ 3 ATR so với đỉnh 20 nến, giá thấp nhất chạm vùng đáy, đóng cửa ở nửa trên, biên độ từ 1 ATR | 2,7 |
| ▼ đỏ | `selloff` | Bán tháo | Giá giảm từ 1 ATR, đóng cửa ở 40% dưới | 4,6 |
| ▲ xanh | `surge` | Khối lượng đột biến, giá tăng mạnh | Giá tăng từ 1 ATR, đóng cửa ở 40% trên | 8,9 |
| ＝ xám | `effort` | Nhiều khối lượng, giá ít đi | Biên độ kể cả khoảng trống giá tối đa 0,7 ATR | 1,5 |

- **Khác nhãn SC, BC:** SC, BC là sự kiện của cấu trúc do engine xác nhận; ký hiệu chỉ đọc một nến nên có thể xuất hiện ở nến không có sự kiện, và ngược lại. `volume_notes` (nhãn VSA của view model) là bộ khác, trang này không vẽ.
- **Hiển thị:** lớp `VolumeMarks` trong `chartLayers.ts`, bật tắt theo nút Khối lượng. Trỏ vào ký hiệu hoặc cột bên dưới, chạm, hay đi phím mũi tên tới nến đó thì mở ô giải thích (tên, ý nghĩa, ngày, khối lượng, số lần trung bình, % giá). Đi phím tới nến có cả sự kiện thì ô của sự kiện ghi kèm tên ký hiệu. Đang vẽ thì không mở. Nến đang khớp trong phiên không có ký hiệu.
- Ngưỡng là hằng số hiển thị, chưa kiểm định giá về sau; muốn dùng làm tín hiệu thì phải đăng ký giả thuyết riêng ([quy trình](h8-investigation.md)).

### Điểm hỗ trợ của kịch bản

Mỗi kịch bản có điểm 0–100, tính bằng quy tắc cố định trong `wyckoff_pro.py` (`score_factors`, `add_scores`), giống nhau cho mọi người. Hai kịch bản cùng bắt đầu từ 50; mỗi tín hiệu cộng cho hướng phù hợp và trừ đúng bằng vậy ở hướng kia, nên tổng luôn là 100.

| Tín hiệu | Điểm | Nghiêng về giảm khi |
|---|---|---|
| Vị trí giá | 12 | Giá đóng cửa dưới hỗ trợ của vùng giao dịch (trên kháng cự thì nghiêng về tăng, trong vùng là 0) |
| Xu hướng 5 phiên | 8 | Giá đóng cửa thấp hơn 5 phiên trước |
| Khối lượng phiên | 6 | Phiên cuối là nến giảm, khối lượng vượt TB20 (nến tăng thì nghiêng về tăng). Tuần chưa hết thì 0 |
| Tỷ trọng KL nến giảm | 4 | Nến giảm chiếm hơn 50% khối lượng của 10 phiên |

- Điểm nằm trong khoảng 20–80. Kịch bản trên 50 ghi **Ưu tiên**, dưới 50 ghi **Thay thế**, bằng nhau thì cả hai ghi **Cân bằng** và thẻ Tổng quan ghi "Hai hướng cân bằng".
- **Đây không phải xác suất.** Trọng số đặt tay theo mockup, chưa hiệu chỉnh; hộp Đánh giá ghi rõ điều này. Đo trên lịch sử ngày 29/12/2026: hướng có điểm cao không đi đúng nhiều hơn mức nền ([score-evaluation.md](score-evaluation.md)). Điểm không vào lượt quét, backtest, cảnh báo hay LLM.
- Muốn dùng điểm này để kết luận về hiệu quả thì phải đăng ký giả thuyết trước ([h8-investigation.md](h8-investigation.md)).

### Điều kiện của kịch bản

`scenarios[].checks` là hai điều kiện của mỗi kịch bản (giá đóng cửa qua mốc, khối lượng), mỗi điều kiện có trạng thái, câu cần gì (`need`) và đang ở đâu (`now`); `scenarios[].status` là câu trạng thái chung. Server tính hết (`add_checks`), giao diện chỉ hiện ở ba nơi: thẻ Tổng quan, hộp Đánh giá kịch bản, phần Tín hiệu cần theo dõi của Wyckoff AI. Khối lượng chỉ được xét ở phiên giá qua mốc, nên trước đó luôn ghi là chưa xét, không ghi đạt.

### Ghi chú trên biểu đồ

Ghi chú riêng của người dùng (#113), dán ngay trên biểu đồ như tờ giấy nhớ: đọc, viết, sửa tại chỗ, kéo tới đâu trong vùng giá cũng được. Mọi hạng gói dùng được, hết hạn gói vẫn đọc và sửa. Không vào phân tích, không gửi cho AI, Telegram hay email.

| Phần | Cách hoạt động |
|---|---|
| Viết | Công cụ **Ghi chú vào nến** ở thanh vẽ rồi bấm một nến, hoặc nút **Ghi chú** ở thanh mã (phiên gần nhất). Ctrl + Enter để lưu. Esc chỉ đóng khi chưa sửa gì. Lưu lỗi thì nội dung còn nguyên; đổi mã rồi quay lại vẫn còn bản đang viết |
| Di chuyển | Kéo thanh đầu ghi chú hoặc chấm thu gọn bằng chuột, ngón tay; phím mũi tên đi 8px, kèm Shift đi 40px. Kéo không đổi phiên, muốn đổi thì sửa ngày. Đường nối đứt nét luôn chỉ về nến của phiên đó |
| Vị trí | Lưu theo số nến lệch và tỷ lệ so với giá đóng cửa của phiên, riêng cho 1D và 1W, nên đi theo nến khi phóng, kéo biểu đồ và không lệch khi giá được điều chỉnh. Nến còn trong khung nhìn thì ghi chú nằm trọn trong vùng giá. Ghi chú chưa kéo tự tránh ghi chú khác |
| Thu gọn, ẩn | Vào trang thì ghi chú trên biểu đồ ẩn sẵn; bấm Hiện ghi chú, viết mới hoặc Định vị thì hiện (không nhớ qua lần tải trang). Từng ghi chú thu thành chấm tròn. Nút Ghi chú ở hàng công cụ: Hiện ghi chú / Ẩn hết, Mở hết, Thu gọn hết. Điện thoại, kể cả nằm ngang, luôn thu gọn sẵn, mở cái nào chỉ tính cho lần xem đó |
| Tab Ghi chú | Mục lục ở cột phải (máy tính hiện bằng icon để sáu tab vừa một hàng): tìm không dấu theo nội dung hoặc ngày, Định vị, Sửa, Xóa. Đủ trạng thái đang tải, chưa có, lỗi kèm Thử lại |
| Xóa | Xóa ngay, có Hoàn tác trong 10 giây |

Máy chủ: `wyckoff/chart_notes.py`, bảng `user_chart_notes`; tối đa 2.000 ký tự mỗi ghi chú, 2.000 ghi chú mỗi tài khoản. Giao diện: `ChartNotes.tsx` (ghi chú là HTML trên canvas, `NotesLayer` gọi đặt lại chỗ ở mỗi lần biểu đồ vẽ), `NotesPanel.tsx`, `useChartNotes.ts`, phần tính ở `web/lib/chartNotes.ts`. Ghi chú bản cũ trong `localStorage` được chuyển lên tài khoản một lần khi mở trang; bản trong máy chỉ xóa sau khi máy chủ đã lưu.

### Công cụ vẽ

| Nút | Việc |
|---|---|
| Con trỏ | Xem số từng nến, chú thích sự kiện |
| Kẻ đường ngang | Bấm một điểm |
| Vẽ đường xu hướng | Bấm điểm đầu rồi điểm cuối |
| Đo biến động | Như đường xu hướng, kèm % thay đổi và số phiên |
| Vẽ Trading Range | Bấm hai góc đối diện hoặc kéo thả; nhãn ghi hai biên, chiều cao %, số phiên |
| Viết chữ | Bấm một chỗ rồi gõ ngay tại đó: Enter xong, Shift+Enter xuống dòng, Esc bỏ, bấm ra ngoài là lưu |
| Ghi chú vào nến | Bấm một nến rồi viết ngay tại đó ([Ghi chú trên biểu đồ](#ghi-chú-trên-biểu-đồ)) |
| Độ đậm vùng giá | Thanh kéo 0–48% |
| Vùng xác nhận và bác bỏ | Tô hai mốc của kịch bản ưu tiên |
| Hoàn tác nét vẽ | Bỏ điểm đầu đang chờ, không thì bỏ nét mới nhất |
| Thu gọn thanh vẽ | Mở lại bằng nút đầu hàng công cụ |

- Chữ (`ChartTexts.tsx`, `useTexts.ts`): bấm để chọn, kéo để dời, bấm đúp để sửa; nút cỡ (nhỏ, vừa, lớn), 5 màu lấy từ token, khung nền, sửa, xóa.
  Bàn phím: mũi tên dời (Shift đi xa hơn), Enter sửa, Delete xóa. Điện thoại: chạm để chọn rồi mới kéo, hàng nút nằm dưới biểu đồ. Tối đa 200 ký tự.
  Góc trên bên trái neo theo nến (`a.t`), khoảng lệch tính bằng số nến (`dx`) và giá (`a.price`); góc còn trong khung nhìn thì chữ lùi vào cho trọn vùng nến.
  Chữ mới theo kiểu của chữ gần nhất. Khác với Ghi chú: ghi chú gắn với một phiên, viết dài, có mục lục.
- Nét vẽ tự lưu vào tài khoản mỗi lần vẽ, sửa, xóa (`wyckoff/chart_drawings.py`, bảng `user_chart_drawings`), nên mở ở máy nào cũng thấy.
  Lưu riêng từng mã và khung thời gian, tối đa 50 nét mỗi khung (vẽ thêm thì nét cũ nhất bị bỏ), 5.000 nét mỗi tài khoản. Là dữ liệu riêng:
  không vào phân tích, LLM, Telegram hay email.
- Giao diện (`useDrawings.ts`) tự đặt mã cho từng nét và chỉ gửi phần thay đổi. Chưa lưu được thì báo kèm nút Thử lại, nét vẫn trên màn hình và nằm
  tạm trong `localStorage` tới lần mở sau. Nét của bản cũ trong `localStorage` được chuyển lên tài khoản rồi mới xóa khỏi trình duyệt.
- Mỗi điểm lưu kèm giá đóng cửa của phiên liền trước (`ref`). Mở lại mà giá phiên đó đã bị điều chỉnh (cổ tức, chia tách) thì nét dời theo cùng tỷ lệ
  (`web/lib/drawings.ts::settle`).
- Bàn phím: mũi tên chọn nến, Enter đặt điểm tại giá đóng cửa của nến đó, Esc bỏ công cụ.
- Khung Trading Range người dùng vẽ (`useRangeTool.ts`, hình học ở `web/lib/drawRange.ts`): viền vàng liền, khác viền nét đứt của vùng giá hệ thống; chỉ là nét vẽ, không đổi sự kiện, pha, kịch bản hay điểm hỗ trợ.
  - Biên bám đỉnh, đáy nến khi cách dưới 8px (chạm: 16px), không thì làm tròn theo bước giá. Lưu như nét vẽ khác, `kind: "range"`, `a` là góc trên bên trái, `b` là góc dưới bên phải.
  - Vẽ xong về con trỏ và khung đang được chọn: kéo cạnh hoặc góc để chỉnh, nút nhãn để bật, tắt số liệu (nhớ theo từng khung bằng `plain`, khung mới theo khung gần nhất), nút thùng rác hoặc Delete để xóa (hai nút nằm cạnh khung, màn hình hẹp thì ở dòng dưới biểu đồ), Esc hay Xong để bỏ chọn. Bấm vào khung (hoặc Enter tại một nến trong khung) để chọn lại.
  - Đang vẽ hoặc kéo cạnh thì biểu đồ không cuộn; trên điện thoại, khi công cụ đang bật hoặc có khung được chọn, vuốt trên biểu đồ không cuộn trang.
- Đặt điểm bằng `pointerup` chứ không bằng `subscribeClick`: `lightweight-charts` gộp hai lần bấm trong 500ms thành bấm đúp nên mất điểm thứ hai.

**Hộp thoại**

| Hộp | Nội dung |
|---|---|
| Phân tích Wyckoff AI (`AiDialog`, `useAsk`) | Ba tab Nhận định, Bằng chứng (bốn tín hiệu kèm số điểm), Tín hiệu cần theo dõi (điều kiện của hai kịch bản); ô hỏi dùng `/api/ask` như Hỏi Agent (nhớ 6 lượt, hạn mức theo gói). Nhãn góc phải theo nội dung đang xem: `AI` hoặc `Theo quy tắc`; AI đang viết, lỗi hay chưa sẵn sàng thì có dòng nói rõ đang hiện bản theo quy tắc |
| Đa khung thời gian (`FramesDialog`) | 30 nến ngày, tuần, tháng gộp từ nến ngày (`/frames`); ghi Khung đang phân tích, Kỳ đã đóng hay Kỳ chưa kết thúc |
| Kiểm chứng lịch sử (`BacktestDialog`) | Giá sau 1, 5, 10, 20 phiên kể từ phiên hệ thống **ghi nhận** sự kiện (`/after-events`). Số mẫu, trung bình, trung vị, tỷ lệ tăng, giảm sâu nhất trong kỳ, luôn đặt cạnh số "Mọi phiên" cùng phép đo; dưới 30 mẫu thì cảnh báo mẫu ít. Từ 10 mẫu có biểu đồ phân phối sáu khoảng. **Định vị** tô sáng phiên sự kiện trên biểu đồ; mã khác thì mở `?phien=YYYY-MM-DD` |
| Quét tín hiệu (`ScannerDialog`) | Lượt quét gần nhất (`/api/scan`), lọc theo mã, danh sách, pha, sự kiện, khối lượng; dẫn sang Lọc cổ phiếu. Không xếp hạng. Có trạng thái đang tải, tải chậm (sau 4 giây), lỗi, chưa có lượt quét, không khớp |
| Đánh giá kịch bản (`EvaluationDialog`) | Mở từ Căn cứ hoặc "Xem căn cứ": điểm của từng kịch bản, bốn tín hiệu kèm số điểm cộng trừ, điều kiện xác nhận và bác bỏ, phần Còn phải chờ, quy tắc chấm; nút Vẽ lên biểu đồ, Đặt ngưỡng giá |
| Tạo cảnh báo giá (`AlertDialog`) | Đóng cửa dưới hoặc trên một ngưỡng, có sẵn mức kháng cự, hỗ trợ, đỉnh và đáy 20 phiên; mỗi mã lưu được nhiều điều kiện. Chỉ lưu trong `localStorage` theo tài khoản; mỗi khi mở trang thì so với giá đóng cửa, nút trên thanh mã ghi "Cảnh báo · N" hoặc "Đã thỏa · N". Không gửi chuông, Telegram hay email |
| Kế hoạch của bạn (`PlanDialog`) | Mở từ nút Kế hoạch cạnh Hỏi Wyckoff AI ở cuối cột phân tích, hoặc link `?ke-hoach=1` (chuông, Toàn cảnh). Nhập giá vào, cắt lỗ, vốn, mức lỗ chịu được thì tính số cổ phiếu mua tối đa và khoản lỗ nếu kẹt hàng T+2; lưu theo tài khoản kèm ba công tắc báo tin sau phiên, không lưu vốn ([chi tiết](wyckoff-reading.md#kế-hoạch-của-bạn)). Hạng chưa có `wyckoff_reading` thấy lời mời xem gói |
| Thuật ngữ (`SmallDialogs`) | Giải nghĩa các nhãn trên biểu đồ |

**Theo bề rộng khung chứa** (container query `pro`; hộp thoại theo màn hình):

| Khung chứa | Thay đổi |
|---|---|
| > 1099px | Ba cột cao bằng nhau, vừa một màn hình; hẹp dần thì ẩn So với TB20 (≤ 1640px), Phiên gần nhất (≤ 1500px), rồi các ô còn lại của thanh mã (≤ 1320px). Hai nút ở hai đầu hàng công cụ ẩn, hiện riêng từng cột, nhớ trên trình duyệt (`web/lib/proLayout.ts`) |
| ≤ 1099px | Bỏ cột Watchlist, nút đầu hàng công cụ biểu đồ mở hộp chọn mã. Khung 860–1240px: trạng thái dữ liệu bình thường chỉ còn chấm màu. Năm nút xuống dưới giá từ 959px (có Mua / Bán: từ 1180px) |
| ≤ 859px | Mỗi lúc một phần, chọn ở thanh đáy màn hình: **Biểu đồ**, **Kịch bản**, **Phân tích**, **Watchlist**. Phần đang ẩn vẫn nằm trong trang nên biểu đồ giữ khung nhìn và nét vẽ. Điện thoại (≤ 520px): mọi nút, link, ô chọn, ô nhập của trang và hộp thoại từ 44px |
| ≤ 760px | Dòng OHLC cao cố định hai dòng để biểu đồ không nhảy khi rê vào vùng Dự đoán; ≤ 700px hai hàng nút của thanh mã chia đều bề ngang |
| ≤ 520px | Hai thẻ kịch bản xếp dọc; thanh nút của biểu đồ thành hai hàng (khung thời gian cùng nút Chỉ báo, rồi năm lớp hiển thị); dòng OHLC: giá ở dòng đầu, ngày, khối lượng và chấm trạng thái ở dòng sau; sáu tab của cột phân tích vừa một hàng, tab Ghi chú chỉ còn icon; bảng cuộn ngang bên trong hộp thoại |
| Màn hình ≤ 639px | Hộp thoại là tấm trượt sát đáy, đầu hộp và hàng nút cố định, chỉ phần giữa cuộn; bàn phím ảo mở thì hộp co theo phần còn thấy (`useSeenArea` ở `ProDialog.tsx`) |
| Màn hình cao ≤ 480px (điện thoại nằm ngang) | Dải chỉ số trên cùng ẩn đi, thanh mã và năm nút cùng một hàng, đầu hộp thoại thấp lại |

**Chiều cao.** Hàng ba cột cao bằng phần còn lại của cửa sổ dưới thanh mã (`--main-h`, `--above` đo thật ở `web/lib/proLayout.ts`), trừ 34px của dòng cuối trang, nên khung từ 860px trở lên và cửa sổ cao khoảng 620px trở lên thì cả trang vừa một khung màn hình, không cuộn. Để đủ chỗ, trang này ẩn chân trang chung và đưa ba link pháp lý vào dòng cuối (`ProFoot`). Dưới 860px mỗi phần (Biểu đồ, Kịch bản, Phân tích, Watchlist) cũng cao đúng phần còn lại của màn hình (`--room`), nội dung dài cuộn trong khung; chân trang chung thu còn một dòng ba link pháp lý, `ProFoot` chỉ hiện ở phần Phân tích. Màn thấp từ 740px trở xuống ẩn thêm dải chỉ số và chân trang chung, ba link nằm ở `ProFoot`. Riêng điện thoại xoay ngang (thấp hơn 480px) vẫn cuộn để biểu đồ đủ cao. Ở laptop hàng nút của hai thẻ kịch bản và nút Hỏi Wyckoff AI luôn nằm trong màn đầu.

**Nhãn trên biểu đồ** (`web/lib/chartLabels.ts`, chỉ tính hình học): thẻ giá trên trục, ngày và nhãn trên vùng giá được xếp theo thứ tự quan trọng, nhãn sau tránh nhãn trước, tránh nến và đường dẫn; hết chỗ thì bỏ, riêng sự kiện còn một chấm vẫn mở được chú thích. Nhãn của đỉnh (AR, BC, UT) chỉ nằm trên nến, của đáy chỉ nằm dưới. Hộp mức xác nhận, bác bỏ không phủ lên đường của mức kia. Trục ngày luôn giữ ngày của phiên cuối; vùng Dự đoán quá hẹp cho chữ "Giả định" thì dải phía trên ghi GIẢ ĐỊNH. Hai mức giá sát nhau thì dời thẻ và kẻ đường dẫn về mức thật; cùng giá thì gộp.

**Chế độ tập trung** (nút Tập trung hoặc phím F, thoát bằng Esc): biểu đồ và hai thẻ kịch bản phủ cả màn hình, phần trang nằm dưới được đặt `inert` nên Tab không đi vào. Esc đóng thứ trên cùng trước (hộp thoại, ô Độ đậm, công cụ vẽ) rồi mới thoát; thoát thì về đúng bố cục cột trước đó. Phím F không có tác dụng khi đang gõ.

**Vòng đời biểu đồ.** Biểu đồ dựng đúng một lần (`chartEngine.ts`, `createProChart`); đổi mã, khung, lớp, kịch bản, giao diện chỉ cập nhật (`applyData`, `applyVolume`, `applyLayers`, `setBands`, `setDrawings`, `setForecast`). Trình duyệt thu hồi rồi trả lại canvas trống thì `watchCanvas` vẽ lại; đổi cỡ thì vẽ ngay trong cùng khung hình. Lớp vẽ riêng ở `chartLayers.ts`: dải pha, vùng giá, nhãn sự kiện (tránh nến lân cận), vùng xác nhận và bác bỏ, nét vẽ của người dùng, vạch tô sáng, vùng dự đoán. Vị trí con trỏ nằm ngoài React.

**Màu.** Khung `.wy-terminal .wy-pro`: giao diện Tối dùng bộ xám trung tính, vàng nhấn `--color-pro*` của mockup; giao diện Sáng có giá trị riêng. Pha E lấy màu theo giai đoạn (`phaseColor`): xanh khi Markup, đỏ khi Markdown. Canvas đọc màu từ chính khung vẽ. Phân tích cơ bản và các trang khác dùng `.wy-terminal` không đổi.

**Đã bỏ cùng bố cục cũ:** thẻ Khối ngoại của từng mã (API `/api/stocks/{mã}/foreign` vẫn còn), Chế độ Giải thích, Chi tiết sự kiện, bảng Kịch bản ba cột, lớp EMA, nhãn VSA, sự kiện bị bác bỏ, vùng giao dịch cũ. Trang sáu bước `/co-phieu/<mã>/ho-so` (Hồ sơ Wyckoff) và Kế hoạch của hệ thống bỏ ngày 29/12/2026; link cũ chuyển về trang này.

Test: `tests/test_wyckoff_pro.py`, `web/lib/chartLabels.test.mjs`, `tests_ui/test_wyckoff_chart_ui.py`, `tests_ui/test_wyckoff_pro_ui.py` (năm nút một hàng và phần cần thấy ở 11 cỡ màn, trạng thái rỗng, lỗi, chậm của hộp thoại, chữ "Điểm hỗ trợ theo quy tắc", vùng chạm 44px, thứ tự Tab, chiều cao biểu đồ không đổi theo mã).

## Trang giới thiệu

Đường dẫn `/gioi-thieu`, công khai (`proxy.ts` cho qua với mọi phiên). Người chưa đăng nhập mở `/` thì được chuyển tới đây thay cho `/bat-dau` hay `/dang-nhap`; đã đăng nhập hay đang chơi thử thì `/` vẫn như cũ. Bản fintech 7 phần (12/12/2026) thay bản 08/12/2026: thông điệp "Từ F0 đến nhà đầu tư bản lĩnh", chơi thử vốn ảo là hành động chính, Phương pháp Wyckoff là một trụ cột phân tích ngang Phân tích cơ bản và AI Agent. Mã nguồn `app/gioi-thieu/page.tsx`, `components/landing/`: `Landing.tsx` ghép trang, `LandingNav.tsx`, `HeroSection.tsx` + `HeroPreview.tsx` (client), `JourneySection.tsx`, `FeaturesBento.tsx`, `InteractivePreview.tsx` (client), `TrustSection.tsx`, `FinalCtaFooter.tsx`, `LandingThemeToggle.tsx` (client), dùng chung ở `parts.tsx`, số liệu minh họa và nút theo phiên ở `landingData.ts`.

| Thành phần | Hành vi |
|---|---|
| Khung | Trang trần (`isBarePage`: không menu, không tiêu đề trang, không nút Hỗ trợ) và tràn ngang (`isWideFramePage`); dưới chân trang riêng vẫn có thanh chân trang chung (`Footer.tsx`) |
| Thanh trên | Dính đỉnh: logo, nhãn VN Stock, 4 liên kết trong trang (Lộ trình, Tính năng, Đầu tư giả lập, Thử thách; dưới 1024px vào menu `<details>`), nút nền Sáng / Tối (dưới 640px nằm trong menu), Đăng nhập (dưới 640px nằm trong menu), nút chính |
| Nút theo phiên (`landingCtas`) | Khách, máy chủ bật chơi thử: "Giao dịch vốn ảo ngay" tới `/bat-dau`, dòng nhỏ "Miễn phí 100% · Không cần tạo tài khoản"; thanh trên có "Đăng nhập" (nút viền) và "Chơi thử miễn phí" (màn hẹp "Chơi thử") tới `/dau-tu-gia-lap/bang-gia`, khách chưa có phiên chơi thử được `proxy.ts` chuyển qua `/bat-dau`. Khách, tắt chơi thử: "Mở tài khoản vốn ảo miễn phí" tới `/dang-ky` (tắt đăng ký thì "Đăng nhập để bắt đầu"). Đã đăng nhập: "Vào Đầu tư giả lập" (`/dau-tu-gia-lap/bang-gia`), thanh trên "Vào ứng dụng" (`/hanh-trinh`). API lỗi thì coi như tắt đăng ký. Nút phụ phần đầu luôn là "Xem lộ trình từ A–Z" (`#lo-trinh`) |
| 1. Phần đầu | Hai cột (màn hẹp xếp dọc), Hero gọn trong một màn 1440×900: nhãn, tiêu đề, mô tả, hai nút, dải 3 cam kết. Bên phải thẻ nổi xếp lớp: thẻ chính (`max-w-[460px]`) bảng giá 4 mã (Trần tím, Sàn xanh lơ, TC vàng, Khớp theo trạng thái) và khung đặt lệnh thử (Mua / Bán, ±100 cổ phiếu, phí, thuế, tổng tiền bằng `estimateOrder`, sức mua `quickQty`; lệnh không gửi đi đâu); thẻ cảnh báo Telegram gối góc trên phải (`-top-5 -right-4`); thẻ phân tích đa chiều gối góc dưới trái (`-bottom-6 -left-6`, rộng 276px) gồm điểm BCTC, pha và sự kiện Wyckoff, độ tin cậy, câu Agent của mã đang chọn (`view` trong `DEMO_QUOTES`). Thẻ chính chừa sẵn chỗ cho hai thẻ phụ (header ngắn bên trái, vùng tổng tiền dồn phải) nên không che nội dung; đổi mã không đổi chiều cao. Dưới 1024px cả ba thẻ `static`, xếp dọc `gap-3` |
| 2. Lộ trình | 3 chặng có đường nối gradient màu chặng dày 2px (dọc ở màn hẹp, ngang ở màn rộng): Học nền tảng, Luyện bằng vốn ảo (nhãn Vốn ảo), Tự theo dõi và đầu tư thật (nhãn Theo dõi thực tế, ghi chú đặt lệnh DNSE chỉ thử nghiệm nội bộ cho admin) |
| 3. Bento | 6 thẻ đúng 6 nhóm menu, mỗi thẻ có hình giao diện thu nhỏ vẽ bằng token: Đầu tư giả lập, Tổng quan thị trường, Danh mục và cảnh báo (trạng thái DNSE), Phân tích đa chiều, Kiến thức và chứng nhận, Thử thách (neo `#thu-thach`) |
| 4. Trải nghiệm | `#dau-tu-gia-lap`, 3 tab (`role=tablist`, phím mũi tên, Home, End): ước tính lệnh mua vốn ảo (mã, khối lượng, lô 100, vượt sức mua, phí 0,15%, T+2 13:00), góc nhìn phân tích (P/E, ROE, cấu trúc Wyckoff, tóm tắt Agent), quy tắc danh mục (thanh trượt Chốt lãi, Cắt lỗ và tin Telegram xem trước đúng mẫu `paper_rule_lines`: mã, quy tắc, ngày, không số lượng hay giá vốn). Ba bảng xếp chồng trong cùng ô lưới (bảng ẩn `invisible` + `inert`) nên đổi tab không đổi chiều cao; dòng lỗi có slot cao cố định. Dải lời mời dưới khu đổi theo tab, cũng xếp chồng ba bản: Đặt lệnh "Sẵn sàng thực hành với 100 triệu vốn ảo?" / "Mở bảng giá giả lập" (`/dau-tu-gia-lap/bang-gia`), Phân tích "Khám phá công cụ Phân tích" (`/co-phieu/DEMO`), Quy tắc "Tạo danh mục theo dõi" (`/danh-muc/theo-doi`) |
| 5. Minh bạch | 3 thẻ: tách vốn ảo và thực tế, dữ liệu và độ trễ, không khuyến nghị |
| 6. Cuối trang | Dải tối (token `--color-landing-ink*`, tối ở cả hai bộ màu) với nút chính và "Khám phá khóa học nhập môn"; chân trang 6 nhóm liên kết, lời miễn trừ đầu tư, bản quyền, văn bản pháp lý |
| Nền Sáng / Tối | Dùng bộ màu của app (`data-theme`). Khách bấm nút thì ghi cookie `wyckoff_theme` ở trình duyệt để layout vẽ đúng màu lần sau; đã đăng nhập thì lưu vào cài đặt tài khoản (`PUT /api/account/settings`) |
| Font, icon | Be Vietnam Pro chỉ ở trang này (`lib/landingFont.ts`, token `--font-landing`); số dùng `font-mono` và `tabular-nums` qua `lib/format.ts` (giá kiểu bảng điện `fmtBoardPrice`, tiền `fmtMoney`); icon Lucide |

Mọi số trong khung minh họa là ví dụ cố định có ghi "Số liệu minh họa" (giá 4 mã, mã DEMO), không gọi API, không có số người dùng hay lời khuyên mua bán. Phí, thuế, T+2 theo mặc định `config/paper.yaml`; đổi cấu hình thì sửa `landingData.ts`.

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

**Sau đăng nhập và menu mặc định (30/11/2026):** không có `?next=` hợp lệ thì `safeNext` (`web/lib/market.ts`) đưa vào Đầu tư giả lập, tab Bảng giá, thay cho trang Hôm nay. Menu mặc định là hàng trên cùng (navbar ngang) khi người dùng chưa chọn; lựa chọn (kể cả dock trái mở rộng hay thu gọn) lưu ở `localStorage` khóa `wyckoff_dock` (`web/lib/dock.ts`). Tab sau đăng nhập vẫn là Đầu tư giả lập (`safeNext`), không đổi theo bố cục menu.

## Trang Hôm nay

Đường dẫn `/` (mã mặc định mở qua `/co-phieu`). Thiết kế lại ngày 23/12/2026: trang trả lời ba câu theo thứ tự: phiên này bạn so với thị trường ra sao, có việc gì cần xem, các mã của bạn đang thế nào. Mã nguồn `app/(hom-nay)/` (route group để `loading.tsx`, `error.tsx` chỉ áp cho trang này), `components/today/*`, kiểu dữ liệu ở `lib/today.ts`.

**Một lần gọi `/api/today`** (`wyckoff/web/today_routes.py`, phần tính thuần ở `wyckoff/today.py`): gộp các route sẵn có nên số trùng với trang gốc và giữ nguyên phân quyền theo gói. Mỗi phần có dạng `{ok: true, data}` hoặc `{ok: false, detail, code}`: một phần lỗi thì chỉ phần đó báo và có nút Tải lại, thiếu gói (`code: "plan_required"`) thì mời nâng cấp. Cả API không trả được thì trang hiện khung lỗi.

| Vùng (từ trên xuống) | Component | Nội dung | Trống |
|---|---|---|---|
| Câu kết luận | `TodayView.tsx` | Ngày, trạng thái phiên, giờ cập nhật; h1 là câu ghép từ số của phiên (danh mục giả lập và VN-Index, hoặc chỉ số và độ rộng khi chưa giao dịch); nút Đặt lệnh, Bảng giá | Chưa có số liệu của phiên gần nhất |
| Bạn so với VN-Index | `NavCompare.tsx` | Tổng tài sản giả lập, lãi lỗ hôm nay, tỷ lệ tiền mặt; hai đường % từ lúc bắt đầu, vùng tô giữa hai đường là phần hơn hoặc kém; chọn 7 ngày, 1 tháng, 3 tháng, Tất cả; rê chuột hoặc phím mũi tên đọc từng phiên | Chưa giao dịch: chỉ đường VN-Index và nút Chọn mã để mua thử |
| Cần bạn xem | `TodoPanel.tsx` | Tối đa 5 việc xếp theo mức gấp (quy tắc bán đã đạt, lệnh chờ, mã chưa có mức chốt lỗ, giải đấu thiếu phiên, thưởng Hành trình, dự đoán phiên mai); chỉ nhắc quy tắc do người dùng đặt | Không có việc nào đang chờ |
| Sắp tới | `Upcoming.tsx` | Tiền, cổ phiếu về tài khoản giả lập, lịch công bố vĩ mô (ghi "dự kiến" khi là ngày ước tính), hạn giải đấu, ngày nghỉ | Không có lịch nào trong 45 ngày tới |
| Thị trường | `MarketStrip.tsx` | VN-Index trong phiên, độ rộng HOSE, khối lượng khớp so với trung bình cùng giờ, xu hướng theo hai SMA | Từng ô báo riêng |
| Mã của bạn | `SymbolTable.tsx` | Một dòng mỗi mã ở Đầu tư giả lập, Nắm giữ, Theo dõi: 30 phiên, giá (`fmtBoardPrice`), lãi lỗ tạm tính, quy tắc bán, giai đoạn Wyckoff từ lượt quét; lọc theo nguồn, 8 dòng đầu rồi Xem thêm; màn hẹp ẩn ba cột phụ, quy tắc đạt hoặc gần đạt hiện dưới tên mã | Nút Mở bảng giá, Thêm mã theo dõi |
| Toàn cảnh Wyckoff | `CycleZone.tsx` | Số mã đủ thanh khoản theo giai đoạn, mã vừa đổi giai đoạn so với lượt quét trước ([wyckoff-overview.md](wyckoff-overview.md)); hạng có `analysis_max` chỉ thấy số mã | Chưa có lượt quét, hoặc lý do chưa so sánh được |
| Học và luyện | `PracticeBand.tsx` | Nhiệm vụ kế tiếp của Hành trình, Dự đoán phiên mai, giải đấu | Chưa có giải nào đang mở |

Trang tự hỏi lại một phút một lần khi đang giao dịch, 5 phút một lần khi ngoài phiên, chỉ khi thẻ đang hiện; quay lại thẻ mà số đã cũ thì hỏi ngay. Mất kết nối thì giữ số cũ và ghi rõ giờ của số đó. Trang chỉ mô tả, không xếp hạng và không khuyến nghị mua bán. Số liệu từ Nắm giữ là dữ liệu riêng, chỉ trả cho chủ tài khoản.

## Trang thị trường

Đường dẫn `/thi-truong`, mã nguồn `app/thi-truong/` và `components/market/`, số liệu từ `market_overview` (`wyckoff/market.py`). Trang không có ô nhập mã; muốn phân tích một mã thì vào menu Phân tích cổ phiếu.

| Khối | Nội dung | Ghi chú |
|---|---|---|
| Chỉ số (`IndexOverview`) | Hướng "Biểu đồ tràn ngang", người dùng chọn 30/12/2026, không còn cột phải. Từ 961px cao đúng phần màn hình còn lại dưới menu (`--index-top`, tối thiểu 620px; cửa sổ thấp hơn 740px dồn hàng bằng biến thể `index-short`, tối thiểu 540px), cuộn xuống là tới Cổ phiếu. Từ trên xuống: tên, điểm, trạng thái phiên một hàng; hàng liên kết tới từng phần; biểu đồ **Đường** / **Nến** / **So sánh HOSE** (`IndexChart`, Lightweight Charts) hết bề ngang, khung 5 ngày tới 3 năm hoặc các mốc so sánh; dải ba hình (`IndexDeck`, dưới 961px xếp dọc): phiên hôm nay (thấp, cao, giá trị, khối lượng, từ đầu năm), số mã HOSE theo 9 mức tăng giảm, tám mã kéo VN-Index nhiều nhất | Số phiên từ `/api/market` và thẻ chỉ số (`snapshot.ts`), so sánh và đóng góp từ `/api/market/structure` theo phiên đã đóng; tổng ước tính ghi cạnh thay đổi thật vì số cổ phiếu lưu hành là số hiện nay. Cột phân bố đếm từ `/api/market/breadth` nên là phiên đã đóng, đang trong phiên thì ghi ngày của cột. Mốc đóng góp là Từ đầu năm, ở So sánh HOSE thì theo mốc đang chọn. Màu `--color-index*`; nền trang trắng (Sáng), `#10131C` (Tối). Kiểu xem, khung nhớ ở `localStorage` `p2p.market.index.v1`. Kéo để xem khoảng khác, nút Đặt lại đưa về khung đang chọn. Nút **Toàn màn hình**: ở So sánh HOSE thì phóng chính biểu đồ đó, ở Đường và Nến thì mở biểu đồ kỹ thuật phủ cả trang, giữ khung và kiểu vẽ, Esc để đóng. Biểu đồ kỹ thuật (`MarketChart`, tự vẽ canvas ở `techChart.ts`): khung 1D (nến 5 phút), 5D (nến 15 phút), 1M tới ALL (nến ngày); nến hoặc đường, Đo (hoặc Shift và kéo: điểm, %, số phiên), Log; lớp Nền xu hướng, Khối lượng theo vùng điểm (`/api/market/profile`, theo khoảng đang xem), Dải Bollinger, Khối lượng, RSI, MACD; cột mốc giá bên phải xếp theo độ cao trên trục, bấm EMA, SMA để bật tắt (dưới 760px thành danh sách dưới biểu đồ); dải lịch sử ở đáy kéo hai đầu hoặc cả vùng; con lăn để phóng, phím mũi tên xem từng nến. Số mới về không đổi khoảng đang xem; nến phiên đang chạy vẽ viền. Cấu hình lưu ở `localStorage` `p2p.market.chart.v2`. Chỉ báo do `chart_oscillators` (`wyckoff/market.py`) tính, chỉ để vẽ. |
| Cổ phiếu (`StockSwarm`) | Mỗi mã HOSE một hình tròn theo % 1, 20, 60 phiên, diện tích theo vốn hóa; tìm mã, làm nổi VN30, mã theo dõi, ngành; đổi sang **Bản đồ nhiệt** kèm Tác động lên VN-Index | Xếp tất định, mã đứng giá được lệch ngang vài px. Bản đồ nhiệt luôn là phiên gần nhất Mốc 1 phiên trong giờ giao dịch: hình tròn trượt theo giá trong phiên, vòng loang khi mã vừa đổi giá, nhãn Trực tiếp kèm giờ (`useLiveStocks`, hỏi 5 giây một lần khi phần này trong màn hình; [nguồn và quyền](broker-dnse.md#giá-trong-phiên-của-mọi-mã-hose)) |
| Ngành (`SectorRotation`) | Ngang 60 phiên, dọc 20 phiên so VN-Index; chọn ngành thì hiện đường đi 15 phiên | Chỉ mô tả, không xếp ngành nên mua |
| Khối ngoại (`ForeignFlow`) | Phiên cuối mua ròng hay bán ròng bao nhiêu; Mua, Bán, Phiên trước, Cộng 20 phiên; cột ròng 20 phiên (`components/foreign/NetBars.tsx`: rê chuột, chạm, phím ← →); 5 mã mua ròng, 5 mã bán ròng nhiều nhất trên cùng một thang | Số từ `/api/market/foreign`, có sau 16:30, gồm thỏa thuận. Xếp theo số tiền đã giao dịch, không phải đánh giá mã |
| Đợt giảm (`DrawdownCompare`) | Đợt giảm từ 10% hiện tại chồng lên các đợt trước, tính từ ngày lập đỉnh | Đường cắt ở 260 phiên, bảng có số đủ; câu dẫn ghi rõ không dự báo |
| Xu hướng (`TrendOutlook`) | Thước mốc giá, điều kiện của xu hướng đối diện, Thanh khoản, sáu kỳ công bố vĩ mô gần nhất | Lịch dùng chung bộ đệm `lib/marketTabCache.ts` với hai tab Vĩ mô |
| Cuối trang | Hiển thị (ẩn, hiện từng phần), Làm mới, Dự đoán phiên | Trước 28/12/2026 nằm ở thanh chỉ số ghim dưới menu |

Các khối dưới đây thuộc `/api/market`, hiện ở chế độ Biểu đồ kỹ thuật và phần Xu hướng:

| Khối | Nội dung | Ghi chú |
|---|---|---|
| Tóm tắt | Điểm chỉ số, thay đổi phiên, nhãn xu hướng, ngày bắt đầu và số phiên | Thiếu lịch sử: "Chưa đủ dữ liệu", ẩn hai thẻ điều kiện |
| Thẻ điều kiện | Giảm: "Vì sao là xu hướng giảm" và "Điều kiện đảo chiều tăng" kèm khoảng cách và mốc gần nhất. Tăng: đối xứng. Đi ngang: điều kiện của cả hai chiều | Đây là quy tắc đặt nhãn của `market_regime`, trang ghi rõ chưa phải tín hiệu đã kiểm định |

Chưa đưa pha Wyckoff của chỉ số vào trang vì ngưỡng detector chưa hiệu chỉnh cho chỉ số. `WYCKOFF_NO_MARKET` hoặc `market.enabled: false`: API trả 404, trang hiện thông báo lỗi.

### Vĩ mô (#83)

Tab trong `/thi-truong` (`app/thi-truong/layout.tsx`, `components/market/MarketTabShell.tsx`): **VN-Index** (`/thi-truong`), **Vĩ mô Việt Nam** (`/thi-truong/vi-mo`), **Thế giới** (`/thi-truong/the-gioi`). Menu Thị trường sáng ở cả ba trang. Mã nguồn `components/macro/`, định dạng ở `lib/macro.ts`, số liệu từ `wyckoff/macro_view.py` ([macro.md](macro.md#giao-diện)). Mọi người dùng đã đăng nhập, không phân gói.

Bố cục hiện hành là [Vĩ mô 2.0](macro.md#vĩ-mô-20) (`components/macro/story/`): đầu trang chung và năm tab Tổng quan, Chỉ số, Bản đồ nhiệt, Tác động, Lịch; cuối trang là thông báo nguồn số liệu bắt buộc của FRED, Fed New York (`SourceNotice.tsx`, có ở mọi tab, câu tiếng Anh không sửa chữ, [macro.md](macro.md#bản-quyền)). Bảng dưới là đặc tả bản đầu, giữ để tra cứu; chỗ nào khác thì theo Vĩ mô 2.0.

| Khối | Nội dung | Ghi chú |
|---|---|---|
| Tab con | Dưới tiêu đề trang, hàng tab gạch chân như tab Đặt lệnh (`UnderlineTabs`, `role=tablist` "Mục Vĩ mô Việt Nam" / "Mục Thế giới"): **Tổng quan** (mặc định: Tóm tắt kỳ này, thẻ "Chỉ số chính" là ảnh nhanh các chỉ số hai cột từ `md` kèm nút "Xem biểu đồ →", thẻ "Sắp công bố" 5 kỳ gần nhất kèm "Xem lịch đầy đủ →"; hai thẻ chia `1.6fr / 1fr` từ `wide`), **Chỉ số** (danh sách và biểu đồ, Tùy chỉnh), **Lịch công bố**. URL giữ tab bằng `?muc=chi-so` / `?muc=lich` (Tổng quan không có tham số) | Tab ẩn vẫn giữ trong cây (`hidden`) nên biểu đồ, khoảng thời gian, chế độ Tùy chỉnh không mất khi đổi tab. Bấm chỉ số ở Tổng quan, chip Tóm tắt, dòng Lịch công bố: sang tab Chỉ số, chọn sẵn chỉ số đó (màn rộng cuộn về hàng tab khi đã trôi khỏi màn hình). id có tiền tố vùng (`macro-vn-…`, `macro-world-…`) vì hai trang cùng sống trên một trang |
| Tóm tắt kỳ này | Thẻ đầu trang: tiêu đề "Tóm tắt kỳ này", và "Cập nhật dd/mm/yyyy" (không còn nhãn LLM, dòng "Mọi con số đã kiểm tra" và dòng miễn trừ). Bốn ý của `summary.points` thành bốn ô nền `raised`, lưới `grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3`: đầu mỗi ô là nhãn sắc thái (Tích cực `text-pos`, Thận trọng `text-ref`, Ổn định `text-macro`, Sự kiện hoặc Số liệu của bản theo mẫu màu trung tính, luôn có chữ) và tên nhóm, dưới là lời giải thích; số, ngày, kỳ tô `text-fg` đậm hơn. Bản cũ chưa có `points` thì hiện `summary.sentences` từng dòng. Chân thẻ: nhóm chip "Xem biểu đồ:" theo `summary.indicators` (bấm thì sang tab Chỉ số và chọn chỉ số đó), luôn có chip Lãi suất tái cấp vốn (Việt Nam) hoặc Lãi suất Fed (Thế giới) ở đầu dãy | Không có `summary` thì không hiện. Chip chỉ gồm chỉ số đang có thẻ. Viết theo thẻ mặc định, không theo bố cục riêng ([macro.md](macro.md#tóm-tắt-kỳ-này)) |
| Chỉ số chính (danh sách và biểu đồ) | Từ breakpoint `wide`: hai cột, trái là danh sách chỉ số (`role=group` "Danh sách chỉ số", rộng 320–380px), phải là khung biểu đồ của chỉ số đang chọn, cao bằng danh sách (lưới `items-stretch`, biểu đồ giãn hết phần còn lại, tối thiểu 280px), nên bấm chỉ số nào cũng thấy biểu đồ ngay không phải cuộn; 10 chỉ số mặc định của Việt Nam (dòng cao 53px) cùng biểu đồ vừa một màn hình 1440 × 900. Màn rộng bỏ dòng gợi ý chọn chỉ số (trừ lúc Tùy chỉnh). Màn hẹp: một cột, biểu đồ mở ngay dưới dòng được bấm (cuộn dòng lên đầu khi biểu đồ khuất mép dưới). Mỗi dòng là nút `aria-pressed`: tên, kỳ (chỉ số giữ mức ghi "Áp dụng từ dd/mm/yyyy"), đường diễn biến 24 kỳ, giá trị và thay đổi so với kỳ trước; dòng đang chọn viền và vạch trái `macro`. Đầu khung biểu đồ: tên, mô tả, nhãn diễn biến ("Cao nhất 24 tháng, tăng 5 tháng liên tiếp"), nguồn và ngày công bố ("khoảng" khi là ước tính). Đổi chỉ số giữ nguyên cách xem và khoảng thời gian đang chọn; trong lúc tải biểu đồ cũ làm mờ, không nháy khung trống | "triệu USD" hiển thị thành tỷ USD; thay đổi của chỉ số % ghi "điểm %". Mặc định chọn chỉ số đầu tiên có từ hai kỳ; dòng chưa có số bị tắt. Chip ở Tóm tắt và dòng Lịch công bố chọn chỉ số rồi cuộn tới khu này (màn hẹp: tới dòng của chỉ số). Chỉ số giữ mức (`step`): biểu đồ bậc thang |
| Tùy chỉnh | Nút **Tùy chỉnh** ở đầu cột danh sách, cạnh tiêu đề "Chỉ số chính". Khi sửa, mỗi dòng của danh sách đổi thành dòng viền đứt `role=group` "Sửa thẻ …": số thứ tự, tên và giá trị, nút ↑ ↓ (đổi chỗ) và × (bỏ, tắt khi chỉ còn một chỉ số); dòng **Thêm chỉ số** cuối danh sách mở danh sách chỉ số chưa có (tên, mô tả); đầu cột có **Khôi phục mặc định** (tắt khi đang là mặc định) và **Xong**. Biểu đồ đang xem giữ nguyên bên phải (màn hẹp: ẩn trong lúc sửa). Mỗi thao tác gọi `PUT /api/macro/layout` rồi vẽ lại theo kết quả | Lỗi lưu hiện dòng `role=alert` dưới đầu cột |
| Biểu đồ | Đường theo tháng (theo quý với GDP), cột theo năm; năm chưa đủ kỳ trong khoảng tô `macro-dim`. Khoảng: 12 tháng, 3, 5 (mặc định), 10 năm, Tất cả, hoặc ô Từ / đến (`input type=month`) | Theo năm, nút khoảng bắt đầu từ tháng 1 để năm đầu đủ kỳ |
| Bốn ô số | Kỳ cuối, cao nhất, thấp nhất (kèm kỳ), thay đổi trong khoảng | Theo năm chỉ tính năm đủ kỳ, có ghi chú dưới biểu đồ |
| Lịch công bố | Tab con Lịch công bố (`role=region` "Lịch công bố"): hai cột từ breakpoint `wide`, **Sắp công bố (60 ngày tới)** và **Vừa công bố (30 ngày qua)**. Mỗi dòng: ngày (kèm "còn N ngày" ở phần sắp tới), tên và kỳ, ghi chú, nguồn và "Lịch chính thức" / "Dự kiến khoảng"; phần vừa công bố thêm số và thay đổi bên phải, hoặc nhãn tròn "Chưa có số" / "Đã họp". Chân thẻ: dòng miễn trừ không có số dự báo | Dòng có thẻ (đang có số) trên trang là nút: sang tab Chỉ số và chọn chỉ số đó. Hiện cả khi chưa có số liệu vĩ mô (họp FOMC) ([macro.md](macro.md#lịch-công-bố)) |

Màu trung tính: token `macro`, `macro-dim` cho đường, cột, viền thẻ đang chọn; không tô xanh đỏ theo chiều tăng giảm. Chưa có số liệu thì trang nói rõ chưa có số và dẫn sang tab Lịch (quản trị viên chạy `scripts/sync_macro.py --backfill`).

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
| `/dang-ky` | Chế độ `invite`: xong sang thẳng `/kich-hoat` nhập mã mời gửi tới email, không qua màn hình Kiểm tra email. Email, Mật khẩu kèm thanh độ dài (từ 10 ký tự), ô đồng ý ba văn bản (mở ở thẻ mới). Nút "Tạo tài khoản" chỉ bấm được khi đủ điều kiện. Xong thì sang màn hình "Kiểm tra email của bạn" với nút gửi lại (mỗi lần cách 60 giây). `signup` là `off` thì báo đăng ký đang đóng |
| `/xac-minh-email?token=` | Gửi token một lần rồi xóa khỏi thanh địa chỉ. Đúng: "Email đã được xác minh", nút vào app. Sai, đã dùng, hết hạn: "Link không còn hiệu lực" kèm ô xin link mới |
| `/quen-mat-khau` | Ô Email; luôn báo "Nếu email này có tài khoản, link đặt lại đã được gửi" |
| `/dat-lai-mat-khau?token=` | Hiện email của tài khoản, Mật khẩu mới kèm thanh độ dài, Nhập lại; báo khi hai ô khác nhau. Lưu xong thì vào trang chủ. Link hỏng thì có link nhận link mới |

### Trang Tài khoản (#50)

Mã nguồn `app/tai-khoan/`, `components/account/*`, khung chung `components/settings/*` (dựng lại theo mockup ngày 28/12/2026, bố cục ở [accounts.md](accounts.md#trang-tài-khoản)). Mỗi nhóm có tiêu đề nằm ngoài khung, các dòng nhãn và giá trị ngăn bằng kẻ mảnh; thao tác cần nhập hoặc xác nhận mở hộp thoại.

| Khối | Hành vi |
|---|---|
| Thẻ tài khoản ở menu | Nút tròn ở thanh trên cùng (chấm vàng khi sắp hết hoặc đã hết hạn); trong khung Cài đặt là dòng tên ở cuối menu, trên điện thoại là ảnh tròn góc phải. Bấm mở popup rộng 302px cạnh nút ở mọi cỡ màn: email, vai trò, "tên gói · Hết hạn dd/mm/yyyy" (Khách mời cũng hiện ở đây), ví Hạt Mầm và Giọt Sương, các mục, Đăng xuất. Esc, bấm ra ngoài hay chọn mục thì đóng. Chưa bật đăng nhập: "Máy này", không có Đăng xuất |
| Hồ sơ | Ảnh, tên, email; nút Chỉnh sửa mở hộp đổi tên và ảnh (chọn chỉ là xem trước, Lưu mới gửi, Hủy thì không đổi). Dòng Email đăng nhập (Đã xác minh), Vai trò, Ngày tham gia |
| Gói dịch vụ, Hạn mức sử dụng | Gói, số ngày còn lại, ngày hết hạn, nút Quản lý (chỉ khi đã mở bán). Lượt hỏi AI hôm nay, Mã nắm giữ, Mã theo dõi: thanh và số đã dùng / tối đa, từ 80% thanh vàng; không giới hạn thì chỉ ghi chữ |
| Bảo mật (`#bao-mat`) | Xác thực hai lớp (#78, `MfaPanel`): trạng thái, bật bằng QR hoặc khóa nhập tay, 10 mã khôi phục hiện một lần (tải về, sao chép, phải đánh dấu đã lưu), tạo mã mới, tắt; `?hai-lop=1` hiện lời nhắc lý do bị chuyển tới ([chi tiết](accounts.md#xác-thực-hai-lớp)). Đổi mật khẩu (mật khẩu hiện tại, mới, nhập lại; báo khi hai ô khác nhau); admin trong `.env` chỉ có dòng hướng dẫn `scripts/set_password.py`. Số phiên đang mở, hạn phiên này; "Đăng xuất thiết bị khác" cần bấm xác nhận, tắt khi chỉ có một phiên; nút Đăng xuất |
| Điều khoản và dữ liệu (`#dieu-khoan`) | Ba văn bản kèm bản và ngày đã đồng ý gần nhất |
| `/tai-khoan/thong-bao` | Nhóm Kênh nhận thông báo (Telegram, email) và Nội dung. Nút chuông ở trang Danh mục mở trang này. Công tắc Báo lệnh DNSE khớp (#75) khi gói có `broker`; chưa kết nối DNSE thì công tắc khóa và có link sang `/tai-khoan/ket-noi` ([chi tiết](alerts.md#lệnh-dnse-khớp)). Tải lỗi có nút Thử lại |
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
| Gói hiện tại | Tên gói (chưa có gói hoặc đã hết hạn: tên bản Miễn phí), số ngày còn lại, ngày hết hạn, trạng thái; ngày bắt đầu; nút Xem lịch sử mở hộp Lịch sử thanh toán |
| Lựa chọn gói | Mỗi gói một dòng: tên, giá, số ngày, giá mỗi ngày, mức tiết kiệm, nút Đăng ký / Gia hạn / Đổi gói. Nút So sánh mở hộp Quyền lợi từng gói |
| Phân tích Wyckoff (#94) | Thẻ mỗi gói có dòng "Phân tích Wyckoff: N mã/ngày" hoặc "không giới hạn" (`access.analysis_max`). Trang cổ phiếu của bản miễn phí: dòng "Đã xem N/5 mã hôm nay" trên biểu đồ; quá số mã (403 `view_limit`) thì thẻ `ViewLimitPanel` (`components/billing/AnalysisQuota.tsx`): lý do, link mở lại mã đã xem, nút Xem các gói ([chi tiết](subscription.md#giới-hạn-mã-xem-phân-tích)) |
| Hộp xác nhận | Số tiền, thời hạn, hạn mới nếu mua hôm nay và cách tính, quyền lợi của gói; bấm Tạo đơn và hiện QR mới tạo đơn. Ô Mã giảm giá đã bỏ (chưa có chương trình giảm giá) |
| Chờ thanh toán | Mã QR (vẽ bằng `qrcode`, SVG theo token), gói, số tiền, nội dung chuyển khoản kèm nút Sao chép, thời gian QR còn lại; tự hỏi trạng thái đơn mỗi 3 giây. Nút Hủy đơn; nút "Giả lập đã thanh toán" chỉ có ở cổng giả lập. QR hết hạn thì quay về phần chọn gói kèm thông báo |
| Đã thanh toán | Số tiền và thời điểm nhận, hạn mới (kèm hạn trước đó khi gia hạn), nút Xem phiếu thu, Về trang gói. Menu trái tải lại hạn dùng |
| Lịch sử thanh toán | Hộp thoại: gói, số tiền, thời gian, mã đơn, trạng thái, nút Phiếu thu |
| Phiếu thu | Số, ngày, mã đơn, người mua, cổng và mã giao dịch, nội dung, thời hạn, tổng tiền; ghi chú chưa phải hóa đơn điện tử |
| Danh sách theo dõi (#43) | Trang `/danh-muc/theo-doi` (`components/watchlist/WatchlistView.tsx`), hàng tab Nắm giữ / Theo dõi ở đầu cả hai trang Danh mục (`components/portfolio/PortfolioTabs.tsx`), nút ☆ Theo dõi ở trang cổ phiếu và hàng Lọc cổ phiếu (`components/watchlist/WatchButton.tsx`) ([chi tiết](watchlist.md)) |
| Đầu tư giả lập (#85) | `/dau-tu-gia-lap` (`components/paper/`): hàng tab Tổng quan, Sổ lệnh, Lịch sử (`PaperTabs`). Cạnh tiêu đề có nút Video hướng dẫn (`GuideVideo.tsx`: hộp phát video YouTube hoặc mp4, các chương bấm để tua, [chi tiết](paper-trading.md#video-hướng-dẫn)). Tổng quan: bốn thẻ Tổng tài sản, Lãi lỗ so với vốn, Tiền khả dụng (phong tỏa, chờ về), Giá trị cổ phiếu; đầu thẻ biểu đồ có ô tìm `SymbolSearch` (#90, `components/search/`: gõ mã hoặc tên công ty, không phân biệt dấu, tối đa 8 kết quả theo thứ tự đúng mã, mã bắt đầu bằng chữ gõ, tên có từ bắt đầu bằng chữ gõ, tên chứa chữ gõ, cùng nhóm xếp A-Z; ↑/↓, Enter, Esc; chọn thì đổi biểu đồ và form như bấm dòng Danh mục); biểu đồ `PaperChart` (component bọc duy nhất gọi Lightweight Charts: nến, khối lượng, mũi tên Mua dưới nến và Bán trên nến tại phiên khớp, đường giá vốn nét đứt dài và lệnh chờ nét đứt có nhãn ở mép trái, trần, tham chiếu, sàn chấm, khung 3T/6T/1N/3N/Tất cả); bảng Danh mục (bấm dòng đổi biểu đồ và form); thẻ `PaperTradeCard` (`PaperDepth.tsx`) gộp Đặt lệnh và Bước giá (#89): khi admin và máy chủ bật realtime có hàng tab [Đặt lệnh] [Bước giá]; tab Bước giá có 3 mức giá mua bán kèm khối lượng, thanh Dư mua/Dư bán, khối Giá (Sàn, TC, Trần; Thấp, TB, Cao) và khối Giao dịch (giá khớp, tổng KL, GT; nước ngoài khi có), mỗi khối 3 cột, rồi Lệnh khớp với tab con [Thời gian] [Mức giá] và thanh Khớp chủ động; bấm giá điền vào ô Giá, chuyển về LO và về tab Đặt lệnh; hỏi lại mỗi 2 giây trong phiên; không có quyền thì chỉ có form; form `PaperTicket` (Mua/Bán tô màu đặc, mã, loại lệnh theo sàn, giá (gợi ý là đóng cửa phiên mới nhất), khối lượng, dòng quy đổi `= 20.400 đ/cp · Giá trị lệnh`, cảnh báo giá ngoài trần sàn có nút Đặt bằng giá trần/sàn, badge sàn trong ô Mã, Tham chiếu / Trần / Sàn 3 cột bấm để điền giá, bấm Sức mua hoặc Khả dụng để điền khối lượng tối đa, tổng tiền dự kiến, dòng thu gọn Lý do vào lệnh, dấu (?) `HelpTip` giải thích thuật ngữ, một nút Đặt lệnh mở hộp xác nhận có tóm tắt và tiêu chí kiểm tra của server; chiều Bán có thanh `PaperRules` một dòng trên bảng tính tiền: số quy tắc bấm để xổ danh sách chip Đạt, Gần đạt, Chưa đạt và nút Xóa, "+ Thêm quy tắc" mở `RuleDialog` của Nắm giữ; nút chính "Đặt lệnh Mua" xanh, "Đặt lệnh Bán" đỏ); nhãn Chốt lãi / Chốt lỗ cạnh mã ở bảng Danh mục; nút Xuất CSV ở Sổ lệnh và ở thẻ Lệnh đã khớp của Lịch sử; bảng Lệnh trong ngày có nút Hủy; nút Đặt lại vốn (hộp xác nhận). Sổ lệnh: lọc Tất cả, Chờ khớp, Đã đóng. Lịch sử: lãi lỗ đã chốt, kết quả theo lý do vào lệnh, lệnh đã khớp, sổ cái tiền. Màn ≥ 1080px form ở cột phải 360px | Mọi số do `/api/paper*` tính. Không điền sẵn giá hay khối lượng từ tín hiệu Wyckoff ([chi tiết](paper-trading.md)) |
| Trò chơi (#103) | `/tro-choi` (`components/games/GamesHub.tsx`): mục menu cuối (trước là Giải đấu), mọi thành viên, không cho người chơi thử; 5 thẻ trò chơi, mục con Tất cả trò chơi, Đấu trí bảng điện (`/giai-dau`), Bắt Nhịp Sóng Wyckoff. `/tro-choi/bat-nhip-song` (`components/games/replay/`): sảnh chờ; HUD (Hạt Mầm, chuỗi thắng, đồng hồ vòng 20 giây đỏ ở 5 giây cuối, nút Hướng dẫn, Tạm dừng, tiến độ 5 ván), biểu đồ nến và khối lượng có hỗ trợ, kháng cự nét đứt, vùng 15 phiên chưa biết, 3 nút Mua vào, Đứng ngoài, Bán / Tránh rủi ro (phím 1, 2, 3; P tạm dừng che biểu đồ; H hướng dẫn), tua 15 nến rồi mới cộng điểm, thẻ kết quả có tín hiệu then chốt, link bài học, mã và phiên thật, mẫu hình thành công hay thất bại, màn hoàn thành (danh hiệu, thành tích của lượt, phân tích từng ván, pháo giấy) | Biểu đồ thật từ `POST /api/games/replay/round`, không lặp nhờ danh sách đã chơi ở `localStorage`; chưa có ngân hàng thì kịch bản tổng hợp; kỷ lục ở `localStorage`; `Header` trả `null` ([chi tiết](games.md#kịch-bản-từ-biểu-đồ-thật)). Đấu Trường Nến Mù `/tro-choi/dau-truong-nen-mu` (`components/games/duel/`): sảnh chọn bot, thanh VS, 60 nến chạy, MUA ALL-IN / BÁN HẾT (B, S), tổng kết; trận từ `POST /api/games/duel/round`; thách đấu bạn bè: nút tạo phòng ở sảnh chờ và thẻ tạo phòng ở tổng kết, sảnh phòng `?phong=DUEL-XXXXX` với bảng của phòng, ô nhập mã ở sảnh chờ, nút Thách đấu 1v1 ở trang giải nhóm (`?giai=`) ([chi tiết](games.md#thách-đấu-bạn-bè)) |
| Đấu trí bảng điện (#86, trước là Giải đấu) | `/giai-dau` (`components/contests/`): mục con của Trò chơi; banner giải (Giao dịch trong giải, hoặc Tham gia mở hộp biệt danh và đồng ý thể lệ), có bục ba hạng đầu và dải bốn số của mình, Đường đua (Cả nhóm, Đối đầu) cạnh bảng xếp hạng, thưởng và lịch thi đấu, hộp Lịch sử giải. `/giai-dau/<mã>`: bảng xếp hạng (dòng của mình tô `bg-raised`, ngoài top 100 thì "…" rồi dòng của mình), đường ROI theo phiên (SVG), giải thưởng, Rời giải. `/giai-dau/the-le`: thể lệ. Ô chọn tài khoản `PaperAccountPicker` trên hàng tab Đầu tư giả lập (`?tai-khoan=`) | Không hiện mã, lệnh, tổng tài sản của ai; `Header` trả `null` ở các trang này ([chi tiết](contests.md#giao-diện)) |
| Thẻ chia sẻ (#86) | Trang chi tiết giải có thẻ Thẻ chia sẻ (`ShareCards`: nút Tạo thẻ chia sẻ qua hộp xác nhận, mỗi thẻ có câu "Top 7% Giải tháng 11/2026 · ROI +8,3% sau 16 phiên", lượt mở, lượt đăng ký, nút Sao chép link, Mở, Tải ảnh dọc, Thu hồi). `/chia-se/<token>` công khai, không menu (`isBarePage`): thẻ ROI và Xếp hạng, ngày tính, dòng tiền ảo, nút Tham gia giải tháng sau (`/dang-ky?chia-se=`); ảnh 1200 × 630 (`opengraph-image`) và 1080 × 1920 (`anh-doc`) | Ảnh dùng màu cố định của bản tối (`SHARE_COLORS`), font IBM Plex Sans trong `public/fonts` ([chi tiết](contests.md#thẻ-chia-sẻ)) |
| Giả lập mua bán (#60) | Bỏ khỏi giao diện ở #85: `/danh-muc/kiem-tra-quy-tac-ban` chuyển hướng sang `/dau-tu-gia-lap`. Trước đó là trang (`components/forward/ForwardTestView.tsx`, `ForwardDialog.tsx`), mục con thứ tư của Danh mục trong hàng tab và menu trái: thẻ tổng hợp hiệu suất, hai thẻ Đang giữ và Đã chốt (sắp xếp, lọc theo mã và quy tắc), thẻ từng vị thế (nhãn Chốt lãi / Chốt lỗ như Nắm giữ, tín hiệu quy tắc, nút Chốt lãi và Chốt lỗ, sau khi chốt thì so với giữ tiếp ở 5/20/60 phiên, hiện tại và với bán theo quy tắc), form thêm vị thế. Hộp chốt có ô ghi chú lý do chốt, lệnh đã chốt hiện ghi chú và nút Sửa ghi chú; nút Xuất CSV (icon tải về, màn hẹp chỉ icon) cạnh nút Thêm vị thế giả định (icon dấu cộng), cùng kiểu với hàng nút của Nắm giữ (#66). Hệ thống không tự bán ([chi tiết](forward-test.md)) |
| Cần gói (#36) | Trang Danh mục, Lọc cổ phiếu, Bài tập, bài và kiểm tra của chương chưa mở hiện thẻ "Cần gói dịch vụ" (`components/billing/PlanRequired.tsx`): lý do từ API, nút Xem các gói. Thẻ chọn gói ghi quyền của từng gói. Menu trái có biểu tượng khóa cạnh mục chưa mở; mục lục khóa học khóa chương chưa mở ([phân quyền](subscription.md#phân-quyền)) |
| Menu trái | Từ #50 không còn mục "Gói dịch vụ" riêng: mở từ thẻ tài khoản (Gói dịch vụ và hóa đơn) hoặc tab Gói dịch vụ của trang Tài khoản. Thẻ tài khoản hiện gói, số ngày còn lại, tô màu cảnh báo khi sắp hết hoặc đã hết hạn ([Trang Tài khoản](#trang-tài-khoản-50)) |

## Trang quản trị

Đường dẫn `/quan-tri/*` (roadmap #42), chỉ admin; người khác thấy "Trang này chỉ dành cho admin". Mã nguồn `app/quan-tri/`, `components/admin/`. Nội dung 9 trang, thao tác và API ở [admin.md](admin.md).

| Phần | Hành vi |
|---|---|
| Khung (`AdminShell.tsx`) | `data-frame="admin"`: ẩn thanh điều hướng, chân trang và nút Hỗ trợ của ứng dụng. Menu trái 236px dính khi cuộn, dưới 820px là hàng ngang cuộn được. Nội dung rộng tối đa 1440px, thẻ bo 12px, nút cao 36px (44px dưới 820px) |
| Dữ liệu | Layout `app/quan-tri/(khung)/layout.tsx` gọi `/api/admin`, `/api/admin/contests` một lần, trang con đọc qua `useAdmin`; phép tính ở `lib/admin.ts` |
| Màu | Mục, dòng, cột đang chọn `attn`; nút chính `pos`; việc chờ `event`; lỗi, quá hạn `neg`. Trạng thái là chấm màu kèm chữ |
| Xác nhận | `ConfirmDialog` cho duyệt, từ chối, khóa, loại (cần lý do), trao thưởng; lỗi hiện trong hộp để bấm lại. Gia hạn xác nhận ngay trong ngăn chi tiết sau khi xem trước hạn mới |
| Đang tải, trống, lỗi | `loading.tsx` giữ đúng khung; ngăn chi tiết, bảng phiên cuối và lệnh có `Skeleton`, lỗi có nút Thử lại; danh sách trống có câu nói rõ |

## Lọc cổ phiếu

Đường dẫn `/loc-co-phieu`; phễu điều kiện, bộ lọc có sẵn, bộ cột, cách quét và API ở [screener.md](screener.md). Trang này dùng màu chàm `--color-attn` cho phần người dùng đang chọn; xanh, đỏ chỉ dùng cho tăng, giảm.

## Khóa học

Đường dẫn `/khoa-hoc` (bài đang học dở, tìm bài, dải lộ trình, các khóa), `/khoa-hoc/<mã khóa>` (`#chuong-N` mở một chương) và `/khoa-hoc/<mã khóa>/<mã bài>`; các trang này không có `Header` (ô mã, pill trạng thái). Bài tập đánh dấu sự kiện ở `/khoa-hoc/<mã khóa>/bai-tap` (danh sách đề) và `/khoa-hoc/<mã khóa>/bai-tap/<mã đề>` (biểu đồ nến và khối lượng, công cụ đánh dấu, kết quả). Bài đã dựng video thêm tab Video (`LessonVideo`: video có phụ đề, danh sách slide kèm thời điểm để nhảy tới); trang `/khung-slide` (không có `Sidebar`, `Header`, không cần đăng nhập) chỉ để script chụp slide. Bài có quiz thêm tab Quiz cạnh Slide và Bài đọc (`QuizView`: câu hỏi dạng nhóm radio, nộp xong tô đáp án và lựa chọn sai, kèm giải thích); mục lục ghi nhãn Quiz và điểm cao nhất. Kiểm tra cuối chương ở `/khoa-hoc/<mã khóa>/kiem-tra/<số chương>` (`ChapterQuizView` dùng lại `QuizView`, kết quả có link bài nguồn), mở từ dòng cuối mỗi chương trong mục lục và thẻ dưới bài cuối chương. Cách tách bài, kiểu slide, lệnh sinh slide, bài tập, quiz và API ở [course.md](course.md). Menu có bảy mục (thêm Khóa học cạnh Gói dịch vụ): dưới 640px xếp hai hàng, bốn và ba tab.

## Chưa làm (cần quyết định trước khi mở ra Internet)

- Giới hạn tần suất chung cho `/api/ask`; hạn mức lượt hỏi theo gói đã có ở #41 ([llm-usage.md](llm-usage.md)), đăng nhập đã có, xem mục Trang đăng nhập.
- Khung 15 phút / giờ: cần nguồn dữ liệu trong ngày và hiệu chỉnh lại ngưỡng.
- Content-Security-Policy cho giao diện Next.js (cần nonce cho script nội tuyến của Next); hiện chỉ đặt `X-Frame-Options`, `nosniff`, `Referrer-Policy`.
