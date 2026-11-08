---
paths:
  - "wyckoff/detectors/**"
  - "wyckoff/indicators/**"
  - "wyckoff/backtest/**"
  - "wyckoff/pipeline.py"
  - "wyckoff/phases.py"
  - "wyckoff/phases_distribution.py"
  - "wyckoff/revision.py"
  - "wyckoff/stages.py"
  - "wyckoff/evidence.py"
  - "wyckoff/strength.py"
  - "wyckoff/market.py"
  - "wyckoff/config.py"
  - "config/**"
---

# Engine Wyckoff

## Chống look-ahead (bất biến, không được phá)

- Sự kiện, range và pha tại phiên `i` chỉ được dùng dữ liệu tới phiên `i`. Một sự kiện chỉ được dùng ở các bước sau kể từ `confirmed_idx`, không phải từ `idx`.
- Không dùng `shift(-n)`, `iloc[i + k]`, rolling có `center=True`, hay `max`/`min` trên cả chuỗi để quyết định tại một thời điểm.
- Sửa bất kỳ file nào ở trên thì chạy:
  ```bash
  pytest tests/test_detectors.py::test_no_lookahead tests/test_lifecycle.py::test_lifecycle_no_lookahead tests/test_backtest.py::test_point_in_time_ignores_future -q
  ```
  Test đỏ thì sửa code, **không** sửa test hay nới điều kiện so sánh.
- Nến hôm nay bị bỏ nếu chạy trước 15:00 giờ VN (`drop_incomplete_today`); đừng bỏ qua bước này ở chỗ tải dữ liệu mới.

## Nhật ký và lớp "chỉ ghi nhận"

- `result.events` / `result.phases` là nhật ký causal: backtest và điểm tin cậy chỉ đọc lớp này.
- Phía phân phối (`distribution.py`, `phases_distribution.py`), vòng đời (`lifecycle.py`), giai đoạn (`stages.py`) và `revision.py` là **chỉ ghi nhận**: không được làm đổi pha, tin cậy hay kết quả backtest. Không đưa sự kiện phân phối vào `result.events`.
- `revision` được dùng dữ liệu về sau để đánh giá lại nhãn, nhưng chỉ để hiển thị; không bao giờ đưa ngược vào pha hay backtest.

## Cấu hình

- Mọi ngưỡng mới là một trường trong dataclass ở `wyckoff/config.py`, không hard-code số trong detector.
- Giá trị mặc định của trường mới phải giữ nguyên hành vi cũ của `Config()`, để `backtest.py` và `config/default.yaml` tái lập được kết quả. Muốn đổi hành vi thì ghi khóa đó vào `config/v3.yaml`.
- YAML chỉ ghi khóa muốn đổi; khóa sai bị báo lỗi, đừng tắt kiểm tra này.
- Không bật các file `config/h*.yaml`: đó là giả thuyết đã kiểm định và không được chấp nhận. Giả thuyết mới phải vượt kiểm định placebo và kiểm soát vị trí giá (`docs/h8-investigation.md`) trước khi vào `v3.yaml`.

## Định nghĩa và tài liệu

- Định nghĩa sự kiện, giai đoạn và quy tắc đánh giá lại nằm ở `docs/event-definitions.md`, `docs/stage-definitions.md`, `docs/revision-rules.md`. Đổi logic thì cập nhật tài liệu tương ứng trong cùng thay đổi.
- Đổi trường trong `AnalysisResult` mà payload LLM hay view model dùng thì kiểm tra `wyckoff/agent/payload.py` và `wyckoff/web/viewmodel.py`.
