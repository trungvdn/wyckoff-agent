---
paths:
  - "wyckoff/agent/**"
  - "tests/test_agent.py"
---

# Lớp LLM (`wyckoff/agent/`)

Nguyên tắc gốc: **code tính mọi con số, LLM chỉ diễn giải.**

## Payload (`payload.py`)

- Payload là JSON tất định: cùng `AnalysisResult` thì cùng payload (không phụ thuộc thời điểm chạy, thứ tự dict hay ngẫu nhiên). Cache diễn giải dựa vào điều này (`explain.py::cache_key`).
- LLM cần nhắc tới con số nào thì con số đó phải được tính sẵn và đưa vào payload. Không yêu cầu LLM tự tính phần trăm, khoảng cách hay trung bình.
- Mức giá có ID (`confirm_0`, `invalidate_0`...) để LLM tham chiếu thay vì gõ lại số; sự kiện cũng tham chiếu bằng ID.
- Số làm tròn và định dạng bằng `wyckoff/fmt.py` (`vn_num`, `vn_ts`...), kiểu Việt Nam.
- Đổi cấu trúc payload thì tăng `PAYLOAD_VERSION` và ghi một dòng comment ngày + nội dung thay đổi như các phiên bản trước.
- **Không** đưa dữ liệu danh mục (số lượng, giá vốn, lãi lỗ) hay bất kỳ thông tin riêng nào vào payload hoặc prompt.

## Prompt và kiểm tra (`prompts.py`, `validate.py`)

- Đổi prompt hoặc `OUTPUT_SCHEMA` thì tăng `PROMPT_VERSION` (và cập nhật giá trị kỳ vọng trong `tests/test_agent.py`).
- Thêm trường văn bản vào schema thì thêm vào `TEXT_FIELDS` để `validate.py` kiểm tra con số và ngày trong đó.
- Không nới các ngưỡng của `validate.py` (`_ABS_TOL`, `_FREE_INTS`...) chỉ để một câu trả lời lọt qua; sửa payload hoặc prompt thay vì vậy.
- Luồng lỗi giữ nguyên: sai kiểm tra thì gửi lỗi lại cho LLM thử thêm 1 lần, vẫn sai thì trả báo cáo theo mẫu (`report.py::template_explanation`). Mọi đường đi đều phải trả được kết quả khi không có mạng hay API key.
- Văn bản đầu ra: tiếng Việt, giữ thuật ngữ Wyckoff tiếng Anh (SC, AR, Spring, SOS...), viết "pha C" chứ không viết "phase C", ngày dd/mm/yyyy. Không khuyến nghị mua bán, dùng ngôn ngữ kịch bản ("nếu ... thì ...").

## Model và test

- Model mặc định ở `llm.py::DEFAULT_MODEL`. Đổi model hay tham số gọi API thì đọc skill `claude-api` trước.
- `complete_json(..., cached_prefix=...)`: phần ít đổi giữa các lần gọi (payload của hỏi đáp, #8) đứng trước và được gắn `cache_control`; giữ phần này tất định (`payload_json`), đưa lịch sử, câu hỏi, lỗi cần sửa vào `user` phía sau.
- Hỏi đáp nhiều mã (`ask.py`): đổi prompt, schema hay payload hỏi đáp thì tăng `ASK_VERSION`. Bảng `comparison` xếp theo thứ tự mã được nhắc, không xếp theo chỉ số nào (không xếp hạng mã).
- `complete_json(..., usage)` cộng token vào `Usage` (kể cả lần bị loại, lần bị cắt `max_tokens`); `answer_question` và `explain` trả `usage` trong kết quả để `wyckoff/llm_usage.py` ghi chi phí và tính lượt (#41). Thêm chỗ gọi LLM mới trong API thì ghi qua `UsageStore` như `/api/ask`, `/api/explanation`. Đổi model thì thêm giá vào `config/llm_prices.yaml`.
- Test dùng `FakeClient` trong `llm.py`, không bao giờ gọi API thật. Thêm luồng mới thì có test cho cả nhánh đúng, nhánh thử lại và nhánh về báo cáo theo mẫu.
