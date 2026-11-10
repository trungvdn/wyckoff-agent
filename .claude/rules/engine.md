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

- Mọi ngưỡng mới là một trường trong dataclass ở `wyckoff/config.py`, không hard-code số trong detector. Quy tắc chi tiết ở `config.md`.

## Định nghĩa và tài liệu

- Định nghĩa sự kiện, giai đoạn và quy tắc đánh giá lại nằm ở `docs/event-definitions.md`, `docs/stage-definitions.md`, `docs/revision-rules.md`. Đổi logic thì cập nhật tài liệu tương ứng trong cùng thay đổi.
- Đổi trường trong `AnalysisResult` mà payload LLM hay view model dùng thì kiểm tra `wyckoff/agent/payload.py` và `wyckoff/web/viewmodel.py`.
- Định nghĩa lại một sự kiện thì thêm nhánh cho nó vào `scripts/event_explore.py` và ghi số đo thật so với placebo vào mục "Số đo khám phá", kể cả khi kết quả không vượt placebo.
