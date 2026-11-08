# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Phân tích cổ phiếu Việt Nam theo phương pháp Wyckoff: engine Python tính toàn bộ (sự kiện, pha, giai đoạn, tin cậy), LLM chỉ diễn giải; API FastAPI và giao diện Next.js. Code, comment, tài liệu và giao diện đều viết tiếng Việt; số hiển thị kiểu Việt Nam (`1.725,36`, `06/11/2026`), giá tính bằng nghìn đồng (đã điều chỉnh).

## Lệnh thường dùng

```bash
pytest -q                                   # toàn bộ test (~30 giây), không gọi mạng
pytest tests/test_scanner.py -q             # một file
pytest tests/test_detectors.py::test_no_lookahead   # một test
python run.py --demo                        # CLI trên dữ liệu tổng hợp -> output/
python run.py HPG --explain --no-llm        # báo cáo HTML, diễn giải theo mẫu
python backtest.py                          # event study (dùng Config() mặc định, không dùng v3.yaml)
python serve.py --no-llm                    # API http://127.0.0.1:8000/api/docs (không có --reload trừ khi truyền)
cd web && npm run dev                       # giao diện http://localhost:3000, cần serve.py đang chạy
cd web && npm run typecheck && npm run lint && npm run build
python scripts/sync_cache.py --no-upload    # cập nhật giá vào cache/
python scripts/scan_market.py [--no-update] # quét mọi mã cho trang Lọc cổ phiếu
python scripts/send_alerts.py --dry-run     # cảnh báo Telegram, chỉ in
```

Máy chạy Windows; mã DEMO dùng dữ liệu tổng hợp (`wyckoff/synthetic.py`) cho test và chạy không cần mạng. `vnstock` đang bị PyPI cách ly nên `pip install -r requirements.txt` trên máy mới có thể lỗi; server chỉ đọc CSV trong `cache/`.

## Kiến trúc

**Pipeline** (`wyckoff/pipeline.py::analyze`): chỉ báo → swing → trading range → sự kiện (SC/Spring/SOS, rồi PS/AR/ST/LPS/UTAD) → vòng đời sự kiện → pha A–E (state machine) → giai đoạn → lớp đánh giá lại (`wyckoff/revision.py`). Kết quả là `AnalysisResult`.

- **Nhật ký và đánh giá lại là hai lớp khác nhau.** `result.events` / `result.phases` là nhật ký causal tại từng thời điểm: backtest và điểm tin cậy dùng lớp này. `result.revision` đánh giá lại nhãn bằng dữ liệu về sau (tiềm năng → xác nhận → bác bỏ): dashboard vẽ theo lớp này. Nhiều module được ghi là "chỉ ghi nhận" (phía phân phối, giai đoạn, vòng đời, revision): chúng không được làm đổi pha, tin cậy hay kết quả backtest.
- **Chống look-ahead là bất biến:** `tests/test_detectors.py::test_no_lookahead` và `tests/test_lifecycle.py::test_lifecycle_no_lookahead` cắt dữ liệu tại nhiều thời điểm và đòi kết quả khớp với dữ liệu đầy đủ. Nến hôm nay bị bỏ nếu chạy trước 15:00 giờ VN.
- **Cấu hình:** mọi ngưỡng nằm trong dataclass `wyckoff/config.py`, YAML chỉ ghi khóa muốn đổi (khóa sai thì báo lỗi). Dashboard và `run.py` mặc định dùng `config/v3.yaml`; `Config()`, `config/default.yaml` và `backtest.py` giữ hành vi cũ để tái lập kết quả. Test web chạy trên `Config()` (`tests/conftest.py` đặt `WYCKOFF_CONFIG=""`). Các file `config/h*.yaml` là giả thuyết đã kiểm định và **không chấp nhận**, mặc định tắt.
- **LLM** (`wyckoff/agent/`): `payload.py` dựng JSON tất định; `explain.py` gọi Claude với structured outputs, `validate.py` kiểm tra (mọi con số và ngày trong văn bản phải có trong payload, ID mức giá và sự kiện phải tồn tại), sai thì thử lại 1 lần rồi về báo cáo theo mẫu. Code tính mọi con số, LLM không được tự tính.

**Lớp dịch vụ và web:**

- `wyckoff/service.py`: tải OHLCV theo khung (1W gộp từ 1D), `run_analysis`, bối cảnh thị trường (`load_market`, `prepare_index` để phân tích VN-Index một lần cho nhiều mã), `update_symbol` / `cached_symbols` dùng chung cho các script.
- `wyckoff/web/store.py`: `Settings` (biến môi trường `WYCKOFF_*`), `AnalysisStore` (cache trong bộ nhớ theo mã và khung, TTL), `scan_runner`. Tách khỏi `app.py` để job và script dùng được mà không dựng ứng dụng web.
- `wyckoff/web/viewmodel.py::build_view`: dựng JSON cho dashboard từ kết quả và payload, không tính thêm chỉ báo. Danh mục (`portfolio.py`), cảnh báo (`alerts.py`) và trình quét (`scanner.py`) đều đọc view model này thay vì đọc `AnalysisResult`.
- `wyckoff/web/app.py`: các route `/api/*`. Thao tác có tác động ra ngoài cần thân JSON `{confirm: true}` (gửi Telegram, bắt đầu quét).
- Dữ liệu cục bộ là SQLite trong `data/` (đã gitignore): `portfolio.db` (danh mục, quy tắc bán, trạng thái cảnh báo; schema tự migrate bằng `PRAGMA table_info` + `ALTER TABLE`) và `scanner.db` (kết quả quét theo phiên, bộ lọc đã lưu). Dữ liệu danh mục là thông tin riêng: không gửi cho LLM, tin Telegram không có số lượng hay giá vốn.

**Giao diện** (`web/`, Next 16 App Router, React 19, Tailwind 4): `page.tsx` là server component gọi API qua `WYCKOFF_API_URL`; phía trình duyệt gọi `/api/*` được `next.config.ts` rewrite sang FastAPI (không cần CORS). Token màu và breakpoint `wide` (> 1080px) khai báo trong `app/globals.css` (`@theme static`). Trang `/danh-muc` và `/loc-co-phieu` tự có hàng tiêu đề nên `Header` trả `null` ở hai trang này. Lọc cổ phiếu chạy ở trình duyệt (`web/lib/screener.ts`) trên kết quả quét đã lưu.

## Quy ước làm việc

- Tính năng mới trong `docs/roadmap.md`: trình bày kế hoạch hoặc mockup để người dùng duyệt **trước khi code**. Hoàn thành thì chuyển dòng sang mục "Đã xong", ghi ngày hoàn thành và link PR.
- Tài liệu theo tính năng: `docs/handoff-dashboard.md` (đặc tả giao diện và bảng API), `docs/screener.md`, `docs/alerts.md`, `docs/deploy.md`; định nghĩa và quy tắc ở `docs/stage-definitions.md`, `docs/revision-rules.md`, `docs/event-definitions.md`.
- Nguyên tắc sản phẩm (cuối `docs/roadmap.md`): hệ thống chỉ mô tả trạng thái và báo quy tắc đạt hay chưa, không xếp hạng "mã tốt nhất", không khuyến nghị mua bán. Giả thuyết mới phải vượt kiểm định placebo và kiểm soát vị trí giá (`docs/h8-investigation.md`).
- Nhiều file dùng CRLF: khi sửa bằng script, giữ nguyên kiểu xuống dòng của file.
