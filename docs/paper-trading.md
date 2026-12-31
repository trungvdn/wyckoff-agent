# Đầu tư giả lập

Roadmap #85. Menu mới **Đầu tư giả lập**, tách mục con Giả lập mua bán (#60) khỏi Danh mục thành mục riêng ở menu trái. Người dùng có tài khoản tiền ảo, đặt lệnh như ở công ty chứng khoán; lệnh khớp theo giá khớp thật trên HOSE, HNX, UPCOM; cổ phiếu và tiền về theo T+2. Mục tiêu là cho người mới tập đặt lệnh và kỷ luật dòng tiền trước khi đầu tư thật.

Kế hoạch và mockup trình ngày 22/11/2026, người dùng chốt cùng ngày ([Quyết định](#quyết-định)). Mockup vẽ trong phiên Claude Code, chưa đăng; số liệu trong mockup chỉ để minh họa.

Trang chỉ mô tả trạng thái tài khoản ảo và quy tắc bán đạt hay chưa. Không khuyến nghị mua bán, không xếp hạng mã. Bảng xếp hạng người chỉ có ở giải đấu ([contests.md](contests.md), #86) và không hiện mã, lệnh hay danh mục của ai (mục Nguyên tắc của [roadmap](roadmap.md#nguyên-tắc)).

## Mục tiêu sản phẩm

- Chứng minh tính năng giải quyết được nỗi đau của người mới (Product-Market Fit): sợ mất tiền khi chưa quen đặt lệnh, chưa hiểu T+2, bước giá, trần sàn.
- Mốc: 10.000 – 50.000 người dùng hoạt động, tỷ lệ chuyển sang đầu tư thật cao (kết nối DNSE, #19).
- Người dùng hoạt động: mở trang hoặc đặt lệnh ít nhất một lần trong 30 ngày.

Mốc này cần mở đăng ký rộng, nên phụ thuộc điều kiện chuyển giai đoạn của dự án ([Giai đoạn dự án](roadmap.md#giai-đoạn-dự-án)): hiện đăng ký chỉ bằng mã mời, VM có 1 GiB RAM, các mục bảo mật #23, #78–#82 chưa xong.

## Vị trí

| Tab | Đường dẫn | Nội dung |
|---|---|---|
| Bảng giá | `/dau-tu-gia-lap/bang-gia` | Dải chỉ số, bảng giá ba kiểu xem và ngăn chi tiết mã trên một màn hình; Mua, Bán hoặc bấm ô giá sang Đặt lệnh ([chi tiết](#bảng-giá)) |
| Đặt lệnh | `/dau-tu-gia-lap` | Bàn giao dịch một màn hình: dải tài khoản, cột mã, biểu đồ, bước giá, phiếu lệnh, khay danh mục và lệnh ([bố cục](#bố-cục-trang-đặt-lệnh)) |
| Danh mục | `/dau-tu-gia-lap/danh-muc` | Tổng tài sản, phân bổ, từng mã đang giữ theo trạng thái quy tắc bán tự đặt; cân tỷ trọng; thử kịch bản ([chi tiết](#danh-mục)) |
| Sổ lệnh | `/dau-tu-gia-lap/so-lenh` | Mọi lệnh, lọc theo trạng thái, hủy lệnh chờ |
| Lịch sử | `/dau-tu-gia-lap/lich-su` | Xem lại từng thương vụ, so sánh khi lãi và khi lỗ, lệnh đã khớp, sổ cái tiền, ghi chú, xuất CSV ([chi tiết](#lịch-sử)) |
| Tài sản | `/dau-tu-gia-lap/tai-san` | Biến động tổng tài sản theo kỳ so với VN-Index, cơ cấu tài sản, nguồn gốc lãi lỗ, biến động theo phiên ([chi tiết](#tài-sản)) |

- Mục menu "Đầu tư giả lập" ngang hàng Danh mục; Danh mục bỏ mục con Giả lập mua bán (còn Nắm giữ, Theo dõi, Sổ lệnh DNSE).
- Trang Giả lập mua bán cũ (#60, vị thế nhập tay) bỏ khỏi giao diện, không chuyển sang menu mới. Bảng `ft_positions`, `ft_rules` giữ trong database, không xóa. `/danh-muc/kiem-tra-quy-tac-ban` chuyển hướng sang `/dau-tu-gia-lap`.
- Mọi người dùng đã đăng nhập, không phân gói.
- Màn hẹp dưới 1280px: hàng tab ở đầu trang như Danh mục (#71).
- Tài khoản giải chưa tới ngày thi đấu (`status` "upcoming", 27/11/2026): nhãn đổi sang vàng cam `bg-ref/15 text-ref`
  "Sắp diễn ra · Mở từ 01/12/2026" (giải đã kết thúc: xám "Giải đã kết thúc · chỉ xem"; đang diễn ra: xanh "Trong giải ·
  không đặt lại vốn"; `contestBadge`). Tab Tổng quan có thanh báo ngay trên hàng KPI (`border-ref/30 bg-ref/10`):
  "Giải tháng 12/2026 chưa bắt đầu — cổng đặt lệnh sẽ mở từ phiên 01/12/2026 (vốn cấp: 100.000.000 đ)." kèm nút
  "Chuyển về Tập luyện" (đổi `?tai-khoan=` như ô chọn). Server vẫn từ chối lệnh trước phiên đầu như cũ.
- Đổi tài khoản ở tab Tổng quan không tải lại trang server: chỉ đổi `?tai-khoan=` bằng `history.pushState`, trang giữ số
  liệu đang hiện, làm mờ thẻ tài sản và Danh mục (`opacity-60`) tới khi tài khoản mới về. Số liệu lưu cache theo tài
  khoản trong trang (không lưu ở module, để đăng xuất rồi đăng nhập người khác không thấy số cũ); sau lần tải đầu, trang
  tải trước các tài khoản còn lại trong ô chọn, nên lần đổi sau hiện ngay rồi tải lại ngầm. Biểu đồ giữ nguyên (cùng
  mã, cùng nến), chỉ vẽ lại giá vốn, lệnh chờ, dấu khớp của tài khoản mới. Đang đổi thì tạm không hỏi lại lệnh khớp.
  Tab Sổ lệnh, Lịch sử vẫn tải lại trang khi đổi.
- Bấm một dòng ở cột mã, Nắm giữ hay sổ lệnh: đổi mã ngay, trang không cuộn. Biểu đồ lưu cache theo (tài khoản, mã) và tải
  trước các mã đang giữ; mã chưa có trong cache thì giữ biểu đồ cũ mờ `opacity-50` tới khi số liệu mới về (không xóa trắng).
- Tải nhanh trang Đặt lệnh (22/12/2026). Gói JS: `page.tsx` chỉ kéo view của tab trên URL; tab khác (`lazyViews.tsx`), hộp sửa
  lệnh và thêm quy tắc bán (`lazyDialogs.tsx`), thư viện biểu đồ (`PaperChartPane.tsx`), tab Quy tắc bán là gói riêng, tải trước
  lần lượt lúc trang rảnh (`idleQueue` ở `web/lib/whenIdle.ts`). Báo giá, biểu đồ của mã đang giữ và các tài khoản khác cũng tải
  trước lúc rảnh, sau khi mã đang xem đã hiện. Số nhảy theo giây nằm ở component nhỏ: giá trực tiếp ở `PaperChartPane`, bước giá ở
  `DepthProvider` (`PaperDepth.tsx`), dòng danh mục, lệnh khớp là `memo`; form chỉ nhận `TicketAccount` (sức mua, Margin, khả dụng,
  phí) nên không vẽ lại khi giá đổi. Thêm số realtime mới thì đọc ở component lá, không đưa vào `PaperOverviewView`.
- Tab Đặt lệnh đang ẩn (đang ở Bảng giá, Tài sản...) thì tạm dừng hỏi giá, bước giá, tài khoản; quay lại thì hỏi ngay một lần và
  vẫn báo lệnh khớp thêm trong lúc ẩn (`check` của `useLiveFills`). Server vẫn khớp lệnh và lưu lệnh khớp như thường.
- Bảng lệnh (Lệnh trong ngày ở Tổng quan và tab Sổ lệnh, `OrderRows`): cột Phiên ghi `11:11 · 26/11/2026` (giờ đặt ·
  ngày phiên áp dụng, font mono); cột KL / khớp đệm phải rộng; Trạng thái là pill nền mờ (`statusParts`, `STATUS_PILL` ở
  `labels.ts`): Khớp hết, Khớp một phần xanh `bg-pos/15`; Chờ khớp, Chờ hủy vàng `bg-ref/15`; Đã hủy, Hết hạn, Đã sửa
  xám `bg-raised`; lý do (hủy giữa phiên, giá ở trần hoặc sàn cả phiên...) ghi nhỏ dưới pill. Lệnh có phần khớp thì
  bấm pill mở phí, thuế; lệnh chờ có nút Sửa (chỉ LO) và Hủy cuối dòng.
- Tab Lịch sử: làm lại ngày 22/12/2026, xem [Lịch sử](#lịch-sử). Lãi lỗ đã chốt bằng 0 màu chữ thường, khác 0 mới xanh / đỏ.
  `PaperStore.ledger` trả thêm `symbol`, `side`,
  `quantity`, `price` của lần khớp (dòng điều chỉnh quyền chỉ có `symbol`, ghép với `paper_rights` theo ngày và số tiền).

## Bố cục trang Đặt lệnh

Thiết kế lại ngày 22/12/2026 (mockup đã duyệt). Từ 1081px trang vừa đúng một màn hình, từng vùng cuộn riêng, nút Đặt lệnh luôn
nhìn thấy. Lưới ở khối "Bàn giao dịch" của `web/app/globals.css` (`.desk`, `.desk-grid`), dựng ở `PaperOverviewView.tsx`. Các mục
cũ bên dưới nói "4 thẻ KPI", "hộp Xác nhận", "tab con Đặt lệnh / Khớp lệnh / Thông tin" là bản trước; khác nhau thì theo mục này.

| Vùng | Component | Nội dung |
|---|---|---|
| Dải tài khoản | `PaperAccountStrip` | Ô chọn tài khoản, nhãn Tiền ảo, Đặt lại vốn; Tài sản ròng, Lãi lỗ trong phiên, Sức mua, Đang phong tỏa, Giá trị cổ phiếu, Vay Margin, dồn về bên phải (màn hẹp ẩn bớt từ phải) |
| Cột mã | `PaperWatchPanel` | Từ 1360px, ẩn hiện bằng nút ở biểu đồ: nhóm mã, tìm mã, sắp xếp, đường giá 30 phiên (`/api/paper/sparks`). Trong phiên, giá và % ([giá trực tiếp](#giá-trong-phiên-ở-cột-mã)) |
| Biểu đồ | `PaperChartPane`, `PaperChart` | Giá, khung thời gian, EMA 20 và 50, Trần / TC / Sàn, đường lệnh kéo được; nút Thông tin, Cơ bản, Wyckoff mở popup ([Phân tích nhanh](#phân-tích-nhanh)) |
| Bước giá | `DepthColumn` (`PaperDepth.tsx`) | 3 mức giá, dư mua bán, lệnh khớp theo thời gian hoặc mức giá; bấm giá để điền vào phiếu |
| Phiếu lệnh | `PaperTicket` | Mục [Phiếu lệnh và bước xem lại](#phiếu-lệnh-và-bước-xem-lại) |
| Khay dưới | `PaperDock` | Nắm giữ, Chờ khớp, Đã khớp hôm nay, Quy tắc bán; ba cỡ thấp, vừa, cao |

- **Điện thoại (dưới 1081px):** tab Biểu đồ, Bước giá, Danh mục; hai nút Bán, Mua ghim đáy mở phiếu lệnh trượt từ dưới lên. Esc, nút
  × hoặc chạm nền để đóng; đặt lệnh xong thì phiếu tự thu lại.
- **Phím tắt:** `M` mua, `B` bán, `/` vào ô tìm mã. Không chạy khi đang gõ hoặc đang mở hộp thoại.
- **Hàng tab chung và lời mời mở tài khoản thật** không có ở trang này để dành chỗ. Chơi thử vẫn có hàng chơi thử; trang đo vị trí
  bắt đầu (`--desk-top`) để vẫn vừa màn hình.
- **Lệnh vừa khớp** báo ở góc dưới trái, kèm nút đặt quy tắc bán khi mã chưa có quy tắc.

### Giá trong phiên ở cột mã

Từ 31/12/2026, với tài khoản xem được realtime, giá, % và màu ở cột mã theo giá trực tiếp (`web/lib/livePrice.ts::liveBoardRow`):

- Mã đang xem lấy đúng số ở đầu biểu đồ (`shownQuote.ts`, 3 giây một lần).
- Mã khác lấy từ `/api/realtime/market/stocks` 5 giây một lần, gửi kèm nhóm đang mở để server hỏi dày các mã đó
  ([broker-dnse.md](broker-dnse.md#giá-trong-phiên-của-mọi-mã-hose)). Mã ngoài VN30 có thể chậm 20 đến 120 giây.
- Mã UPCOM, tài khoản không xem được realtime, lúc mất kết nối: giữ số của `/api/paper/board`. Khối lượng luôn theo đường này,
  30 giây một lần; mã không được nghe trực tiếp thì là khối lượng của phiên trước.

### Phiếu lệnh và bước xem lại

- Từ trên xuống: Mua / Bán, loại lệnh, dải giá Sàn – Thấp – TC – Cao – Trần có thanh kéo (`PriceBand`), Giá, Khối lượng, 25–100%,
  Sức mua và nguồn vốn, quy tắc bán kèm lệnh, bảng ảnh hưởng của lệnh, vùng thông báo cao cố định, nút Đặt lệnh.
- Quy tắc bán kèm lệnh mặc định thu gọn, bấm tiêu đề để mở; thu gọn khi đã chọn thì mức đã chọn vẫn hiện.
- Không mức Chốt lỗ, Chốt lãi nào được chọn sẵn. Quy tắc chỉ báo khi đạt, hệ thống không tự bán.
- Bấm Đặt lệnh thì phiếu đổi sang bước xem lại ngay tại chỗ (vùng "Xác nhận lệnh giả lập", không phải hộp thoại): kết quả kiểm tra của
  server, tiền phong tỏa, bảng trước và sau lệnh, lý do vào lệnh. Bấm Xác nhận đặt lệnh mới gửi.

### Ảnh hưởng của lệnh

`POST /api/paper/orders/check` trả thêm `impact` (`wyckoff/paper/impact.py`), tính khi lệnh khớp hết ở giá đặt: tiền mặt, khối lượng, giá
vốn, tỷ trọng của mã trước và sau, giá hòa vốn (gồm phí, thuế) và lãi lỗ nếu bán ở mức Chốt lỗ, Chốt lãi đang chọn. Mọi số do server
tính bằng cùng hàm phí, thuế với OMS; giao diện chỉ hiển thị. Bán thì tiền bán trả nợ Margin trước (cả nợ của mã khác). Giá
sai bước hoặc ngoài trần sàn thì `impact` là `null`. Lời gọi này không lưu lệnh.

### Đường lệnh trên biểu đồ

- Nhập giá ở phiếu thì biểu đồ có đường giá đặt kèm nhãn; kéo nhãn để đổi giá. Giá thả ra luôn đúng bước giá, nằm trong trần sàn.
  Bàn phím: mũi tên lên, xuống đổi một bước giá. Mức Chốt lỗ, Chốt lãi đang chọn có đường chấm riêng, không kéo được.
- Phiếu và biểu đồ trao đổi qua `orderDraft.ts` (kho nhỏ ngoài state của trang) nên kéo giá không vẽ lại cả trang.
- EMA 20, 50 do server tính (`ema` của `/api/paper/chart/{mã}`), chỉ để xem.

## Giai đoạn

| Giai đoạn | Khớp lệnh | Điều kiện |
|---|---|---|
| 1 | Sau phiên, theo nến 1 phút DNSE từ lúc đặt lệnh | Làm ngay |
| 2 | Trong phiên, từng lệnh khớp thật (`tick_extra.G1`), [chi tiết](#khớp-trong-phiên) | Đã có code, tắt mặc định (`WYCKOFF_PAPER_LIVE=1`); MVP nội bộ, bật công khai cần thỏa thuận phân phối dữ liệu với DNSE ([Bản quyền dữ liệu](#bản-quyền-dữ-liệu)) |
| 3 | Như giai đoạn 2, nhiều worker | Hạ tầng production (#81) |

Tài liệu này mô tả chi tiết giai đoạn 1 và 2 (mục [Khớp trong phiên](#khớp-trong-phiên)); giai đoạn 3 chỉ ghi hướng làm.

## Tài khoản ảo

- Mỗi người dùng một tài khoản, tạo khi mở trang lần đầu. Vốn ban đầu 100.000.000 đồng (trong config).
- **Đặt lại vốn:** xóa lệnh, sổ cái, danh mục của tài khoản ảo, cấp lại vốn ban đầu. Cần `{confirm: true}`, ghi số lần đặt lại.
- Tiền tính bằng đồng, lưu kiểu số nguyên (`BIGINT`) để không lệch do số thực; giá lệnh nhập theo nghìn đồng như phần còn lại của app (`61,00`).

| Số dư | Cách tính |
|---|---|
| Tiền mặt | Tổng sổ cái (vốn, mua, bán, phí, thuế) |
| Phong tỏa | Tiền giữ cho lệnh mua đang chờ: giá đặt × khối lượng còn khớp được + phí (lệnh sửa: trừ cả phần các lệnh cũ đã khớp, [Sửa lệnh](#sửa-lệnh)) |
| Tiền chờ về | Tiền bán chưa tới mốc T+2 |
| Tiền khả dụng (sức mua, `available_cash`) | Tiền mặt − phong tỏa; **gồm tiền bán chờ về T+2** (30/11/2026: bán khớp xong dùng mua mã khác ngay trong phiên). Tiền rút được (`withdrawable_cash`) = tiền mặt − phong tỏa − tiền chờ về, không gồm tiền chờ về; bật Margin thì sức mua mã VN30 gồm phần vay ([Margin](#margin)) |
| Giá trị cổ phiếu | Khối lượng × giá đóng cửa gần nhất trong `cache/` |
| Tổng tài sản | Tiền mặt + giá trị cổ phiếu − dư nợ Margin |

## Quy tắc đặt lệnh (OMS)

Kiểm tra trước khi nhận lệnh, dùng lại `check_order` và `tick_size` của #20 (`wyckoff/dnse_trading.py`, `wyckoff/indicators/ticks.py`). Lệnh sai thì trả từng dòng kiểm tra như form lệnh DNSE.

| Kiểm tra | Quy tắc |
|---|---|
| Khối lượng | Lô chẵn, bội số của 100. Lô lẻ chưa làm |
| Bước giá | HOSE: dưới 10.000đ bước 10đ; 10.000 – 49.950đ bước 50đ; từ 50.000đ bước 100đ. HNX, UPCOM: 100đ |
| Trần, sàn | Giá tham chiếu là giá đóng cửa phiên trước; biên HOSE ±7%, HNX ±10%, UPCOM ±15% (cùng `BANDS` của `wyckoff/realtime.py`). Cổ phiếu HNX giao dịch ở HOSE từ 28/12/2026; quy tắc HNX trong bảng này chỉ còn cho phiên trước đó ([chi tiết](data-source.md#hnx-chuyển-sang-hose)). Ngày đầu niêm yết và ngày giao dịch không hưởng quyền lấy giá tham chiếu từ `secdef` của DNSE |
| Loại lệnh | LO mọi sàn; ATO chỉ HOSE; ATC HOSE, HNX. MTL (lệnh thị trường, trước gọi là MP) HOSE, HNX từ 25/12/2026, chỉ nhận trong đợt khớp lệnh liên tục ([chi tiết](#lệnh-thị-trường-mtl)). UPCOM chỉ có LO |
| Lệnh mua | Tiền khả dụng ≥ giá đặt × khối lượng + phí mua. Đủ thì phong tỏa số tiền này. MTL, ATO, ATC phong tỏa theo giá trần |
| Lệnh bán | Cổ phiếu khả dụng (đã qua T+2, chưa phong tỏa) ≥ khối lượng. Đủ thì phong tỏa số cổ phiếu này |
| Số lệnh | Tối đa 50 lệnh chờ một lúc, chống lạm dụng |

**Phiên áp dụng của lệnh:**

| Lúc đặt (giờ Việt Nam) | Lệnh thuộc phiên |
|---|---|
| Ngày giao dịch, trước 9:00 | Phiên hôm đó, khớp từ đầu phiên |
| Trong giờ giao dịch (9:00 – 11:30, 13:00 – 14:45; UPCOM tới 15:00) | Phiên hôm đó, chỉ khớp với giá từ phút sau lúc đặt |
| Nghỉ trưa | Phiên hôm đó, khớp từ 13:00 |
| Sau giờ giao dịch, ngày nghỉ | Phiên giao dịch kế tiếp |

ATO đặt sau 9:15 (HOSE), ATC đặt sau 14:45 thì sang phiên kế tiếp. Lệnh là lệnh trong ngày: chưa khớp hết thì phần còn lại hết hạn cuối phiên, mở phong tỏa. Hủy được lệnh đang chờ. Hủy trong phiên khớp các nến phút đã hoàn tất trước phút hủy, rồi đóng lệnh và mở phong tỏa ngay (cần nến phút DNSE; chưa có nến thì trả 503 và lệnh giữ nguyên). Sau giờ đóng cửa, job sau phiên chốt.

### Giá tham chiếu và sàn của mã

`wyckoff/paper/quotes.py`, dùng cho form lệnh và kiểm tra trước khi nhận lệnh:

- **Sàn:** `marketId` trong `/price/{mã}/secdef` của DNSE (khóa market data `WYCKOFF_DNSE_MD_*`), lưu đệm theo ngày; lỗi thì hỏi lại lần sau. Không lấy được thì báo "Chưa xác định được sàn", không đoán. Mã DEMO coi là HOSE để chạy thử không cần mạng.
- **Giá tham chiếu:** lệnh thuộc phiên hôm nay dùng `basicPrice` của `secdef` (đúng cả ngày giao dịch không hưởng quyền). Lệnh thuộc phiên sau (đặt sau giờ đóng cửa, ngày nghỉ) hoặc không có `secdef`: giá đóng cửa phiên giao dịch liền trước trong `cache/`. Cache chưa có phiên đó (chưa đồng bộ giá sau phiên) thì báo lỗi và chờ đồng bộ.
- Giá trị cổ phiếu trong thẻ tài sản tính theo đóng cửa gần nhất trong `cache/` (giá đã điều chỉnh); lệnh khớp lưu giá thật.

## Khớp lệnh giai đoạn 1

Khác sàn thật (lệnh của người dùng khớp với nhau), lệnh giả lập khớp theo giá khớp thật của thị trường. Giai đoạn 1 chạy một lần sau phiên (`scripts/paper_match.py`, sau khi đồng bộ giá):

1. Lấy các mã có lệnh thuộc phiên hôm nay.
2. Tải nến 1 phút của hôm nay cho từng mã qua DNSE REST `/price/ohlc` (`resolution=1`, cùng cách `RealtimeHub.prime` làm) bằng khóa market data `WYCKOFF_DNSE_MD_*`. Chỉ server dùng, không trả nến phút cho trình duyệt.
3. Với mỗi lệnh, chỉ xét các nến phút **bắt đầu sau lúc đặt lệnh**. Đây là chỗ chống look-ahead: lệnh đặt lúc 10:30 không được khớp nhờ giá thấp lúc 10:00.
4. Ghi lệnh khớp vào sổ cái, cập nhật danh mục, mở phong tỏa phần thừa.

| Lệnh | Quy tắc khớp |
|---|---|
| ATO | Giá mở cửa của phiên (khớp lệnh định kỳ mở cửa), toàn bộ khối lượng trong giới hạn thanh khoản |
| ATC | Giá đóng cửa của phiên |
| MTL | Giá mở của phút đầu tiên được xét; phần chưa khớp chờ như LO ở giá đó ± một bước giá ([chi tiết](#lệnh-thị-trường-mtl)) |
| LO mua, giá đặt ≥ giá mở của phút đầu tiên được xét | Khớp ngay ở giá mở của phút đó (lệnh "chủ động", không trả cao hơn giá thị trường) |
| LO mua, chờ | Phút nào có giá thấp nhất **nhỏ hơn** giá đặt thì khớp ở giá đặt; cả phút đều thấp hơn giá đặt (giá cao nhất < giá đặt) thì khớp ở **giá mở** của phút đó, vì thị trường không có giá đặt trong phút ấy. Giá thấp nhất **bằng** giá đặt thì chỉ khớp một phần (lệnh phải xếp hàng ở mức giá đó) |
| LO bán | Đối xứng: giá đặt ≤ giá mở thì khớp ở giá mở; chờ thì khớp khi giá cao nhất lớn hơn giá đặt (cả phút đều cao hơn giá đặt thì ở giá mở), bằng giá đặt thì một phần |

**Giá khớp luôn có thật trong phút đó (đổi ngày 28/12/2026):** trước đây từ phút thứ hai phần còn lại luôn khớp ở giá đặt. Lệnh mua 2.500 SHB giá trần 11,00 ngày 22/12/2026 khớp 500 ở 10,25 rồi 2.000 ở 11,00, dù cả ngày cao nhất chỉ 10,35. Quy tắc mới áp dụng cho job sau phiên và phần bù bằng nến phút của [khớp trong phiên](#khớp-trong-phiên); lệnh, bảng xếp hạng đã ghi sổ không tính lại. Khớp theo từng lệnh khớp thật (tick) không đổi. `scripts/paper_verify.py` đối chiếu phiên trước `OPEN_RULE_FROM` (29/12/2026, `wyckoff/paper/reference.py`) theo quy tắc cũ: đưa bản này lên server sau khi job 16:40 ngày 28/12 chạy xong; lên muộn hơn thì dời ngày đó sang phiên đầu tiên chạy quy tắc mới.

**Mô phỏng thanh khoản:** khối lượng khớp của một lệnh trong một phút không vượt quá 10% khối lượng khớp thật của phút đó (trong config); phần còn lại chuyển sang phút sau, hết phiên thì khớp một phần. Lệnh khớp ở mức giá đặt (giá chạm đúng mức) chỉ lấy tối đa một nửa giới hạn này. Lệnh của nhiều người dùng trên cùng mã không cộng dồn với nhau ở giai đoạn 1: mỗi lệnh xét riêng với khối lượng thật. Khối lượng khớp làm tròn xuống lô 100.

**Trần, sàn không còn đối ứng:** phiên mà giá cao nhất bằng giá thấp nhất bằng giá trần thì lệnh mua không khớp (không còn người bán); đối xứng với giá sàn cho lệnh bán. Quy tắc này đề ra cho giải đấu ([contests.md](contests.md#xếp-hạng)), áp dụng cho mọi tài khoản.

**Thiếu dữ liệu:** không tải được nến phút thì thử lại ở lần chạy sau (lịch chạy hai lần sau phiên). Tới đầu phiên kế tiếp vẫn không có thì lệnh hết hạn với lý do "Thiếu dữ liệu khớp", mở phong tỏa. Không khớp bằng nến ngày cho lệnh đặt trong phiên.

Nến phút của DNSE là giá thật chưa điều chỉnh, cùng mặt bằng với giá đặt của hôm nay. Sổ cái lưu giá thật lúc khớp, không đổi khi `cache/` điều chỉnh giá về sau.

## Job khớp sau phiên

`scripts/paper_match.py` (lõi ở `wyckoff/paper/job.py`, tải nến ở `wyckoff/paper/minutes.py`):

- Gom các (phiên, mã) còn lệnh chờ, chỉ lấy phiên đã đóng cửa quá 5 phút. Mỗi cặp tải nến phút một lần rồi chốt lệnh của mọi người dùng.
- Nến phút tải song song tối đa 3 lượt gọi DNSE cùng lúc (`FETCH_WORKERS` ở `wyckoff/paper/job.py`; DNSE chưa công bố giới hạn nên giữ thấp), chốt lệnh vẫn tuần tự. Giới hạn lượt gọi (429), lỗi mạng, lỗi máy chủ thì chờ 2 rồi 4 giây và thử lại tối đa 2 lần; khóa sai, thiếu khóa thì không thử lại. Thêm 28/11/2026.
- Giá đóng cửa trong `cache/` cho điều chỉnh quyền và Margin: mỗi mã đọc file một lần cho cả lần chạy (`cache_closes`).
- Tải lỗi, hoặc DNSE trả rỗng, thì lệnh giữ nguyên để lần chạy sau thử lại; tới giờ mở cửa phiên kế tiếp vẫn thiếu thì hết hạn (`no_data`). Lỗi của một mã không chặn các mã khác; lần chạy có mã lỗi thoát mã 1.
- Chạy lặp an toàn: lệnh đã chốt không xét lại, mỗi lệnh chốt dưới khóa của tài khoản.
- `--dry-run` tải nến và in số lệnh sẽ khớp hết, khớp một phần, hết hạn của từng mã, không ghi. `--date` giới hạn phiên được chốt. Nhật ký ở `output/paper.log`, không có người dùng, số tiền hay khối lượng.

```bash
python scripts/paper_match.py --dry-run
python scripts/paper_match.py
```

Lịch 15:10 và 16:40 thứ Hai – thứ Sáu; lần 16:40 thử lại mã tải lỗi lúc 15:10.

- VM: `deploy/wyckoff-paper.service` và `.timer`, chạy trong container `api` (dùng khóa `WYCKOFF_DNSE_MD_*` như nến realtime), `Persistent=true` nên VM tắt thì chạy bù khi bật lại.

  ```bash
  sudo cp deploy/wyckoff-paper.service deploy/wyckoff-paper.timer /etc/systemd/system/
  sudo systemctl daemon-reload && sudo systemctl enable --now wyckoff-paper.timer
  ```

- Windows (máy phát triển):

  ```powershell
  $action = New-ScheduledTaskAction -Execute "python" -Argument "scripts\paper_match.py" -WorkingDirectory "C:\Backend Engineer\wyckoff_agent"
  $trigger = @((New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday,Tuesday,Wednesday,Thursday,Friday -At 15:10), (New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday,Tuesday,Wednesday,Thursday,Friday -At 16:40))
  Register-ScheduledTask -TaskName "Wyckoff Paper Match" -Action $action -Trigger $trigger
  ```

## Hạch toán và thanh toán T+2

Mọi thay đổi tiền đi qua sổ cái `paper_ledger` (chỉ thêm dòng, không sửa). Đặt lệnh, khớp, hủy, hết hạn của cùng một tài khoản chạy tuần tự bằng khóa theo người dùng (`Conn.lock`), trong một transaction Postgres.

| Thời điểm | Mua | Bán |
|---|---|---|
| Đặt lệnh | Phong tỏa tiền | Phong tỏa cổ phiếu |
| Khớp (ngày T) | Trừ tiền (giá khớp × khối lượng + phí), cổ phiếu ở trạng thái Chờ về | Trừ cổ phiếu, tiền (sau phí, thuế) ở trạng thái Chờ về |
| 13:00 ngày T+2 | Cổ phiếu Khả dụng, bán được từ phiên chiều | Tiền Khả dụng |

- Không có cronjob chuyển trạng thái: mỗi lô cổ phiếu và mỗi khoản tiền bán lưu mốc `available_at`; trạng thái tính lúc đọc, nên không chạy sót hay chạy lặp.
- Vị thế không có bảng riêng: số lượng, giá vốn bình quân (gồm phí mua) và lãi lỗ đã chốt tính lại từ `paper_fills` lúc đọc; tiền mặt bằng tổng `paper_ledger`. Tiền và cổ phiếu đang phong tỏa tính từ lệnh còn chờ.
- Hủy lệnh trước giờ áp dụng của lệnh thì mở phong tỏa ngay; hủy trong phiên thì khớp các nến phút đã hoàn tất trước mốc hủy (`PaperStore._close_now`), đóng lệnh và mở phong tỏa trong cùng giao dịch; ATC chưa tới giờ đóng cửa không khớp lần nào. Sau giờ đóng cửa thì ghi mốc hủy, job sau phiên chốt. Nến chưa đủ thì ném `QuoteUnavailable` (route trả 503), không ghi gì.
- T+2 tính theo ngày giao dịch: lịch nghỉ lễ ở `config/holidays.yaml`. Năm 2025, 2026 lấy từ các ngày thường không có phiên VNINDEX trong `cache/` (đối chiếu ngày 24/11/2026); năm sau thêm khi Sở giao dịch công bố.
- Mốc 13:00 T+2 (cổ phiếu về sau phiên sáng) theo quy định hiện hành; để trong config nếu quy định đổi.

**Phí và thuế** (trong `config/paper.yaml`):

| Khoản | Mức |
|---|---|
| Phí giao dịch | 0,15% giá trị khớp, mỗi chiều |
| Thuế thu nhập khi bán | 0,1% giá trị bán |

**Lãi lỗ:** giá vốn bình quân gia quyền (như Nắm giữ, #65), gồm phí mua. Lãi lỗ chưa chốt theo giá đóng cửa gần nhất; lãi lỗ đã chốt trừ phí và thuế bán. Giai đoạn 1 cập nhật sau phiên, giai đoạn 2 cập nhật qua WebSocket.

**Quyền (cổ tức, chia tách):** làm ở #86 bước 2 (`wyckoff/paper/rights.py`, xong ngày 24/11/2026), cho cả tài khoản tập luyện và tài khoản giải. Không có nguồn dữ liệu sự kiện quyền, nên phát hiện qua giá đã điều chỉnh của `cache/`:

- Sau khi khớp lệnh, `scripts/paper_match.py` ghi mốc giá đóng cửa của phiên mới nhất trong cache cho mỗi mã đang có trong tài khoản ảo (bảng `paper_marks`, không ghi đè).
- Lần chạy sau, so mốc của phiên liền trước với giá cache hiện tại của cùng phiên. Lệch quá 0,5% thì phiên mới nhất là ngày giao dịch không hưởng quyền. Mỗi tài khoản đang mở giữ mã tới cuối phiên liền trước (kể cả phần chờ về) được bù tiền = số cổ phiếu × (mốc − giá đã điều chỉnh) × 1.000 đồng. Khoản bù ghi vào bảng `paper_rights` và dòng sổ cái `rights` ("Điều chỉnh quyền", mốc giờ 15:00 ngày không hưởng quyền).
- Tiền bù trừ vào giá vốn của vị thế, nên lãi lỗ chưa chốt không lệch vì giá đã điều chỉnh. Tổng tài sản không đổi vì quyền.
- Mọi loại quyền đều quy ra tiền, không cộng thêm cổ phiếu. Ví dụ: giữ 1.000 cổ phiếu, mốc 27,00, cổ tức bằng cổ phiếu 10% làm giá cũ còn 24,30, thì được bù 2.700.000 đồng. Giá tăng vì gộp cổ phiếu thì bị trừ tiền.
- Người mua đúng ngày không hưởng quyền không được bù. Chạy lặp an toàn: mỗi (tài khoản, mã, ngày) chỉ ghi một lần.
- Thiếu mốc của phiên liền trước (job không chạy sau phiên đó) thì không đoán, chỉ in "thiếu mốc". Cache sửa số liệu dưới 0,5% thì bỏ qua.
- Test: `tests/test_paper_rights.py`.

## Định dạng số

Theo quy tắc chung [.claude/rules/money.md](../.claude/rules/money.md#1-định-dạng-hiển-thị-đã-chốt), áp cho cả trang (Tổng quan, Sổ lệnh, Lịch sử, Bước giá, form lệnh, tài khoản giải) từ 26/11/2026:

| Loại | Ví dụ | Hàm (`web/lib/format.ts`) |
|---|---|---|
| Giá cổ phiếu, nghìn đồng, kiểu bảng điện | `25.45`, `120.00` | `fmtBoardPrice`; ô nhập giá `boardPriceInput` (đọc cả `25,45`) |
| Tiền: tài sản, sức mua, phong tỏa, giá trị lệnh, phí | `150.250.000 đ` | `fmtMoney` |
| Lãi lỗ kèm % | `+2.450.000 đ (+12,45%)` | `fmtPnl`; màu `pnlTone` (xanh, đỏ, vàng `text-ref` khi bằng 0) |
| Giá trị khớp ở Bước giá | `540 Tr`, `6,52 Tỷ` | `fmtCompactVnd` |

Khối lượng cổ phiếu giữ `fmtVolume` (`24,6 tr`), file CSV giữ định dạng của #66. Phần trăm do server tính (`ratio_pct` ở `wyckoff/paper/rules.py`), giao diện không tự chia:

| Trường | Mẫu số |
|---|---|
| `pnl_pct` | Vốn của tài khoản |
| `positions[].unrealized_pct` | Giá vốn còn lại (gồm phí mua) |
| `positions[].day_pnl_pct` | Số cổ phiếu đầu phiên × giá tham chiếu + tiền mua hôm nay |
| `day_pnl_pct` | Tổng tài sản đầu phiên (tổng tài sản − lãi lỗ trong phiên) |
| `positions[].realized_pct`, `/api/paper/history` `realized[].realized_pct`, `realized_total_pct` | Giá vốn của phần đã bán (`Position.sold_cost_vnd`) |
| `reasons.rows[].realized_pct`, `reasons.realized_total_pct` | Giá vốn các lô đã bán theo FIFO |

Câu kiểm tra lệnh do server sinh dùng `vn_board_price` (`wyckoff/fmt.py`): `Trong khoảng sàn 25.25 – trần 28.95`, `Phong tỏa 13.520.250 đ`.

### Lãi lỗ trong phiên

Thẻ Lãi lỗ trong phiên và cột Trong phiên luôn có số (26/11/2026), không còn chỉ khi bật khớp trong phiên. Giá của phiên mới nhất lấy theo thứ tự:

1. Giá khớp trực tiếp từ hub (khi bật khớp trong phiên), đồng thời ghi vào bảng `paper_day_marks`.
2. Giá trực tiếp đã ghi của phiên mà `cache/` chưa có nến (sau 15:05 hub ngừng, trước khi đồng bộ giá cuối ngày).
3. Đóng cửa cuối trong `cache/` so với đóng cửa phiên trước làm tham chiếu.

`paper_day_marks` là dữ liệu thị trường, mỗi mã một dòng: phiên mới ghi đè phiên cũ nên bảng không lớn dần. Lệnh khớp của phiên sau phiên của giá được trừ khỏi số cổ phiếu cuối phiên. Đứng giá tham chiếu thì `0 đ (0,00%)` màu vàng; khi phiên của số không phải hôm nay, thẻ ghi thêm `phiên 26/11/2026`.

### Danh mục và lệnh

- Cột Giá thị trường tô màu theo `price_state` của API (`up` xanh lá, `down` đỏ, `ref` vàng, `ceiling` tím `text-ceiling`, `floor` xanh lơ `text-floor`); trần, sàn tính bằng `price_band` từ tham chiếu và sàn giao dịch trong `config/symbols.csv` (DEMO là HOSE). Mã chưa có sàn thì chỉ xanh, đỏ, vàng.
- Cột Đã chốt chỉ tô màu khi khác 0.
- Lệnh đã khớp (một phần hoặc hết) bấm vào dòng để xem giá khớp bình quân, giá trị khớp, phí, thuế bán, tổng tiền đã trả hoặc nhận về và giá vốn mỗi cổ phiếu (`fill_value`, `fill_fee`, `fill_tax`, `avg_fill_price` của lệnh).
- Đường trần, tham chiếu (TC), sàn trên biểu đồ màu tím, vàng, xanh lơ (token `--color-ceiling`, `--color-ref`, `--color-floor`).
- Đường giá vốn (nét đứt dài) và lệnh chờ (nét đứt) có nhãn "Giá vốn 19.63", "Mua 19.55" vẽ ở mép trái vùng giá (`LeftPriceLabels`, `web/components/paper/chartLabel.ts`), không bao giờ đè giá cuối và ô Trần, TC, Sàn ở trục bên phải; hai mức gần nhau thì nhãn sau đẩy xuống. Trục phải chỉ còn ô giá của từng đường; ô Trần, TC, Sàn cùng màu token của đường. Ô Trần, TC hoặc Sàn cách ô giá đóng cửa dưới 18px (vd. đứng giá tham chiếu) thì ẩn, chỉ giữ đường chấm; tính lại khi đổi khung thời gian, kích thước hay nến realtime.
- Danh sách gợi ý của ô tìm mã căn theo viền trái ô tìm (trùng mép trái biểu đồ).
- Bấm bất kỳ đâu trên một dòng Danh mục: chọn mã đó lên biểu đồ và form Đặt lệnh (giá, khối lượng của mã cũ bỏ đi).

### Form đặt lệnh: khối lượng và tổng tiền dự kiến

Ô Khối lượng (cổ phiếu) có nút − và + (mỗi lần 100, tối thiểu 100) và chú thích Bội số của 100. Phía trên nút Đặt lệnh là khung tổng tiền dự kiến (`web/components/paper/estimate.ts`), cùng công thức `pct_of` của server với tỷ lệ phí, thuế trong `config` của `/api/paper`:

| Chiều | Dòng |
|---|---|
| Mua | Giá trị lệnh (giá × khối lượng), Phí tạm tính, Tổng tiền cần có |
| Bán | Giá trị lệnh, Phí tạm tính, Thuế bán, Tiền nhận về dự kiến |

Mua MTL, ATO, ATC tính theo giá trần như tiền phong tỏa, bán thì theo tham chiếu. Đây chỉ là ước tính; tiền phong tỏa và số khớp do server tính.

Nâng cấp bố cục Đặt lệnh (29/11/2026):

- Ô Giá có nút − và + hai bên như ô Khối lượng: mỗi lần một bước giá, kẹp trong sàn, trần (`stepPrice` ở `estimate.ts`); ô trống thì bấm lần đầu điền giá gợi ý. Bậc bước giá theo sàn do API trả trong báo giá (`tick_bands`, `wyckoff/indicators/ticks.py::tick_bands`, cùng bảng với `tick_size`), giao diện không chép bảng: HOSE 0.01 dưới 10, 0.05 từ 10 tới 49.95, 0.10 từ 50; HNX, UPCoM 0.10. Đi xuống qua mốc 50.00 thì về 49.95.
- Biểu đồ vẽ đường nét đứt cho Trần, Tham chiếu (TC), Sàn, Giá vốn và lệnh chờ. Hàng đầu thẻ biểu đồ, khi chưa có giá trực tiếp, hiện giá đóng, thay đổi so với phiên trước, %, Cao, Thấp của nến cuối.
- Thẻ chỉ số thấp hơn; cạnh ô chọn tài khoản có nhãn Tập luyện khi đang ở tài khoản tập luyện.
- Danh mục và Lệnh trong ngày gộp thành một thẻ ba tab: Danh mục đang nắm giữ, Lệnh chờ khớp (nút Hủy lệnh, Sửa từng dòng), Lệnh đã khớp trong ngày; số lượng ghi ngay trên nhãn tab.

### Đặt lệnh qua hộp xác nhận

Form chỉ có một nút chính ở đáy khung (26/11/2026, bỏ nút Kiểm tra lệnh riêng để khung bên phải không dài thêm): "Đặt lệnh Mua" màu xanh hoặc "Đặt lệnh Bán" màu đỏ (`Button variant="danger"`). Chiều Bán thì thứ tự từ trên xuống: ô lệnh, tham chiếu trần sàn, khả dụng, Lý do vào lệnh, thanh Quy tắc bán, bảng tính tiền (Giá trị lệnh, Phí tạm tính, Thuế bán, Tiền nhận về dự kiến; luôn hiện, chưa đủ ô thì `—`), nút chính. Không có cổ phiếu khả dụng thì nút Đặt lệnh Bán và số Khả dụng đều mờ. Bấm nút chính thì server kiểm tra (`/api/paper/orders/check`) rồi mở hộp Xác nhận lệnh giả lập ở giữa màn hình: thẻ tóm tắt 6 thông số (Mua/Bán và loại lệnh, mã, giá, khối lượng, tổng tiền gồm phí hoặc tiền nhận về dự kiến, phiên). Server kiểm tra 6 tiêu chí (Loại lệnh, Lô 100, Bước giá, Trần sàn, Sức mua hoặc Cổ phiếu khả dụng, Số lệnh chờ; ATO, ATC không có Bước giá, Trần sàn) nhưng hộp chỉ hiện tiêu chí Không đạt (27/11/2026): có tiêu chí không đạt thì một khung đỏ (`border-neg/40 bg-neg/10 text-neg`, `role="alert"`) "Lệnh chưa đạt điều kiện, quay lại sửa trước khi đặt:" liệt kê từng tiêu chí kèm dấu × `XCircle` và chi tiết, nút Xác nhận đặt lệnh mờ. Lệnh đạt hết thì hộp chỉ còn: thẻ tóm tắt, thanh mở rộng Thiết lập sẵn quy tắc bán (lệnh Mua), một dòng ghi chú (lý do vào lệnh nếu có, tiền hoặc cổ phiếu phong tỏa, "Tiền ảo, không phải lệnh thật."), nút Quay lại và Xác nhận đặt lệnh.

Gọn khung (26/11/2026): bỏ dòng "HOSE · phiên …, khớp với giá từ 09:00" (sàn thành badge nhỏ trong ô Mã; phiên áp dụng vẫn ở hộp xác nhận) và hàng nút 25%, 50%, 75%, Max.

Rà soát giao diện Đặt lệnh ở khung laptop 1366×768, 1440×900 (06/12/2026):

- Badge cạnh nhãn Mã là khả năng của mã, không phải chế độ vốn: "Được cấp Margin 50%" hoặc "Không cấp Margin", viền nét đứt, chữ thường (khác nút chế độ vốn đang chọn nền xanh ở dòng Sức mua). Chế độ Tiền mặt (100%) hay Margin chỉ chọn ở dòng Sức mua; nhãn "Sức mua tiền mặt" / "Sức mua Margin" theo chế độ đó.
- Nút 25%, 50%, 75%, 100% trở lại nhưng nằm trong dòng ghi chú cao 18px dưới ô Khối lượng (thay chữ "Bội số của 100", chữ này còn cho trình đọc màn hình) nên khung không cao thêm. Mua: phần trăm sức mua theo chế độ vốn đang chọn, cùng `quickQty` với nút Sức mua; bán: phần trăm cổ phiếu khả dụng; luôn làm tròn xuống lô 100, dưới 100 cổ phiếu thì nút mờ. Server vẫn kiểm tra như cũ.
- Bảng Danh mục đang nắm giữ: cột Mã ghim bên trái khi cuộn ngang (có vạch mép khi đã cuộn); thứ tự Mã, KL (khả dụng ở dòng dưới), Giá vốn, Giá thị trường, Lãi lỗ, Trong phiên, Giá trị; lãi lỗ ghi số tiền, dưới là %. Còn cột khuất bên phải thì có dải mờ và nút mũi tên ở mép phải. Ở 1366 chỉ cột Giá trị cần cuộn, 1440 vừa khung.
- Realtime mất kết nối (lần hỏi gần nhất lỗi hoặc quá 10 giây không có số mới, `STALE_MS` ở `web/lib/useRealtime.ts`): badge cạnh biểu đồ không ghi "Trực tiếp" mà ghi "Mất kết nối · số liệu HH:MM:SS" (màu đỏ), dòng giá mờ; khung Bước giá giữ số cuối, mờ, dòng dưới bảng ghi "Mất kết nối · số liệu lúc …"; tab Khớp lệnh ghi "Mất kết nối, đang thử lại". Hỏi lại được thì tự về bình thường. Cơ chế hỏi lại và backend không đổi.
- Dấu khớp trên biểu đồ chỉ còn mũi tên, không kèm chữ: chữ "Mua 46.85" của thư viện vẽ sát nến, ở các phiên gần mép phải đè nhãn Trần, TC, Sàn. Giá khớp bình quân và khối lượng của phiên hiện ở dòng OHLC ngay sau ngày khi rê chuột ("Mua 20.40 (300 cp)"), mặc định là phiên cuối.

- Tham chiếu, Trần, Sàn trải đều 3 cột (trái, giữa, phải); bấm số để điền giá đó vào ô Giá và chuyển về lệnh LO. Hàng này luôn giữ chỗ (chưa có giá thì `—`); đổi mã (gõ mã hoặc bấm từ Danh mục) thì giữ số của mã trước, mờ `opacity-60`, không bấm được, tới khi giá mã mới về (`aria-busy`). Mọi phép tính và kiểm tra chỉ dùng giá của đúng mã đang nhập.
- Khung không đổi chiều cao: ghi chú dưới ô Giá (bước giá, biên trần sàn) và ô Khối lượng (lô 100) luôn một dòng cao 18px; giữa bảng tính tiền và nút Đặt lệnh là vùng thông báo cao cố định 22px, một dòng (chữ dài cắt bằng `…`, đủ nội dung ở `title`): lỗi, đã nhận lệnh, giá ngoài trần sàn, `Vượt sức mua: cần …, sức mua …` (theo ước tính, server vẫn kiểm tra), `Chưa có cổ phiếu … khả dụng để bán`. Bảng tổng tiền dự kiến luôn hiện.
- Bấm số Sức mua (Mua) hoặc Khả dụng (Bán) để điền khối lượng tối đa hợp lệ (`quickQty` 100%): mua thì lô 100 lớn nhất mà giá trị cộng phí tạm tính không vượt sức mua, theo giá tính tiền ở trên (ô giá LO trống thì dùng giá gợi ý và điền luôn); bán thì cổ phiếu khả dụng làm tròn xuống bội số 100. Số mờ, không bấm được khi kết quả dưới 100 cổ phiếu.

## Biểu đồ cổ phiếu

Tab Tổng quan có biểu đồ của mã đang chọn trong form lệnh (bấm một dòng danh mục hay sổ lệnh cũng đổi mã):

- Nến ngày và khối lượng từ `cache/`, như trang Cổ phiếu; toàn bộ lịch sử trong `cache/`; khung 3 tháng, 6 tháng, 1 năm, 3 năm, tất cả.
- Dấu mua (tam giác lên, dưới nến) và bán (tam giác xuống, trên nến) tại phiên có lệnh khớp của chính người dùng, kèm giá khớp khi rê chuột.
- Đường ngang: giá vốn bình quân (nét liền), giá đặt của lệnh đang chờ (nét đứt), trần và sàn của phiên.
- Nến hôm nay đang hình thành (#89): chỉ admin trên máy chủ bật `WYCKOFF_REALTIME=1`, khi nút Trực tiếp ở trang Cổ phiếu
  đang bật (cùng `localStorage`). Vẽ như các phiên khác (thân đặc, có bấc, cột khối lượng) nhưng màu theo giá tham chiếu:
  từ tham chiếu trở lên xanh (bằng tham chiếu vẫn xanh), dưới đỏ; cập nhật mỗi 3 giây bằng `update` của thư viện, không dựng lại biểu đồ. Cạnh
  tiêu đề là dòng giá trực tiếp bản gọn (`LiveQuote`). Nến này chỉ để xem: lệnh giả lập vẫn khớp sau phiên theo nến 1
  phút. Người dùng thường chỉ có nến đã đóng, chờ giai đoạn 2 (cùng điều kiện bản quyền dữ liệu).

Thư viện: TradingView Lightweight Charts (`lightweight-charts` 5, giấy phép Apache 2.0), web đã dùng cho `ProChart` (trang Phương pháp Wyckoff), `MacroChart`. Ghi nguồn "Biểu đồ: TradingView Lightweight Charts" dưới biểu đồ như các trang khác. Dùng lại `chartPrimitives.ts`, `chartTime.ts`.

Về sau chuyển sang thư viện đầy đủ của TradingView (Advanced Charts) khi được TradingView cấp phép: thư viện này không có trên npm, phải đăng ký và được duyệt cho từng dự án, tự host file và viết datafeed. Để đổi gọn, biểu đồ của trang này nằm sau một component bọc (`PaperChart`) nhận dữ liệu nến, dấu khớp, đường giá; phần còn lại của trang không gọi thẳng thư viện.

### Phân tích nhanh

Mockup duyệt ngày 22/12/2026. Thanh công cụ biểu đồ có ba nút ghim bên phải: `Thông tin` (27/12/2026, chuyển từ khay dưới lên, xem [Tab Thông tin](#tab-thông-tin)), `Cơ bản` và `Wyckoff`; khung biểu đồ hẹp hơn 680px thì nút bỏ biểu tượng. Bấm `Cơ bản` hoặc `Wyckoff` thì mở popup đọc nhanh mã đang xem, cuối popup là nút sang trang [Phân tích cơ bản](financials.md) hoặc [Phương pháp Wyckoff](handoff-dashboard.md#trang-phương-pháp-wyckoff). Cách tính của popup Wyckoff ở [wyckoff-reading.md](wyckoff-reading.md).

- **Bố cục chung:** một câu kết luận, một hình, vài dòng bằng chứng (nhãn, câu trả lời, số hoặc phía nghiêng), một điều cần để ý, nút xem chi tiết, dòng kỳ dữ liệu kèm "Không phải khuyến nghị mua bán".
- **Cơ bản:** doanh thu và lãi sau thuế quý gần nhất so với cùng kỳ, cột 8 quý, ROE, nợ trên vốn chủ, tiền kinh doanh trên lợi nhuận, P/E, các dấu hiệu cần đọc kỹ. Đổi dưới 2% so với cùng kỳ thì câu kết luận coi là đi ngang (`FLAT_PCT`). Mã chưa có báo cáo hoặc dùng mẫu ngân hàng, chứng khoán, bảo hiểm thì báo rõ và mời xem Wyckoff.
- **Wyckoff** (khung ngày): số điều kiện đạt của phía cầu và phía cung, giá trong nền với sự kiện gần nhất của mỗi loại, pha A–E, bối cảnh, cung cầu, Composite Man, điều cần chờ. Chưa có nền thì hiện số điều kiện Markup hoặc Markdown và chờ nền mới. Không có vùng mua hay mức cắt lỗ.
- **Quyền:** cùng quy tắc với hai trang chi tiết. Popup Wyckoff tính một lượt xem mã trong ngày ([subscription.md](subscription.md#giới-hạn-mã-xem-phân-tích)), nên với hạng có giới hạn (`metered`) đổi mã thì popup đóng, không tự tải mã mới. Hạng không có `wyckoff_reading` chỉ thấy hình, pha và Bối cảnh. Chơi thử thấy lời mời đăng ký, không gọi API.
- **Hiển thị:** máy tính là khung nổi 400px (Thông tin 556px) không chặn phiếu lệnh; màn thấp thì khung đẩy lên trong vùng biểu đồ và cuộn bên trong. Điện thoại là bảng trượt từ đáy. Esc, nút X hoặc bấm lại nút thì đóng.
- **Code:** `wyckoff/web/quick.py` (rút gọn từ `build_reading`, `financial_view`; chỉ ghi nhận, không gọi LLM), `/api/analysis/{mã}/quick`, `/api/stocks/{mã}/financials/quick`, `web/components/paper/quick/`. Test: `tests/test_quick.py`, `tests_ui/test_quick_analysis_ui.py`.

## Quy tắc bán

Vị thế trong tài khoản ảo gắn quy tắc bán như #60 (cùng `evaluate_rule`, chỉ quy tắc tính được từ chuỗi giá). Quy tắc đạt thì hiện nhãn Chốt lãi / Chốt lỗ; hệ thống không tự bán, người dùng tự đặt lệnh bán. Form lệnh Bán hiện trạng thái quy tắc như #77. Cảnh báo "vị thế giả lập đạt quy tắc" (#60) áp dụng cho cả vị thế ở đây, tin chỉ có mã, quy tắc và ngày.

- Quy tắc gắn với mã trong tài khoản ảo đang mở (bảng `paper_rules`), tối đa 10 quy tắc một mã; đặt trước khi mua cũng được. Đặt lại vốn thì tài khoản mới bắt đầu không có quy tắc.
- Chấm theo giá vốn bình quân của tài khoản ảo (gồm phí mua) và phiên mua đầu của lần nắm giữ hiện tại (từ 0 cổ phiếu); nến ngày lấy như Giả lập mua bán (`ForwardTester.load_bars`). Khớp hôm nay mà cache chưa có phiên đó thì quy tắc chưa đạt.
- Chiều Bán có khối Quy tắc bán ngay dưới dòng Lý do vào lệnh, trên bảng tính tiền. Hàng tiêu đề một dòng: bên trái mũi tên đóng/mở và "Quy tắc bán (2)" kèm nhãn Chốt lãi / Chốt lỗ (chưa có thì "Quy tắc bán · Chưa đặt quy tắc"), bên phải nút chữ "+ Thêm quy tắc" mở hộp thoại thêm quy tắc của Nắm giữ (không có "Đạt là đủ"; đưa ra `document.body` để không lồng trong form lệnh). Mặc định thu gọn.
- Hộp thêm quy tắc (`components/portfolio/RuleDialog.tsx`, dùng chung với Nắm giữ; gọn lại 27/11/2026):
  - Khung **Xem trước** ngay trên hai nút (`border-line bg-sunken`, `role="status"`): `Mức giá kích hoạt hiện tại: 44.11 (SMA9 45.95)` kèm chip Đạt (màu theo bên chốt) / Gần đạt / Chưa đạt, dòng dưới giá hiện tại và khoảng cách. Đầu tư giả lập gọi `/api/paper/rules/preview` theo vị thế của tài khoản ảo, giá kiểu bảng điện `44.11`; chưa giữ mã thì loại theo giá vốn ghi `(giả sử mua ở 43.50)` (giá đóng cửa gần nhất), loại cần ngày mua chỉ có ghi chú. Nắm giữ vẫn `/api/rules/preview`, giá `44,11`.
  - Khung cao cố định `min-h-[76px]` nên hai nút không xê dịch. Chỉ đổi mức % (cùng mã, loại, chu kỳ, tùy chọn) thì trình duyệt tính lại ngay, không chờ API: giá gốc (đường trung bình `reference`, đỉnh, hoặc giá vốn suy từ ngưỡng lần trước) × hệ số mới, so với `close` phiên cuối để đổi chip Đạt / Gần đạt (`near_pct`) / Chưa đạt (`estimatePreview`, cùng công thức `evaluate_rule`); API vẫn được gọi sau 250 ms và kết quả server thay con số tạm (kèm "từ dd/mm"). Có lọc khối lượng hoặc nằm dưới nhiều phiên thì không tính tạm. Đổi thông số khác (chu kỳ SMA, loại, mã) thì giữ số cũ mờ `opacity-60` tới khi server trả, không xóa trắng. Hai route xem trước trả thêm `close`, `near_pct`; Đầu tư giả lập thêm `cost` (giá vốn đang dùng).
  - Ô "Dưới đường bao nhiêu (%)" nhập số dương, có số lẻ (`2,5` hoặc `2.5`): 4 là dưới đường 4%, gõ -4 cũng lấy trị tuyệt đối; phím mũi tên lên/xuống tăng giảm 0,5; gợi ý `0: thủng đường; 4: thủng dưới đường 4%.`. API vẫn nhận số âm. Hàng Chốt lãi / Chốt lỗ luôn đủ hai nút chia đều (`grid-cols-2 gap-3`); loại cố định một bên thì nút kia mờ.
  - Giải thích của "Khối lượng từ (lần TB20 phiên)" và "Nằm dưới ít nhất (phiên)" nằm trong (?) cạnh nhãn; lưu ý cuối là một dòng chữ 11px. Ô nhập cao 40px, hộp cao tối đa bằng màn hình trừ 32px (dài hơn thì cuộn trong hộp). Nút chính "Lưu quy tắc".
- Ba lối tắt đặt quy tắc ngoài form Bán (27/11/2026), cùng hộp thêm quy tắc `PaperRuleDialog` (danh sách loại quy tắc tải một lần rồi giữ trong trang):
  - **Danh mục:** mã đang giữ mà chưa có quy tắc (`rule_count = 0`) có nút chữ nhỏ `+ Đặt quy tắc bán` ngay dưới tên mã (`text-xs text-muted`, rê chuột thành `text-fg`). Bấm thì mở thẳng hộp thêm quy tắc của mã đó, không chọn dòng; lưu xong nút ẩn đi, thanh Quy tắc bán ở form Bán tải lại.
  - **Hộp Xác nhận lệnh Mua:** phần mở rộng "Thiết lập sẵn quy tắc bán (Chốt lãi / Cắt lỗ)" ngay dưới thẻ tóm tắt lệnh, chỉ khi lệnh đạt mọi tiêu chí; mặc định đóng, không chọn sẵn mức nào. Hai hàng nút gợi ý: Cắt lỗ `-5%` `-7%` `-10%`, Chốt lãi `+10%` `+15%` `+20%` (`components/paper/ExitPresets.tsx`), mỗi hàng chọn tối đa một, cạnh mỗi mức là giá ước tính `≈ 40.46` từ giá đặt (ATO, ATC dùng giá tham chiếu; không làm tròn theo bước giá). Server nhận lệnh rồi form mới lưu thành quy tắc `loss_pct` / `profit_pct` của mã (so với giá vốn thật sau khớp, gồm phí); dòng "Đã nhận lệnh…" thêm `Quy tắc bán: Cắt lỗ 7%, Chốt lãi 15%.`. Lưu quy tắc lỗi thì lệnh vẫn giữ, vùng thông báo ghi lỗi. Chữ dưới các nút nói rõ đây là lựa chọn nhanh, không phải khuyến nghị (mục Nguyên tắc).
  - **Dòng báo khớp lệnh Mua** (khớp trong phiên, `useLiveFills`): mã vừa khớp đang giữ mà chưa có quy tắc thì dòng báo có nút `Đặt quy tắc bán <mã>` mở cùng hộp đó. Hộp không đóng khi dòng báo tự ẩn sau 10 giây. Lệnh khớp bởi job sau phiên không có dòng báo, dùng nút ở Danh mục.
- Mở ra thì mỗi quy tắc là một thẻ hai dòng: dòng trên chip trạng thái và tên quy tắc (dài thì cắt bằng `…`, rê chuột xem đủ) bên trái, nút Xóa bên phải; dòng dưới `Mức kích hoạt: 19.73` chữ xám `font-mono`. Chip của quy tắc đã đạt chỉ ghi "Đạt" (tô màu chốt khi cả nhóm đạt; `StatusChip short`), trang Nắm giữ vẫn ghi "Vừa đạt chốt lỗ". Giá kích hoạt theo kiểu bảng giá `19.73` như ô Giá và Tham chiếu (`ruleThresholdText(r, fmtBoardPrice)`; trang Nắm giữ vẫn `19,73`). Chưa giữ mã thì mức kích hoạt là `—`. Bảng Danh mục có nhãn Chốt lãi / Chốt lỗ cạnh mã khi có quy tắc của bên đó đang đạt (`ExitBadge`): rê chuột hoặc focus hiện tooltip liệt kê quy tắc đã đạt (bên chỉ gần đạt thì quy tắc gần đạt) kèm `Mức kích hoạt: 68.51`, lấy từ `exit_rules` của vị thế trong `/api/paper` (tên, ngưỡng; không có giá vốn hay khối lượng); bấm nhãn thì chọn mã, chuyển form lệnh sang chiều Bán (khung có tab Bước giá thì về tab Đặt lệnh) và mở khối Quy tắc bán.
- Cảnh báo Telegram dùng công tắc "Vị thế giả định đạt quy tắc"; mỗi quy tắc báo một lần cho mỗi lần nắm giữ ([alerts.md](alerts.md#đầu-tư-giả-lập-85)). Chuông thông báo báo khi quy tắc chuyển sang Gần đạt hoặc Đạt ([notifications.md](notifications.md#quy-tắc-và-rủi-ro)).
- Code: `wyckoff/paper/exits.py` (`rule_rows`, `preview_row`, `unalerted`, `note_met`, `states_now`), route `/api/paper/rules*`, `web/components/paper/PaperRules.tsx`, `PaperRulesTab.tsx`.

### Tab Quy tắc bán

Tab của khay dưới trang Đặt lệnh (`PaperDock`), thêm ngày 06/12/2026, làm lại ngày 27/12/2026 theo mockup (danh sách mã bên trái, chi tiết một mã bên phải). Mở tab thì khay tự nâng lên cỡ cao; sang tab khác thì khay về cỡ vừa, trừ khi người dùng đã tự đổi cỡ.

- **Đầu tab:** "Theo giá đóng cửa ngày … · Chỉ cảnh báo, không tự bán" và nút **Mở rộng** (ẩn danh sách mã, chi tiết chiếm cả bề rộng; bấm "Danh sách mã" để quay lại; màn hẹp không có).
- **Lọc theo trạng thái mã:** Tất cả, Đã đạt, Gần đạt, Đang theo dõi, Chưa thiết lập, kèm số mã. Mỗi mã thuộc một nhóm duy nhất theo quy tắc cao nhất của nó (`rankOf`). Bấm bộ lọc thì xóa ô tìm. Lưu, xóa quy tắc làm mã rời nhóm đang lọc thì bộ lọc về Tất cả.
- **Danh sách mã:** ô tìm, mỗi mã một dòng (khối lượng, giá vốn; "2 đã đạt", "1 gần đạt" kèm "Còn 1,15%", "đang theo dõi", "chưa thiết lập"). Xếp theo nhóm trạng thái rồi theo mã A–Z, không theo lãi lỗ. Bấm mã thì cả trang Đặt lệnh (biểu đồ, bước giá, phiếu lệnh) chuyển sang mã đó; đổi mã ở nơi khác thì tab cũng theo, nếu mã đang giữ.
- **Chi tiết một mã** (`rules/RuleDetail.tsx`): mã, tên công ty (`name`), nút Thêm quy tắc / Thiết lập quy tắc (đủ `MAX_RULES` thì khóa và ghi lý do); Giá đóng cửa, Giá vốn, Khả dụng / Tổng cp, Lãi/lỗ tạm tính kèm %; thanh **Các mức kích hoạt** (`rules/TriggerScale.tsx`: giá đóng cửa, vạch giá vốn, mỗi mức một chấm đỏ chốt lỗ, xanh chốt lãi, vàng gần đạt; nhãn sát nhau dưới 50px thì bỏ bớt, rê chuột vẫn xem được) và câu tóm tắt; bảng quy tắc.
- **Bảng quy tắc:** Điều kiện (`Chốt lỗ -4%`, dòng phụ là gốc tính: giá vốn, `SMA50 25.20`, đỉnh), Trạng thái (Đã đạt, Gần đạt, Chưa đạt, Chưa tính được), Ngưỡng giá (`≤ 24.00`; dòng phụ `Còn 14,41%`, đã đạt thì `Thấp hơn 0.40`), Lãi/lỗ tại ngưỡng (cả vị thế, chưa trừ phí bán và thuế, `exitPnlVnd`), Sửa, Xóa. Đã đạt lên trước, rồi gần giá đóng cửa hơn lên trước. Quy tắc không tính bằng giá (số phiên, khối lượng) không có trên thanh, cột lãi/lỗ là `—`. Loại "đóng cửa dưới" ghi `≤` vì mức hiển thị đã làm tròn xuống giá hợp lệ đầu tiên làm quy tắc đạt.
- **Mức kích hoạt làm tròn theo bước giá** (thêm ngày 06/12/2026): server trả `trigger` = `round_to_tick` (`wyckoff/indicators/ticks.py`) của `threshold` theo sàn của mã, chiều theo điều kiện đạt của `evaluate_rule`: chốt lãi (đóng cửa >= mức) làm tròn lên, chốt lỗ và giảm từ đỉnh (<= mức) làm tròn xuống, các loại "dưới" (< mức) lấy giá hợp lệ lớn nhất dưới mức. Ví dụ HOSE `51.16`: chốt lãi `51.20`, chốt lỗ `51.10`; đóng cửa dưới `51.10` hiện `51.00`. Đó là giá hợp lệ đầu tiên làm quy tắc đạt; giá đóng cửa luôn nằm trên lưới bước giá nên trạng thái không đổi. `met`, `near`, `gap_pct`, thông báo vẫn tính theo `threshold` gốc. Dòng quy tắc, nhãn Chốt lãi / Chốt lỗ ở Danh mục, thanh Quy tắc bán ở form Bán và khung Xem trước của hộp Thêm/Sửa đều hiện `trigger`; hộp tính lại ngay khi đổi mức % cũng làm tròn bằng `roundToTick` (`components/paper/estimate.ts`) với `tick_bands` do API trả. Không biết sàn thì hiện `threshold`. Nắm giữ không đổi.
- **Mở phiếu bán <mã>:** chọn mã và chuyển phiếu lệnh sang chiều Bán, không điền giá hay khối lượng; khóa khi chưa có cổ phiếu khả dụng.
- **Thêm, sửa:** hộp `PaperRuleDialog` / `RuleDialog`, mã nằm ở tiêu đề ("Thêm quy tắc bán · HPG"), không có ô chọn mã; sửa thì điền sẵn thông số, lưu gọi `PUT /api/paper/rules/{id}`. **Xóa:** hộp xác nhận ghi mã và tên quy tắc, focus ở Hủy. Xong thì có thông báo nổi "Đã thêm quy tắc · HPG".
- **Quy tắc đặt trước** (mã chưa giữ) ở mục riêng dưới khung, sửa, xóa được; mức kích hoạt có sau khi lệnh mua khớp.
- **Trạng thái:** đang tải là khung `Skeleton` cùng bố cục, lỗi có nút Thử lại, chưa giữ mã nào thì một dòng hướng dẫn, lọc không ra mã thì có nút Xem tất cả. Đổi tài khoản (`?tai-khoan=`) giữ số của tài khoản trước, mờ, không bấm được tới khi tài khoản mới về. Tài khoản giải đã đóng: chỉ xem, không có nút thêm, sửa, xóa, mở phiếu bán (server cũng trả 409).
- **Bố cục theo bề rộng khay** (container query, không theo màn hình): từ 680px hai cột, hẹp hơn thì danh sách mã thành dải ngang vuốt được; ngăn chi tiết từ 480px là bảng năm cột, hẹp hơn thì mỗi quy tắc hai hàng. Không cuộn ngang trang ở 390px.
- Tab chỉ hiển thị trạng thái do server chấm (`rule_rows`, `evaluate_rule`, ngưỡng gần đạt `NEAR_RULE_PCT` trả ở `near_pct`); phần chữ và thứ tự ở `web/components/paper/rules/ruleView.ts`. Mục "Quy tắc được đánh giá thế nào?" cuối tab giải thích cách chấm.
- Thêm, sửa, xóa ở tab thì thanh Quy tắc bán ở form Bán và nhãn ở Danh mục tải lại; ngược lại thêm, xóa ở form Bán hay lệnh khớp cũng làm tab tải lại. Test: `tests_ui/test_paper_rules_ui.py`.

## Form đặt lệnh

Nâng cấp ngày 24/11/2026 để người mới đỡ nhầm. Mọi kiểm tra vẫn ở server; form chỉ hiển thị.

- **Quy đổi giá:** dưới ô giá có dòng `= 20.400 đ/cp · Giá trị lệnh: 2.040.000 đ (chưa gồm phí)`. ATO, ATC tạm tính theo giá tham chiếu. Tiền phong tỏa gồm phí do server tính khi bấm Đặt lệnh.
- **Gợi ý giá:** chữ mờ trong ô giá là đóng cửa phiên mới nhất (`last_close` của báo giá). Nằm ngoài biên độ phiên áp dụng thì lấy giá tham chiếu.
- **Giá ngoài trần sàn:** ô giá viền đỏ, vùng thông báo trên nút Đặt lệnh hiện `Cao hơn giá trần 28,90.` kèm nút Đặt bằng giá trần (dưới sàn tương tự). Nút Đặt lệnh khóa tới khi giá về trong biên độ. Form không tự sửa số người dùng nhập.
- **Thuật ngữ:** dấu (?) cạnh Loại lệnh, Giá, Lô 100, Tham chiếu, Trần, Sàn, Sức mua, Khả dụng, Chờ về, Phong tỏa, Giá vốn, Đã chốt, Phí + thuế, Lý do vào lệnh. Rê chuột hoặc bấm để mở, Esc hoặc bấm ra ngoài để đóng (`components/ui/HelpTip.tsx`, nội dung ở `components/paper/glossary.tsx`).
- **Nút Mua, Bán:** tô màu đặc (Mua `pos`, Bán `neg`); nút chưa chọn mờ đi.

## Sửa lệnh

Thêm ngày 25/11/2026. Nút **Sửa** cạnh Hủy ở Lệnh trong ngày và tab Sổ lệnh, chỉ với lệnh LO đang chờ khớp. Hộp Sửa lệnh
có giá mới và KL mới, nút Kiểm tra (cùng các dòng kiểm tra như lúc đặt lệnh) rồi Lưu sửa lệnh.

- **Như sàn thật:** sửa là hủy phần chưa khớp của lệnh cũ ngay lúc sửa (như Hủy) rồi đặt lệnh mới cùng mã, chiều, phiên,
  giá tham chiếu và lý do vào lệnh. Lệnh mới chỉ khớp với nến từ lúc sửa nên mất thứ tự ưu tiên.
- **KL mới là tổng muốn có:** phần lệnh cũ khớp trước lúc sửa vẫn giữ và được trừ. `quantity` của lệnh mới là tổng,
  `prior_filled` là phần cả chuỗi `replaces` đã khớp (tính lúc đọc lệnh, không lưu, không cần migration), `remaining` =
  `quantity` − `prior_filled` − `filled` là phần còn khớp được. API trả thêm `done` = `prior_filled` + `filled`. Lệnh cũ đã
  khớp đủ trước lúc sửa thì lệnh mới đóng với lý do `filled_before_modify`, ở job sau phiên và ở luồng tick (`apply_live`;
  trước 25/12/2026 luồng tick ghi "Khớp hết" với 0 cổ phiếu và gửi tin Khớp toàn bộ).
- **Tổng phải lớn hơn phần đã khớp** (từ 25/12/2026): đã khớp 400 thì tổng mới từ 500 trở lên. Nhỏ hơn hoặc bằng thì kiểm
  tra và sửa đều trả 409 "Khối lượng mới là tổng, phải lớn hơn 400 cổ phiếu đã khớp. Không muốn mua thêm thì hủy lệnh.",
  lệnh giữ nguyên. Chỉ xét số đã khớp lúc nhận yêu cầu: nến phút khớp lệnh cũ đủ hoặc vượt tổng mới ngay trong lúc sửa thì vẫn
  sửa (sửa 2.000 còn 500 mà lệnh cũ vừa khớp tới 1.200), lệnh mới không còn gì để khớp nên đóng với lý do
  `filled_before_modify`.
- **Hiện phần đã khớp** (duyệt 25/12/2026, `web/components/paper/Matched.tsx`): khối lượng đặt là tổng nên Đã khớp cũng là tổng
  cả chuỗi (`done`), kèm dòng nhỏ "400 ở lệnh trước" khi `prior_filled` > 0; Khối lượng đặt = Đã khớp + Còn lại (trừ ca vượt tổng ở trên: Còn lại 0). Áp dụng ở Sổ
  lệnh, Lệnh chờ khớp, ngăn chi tiết, hộp Sửa, hộp Hủy và dòng báo khớp "(600/1.000)". Thanh tiến độ có đoạn nhạt là phần ở
  lệnh trước, đoạn đậm là phần của lệnh này. Giá khớp, giá trị, phí, thuế vẫn chỉ của lệnh này nên mục đó ghi "Khớp ở lệnh này".
  Tin ở chuông theo cùng cách ([chi tiết](notifications.md#giao-dịch-giả-lập)). CSV Sổ lệnh giữ cột Đã khớp theo từng lệnh để cộng
  các dòng không bị tính hai lần.
- **Phong tỏa:** khi kiểm tra, tiền (hoặc cổ phiếu) lệnh cũ đang phong tỏa dùng lại được cho lệnh mới. Từ ngày 25/12/2026
  kiểm tra, tiền và cổ phiếu phong tỏa, tỷ trọng một mã của giải nhóm, Cân tỷ trọng và cột Còn lại đều tính theo `remaining`.
  Trước đó phần đã khớp bị tính thêm lần nữa: mua 1.000 giá 27,0 khớp 400 rồi sửa thành 27,05 bị phong tỏa cho 1.000 thay vì
  600 cổ phiếu, còn lệnh bán hết số đang giữ mà đã khớp một phần thì không sửa được.
- **Kiểm tra lại lúc sửa trong phiên:** khi không có luồng tick, nến phút có thể khớp thêm lệnh cũ ngay lúc sửa. Lệnh mới được
  kiểm tra lần nữa với số đã khớp thật trong cùng giao dịch; không đạt thì trả 422, không ghi gì, lệnh cũ giữ nguyên. Trước
  25/12/2026 không có bước này: lệnh mua 3.600 giá 27,0 sửa thành tổng 3.800 giá 25,25 làm tiền mặt âm 2,4 triệu đồng.
- **Lệnh cũ chưa chốt** (dữ liệu trước khi lệnh cũ đóng ngay lúc sửa): lệnh mới chưa được khớp (`_target` trả `None`), cặp lệnh
  phong tỏa đủ cho trường hợp tốn hơn: lệnh cũ không khớp thêm, hoặc lệnh cũ khớp hết rồi lệnh mới mua phần tăng thêm.
- **Không sửa được:** lệnh đã khớp xong, đã hủy, đã sửa, lệnh MTL, ATO, ATC (hủy rồi đặt lại), lệnh sau giờ đóng cửa chờ khớp
  sau phiên, tổng mới không lớn hơn phần đã khớp, tài khoản giải đã kết thúc. Server trả 409 kèm lý do.
- **Trạng thái:** lệnh cũ "Đã sửa" (`reason = modified`; sửa trong phiên thì "Đã sửa, chờ chốt phần khớp trước lúc sửa"),
  lệnh mới ghi "Sửa từ lệnh #…". Cột `paper_orders.replaces` (migration 5), API trả thêm `replaced_by`. CSV ghi lý do
  "đã sửa". Lệnh sửa tính là một lần đặt lệnh trong số đo (`paper_events`) và giới hạn 60 lệnh mỗi phút.
- `scripts/paper_match.py --dry-run` cũng chỉ khớp phần còn lại như lần chạy thật; lệnh mới không còn gì để khớp được đếm là
  `filled`, lần chạy thật thì đóng với lý do `filled_before_modify`.

Test `tests/test_paper_modify.py`, giao diện `tests_ui/test_paper_ui.py::test_lenh_da_sua_hien_phan_khop_o_lenh_truoc`.

### Hộp xác nhận Hủy, Sửa lệnh và bảng Lệnh chờ khớp

Thêm ngày 07/12/2026 (chỉ giao diện, không đổi cách khớp, phong tỏa hay phí).

- **Hủy lệnh:** hộp xác nhận (`CancelOrder.tsx`) liệt kê loại lệnh, giá, KL đặt, đã khớp, KL hủy và số hoàn lại do server trả (`lock_vnd`, `lock_shares` trong mỗi lệnh chờ của `/api/paper*`); giải thích nằm ở tooltip cạnh tiêu đề. Hủy tất cả (từ 2 lệnh chờ trở lên) hủy lần lượt từng lệnh, báo "Còn x/N lệnh chưa hủy được" nếu có lỗi.
- **Sửa lệnh:** hộp có nút −/+ cho giá (bước giá theo `tick_bands` của báo giá) và KL (lô 100, nút giảm dừng ở lô ngay trên KL đã khớp; gõ thấp hơn thì hiện câu lỗi của server), tự gọi kiểm tra sau 300 ms khi đổi giá hoặc KL, hiện giá trị lệnh mới và chênh lệch phong tỏa; không còn nút Kiểm tra.
- **Lệnh chờ khớp:** cột Thời gian đặt, Giá đặt, Thị giá kèm chênh lệch (vàng khi chưa tới giá khớp), thanh tiến độ khớp; `market_price` do `/api/paper` trả cho lệnh chờ (giá trực tiếp, không có thì đóng cửa gần nhất).


## Lý do vào lệnh

Thu gọn một dòng "+ Thêm lý do vào lệnh (không bắt buộc)" ngay trên nút Đặt lệnh; bấm mới xổ hàng chip, chọn một chip thì dòng chỉ còn chip đó kèm nút × để bỏ (mặc định Không ghi). Nhãn cố định ở `wyckoff/paper/reasons.py`, server từ chối nhãn sai chiều (422).

| Chiều | Nhãn |
|---|---|
| Mua | Mua theo hỗ trợ Wyckoff, Mua tích sản, Tập đặt lệnh, Mua thử nghiệm, Khác |
| Bán | Chốt lãi, Cắt lỗ, Bán theo quy tắc, Tập đặt lệnh, Khác |

- Lưu ở cột `paper_orders.reason_tag` (migration `paper` số 4). Lệnh trả `tag`, `tag_label`; Sổ lệnh hiện nhãn dưới chiều lệnh; CSV sổ lệnh thêm cột Lý do vào lệnh.
- Tab Lịch sử có thẻ **Theo lý do mua** ([Lịch sử](#lịch-sử)): mỗi lý do có số thương vụ đã bán, số có lãi, lãi lỗ đã chốt. API giữ thêm `reasons` theo cách cũ.
- Lãi lỗ gán theo FIFO: phần bán khớp vào lô mua cũ nhất trước, có phí mua, phí bán, thuế bán; tiền bù điều chỉnh quyền chia đều theo cổ phiếu vào các lô đang mở. Tổng có thể lệch nhẹ so với lãi lỗ đã chốt theo giá vốn bình quân, thẻ có ghi chú.
- Dưới 5 lệnh mua đã bán thì thẻ Khi lãi và khi lỗ ghi "chưa đủ để kết luận". Các thẻ chỉ mô tả kết quả của chính người dùng, không xếp hạng, không gợi ý.
- Lý do là dữ liệu riêng: không gửi LLM, không vào bảng giải đấu.

## Lịch sử

Làm lại ngày 22/12/2026: đơn vị xem lại là **thương vụ**, một lệnh mua đã khớp từ lúc mua tới lúc bán. Tính ở `wyckoff/paper/trades.py`
(hàm thuần), trả trong `review` và `statement` của `/api/paper/history?period=1m|3m|quarter|all&symbol=`; giao diện ở `web/components/paper/PaperHistoryView.tsx` và `web/components/paper/history/`.

- **Ghép mua bán:** FIFO như [Lý do vào lệnh](#lý-do-vào-lệnh) (`closed_lots`, thêm `parts` là phần từng lần bán chạm lô). Bán chưa hết thì trạng thái Bán một phần, số tiền chỉ tính phần đã bán.
- **Lãi lỗ đã chốt ở đầu trang** tính theo giá vốn bình quân để khớp tab Tài sản, tách trước phí thuế, phí (gồm phần phí mua của số đã bán), thuế. Mã có nhiều lệnh mua giá khác nhau thì tổng các thương vụ lệch với số này; `fifo_gap` khác 0 thì cuối trang ghi rõ mức lệch. Thương vụ bán nhiều lần vắt qua đầu kỳ có phần đã chốt trước kỳ báo riêng ở `earlier_vnd`.
- **Thuộc kỳ nào:** theo phiên bán gần nhất. Thương vụ đang giữ luôn hiện. Kỳ không bắt đầu trước lúc mở tài khoản.
- **Đường đi:** % của giá đóng cửa trong `cache/` so với giá vốn (gồm phí mua) sau từng phiên giữ, dừng ở phiên bán; điểm cuối là % đã chốt. Mã có điều chỉnh quyền trong lúc giữ, hoặc giá khớp nằm ngoài cao thấp của phiên trong `cache/` (giá cũ đã điều chỉnh sau đó), thì không có đường đi (`path_note: adjusted`): so với giá mua sẽ sai. Lãi lỗ vẫn đúng.
- **Khi lãi và khi lỗ:** bình quân của hai nhóm; hòa vốn tính vào nhóm lỗ. Tỷ lệ cần có lãi để hòa vốn = lỗ bình quân / (lãi bình quân + lỗ bình quân). Dưới 5 thương vụ đã bán thì chỉ ghi chưa đủ để kết luận.
- **Hành trình giá** trong bảng dùng một thang chung, đủ cho 80% số thương vụ; vượt thang thì vẽ mũi tên ở mép.
- **Sổ cái tiền** dạng sao kê (`statement`): phí, thuế gộp vào dòng mua, bán của cùng lần khớp, có số dư sau từng dòng; lãi vay Margin các ngày liền nhau trong cùng tháng gộp một dòng.
- **Ngăn chi tiết** (`GET /api/paper/trades/{id}`): giá từ 15 phiên trước lúc mua tới 10 phiên sau lúc bán, các khoản tiền cộng đúng bằng lãi lỗ đã chốt.
- **Ghi chú của bạn** (`PUT /api/paper/trades/{id}/note`, bảng `paper_trade_notes`, migration `paper` số 12): tối đa 500 ký tự, để trống là xóa. Dữ liệu riêng: chỉ chủ tài khoản đọc, không gửi LLM, không vào cảnh báo hay bảng giải; đi theo khi nhận tài khoản chơi thử, xóa khi dọn tài khoản.

Trang chỉ mô tả giao dịch đã qua, không xếp hạng, không gợi ý mua bán.

## Tab Thông tin

> **Cập nhật 27/12/2026:** Thông tin không còn là tab. Nút `Thông tin` đứng ngay trước `Cơ bản` ở thanh công cụ biểu đồ mở popup
> Thông tin mã, mô tả ngay dưới đây. Các đoạn từ "Tab thứ ba của thẻ Đặt lệnh" nói về bố cục tab, lưới ô là bản trước; phần cách
> tính vẫn đúng.

Popup theo mockup duyệt ngày 27/12/2026 (`web/components/paper/quick/QuickInfo.tsx`), rộng 556px, từ trên xuống:

- **Đầu popup:** mã, sàn, tên công ty, giá khớp gần nhất. Ô vuông là chữ cái đầu của mã vì app chưa có logo từng công ty.
- **Giao dịch trong phiên:** khối lượng, giá trị (từ lúc máy chủ bắt đầu lưu lệnh khớp, ghi giờ), KLTB 20 phiên. Không có lệnh khớp đã
  lưu thì tiêu đề là "Giao dịch phiên gần nhất", số lấy từ nến ngày và ghi ngày phiên, giá ghi "Giá đóng cửa".
- **Biên độ 52 tuần:** thang mười phần, chấm trắng là giá đóng cửa gần nhất.
- **Hiệu suất & biến động:** 1 tháng, 3 tháng, ATR 14 phiên (% và nghìn đồng). **Khối ngoại:** mua, bán, thanh so sánh, room còn lại;
  số của phiên trước thì ghi ngày phiên.
- **Thông tin cơ bản:** vốn hóa, P/E, EPS, tỷ lệ Margin, ngành; dòng cuối nói rõ số nào chưa có.
- **Tương tác:** bấm tên chỉ số mở giải thích (`HelpTip` với `label`), Esc đóng giải thích trước rồi mới đóng popup. Nút Thu gọn chỉ
  giữ giá, giao dịch, thang 52 tuần và được nhớ tới khi tải lại trang. "Cách đọc số liệu" mở hướng dẫn ở chân popup.
- **Vừa màn hình:** popup luôn nằm dưới hàng nút. Cửa sổ thấp hơn 980px thì nén khoảng cách (`pop-dense` ở `globals.css`), đủ chỗ từ
  1366×768 không phải cuộn. Điện thoại là bảng trượt từ đáy, hai cột xếp thành một.
- **Đổi mã:** giữ số của mã cũ, làm mờ, tới khi cả thông tin và bước giá của mã mới về. Chơi thử xem được, không trừ lượt xem phân tích.
- **Test:** `tests_ui/test_paper_info_ui.py`.

Tab thứ ba của thẻ Đặt lệnh (27/11/2026), luôn có kể cả khi không có tab Bước giá: [Đặt lệnh] [Bước giá] [Thông tin].
Nội dung của mã đang chọn, từ `GET /api/stocks/{mã}/summary`:

- Đầu khung: tên công ty, nhãn mã, sàn, `Ngành: …`.
- Lưới 2×3 (mỗi ô có dấu ? giải thích cho người mới): P/E (`fmtDec2`), EPS (`fmtMoney`, đồng mỗi cổ phiếu), Vốn hóa
  (`fmtCompactVnd(…, true)`, đơn vị viết thường `tỷ`, `tr` cho cùng kiểu với `tr` của KLTB), KLTB 20 phiên (`fmtVolume`),
  Biên độ phiên ATR (`3,82%`, dòng nhỏ `±1.66 / phiên` là ATR theo giá bảng điện, nghìn đồng), Hiệu suất 1T / 3T
  (`fmtPct2`, xanh tăng, đỏ giảm).
- Thanh biên độ giá 52 tuần: Thấp, giá đóng cửa gần nhất (chấm tròn), Cao theo giá bảng điện; dòng "Giá đóng cửa đến
  <ngày>" ở đáy. Không có nút quay lại: bấm tab Đặt lệnh (bỏ nút Chuyển sang Đặt lệnh ngày 27/11/2026).

Form lệnh vẫn nằm trong cây (ẩn, `inert`) và chiếm cùng một ô lưới với tab Thông tin nên khung không đổi chiều cao khi
đổi tab; đổi mã thì số của mã cũ mờ đi tới khi có số mới. Kết quả theo mã giữ trong trang, không hỏi lại API.

Cách tính (`wyckoff/fundamentals.py`, nến ngày đã đóng trong `cache/`, server không tải mạng):

| Chỉ số | Công thức |
|---|---|
| Vốn hóa | cổ phiếu lưu hành × giá đóng cửa gần nhất (đồng). Giá trong cache đã điều chỉnh nên lệch nhẹ so với giá thật sau đợt chia cổ tức |
| EPS | Lợi nhuận 4 quý gần nhất / cổ phiếu, đồng, từ file cache cơ bản |
| P/E | giá đóng cửa (đồng) / EPS khi EPS > 0; EPS âm hoặc chưa có thì `—` |
| Biên độ 52 tuần | đáy, đỉnh trong phiên của 365 ngày tới phiên cuối |
| KLTB 20 phiên | khối lượng trung bình 20 phiên |
| ATR, ATR % | trung bình true range 14 phiên (nghìn đồng); chia giá đóng cửa × 100 |
| Hiệu suất 1T / 3T | giá đóng cửa so với 21 và 63 phiên trước, % |

Dữ liệu cơ bản ở `cache/fundamentals.csv` (`symbol, shares, industry, eps_ttm, eps_period, updated`), dựng bằng
`python scripts/sync_fundamentals.py [--dry-run]` từ cột `KL lưu hành` của file Excel niêm yết (như
`scripts/sync_symbols.py`), `config/fundamentals.csv` (nhập tay ngành, EPS, thắng nguồn tự động) và dữ liệu FHSC đã lấy
bằng `--fetch` ([data-source.md](data-source.md#chỉ-số-cơ-bản)). `scripts/sync_cache.py` dựng lại file này sau khi cập
nhật giá và đẩy lên server cùng CSV giá.

`--fetch` gọi `vnstock` 6 nguồn fhsc: danh sách mã và ngành theo sàn, rồi EPS từng mã, cách nhau ít nhất 1,7 giây, thử lại
3 lần khi bị giới hạn tần suất hoặc lỗi mạng, dừng hẳn khi lỗi khóa, quyền. Tiến độ ghi dần vào
`data/fundamentals/fhsc.json` (không commit): bị ngắt thì chạy lại, mã đã lấy trong 7 ngày (`--max-age-days`) được bỏ
qua, mã lỗi được lấy lại; `--refresh` lấy lại tất cả. EPS đổi theo quý nên chạy hằng tuần hoặc sau mùa báo cáo.

P/E đổi theo giá mỗi phiên nên không lưu trong `fundamentals.csv`: route tính lúc gọi theo giá đóng cửa gần nhất, và mỗi
lần dựng lại (hằng ngày qua `sync_cache.py`) script ghi `cache/pe.csv` (`symbol, date, close, eps_ttm, pe`) cho script
khác dùng; file này không đẩy lên server.

## Bước giá

> **Cập nhật 01/12/2026 (bố cục lại thẻ):** hàng tab là [Đặt lệnh] [Khớp lệnh] [Thông tin] (tab Bước giá đổi tên Khớp lệnh).
> Bảng 3 mức giá (KL mua, Giá mua, Giá bán, KL bán) với thanh Dư mua / Dư bán, và hàng Thấp / TB / Cao dưới Tham chiếu /
> Trần / Sàn chuyển lên tab Đặt lệnh (bước 1 mua ở giá trần, bước 1 bán ở giá sàn thì nền nhạt tím, xanh lơ). Khớp, Tổng
> KL, Tổng GT, NN mua / bán gộp vào lưới ô của tab Thông tin. Tab Khớp lệnh chỉ còn Lệnh khớp (Thời gian, Mức giá), trạng
> thái "Trực tiếp" căn phải cùng hàng tab con. Thứ tự tab Đặt lệnh: Mua/Bán, bảng giá, form, Tham chiếu/Trần/Sàn,
> Thấp/TB/Cao, Sức mua, bảng tiền (chỉ hiện khi đã nhập đủ giá và khối lượng), thông báo (vượt sức mua, vượt cổ phiếu
> khả dụng, giá ngoài biên: khóa nút), nút Đặt lệnh. Đổi mã giữ số của mã cũ (mờ) tới khi mã mới về. Các đoạn dưới đây
> mô tả bố cục cũ ở những chỗ khác. Tài khoản không có realtime (người dùng thường, `WYCKOFF_REALTIME` tắt) vẫn thấy bảng 3
> bước giá và Thấp/TB/Cao của tab Đặt lệnh từ ảnh chụp cuối phiên gần nhất (`GET /api/paper/depth-snapshot/{mã}`, cùng nguồn
> `TickStore.snapshot` với Bảng giá, ghi "Chốt phiên dd/mm/yyyy"); tab Khớp lệnh và ô NN mua / bán vẫn cần realtime, tab Thông
> tin thay Khớp, Tổng KL, Tổng GT bằng Đóng cửa, KL phiên, GT phiên (ước tính) từ nến ngày.

Bước giá (#89) chung thẻ với form Đặt lệnh ở cột phải tab Tổng quan, hàng tab [Đặt lệnh] [Bước giá] (duyệt ngày
25/11/2026). Tab Đặt lệnh chỉ có form; tab Bước giá giống bảng giá của app môi giới, từ trên xuống:

- 3 mức giá mua và bán tốt nhất kèm khối lượng (cổ phiếu); thanh Dư mua / Dư bán.
- Khối Giá (2 hàng × 3 cột): Sàn, TC, Trần; Thấp, TB, Cao trong ngày.
- Khối Giao dịch cùng kiểu: giá khớp gần nhất, tổng KL, tổng GT; nước ngoài mua, bán, room khi DNSE có gửi (không có thì khối
  chỉ còn một hàng).
- Lệnh khớp với tab con [Thời gian] (giờ, M/B bên chủ động, KL khớp, giá khớp, +/- = giá khớp − tham chiếu kiểu bảng
  điện `+0.15`, `-0.15`, `0.00`, 50 lệnh mới nhất)
  và [Mức giá] (KL khớp theo từng giá, phần mua và bán chủ động; dưới số KL là thanh mảnh 3px từ trái sang phải,
  dài theo mức có KL lớn nhất, phần xanh là mua chủ động, phần đỏ là bán chủ động; M, B bằng 0 màu xám), kèm thanh Khớp chủ động mua so
  với bán. Danh sách và
  các tổng đọc từ lệnh khớp đã lưu của cả phiên ([Lệnh khớp cả ngày](#lệnh-khớp-cả-ngày)): tab Thời gian hiện 50 lệnh
  mới nhất, nút "Xem thêm" tải tiếp từng trang 100 lệnh; thẻ ghi giờ bắt đầu lưu và các khoảng hở.
- Bấm một giá (bước giá, Sàn, TC, Trần, giá khớp ở tab Thời gian và Mức giá) để điền vào ô Giá, chuyển loại lệnh về LO
  và quay về tab Đặt lệnh. Lệnh giả lập vẫn khớp
  sau phiên theo nến 1 phút như [Khớp lệnh giai đoạn 1](#khớp-lệnh-giai-đoạn-1): tab chỉ để tham khảo.
- Màu giá theo bảng điện (cả cột +/-): bằng trần tím `text-ceiling`, bằng sàn xanh lơ `text-floor`, trên tham chiếu
  xanh, dưới đỏ, bằng vàng `text-ref`.
- Ngoài giờ giao dịch dòng trạng thái ghi "Chốt phiên 26/11/2026" (theo `session_day`) thay "Ngoài giờ giao dịch", khung
  hiện đủ số liệu chốt phiên gần nhất ([Ảnh chụp cuối phiên](#ảnh-chụp-cuối-phiên)).
- Tài khoản không có quyền realtime chỉ thấy thẻ Đặt lệnh như trước, không có hàng tab.

Dữ liệu từ WebSocket DNSE production qua `RealtimeHub` của #70 (`wyckoff/realtime.py`), kênh `top_price`,
`tick_extra`, `foreign` của bảng lô chẵn G1. Hub chỉ đăng ký các kênh này cho mã đang mở khung (hạn riêng 30 giây, gia
hạn mỗi lần gọi `GET /api/realtime/{mã}/depth`), giữ ảnh chụp mới nhất trong RAM, không ghi vào `cache/`; riêng lệnh
khớp được lưu vào database ([Lệnh khớp cả ngày](#lệnh-khớp-cả-ngày)).
Giao diện hỏi lại mỗi 2 giây trong giờ giao dịch khi tab đang hiện; ngoài giờ hỏi một lần để xem ảnh chụp cuối ngày.

Đơn vị chốt bằng `scripts/dnse_stream_probe.py --depth` và dữ liệu thật của khung trong phiên 25/11/2026:

| Trường | Đơn vị DNSE | API trả |
|---|---|---|
| `price` của mức giá, `matchPrice`, `avgPrice` | nghìn đồng | nghìn đồng |
| `qtty` của mức giá, `matchQtty`, `totalVolumeTraded`, `totalBidQtty` | 10 cổ phiếu | cổ phiếu |
| `grossTradeAmount` | tỷ đồng (SHS: 48.620 x 10 cp x 13,41 = 6,52 tỷ) | đồng |
| `totalBuyVolume`, `totalSellVolume`, `foreignerOrderLimitQuantity` | cổ phiếu (HPG 09:27: NN mua 162.700, bán 567.300 trong tổng KL 1.411.200; nhân 10 thì NN bán vượt tổng KL) | cổ phiếu |

- HOSE gửi 3 mức và **không gửi** dư mua, dư bán; HNX, UPCoM gửi 10 mức kèm dư mua, dư bán. Với HOSE, API cộng các mức
  đang hiện và đặt `totals_from_levels`, khung ghi rõ điều này. Khung chỉ hiện 3 mức cho mọi sàn.
- Kênh `foreign` không gửi gì trong hai lần probe lúc 09:07 và 09:15, có dữ liệu từ khoảng 09:27; mục nước ngoài chỉ
  hiện khi đã có message. Kiểm tra chéo: giá TB x tổng KL = tổng GT (HPG 09:27: 20,523 x 1.411.200 = 28,96 tỷ).
- Message bước giá có `time` dạng `{Seconds, Nanos}`; mức trống (giá 0) bị bỏ.
- Chưa có lệnh khớp nào trên luồng (vừa mở khung) thì Thấp, Cao, KL lấy từ nến hôm nay gộp từ nến 1 phút REST, chưa
  có TB, GT.

Quyền: cùng điều kiện với nến realtime ([broker-dnse.md](broker-dnse.md#nến-realtime-70)). Chỉ admin, máy chủ đặt
`WYCKOFF_REALTIME=1` và có khóa `WYCKOFF_DNSE_MD_*`; tài khoản khác nhận 403 và khung không hiện. Mỗi lần xem ghi vào
`realtime_sessions`. Mở cho người dùng khác là phân phối lại dữ liệu, chờ thỏa thuận với DNSE (#48). Mã `DEMO` không có
khung vì là dữ liệu tổng hợp.

### Ảnh chụp cuối phiên

RAM của `RealtimeHub` mất khi máy chủ khởi động lại hoặc sang ngày mới, nên `TickRecorder` lưu thêm ảnh chụp Bước giá
(duyệt ngày 26/11/2026):

- **Bảng** `realtime_depth_snapshots` (mã, phiên, giờ cập nhật, `data` JSON), mỗi mã mỗi phiên một dòng ghi đè; dòng cũ
  hơn dòng đã có bị bỏ. `data` là phần bước giá của `depth_view` (`SNAPSHOT_KEYS` ở `wyckoff/realtime.py`): sàn, TC,
  trần, 3 mức giá mua bán (HNX, UPCoM 10 mức), dư mua, dư bán, giao dịch (khớp, thấp, TB, cao, tổng KL, GT), nước ngoài.
  Lệnh khớp không vào ảnh chụp vì đã ở `realtime_ticks`.
- **Ghi:** mỗi 2 giây cùng vòng ghi lệnh khớp, chỉ mã có giờ cập nhật mới so với lần ghi trước (cả sau 15:00 khi hub còn
  giữ số liệu hôm nay), nên lần ghi cuối là trạng thái lúc đóng phiên.
- **Đọc:** ngoài giờ giao dịch (`closed`) mà RAM không còn bước giá, lệnh khớp thì `GET /api/realtime/{mã}/depth` trả
  ảnh chụp của phiên gần nhất tới hôm nay, lệnh khớp, mức giá, `coverage` của chính phiên đó và `session_day`;
  `/trades` đọc trang cũ hơn cùng phiên. Không có ảnh chụp thì như trước (khung trống, `session_day` null).
- **Giá tham chiếu:** mã chỉ được nghe cả phiên (chưa ai mở Bước giá) không qua `prime`, nên `RealtimeHub.fill_info`
  hỏi `secdef` một lần mỗi ngày cho mã có lệnh khớp hôm nay mà chưa có tham chiếu (vòng ghi 2 giây và route Bước giá).
  Thiếu tham chiếu thì cột +/-, màu giá và ảnh chụp không có sàn, TC, trần.
- **Dọn:** `scripts/purge_ticks.py` xóa ảnh chụp cùng mốc với lệnh khớp (giữ 20 phiên).

### Lệnh khớp cả ngày

DNSE không có REST trả danh sách lệnh khớp đầu ngày: lệnh khớp chỉ đến qua kênh `tick_extra` lúc khớp. Vì vậy máy chủ
tự nghe từ 09:00 tới 15:05, không chờ có người mở khung (`wyckoff/ticks.py`, duyệt ngày 26/11/2026):

- **Mã nghe cả phiên:** `tape_symbols` trong `config/paper.yaml` (mặc định rổ VN30), mã đang giữ trong tài khoản giả
  lập đang mở, mã có lệnh LO chờ khớp hôm nay (nạp lại mỗi phút), và mã có người mở Bước giá trong ngày (từ lúc mở tới
  hết phiên). `TickRecorder` chạy nền trong tiến trình api khi bật nến realtime, mỗi 2 giây giao danh sách cho
  `RealtimeHub.tape_symbols` (đăng ký `tick_extra` như mã có lệnh chờ).
- **Lưu:** mỗi lệnh khớp một dòng trong `realtime_ticks` (mã, phiên, giờ, giá, KL, bên chủ động, KL cộng dồn `volume`),
  ghi theo lô mỗi 2 giây. KL cộng dồn tăng dần và không trùng trong ngày nên vừa là thứ tự (`seq` trong API) vừa là khóa
  bỏ lặp: message gửi lại sau khi đăng ký lại không vào hai lần. Lệnh không có KL hay KL cộng dồn bị bỏ.
- **Phần hở:** `realtime_tick_coverage` ghi các khoảng nghe liên tục (bắt đầu đăng ký tới lần ghi cuối). Mất kết nối,
  khởi động lại server hay mã thêm giữa phiên thì có khoảng hở; nến phút không cho lại từng lệnh khớp nên không bù. Thẻ
  ghi "Lưu từ 09:00:02, hở 10:15:20–10:17:05" (hở khi hai khoảng cách nhau quá 15 giây).
- **Đọc:** `GET /api/realtime/{mã}/depth` trả 50 lệnh mới nhất, mức giá, tổng chủ động, `count`, `coverage` của phiên hôm
  nay từ database; `GET /api/realtime/{mã}/trades?before=<seq>&limit=100` trả trang cũ hơn (tối đa 500). Server khởi
  động lại thì vẫn đọc được phần đã lưu; ngoài giờ vẫn xem được cả phiên vừa rồi tới hết ngày.
- **Dọn:** giữ 20 phiên gần nhất bằng `python scripts/purge_ticks.py` (`--dry-run` chỉ in). Trên VM Azure chạy lúc
  03:45 mỗi ngày bằng `deploy/wyckoff-ticks-purge.timer`, cài một lần:

  ```bash
  sudo cp deploy/wyckoff-ticks-purge.service deploy/wyckoff-ticks-purge.timer /etc/systemd/system/
  sudo systemctl daemon-reload && sudo systemctl enable --now wyckoff-ticks-purge.timer
  ```

- **Tải ước lượng:** VN30 vài nghìn lệnh khớp mỗi mã một phiên, cỡ 100–200 nghìn dòng một ngày, 2–4 triệu dòng cho 20
  phiên (ước lượng, chưa đo trên dữ liệu thật).
- Dữ liệu thị trường, không gắn người dùng. Quyền xem như Bước giá: chỉ admin, bật `WYCKOFF_REALTIME=1` (#48).

## Margin

Thêm ngày 27/11/2026, người dùng duyệt kế hoạch cùng ngày. Chỉ tài khoản Tập luyện; tài khoản giải không dùng được để
ROI của bảng xếp hạng (#86) so được với nhau. Không có công tắc chung: người dùng chọn chế độ vốn Tiền mặt (100%) hoặc Margin (50%) cho
từng lệnh mua mã được cấp margin (người dùng đổi cùng ngày; từ 30/11/2026 vay đúng tỷ lệ, không còn trừ hết tiền mặt rồi mới vay phần thiếu), dư nợ gắn với mã của lệnh mua. Code ở `wyckoff/paper/margin.py` (hàm thuần) và `PaperStore` (sổ cái, job), tham số
ở `PaperConfig` (`config/paper.yaml` ghi đè).

| Tham số | Mặc định | Ý nghĩa |
|---|---|---|
| `margin_symbols` | Rổ VN30 (`VN30` ở `settings.py`) | Mã được cấp margin |
| `margin_ratio_pct` | 50 | Tỷ lệ cho vay trên giá trị cổ phiếu được cấp margin |
| `margin_rate_pct` | 12 | Lãi vay năm, tính theo ngày lịch |
| `margin_call_pct` | 40 | Rtt dưới mức này là Call margin; bán giải chấp đưa Rtt về mức này |
| `margin_force_pct` | 30 | Rtt dưới mức này thì bán giải chấp sau phiên |

**Công thức** (đồng, số nguyên; giá theo đóng cửa gần nhất trong `cache/`, thiếu giá thì theo giá vốn):

```
dư nợ               = Σ margin_draw + Σ margin_repay              (sổ cái, không có bảng riêng; theo mã: cột paper_ledger.symbol)
M                   = Σ KL × giá đóng cửa của mã được cấp margin   (cả phần chờ về)
NAV (Tổng tài sản)  = tiền mặt + giá trị mọi cổ phiếu − dư nợ
Rtt                 = NAV / M × 100                               (không có dư nợ thì không có Rtt)
sức mua lệnh bật Margin (mã VN30) = tiền khả dụng × 2              (tỷ lệ 50%: × 100 / (100 − 50))
sức mua lệnh khác                 = tiền khả dụng
lãi một ngày        = dư nợ cuối ngày × 12% / 365                  (pct theo Decimal, làm tròn tới đồng)
giá trị bán giải chấp S = (40% × M − NAV) / (40% − phí bán − thuế bán)   (bán S thì Rtt về 40%)
```

Người dùng chốt ngày 27/11/2026: đòn bẩy chỉ tính trên tiền khả dụng hiện tại, không nhân đôi trên vốn gốc ban đầu
hay giá trị cổ phiếu đang giữ. Tiền khả dụng 60 triệu thì mua mã VN30 tối đa 120 triệu, phần vượt 60 triệu ghi vào dư
nợ; đã dùng hết tiền khả dụng thì sức mua 0 dù cổ phiếu ký quỹ tăng giá. Lệnh mua chờ khớp đang dùng tiền vay làm tiền
khả dụng âm, nên lệnh sau không vay thêm được.

**Hạch toán** (sổ cái chỉ thêm dòng):

| Thời điểm | Dòng sổ cái | Ghi chú |
|---|---|---|
| Khớp lệnh mua có `use_margin` vượt tiền khả dụng | `margin_draw` (+) gắn mã của lệnh, ngay trước dòng `buy` | Phần thiếu = giá trị + phí − (tiền khả dụng + phong tỏa của chính lệnh). Lệnh không bật Margin không giải ngân |
| Khớp bán khi còn nợ | `margin_repay` (−) gắn mã của khoản nợ và lần khớp | Trả nợ gốc ngay bằng tiền bán chờ về (như ứng trước miễn phí), phần dư mới chờ về T+2. Thứ tự (`margin.repay_plan`): nợ của chính mã bán, nợ chung, rồi nợ của mã khác lớn trước |
| Job sau phiên | `margin_interest` (−), mốc 23:59:59 của từng ngày lịch | Tiền khả dụng không đủ trả lãi thì phần thiếu giải ngân thêm (`margin_draw` không gắn mã, gọi là nợ chung) |
| Job sau phiên, Rtt < 30% | Lệnh `ATC` đã khớp, lý do `force_sell` | Bán ở giá đóng cửa phiên, mã giá trị lớn trước, lô 100 làm tròn lên |

- **Lãi vay** (`PaperStore.charge_interest`): mỗi (tài khoản, ngày lịch) một dòng `paper_margin_interest` (dư nợ cuối
  ngày, lãi), chạy lặp không tính trùng. Job ở ngày D tính các ngày tới hết D − 1 (cuối tuần, ngày nghỉ tính ở phiên kế
  tiếp), nên lệnh khớp ở lần chạy 16:40 vẫn vào dư nợ cuối ngày. Tài khoản đã đặt lại vốn chỉ tính tới ngày đóng.
- **Bán giải chấp** (`PaperStore.margin_calls`): sau phiên D, tài khoản Tập luyện đang mở có dư nợ, Rtt theo giá đóng
  cửa phiên D dưới 30% thì bán cổ phiếu được cấp margin khả dụng (không bán phần chờ về, đang phong tỏa). Không còn cổ
  phiếu ký quỹ mà vẫn nợ thì bán mã khác để trả nợ. Thiếu giá đóng cửa phiên D của mã đang giữ (cache chưa đồng bộ) thì
  không đoán, lần chạy sau xét lại. `scripts/paper_match.py` gọi cả hai sau khi khớp và điều chỉnh quyền, có
  `--dry-run`; in theo id tài khoản, không tên người dùng.
- **Chọn theo lệnh** (`margin: true` ở `POST /api/paper/orders` và `/orders/check`, cột `paper_orders.use_margin`,
  migration bước 9 cùng cột `paper_ledger.symbol`): chỉ lệnh mua. Mã ngoài rổ có dòng kiểm tra `margin` không đạt "Mã này
  chỉ giao dịch tiền mặt."; tài khoản giải "Tài khoản giải không dùng Margin.". Sửa lệnh giữ cờ của lệnh cũ.
- **Giao diện:** khung Đặt lệnh, tab Mua có bộ chọn hai chế độ "Tiền mặt (100%)" / "Margin (50%)" cạnh dòng Sức mua (chỉ tài khoản Tập luyện);
  mã ngoài rổ thì khóa Margin, tooltip "Mã này chỉ giao dịch tiền mặt". Chế độ Tiền mặt: Sức mua tiền mặt = tiền khả dụng
  (gồm tiền bán chờ về); Margin: Sức mua Margin = tiền khả dụng ÷ (1 − tỷ lệ vay). Tổng tiền tách "Tiền mặt sử dụng (50% + phí)"
  và "Tiền vay Margin (50%)"; lệnh chờ chỉ phong tỏa phần tiền mặt, mỗi lần khớp ghi `margin_draw` đúng 50% giá trị khớp
  (ví dụ tiền mặt 100 triệu, mua 40 triệu: trừ 20 triệu + phí, dư nợ 20 triệu, còn ~79,9 triệu). Hộp xác nhận hiện cả hai (`lock_vnd`, `margin_vnd` của server); badge "Margin 50%" / "Không Margin"
  cạnh ô Mã. Thẻ Giá trị cổ phiếu ở hàng KPI (từ 28/11/2026, thay thẻ "Ký quỹ (Margin)" riêng) có dòng "Vay Margin: … đ ·
  Rtt …% An toàn / Cảnh báo / Giải chấp" (đỏ Giải chấp dưới 30%, vàng Cảnh báo 30–40%, xanh An toàn từ 40%, theo ngưỡng
  cấu hình); chưa vay thì "An toàn"; icon (?) giải thích cho người mới. Bảng Danh mục có badge "Vay Margin: … đ" dưới mã đang có dư nợ
  (`margin_debt` của dòng vị thế). Sổ cái tiền ở tab Lịch sử: Giải ngân Margin, Trả nợ gốc Margin (của mã nào, từ tiền
  bán mã nào), Lãi vay Margin (12%/năm) theo ngày; lệnh giải chấp ghi "bán giải chấp Margin".
- Rtt và sức mua theo giá đóng cửa trong `cache/`, kể cả khi bật khớp trong phiên (giá trực tiếp chỉ để hiển thị).
- Test: `tests/test_paper_margin.py`.

## Bảng giá

Tab đầu tiên (28/11/2026). Route `GET /api/paper/board?group=vn30|vn100|hose|upcom|held&account=<mã giải>` (`vn100`: rổ `vn100_symbols` của `config/paper.yaml`, cho cột Danh mục ở tab Đặt lệnh) (mặc định
cả bảng, giao diện mở nhóm VN30), tính ở `wyckoff/paper/board.py`; giao diện `web/components/paper/PaperBoardView.tsx`.

- **Giá cuối phiên** từ nến ngày trong `cache/` (chỉ đọc hai dòng cuối mỗi file, đệm theo thời điểm sửa file; kết quả cả bảng
  giữ 5 giây dùng chung cho mọi người xem, `app.state.board_ttl`, đặt 0 trong test; route chỉ đọc, sao chép từng dòng trước khi
  ghép Bước giá, [loadtest.md](loadtest.md)): Giá khớp
  = đóng cửa phiên mới nhất, TC = đóng cửa phiên trước, Trần / Sàn tính từ TC bằng `price_band` theo sàn trong
  `config/symbols.csv`, +/- và % so với TC, Tổng KL của phiên. Màu theo `price_state` (tím trần, xanh lơ sàn, vàng đứng
  giá). Cao, Thấp của phiên cũng từ `cache/`. Mã có phiên cũ hơn cả bảng ghi ngày phiên cạnh mã. `stale` tính lại sau khi
  ghép Bước giá (`finish_row`, 22/12/2026): trong phiên, HOSE chỉ khoảng 33 mã có giá trực tiếp, các mã còn lại là giá phiên
  trước; trước đó những mã này không được đánh dấu.
- **Một màn hình** (22/12/2026): dải chỉ số, bảng và ngăn chi tiết 336px vừa phần màn hình còn lại (`--board-top`), chỉ
  bảng cuộn. Dưới 1081px ngăn chi tiết là bảng trượt từ đáy, trang cuộn bình thường. Ba kiểu xem, nhớ trong
  `localStorage` (`paper-board-mode`), ở `web/components/paper/board/`:

  | Kiểu | Nội dung |
  |---|---|
  | Tiêu điểm (mặc định) | Mã và tên ngắn, nét giá 30 phiên, Giá, %, thước Sàn · TC · Trần, Mua 1, Bán 1, cán cân dư mua bán, Tổng KL, So TB20, NN ròng. Cột ẩn dần theo bề rộng khung (container query); điện thoại còn Mã, nét giá, Giá, % |
  | 3 bước giá | Bảng điện 2 tầng tiêu đề đủ cột: Biên độ, Bên mua, Khớp lệnh (nền `bg-board-match`), Bên bán, Trong phiên và nước ngoài; mặc định ẩn ngăn chi tiết để đủ chỗ ở màn 1440px |
  | Bản đồ nhiệt | Mỗi ô một mã, nhóm theo ngành, diện tích theo giá trị khớp, màu theo % thay đổi (bậc màu chung với trang Thị trường, `web/lib/treemap.ts`); mã còn giá phiên trước thì mờ |

- **Số server tính thêm** (`finish_row`, `volume_averages`): `sector` từ `config/sectors.yaml`; `volume_pct` là Tổng KL so với
  trung bình 20 phiên trước (chưa đủ phiên thì trống; trong phiên là so với cả ngày nên đầu phiên thấp); `value` là giá ×
  Tổng KL, ước tính, bằng đồng; `bid_total`, `offer_total` của 3 mức giá; `foreign_net`. Không thêm bảng nào.
- **Ngăn chi tiết** (`BoardInspector`): giá, 60 nến ngày từ `GET /api/paper/candles/{mã}` (chỉ phiên đã đóng, đọc `cache/`, không
  chạy phân tích) với nét đứt là giá hiện tại, thước biên độ, 3 bước giá, thống kê phiên, nút Mua, Bán. Số trong phiên lấy từ
  chính dòng của bảng. Nến giữ 10 phút ở trình duyệt, chờ 120ms mới tải để lướt bằng phím không gọi thừa.
  Ô NN mua nền xanh, NN bán nền đỏ; vạch đậm dài theo khối lượng, chung một thang (26/12/2026).
  Mã đang giữ có thẻ Đang giữ (`HeldTag`) ở ngăn chi tiết và chấm `HeldDot` trên các dòng của bảng. Ở Tiêu điểm, tên công ty giãn hết
  phần trống của cột Mã (bảng từ 1100px cột chiếm 22%), hết chỗ mới cắt; chấm Đang giữ nằm giữa mã và tên.
- **Lọc nhanh:** Tăng, Giảm, Đứng giá, Trần sàn, KL vượt TB20, NN mua ròng, NN bán ròng, kèm số mã. Trừ Tất cả, bộ lọc bỏ mã còn
  giá phiên trước để không trộn hai phiên. Đây là lọc theo số liệu, không xếp hạng hay gợi ý mã.
- **Chân bảng:** trong phiên ghi số mã trực tiếp và số mã còn giá phiên trước, ngoài phiên ghi "Cuối phiên". Mở rộng giá trực
  tiếp ra mọi mã HOSE, HNX, UPCOM chưa làm.
- **3 bước giá và nước ngoài** (28/11/2026): `TickRecorder` giao cho `RealtimeHub` thêm `board_symbols` (`tape_symbols`
  cộng mã đang giữ trong mọi tài khoản giả lập, tắt bằng `board_depth: false` ở `config/paper.yaml`), nghe cả ba kênh
  Bước giá (`top_price`, `tick_extra`, `foreign`) suốt phiên dù không ai mở khung; ảnh chụp cuối phiên lưu vào
  `realtime_depth_snapshots` như Bước giá. Route ghép (`merge_depth`) cho mọi người dùng ảnh chụp **cùng phiên với giá
  trong `cache/`** của dòng đó: cache chỉ có phiên đã đóng nên trong phiên không lộ dữ liệu trực tiếp. Trong phiên admin
  (cùng quyền nến realtime) thấy dữ liệu trong RAM: giá khớp, Tổng KL, Cao, Thấp theo lệnh khớp, TC là giá tham chiếu
  hôm nay; chân bảng ghi số mã trực tiếp. Mã không được nghe hoặc chưa có ảnh chụp hiện `-` mờ. Chỉ chạy khi bật nến
  realtime (`WYCKOFF_REALTIME=1`).
  Sửa 30/11/2026: `board_symbols` luôn gồm cả rổ VN30 (`margin_symbols`) để nhóm VN30 không thiếu mã khi
  `tape_symbols` bị sửa; mã mới có dư mua bán mà chưa khớp lệnh nào vẫn là dòng hôm nay (Trần, Sàn, TC hôm nay từ
  `secdef`, giá khớp, Cao, Thấp `—`, Tổng KL 0) thay vì giá và TC phiên trước lẫn bước giá hôm nay; `fill_info` hỏi
  `secdef` cho cả mã chỉ có dư mua bán. Trong phiên bảng tự tải lại 10 giây một lần khi có dòng trực tiếp, 30 giây khi
  chưa có (luồng DNSE vừa mở), theo giờ `as_of` của server và chỉ khi tab đang hiện.
- **Ô nháy** (30/11/2026, `web/components/paper/BoardFlash.tsx`): giữa hai lần tải, ô Giá, KL của 3 mức mua bán, Giá
  khớp, KL khớp, Tổng KL, Cao, Thấp, NN mua, NN bán đổi số thì nền ô nháy khoảng 700ms rồi mờ dần: giá tăng xanh
  (`--color-flash-up`), giảm đỏ (`--color-flash-down`), khối lượng đổi hoặc giá đổi về đúng TC vàng (`--color-flash-same`).
  Ô từ trống sang có số (mã khớp lệnh đầu tiên) không nháy; đổi tài khoản, nhóm, danh mục dựng lại thân bảng nên không
  nháy. Dòng và mức giá là `memo` (dòng so bằng chữ ký JSON), ô chỉ nhận số và chuỗi nên chỉ ô có số đổi vẽ lại; lớp nháy
  gắn thẳng vào DOM, không thêm lượt render. Bật giảm chuyển động của hệ điều hành thì không nháy. Tải lại không đổi vị
  trí cuộn (dòng giữ key theo mã).
- **Nhóm:** VN30 (rổ cấp Margin `margin_symbols`), VN100 (`vn100_symbols`), HOSE, UPCOM (theo sàn; nhóm HNX bỏ từ 28/12/2026, mã cũ nằm trong HOSE); mã đang giữ nằm trong danh mục Nắm giữ của nút Danh mục (không còn nút riêng, 29/11/2026).
  UPCOM và các mã từ HNX sang chỉ có mã đủ thanh khoản (29/11/2026: trung vị giá trị khớp 20 phiên từ 0,5 tỷ đồng mỗi phiên, `LIQUID_*` ở `wyckoff/paper/board.py`; HNX 46, UPCOM 45 mã), nên khi chọn HOSE hoặc UPCOM có dấu ? giải thích; xem [Mã HNX, UPCOM](data-source.md#mã-hnx-upcom). Route chỉ trả cờ `held`, không số lượng,
  giá vốn.
- **Tìm và sắp xếp** ở trình duyệt: đầu mã hoặc tên công ty (không dấu cũng được), bấm tiêu đề Mã, Giá, +/- (%), Tổng KL,
  So TB20, NN ròng để sắp; mã thiếu số luôn ở cuối.
- **Chọn mã và sang Đặt lệnh** (22/12/2026): bấm một dòng thì chọn mã cho ngăn chi tiết (trước đó sang thẳng Đặt lệnh). Sang Đặt
  lệnh bằng nút Mua, Bán (chọn sẵn chiều), bấm đúp hoặc `Enter` (giữ nguyên chiều), bấm một ô giá (điền luôn giá, lệnh LO,
  không gợi ý chiều). Phím tắt trên máy tính: `↑` `↓` chọn mã, `M` mua, `B` bán, `/` tìm; không chạy khi đang gõ chữ hay mở hộp
  thoại. Tab giữ sống (`useSendToOrder` trong `PaperTabShell`), URL thêm `?ma=<mã>` (và `&gia=<giá>`) để nút Back và tải lại
  trang vẫn đúng. Nút góp ý nằm ở hàng công cụ (`SupportEntry`) vì nút nổi che nút Bán.

### Thẻ chỉ số

Dải 4 chỉ số VNINDEX, VN30, VN100, UPCOMINDEX trên khung Bảng giá (28/11/2026; HNX30, HNXINDEX ngừng tính từ 28/12/2026 nên thay bằng VN100, UPCOMINDEX; từ 22/12/2026 gộp thành một dải thấp, có thanh
độ rộng trần, tăng, đứng, giảm, sàn; dưới 1280px thì vuốt ngang). Route `GET /api/market/indices-intraday`
(không theo tài khoản, người chơi thử gọi được), tính ở `wyckoff/market_indices.py`; giao diện
`web/components/paper/IndexCards.tsx`.

- **Đường điểm và khối lượng:** nến 1 phút DNSE `/price/ohlc` với `type=INDEX` (`dnse_minutes(kind="INDEX")`; UPCOMINDEX
  gửi mã `UPCOM`), gộp thành nến 5 phút. VNINDEX, VN30, VN100 bắt đầu 09:15 (ATO), UPCOM từ 09:00; nến cuối 14:45. Trục giờ 09:00–15:00 bỏ giờ nghỉ trưa. Điểm tham chiếu là đóng cửa phiên trước
  từ nến ngày DNSE. Khối lượng là số của DNSE, thấp hơn số của sàn khoảng 7% ([data-source.md](data-source.md)).
- **Phiên vẽ:** hôm nay từ 09:00 nếu là ngày giao dịch, còn lại phiên liền trước; hôm nay chưa có nến nào (nghỉ lễ chưa
  có trong `config/holidays.yaml`) thì lùi về phiên trước. `session_status` là `live` trong 09:00–15:00, còn lại
  `closed`.
- **Đệm dùng chung:** trong phiên tải lại sau 60 giây (4 chỉ số, 4 lần gọi mỗi phút dù bao nhiêu người xem), tải sau
  15:05 thì giữ tới phiên sau; tham chiếu đệm theo ngày. DNSE lỗi thì trả số cũ, `stale` (thẻ ghi "Chưa cập nhật").
  Giao diện tự tải lại 30 giây một lần khi đang trong phiên và tab đang hiện.
- **Chưa có điểm trong phiên** (30/11/2026): nến phút chỉ số của DNSE về trễ khoảng 20 phút (09:23 mới có nến tới
  09:03–09:04 của HNX), cộng với HOSE bắt đầu 09:15, nên đầu phiên VNINDEX, VN30 chưa có điểm nào trong khi HNX30,
  HNXINDEX đã có (kiểm bằng `dnse_minutes(kind="INDEX")` lúc 09:23 ngày 30/11/2026; mã gửi DNSE đúng, không phải lệch
  tên). Khi đó server lùi **riêng chỉ số đó** về phiên liền trước (`IndexIntraday.series`, cờ `previous_session`,
  `points_day`): thẻ vẽ đường điểm, cột khối lượng của phiên trước, số là đóng cửa phiên đó (= TC hôm nay) kèm +/- của
  phiên đó, Tổng KL và giá trị ước tính cũng của phiên đó, ô trạng thái ghi "Phiên trước". Nến hôm nay về thì tự chuyển
  sang hôm nay. Mỗi ngày gọi DNSE là một lần riêng (phiên đã đóng được đệm tới phiên sau) nên không cần lùi `from` của
  một lần gọi về 2–3 ngày. Nghỉ lễ chưa ghi lịch cũng đi đường này (trước đây lùi cả cụm thẻ khi cả 4 chỉ số trống).
  Không có cả phiên trước thì hiện điểm tham chiếu màu vàng kèm "TC" và nét đứt; không có cả tham chiếu mới ghi "Chưa
  có dữ liệu trong phiên". Thẻ gọi lại 30 giây một lần trong phiên (server đệm 60 giây), 60 giây một lần trong
  08:30–09:00 để tự sang phiên mới lúc mở cửa.
- **Chế độ Ngày** (30/11/2026): mỗi thẻ có công tắc Phút | Ngày, mặc định Phút. Ngày vẽ nến ngày OHLC của 60 phiên gần nhất từ `GET /api/market/indices-daily` (`dnse_ohlcv("INDEX")`, lùi 130 ngày lịch để đủ phiên, đệm 1 giờ dùng chung). Phiên hôm nay gộp từ nến phút đã đệm của cùng thẻ Phút, không gọi DNSE thêm. Tăng xanh, giảm đỏ, đứng vàng; cột KL phía dưới. Số trên thẻ vẫn là số phiên hôm nay ở cả hai chế độ. DNSE lỗi thì trả lịch sử cũ kèm `stale`.
- **Luồng realtime** (30/11/2026, [broker-dnse.md](broker-dnse.md#chỉ-số-realtime)): máy chủ bật `WYCKOFF_REALTIME=1`
  thì trong phiên thẻ lấy điểm, +/-, Tổng KL, giá trị (số thật của sàn, không có `≈`) và số mã tăng, đứng, giảm, trần,
  sàn **trong phiên** từ kênh `market_index` của WebSocket DNSE (5 giây một lần); đường điểm là nến REST nối thêm nến
  phút của luồng (cùng khung 5 phút: đóng cửa của luồng, KL lớn hơn). Hết cờ "Phiên trước" ngay khi luồng có tin. Thẻ
  gọi lại 10 giây một lần khi có thẻ lấy từ luồng. Mọi người dùng xem được (người dùng chọn 30/11/2026).
- **Giữ dữ liệu khi đổi trang, đăng nhập lại** (30/11/2026): năm tab Đầu tư giả lập sống cùng lúc (`PaperTabShell`),
  đổi tab không unmount nên thẻ và bảng giữ nguyên. Bản gần nhất của thẻ chỉ số lưu ở `web/lib/marketIntradayCache.ts`:
  trong bộ nhớ (rời trang rồi quay lại) và `sessionStorage` khóa `market_intraday_YYYY-MM-DD` (tải lại trang, đăng
  nhập lại; đăng xuất, đăng nhập tải lại toàn trang và không xóa storage), vẽ ngay rồi thay bằng số mới. Đây là dữ liệu
  thị trường công khai; bảng giá có cờ "Đang giữ" của tài khoản nên chỉ ở bộ nhớ (`lib/paperTabCache.ts`), không lưu
  qua đăng xuất. Nến cả ngày nằm ở server (đệm `IndexIntraday`, lệnh khớp ở `realtime_ticks`), mỗi lần gọi trả đủ từ
  đầu phiên nên không có khoảng đứt khi nạp lại.
- **Độ rộng thị trường** (tăng, trong đó trần; đứng; giảm, trong đó sàn) đếm trên dòng của Bảng giá (`board()`, giá cuối
  phiên trong `cache/`): VNINDEX đếm mã HOSE, UPCOMINDEX mã UPCOM, VN30 rổ `margin_symbols`, VN100 rổ `vn100_symbols` của
  `config/paper.yaml` (100 mã theo DNSE ngày 26/12/2026, cập nhật tay khi sàn đổi rổ). Chưa có số thì thẻ hiện `—`, không hiện 0. Trong phiên độ rộng vẫn là của phiên trước; chú thích dưới
  cụm thẻ ghi phiên đó.
- **Giá trị giao dịch** là ước tính (`≈ … tỷ`): tổng đóng cửa × khối lượng các mã trong rổ, giá đã điều chỉnh nên có
  thể lệch số của sàn; DNSE không trả giá trị của chỉ số. Chỉ có khi phiên của bảng giá trùng phiên của đường điểm,
  còn lại `—`.
- **Lọc nhanh:** bấm tên chỉ số đặt nhóm của Bảng giá: VNINDEX → HOSE, VN30 → VN30, VN100 → VN100, UPCOMINDEX → UPCOM.
- Số theo `web/lib/format.ts`: điểm kiểu Việt Nam `1.653,90`, thay đổi `+24,22 (+1,49%)` (`fmtSignedDec2`, `fmtPct2`),
  khối lượng `579,2 tr CP`, giá trị `≈ 9.166,69 tỷ` (`fmtCompactVnd` chữ thường theo yêu cầu). Thẻ giữ chiều cao cố
  định khi đang tải và khi lỗi.

### Danh mục bảng giá

Nút **＋ Danh mục** ở hàng nút lọc của Bảng giá (`web/components/paper/BoardLists.tsx`, `wyckoff/paper/lists.py`).

- Bấm nút mở danh sách danh mục. **Nắm giữ** luôn đứng đầu, có icon khóa: server tạo từ vị thế của tài khoản đang xem (kể cả
  tài khoản giải), không đổi tên, không xóa, không thêm bớt mã (route trả 409). Tên "Nắm giữ" cũng không dùng được cho danh
  mục tự tạo.
- Danh mục tự tạo: nhập tên (tối đa 40 ký tự, không trùng trong cùng người dùng, so không phân biệt hoa thường), bấm bút chì
  để đổi tên, thêm mã bằng ô tìm (mã hoặc tên công ty, chỉ mã đang có trong bảng giá), bỏ mã bằng dấu ×, xóa có bước xác nhận.
  Chọn một danh mục thì bảng lọc theo các mã trong đó (`/api/paper/board?group=list&list=<id>`).
- Thêm mã: bấm bút chì cạnh danh mục (hoặc nút **Thêm cổ phiếu** hiện giữa bảng khi danh mục còn trống), rồi nút
  **＋ Thêm cổ phiếu** ở đầu màn danh mục để mở ô tìm; bấm mã trong kết quả để thêm, có thể thêm liên tiếp. Tạo xong danh mục
  mới thì ô tìm mở sẵn.
- Giới hạn: 10 danh mục mỗi người, 100 mã mỗi danh mục, mọi hạng gói.
- Dữ liệu: bảng `paper_lists`, `paper_list_items` (chỉ tên, mã, ngày thêm; không số lượng hay giá vốn), mỗi người dùng chỉ
  đọc và sửa danh mục của mình, dùng chung cho mọi tài khoản của họ. Độc lập với Theo dõi (#43).

## Danh mục

Tab `/dau-tu-gia-lap/danh-muc` (22/12/2026): quản lý các mã đang giữ. Thay bảng cổ phiếu nắm giữ trước ở tab Tài sản. Route
`GET /api/paper/portfolio?account=<mã giải>`, tính ở `wyckoff/paper/holdings.py` trên cùng `summary` với tab Đặt lệnh, Tài sản
nên các tab cùng số; giao diện `web/components/paper/PaperPortfolioView.tsx` và `web/components/paper/portfolio/`. Dữ liệu
riêng, không gửi LLM. Trong phiên có giá trực tiếp thì tự tải lại 5 giây một lần khi tab đang mở.

Giao diện làm lại ngày 28/12/2026 theo mockup màu tối người dùng chọn; hàng tiêu đề giữ như bản 27/12/2026. Nội dung tab là một
khung: Tổng quan, rồi một trong ba phần Vị thế, Cân tỷ trọng, Thử kịch bản. Kiểu dáng ở `portfolio/Portfolio.module.css`, đổi bố cục
theo bề rộng của khung (container query), không theo màn hình.

- **Màu:** phần tổng quan dùng token chung của dự án (`pos`, `surface`, `nav`); bảng Vị thế, khung chi tiết, Cân tỷ trọng và Thử kịch bản dùng
  nhóm token riêng `--color-hold-*` (nền chàm, nhấn vàng chanh), có đủ bộ tối và sáng.
- **Hàng tiêu đề:** cùng hàng với các tab khác (`PaperTabs`), thêm giờ của số liệu (ngày nghỉ, trước phiên thì ghi phiên của giá), nút Ẩn
  số tiền (làm mờ tiền và khối lượng của tab này) và Thu gọn phần tổng quan; hai lựa chọn nhớ trong trình duyệt và áp trước khi vẽ
  (`web/lib/portfolioView.ts`, `portfolio/chrome.ts`, `HeaderTools.tsx`).
- **Tổng quan** (`Summary.tsx`): tổng tài sản ròng, % so với vốn ban đầu, đường tài sản tối đa 30 phiên gần nhất (`nav[]`, cùng cách
  tính với tab Tài sản: `assets.nav_points`), lãi lỗ hôm nay (giá của phiên trước thì ghi ngày phiên), lãi lỗ tạm tính, tiền khả
  dụng, dư nợ Margin. Thanh phân bổ (`by_symbol`) cùng số và cùng màu với biểu đồ tròn của tab Tài sản (`assets/colors.ts`): bấm
  một mã để mở vị thế, bấm Tiền để xem tiền khả dụng, tiền chờ về, tiền phong tỏa, dư nợ Margin.
- **Bảng Vị thế** (`Positions.tsx`): sắp theo cột bất kỳ, mặc định tỷ trọng giảm dần, mã lớn nhất mở sẵn. Bấm một dòng để mở hoặc đóng
  chi tiết ngay dưới dòng đó, mỗi lúc một mã. Khung hẹp thì bớt cột (khối lượng, rồi giá và giá trị); số đầy đủ vẫn ở khung chi tiết.
- **Khung chi tiết:** đóng cửa và khối lượng 10, 30 hoặc 90 phiên với đường giá vốn (`PriceChart.tsx`), rê chuột hoặc phím mũi tên để
  đọc từng phiên và lệnh đã khớp; giá vốn, khối lượng, giá trị; phần bán được, chờ về T+2 khi chưa khả dụng hết. Mỗi điểm của `chart[]` có `close`,
  `volume`, `up` (đóng cửa không thấp hơn mở cửa, chỉ để tô cột khối lượng). Phiên chưa có nến ngày trong `cache/` thì điểm cuối là
  giá đang dùng để tính giá trị, `volume` và `up` là `null`.
- **Quy tắc bán** trong khung chi tiết: trạng thái Đã đạt, Gần đạt, Theo dõi dùng chung cách xếp với tab Quy tắc bán
  (`rules/ruleView.ts`), bấm để sửa hoặc xóa. Chỉ theo quy tắc người dùng tự đặt; hệ thống không tự bán, không khuyên bán. Mua, Bán
  đưa sang Đặt lệnh với mã và chiều đã chọn.
- **Hình cạnh mã** (`SymbolMark.tsx`): mã có tên trong `MARKS` dùng `web/public/images/co-phieu/<MÃ>.svg`, mã khác hiện chữ của mã. Năm
  hình hiện có là hình vẽ phỏng theo mockup, không phải logo chính thức; thêm mã thì thêm file và tên vào `MARKS`.
- `review` (quy tắc đang đạt, gần đạt, mã chưa đặt chốt lỗ) vẫn có trong API, trang Hôm nay dùng cho Việc cần xem.
- Tài khoản giải đã đóng: chỉ xem, ẩn các nút.

Chân khung có [Cân tỷ trọng](#cân-tỷ-trọng), [Thử kịch bản](#thử-kịch-bản) và Cách tính (ngưỡng gần đạt, phí, thuế đang dùng). Hai phần
đầu mở thay chỗ bảng, cùng khung với bảng Vị thế (`.sheet.split`): dòng mã, thanh tỷ trọng giống bảng, cột phải giống cột Quy tắc bán;
nút mũi tên cạnh tên khung (`SheetHead` ở `parts.tsx`) đưa về bảng.

### Cân tỷ trọng

Thêm ngày 23/12/2026 (`wyckoff/paper/rebalance.py`, `portfolio/RebalanceCard.tsx`). Người dùng kéo thanh hoặc nhập tỷ trọng muốn
giữ của từng mã, server trả lệnh cần đặt. Hệ thống không gợi ý tỷ trọng và không tự đặt lệnh.

- Tỷ trọng tính trên tổng tài sản trước nợ, cùng mẫu số với Phân bổ tài sản. Mã không chỉnh thì giữ nguyên. "Tối đa mỗi mã"
  chỉ hạ các mã đang vượt mức nhập vào.
- Lệnh làm tròn xuống lô 100; giá điền sẵn là giá hiện tại đưa về bước giá của sàn (mua lên, bán xuống). Phí, thuế tính như
  lúc khớp. Lệnh đang chờ khớp tính như đã khớp để không đặt trùng.
- Chỉ bán phần khả dụng: cổ phiếu chờ về T+2 hoặc đang nằm trong lệnh bán thì không bán, bán được một phần thì ghi rõ.
- Tiền bán, gồm cả lệnh bán đang chờ, trả dư nợ Margin trước như lúc khớp; phần còn lại mới dùng để mua.
- Tiền còn lại âm, hoặc tổng mục tiêu vượt 100% (`over`), thì nút Xem lại bị khóa. Lệnh mua cần tiền từ lệnh bán thì ghi rõ phải chờ lệnh bán khớp trước.
- Xem lại mở hộp liệt kê từng lệnh, lệnh bán trước; mỗi lệnh có nút mở phiếu Đặt lệnh với mã, chiều, giá, khối lượng điền sẵn,
  người dùng tự xác nhận. Quay lại thì phương án tính lại theo lệnh vừa đặt.
- Tỷ trọng lưu theo tài khoản ở bảng `paper_targets` (nút Lưu tỷ trọng, và khi mở một lệnh); Dùng tỷ trọng đã lưu
  lấy lại bản đó, Đặt lại về tỷ trọng đang có; đặt lại vốn thì bắt đầu trống.
  Tài khoản giải đã đóng không có phần này (route trả 409).

### Thử kịch bản

Thêm ngày 23/12/2026 (`wyckoff/paper/scenario.py`, `portfolio/ScenarioCard.tsx`).

- **Nếu VN-Index thay đổi:** từ -20% tới +20%, mỗi mã đổi bằng giá trị đang giữ × độ nhạy × mức đổi, không lỗ quá giá trị đang
  giữ. Server tính sẵn 41 nấc nên kéo thanh không gọi lại. Mã chưa đủ 60 phiên chung với VN-Index được nêu tên và không cộng
  vào tổng. Đây là phép nhân theo 120 phiên gần nhất, không phải dự báo.
- **Các mã biến động cùng nhau?** Tương quan thay đổi từng phiên, 120 phiên chung gần nhất, tối đa 8 mã giá trị lớn nhất. Bấm một ô
  để đọc cặp mã đó, mặc định là cặp có hệ số cao nhất.

## Tài sản

Tab thứ tư (28/11/2026), cũng có mục con ở menu trái; giữ sống cùng ba tab kia (`PaperTabShell`), bản cache theo kỳ đang
chọn. Route `GET /api/paper/assets?period=7d|1m|3m|quarter|all&account=<mã giải>` (mặc định `1m`), tính ở
`wyckoff/paper/assets.py`; giao diện `web/components/paper/PaperAssetsView.tsx` và các thẻ ở `web/components/paper/assets/`
(làm lại 22/12/2026). Giao diện mở sẵn kỳ Tất cả.

- **Bố cục:** số tổng (tài sản ròng, lãi lỗ phiên gần nhất, từ vốn ban đầu, Xuất CSV, Đặt lệnh); biểu đồ | danh mục tài
  sản dạng tròn (từng mã đang giữ xem ở tab [Danh mục](#danh-mục)); nguồn gốc lãi lỗ dạng bậc thang | lãi lỗ theo mã; lãi lỗ từng phiên | mức độ rủi ro.
  Chưa có lệnh khớp (`traded` false) thì chỉ hiện số tổng và hướng dẫn; tải lỗi thì giữ số cũ, ghi giờ của số đó.
- **Biểu đồ** có ba cách xem trên cùng `series`: Tài sản (đồng), Hiệu suất (`pct`, `index_pct` từ đầu kỳ), Sụt giảm
  (`drawdown_pct`, `index_drawdown_pct` so với đỉnh trước đó trong kỳ). Dấu ▲ ▼ dưới trục là lệnh khớp (`trades`, gộp theo
  phiên, mã, chiều, giá bình quân). Chênh lệch (`gap_pct`) là tài khoản trừ VN-Index từ đầu kỳ, đơn vị
  điểm %, so ở phiên gần nhất chỉ số đã có nến (`index_date`); trong phiên thì đó là phiên trước và giao diện ghi rõ ngày.
- **Biểu đồ tròn** (`allocation.by_symbol`): 6 mã lớn nhất, phần còn lại gộp "mã khác", tiền mặt là mọi loại tiền; cộng lại
  bằng `gross`. Đổi được sang Loại tài sản (`slices`). `top3_pct` là tỷ trọng ba mã lớn nhất.
- **Sắp về tài khoản** (`incoming`): tiền bán, cổ phiếu mua chưa qua T+2, sớm trước; tiền cộng lại bằng Tiền chờ về.
- **Mức độ rủi ro** (`risk`, theo kỳ): biến động quy năm = độ lệch chuẩn % từng phiên × √252; beta = hiệp phương sai với
  VN-Index chia phương sai VN-Index, chỉ ghép phiên cả hai có số. Dưới 20 phiên (`RISK_MIN_SESSIONS`) thì để trống và ghi
  rõ còn thiếu. Số này mô tả quá khứ, không dự báo.

- **NAV theo phiên** không lưu bảng riêng: dựng lại cuối mỗi phiên = tiền trong sổ cái tới hết ngày + số cổ phiếu khớp
  tới phiên đó × giá đóng cửa gần nhất trong `cache/` − dư nợ Margin tới hết ngày (cùng cách giải đấu xếp hạng). Mã chưa
  có giá thì theo giá khớp gần nhất. Điểm cuối thay bằng tổng tài sản của Tổng quan (giá trực tiếp hoặc giá phiên mới
  nhất) để hai tab cùng số. Lịch phiên lấy theo ngày có nến VN-Index, không có chỉ số thì theo ngày có nến của các mã đã
  giao dịch.
- **Kỳ:** 7N, 1T, 3T tính lùi từ phiên cuối; Quý là từ đầu quý hiện tại; Tất cả từ ngày mở tài khoản (đặt lại vốn là tài
  khoản mới). Điểm đầu của chuỗi là mốc trước kỳ: phiên ngay trước kỳ, hoặc vốn ban đầu khi kỳ bắt đầu từ lúc mở tài
  khoản (lùi một ngày nếu trùng phiên đầu, vì trục thời gian cần ngày tăng dần).
- **Chỉ số tóm tắt:** Tài sản ròng, Biến động kỳ (so với mốc, kèm % VN-Index cùng kỳ), Đỉnh tài sản, Max Drawdown (mức
  giảm lớn nhất từ đỉnh trước đó trong kỳ, theo đóng cửa từng phiên).
- **VN-Index quy đổi** = NAV đầu kỳ × VN-Index(t) / VN-Index(đầu kỳ), đọc từ `cache/VNINDEX_1D.csv` (chỉ số so sánh theo
  sàn cấu hình); chưa có file thì tắt nút so sánh.
- **Cơ cấu:** các lát Cổ phiếu, Tiền khả dụng, Tiền chờ về, Tiền phong tỏa lệnh chờ cộng lại là tổng tài sản trước nợ;
  dư nợ Margin trừ riêng ra tài sản ròng (không vẽ thành lát vì là số âm). Tỷ trọng từng mã tính trên tổng tài sản.
- **Nguồn gốc biến động** (từ lúc mở tài khoản): Lãi/lỗ đã chốt và tạm tính trước phí thuế, Phí & thuế giao dịch, Lãi
  vay Margin; bốn dòng cộng lại đúng bằng NAV − vốn ban đầu. Lãi lỗ của Tổng quan, Lịch sử đã trừ phí bên trong giá vốn,
  nên ở đây cộng phí mua của phần đã bán (chia theo khối lượng như giá vốn bình quân), phí bán, thuế vào lãi đã chốt; tạm
  tính là phần còn lại (gồm tiền bù điều chỉnh quyền). Đóng góp theo mã là lãi lỗ đã chốt + tạm tính sau phí thuế, sắp
  theo giá trị; chỉ mô tả kết quả của chính người dùng.
- **Biến động theo phiên:** NAV cuối phiên, thay đổi so với phiên trước bằng tiền và %, mới nhất trước, trong kỳ đang chọn,
  kèm % VN-Index của phiên (`index_change_pct`, trống khi chỉ số chưa có nến). Xem dạng lịch theo tuần hoặc bảng.
- **Giới hạn:** giá trong `cache/` là giá đã điều chỉnh, nên NAV các phiên trước ngày không hưởng quyền có thể thấp hơn lúc
  đó; tiền bù quyền vào sổ cái từ ngày không hưởng quyền.

## Xuất CSV

Nút Xuất CSV ở tab Sổ lệnh và ở tab Lịch sử (thương vụ theo kỳ và mã đang chọn; lệnh đã khớp), cùng định dạng với #66 (UTF-8 có BOM, `;`, số kiểu `1.725,36`, ngày `24/11/2026`; [forward-test.md](forward-test.md#xuất-csv)). Chỉ tài khoản ảo đang mở của người đăng nhập; tên file không có dữ liệu.

| File | Cột |
|---|---|
| `dau-tu-gia-lap-so-lenh-<ngày>.csv` | Ngày đặt, Giờ đặt, Phiên, Mã, Sàn, Chiều, Loại lệnh, Giá đặt (nghìn đồng), Khối lượng, Đã khớp, Trạng thái, Lý do, Lý do vào lệnh |
| `dau-tu-gia-lap-lenh-khop-<ngày>.csv` | Phiên, Giờ khớp, Mã, Chiều, Khối lượng, Giá khớp (nghìn đồng), Giá trị, Phí, Thuế (đồng), Về tài khoản |
| `dau-tu-gia-lap-thuong-vu-<ngày>.csv` | Mã, Trạng thái, Ngày mua, Giá mua, Khối lượng mua, Ngày bán gần nhất, Giá bán bình quân, Khối lượng đã bán, Số phiên giữ, Lý do mua, Lý do bán, Lãi lỗ đã chốt (đồng, %), Cao nhất và Thấp nhất khi giữ (%), Ghi chú |
| `dau-tu-gia-lap-tai-san-<ngày>.csv` (nút ở tab Tài sản) | Phiên, Tài sản ròng cuối phiên, Thay đổi (đồng), Thay đổi (%), Từ đầu kỳ (%), VN-Index từ đầu kỳ (%), Thấp hơn đỉnh (%) |

## Đo lường

Bảng `paper_events`: người dùng, ngày, loại sự kiện. Không lưu số tiền, mã hay khối lượng. Không dùng công cụ phân tích bên thứ ba.

| Chỉ số | Định nghĩa |
|---|---|
| Kích hoạt | Người dùng có lệnh khớp đầu tiên, tính trên số người mở trang |
| Hoạt động | Mở trang hoặc đặt lệnh trong 30 ngày |
| Quay lại | Hoạt động lại sau 7 ngày, 30 ngày kể từ lần đầu |
| Chuyển đổi | Bấm "Mở tài khoản tại …" ở màn hình Chuyển sang tài khoản thật và chuyển đổi được mạng tiếp thị liên kết hoặc đối tác xác nhận ([referral.md](referral.md), #87); bấm "Kết nối DNSE" và kết nối xong (#19) trong 30 ngày sau |

Trang quản trị (#42) hiện số tổng hợp theo tuần, chỉ admin.

- Ghi sự kiện: `open` khi mở tab Tổng quan (`GET /api/paper`), `order` khi đặt lệnh, `reset` khi đặt lại vốn; mỗi người một dòng mỗi ngày cho mỗi loại.
- Thẻ Đầu tư giả lập ở trang quản trị: 8 tuần gần nhất (tuần bắt đầu thứ Hai). Mới: mở trang lần đầu trong tuần. Kích hoạt: lệnh khớp đầu tiên trong tuần (ngày khớp đầu lấy từ `paper_fills`), cùng tỷ lệ chung trên số người đã mở trang. Hoạt động 30 ngày: mở trang hoặc đặt lệnh trong 30 ngày tới cuối tuần. Quay lại: trong nhóm người mới của tuần, số người còn hoạt động từ 7, 30 ngày sau ngày đầu, trên số người đã đủ ngày.
- Chơi thử (#88): số phiên chơi thử mở trong tuần và số phiên đã thành tài khoản ([trial.md](trial.md#đo-lường)).
- Chuyển đổi chưa đo, chờ #87 và nút Kết nối DNSE (#19).
- Code: `wyckoff/paper/metrics.py`, `paper` trong `/api/admin`.

## Hướng dẫn sử dụng

Thêm ngày 01/12/2026. Nút **Hướng dẫn** (icon CircleHelp) ngoài cùng bên phải thanh tab, thay nút Video hướng dẫn cũ; dưới `md` chỉ hiện icon. Bấm mở hộp hai cột `web/components/paper/PaperGuide.tsx`:

- Đầu hộp: icon `?`, "Hướng dẫn sử dụng", dòng phụ "Làm quen với nền tảng giao dịch chứng khoán giả lập", nút X.
- Cột trái 7 mục: Bắt đầu nhanh, Xem biểu đồ & Bước giá, Cách đặt lệnh Mua / Bán, Quản lý danh mục & Sức mua, Quy định & Phí giao dịch, Khóa học, Giải đấu (thêm 01/12/2026, [nội dung](contests.md#hướng-dẫn-sử-dụng)). Dưới `md` thành hàng chip cuộn ngang, chip đang chọn tự cuộn vào tầm nhìn.
- Cột phải: `MỤC n / 7`, tiêu đề, đoạn giới thiệu, các thẻ bước đánh số. Mục Khóa học có link sang `/khoa-hoc`, mục Giải đấu sang `/giai-dau`.
- Chân hộp: "Xem video hướng dẫn" (mở hộp video bên dưới), "Tiếp theo" (trừ mục cuối), nút chính "Bắt đầu giao dịch ngay" đóng hộp.
- Vốn, phí, thuế, T+2, giới hạn thanh khoản, số lệnh chờ, tham số Margin lấy từ `config` và `margin` của `GET /api/paper` (không chép tham số vào giao diện, `.claude/rules/money.md`); chưa tải thì `—`. Không ghi bảng bước giá, biên độ từng sàn: form đặt lệnh đã báo.
- **Tự mở lần đầu:** chưa có `has_seen_onboarding_guide` trong `localStorage` thì mở sau 500 ms khi vào trang (mọi tab của Đầu tư giả lập, cả phiên chơi thử). Đóng bằng cách nào (X, Esc, bấm ra ngoài, nút chính, chuyển sang video) cũng ghi `1`. Trình duyệt chặn `localStorage` thì không tự mở. URL có `?huong-dan=1` (trang Kích hoạt #98 chuyển tới sau khi tài khoản mới vào hệ thống) thì mở dù đã xem, tham số bị bỏ khỏi URL ngay (`GUIDE_PARAM`).

## Video hướng dẫn

> Từ 15/12/2026 phần dựng video Remotion chuyển sang repo [paper2pro-studio](https://github.com/trungvdn/paper2pro-studio). Đường dẫn `remotion/...` và các script `tts_series.py`, `record_paper_demo.py` nhắc dưới đây tính trong repo đó (bỏ tiền tố `remotion/`, script ở `pipeline/`). Riêng `seed_paper_demo.py` (ghi tài khoản thử vào Postgres) vẫn cần app nên nằm ở `scripts/seed_paper_demo.py` của repo này.

Hộp phát video (`GuideVideoDialog` ở `web/components/paper/GuideVideo.tsx`) mở từ nút "Xem video hướng dẫn" ở chân hộp [Hướng dẫn sử dụng](#hướng-dẫn-sử-dụng) (trước 01/12/2026 là nút riêng trên thanh tab):

- `GUIDE_VIDEO_URL` ở đầu file: link YouTube (`watch?v=`, `youtu.be/`, `shorts/`, `embed/`, đổi sang embed `youtube-nocookie.com` kèm `autoplay=1`) hoặc file video trực tiếp. Mặc định `/videos/huong-dan-dau-tu-gia-lap.mp4` trong `web/public/videos/`, thư mục này không commit (file khoảng 93 MB) nên bản build trên server không có: trước khi deploy thay bằng link YouTube, hoặc chép file vào image. Không tải được video thì khung hiện "Chưa tải được video hướng dẫn. Thử lại sau.".
- `GUIDE_CHAPTERS`: mốc bấm để tua (giây từ đầu video), hiện bằng `fmtClock`. Theo bản dựng ngày 02/12/2026: 0:17 Bảng giá, 1:30 Đặt lệnh Mua, 2:09 Dùng Margin, 2:29 Lệnh Bán & Quy tắc bán, 3:14 Sổ lệnh, 3:22 Tài sản & Lịch sử (video 3:57). Mốc là `startSec` của cảnh trong `remotion/public/action-timestamps.json`; đổi video thì sửa theo chương mới.
- Đóng bằng nút X, phím Esc hoặc bấm ra ngoài; hộp và khung video gỡ khỏi trang nên video dừng hẳn.

Video dựng bằng Remotion trong `remotion/` (composition `PaperTradingTutorial`, 1920x1080, 60 fps). Bản 02/12/2026 làm lại theo giao diện năm tab, 17 cảnh theo thứ tự tab: Giới thiệu (tab, hộp Hướng dẫn), Thẻ chỉ số, Bảng giá, Danh mục bảng giá, Sang Đặt lệnh (bấm ô giá), Tổng quan tài khoản (4 thẻ), Biểu đồ, Đặt lệnh Mua (ba mức giá, Sức mua, lý do vào lệnh, hộp xác nhận), Khớp lệnh & Thông tin, Giao dịch Margin (Tiền mặt / Margin, Rtt Cảnh báo), Danh mục & lệnh Bán, Quy tắc bán, Lệnh trong ngày (Sửa, Hủy, chi tiết khớp), Sổ lệnh, Tài sản, Lịch sử, Đặt lại vốn.

1. Lời đọc: `remotion/scripts/dau-tu-gia-lap/sceneN.txt` (chữ phụ đề), bảng phát âm `phat-am.txt`; `python scripts/tts_series.py --dir scripts/dau-tu-gia-lap --scenes scene1 ... scene17 --out-dir public/audio --lexicon scripts/dau-tu-gia-lap/phat-am.txt --candidates 3 --speed 1.05` tạo mọi cảnh trong một lần gọi Gemini TTS (giọng Zephyr) để cùng một chất giọng.
2. Dữ liệu thử: `python scripts/seed_paper_demo.py` (repo này) dựng tài khoản giả lập của `demo@example.test` trên Postgres máy phát triển (Margin ở vùng Cảnh báo, lệnh trong ngày, lịch sử, danh mục bảng giá "Ngân hàng"; ghi luôn đồng ý văn bản pháp lý bản mới). `--admin on|off` cấp tạm quyền admin để quay tab Khớp lệnh: admin phải bật hai lớp nên `--admin on` bật hai lớp bằng khóa TOTP mới, ghi vào khóa `paid.totp` của `output/ui-demo.json`; quay xong `--admin off`.
3. Quay: `python scripts/record_paper_demo.py --creds <file>` (Playwright, bắt đầu ở tab Bảng giá) ghi `public/raw-demo.webm` và `public/action-timestamps.json`. Thao tác bám theo từ trong lời đọc (`Recorder.cue` đọc `public/audio/sceneN.json`) nên đổi lời chỉ cần tạo lại giọng rồi quay lại. Cảnh Đặt lệnh Mua đặt lệnh thật trong tài khoản thử: chạy lại bước 2 trước mỗi lần quay. `--rehearse` chạy hết thao tác không chờ, không quay, để kiểm selector sau khi giao diện đổi. P/E, EPS, ngành là số minh họa thay trong trình duyệt lúc quay.
4. Dựng: `npm run render:dau-tu-gia-lap` ra `out/huong-dan-dau-tu-gia-lap.mp4` (máy ít RAM thêm `--concurrency=4`), chép sang `web/public/videos/`.

## Chơi thử

Người chưa có tài khoản dùng được Đầu tư giả lập qua trang Bắt đầu (`/bat-dau`), chỉ cần nhập tên, dữ liệu giữ tới 23:59 hôm đó; đăng ký thì lệnh đã đặt chuyển sang tài khoản (#88, [trial.md](trial.md)).

## Dữ liệu và quyền riêng tư

- Tài khoản ảo, lệnh, danh mục là dữ liệu riêng (`for_user`): không gửi LLM, không vào tin cảnh báo kèm số lượng hay giá.
- Bảng mới (migration trong module): `paper_accounts`, `paper_orders`, `paper_fills`, `paper_ledger`, `paper_rules`, `paper_rule_alerts` (quy tắc đã báo Telegram), `paper_rule_states` (trạng thái quy tắc lần chấm trước cho chuông, migration 10), `paper_targets` (tỷ trọng muốn giữ, migration 13), `paper_events`.
- Đặt lệnh, hủy lệnh là thao tác trong app, không ra ngoài; đặt lại vốn cần `{confirm: true}`.

## Bản quyền dữ liệu

Khóa market data `WYCKOFF_DNSE_MD_*` là của chủ hệ thống. Nến realtime (#70) chỉ cho admin vì cho người khác xem là phân phối lại ([broker-dnse.md](broker-dnse.md#nến-realtime-70)).

- Giai đoạn 1: server dùng nến phút để khớp sau phiên, không hiện nến phút hay bảng giá; người dùng chỉ thấy giá khớp của lệnh mình (giá đặt, giá mở cửa, giá đóng cửa, hoặc giá mở của một phút). Vẫn cần hỏi DNSE việc dùng dữ liệu theo cách này cho người dùng khác, gộp vào #48.
- Giai đoạn 2 (bảng giá, khớp từng tick, báo khớp tức thì) cần thỏa thuận phân phối dữ liệu với DNSE trước khi bật cho người ngoài. Từ 25/11/2026 dự án là MVP nội bộ (chỉ nhóm phát triển, [data-source.md](data-source.md#hướng-chọn-mvp-nội-bộ-rồi-hợp-tác-với-dnse)) nên khớp trong phiên chỉ bật ở máy, môi trường nội bộ.

## Đối chiếu độ đúng

Thêm ngày 09/12/2026 cho beta kín ([launch-roadmap.md](launch-roadmap.md) mục 1.3): sai lệch phải bằng 0 trên mẫu lệnh đối chiếu tay. Ba lớp, cùng một bộ quy tắc ở trên:

| Lớp | Là gì | Chạy |
|---|---|---|
| Bộ mẫu tính tay | `tests/data/paper_golden.json`: 13 lệnh (ba lệnh MTL thêm ngày 25/12/2026, S13 mua giá trần thêm ngày 28/12/2026; LO khớp giá đặt, khớp giá mở, chỉ chạm giá, trải nhiều nến vì thanh khoản 10%, ATO, ATC, khóa trần, T+2 qua cuối tuần), một vòng mua rồi bán đúng T+2, trần sàn 5 mức giá của 3 sàn, làm tròn phí thuế nửa đồng, T+2, phiên áp dụng của lệnh, tiền bù quyền. Mọi số `expect` do người soạn tính bằng tay theo tài liệu này, không lấy từ code | `pytest -q tests/test_paper_golden.py` |
| Bản tính độc lập | `wyckoff/paper/reference.py`: viết lại từ tài liệu bằng số nguyên đồng và `Fraction`, không gọi `matching.py`, `rules.py`, `calendar.py`. Test so ba bên: bộ mẫu, `PaperStore`, bản độc lập | cùng file test |
| Lệnh khớp thật | `scripts/paper_verify.py`: lấy lệnh đã chốt từ Postgres. Lệnh khớp sau phiên: tải lại nến phút DNSE (lưu ở `output/paper_verify/bars/` để chạy lại ra cùng kết quả), khớp lại bằng bản độc lập. Lệnh có khớp trong phiên (`live_until`): khớp lại theo từng lệnh khớp thật đã lưu ở `realtime_ticks`, chỉ khi `realtime_tick_coverage` cho thấy nghe liên tục từ lúc đặt tới `live_until`, phần sau đó do job khớp thì so với nến phút. So từng lần khớp (phút hoặc giây, giá, khối lượng), giá trị, phí, thuế, mốc T+2. Chỉ đọc; báo cáo CSV ở `output/paper_verify/` chỉ có mã lệnh, mã cổ phiếu và độ lệch, không có người dùng hay số dư. Có lệch thì thoát mã 1 | `python scripts/paper_verify.py --days 10` |

```bash
python scripts/paper_verify.py --days 10                       # trên VM (cần khóa WYCKOFF_DNSE_MD_*)
docker compose -f docker-compose.azure.yml exec -T api python scripts/paper_verify.py --days 10   # trên VM Azure: script có trong image, báo cáo ghi vào /data/output/paper_verify/ (volume `llm_output`); --days cần có số
python scripts/paper_verify.py --session 2026-12-09 --symbols HPG,FPT
python scripts/paper_verify.py --offline                       # chỉ dùng nến đã lưu
python scripts/paper_verify.py --no-live                       # bỏ lệnh có khớp trong phiên
```

Phạm vi và giới hạn:

- Bỏ lệnh đã sửa, đã hủy, hết hạn vì thiếu dữ liệu, hết hạn giữa chừng vì giải kết thúc hoặc rời giải; số lệnh bỏ và lý do in ở cuối. Lệnh khớp trong phiên còn bị bỏ khi luồng tick không nghe liên tục (`gap`) hoặc có lần khớp bù bằng nến phút lúc vào sổ trễ (`catch_up`): hai nhóm này không so được theo tick.
- Khớp trong phiên: các lần khớp cùng giây, cùng giá được gộp rồi so tổng (nhiều lệnh khớp thật tới trong một giây, cách chia nhỏ không đổi tiền; phí và thuế vẫn kiểm theo từng lần khớp đã lưu). Lệnh được chấp nhận vào sổ trễ tới 10 giây sau lúc đặt (`ENTRY_GRACE`); trễ hơn bị báo lệch. Quy tắc trần, sàn dùng giá thấp nhất, cao nhất của các lệnh khớp đã lưu, nên nếu đã lưu thiếu đầu ngày thì ca đó có thể báo lệch giả.
- Bản độc lập và `matching.py` cùng dựa vào một tài liệu: nếu tài liệu hiểu sai quy tắc sàn thật thì cả hai cùng sai. Bộ mẫu tính tay là chỗ để người đọc kiểm lại từng con số.
- Điều chỉnh quyền chỉ đối chiếu công thức tiền bù và một ca cổ tức tiền qua `apply_rights`. Việc phát hiện quyền từ giá `cache/` cần đối chiếu tay trên mã thật có sự kiện.

Kết quả:

| Ngày | Lệnh chạy | Kết quả |
|---|---|---|
| 09/12/2026 | `pytest -q tests/test_paper_golden.py` | 58 test đạt: bộ mẫu, `PaperStore` và bản độc lập cùng ra số của bộ mẫu, sai lệch 0 đồng |
| 09/12/2026 | `pytest -q tests/test_paper_golden.py` (phần khớp trong phiên) | 6 ca tính tay (chủ động rồi nằm chờ, chạm giá lấy 50%, phần lẻ cộng dồn, message lặp, lệnh khớp trước lúc đặt, trần không đối ứng) và 500 ngày ngẫu nhiên: `LiveMatcher` và bản độc lập ra cùng từng lần khớp |
| 09/12/2026 | `python scripts/paper_verify.py --offline --days 30` (database máy phát triển) | 18 lệnh khớp trong phiên đối chiếu được: **16 khớp tuyệt đối, 2 lệch**. Bỏ 33 lệnh `catch_up`, 5 `gap`, 56 không có lệnh khớp đã lưu, 15 không có nến phút. Hai lệch: (1) lệnh mua VCB 02/12/2026 khớp gấp ~2 lần lượng tính lại ở mọi lần khớp (1.500 so với 1.100 cổ phiếu): nghi hai tiến trình api cùng khớp một lệnh (mỗi tiến trình một sổ `LiveMatcher`); (2) lệnh bán MSN 27/11/2026 của một tài khoản có `available_at` là 27/11 13:00 thay vì 01/12 13:00, lệnh cùng giờ của tài khoản khác đúng. Chưa kết luận nguyên nhân, cần xem trên VM. Chưa đối chiếu lệnh thật với DNSE bằng nến phút: chạy không `--offline` trên VM rồi ghi vào bảng này |
| 28/12/2026 | `pytest -q tests/test_paper_golden.py` (quy tắc giá mở khi cả phút tốt hơn giá đặt) | S13 tính tay và 500 phiên ngẫu nhiên khớp sau phiên: `match_order` và bản độc lập ra cùng từng lần khớp, mọi giá khớp nằm trong khoảng thấp nhất – cao nhất của phút |

## Lệnh thị trường MTL

Thêm ngày 25/12/2026. MTL (lệnh thị trường giới hạn) thay lệnh MP trên HOSE từ khi sàn chuyển sang hệ thống KRX (05/05/2025); HNX cũng có. Bài 2.3 khóa Nhập môn và video còn ghi MP.

| Điểm | Quy tắc |
|---|---|
| Sàn, giờ nhận | HOSE 9:15–11:30 và 13:00–14:30, HNX 9:00–11:30 và 13:00–14:30 (`continuous_hours` ở `wyckoff/paper/calendar.py`). Ngoài giờ thì từ chối ở dòng kiểm tra `session` (Giờ nhận lệnh), không giữ lại cho phiên sau. UPCOM không có |
| Phong tỏa | Mua: giá trần × khối lượng + phí, như ATO, ATC. Khi đã có giá LO của phần còn lại thì tính lại theo giá đó, trả phần thừa |
| Khớp | Giá thị trường đầu tiên sau lúc đặt: giá mở của nến phút đầu tiên được xét, hoặc lệnh khớp thật đầu tiên khi khớp trong phiên. Giới hạn thanh khoản 10% như lệnh khác |
| Phần chưa khớp | Thành lệnh LO ở giá đó cộng (mua) hoặc trừ (bán) một bước giá, không vượt trần, sàn (`market_limit` ở `wyckoff/paper/rules.py`), rồi chờ tới hết phiên |
| Trần, sàn không còn đối ứng | Chưa khớp và chưa có giá, chờ tới khi giá rời trần (mua) hoặc sàn (bán) |
| Sửa, hủy | Không sửa được, hủy rồi đặt lại |

- **Giá LO sau khi chuyển** lưu ở `paper_orders.limit_price` (migration 14), ghi cùng lần khớp đầu và chỉ một lần, cả khi lệnh khớp thật đầu tiên chưa đủ một lô. Server khởi động lại giữa phiên, phần bù bằng nến phút và job sau phiên đều dùng tiếp giá này; lần khớp xấu hơn giá này không được ghi (`PaperStore.apply_live`), nên không bao giờ trả quá số tiền đang phong tỏa. `price` vẫn trống nên sổ lệnh biết lệnh đặt là MTL.
- **Giải nhóm có giới hạn tỷ trọng một mã:** lệnh mua MTL tính theo giá trần ([private-league.md](private-league.md)).
- **Khác sàn thật:** sàn khớp MTL lần lượt qua các mức giá đối ứng trong sổ lệnh rồi mới chuyển phần còn lại; ở đây chỉ có giá khớp thật nên lấy một giá đầu tiên. Lệnh không có đối ứng thì sàn hủy ngay, ở đây lệnh chờ.
- **Lệnh đặt trong phút cuối trước 14:30** mà khớp sau phiên thì nến đầu tiên được xét có thể là nến ATC, nên khớp ở giá ATC.
- **Giao diện:** nút MTL giữa LO và ATO. Ô Giá khóa, hiện "Thị trường"; Giá trị lệnh ghi "theo giá trần" (mua) hoặc "theo tham chiếu" (bán). Ngoài giờ nhận lệnh, chân phiếu báo giờ nhận (`kind_issue` của `/api/paper/quote`, hỏi lại mỗi 20 giây), nút Đặt lệnh vẫn bấm được vì server kiểm tra lại theo giờ thật. Sổ lệnh hiện MTL ở cột Giá đặt tới khi có giá LO, sau đó hiện giá này kèm dòng "chờ như LO".
- **Đối chiếu:** ba lệnh S10–S12, ba ca trong phiên L07–L09 của bộ mẫu tính tay, 500 ngày ngẫu nhiên có một phần ba là MTL; `scripts/paper_verify.py` so cả giá LO đã lưu ([Đối chiếu độ đúng](#đối-chiếu-độ-đúng)).

Quy định đã đối chiếu ngày 25/12/2026 qua [FAQ KRX của DNSE](https://hdsd.dnse.com.vn/master/nhung-thay-doi-quan-trong-cua-he-thong-krx/faq-krx-thi-truong-co-so), [Thư viện pháp luật (Quy chế giao dịch HOSE, QĐ 352/QĐ-SGDHCM năm 2021)](https://thuvienphapluat.vn/phap-luat/trong-thoi-gian-nghi-giua-cac-phien-giao-dich-chung-khoan-tai-san-hose-thi-thanh-vien-khong-duoc-ph-795137-130736.html) và [Quy định giao dịch tại HOSE (Funan)](https://www.funan.com.vn/vi/page/quy-dinh-giao-dich-tai-hose.7760); chưa đọc văn bản gốc của quy chế.

## Khớp trong phiên

Giai đoạn 2, thêm ngày 25/11/2026. Bật bằng `WYCKOFF_PAPER_LIVE=1`, cần thêm `WYCKOFF_REALTIME=1` và khóa
`WYCKOFF_DNSE_MD_*` (dùng chung kết nối WebSocket với nến realtime #70). Tắt thì mọi lệnh khớp sau phiên như giai đoạn 1.

- **Phạm vi:** lệnh LO, MTL của tài khoản đã đăng ký, cả tài khoản giải. ATO, ATC, phiên chơi thử (#88) vẫn khớp sau
  phiên.
- **Nguồn:** `RealtimeHub` đăng ký kênh `tick_extra.G1` cho mã có lệnh chờ (`match_symbols`), như mã đang mở Bước giá.
  Mỗi lệnh khớp thật (giá `P`, khối lượng `V` cổ phiếu) gửi tới `PaperLive.on_trade`. Message lặp lại (tổng khối lượng
  trong ngày không tăng) bị bỏ.
- **Luật khớp** (`LiveMatcher` trong `wyckoff/paper/live.py`), chỉ xét lệnh khớp từ lúc lệnh vào sổ, không look-ahead:

  | Lệnh | Quy tắc |
  |---|---|
  | LO mua, còn chủ động (mọi lệnh khớp từ lúc đặt đều có `P` ≤ giá đặt) | Khớp ở `P` |
  | LO mua, đã nằm chờ (đã gặp `P` > giá đặt) | `P` < giá đặt: khớp ở giá đặt; `P` bằng giá đặt: chỉ khớp một phần |
  | LO bán | Đối xứng |
  | MTL | Lệnh khớp thật đầu tiên sau lúc vào sổ đặt giá LO cách `P` một bước giá, từ đó theo ba dòng trên ([chi tiết](#lệnh-thị-trường-mtl)) |

- **Thanh khoản:** mỗi lệnh khớp thật cộng `liquidity_pct`% (10%) của `V` vào hạn mức của lệnh giả lập, chạm đúng giá
  đặt thì nhân `touch_fraction` (0,5); hạn mức đủ lô 100 thì khớp. Lệnh khớp nhỏ được cộng dồn qua nhiều lần.
- **Trần, sàn không còn đối ứng:** lệnh mua không khớp ở giá trần khi giá thấp nhất trong ngày cũng là giá trần (chỉ
  khớp ở trần từ đầu phiên); đối xứng với giá sàn cho lệnh bán. Giai đoạn 1 xét cả phiên; trong phiên chỉ biết tới lúc đó.
- **Ghi sổ:** mỗi lần khớp ghi ngay vào `paper_fills` và sổ cái (`PaperStore.apply_live`, dưới khóa tài khoản), đủ khối
  lượng thì lệnh `filled`. Cột `paper_orders.live_until` (migration 6) là mốc cuối luồng tick đã xét lệnh liên tục,
  ghi lúc khớp và 15 giây một lần.
- **Hủy, sửa:** lệnh đang khớp trực tiếp thì phần đã khớp tới lúc hủy đã biết, nên hủy hay sửa đóng lệnh cũ ngay (mở
  phong tỏa ngay), không chờ job sau phiên.
- **Phần hở:** lệnh vào sổ trễ (mã vừa đăng ký, mất kết nối, server khởi động lại) thì phần từ `live_until` (hoặc lúc
  đặt) tới lúc luồng bắt đầu nghe được bù bằng nến 1 phút như giai đoạn 1, chỉ nến trọn phút; rồi khớp tiếp theo tick.
  Phút đang dở lúc luồng bắt đầu nghe bị bỏ qua.
- **Job sau phiên** vẫn chạy (lịch 15:10, 16:40): lệnh có `live_until` chỉ được khớp bằng nến phút từ phút sau mốc đó,
  như lệnh đã nằm chờ (nến đầu có giá đi qua giá đặt thì khớp ở giá đặt, cả phút tốt hơn giá đặt thì ở giá mở); không khớp hai lần cùng một đoạn.
- **Giao diện:** `/api/paper` có `live_matching`. Khi bật và còn lệnh chờ, trang Tổng quan hỏi lại mỗi 3 giây lúc tab đang
  hiện; lệnh khớp thêm thì hiện một dòng "Lệnh #… khớp thêm … cổ phiếu" và vẽ lại dấu khớp trên biểu đồ.
- **Giá danh mục trực tiếp:** khi bật, `/api/paper` báo cho `PaperLive.watch` các mã đang giữ và mã có lệnh khớp hôm nay;
  mỗi vòng 5 giây hub nghe nến của các mã đó tới 60 giây sau lần mở trang cuối. Giá trị cổ phiếu, tổng tài sản, lãi lỗ
  tính theo giá khớp gần nhất hôm nay (`price`, `price_source: "live"`, `price_at`); chưa có giá khớp hoặc giá tham chiếu
  lệch giá đóng cửa trong `cache/` (chờ điều chỉnh quyền) thì vẫn theo giá đóng cửa. Lãi lỗ trong phiên
  (`day_pnl_vnd`, từng mã và cả danh mục) = giá trị bây giờ − số cổ phiếu đầu phiên × giá tham chiếu − tiền mua hôm nay
  (gồm phí) + tiền bán hôm nay (sau phí, thuế); tổng là `null` khi một mã thiếu giá trực tiếp. Có cổ phiếu thì trang
  hỏi lại mỗi 3 giây khi `live_prices` (trong phiên), 60 giây khi ngoài phiên. Chỉ để hiển thị: xếp hạng giải, job sau
  phiên, quy tắc bán vẫn dùng giá đóng cửa; tài khoản giải đã kết thúc và phiên chơi thử không dùng giá trực tiếp.
- **Giới hạn:** vòng khớp chạy trong tiến trình api (lifespan của FastAPI), nên api phải chạy một tiến trình. Postgres là
  nguồn gốc; sổ trong RAM nạp lại 5 giây một lần và ngay khi đặt, hủy, sửa lệnh.

Test `tests/test_paper_live.py` (tick giả, nến phút giả, không gọi mạng).


### Chốt một người khớp

Mỗi tiến trình api có sổ `LiveMatcher` riêng, nên hai tiến trình cùng bật `WYCKOFF_PAPER_LIVE=1` sẽ khớp một lệnh hai lần. `LeaderLock` (`wyckoff/paper/live.py`) chốt việc này: khóa advisory theo phiên của Postgres (`pg_try_advisory_lock`) trên một kết nối riêng ngoài pool. Chỉ tiến trình giữ khóa chạy vòng khớp; tiến trình khác bỏ sổ lệnh và chờ. Tiến trình giữ khóa chết hoặc mất kết nối thì Postgres nhả khóa, tiến trình khác nhận ở vòng sau (tối đa 5 giây). Mỗi vòng kiểm tra kết nối còn sống nên tiến trình mất khóa không khớp tiếp.

## Giai đoạn 3

- **Giai đoạn 3:** Redis Streams giữa bộ thu dữ liệu và bộ khớp khi API chạy nhiều tiến trình; dịch vụ WebSocket riêng. Kafka không cần ở quy mô này. Từ 25/12/2026 nằm trong dòng #81 của roadmap.

## Điện thoại và iPad

Rà lại sáu tab ngày 31/12/2026 ở khổ 360 tới 1366px, màn cảm ứng. Quy tắc giữ khi sửa tiếp:

- **Ô nhập đủ 16px trên màn cảm ứng:** nhỏ hơn thì Safari iPhone, iPad tự phóng to trang khi chạm. Đặt một chỗ ở `globals.css` theo `[data-touch-fields]` (`PaperFrame`, hộp quy tắc bán, ngăn chi tiết); hộp mới gắn qua `createPortal` thì thêm thuộc tính này.
- **Nút thao tác và lãi lỗ không nằm ngoài tầm nhìn:** bảng Chờ khớp, Đã khớp hôm nay ở Đặt lệnh thành thẻ trên điện thoại; Lịch sử ẩn cột Lý do mua dưới 1280px để cột Lãi lỗ luôn hiện (lý do vẫn có ở ngăn chi tiết), Lệnh đã khớp dưới 1024px và Sổ cái tiền dưới 768px là thẻ.
- **Thẻ chỉ số:** nhãn Chưa cập nhật, Phiên trước, Đóng cửa ở góc biểu đồ, không ở hàng số mã tăng giảm.
- **Lịch lãi lỗ từng phiên:** mỗi khung đúng 8 tuần (điện thoại) hoặc 14 tuần, cuộn dừng ở đầu cột nên không mất dấu của số.

Test `tests_ui/test_paper_touch_ui.py`.

## Các bước

| Bước | Nội dung |
|---|---|
| 1. Tài liệu | File này, dòng #85 trong roadmap. Ngày 22/11/2026 |
| 2. Lõi tính | `wyckoff/paper/rules.py` (kiểm tra lệnh, phiên áp dụng), `wyckoff/paper/matching.py` (khớp theo nến phút, thanh khoản), `wyckoff/paper/calendar.py` (ngày giao dịch, T+2, `config/holidays.yaml`). Hàm thuần, test không gọi mạng, có test lệnh không khớp nhờ giá trước lúc đặt. Xong ngày 24/11/2026: thêm `wyckoff/paper/settings.py` (`config/paper.yaml`, khóa sai thì báo lỗi), phiên áp dụng nằm ở `calendar.session_for`, `tests/test_paper.py` |
| 3. Sổ cái | `wyckoff/paper/store.py`: migration, `PaperStore.for_user` (đặt, hủy, khớp, hết hạn, đặt lại vốn, số dư), test Postgres: tổng sổ cái khớp số dư, phong tỏa mở đúng. Xong ngày 24/11/2026: bỏ bảng `paper_lots` (vị thế tính từ `paper_fills`), đặt lại vốn đóng tài khoản cũ và mở tài khoản mới, giữ lịch sử; `tests/test_paper_store.py` |
| 4. Job khớp | `scripts/paper_match.py [--dry-run] [--date]`: tải nến phút DNSE, khớp, hết hạn lệnh; lịch Task Scheduler trên máy và `wyckoff-paper.timer` trên VM ([release.md](release.md)). Xong ngày 24/11/2026: [Job khớp sau phiên](#job-khớp-sau-phiên), `tests/test_paper_job.py` (nến DNSE giả, không gọi mạng) |
| 5. API và giao diện | `/api/paper*`, menu mới, bỏ trang Giả lập mua bán cũ khỏi Danh mục, tab Tổng quan, Sổ lệnh, Lịch sử; form lệnh dùng lại `OrderTicket.tsx`; biểu đồ `PaperChart` ([Biểu đồ cổ phiếu](#biểu-đồ-cổ-phiếu)); [handoff-dashboard.md](handoff-dashboard.md), test giao diện `tests_ui/`. Xong ngày 24/11/2026: route ở `wyckoff/web/paper_routes.py`, giá tham chiếu và sàn ở `wyckoff/paper/quotes.py` ([Giá tham chiếu](#giá-tham-chiếu-và-sàn-của-mã)), `components/paper/` (form `PaperTicket` dùng lại ô nhập, cách đọc giá, hộp thoại của `OrderTicket.tsx`, không dùng cả form vì form đó gắn với OTP, gói vay DNSE); `tests/test_paper_api.py`, `tests_ui/test_paper_ui.py` thay `test_forward_ui.py`; `scripts/seed_demo.py` đặt lại tài khoản ảo của tài khoản thử |
| 6. Quy tắc bán, CSV, đo lường | `paper_rules`, nhãn Chốt lãi / Chốt lỗ, cảnh báo; xuất CSV (`export_csv.py`); `paper_events` và số tổng hợp ở trang quản trị. Xong ngày 24/11/2026: [Quy tắc bán](#quy-tắc-bán), [Xuất CSV](#xuất-csv), [Đo lường](#đo-lường); bảng `paper_rule_alerts` để báo một lần mỗi lần nắm giữ; chuyển đổi chưa đo; `tests/test_paper_rules.py`, test giao diện thêm, xóa quy tắc ở form Bán, thiết lập sẵn quy tắc ở hộp xác nhận Mua |

Mỗi bước một PR. Liên quan nhưng khác: #9 Mô phỏng chiến lược là backtest một chiến lược trên dữ liệu lịch sử, không phải tài khoản người dùng tự đặt lệnh.

## Quyết định

Người dùng chốt ngày 22/11/2026:

| Câu hỏi | Quyết định |
|---|---|
| Trang Giả lập mua bán cũ (#60) | Bỏ khỏi giao diện, dữ liệu giữ trong database. Lúc đầu chốt đổi tên thành tab Vị thế nhập tay, bỏ cùng ngày sau khi xem lại mockup |
| Cách khớp ở giai đoạn 1 | Tạm thời sau phiên theo nến 1 phút; khớp trong phiên chờ thỏa thuận dữ liệu với DNSE |
| Vốn, phí, thuế, thanh khoản | 100.000.000 đồng (sửa ngày 22/11/2026, trước là 500.000.000 đồng); phí 0,15% mỗi chiều; thuế bán 0,1%; khớp tối đa 10% khối lượng mỗi phút |
| Lô lẻ, lệnh điều kiện | Chưa làm |
| Lệnh thị trường | Lúc đầu chưa làm. Ngày 25/12/2026 duyệt làm MTL cho HOSE, HNX; MOK, MAK, PLO của HNX chưa làm (từ 28/12/2026 cổ phiếu HNX ở HOSE nên không cần nữa) |
| Tiền bán | Tạm thời chờ T+2 như đặc tả, chưa cho mua ngay bằng tiền bán |
| Phân quyền | Mọi người dùng, không phân gói |
| Biểu đồ | TradingView Lightweight Charts; đổi sang Advanced Charts khi được cấp phép |
