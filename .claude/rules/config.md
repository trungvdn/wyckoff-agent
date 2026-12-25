---
paths:
  - "wyckoff/config.py"
  - "config/**"
  - "backtest.py"
  - "scripts/*_eval.py"
  - "scripts/h8_*.py"
  - "scripts/parallel_study.py"
---

# Cấu hình và kiểm định giả thuyết

## Cấu hình (`wyckoff/config.py`, `config/*.yaml`)

- Mọi ngưỡng là một trường trong dataclass của `config.py`, kèm comment ngắn bằng tiếng Việt nói ý nghĩa và đơn vị (ATR, x TB20, số phiên...).
- Giá trị mặc định của trường mới phải giữ nguyên hành vi cũ của `Config()`. `Config()`, `config/default.yaml` và `backtest.py` dùng để tái lập kết quả cũ, không được đổi theo.
- Muốn đổi hành vi cho dashboard và `run.py` thì ghi khóa đó vào `config/v3.yaml`. YAML chỉ ghi các khóa muốn đổi, không chép lại cả cấu hình.
- `load_config` báo lỗi khi gặp khóa sai; không tắt hay nới kiểm tra này.
- Module "chỉ ghi nhận" (vòng đời, phân phối, giai đoạn, revision) có nhóm cấu hình riêng; thay đổi các nhóm này không được làm đổi pha, tin cậy hay backtest.
- Đổi cấu trúc dataclass thì chạy `pytest tests/test_detectors.py -q` (có test nạp YAML và test từ chối khóa sai).

## Giả thuyết (`config/h*.yaml`, `scripts/h*_eval.py`)

- Các file `config/h*.yaml` là giả thuyết đã kiểm định và **không chấp nhận**: không bật, không gộp vào `v3.yaml`, không xóa (dùng để tái lập kết quả).
  Ngoại lệ duy nhất: `revision.spring_strict` của H10 bật trong `v3.yaml` theo quyết định của người dùng ngày 25/12/2026, để nhãn Spring khớp định nghĩa đã viết. Giao diện và tài liệu không được nói Spring có lợi thế; `config/h10.yaml` là bản chụp, không cập nhật theo `v3.yaml`.
- Giả thuyết mới đi theo thứ tự:
  1. Viết `docs/hN-preregistration.md` chốt quy tắc, tiêu chí đạt/không đạt và mẫu kiểm định **trước khi chạy số liệu**; người dùng duyệt trước.
  2. Viết `config/hN.yaml` và script kiểm định.
  3. Kết quả phải vượt kiểm định placebo và kiểm soát vị trí giá (`docs/h8-investigation.md`). Không đạt thì ghi kết quả vào tài liệu và giữ file ở trạng thái tắt. Dùng ba bản placebo chuẩn trong `wyckoff/backtest/placebo.py`, không tự viết cách xáo trộn mới.
  4. Viết test cho hàm chấm bằng dữ liệu tổng hợp và commit script **trước** khi chạy trên dữ liệu thật (mẫu: `tests/test_h9_eval.py`), để không sửa cách chấm sau khi đã thấy kết quả.
- Không chỉnh quy tắc sau khi đã thấy kết quả để làm nó đạt. Muốn thử biến thể thì đăng ký thành giả thuyết mới (`hNa`, `hNb`).
- Kết quả kiểm định chỉ mô tả lợi thế thống kê, không viết thành khuyến nghị mua bán.
