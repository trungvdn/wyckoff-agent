# Roadmap

Cập nhật: 13/11/2026.

Mỗi tính năng một dòng; thiết kế và kết quả để ở file riêng rồi dẫn link. PR hoàn thành tính năng nào thì chuyển dòng đó sang mục Đã xong, ghi ngày hoàn thành và link PR.

Roadmap bám theo bốn việc hằng ngày: xem danh mục, kiểm tra điều kiện bán, tìm mã tiềm năng, xem thị trường chung.

Công sức (S, M, L) là ước lượng sơ bộ, chưa thiết kế chi tiết. Số # là mã cố định của tính năng, không phải thứ tự làm.

## Giai đoạn dự án

Chốt ngày 11/11/2026. **Hiện tại: giai đoạn 1.**

| Giai đoạn | Mục tiêu | Nguồn dữ liệu | Điều kiện để chuyển tiếp |
|---|---|---|---|
| 1. Phát triển nội bộ | Làm các tính năng và kiểm tra chúng chạy đúng, kể cả tài khoản, gói đăng ký, phân quyền. Chỉ chủ hệ thống dùng; thanh toán chỉ chạy chế độ thử (sandbox) | `vnstock` 6 với khóa DNSE hoặc SSI của chủ hệ thống (từ 11/11/2026; trước đó VCI, KBS qua `vnstock` 5) | Các tính năng cần cho thử nghiệm đã chạy được; đã triển khai lên VPS |
| 2. Thử nghiệm | Kiểm chứng dữ liệu và hệ thống với nguồn của công ty chứng khoán (#46); nhóm nhỏ dùng thử, không thu phí | Developer API của công ty chứng khoán, đăng ký bằng tài khoản của chủ hệ thống | Dữ liệu khớp với `vnstock` hoặc đã xử lý chênh lệch; có kết luận pháp lý (#48) |
| 3. Thương mại | Mở đăng ký, thu phí | Dữ liệu lấy qua OAuth của công ty chứng khoán bằng tài khoản của từng người dùng (#47), nếu kết luận pháp lý cho phép; nếu không, hợp đồng dữ liệu | – |

Phân tích nguồn dữ liệu cho từng giai đoạn ở [data-source.md](data-source.md).

## Đang làm

- [x] Quyết định nguồn dữ liệu: chốt theo ba giai đoạn ngày 11/11/2026 (mục trên). Giai đoạn 1 dùng `vnstock` 6 với khóa DNSE hoặc SSI của chủ hệ thống; việc của giai đoạn 2, 3 ở mục [Giai đoạn sau](#giai-đoạn-sau).
- [ ] Môi trường thử nghiệm trên Azure for Students ([hướng dẫn](deploy.md#azure-môi-trường-thử-nghiệm)), bắt đầu ngày 14/11/2026: VM B2ats_v2 (1 GiB RAM) chạy api, web, cloudflared; Postgres là Azure Database for PostgreSQL Flexible B1ms; image build sẵn trên GitHub Actions và đẩy lên GHCR. Đã có `docker-compose.azure.yml` và workflow `images.yml`; còn tạo tài nguyên Azure, Cloudflare Access và tunnel, đồng bộ dữ liệu, chạy thử. Mục triển khai VPS bên dưới vẫn tạm hoãn.

## Tạm hoãn

- [ ] Triển khai riêng tư lên VPS ([hướng dẫn](deploy.md)): bộ deploy đã xong, tạm dừng theo quyết định ngày 07/11/2026. Cần làm trước khi sang giai đoạn 2, kèm sao lưu và giám sát.

## Đã xong

| # | Tính năng | Nội dung | Hoàn thành | PR |
|---|---|---|---|---|
| 24 | Engine Wyckoff và dashboard ban đầu | Detector sự kiện, trading range, pha A–E, điểm tin cậy; LLM diễn giải có kiểm tra số liệu (`validate.py`); event study (`backtest.py`), CLI `run.py`, API và dashboard; vòng đời sự kiện (Candidate, Confirmed, Invalidated, ID ổn định) chỉ ghi nhận | 04/11/2026 | Commit [`2a42348`](https://github.com/trungvdn/wyckoff-agent/commit/2a42348), không qua PR |
| 25 | Giả thuyết H5–H8 | H5 SOS follow-through và cờ trần/sàn, H6 tách UT/UTAD, H7 giai đoạn và cung cầu trong thang tin cậy, H8 bằng chứng trong range: đều đăng ký trước, không chấp nhận, để tắt. Nguyên nhân ở [điều tra H8](h8-investigation.md) | 05/11/2026 | [`b2a9a54`](https://github.com/trungvdn/wyckoff-agent/commit/b2a9a54) (H5), [#1](https://github.com/trungvdn/wyckoff-agent/pull/1), [#2](https://github.com/trungvdn/wyckoff-agent/pull/2) |
| 26 | Giai đoạn và phía phân phối | Giai đoạn Accumulation, Markup, Distribution, Markdown và loại cấu trúc (`stages.py`); BC, AR(d), ST(d), SOW, LPSY và pha theo sơ đồ phân phối; dải giai đoạn và mục tiêu P&F chiều xuống trên dashboard. Chỉ ghi nhận | 05/11/2026 | [#1](https://github.com/trungvdn/wyckoff-agent/pull/1) |
| 27 | Lớp đánh giá lại | `revision.py`: nhãn đi qua tiềm năng, xác nhận, bác bỏ theo dữ liệu về sau; định nghĩa mới cho Markdown, Accumulation, SC, LPS và dải pha A–E ([quy tắc](revision-rules.md)) | 05/11/2026 | [#3](https://github.com/trungvdn/wyckoff-agent/pull/3) |
| 28 | Định nghĩa lại Markup, Re-accumulation, Distribution | Tách Market State khỏi Market Structure; phân xử Re-accumulation và Distribution trên cùng range ([định nghĩa](stage-definitions.md)) | 06/11/2026 | [#4](https://github.com/trungvdn/wyckoff-agent/pull/4) |
| 29 | Định nghĩa lại AR, ST, Spring | Candidate, Confirmed (thêm Failed với Spring) cho cả phía SC và BC; thẻ giai đoạn hiện cấu trúc kèm mức bằng chứng ([định nghĩa](event-definitions.md)) | 06/11/2026 | [#5](https://github.com/trungvdn/wyckoff-agent/pull/5) |
| 30 | Bộ deploy riêng tư | Docker, Cloudflare Tunnel, chế độ `WYCKOFF_OFFLINE`, `scripts/sync_cache.py` ([hướng dẫn](deploy.md)); thẻ giai đoạn, diễn giải và báo cáo dùng chung một kết luận; EMA Cross trên biểu đồ. Việc triển khai thật đang tạm hoãn | 07/11/2026 | [#6](https://github.com/trungvdn/wyckoff-agent/pull/6) |
| 16 | Trang thị trường | `/thi-truong`: xu hướng VN-Index, điều kiện của xu hướng và điều kiện đảo chiều, lợi suất 20/60/120 phiên, mức giảm so với đỉnh, biểu đồ có khối lượng; menu trái dùng chung ([spec](handoff-dashboard.md#trang-thị-trường)) | 07/11/2026 | [#7](https://github.com/trungvdn/wyckoff-agent/pull/7) |
| 12 | Danh mục nắm giữ | `/danh-muc`: thêm, sửa, xóa mã; lãi/lỗ, giai đoạn, pha, thay đổi so với hôm qua (gồm #2), khoảng cách tới các mức giá; lưu bằng SQLite cục bộ ([spec](handoff-dashboard.md#danh-mục-nắm-giữ)) | 07/11/2026 | [#8](https://github.com/trungvdn/wyckoff-agent/pull/8), [#11](https://github.com/trungvdn/wyckoff-agent/pull/11) |
| 13 | Quy tắc bán do người dùng đặt | Quy tắc theo giá vốn, mức giá, đường trung bình và cấu trúc Wyckoff; tách chốt lãi và chốt lỗ, ghi rõ đạt, gần đạt hay chưa kèm con số, có kiểu "Đạt là đủ" ([spec](handoff-dashboard.md#quy-tắc-bán)). Khối "Thay đổi so với hôm qua" đã bỏ khỏi trang, API vẫn trả `changes` cho #17 và #6 | 07/11/2026 | [#9](https://github.com/trungvdn/wyckoff-agent/pull/9) |
| 6 | Cảnh báo Telegram | Job sau phiên báo khi đủ điều kiện chốt lãi, chốt lỗ, gần đạt, đổi giai đoạn hoặc pha; không báo lặp, chạy bù; nút chuông bật/tắt theo mã và nút Gửi thông báo trên trang danh mục ([hướng dẫn](alerts.md)). Email làm ở #44 | 07/11/2026 | [#10](https://github.com/trungvdn/wyckoff-agent/pull/10) |
| 1 | Trình quét và trang Lọc cổ phiếu | `/loc-co-phieu`: job quét mọi mã trong cache (lệnh hoặc nút Quét lại), lưu theo phiên; lọc theo giai đoạn, pha, tin cậy, sự kiện, khoảng cách tới mức xác nhận/vô hiệu, SMA, RS, thanh khoản, bỏ mã đang giữ; lưu bộ lọc (một phần #15) ([hướng dẫn](screener.md)). Chưa đặt lịch tự động | 07/11/2026 | [#12](https://github.com/trungvdn/wyckoff-agent/pull/12) |
| 17 | Trang "Hôm nay" | Trang chủ `/`: xu hướng VN-Index, mã đủ hoặc gần đủ điều kiện chốt kèm quy tắc, thay đổi giai đoạn/pha/mức giá trong danh mục, mã mới khớp từng bộ lọc đã lưu so với phiên quét trước; mỗi khối báo lỗi riêng; menu thêm mục Hôm nay ([spec](handoff-dashboard.md#trang-hôm-nay)) | 08/11/2026 | [#14](https://github.com/trungvdn/wyckoff-agent/pull/14) |
| 31 | Hướng dẫn cho Claude Code | `CLAUDE.md` (lệnh, kiến trúc, bất biến, quy ước) và quy tắc theo vùng code trong `.claude/rules/` | 08/11/2026 | [#13](https://github.com/trungvdn/wyckoff-agent/pull/13), [#15](https://github.com/trungvdn/wyckoff-agent/pull/15) |
| 32 | CI kiểm tra trước khi merge | GitHub Actions (`.github/workflows/ci.yml`) chạy trên mỗi PR vào `main`: job `python` chạy `pytest -q` (cài `requirements-prod.txt` và `pytest`, không cần `vnstock`, không gọi mạng), job `web` chạy `npm run typecheck`, `lint`, `build`. Nhánh `main` được bảo vệ: chỉ merge qua PR khi hai check xanh, áp dụng cả cho admin | 10/11/2026 | [#17](https://github.com/trungvdn/wyckoff-agent/pull/17) |
| 10 | Trang đăng nhập | `/dang-nhap`: một tài khoản đặt bằng `scripts/set_password.py`, mật khẩu băm scrypt, phiên 30 ngày lưu trong `data/auth.db`, cookie HttpOnly; mọi `/api/*` trả 401 khi chưa đăng nhập (trừ `/api/health` và các route đăng nhập), sai 5 lần thì khóa 60 giây, nút Đăng xuất trên menu. Chưa đặt tài khoản thì không bật đăng nhập và chỉ chạy được trên `127.0.0.1` ([spec](handoff-dashboard.md#trang-đăng-nhập), [hướng dẫn](deploy.md#đăng-nhập)). Giới hạn tần suất chung và CSP ở #23 | 10/11/2026 | [#18](https://github.com/trungvdn/wyckoff-agent/pull/18) |
| 33 | Thiết kế lại thẻ Giai đoạn | Trang cổ phiếu: tiêu đề "Giai đoạn"; Markup có dải trạng thái Early, Established, Extended, Weakening, bỏ dòng Market State; điều kiện Markup, Markdown gập lại; trong range chỉ hiện giả thuyết chính, giả thuyết còn lại trong phần gập ([spec](handoff-dashboard.md#components)) | 10/11/2026 | [#21](https://github.com/trungvdn/wyckoff-agent/pull/21) |
| 4 | H9: làm lại bộ phát hiện range | H9a (mỗi biên tối thiểu 3 lần chạm, range từ 30 phiên) và H9b (thêm ATR và volume co lại) so với ba bản placebo: đăng ký trước, **không chấp nhận**, để tắt (`config/h9a.yaml`, `config/h9b.yaml`). H9a còn 433 range và không nhiều hơn placebo (1,00 lần); H9b nhiều hơn placebo 2,72 lần nhưng chỉ còn 165 range và cú thoát không bớt nhiễu ([kết quả](h9-preregistration.md#kết-quả)). Kèm module placebo dùng chung `wyckoff/backtest/placebo.py` (phần lõi của #3) | 10/11/2026 | [#22](https://github.com/trungvdn/wyckoff-agent/pull/22), [#23](https://github.com/trungvdn/wyckoff-agent/pull/23) |
| 35 | Gói đăng ký | `/goi-dang-ky`: gói ngày, tháng, năm (`config/plans.yaml`), hạn dùng cộng tiếp khi gia hạn, thanh toán qua mã VietQR, thông báo thanh toán kiểm chữ ký và không cộng lặp, phiếu thu, lịch sử đơn, hạn dùng ở menu trái; `scripts/grant_plan.py` cộng hạn bằng tay ([hướng dẫn](subscription.md)). Giai đoạn 1 chỉ chạy cổng giả lập; `PayOSGateway` có sẵn nhưng chưa bật. Gắn với tài khoản đăng nhập duy nhất cho tới khi có #34 | 12/11/2026 | [#30](https://github.com/trungvdn/wyckoff-agent/pull/30) |
| 39 | Chuyển SQLite sang Postgres | Lớp database chung `wyckoff/db.py`: SQLite mặc định trên máy phát triển, Postgres khi đặt `WYCKOFF_DATABASE_URL` (mọi phần chung một database, pool kết nối); migration đánh số theo từng phần (`schema_version`); `scripts/migrate_to_postgres.py` chép dữ liệu cũ, giữ id, so số dòng; service `db` trong Docker Compose, sao lưu bằng `pg_dump`; CI chạy test trên cả hai ([hướng dẫn](database.md)). Chưa tách dữ liệu theo người dùng (#34) | 12/11/2026 | [#31](https://github.com/trungvdn/wyckoff-agent/pull/31) |
| 40 | Điều khoản và miễn trừ trách nhiệm (bản nháp) | Ba văn bản nháp `config/legal/*.md`: điều khoản sử dụng, chính sách quyền riêng tư theo Nghị định 13/2023, miễn trừ "không phải khuyến nghị đầu tư"; trang `/dieu-khoan`, `/quyen-rieng-tu`, `/mien-tru` xem được khi chưa đăng nhập, link ở chân trang; đăng nhập xong phải đồng ý bản hiện hành ở `/dong-y` (ghi theo phiên bản, đổi phiên bản thì đồng ý lại, API trả 403 khi chưa đồng ý) ([hướng dẫn](legal.md)). Tên đơn vị, email liên hệ và chính sách hoàn tiền để trống; nội dung chính thức chờ #48 | 12/11/2026 | [#33](https://github.com/trungvdn/wyckoff-agent/pull/33) |
| 34 | Đăng ký tài khoản (email) | `/dang-ky` có mã mời (`scripts/invite.py`, `WYCKOFF_SIGNUP`), xác minh email, quên và đặt lại mật khẩu, gửi email qua SMTP (chưa cấu hình thì ghi ra log); giới hạn tần suất cho các route tài khoản, không lộ email đã đăng ký; danh mục, quy tắc bán, cảnh báo, bộ lọc tách theo người dùng (bảng mới có `user_key`, dữ liệu cũ gán cho admin) ([hướng dẫn](accounts.md)). Còn đăng nhập Google (dòng #34 ở mục Tiếp theo) | 12/11/2026 | [#34](https://github.com/trungvdn/wyckoff-agent/pull/34) |
| 49 | Bỏ SQLite, chỉ dùng Postgres | Mọi dữ liệu người dùng chỉ lưu trong Postgres (`WYCKOFF_DATABASE_URL` bắt buộc với `serve.py` và script dùng dữ liệu); bỏ nhánh SQLite và các biến `WYCKOFF_*_DB`; migration giữ nguyên số bước nên database đang chạy không bị làm lại; `scripts/migrate_to_postgres.py` chép một lần file SQLite cũ ở mọi phiên bản schema (`--data-dir`). `pytest` tự chạy Postgres bằng Docker hoặc dùng `WYCKOFF_TEST_DATABASE_URL`, mỗi test một schema; test engine vẫn chạy không cần Postgres; `run.py`, `backtest.py` không cần database ([hướng dẫn](database.md)). Đổi kiểu cột sang `DATE`, `TIMESTAMPTZ`, `JSONB` để việc sau | 12/11/2026 | [#36](https://github.com/trungvdn/wyckoff-agent/pull/36) |
| 45 | Bài tập gắn với khóa học | Bấm nhãn sự kiện, pha, loại cấu trúc trên trang cổ phiếu mở đúng bài học; tiến độ học lưu ở server theo tài khoản, gộp tiến độ cũ ở trình duyệt ([hướng dẫn](course.md#liên-kết-từ-dashboard)); bài tập đánh dấu SC, Spring, SOS trên biểu đồ thật đã ẩn mã và ngày, so với engine và lớp đánh giá lại, 60 đề dựng từ `cache/` ([hướng dẫn](course.md#bài-tập)); quiz trắc nghiệm theo bài, kiểm tra bằng `validate_quiz` (trích nguyên văn, con số có trong bài), 14 bài sự kiện với 60 câu, điểm hiện trên mục lục ([hướng dẫn](course.md#quiz)); kiểm tra cuối chương (`validate_chapter_quiz`, mỗi câu ghi bài nguồn), chương 1 có 10 câu ([hướng dẫn](course.md#kiểm-tra-cuối-chương)). Phần còn lại ở #53 (quiz các bài khác, kiểm tra chương 2–9), #54 (lệnh sinh quiz), #55 (bài tập phía phân phối) | 12/11/2026 | [#38](https://github.com/trungvdn/wyckoff-agent/pull/38), [#39](https://github.com/trungvdn/wyckoff-agent/pull/39), [#40](https://github.com/trungvdn/wyckoff-agent/pull/40), [#42](https://github.com/trungvdn/wyckoff-agent/pull/42) |
| 22 | Lịch quét tự động | `scripts/scan_market.py` chạy được không cần người trông (tự về thư mục gốc, đọc `.env`, nhật ký `output/scan.log`, thêm `--dry-run`); tác vụ Task Scheduler 15:15 thứ Hai đến thứ Sáu, chạy bù khi máy bật lại ([hướng dẫn](screener.md#chạy-tự-động)). Phần còn lại của #1. Chưa có lịch trên VPS | 13/11/2026 | [#44](https://github.com/trungvdn/wyckoff-agent/pull/44) |
| 44 | Cảnh báo theo từng người dùng | Mỗi tài khoản tự liên kết Telegram bằng link dùng một lần (bot chung, chỉ chat riêng), bật thêm kênh email tới địa chỉ đã xác minh, công tắc báo gần đạt; hộp Cài đặt thông báo trên `/danh-muc`; job `send_alerts.py` chạy cho mọi tài khoản có kênh nhận, tải giá một lần ([hướng dẫn](alerts.md#theo-từng-tài-khoản)). Sửa lỗi nút Gửi thông báo gửi tin của mọi người vào chat của admin. Chat trong `.env` vẫn dùng cho chủ hệ thống. Chưa làm webhook Telegram (khi lên VPS) | 13/11/2026 | [#45](https://github.com/trungvdn/wyckoff-agent/pull/45) |
| 51 | Xây dựng lại phần "Kịch bản" trên trang cổ phiếu | Bảng kịch bản A, B, C... với ba cột Kịch bản, Diễn biến dự kiến, Bằng chứng cần quan sát, diễn giải bằng lời, không con số. Bộ kịch bản chọn theo trạng thái engine (Markup, Markdown, trading range theo giả thuyết chính, chưa có xu hướng); bằng chứng lấy từ điều kiện của engine, đánh dấu đã thấy, chưa thấy (`wyckoff/web/scenarios.py`). Mức xác nhận, vô hiệu và mục tiêu P&F gập vào "Mức giá tham chiếu" | 13/11/2026 | [#46](https://github.com/trungvdn/wyckoff-agent/pull/46) |
| 55 | Bài tập đánh dấu phía phân phối | Bộ đề phân phối: đánh dấu BC, UTAD, SOW trên đoạn biểu đồ thật có BC rồi SOW breakdown đã xác nhận; dấu UTAD so với cả UT và UTAD của engine vì UTAD đã xác nhận rất hiếm. Trang Bài tập chia hai nhóm Tích lũy và Phân phối, có đề mẫu từ dữ liệu tổng hợp phía phân phối; `build_exercises.py` dựng cả hai bộ (thêm `--set`), file đề cũ vẫn đọc được ([hướng dẫn](course.md#bài-tập)) | 13/11/2026 | [#47](https://github.com/trungvdn/wyckoff-agent/pull/47) |
| 41 | Chi phí LLM và hạn mức hỏi Agent | Bảng `llm_usage` ghi token và chi phí USD (theo `config/llm_prices.yaml`) của mỗi lượt hỏi Agent và diễn giải, cộng qua mọi lần thử, không lưu câu hỏi; hạn mức hỏi Agent theo gói (`ask_quota` trong `config/plans.yaml`: có gói 50 lượt/ngày, 1.000/tháng; không gói 5/ngày, 50/tháng; admin không giới hạn), hết lượt trả 429, trả lời theo mẫu không tính lượt; trần chi phí ngày `WYCKOFF_LLM_DAILY_BUDGET_USD`; `/api/usage` và số lượt còn lại trong ô Hỏi Agent; báo cáo `scripts/llm_usage.py` theo ngày, người dùng, model ([hướng dẫn](llm-usage.md)). Báo cáo trên giao diện để #42 | 13/11/2026 | [#48](https://github.com/trungvdn/wyckoff-agent/pull/48) |
| 42 | Trang quản trị | Trang `/quan-tri` chỉ cho admin: tổng quan, bảng người dùng (tìm, lọc, chi tiết kỳ hạn và đơn), doanh thu theo tháng và gói (cổng giả lập đếm riêng), lượt dùng và chi phí Agent 30 ngày, nhật ký quản trị; khóa (đăng xuất mọi phiên), mở khóa, gia hạn bằng tay, cần xác nhận và ghi `admin_log` ([hướng dẫn](admin.md)). Chưa làm: sửa email, xóa tài khoản, hoàn tiền, mã mời trên giao diện | 13/11/2026 | [#49](https://github.com/trungvdn/wyckoff-agent/pull/49) |
| 36 | Phân quyền miễn phí và trả phí | Hạng gói trong mục `tiers` của `config/plans.yaml` (`free`, `basic` cho gói ngày, `paid` cho gói tháng và năm): hạn mức hỏi Agent (5, 10, 50 lượt/ngày), tính năng (danh mục và cảnh báo, lọc cổ phiếu, bài tập cần gói), chương khóa học (không gói và gói ngày chỉ chương 1); API trả 403 `plan_required` theo đường dẫn (`wyckoff/access.py`), thẻ Cần gói dịch vụ, khóa trên menu và mục lục, thẻ chọn gói ghi quyền; hết hạn không xóa dữ liệu, job cảnh báo bỏ qua tài khoản không có gói ([hướng dẫn](subscription.md#phân-quyền)). Chưa làm: dùng thử N ngày, tin báo sắp hết hạn | 13/11/2026 | [#50](https://github.com/trungvdn/wyckoff-agent/pull/50) |
| 43 | Danh sách theo dõi | Danh mục chia hai trang con Nắm giữ và Theo dõi (`/danh-muc/theo-doi`): mã quan tâm không có số lượng, giá vốn; giá, giai đoạn, pha, mức gần nhất, thay đổi trong phiên, nhãn Đang giữ; nút ☆ Theo dõi ở trang cổ phiếu và Lọc cổ phiếu; khối thay đổi ở trang Hôm nay. Giới hạn số mã theo hạng: bản miễn phí dùng Nắm giữ với 1 mã, Theo dõi 10 / 30 / 100 mã; đủ thì 409 kèm link Xem các gói ([hướng dẫn](watchlist.md)). Chưa làm: cảnh báo cho mã theo dõi, nhiều danh sách | 13/11/2026 | [#51](https://github.com/trungvdn/wyckoff-agent/pull/51) |
| 57 | Đưa nội dung khóa học lên máy chủ | `scripts/sync_course.py` đẩy tài liệu, slide, quiz, bài tập và video qua ssh (`--no-video` giữ video đang có, `--dry-run`), server thay thư mục bằng `mv` nên không cần khởi động lại; `docker-compose.yml` và `docker-compose.azure.yml` mount `data/course` chỉ đọc, kèm `WYCKOFF_SMTP_SECURITY` ([hướng dẫn](deploy.md#khóa-học)) | 14/11/2026 | [#PRNUM](https://github.com/trungvdn/wyckoff-agent/pull/PRNUM) |

## Tiếp theo

Xếp theo thứ tự làm.

| # | Tính năng | Nội dung | Công sức | Phụ thuộc |
|---|---|---|---|---|
| 21 | Lưu khóa bí mật | Thông tin đăng nhập và token DNSE mã hóa trên máy, đưa vào `.gitignore`; không ghi log, không gửi cho LLM, không đưa vào tin Telegram. Tạm hoãn ngày 13/11/2026: làm khi triển khai lên VPS, #19 và #20 chờ theo | S | Triển khai VPS (mục Tạm hoãn) |
| 19 | Kết nối DNSE chỉ đọc | Đăng nhập DNSE qua REST API, lấy số dư, mã đang giữ, lệnh đã khớp và đồng bộ vào `/danh-muc` thay cho nhập tay. Đọc tài liệu API DNSE trước khi thiết kế | M | #10, #21 |
| 20 | Đặt lệnh qua DNSE | Đặt, sửa, hủy lệnh LO bằng REST API DNSE. Trước khi gửi kiểm tra lô 100, bước giá, giá trần/sàn, sức mua; cần `{confirm: true}`, màn hình xác nhận lại lệnh, OTP do người dùng tự nhập; có nhật ký lệnh. Hệ thống không tự đặt lệnh theo tín hiệu. Đề xuất chỉ dùng cho tài khoản chủ hệ thống, không mở cho người dùng đăng ký ở #34 | L | #10, #19, #21 |
| 14 | Kiểm thử quy tắc bán | So sánh bán theo quy tắc với tiếp tục giữ trên dữ liệu lịch sử, dùng lại event study | M | #13 |
| 15 | Kiểm thử bộ lọc | Mỗi bộ lọc đã lưu có kết quả lịch sử so với nền (phần lưu bộ lọc, lọc thanh khoản, bỏ mã đang giữ đã làm ở #1) | M | #1 |
| 7 | Độ rộng thị trường và ngành | Mở rộng #16: tỷ lệ mã ở từng giai đoạn, RS theo ngành | M | #1, #16 |
| 5 | Tua lại theo thời gian | Xem hệ thống nói gì tại một ngày bất kỳ, so với nhãn đã đánh giá lại | M | – |
| 8 | Agent hội thoại nhiều lượt | Nhớ ngữ cảnh, so sánh được nhiều mã | M | – |
| 38 | Bổ sung quy tắc bán | Thêm các kiểu quy tắc mới vào bộ quy tắc của #13. Danh sách quy tắc cần chốt trước khi thiết kế | M | #13 |
| 34 | Đăng nhập bằng Google | Phần còn lại của đăng ký tài khoản: đăng nhập bằng Google (OAuth), gắn vào tài khoản có cùng email đã xác minh. Cần OAuth client trên Google Cloud và tên miền cho địa chỉ callback | M | #34 (phần email) |
| 37 | Trang khóa học Wyckoff | Còn lại: slide do AI soạn cho 202 bài đang dùng slide theo mẫu (`scripts/build_course.py`), rồi video cho các bài đó. Đã xong ngày 12/11/2026: video bài giảng dựng từ slide và lời giảng (giọng Azure NamMinh), tab Video có phụ đề, video cho 12 bài chương 1 ([hướng dẫn](course.md#video), [#41](https://github.com/trungvdn/wyckoff-agent/pull/41)). Đã xong ngày 11/11/2026: trang danh sách khóa `/khoa-hoc`, mục lục `/khoa-hoc/wyckoff` và bài học `/khoa-hoc/wyckoff/<mã bài>` (219 bài từ 9 chương, trình chiếu slide, tab Bài đọc, sơ đồ Accumulation và Distribution, tiến độ lưu ở trình duyệt), slide theo mẫu cho mọi bài, slide do AI soạn cho chương 1 (12 bài) và chương 2 Part I (5 bài) ([hướng dẫn](course.md), [#35](https://github.com/trungvdn/wyckoff-agent/pull/35)) | L | – |
| 50 | Thiết kế lại phần thông tin người dùng và cài đặt | Gom thông tin tài khoản, gói và hạn dùng, các cài đặt và Đăng xuất vào một chỗ thay cho các mục rời trên menu trái. Phạm vi chốt ở mockup, duyệt trước khi code | M | #34, #35 |
| 53 | Quiz cho các bài còn lại và kiểm tra cuối chương 2–9 | Hiện có quiz cho 14 bài sự kiện (`5-21` đến `5-27`, `6-21` đến `6-27`) và kiểm tra cuối chương 1 (10 câu). Còn lại: quiz cho các bài khác và file `quiz/chuong-N.json` cho chương 2 đến 9; nội dung phải qua `validate_quiz`, `validate_chapter_quiz` và `build_course.py --check` ([hướng dẫn](course.md#quiz)). Soạn trong phiên Claude Code (không tốn API) hoặc bằng #54 | M | #45 |
| 54 | Lệnh sinh quiz bằng LLM | `scripts/build_quiz.py` sinh quiz theo bài và kiểm tra cuối chương từ nội dung bài; sai kiểm tra thì thử lại 1 lần, vẫn sai thì bỏ qua bài đó; có `--dry-run` liệt kê bài và ước tính chi phí trước khi gọi API. Tốn tiền API | M | #45 |
| 56 | Phát âm thuật ngữ tiếng Anh trong video | Giọng `vi-VN-NamMinhNeural` đọc thuật ngữ Wyckoff (SC, Spring, Composite Man...) theo kiểu tiếng Việt. Thử bảng phát âm (SSML `phoneme`, `sub`) hoặc giọng đa ngôn ngữ của Azure, nghe lại các bài chương 1 rồi dựng lại video | S | #37 |

## Giai đoạn sau

Chưa làm trong giai đoạn 1. Xem [Giai đoạn dự án](#giai-đoạn-dự-án).

| # | Tính năng | Nội dung | Giai đoạn | Công sức | Phụ thuộc |
|---|---|---|---|---|---|
| 46 | Đối chiếu dữ liệu với công ty chứng khoán | Fetcher đã chuyển sang `vnstock` 6 (DNSE, dự phòng SSI) ngày 11/11/2026. Còn lại: so OHLCV, giá điều chỉnh, VN-Index với `cache/` cũ tải bằng VCI, KBS (`scripts/check_vnstock.py --compare-cache`), báo chênh lệch và ảnh hưởng tới swing, range, sự kiện | 2 | M | #21 |
| 48 | Đánh giá pháp lý | Ý kiến luật sư và trao đổi với công ty chứng khoán: lấy dữ liệu qua OAuth của người dùng, dịch vụ thu phí có bị xem là tư vấn đầu tư chứng khoán không, Nghị định 13/2023 về dữ liệu cá nhân ([câu hỏi](data-source.md#giai-đoạn-3-oauth-của-công-ty-chứng-khoán)). Không phải việc code | 2 | – | – |
| 47 | Dữ liệu qua OAuth của công ty chứng khoán | Người dùng đăng nhập công ty chứng khoán bằng OAuth, hệ thống lấy dữ liệu bằng token của chính người đó; token mã hóa như #21. Chỉ làm khi #48 kết luận được phép | 3 | L | #34, #46, #48 |

## Chạy song song

Mọi tín hiệu ở trên đều dựa vào range và sự kiện, nên các việc này không chờ các tính năng trên.

| # | Tính năng | Nội dung | Công sức | Phụ thuộc |
|---|---|---|---|---|
| 3 | Khung kiểm định chuẩn | Gom `scripts/h*_eval.py` thành một khung, mặc định có placebo và kiểm soát vị trí giá. Phần placebo đã có ở `wyckoff/backtest/placebo.py` (làm cùng #4); còn lại: gom script và kiểm soát vị trí giá | M | – |
| 18 | Định nghĩa lại các sự kiện còn thiếu | Còn lại: số đo khám phá so với placebo cho PS, UT, UTAD, SOW, LPSY (`scripts/event_explore.py`, cần cache H8). Đã xong: BC ([#19](https://github.com/trungvdn/wyckoff-agent/pull/19)), SOS ([#20](https://github.com/trungvdn/wyckoff-agent/pull/20)) ngày 10/11/2026, AR(d), ST(d) theo BC mới, LPS theo SOS mới; PS ([#24](https://github.com/trungvdn/wyckoff-agent/pull/24)) ngày 11/11/2026; UT và UTAD ([#25](https://github.com/trungvdn/wyckoff-agent/pull/25)) ngày 11/11/2026; SOW và LPSY ([#26](https://github.com/trungvdn/wyckoff-agent/pull/26)) ngày 11/11/2026 | L | – |
| 52 | Cải thiện bộ phát hiện trading range | Làm tiếp sau H9 (#4, không chấp nhận). Trọng tâm: các trường hợp thoát trading range chưa hợp lý. Bước đầu gom các ca thoát range sai trên biểu đồ thật, rồi mới đề xuất quy tắc; giả thuyết mới đăng ký trước, so với placebo và kiểm soát vị trí giá | L | #4 |

## Để sau

| # | Tính năng | Nội dung | Công sức | Điều kiện |
|---|---|---|---|---|
| 9 | Mô phỏng chiến lược | Danh mục có T+2, giá trần/sàn, thanh khoản; rổ mã đúng theo từng thời điểm | L | Sau H9 |
| 23 | Giới hạn tần suất và CSP | Giới hạn `/api/ask`, CSP (tách từ #10; đăng nhập đã xong, mới chỉ có khóa tạm khi sai mật khẩu) | S | Bắt buộc trước khi mở ra Internet, nhất là khi đã có dữ liệu danh mục |
| 11 | Dữ liệu dòng tiền | Giao dịch khối ngoại và tự doanh | M | Chưa kiểm tra vnstock có cung cấp không |

## Chưa nên làm

- **Khung 15 phút và giờ:** cần nguồn dữ liệu trong ngày và hiệu chỉnh lại ngưỡng, trong khi range ở khung ngày còn chưa vượt được placebo.

## Nguyên tắc

- **Quyết định bán thuộc về người dùng:** hệ thống chỉ báo quy tắc đã đạt hay chưa. Mức vô hiệu chưa phải tín hiệu bán đã kiểm chứng, vì sau khi thủng mức v1 hoặc support, giá vẫn tăng hơn chỉ số (README).
- **"Tiềm năng" do bộ lọc của người dùng định nghĩa:** lọc theo trạng thái, không xếp hạng kiểu "mã tốt nhất". Pha C, pha D và nhãn đã chốt chỉ nên đọc là mô tả.
- **Dữ liệu danh mục là thông tin riêng:** lưu cục bộ, đưa vào `.gitignore`.
- **Pha của VN-Index chỉ để tham khảo:** ngưỡng detector chưa hiệu chỉnh cho chỉ số, nên trang thị trường hiện xu hướng trước.
- **Giả thuyết mới phải vượt placebo và vị trí giá**, theo [điều tra H8](h8-investigation.md).
