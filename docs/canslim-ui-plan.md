# CANSLIM: kế hoạch đưa mockup V12 vào sản phẩm (#115)

Lập ngày 31/12/2026. **Trạng thái: chờ duyệt, chưa có code.** Mỗi task cần người dùng duyệt trước khi làm.

- Mockup: `C:/Users/Admin/Documents/ChatGPT/Wyckoff Agent/v12/canslim-v12.html`; mã nguồn tách file nằm cùng thư mục (`components/`, `lib/`, `logic.py`, `presentation.py`).
- Cơ sở của phương pháp, số đo dữ liệu và nguồn ngưỡng: [canslim.md](canslim.md). Khi hai file khác nhau, file này thay các mục Điểm, trọng số RS, Kiến trúc và Giai đoạn 0–2, 5 của file đó.
- Ngoài phạm vi: Lọc cổ phiếu theo CANSLIM, nền giá Cup with Handle, kiểm thử lịch sử (giai đoạn 3, 4, 6 của [canslim.md](canslim.md#giai-đoạn)).

## Tiến độ

Ký hiệu: ☐ chưa làm, ◐ đang làm, ☑ xong. Xong task nào thì ghi ngày và link PR.

| | Task | Ưu tiên | Cỡ | Phụ thuộc | Xong ngày, PR |
|---|---|---|---|---|---|
| | **Phase 0. Dữ liệu** | | | | |
| ☐ | 0.1 Ghi ngày đầu tiên thấy mỗi kỳ báo cáo | P0 | S | – | |
| ☐ | 0.2 Tải báo cáo tài chính, bù khối ngoại, đo độ phủ | P0 | S | 0.1, khóa FHSC của người dùng | |
| | **Phase 1. Engine và API** | | | | |
| ☐ | 1.1 Quy tắc, cấu hình, cách tính điểm | P0 | S | – | |
| ☐ | 1.2 Chữ N, S, L, M và xếp hạng RS | P0 | M | 1.1 | |
| ☐ | 1.3 Chữ C, A, I | P0 | M | 0.1, 1.1 | |
| ☐ | 1.4 Dữ liệu DEMO và API ảnh chụp | P0 | M | 1.2, 1.3 | |
| | **Phase 2. Trang chính** | | | | |
| ☐ | 2.1 Đường dẫn, khung trang, thanh mã | P0 | M | 1.4 | |
| ☐ | 2.2 Chế độ Bảng (mặc định) | P0 | M | 2.1 | |
| ☐ | 2.3 Chế độ 7 thẻ | P0 | M | 2.2 | |
| ☐ | 2.4 Khối điểm, VN-Index, dải động lực | P0 | M | 2.1 | |
| ☐ | 2.5 Chi tiết tiêu chí, nguồn dữ liệu, phương pháp | P0 | M | 2.2 | |
| ☐ | 2.6 Ngày đánh giá, URL, điện thoại, phím tắt; mở menu | P0 | M | 2.2–2.5 | |
| | **Phase 3. Lịch sử và so sánh** | | | | |
| ☐ | 3.1 API lịch sử | P1 | S | 1.4 | |
| ☐ | 3.2 Hộp Lịch sử đánh giá | P1 | L | 2.6, 3.1 | |
| ☐ | 3.3 So sánh mã (API và hộp thoại) | P1 | M | 2.6 | |
| | **Phase 4. Mô phỏng và Wyckoff** | | | | |
| ☐ | 4.1 Mô phỏng điểm | P1 | M | 2.6 | |
| ☐ | 4.2 API Wyckoff × CANSLIM | P2 | S | 3.1 | |
| ☐ | 4.3 Hộp Wyckoff × CANSLIM | P2 | L | 2.6, 4.2 | |
| | **Phase 5. Trợ lý** | | | | |
| ☐ | 5.1 Tra cứu theo quy tắc | P2 | M | 3.1, 2.6 | |
| ☐ | 5.2 Hỏi AI qua `/api/ask` | P2 | M | 1.4, 5.1 | |

P0: đủ để mở trang cho người dùng. Mốc dùng được đầu tiên là hết Phase 2.

Mỗi task là một PR vào `main`, bắt đầu từ `main` mới nhất sau khi PR trước đã merge, không chồng nhánh. Tên nhánh: `feat/115-canslim-<mô-tả>`. Trang có thể vào `main` khi chưa đủ vì menu chỉ mở ở 2.6.

## Hiện trạng

Đo ngày 31/12/2026 trên máy phát triển, chỉ đọc. Chưa kiểm tra VM.

| Mục | Kết quả | Ảnh hưởng |
|---|---|---|
| Báo cáo tài chính trong Postgres | 0 mã; `.env` không có `FHSC_API_KEY` | C, A là "Thiếu dữ liệu" tới khi xong 0.2 |
| Khối ngoại | 12 phiên (10/12–25/12/2026) | I là "Thiếu dữ liệu" tới khi đủ 60 phiên |
| Tiêu chí chấm được với mã thật | 4/7 (N, S, L, M) | Dưới 5 nên trang hiện "Độ phủ dữ liệu" thay điểm, đúng như mockup với VNM |
| RS toàn thị trường | Đọc 407 mã mất 1,67 giây, xếp hạng 0,05 giây; 377 mã đủ 250 phiên | Tính trên server và đệm theo thời điểm sửa file, không cần chờ lượt quét |
| Phân tích Wyckoff một mã | 0,31 giây; `result.phases.series` có pha, vùng, lý do từng phiên | Không cần chạy lại engine cho từng phiên như `enrich.py` của mockup |
| Mã DEMO | 212 phiên, 02/01–24/10/2023; báo cáo tới Q3/2026 | Không đủ 250 phiên cho N, L và lệch kỳ báo cáo: cần chuỗi DEMO riêng (1.4) |
| Quyền xem | `WYCKOFF_ANALYSIS_DEMO_ONLY` mặc định bật | Khi cờ này bật, người dùng thường chỉ mở được DEMO; mã thật chỉ admin |

## Đối chiếu mockup với hệ thống

| Phần của mockup | Dùng lại | Còn thiếu |
|---|---|---|
| Thanh trên cùng (logo, tab, Tìm mã, đổi sáng tối) | Menu chung, tìm nhanh, cài đặt giao diện (#73) | Không dựng lại; Lịch sử, Phương pháp, So sánh mã, Tùy chỉnh chuyển vào thanh mã |
| Mã, giá, thay đổi | `/api/stocks/{mã}/summary`, `StockHeader`, `SectionSwitch`, `WatchToggle` | Bộ chuyển ba mục Cơ bản, Wyckoff, CANSLIM |
| Quy tắc bảy chữ (`logic.py`) | – | Chuyển vào `wyckoff/canslim/`, ngưỡng ra YAML |
| C, A | `financial_items`, `_Book`, `_health` (ROE) ở `wyckoff/financials.py` | Lợi nhuận cổ đông mẹ so cùng kỳ, 3 năm tăng trưởng, ngày bắt đầu biết số liệu |
| N, S | `load_cache`, `drop_incomplete_today` | Công thức đỉnh 250 phiên, khối lượng phiên tăng |
| L | `load_panel` ở `wyckoff/market_breadth.py` (chỉ đọc 280 dòng cuối) | Tham số số dòng, hàm xếp hạng; cần khoảng 570 dòng cho 320 phiên lịch sử |
| I | `foreign_days`, `ForeignStore` | Truy vấn theo khoảng ngày kết thúc ở phiên bất kỳ |
| M | `load_index`, `distribution_days` | Trạng thái ba mức theo từng phiên |
| Bảng, 7 thẻ, bộ lọc, chọn cột | `Seg`, `Skeleton`, `ScrollEdges`, `lib/format.ts` | Toàn bộ component |
| Ngăn chi tiết, hộp thoại | `ProDialog` (Esc, trả focus, tấm trượt trên điện thoại) | Kiểu ngăn bên phải; tách khỏi `Pro.module.css` để hai trang dùng chung |
| Biểu đồ VN-Index, biểu đồ nhỏ | SVG của mockup | Chuyển sang TypeScript của dự án, bỏ màu viết cứng |
| Lịch sử, so sánh, mô phỏng | `lib/csv.ts` cho xuất CSV | API và component |
| Biểu đồ nến Wyckoff | `chartEngine.ts`, `lightweight-charts`, nhật ký pha và sự kiện | Hàng RS và bảy dải trạng thái cùng con trỏ |
| Trợ lý | `/api/ask`, `useAsk`, `validate.py`, hạn mức theo gói | Payload CANSLIM, tra cứu theo quy tắc |
| Bản lưu SQLite, 5 mã cố định | – | Không dùng: thay bằng `cache/`, Postgres, mọi mã trong hệ thống |

### Chỗ cố ý khác mockup

1. **Tên và màu.** Mockup ghi "Wyckoff Agent"; trang dùng nhận diện Paper2Pro và menu chung. Màu tím nhấn (`#b3a0ff` tối, `#6142b3` sáng) thành token `--color-canslim*` khai báo đủ hai bộ màu; các màu còn lại dùng token sẵn có.
2. **Bỏ "Kiểm thử UX" và "Hiệu năng phiên này".** Đây là công cụ thử mockup, đáp án viết cứng theo ngày 30/12/2026.
3. **Bỏ dấu ◆ "Dẫn nhóm" ở So sánh mã.** Dự án không xếp hạng mã tốt nhất. Giá trị, trạng thái và chênh lệch với mã chuẩn vẫn đủ.
4. **Màu MA20, MA50 thống nhất.** Mockup vẽ MA20 lam, MA50 vàng ở biểu đồ chính nhưng thẻ M lại ngược. Dùng một quy ước: MA20 lam, MA50 vàng.
5. **Chữ A ghi rõ số đang hiện là ROE.** Hàng "Lợi nhuận năm" của mockup hiện 19,2% mà không nói là ROE.
6. **Sàn lấy từ `config/symbols.csv`,** mockup viết cứng HOSE.

## Cần người dùng quyết định

Nếu duyệt mà không ghi thêm thì làm theo cột Đề xuất.

| # | Câu hỏi | Đề xuất | Lý do |
|---|---|---|---|
| Q1 | Số chính là điểm 0–100 hay số tiêu chí đạt? | Điểm 0–100 như mockup, chỉ khi có từ 5 tiêu chí; kèm "mức khớp tiêu chí, không phải xác suất tăng giá" | Mockup V12 là bản mới nhất; thay đề xuất cũ ở canslim.md |
| Q2 | Trọng số RS: 63/126/250 phiên 40/30/30 (mockup) hay 3/6/9/12 tháng 40/20/20/20 (canslim.md)? | Theo mockup | Phiên 31/12/2026, 377 mã: lệch trung bình 1,8 bậc, tối đa 13,8; mỗi cách có 78 mã từ 80, trùng 75. Cùng ba kỳ với phần so VN-Index |
| Q3 | Lịch sử C, A khi nguồn không có ngày công bố? | Chỉ dùng số liệu từ ngày hệ thống thấy lần đầu; trước đó là "Thiếu dữ liệu" | Dùng ngày cuối quý là look-ahead. Lịch sử C, A sẽ bắt đầu từ ngày deploy 0.1 |
| Q4 | Có bỏ các phần 2, 3 ở mục trên không? | Bỏ | Nêu ở trên |
| Q5 | Gói dịch vụ | Tính chung `analysis_max`; mỗi mã trong So sánh là một mã | Theo cách `/api/analysis` đang làm; gói Miễn phí có 5 mã mỗi ngày |

**Việc chỉ người dùng làm được:** thêm `FHSC_API_KEY` vào `.env` trên máy và Key Vault. Phase 1, 2 vẫn làm được khi chưa có khóa; chỉ là mã thật dừng ở 4/7.

## Kiến trúc

```
cache/*.csv ── N, S, L ─┐
VNINDEX ────── M ───────┤
financial_items ─ C, A ─┼─> wyckoff/canslim/ ──> /api/.../canslim ──> web/components/canslim/
foreign_days ─── I ─────┘        │
                                 └─ config/canslim.yaml (ngưỡng, phiên bản)
```

- `wyckoff/canslim/` tách riêng như `wyckoff/ltsr/`, ngoài `scanner._ENGINE_FILES`: `engine_id`, pha, sự kiện, backtest Wyckoff không đổi.
- Server tính mọi con số, trạng thái, câu căn cứ. Trình duyệt chỉ định dạng, lọc và sắp xếp. Ngoại lệ duy nhất là Mô phỏng (4.1): chạy lại đúng cây quy tắc do API gửi, đối chiếu bằng fixture chung với Python.
- Không lưu bản chụp vào database. Kết quả là hàm tất định của dữ liệu và `config/canslim.yaml`; phiên bản quy tắc trả kèm mọi phản hồi.

| API | Trả về | Task |
|---|---|---|
| `GET /api/stocks/{mã}/canslim?ngay=&goc=` | Bảy tiêu chí của phiên đánh giá và kỳ gốc, điểm, độ phủ, chuỗi cho biểu đồ nhỏ, VN-Index 250 phiên, quy tắc, nguồn | 1.4 |
| `GET /api/stocks/{mã}/canslim/history?months=` | Mỗi phiên: giá đóng, RS, bảy trạng thái, bảy giá trị, điểm | 3.1 |
| `GET /api/canslim/compare?ma=A,B&ngay=&goc=` | 2–5 mã cùng phiên | 3.3 |
| `GET /api/stocks/{mã}/canslim/structure?ngay=` | Nến, dải pha, sự kiện có ngày xuất hiện và ngày xác nhận | 4.2 |

`/canslim` cần dưới 100 KB. Mockup gửi khoảng 890 KB mỗi mã vì gộp cả lịch sử vào một file.

## Chi tiết task

Điều kiện chung của mọi task:

- File test của vùng đang sửa xanh; sửa `web/` thì thêm `npm run typecheck`, `lint`, `test:unit`. `scripts/check.py` chỉ chạy khi người dùng yêu cầu.
- Task có giao diện: đủ ba trạng thái tải, trống, lỗi; bộ màu Tối và Sáng; 1440×900 và 390×844 không cuộn ngang trang; số `tabular-nums`; `ui-ux-reviewer` đạt.
- Task có API hoặc database: `security-reviewer` đạt. Task có tính toán theo phiên: `engine-reviewer` đạt.
- Không khuyến nghị mua bán. Cập nhật bảng Tiến độ trong cùng PR.

### Phase 0. Dữ liệu

**0.1 Ghi ngày đầu tiên thấy mỗi kỳ báo cáo**
- Làm: bảng `financial_periods` (mã, kỳ, `first_seen`), ghi trong cùng giao dịch của `FinancialStore.replace`, không đổi `first_seen` khi tải lại. Kỳ đã có sẵn trước migration nhận `fetched_at` của báo cáo.
- File: `wyckoff/financials.py`, `tests/test_financials.py`, `docs/financials.md`.
- Nghiệm thu: tải lần hai không đổi `first_seen`; kỳ mới nhận ngày tải; migration chạy lại không lỗi; manifest schema xanh.
- Nên làm sớm: hiện `replace` ghi đè nên mỗi ngày chậm là mất một ngày lịch sử của C, A.

**0.2 Tải báo cáo, bù khối ngoại, đo độ phủ**
- Làm: thử 5 mã HPG, FPT, MWG, VCB, SSI bằng `sync_financials.py`; xem mã dòng của mẫu biểu ngân hàng, chứng khoán; tải đủ; chạy `sync_foreign.py --backfill` (khoảng 10 phiên mỗi lượt vì DNSE giới hạn).
- File: [canslim.md](canslim.md) (bảng độ phủ); chỉ sửa script nếu phát hiện lỗi.
- Nghiệm thu: bảng số mã chấm được C, A, I theo mẫu biểu; chốt cách tính cho ngân hàng, chứng khoán, hoặc ghi rõ là "Thiếu dữ liệu" kèm lý do.

### Phase 1. Engine và API

**1.1 Quy tắc, cấu hình, cách tính điểm**
- Làm: `CanslimConfig` (khóa sai thì báo lỗi lúc khởi động), cây quy tắc dạng dữ liệu như `RULE_MAP`, `classify`, `score` (Đạt 1, Cân nhắc 0,5, Chưa đạt 0; tổng cần từ 5 tiêu chí, điểm cổ phiếu cần đủ C–I; làm tròn nửa lên).
- File mới: `wyckoff/canslim/{__init__,config,rules}.py`, `config/canslim.yaml`, `tests/test_canslim_rules.py`.
- Nghiệm thu: test từng ngưỡng ở đúng mốc, sát trên, sát dưới; thiếu đầu vào thì ra "Thiếu dữ liệu", không ra Chưa đạt; DEMO của mockup ngày 30/12/2026 ra 64 và 75.

**1.2 Chữ N, S, L, M và xếp hạng RS**
- Làm: tính cả chuỗi phiên một lần bằng pandas; RS xếp phần trăm trên mọi cổ phiếu trong `cache/`; `load_panel` thêm tham số số dòng, mặc định giữ 280; đệm theo dấu file.
- File: mới `wyckoff/canslim/{prices,rs,market}.py`, `tests/test_canslim_prices.py`; sửa `wyckoff/market_breadth.py`.
- Nghiệm thu: cắt dữ liệu tới phiên `i` cho đúng kết quả tại `i`; mã dưới 250 phiên, khối lượng 0, thiếu VN-Index đều ra "Thiếu dữ liệu"; phiên đồng bộ dở bị bỏ; trạng thái khớp file JSON của mockup ở 5 mã × 320 phiên (lệch do giá điều chỉnh lại phải giải thích được); `test_market_breadth.py` vẫn xanh.

**1.3 Chữ C, A, I**
- Làm: C từ lợi nhuận cổ đông mẹ và doanh thu quý so cùng kỳ, lỗ sang lãi ghi bằng chữ; A từ ROE và số năm lợi nhuận tăng trong 3 năm (so trực tiếp hai năm, không dựa vào % khi năm trước âm); I cộng số nguyên đồng 20 và 60 phiên. C, A chỉ dùng kỳ có `first_seen` không sau phiên đánh giá; I chỉ dùng phiên đã đồng bộ.
- File: mới `wyckoff/canslim/{reports,foreign}.py`, `tests/test_canslim_reports.py`; sửa `wyckoff/foreign_flow.py` (đọc theo khoảng ngày).
- Nghiệm thu: không look-ahead với báo cáo tải sau phiên; báo cáo cũ quá 2 quý, dưới 4 năm, dưới 60 phiên khối ngoại ra "Thiếu dữ liệu" kèm số đang có (ví dụ 12/60); ngân hàng, chứng khoán theo kết quả 0.2, chưa có 0.2 thì "Thiếu dữ liệu".

**1.4 Dữ liệu DEMO và API ảnh chụp**
- Làm: chuỗi DEMO riêng cho CANSLIM, tất định, đủ dài và cùng lịch với VN-Index, đi qua đúng engine; không sửa `wyckoff/synthetic.py`. View gồm giá trị thô, trạng thái, câu căn cứ, nguồn, ngày dữ liệu; mỗi chữ tự báo lỗi.
- File: mới `wyckoff/canslim/{demo,view}.py`, `wyckoff/web/canslim_routes.py`, `tests/test_canslim_api.py`; sửa `wyckoff/web/app.py`, `docs/handoff-dashboard.md`.
- Nghiệm thu: DEMO đủ 7/7 và có nhãn dữ liệu tổng hợp; `require_demo`, `claim_analysis`, 401, 403, 404, 422 đúng; mặc định kỳ gốc là 3 tháng trước; ngày không có phiên thì lùi về phiên gần nhất và báo lại; dưới 100 KB; không có số viết sẵn trong phản hồi.

### Phase 2. Trang chính

**2.1 Đường dẫn, khung trang, thanh mã**
- Làm: `/co-phieu/<mã>/canslim`; thanh mã với giá, sàn, ngày đánh giá, bộ chuyển Cơ bản, Wyckoff, CANSLIM giữ nguyên mã; token màu; bảng lỗi, chỉ DEMO, hết lượt xem.
- File: mới `web/app/co-phieu/[symbol]/canslim/{page,loading}.tsx`, `web/components/canslim/CanslimView.tsx`, `web/lib/canslim.ts`; sửa `lib/market.ts`, `lib/types.ts`, `lib/api.ts`, `globals.css`, `FundamentalView.tsx`, `Header.tsx`; tách `SectionSwitch` dùng chung.
- Nghiệm thu: đổi mã giữ nguyên mục CANSLIM và không chớp khung; hai trang cũ không đổi hành vi; chưa có mục trong menu.

**2.2 Chế độ Bảng (mặc định)**
- Làm: bảy hàng, cột Hiện tại, Kỳ gốc, Thay đổi, Điều kiện và căn cứ, Đánh giá; hai cột tùy chọn Cách ngưỡng, Nguồn; lọc trạng thái có số đếm; sắp CANSLIM hoặc yếu trước; nút Bảng, 7 thẻ.
- File mới: `web/components/canslim/{Criteria,CriteriaTable,StatusBadge}.tsx`, `web/lib/canslim.test.mjs`.
- Nghiệm thu: mở trang luôn ở Bảng, kể cả lần trước đang xem 7 thẻ (đúng mockup); cột đã chọn nhớ ở trình duyệt; trạng thái phân biệt được không cần màu; mũi tên, Home, End di chuyển giữa các hàng; bộ lọc trống có nút Xem tất cả.

**2.3 Chế độ 7 thẻ**
- Làm: bảy thẻ với biểu đồ riêng (C cột và đường doanh thu, A ba năm và ROE, N, L theo dải ngưỡng, S 20 phiên, I hai kỳ, M rộng gấp đôi).
- File mới: `web/components/canslim/{CriteriaCards,Trend}.tsx`.
- Nghiệm thu: bộ lọc, thứ tự giữ nguyên khi đổi chế độ; hai chế độ cùng số và trạng thái; thẻ thiếu dữ liệu nói rõ thiếu gì; biểu đồ có mô tả cho trình đọc màn hình.

**2.4 Khối điểm, VN-Index, dải động lực**
- Làm: vòng điểm, thay đổi so kỳ gốc, đường điểm; dưới 5 tiêu chí thì hiện độ phủ và chữ còn thiếu. VN-Index 25, 60, 90 phiên, MA20, MA50, phiên phân phối, phóng to, so lợi suất. Dải giải thích chữ nào làm điểm đổi.
- File mới: `web/components/canslim/{ScorePanel,IndexPanel,Insight}.tsx`.
- Nghiệm thu: chỉ so điểm khi hai kỳ có cùng bộ tiêu chí đủ dữ liệu; số phiên phân phối khớp chữ M; kéo, thu phóng bằng chuột, chạm, phím; nút Thu gọn hoạt động.

**2.5 Chi tiết tiêu chí, nguồn dữ liệu, phương pháp**
- Làm: ngăn bên phải trên máy tính, tấm trượt trên điện thoại, có Trước và Tiếp; hộp Trung tâm dữ liệu, Phương pháp, Cách tính điểm, Biến động tiêu chí.
- File: mới `web/components/canslim/{CriterionDrawer,SourcesDialog,MethodDialog,ScoreDialog}.tsx`; tách khung hộp thoại dùng chung sang `web/components/ui/Dialog.tsx`.
- Nghiệm thu: mọi ngưỡng lấy từ API, đổi YAML thì giao diện đổi theo; Esc đóng và trả focus; hộp thoại trang Wyckoff không đổi (`test_wyckoff_pro_ui.py` xanh); mỗi số có nguồn và ngày.

**2.6 Ngày đánh giá, URL, điện thoại, phím tắt; mở menu**
- Làm: chọn ngày đánh giá và kỳ gốc, giữ ngày khi đổi mã; `?ngay=&goc=&loc=`; ba tab Tổng quan, Tiêu chí, Biểu đồ và thanh nhanh dưới cùng trên điện thoại; Tùy chỉnh; phím `Alt+1`, `Alt+2`, `Alt+Z`; mục CANSLIM trong menu và Tìm nhanh. Phím `/` để cho tìm kiếm chung nếu đã dùng.
- File: `web/components/canslim/{DateDialog,PrefsDialog,MobileNav}.tsx`, `web/components/layout/{navItems,Sidebar}`, `tests_ui/test_canslim_ui.py`, `docs/handoff-dashboard.md`, `CLAUDE.md`.
- Nghiệm thu: mở link chia sẻ ra đúng mã, ngày, bộ lọc; Back và Forward đúng; Bảng và 7 thẻ dùng được ở 390 px; ảnh chụp đối chiếu cạnh `v12.png`, `v12-cards.png`, `v12-mobile.png`; test giao diện của vùng này xanh.

### Phase 3. Lịch sử và so sánh

**3.1 API lịch sử**
- Làm: tối đa 320 phiên từ chuỗi đã tính ở 1.2, 1.3.
- File: `wyckoff/canslim/view.py`, `wyckoff/web/canslim_routes.py`, `tests/test_canslim_api.py`.
- Nghiệm thu: phiên cuối trùng `/canslim`; từng phiên trùng ảnh chụp `?ngay=` của phiên đó; ghi rõ RS lịch sử dùng tập mã hiện tại nên có sai lệch; 12 tháng dưới 150 KB.

**3.2 Hộp Lịch sử đánh giá**
- Làm: 1, 3, 6, 12 tháng; gộp Tháng, Tuần; thanh kéo khoảng; lưới trạng thái; Vừa màn hình; ghim và so hai kỳ; chỉ phiên đổi mức.
- File mới: `web/components/canslim/history/`.
- Nghiệm thu: mỗi kỳ lấy phiên cuối có dữ liệu; chọn phiên thì cả trang chuyển theo; 12 tháng theo tuần không giật; dùng được bằng bàn phím.

**3.3 So sánh mã**
- Làm: 2–5 mã trên máy tính, 2–3 trên điện thoại, chọn từ mọi mã trong hệ thống; đổi mã chuẩn; Tất cả, Chỉ khác biệt, Có đủ dữ liệu; sao chép, CSV.
- File: `wyckoff/web/canslim_routes.py`, mới `web/components/canslim/CompareDialog.tsx`, dùng `web/lib/csv.ts`.
- Nghiệm thu: mọi mã cùng phiên, cùng phiên bản quy tắc; chữ M chỉ hiện một lần; hết lượt xem thì báo trước khi tính, không trừ lượt một phần; không xếp hạng; CSV mở đúng trong Excel tiếng Việt.

### Phase 4. Mô phỏng và Wyckoff

**4.1 Mô phỏng điểm**
- Làm: chỉnh từng biến bằng ô nhập và thanh trượt; điểm trước và sau; tối đa 5 kịch bản mỗi mã và ngày, lưu ở trình duyệt; nhân bản, ghi đè, so bảng.
- File: mới `web/lib/canslimSimulate.ts`, `web/lib/canslimSimulate.test.mjs`, `web/lib/fixtures/canslim-rules.json`, `web/components/canslim/SimulateDialog.tsx`; test Python dùng cùng fixture; sửa `.claude/rules/web.md` (thêm ngoại lệ).
- Nghiệm thu: không chỉnh gì thì ra đúng điểm server; Python và TypeScript trùng trên toàn fixture; S 1,5 và I 60 phiên +1 tỷ trên fixture DEMO của mockup đưa 64 lên 79; số nhập sai được báo tại ô.

**4.2 API Wyckoff × CANSLIM**
- Làm: đọc `AnalysisStore`, không chạy lại engine; chỉ sự kiện đã xác nhận tới phiên đánh giá.
- File: `wyckoff/web/canslim_routes.py`, `tests/test_canslim_api.py`.
- Nghiệm thu: phiên mới nhất có pha, giai đoạn, hỗ trợ, kháng cự trùng trang Phương pháp Wyckoff (trang đó hiện lớp đánh giá lại); phiên cũ lấy từ nhật ký causal và ghi rõ như vậy; `engine_id` không đổi.

**4.3 Hộp Wyckoff × CANSLIM**
- Làm: nến, khối lượng, RS, bảy dải tiêu chí cùng con trỏ; dải pha; sự kiện ghi ngày xuất hiện và ngày xác nhận; toàn màn hình; link sang trang Phương pháp Wyckoff.
- File mới: `web/components/canslim/structure/`, dùng lại phần dùng được của `web/components/wyckoff-pro/chartEngine.ts`.
- Nghiệm thu: con trỏ khớp ngày ở mọi hàng; 500 phiên cuộn mượt; ghi rõ hai kết luận độc lập.

### Phase 5. Trợ lý

**5.1 Tra cứu theo quy tắc**
- Làm: chuyển `lib/answers.ts`, `lib/context.ts` của mockup; câu trả lời chỉ ghép số API đã trả; nhận mọi mã trong hệ thống thay vì 5 mã.
- File mới: `web/lib/canslimAnswers.ts`, `web/lib/canslimAnswers.test.mjs`, `web/components/canslim/AssistantDialog.tsx`.
- Nghiệm thu: bộ câu viết tay ở `language.cjs` đạt sau khi đổi sang dữ liệu fixture; câu không hiểu thì nói không hiểu; không gọi mạng ngoài API CANSLIM; nhãn "Theo quy tắc".

**5.2 Hỏi AI qua `/api/ask`**
- Làm: khối CANSLIM trong payload khi hỏi từ trang này; câu nhắc hệ thống nhận CANSLIM là dữ liệu có sẵn; tăng `ASK_VERSION`; thêm chữ viết tắt CANSLIM vào `NOT_SYMBOLS` nếu trùng dạng mã.
- File: `wyckoff/agent/{ask,payload}.py`, `wyckoff/web/app.py`, `tests/test_agent.py`, `tests/test_ask_multi.py`, `docs/llm-usage.md`.
- Nghiệm thu: mọi số qua `validate.py`; câu hỏi nên mua hay bán không nhận khuyến nghị; hạn mức theo gói; hỏi từ trang Wyckoff cho payload như cũ; test dùng `FakeClient`, không gọi API.

## Rủi ro

| Rủi ro | Cách xử lý |
|---|---|
| Chưa có khóa FHSC, mã thật dừng ở 4/7 và không có điểm | Trang có trạng thái độ phủ ngay từ 2.4; hoàn thiện 7/7 bằng DEMO |
| Bù đủ 60 phiên khối ngoại mất nhiều lượt vì DNSE giới hạn | Bắt đầu 0.2 sớm, chạy song song Phase 1 |
| Ngân hàng, chứng khoán không có doanh thu thuần như doanh nghiệp thường | Chốt ở 0.2; không ép công thức, thiếu thì báo thiếu |
| Pha ở hộp Wyckoff × CANSLIM lệch trang Phương pháp Wyckoff | Nghiệm thu 4.2 bắt buộc trùng ở phiên mới nhất |
