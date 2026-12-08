# Hướng dẫn cho Codex

## Dự án

- Phân tích cổ phiếu Việt Nam theo phương pháp Wyckoff. Engine Python tính sự kiện, pha, giai đoạn và độ tin cậy; LLM chỉ diễn giải. API dùng FastAPI; giao diện dùng Next.js.
- Viết code, comment, tài liệu và giao diện bằng tiếng Việt; giữ thuật ngữ Wyckoff bằng tiếng Anh (SC, AR, Spring, SOS...).
- Hiển thị số và ngày theo định dạng Việt Nam (`1.725,36`, `06/11/2026`). Giá phân tích tính theo nghìn đồng đã điều chỉnh.
- Chạy trên Windows. Mã `DEMO` dùng dữ liệu tổng hợp từ `wyckoff/synthetic.py`, không cần mạng.
- Giá ngày lấy trực tiếp từ DNSE qua `wyckoff/data/dnse_ohlc.py`; `vnstock` 6 chỉ là nguồn dự phòng và dùng cho `Config()`/`backtest.py`. Server chỉ đọc CSV trong `cache/`.

## Build & Test

- Python: `pytest -q` chạy test mặc định, không gọi mạng. Test có database dùng Postgres qua Docker hoặc `WYCKOFF_TEST_DATABASE_URL`.
- Chạy test theo vùng trước khi hoàn tất: `pytest -q tests/test_<vùng>.py`. Test giao diện Playwright: `pytest -q tests_ui` (cần `requirements-ui.txt`, Chromium, build của `web/` và API).
- Web: từ `web/`, chạy `npm run typecheck`, `npm run lint`, `npm run build`. Chạy giao diện phát triển bằng `npm run dev`.
- Chạy demo CLI: `python run.py --demo`. Chạy API: `python serve.py --no-llm`.
- `python scripts/check.py` đang tắt theo yêu cầu của người dùng; chỉ chạy khi người dùng yêu cầu.
- Không thêm test phụ thuộc mạng. Thêm dependency Python cần cho test vào `requirements-prod.txt`.

## Code Style & UI/UX

- Dùng các hàm định dạng `web/lib/format.ts` và `wyckoff/fmt.py`; không định dạng số tùy tiện trong component. Giá trị thiếu hiển thị `—`. Quy tắc giao dịch có thể dùng định dạng bảng điện riêng theo `docs/paper-trading.md`.
- Lấy màu từ token trong `web/app/globals.css`; không hard-code mã màu trong component. Dùng lại `web/components/ui` trước khi tạo thành phần mới và hỗ trợ màn hình hẹp.
- Giao diện chỉ hiển thị số liệu API; không tự tính chỉ báo hoặc sự kiện Wyckoff. Ngoại lệ: lọc cổ phiếu xử lý kết quả quét đã lưu.
- Giao diện chỉ mô tả trạng thái và quy tắc đã đạt hay chưa. Không khuyến nghị mua bán hoặc xếp hạng “mã tốt nhất”.
- Giữ ổn định layout của khung đặt lệnh: giữ dữ liệu hiển thị cũ khi đổi mã đến khi dữ liệu mới tải xong; đặt badge, thông báo và công tắc trong slot chiều cao cố định.
- Mọi thao tác có tác động bên ngoài phải yêu cầu xác nhận rõ ràng (`{confirm: true}`); giữ `--dry-run` cho script có tác động bên ngoài.

## Architecture

- `wyckoff/`: engine, dịch vụ dữ liệu, API và các store. `wyckoff/pipeline.py::analyze` tạo pipeline chỉ báo → swing → trading range → sự kiện → pha A–E → giai đoạn → đánh giá lại.
- `wyckoff/detectors/`, `indicators/`, `backtest/`: phát hiện sự kiện, chỉ báo và kiểm định. `result.events`/`result.phases` là nhật ký causal, nguồn duy nhất cho backtest và độ tin cậy.
- `wyckoff/agent/`: payload JSON tất định, gọi LLM, kiểm tra đầu ra; sai thì thử lại một lần rồi dùng báo cáo mẫu. Mọi con số LLM nhắc tới phải có sẵn trong payload.
- `wyckoff/web/`: FastAPI, xác thực, view model và API. `wyckoff/db.py` dùng Postgres; migration theo module, không sửa migration đã phát hành.
- `web/`: Next.js 16 App Router, React 19, Tailwind 4, `lightweight-charts`. Trình duyệt gọi `/api/*` qua rewrite của Next tới FastAPI. Khai báo kiểu API trong `web/lib/types.ts`, hàm gọi API trong `web/lib/api.ts`.
- `config/`: YAML và dữ liệu cấu hình; `docs/`: đặc tả, định nghĩa sự kiện/giai đoạn và hướng dẫn tính năng; `scripts/`: tác vụ vận hành/kiểm định; `tests/`, `tests_ui/`: test Python và Playwright.
- Ngưỡng engine phải khai báo trong dataclass `wyckoff/config.py`. Dashboard và `run.py` dùng `config/v3.yaml`; giữ mặc định `Config()`, `config/default.yaml` và `backtest.py` để tái lập kết quả cũ.
- Khi đổi API/view model, cập nhật `web/lib/types.ts` và tài liệu giao diện/API trong `docs/handoff-dashboard.md`.

## Workflow & Constraints

- **Không look-ahead:** kết quả phiên `i` chỉ dùng dữ liệu đến phiên `i`; sự kiện chỉ có hiệu lực từ `confirmed_idx`. Không dùng dữ liệu tương lai, rolling centered, hoặc cực trị toàn chuỗi để quyết định tại thời điểm. Bỏ nến hôm nay nếu chạy trước 15:00 giờ Việt Nam.
- Giữ nguyên tính chất “chỉ ghi nhận” của lifecycle, distribution, stages và revision: không để chúng làm đổi pha, độ tin cậy hoặc backtest. Revision dùng dữ liệu tương lai chỉ để hiển thị.
- Không gửi dữ liệu danh mục, số lượng, giá vốn, lãi/lỗ hay bí mật tài khoản cho LLM, log hoặc thông báo Telegram. Mọi dữ liệu người dùng phải truy vấn theo `for_user`; bí mật lưu qua `SecretStore`.
- Chỉ cộng hạn đăng ký sau khi webhook có chữ ký hợp lệ và số tiền khớp đơn. Không bật cổng thanh toán thật hoặc tích hợp giao dịch thật theo mặc định.
- Test bất biến look-ahead phải luôn xanh: `test_no_lookahead`, `test_lifecycle_no_lookahead`, `test_point_in_time_ignores_future`. Không sửa, bỏ qua hoặc nới chúng để làm test xanh.
- Khi đổi event, phase, stage hoặc revision, cập nhật tài liệu tương ứng: `docs/event-definitions.md`, `docs/stage-definitions.md`, `docs/revision-rules.md`.
- Giả thuyết mới phải được đăng ký trước khi chạy số liệu và kiểm định placebo/vị trí giá theo `docs/h8-investigation.md`; dùng `wyckoff/backtest/placebo.py`. Giữ `config/h*.yaml` ở trạng thái tắt để tái lập kết quả.
- Tính năng mới trong `docs/roadmap.md` cần kế hoạch hoặc mockup được duyệt trước khi code. Khi hoàn tất, cập nhật roadmap theo quy ước hiện có.
- Tạo nhánh dạng `<loại>/<mô-tả>` chữ thường, không dấu, nối bằng gạch ngang; dùng `feat/`, `fix/`, `improve/`, `refactor/`, `docs/`, `test/`, `ci/` hoặc `chore/`. Đưa mọi thay đổi vào `main` qua PR; không push thẳng lên `main`.
- Giữ CRLF khi sửa tài liệu/README đang dùng CRLF; tránh `sed -i` làm mất `\r`.
- Đọc tài liệu đúng vùng trước khi thay đổi: `docs/handoff-dashboard.md`, `docs/database.md`, `docs/accounts.md`, `docs/deploy.md`, `docs/paper-trading.md` và các tài liệu tính năng liên quan.

## Quy tắc con đề xuất

Repo có các vùng lớn với quy tắc chuyên biệt. Tách các chi tiết theo vùng thành `web/AGENTS.md` (UI, format, layout, kiểm tra web), `wyckoff/AGENTS.md` (engine, dữ liệu, quyền riêng tư, LLM, database) và `tests/AGENTS.md` (fixture, offline, Postgres, bất biến). Giữ file gốc này làm quy tắc chung.
