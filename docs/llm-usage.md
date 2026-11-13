# Chi phí LLM và hạn mức hỏi Agent

Roadmap #41. Đếm lượt hỏi Agent, token và chi phí của từng người dùng; chặn khi vượt hạn mức; báo cáo chi phí theo ngày. Trang quản trị (#42, [admin.md](admin.md)) đọc cùng dữ liệu này.

## Tóm tắt

- Mỗi lần hỏi Agent (`/api/ask`) hoặc diễn giải (`/api/explanation`) có gọi LLM ghi một dòng vào bảng `llm_usage`: người dùng, loại, model, số lần gọi, token, chi phí USD.
- Token cộng qua mọi lần gọi, kể cả lần bị `validate.py` loại rồi thử lại. Câu trả lời bị cắt (`max_tokens`) vẫn bị tính tiền nên vẫn được ghi.
- Bảng **không** lưu câu hỏi, câu trả lời hay mã cổ phiếu.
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
| POST | `/api/ask` | Thêm `quota` (cùng dạng `/api/usage`) vào kết quả; 429 `ask_quota_exceeded` khi hết lượt |

Ô Hỏi Agent trên trang cổ phiếu hiện "Còn 42/50 lượt hỏi hôm nay" (thêm số còn lại trong tháng khi ít hơn). Hết lượt thì nút Gửi bị khóa và hiện ngày đặt lại. Admin không thấy dòng này.

## Báo cáo

```bash
python scripts/llm_usage.py                     # 30 ngày gần nhất, theo ngày
python scripts/llm_usage.py --days 7 --by user  # theo người dùng
python scripts/llm_usage.py --by model
```

Chỉ đọc. Cột: số lượt hỏi được tính, số lần diễn giải có gọi LLM, số lần gọi API, các loại token, chi phí USD, dòng Tổng. Trên VPS: `docker compose run --rm api python scripts/llm_usage.py`.

## Dữ liệu

Bảng `llm_usage` (phần dữ liệu `llm_usage`, `wyckoff/llm_usage.py`): `user_key`, `kind` (`ask`, `explain`), `day` (ngày giờ Việt Nam), `created`, `model`, `source` (`llm`, `template`, `cache`), `calls`, `input_tokens`, `output_tokens`, `cache_write_tokens`, `cache_read_tokens`, `cost_usd`, `counted` (1 nếu tính vào hạn mức).

## Giới hạn

- Lượt đã giữ chỗ mà máy chủ dừng giữa chừng (trước khi ghi token) vẫn bị tính. Hiếm gặp, chấp nhận.
- Chi phí là ước tính theo bảng giá; số chính xác xem trên trang hóa đơn của Anthropic.
- Script sinh slide, quiz, video khóa học (`build_course.py`...) không ghi vào bảng này.
- Báo cáo trên giao diện: mục Lượt dùng và chi phí Agent của trang quản trị ([admin.md](admin.md)).
