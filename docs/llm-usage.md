# Chi phí LLM và hạn mức hỏi Agent

Roadmap #41. Đếm lượt hỏi Agent, token và chi phí của từng người dùng; chặn khi vượt hạn mức; báo cáo chi phí theo ngày. Trang quản trị (#42, [admin.md](admin.md)) đọc cùng dữ liệu này.

## Tóm tắt

- Mỗi lần hỏi Agent (`/api/ask`) hoặc diễn giải (`/api/explanation`) có gọi LLM ghi một dòng vào bảng `llm_usage`: người dùng, loại, model, số lần gọi, token, chi phí USD.
- Token cộng qua mọi lần gọi, kể cả lần bị `validate.py` loại rồi thử lại. Câu trả lời bị cắt (`max_tokens`) vẫn bị tính tiền nên vẫn được ghi.
- Bảng **không** lưu câu hỏi, câu trả lời hay mã cổ phiếu.
- Hỏi Agent nhớ các lượt trước và so sánh được tới 3 mã trong một câu hỏi (#8, mục [Hội thoại nhiều lượt](#hội-thoại-nhiều-lượt)). Mỗi câu hỏi vẫn tính 1 lượt.
- Hạn mức chỉ áp cho hỏi Agent. Diễn giải dùng chung cho mọi người (cache theo mã và theo payload), nên chỉ ghi chi phí, không tính lượt.
- Trần chi phí toàn hệ thống trong ngày (tùy chọn): chạm trần thì mọi lượt hỏi và diễn giải chuyển sang trả lời theo mẫu.

## Hạn mức

Đặt trong `ask_quota` của từng hạng ở mục `tiers` của `config/plans.yaml` (#36, [subscription.md](subscription.md#phân-quyền)). Thiếu mục `tiers` thì dùng mặc định `free` 5/50, `paid` 50/1.000.

| Hạng | Điều kiện | Mỗi ngày | Mỗi tháng |
|---|---|---|---|
| `admin` | Admin trong `.env`, tài khoản có `role = admin`, hoặc máy chủ chưa bật đăng nhập | Không giới hạn | Không giới hạn |
| `paid` | Còn hạn gói tháng hoặc gói năm | 50 | 1.000 |
| `basic` | Còn hạn gói ngày | 10 | 300 |
| `free` | Không có gói còn hạn | 5 | 50 |

- Một lượt là một câu hỏi có ít nhất một lần gọi LLM được tính tiền, dù gọi 1 hay 2 lần.
- Không tính lượt khi: không có LLM (`WYCKOFF_NO_LLM`, thiếu `ANTHROPIC_API_KEY`), đã chạm trần chi phí, hoặc cả hai lần gọi đều lỗi API.
- Ngày và tháng tính theo giờ Việt Nam, đặt lại lúc 00:00 (đầu ngày, đầu tháng).
- Lượt được giữ chỗ trước khi gọi LLM, trong một giao dịch có khóa theo người dùng (`Conn.lock`), nên hai câu hỏi gửi cùng lúc không vượt hạn mức. Gọi xong thì ghi token; không có lần gọi nào thành công thì trả lại lượt.
- Hết lượt: `/api/ask` trả 429 `{detail, code: "ask_quota_exceeded"}` và không gọi LLM. `detail` ghi số lượt và lúc đặt lại.
- Trang và tính năng theo hạng gói: [subscription.md](subscription.md#phân-quyền).

## Hội thoại nhiều lượt

Roadmap #8 (`wyckoff/agent/ask.py`).

**Lịch sử.** Trình duyệt giữ lịch sử trong sessionStorage của tab (mỗi trang mã, khung một khóa) và gửi kèm câu hỏi mới; server không lưu câu hỏi hay câu trả lời. Đóng tab, bấm "Cuộc hỏi mới" hoặc Đăng xuất thì mất. API nhận tối đa 20 lượt nhưng chỉ dùng 6 lượt gần nhất (`MAX_HISTORY`); mỗi câu hỏi tối đa 500 ký tự, mỗi câu trả lời tối đa 1.800 ký tự. Lượt lỗi không vào lịch sử.

**Nhận ra mã.** Code tìm chữ in hoa 3–4 ký tự có trong danh sách mã của `cache/` (không gồm chỉ số; thêm `DEMO`), theo thứ tự: mã của trang, mã trong câu hỏi hiện tại, mã trong các câu hỏi trước (mới trước). Chỉ đọc câu hỏi, không đọc câu trả lời cũ. Tối đa 3 mã (`MAX_SYMBOLS`); mã thừa trả trong `dropped_symbols`. Thuật ngữ viết hoa (SC, AR, SOS, LPS, UTAD, ATR...) không tính là mã; mã trùng thuật ngữ, như `LPS`, chỉ tính khi viết "mã LPS". Mã được nhắc mà không phân tích được (thiếu nến...) thì trả 422 `unknown_symbol`, không gọi LLM, không tính lượt.

**Payload.** `build_ask_payload` ghép payload phân tích của từng mã (cùng khung với trang, không đổi `PAYLOAD_VERSION`) và bảng `comparison` do code tính: giai đoạn, pha, mức và điểm tin cậy, hỗ trợ, kháng cự, giá đóng cửa, % thay đổi 20 phiên, volume phiên cuối, khoảng cách tới hỗ trợ và kháng cự (ATR), ngày dữ liệu. Bảng xếp theo thứ tự mã được nhắc, không xếp theo chỉ số nào. Chuỗi gửi đi là `payload_json` (sắp khóa), nên cùng dữ liệu thì cùng chuỗi.

**Kiểm tra.** Ngoài các kiểm tra cũ (`style_issues`, độ dài, ID sự kiện):

- Câu trả lời được tách thành từng câu. Câu nhắc đúng một mã thì mọi con số và ngày phải có trong payload của mã đó; câu nhắc nhiều mã hoặc không nhắc mã nào thì kiểm theo hợp các payload. Câu "HPG và VCB lần lượt cách hỗ trợ 0,8 và 1,2 ATR" vì vậy chỉ được kiểm theo hợp.
- Số người dùng tự gõ, trong câu hỏi hiện tại và các câu hỏi trước, được phép nhắc lại. Số trong câu trả lời cũ thì không, vì dữ liệu có thể đã cập nhật.
- `event_ids` phải có dạng `"MÃ:id"` và thuộc `evidence_events` của đúng mã đó (khi chỉ có một mã, LLM được viết thiếu phần mã).
- Câu có "nên mua", "nên bán", "tốt nhất", "đáng mua", "đáng bán" bị loại.
- Độ dài tối đa tăng theo số mã (`answer_limit`): 1.200 ký tự cho một mã, cộng 300 cho mỗi mã so sánh (1.800 cho ba mã). Giới hạn được ghi trong yêu cầu gửi LLM.
- Tỉ lệ phải viết "5 trên 8": dạng "5/8" bị đọc là ngày 05/08 và bị loại.
- Sai thì gửi lỗi cho LLM thử thêm 1 lần; vẫn sai thì trả lời theo mẫu, ghép phần tóm tắt của từng mã.

**Lượt và chi phí.** Mỗi câu hỏi tính 1 lượt, dù có 1 hay 3 mã. Token và chi phí thực vẫn ghi vào `llm_usage` như trước. Khối payload đứng trước lịch sử và câu hỏi, được gắn `cache_control` (`complete_json(..., cached_prefix=...)`): câu hỏi tiếp theo trong vòng 5 phút, và lần thử lại, đọc phần payload từ cache với giá 0,1 × giá vào; lần ghi cache đầu tiên tính 1,25 ×. Prefix ngắn hơn ngưỡng tối thiểu của model thì API bỏ qua, không lỗi. Phân tích được làm mới (hết TTL, Phân tích lại) thì payload đổi và cache ghi lại.

Chạy thử với LLM thật ngày 16/11/2026 (`claude-sonnet-5-5`, dữ liệu `cache/` đến 13/11/2026, `config/v3.yaml`, script gọi thẳng `answer_question`), 4 lượt trên trang HPG: hỏi pha của HPG; so sánh với HSG và NKG; mã nào gần kháng cự hơn; "nên mua mã nào". Cả 4 lượt qua kiểm tra ngay lần gọi đầu, tổng 0,124 USD. Lượt so sánh 3 mã ghi 23.535 token vào cache (0,074 USD); hai lượt sau đọc lại từ cache, mỗi lượt khoảng 0,012–0,015 USD. Câu "nên mua mã nào" được trả lời bằng trạng thái từng mã, không chọn mã. Bản prompt trước đó (LLM viết `as_of`, `evidence_events`, "5/8", dài quá 1.200 ký tự, dùng id của `revision.events`) phải thử lại ở cả 4 lượt, một lượt về trả lời theo mẫu, tổng 0,171 USD.

Ước tính trên dữ liệu ngày 16/11/2026 (`payload_json` của từng mã, `config/v3.yaml`): một payload dài 7,7 nghìn ký tự (HPG) tới 15,9 nghìn ký tự (VCB), nên 3 mã kèm lịch sử khoảng 20–25 nghìn token vào, chưa tính cache.

## Bảng giá

`config/llm_prices.yaml` (đổi đường dẫn bằng `WYCKOFF_LLM_PRICES`): USD cho mỗi triệu token vào, ra, ghi cache, đọc cache. Lấy từ bảng giá model trong skill `claude-api` (bản 03/11/2026); ghi cache 5 phút tính bằng 1,25 × giá vào.

| Model | Vào | Ra | Ghi cache | Đọc cache |
|---|---|---|---|---|
| `claude-sonnet-5-5` (mặc định) | 2,00 | 10,00 | 2,50 | 0,10 |
| `claude-opus-5-5` | 4,00 | 20,00 | 5,00 | 0,20 |
| `claude-fable-5-2` | 8,00 | 40,00 | 10,00 | 0,20 |
| `claude-haiku-5-5` | 0,10 | 0,50 | 0,125 | 0,01 (tạm tính 0,1 × giá vào) |

- Chi phí được tính và lưu lúc ghi, nên đổi giá chỉ ảnh hưởng các lượt về sau.
- Model không có trong file: vẫn ghi token, chi phí để trống, log cảnh báo một lần. Báo cáo ghi số lượt "chưa có giá".
- Máy chủ không khởi động nếu bảng giá hoặc mục `tiers` sai định dạng (`serve.py`).

## Trần chi phí ngày

`WYCKOFF_LLM_DAILY_BUDGET_USD` (đọc từ biến môi trường hoặc `.env`; để trống hoặc `0` là không đặt). Tổng chi phí hôm nay của mọi người đạt trần thì:

- `/api/ask` và `/api/explanation` trả lời theo mẫu, không gọi LLM, không tính lượt;
- API ghi một dòng log cảnh báo kèm số đã chi.

Trần kiểm trước mỗi lượt, nên lượt cuối cùng có thể làm tổng vượt trần một chút.

## API

| Phương thức | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/usage` | Hạn mức hỏi Agent của người đang đăng nhập: `{tier, unlimited, day, month}`; `day`, `month` có `used`, `limit`, `remaining` (`null` khi không giới hạn), `resets` (ngày đặt lại) |
| POST | `/api/ask` | Thêm `quota` (cùng dạng `/api/usage`) vào kết quả; 429 `ask_quota_exceeded` khi hết lượt. Lịch sử, nhiều mã: [Hội thoại nhiều lượt](#hội-thoại-nhiều-lượt), bảng API đầy đủ ở [handoff-dashboard.md](handoff-dashboard.md) |

Ô Hỏi Agent trên trang cổ phiếu hiện "Còn 42/50 lượt hỏi hôm nay" (thêm số còn lại trong tháng khi ít hơn). Hết lượt thì nút Gửi bị khóa và hiện ngày đặt lại. Admin không thấy dòng này.

## Báo cáo

```bash
python scripts/llm_usage.py                     # 30 ngày gần nhất, theo ngày
python scripts/llm_usage.py --days 7 --by user  # theo người dùng
python scripts/llm_usage.py --by model
```

Chỉ đọc. Cột: số lượt hỏi được tính, số lần diễn giải có gọi LLM, số lần gọi API, các loại token, chi phí USD, dòng Tổng. Trên VPS: `docker compose run --rm api python scripts/llm_usage.py`.

## Dữ liệu

Bảng `llm_usage` (phần dữ liệu `llm_usage`, `wyckoff/llm_usage.py`): `user_key`, `kind` (`ask`, `explain`, `macro_summary`: Tóm tắt kỳ này của trang Vĩ mô do `sync_macro.py` viết, `user_key` là `system`, [macro.md](macro.md#tóm-tắt-kỳ-này)), `day` (ngày giờ Việt Nam), `created`, `model`, `source` (`llm`, `template`, `cache`), `calls`, `input_tokens`, `output_tokens`, `cache_write_tokens`, `cache_read_tokens`, `cost_usd`, `counted` (1 nếu tính vào hạn mức).

## Giới hạn

- Lượt đã giữ chỗ mà máy chủ dừng giữa chừng (trước khi ghi token) vẫn bị tính. Hiếm gặp, chấp nhận.
- Chi phí là ước tính theo bảng giá; số chính xác xem trên trang hóa đơn của Anthropic.
- Script sinh slide, quiz, video khóa học (`build_course.py`...) không ghi vào bảng này.
- Báo cáo trên giao diện: mục Lượt dùng và chi phí Agent của trang quản trị ([admin.md](admin.md)).
