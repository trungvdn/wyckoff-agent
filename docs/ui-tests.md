# Test giao diện tự động

Roadmap #67. Playwright (Python) chạy Chromium trên bản build của `web/` và API thật, đăng nhập bằng tài khoản thử, chỉ dùng mã `DEMO`.

## Chạy

Cài một lần:

```bash
pip install -r requirements-ui.txt
python -m playwright install chromium
```

Chạy:

```bash
cd web && npm run build && cd ..   # test dùng bản build có sẵn; sửa web/ thì build lại
pytest -q tests_ui                 # khoảng 15 giây sau khi build
python scripts/check.py            # pytest, typecheck, lint, build rồi test giao diện
python scripts/check.py --ui       # chỉ test giao diện
python scripts/check.py --no-ui    # bỏ test giao diện
```

`WYCKOFF_UI_HEADED=1` mở cửa sổ Chromium để xem test chạy. `pytest -q` không chạy `tests_ui/` (`pytest.ini` chỉ trỏ `tests/`), nên job CI `python` không cần trình duyệt.

CI có job `ui` riêng (`.github/workflows/ci.yml`): Postgres service, `npm run build`, `playwright install --with-deps chromium`, `pytest -q tests_ui`. Lỗi thì in nhật ký của API và web.

## Môi trường của mỗi lần chạy

`tests_ui/conftest.py` dựng mọi thứ trong một phiên pytest:

1. **Postgres:** `WYCKOFF_TEST_DATABASE_URL`, hoặc container Docker tạm như `tests/conftest.py`. Mỗi lần chạy dùng một schema riêng, xong thì xóa.
2. **Tài khoản thử:** `scripts/seed_demo.py` (mục dưới).
3. **API:** `serve.py --no-llm --no-market` ở cổng trống trên `127.0.0.1`. Biến môi trường được đặt tường minh: khóa SMTP, PayOS, Telegram, Anthropic để rỗng, thư mục cache và khóa học trỏ vào thư mục tạm. Máy chủ test không đọc `.env`, `/run/secrets` hay `cache/` của máy, và không gửi gì ra ngoài. `WYCKOFF_DATA_KEY` là khóa ngẫu nhiên của phiên test; `WYCKOFF_DNSE_BASE_URL` trỏ tới DNSE giả chạy trên `127.0.0.1` (`dnse_url`, chỉ nhận GET với `DNSE_KEY` của conftest, một vị thế DEMO 1.500 cp) cho test kết nối DNSE (#19).
4. **Web:** `npm run start` trên bản build trong `web/.next`, `WYCKOFF_API_URL` trỏ vào API của test.
5. **Trình duyệt:** Chromium không giao diện. Mỗi tài khoản đăng nhập qua trang `/dang-nhap` một lần rồi dùng lại phiên.

`next.config.ts` ghi địa chỉ API vào bản build lúc `npm run build` (rewrite `/api/*` sang `http://127.0.0.1:8000`). Vì vậy trình duyệt được chuyển `/api/*` sang cổng của API test bằng `context.route`. Cookie theo host nên phiên đăng nhập dùng được ở cả hai cổng. Trang server gọi API qua `WYCKOFF_API_URL` lúc chạy, không cần chuyển.

Trước mỗi test dùng fixture `page`, fixture `reset_demo` đưa dữ liệu của tài khoản có gói về trạng thái seed. Thứ tự chạy các test không ảnh hưởng kết quả.

## Tài khoản thử (`scripts/seed_demo.py`)

```bash
python scripts/seed_demo.py --dry-run
python scripts/seed_demo.py --out output/ui-demo.json
```

| Tài khoản | Gói | Dữ liệu |
|---|---|---|
| `demo@example.test` | Gói tháng (hạng `paid`) | Nắm giữ DEMO 1.000 cp, giá vốn 70,00, mua 01/06/2023, quy tắc Lãi đạt 10% (đạt) và Lỗ quá 8% (chưa đạt); một vị thế giả định DEMO 500 cp giá 72,00 với quy tắc Lãi đạt 15% |
| `free@example.test` | Không | – |

- Tài khoản đi đúng đường của người dùng thật: mã mời gắn email, xác minh email, đồng ý điều khoản bản hiện hành. Gói cộng bằng `BillingStore.grant`.
- Mật khẩu sinh ngẫu nhiên mỗi lần chạy, chỉ ghi vào file `--out`, không in ra màn hình. Chạy lại thì đặt mật khẩu mới (phiên cũ bị đăng xuất), đưa dữ liệu của `demo@example.test` về trạng thái trên và không cộng thêm hạn gói.
- **Chỉ chạy với Postgres trên máy này:** `WYCKOFF_DATABASE_URL` phải trỏ tới `localhost`, `127.0.0.1` hoặc `::1`, ngược lại script dừng với mã 2 trước khi kết nối. Script cũng cần máy chủ đã bật đăng nhập (`WYCKOFF_AUTH_USER`, `WYCKOFF_AUTH_PASSWORD_HASH`).
- Dữ liệu DEMO cố định từ 02/01/2023 tới 24/10/2023 (đóng cửa cuối 85,20), nên mọi con số test kiểm tra đều tất định.

## Các test

| File | Kiểm tra |
|---|---|
| `test_portfolio_ui.py` | Nắm giữ hiện DEMO, lãi/lỗ, quy tắc 1/2 đạt; xóa mã rồi thêm lại qua hộp thoại; chốt một nửa có ghi chú (mã ở lại 500 cp, thẻ Đã chốt có nhãn "Một phần" và ghi chú), Bỏ lệnh chốt trả về 1.000 cp; chốt toàn bộ đưa mã sang Đã chốt |
| `test_forward_ui.py` | Vị thế seed đạt quy tắc chốt lãi; thêm vị thế giả định có quy tắc; chốt vị thế có ghi chú |
| `test_account_ui.py` | Khung Cài đặt: menu trái thay menu chính, Quay lại ứng dụng về đúng trang; sửa tên hiển thị, Hủy thì không đổi; đổi mật khẩu báo hai ô khác nhau; Gói dịch vụ hỏi lại trước khi tạo đơn; màn 390px không tràn ngang ở cả sáu mục; menu cố định khi cuộn, nội dung căn giữa. Popup hồ sơ: đủ mục theo vai trò, Esc và bấm ra ngoài thì đóng, nằm gọn từ 320px tới 1440px, mở được trong ngăn kéo. Công tắc Báo khi gần đạt giữ nguyên sau khi tải lại trang; tài khoản không gói thấy thẻ Cần gói dịch vụ ở Lọc cổ phiếu; chưa đăng nhập thì về `/dang-nhap` |
| `test_notification_popup.py` | Popup của chuông: xếp theo giờ, giờ `HH:mm` và ngày `dd/MM`, tab Chưa đọc, Bộ lọc, chi tiết trong popup, đọc hết rồi Hoàn tác, Esc lùi từng bước, bấm ra ngoài, lỗi tải có Thử lại; nằm gọn từ 320px tới 1440px ở cả hai bộ màu |
| `test_broker_ui.py` | Kết nối DNSE ở `/tai-khoan/ket-noi` (hiện "…0001", ô secret biến mất), Đồng bộ DNSE ở Nắm giữ: dòng DEMO "Cập nhật" đã chọn, đồng bộ xong bảng hiện 1.500 cp; cuối test ngắt kết nối |
| `test_theme_ui.py` | Giao diện (#73): mở Cài đặt từ hàng tab, Tối mặc định; chọn Sáng thì `data-theme` và nền đổi ngay, tải lại vẫn Sáng; Theo hệ thống đổi theo `prefers-color-scheme`; cuối test trả về Tối. Biểu đồ ở `/co-phieu/DEMO` đổi màu ngay trên canvas đang có khi đổi giao diện |
| `test_screener_ui.py` | Lọc cổ phiếu trên 40 dòng quét tổng hợp: kéo, gõ, phím mũi tên, hoàn tác; thêm điều kiện, bộ cột nhớ qua tải lại; bộ có sẵn, link chia sẻ, gợi ý khi hết mã; bộ lọc lưu kiểu cũ, cập nhật, lưu mới; màn 390px và 768px không tràn ngang, phễu dạng hộp thoại; điện thoại vuốt dọc trên biểu đồ phân bố thì cuộn, không đổi khoảng; số mã khớp từng phiên, mã mới khớp, xem phiên cũ, lỗi tải có Thử lại; xem nhanh bằng chuột, bàn phím, điện thoại; bản đồ khoanh vùng rồi lọc, lưới biểu đồ; bật tắt báo ở chuông, mở tin rồi mở lại bộ lọc; nội dung file CSV; màn 320px không tràn ngang |
| `test_paper_info_ui.py` | Popup Thông tin mã trên biểu đồ Đặt lệnh: số cuối phiên của DEMO, giá trực tiếp của FPT (API giả lập), vừa bốn cỡ màn không phải cuộn, giải thích, Thu gọn, Cách đọc số liệu, tải lỗi có Thử lại, đổi mã giữ số cũ, màn 390px và 360px |
| `test_paper_rules_ui.py` | Tab Quy tắc bán ở trang Đặt lệnh: lọc theo trạng thái, tìm mã, chi tiết một mã, Mở rộng, thêm, sửa, xóa quy tắc trên DEMO, mở phiếu bán, tải lỗi có Thử lại, màn 390px không tràn ngang, khay tự nâng rồi trả về |
| `test_contest_race_ui.py` | Đường đua của giải tháng: tua, phát lại, thứ hạng, so găng, đóng băng không lộ hạng mới, giải chưa xếp hạng, sắp mở, điện thoại không tràn ngang |
| `test_wyckoff_chart_ui.py` | Biểu đồ trang Phương pháp Wyckoff: không dựng lại, không trống vùng nến khi rê chuột, đổi tab, bật tắt lớp, thu gọn cột; tự vẽ lại khi canvas bị xóa; cuộn trang thì Watchlist và cột Chẩn đoán không đè lên các tab |
| `test_mfa_ui.py` | Hai lớp (#78), tài khoản không gói: bật bằng mã tính từ khóa nhập tay, 10 mã khôi phục, nút Xong chỉ bấm được sau khi đánh dấu đã lưu; thiết bị khác đăng nhập qua bước hai; cuối test tắt hai lớp (hộp thoại Xác nhận lại nhận một mã khôi phục). Máy chủ test đặt `WYCKOFF_MFA_ENFORCE=0` nên admin không bị chặn |
| `test_landing_ui.py` | Trang giới thiệu: khách thấy tiêu đề, lộ trình 5 trạm, nút Bắt đầu học miễn phí tới `/dang-ky`, mở được câu hỏi đáp; nút nền Sáng / Tối đổi `data-theme` và tải lại vẫn giữ (cookie); đã đăng nhập thấy "Vào ứng dụng"; màn 375px không tràn ngang |
| `test_today_ui.py` | Trang Hôm nay: mã ở Nắm giữ có một dòng trong Mã của bạn, bấm mở Đặt lệnh; tài khoản không gói vẫn xem được trang; màn 390px không tràn ngang; một phần lỗi thì phần khác vẫn hiện, mất kết nối giữ số cũ rồi tải lại được |
| `test_menu_ui.py` | Menu trái (#71): ở `/` không có mục con của Danh mục; ở `/danh-muc/theo-doi` có Nắm giữ, Theo dõi, Giả lập mua bán (không admin nên không có Sổ lệnh), mục đang xem có `aria-current`; màn 390px không có mục con, hàng tab Danh mục vẫn dùng được |

`tests/test_seed_demo.py` kiểm tra phần chặn database ở máy khác và việc chạy seed hai lần cho cùng một trạng thái. File này nằm trong `pytest -q`, không cần trình duyệt.

## Viết test mới

- Tìm phần tử theo role và nhãn (`get_by_role`, `get_by_label`), giống cách trình đọc màn hình thấy trang. Thiếu nhãn thì thêm `aria-label` cho giao diện, không dùng class CSS.
- Dùng fixture `page` (có gói, dữ liệu seed), `free_page` (không gói), `anon_page` (chưa đăng nhập).
- Test đổi cài đặt không nằm trong `reset_demo` (ví dụ công tắc thông báo) thì tự trả về như cũ ở cuối test.
- Không thêm thao tác gửi ra ngoài: máy chủ test không có bot Telegram, SMTP hay cổng thanh toán thật.

## Người dùng ảo trên server thật

`scripts/smoke_journey.py` chạy hành trình chính trên một server đang chạy (Azure) bằng một tài khoản người dùng thường:
bài học đầu và quiz, bật cảnh báo email, đặt lệnh LO mua 100 cổ phiếu ở giá trần (khớp theo giá thị trường), thêm quy tắc
"đóng cửa dưới SMA" cho mã đang ở dưới đường để có cảnh báo sau phiên. Khác `tests_ui/`, script này ghi dữ liệu thật vào
server và không chạy trong CI.

Đăng ký, xác minh email và nhập mã mời làm tay một lần, nên dùng địa chỉ riêng (ví dụ `ten+test01@gmail.com`). Tài khoản
thử tính vào `WYCKOFF_INVITE_CAP` và số liệu phễu. Mật khẩu lấy từ `WYCKOFF_E2E_PASSWORD` hoặc gõ khi được hỏi.

```bash
python scripts/smoke_journey.py dat --url https://wyckoff.example.com --dry-run
python scripts/smoke_journey.py dat --url https://wyckoff.example.com        # trước 14:45 ngày giao dịch
python scripts/smoke_journey.py kiem-tra --url https://wyckoff.example.com   # sau 16:30 ngày khớp lệnh
```

- `dat` chạy lại được: đã có cổ phiếu hoặc lệnh chờ thì không đặt thêm. Mã đã đặt ghi ở `output/smoke_journey.json`.
- `kiem-tra` báo lệnh đã khớp chưa, tin ở chuông và trạng thái quy tắc; email hay Telegram vẫn phải mở hộp thư xem.
- Mỗi quy tắc chỉ báo một lần cho mỗi lần nắm giữ: muốn thử lại cảnh báo thì bán hết hoặc đổi mã (`--ma`).
- Lỗi thì ảnh màn hình ở `output/smoke_journey_loi.png`.
- Chưa tải Chromium của Playwright thì script dùng Microsoft Edge đã cài.
