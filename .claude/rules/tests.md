---
paths:
  - "tests/**"
---

# Test (`tests/`)

## Không phụ thuộc bên ngoài

- Test không gọi mạng: không `vnstock`, không API Claude, không Telegram. Dữ liệu giá dùng mã DEMO / `wyckoff/synthetic.py` (fixture `ohlcv` và `ind` trong `conftest.py`) hoặc CSV tự ghi vào `tmp_path`.
- Chặn nguồn dữ liệu bằng `monkeypatch` cho hàm fetch ném lỗi (xem `_no_fetch` trong `test_offline.py`) khi cần chứng minh một luồng không gọi mạng.
- LLM dùng `FakeClient` (`wyckoff/agent/llm.py`); Telegram và các thao tác gửi ra ngoài phải được thay bằng bản giả.
- Database là Postgres qua fixture `db` / `db_url` (`pg_env` cho test dựng app bằng `Settings()`): mỗi test một schema riêng, không đụng database thật trong `.env` (conftest xóa `WYCKOFF_DATABASE_URL`). Test engine không dùng các fixture này để vẫn chạy khi không có Postgres. Cache phân tích không đọc `cache/` thật trừ khi test đó chính là test đọc cache và đã trỏ thư mục vào `tmp_path`.
- Không phụ thuộc giờ hệ thống: hàm có tham số `now` (ví dụ `drop_incomplete_today`) thì truyền `now` cố định.

## Cấu hình

- `conftest.py` đặt `WYCKOFF_CONFIG=""` nên test chạy trên `Config()` mặc định, không phải `config/v3.yaml`. Test cho hành vi của `v3.yaml` thì nạp file đó tường minh bằng `load_config`.
- Không sửa giá trị mặc định của `Config()` để test xanh: mặc định giữ hành vi cũ cho backtest.

## Viết test

- Lỗi tìm ra thì thêm test tái hiện đúng lỗi đó trước khi sửa.
- Không sửa, bỏ qua (`skip`) hay nới điều kiện của các test bất biến: `test_no_lookahead`, `test_lifecycle_no_lookahead`, `test_point_in_time_ignores_future`. Test đỏ nghĩa là code sai.
- Tên test và docstring viết tiếng Việt, mô tả hành vi mong đợi (theo kiểu các file sẵn có).
- Chạy nhanh trước khi xong: `pytest -q` (~30 giây); khi sửa một vùng thì chạy file test tương ứng trước.

## Test giao diện (`tests_ui/`)

- Playwright trên bản build của `web/` và API thật, tài khoản thử từ `scripts/seed_demo.py`, chỉ mã DEMO (`docs/ui-tests.md`). `pytest -q` không chạy thư mục này (`pytest.ini`); chạy bằng `pytest -q tests_ui` hoặc `python scripts/check.py`.
- Tìm phần tử theo role và nhãn, không theo class CSS. Fixture `page` đưa dữ liệu về trạng thái seed trước mỗi test; cài đặt nằm ngoài seed thì test tự trả về như cũ.
- Máy chủ test không đọc `.env` và không có khóa Telegram, SMTP, PayOS, Anthropic: không viết test gửi ra ngoài.
