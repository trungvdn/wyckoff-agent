# Gói đăng ký

Roadmap #35. Người dùng đăng ký gói ngày, tháng hoặc năm, xem hạn dùng, gia hạn, thanh toán bằng mã VietQR và xem phiếu thu.

Trạng thái ngày 12/11/2026, giai đoạn 1:

- Mặc định chạy **cổng giả lập** (`sandbox`): không có tiền thật, mã QR không quét được bằng ứng dụng ngân hàng. Cổng thật PayOS có sẵn nhưng tắt, bật bằng cờ ([PayOS](#payos)).
- Chưa có đăng ký tài khoản (#34). Gói gắn với tài khoản đăng nhập duy nhất (`WYCKOFF_AUTH_USER`); chưa bật đăng nhập thì là tài khoản `local`.
- Từ 01/12/2026 chưa mở bán cho người dùng thường: nút cần gói thành chữ vàng "Sắp ra mắt", ẩn Gói dịch vụ và hóa đơn trong menu tài khoản ([Mở bán](#mở-bán)). Admin vẫn thấy đủ để kiểm thử.
- Tính năng chia theo hạng gói từ #36 (13/11/2026): xem [Phân quyền](#phân-quyền). Hạn mức hỏi Agent theo hạng từ #41 ([llm-usage.md](llm-usage.md)).

## Thành phần

| File | Vai trò |
|---|---|
| `config/plans.yaml` | Danh sách gói: `id`, `name`, `days`, `price` (đồng, đã gồm thuế), `tier`, `enabled`, `badge`, `perks`; mục `tiers`: hạng quyền (#36) |
| `wyckoff/access.py` | Phân quyền theo hạng gói: đọc `tiers`, hạng của từng người dùng, đường dẫn API nào cần gì (#36) |
| `wyckoff/billing.py` | `BillingStore` (Postgres, docs/database.md): người dùng, đơn, các khoảng hạn dùng, phiếu thu, nhật ký thông báo thanh toán; quy tắc cộng hạn |
| `wyckoff/payments.py` | Cổng thanh toán: `SandboxGateway` (giả lập), `PayOSGateway` (thu tiền thật, mặc định tắt), kiểm tra chữ ký thông báo |
| `wyckoff/web/app.py` | Các route `/api/billing`, `/api/orders`, `/api/payments/webhook`, `/api/invoices` |
| `web/app/goi-dang-ky/` | Trang Gói dịch vụ và trang phiếu thu |
| `scripts/grant_plan.py` | Cộng hạn bằng tay từ dòng lệnh; trên giao diện dùng nút Gia hạn ở trang quản trị ([admin.md](admin.md)) |

## Quy tắc

**Hạn dùng.**
- Tính theo ngày lịch, giờ Việt Nam. Ngày hết hạn được dùng trọn ngày, tới 23:59.
- "Còn N ngày" có tính cả hôm nay. Từ 3 ngày trở xuống thì trạng thái là "Sắp hết hạn".

**Gia hạn.**
- Gói còn hạn: khoảng mới bắt đầu từ ngày sau ngày hết hạn, nên không mất ngày nào. Ví dụ đang hết hạn 27/11/2026, mua thêm gói tháng thì hạn mới là 27/12/2026.
- Gói đã hết hạn hoặc chưa có gói: tính từ ngày thanh toán.
- Không tự động trừ tiền. Người dùng chủ động gia hạn.

**Đơn.**
- Mỗi đơn chốt số tiền theo giá gói lúc tạo. Đổi giá trong `plans.yaml` không ảnh hưởng đơn đã tạo.
- Mã đơn là số `YYYYMMDDNNNN`, hiển thị dạng `DH-20261112-0001`. Nội dung chuyển khoản là `DH202611120001`: không dấu, không chứa thông tin cá nhân.
- Mã QR có hiệu lực 15 phút, sau đó đơn chuyển sang "Hết hạn QR".
- Tạo đơn mới thì đơn đang chờ của cùng người dùng bị hủy, để mỗi lúc chỉ có một mã QR còn hiệu lực.
- Tạo đơn cần thân JSON `{confirm: true}`.

**Ghi nhận thanh toán.** Chỉ cộng hạn khi cổng gửi thông báo có chữ ký HMAC-SHA256 hợp lệ và số tiền đúng bằng số tiền của đơn. Kết quả xử lý mỗi thông báo được ghi vào bảng `payment_events`:

| Kết quả | Xử lý |
|---|---|
| `credited` | Cộng hạn, tạo phiếu thu |
| `duplicate` | Cổng gửi lại thông báo cho đơn đã trả: không cộng thêm |
| `amount_mismatch` | Số tiền lệch: không cộng, đơn giữ trạng thái chờ |
| `unknown_order`, `wrong_gateway` | Bỏ qua |

Hai thông báo đến cùng lúc cho một đơn không cộng hạn hai lần, vì phần ghi chạy trong một giao dịch `BEGIN IMMEDIATE`. Đơn đã hết hạn QR hoặc đã hủy mà tiền vẫn về đúng số thì vẫn cộng hạn, vì người dùng đã trả tiền.

**Phiếu thu.**
- Số `HD-<năm>-<6 số>`, đánh tăng dần trong năm.
- Ghi nội dung gói, thời hạn, số tiền, mã giao dịch của cổng.
- Đây là chứng từ nội bộ, chưa phải hóa đơn điện tử theo Nghị định 123/2020. Hóa đơn điện tử thuộc giai đoạn 3.

## Cấu hình

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `WYCKOFF_PLANS` | `config/plans.yaml` | Danh sách gói, và hạn mức hỏi Agent theo gói (`ask_quota`, [llm-usage.md](llm-usage.md)) |
| `WYCKOFF_PAYMENT_GATEWAY` | `sandbox` | Cổng thanh toán: `sandbox` hoặc `payos` |
| `WYCKOFF_PAYMENTS_LIVE` | (trống) | Đặt `1` để cho phép cổng `payos` thu tiền thật. Đặt `payos` mà thiếu cờ hoặc thiếu khóa thì máy chủ không khởi động |
| `WYCKOFF_PAYOS_CLIENT_ID`, `WYCKOFF_PAYOS_API_KEY`, `WYCKOFF_PAYOS_CHECKSUM_KEY` | (trống) | Khóa kênh thanh toán PayOS. Đặt trong `.env`, trên VM lấy từ Key Vault (`/run/secrets`); không ghi log, không trả qua API |
| `WYCKOFF_PUBLIC_URL` | `http://localhost:3000` | Địa chỉ giao diện, để cổng chuyển người dùng về sau khi trả tiền |

`plans.yaml` sai định dạng (thiếu trường, `days` hoặc `price` không dương, trùng `id`, không còn gói nào bật) thì `serve.py` báo lỗi một dòng và không khởi động. Giá trong file hiện là giá ví dụ, đổi ngày 29/11/2026: tháng 79.000 đ (≈ 2.633 đ/ngày), năm 790.000 đ (≈ 2.164 đ/ngày, tiết kiệm 17% so với gói tháng). Trước đó: 15.000 đ, 199.000 đ, 1.990.000 đ; đơn đã tạo giữ số tiền cũ. Gói ngày (9.000 đ) ngừng bán cùng ngày (`enabled: false`): người đã mua giữ hạng `basic` tới hết hạn; cột đầu bảng giá là bản Miễn phí.

`badge` (chữ, ví dụ "Phổ biến nhất" ở gói tháng) và `perks` (danh sách chữ, ví dụ "Hỗ trợ ưu tiên & tính năng mới" ở gói năm) chỉ để hiện trên thẻ chọn gói, không đổi quyền; `perks` không phải danh sách thì `serve.py` không khởi động. Quyền thật của gói vẫn theo `tier`.

## Cổng giả lập (`sandbox`)

- Không gọi mạng. Khóa ký sinh ngẫu nhiên mỗi lần khởi động máy chủ.
- Nút "Giả lập đã thanh toán" (`POST /api/orders/{id}/simulate-paid`) dựng một thông báo giống cổng thật, ký bằng khóa đó rồi cho đi qua đúng đường kiểm tra chữ ký và cộng hạn như webhook thật.
- Route này trả 404 khi dùng cổng thật. Chỉ admin dùng được: người dùng khác, kể cả khách mời, nhận 403 `admin_required`, và `GET /api/billing` trả `can_simulate: false` nên giao diện ẩn nút.

## PayOS

`PayOSGateway` làm theo tài liệu PayOS. **Thu tiền thật**, nên mặc định tắt: phải đặt `WYCKOFF_PAYMENT_GATEWAY=payos`, `WYCKOFF_PAYMENTS_LIVE=1` và đủ ba khóa. Test không gọi mạng, chỉ kiểm tra chữ ký, số tiền lệch, thông báo lặp và lời gọi đăng ký webhook (bản giả).

- **Tạo link:** `POST https://api-merchant.payos.vn/v2/payment-requests` với header `x-client-id`, `x-api-key`. Chuỗi ký là `amount=…&cancelUrl=…&description=…&orderCode=…&returnUrl=…`, ký HMAC-SHA256 bằng checksum key. Kết quả nhận về gồm `checkoutUrl` và `qrCode`.
- **Webhook:** xếp các khóa của `data` theo bảng chữ cái, nối `k=v` bằng `&` (giá trị rỗng ghi `''`), ký HMAC-SHA256 bằng checksum key rồi so với `signature`. Hạn chỉ cộng qua `apply_payment` khi chữ ký đúng và số tiền khớp đơn.
- **Đường webhook công khai:** `POST /api/payments/webhook` nằm trong `PUBLIC_PATHS`, chỉ trả `{"success": true}`. Nếu hệ thống chạy sau Cloudflare Access thì tạo chính sách Bypass riêng cho đúng đường dẫn này; mọi đường khác vẫn khóa ([deploy.md](deploy.md)).
- **Các bước bật:**
  1. Lấy Client ID, API Key, Checksum Key ở kênh thanh toán PayOS; đặt vào `.env` hoặc Key Vault, kèm `WYCKOFF_PAYMENT_GATEWAY=payos` và `WYCKOFF_PAYMENTS_LIVE=1`, rồi khởi động lại api.
  2. Mở đường webhook ra internet (Cloudflare Bypass).
  3. Đăng ký webhook: `python scripts/payos_webhook.py --url https://<tên miền> --dry-run`, rồi bỏ `--dry-run` và thêm `--yes`. PayOS gọi thử địa chỉ khi đăng ký.
  4. Tạo một đơn gói nhỏ nhất, tự chuyển khoản số tiền thật và kiểm tra hạn dùng, phiếu thu, `payment_events`.
  5. Đối chiếu chuỗi ký với tài liệu mới nhất của PayOS nếu PayOS đổi quy cách.
- Chưa chạy thử với tài khoản PayOS thật (cập nhật ngày chạy thử vào đây khi có).

## Phân quyền

Roadmap #36. Mỗi gói thuộc một **hạng** (`tier` của gói trong `config/plans.yaml`, thiếu thì là `paid`). Hạng quy định hạn mức hỏi Agent, tính năng được dùng, các chương khóa học được đọc và số mã ở Nắm giữ, Theo dõi (#43). Không có gói còn hạn thì dùng hạng `free`.

| Phần | Không có gói (`free`) | Gói ngày (`basic`, ngừng bán 29/11/2026) | Gói tháng, năm (`paid`) |
|---|---|---|---|
| Hôm nay, Thị trường, trang cổ phiếu (1D, 1W), mục lục khóa học | ✓ | ✓ | ✓ |
| Hỏi Agent mỗi ngày / mỗi tháng | 5 / 50 | 10 / 300 | 50 / 1.000 |
| Phân tích Wyckoff: số mã khác nhau mỗi ngày (`analysis_max`, #94) | 5 | Không giới hạn | Không giới hạn |
| Kế hoạch của bạn theo từng mã và bước 3 tới 6 của popup Phân tích nhanh Wyckoff (`wyckoff_reading`, #106, [wyckoff-reading.md](wyckoff-reading.md)); bước 1, 2 và mã DEMO mở cho mọi hạng | — | ✓ | ✓ |
| Khóa học: chương 1 (slide, video, quiz, kiểm tra cuối chương) | ✓ | ✓ | ✓ |
| Khóa học: chương 2 trở đi | — | — | ✓ |
| Danh mục Nắm giữ, quy tắc bán, cảnh báo Nắm giữ qua Telegram và email (`portfolio`) | — (từ 29/11/2026) | ✓ | ✓ |
| Số mã ở Nắm giữ (`portfolio_max`) | — | Không giới hạn | Không giới hạn |
| Kênh nhận thông báo (liên kết Telegram, email) cho Đầu tư giả lập, Giả lập mua bán | ✓ | ✓ | ✓ |
| Danh sách theo dõi: số mã (`watchlist_max`, [watchlist.md](watchlist.md)) | 10 | 30 | 100 |
| Lọc cổ phiếu, bộ lọc đã lưu (`screener`) | — | ✓ | ✓ |
| Bài tập đánh dấu sự kiện (`exercises`) | — | ✓ | ✓ |
| Kết nối DNSE chỉ đọc (`broker`, [broker-dnse.md](broker-dnse.md)): tạm chỉ admin từ 28/11/2026 | — | — | — |
| Gói dịch vụ, tài khoản, văn bản pháp lý | ✓ | ✓ | ✓ |

Admin (trong `.env` hoặc `role = admin`) và máy chủ chưa bật đăng nhập dùng được mọi phần, hỏi Agent không giới hạn.

Hạng `guest` (gói Khách mời, #59) giống `paid` nhưng hỏi Agent 20 / 300: xem [Gói khách mời](#gói-khách-mời).

**Cấu hình.** Mục `tiers` của `config/plans.yaml`; đổi cách chia chỉ cần sửa file và khởi động lại API:

```yaml
tiers:
  free:  {name: Miễn phí, ask_quota: {per_day: 5, per_month: 50}, features: [], course_chapters: [1], portfolio_max: 1, watchlist_max: 10, analysis_max: 5}
  basic: {name: Gói ngày, ask_quota: {per_day: 10, per_month: 300}, features: [portfolio, screener, exercises], course_chapters: [1], watchlist_max: 30}
  paid:  {name: Đầy đủ, ask_quota: {per_day: 50, per_month: 1000}, features: [portfolio, screener, exercises], course_chapters: all, watchlist_max: 100}
```

- `features`: `portfolio`, `screener`, `exercises`, `broker`. `course_chapters`: `all` hoặc danh sách số chương.
- Tính năng không hạng nào mở (hiện là `broker`, chỉ admin): API trả 403 `plan_required` với thông báo "… tạm thời chỉ dành cho admin." thay vì gợi ý mua gói.
- `portfolio_max`, `watchlist_max`, `analysis_max`: số nguyên không âm; bỏ trống là không giới hạn. Đủ số mã thì thêm mã trả 409 `portfolio_full` hoặc `watchlist_full`.
- Bắt buộc có hạng `free`; `admin` là tên dành riêng. Gói trỏ tới hạng không có (hoặc tới `free`) thì `serve.py` không khởi động.
- Thiếu cả mục `tiers` thì dùng mặc định: `free` như bảng, `paid` mở mọi phần.

**Quy tắc.**
- Hạng tính theo kỳ hạn chứa hôm nay. Mua gói tháng khi gói ngày còn hạn: hôm nay vẫn là hạng của gói ngày, hôm sau mới sang `paid`.
- Hết hạn thì về `free`. Danh mục, danh sách theo dõi, quy tắc, bộ lọc, cài đặt cảnh báo, tiến độ học **không bị xóa**; gia hạn là dùng lại ngay.
- Có nhiều mã hơn giới hạn của hạng hiện tại (ví dụ hết gói khi đang giữ 5 mã): vẫn xem, sửa, xóa và nhận cảnh báo cho mọi mã, chỉ không thêm được mã mới.
- Gói tắt bằng `enabled: false`: người đã mua vẫn giữ hạng của gói đó tới hết hạn. Gói đã xóa khỏi file thì coi như hạng `paid`.
- Job `scripts/send_alerts.py` không báo phần Nắm giữ cho tài khoản mà hạng không có `portfolio` và không đổi trạng thái đã báo của phần đó; tài khoản không có cả vị thế giả định cần báo thì bỏ qua (ghi log, `--dry-run` in "bỏ qua"). Từ 29/11/2026 bản miễn phí không có `portfolio`: hết gói thì không nhận cảnh báo Nắm giữ, vẫn nhận tin Đầu tư giả lập, Giả lập mua bán nếu bật.

**API.** Middleware chặn theo đường dẫn (`wyckoff/access.py::requirement`), sau bước đăng nhập và đồng ý điều khoản:

| Đường dẫn | Cần |
|---|---|
| `/api/portfolio*`, `/api/rules*`, `/api/alerts*` (trừ `/api/alerts/settings`, `/api/alerts/telegram*`: kênh nhận mở cho mọi tài khoản) | `portfolio` |
| `/api/scan*`, `/api/filters*` | `screener` |
| `/api/courses/{khóa}/exercises*` | `exercises` |
| `/api/broker*` | `broker` |
| `/api/courses/{khóa}/{chương}-{bài}*`, `/api/courses/{khóa}/chapters/{chương}/*` | chương đó có trong `course_chapters` |

Không đủ quyền: 403 `{detail, code: "plan_required", feature, chapter}`. `detail` ghi gói nào mở được, ví dụ "Chương 5 của khóa học cần Gói tháng hoặc Gói năm."; gói nào cũng mở được thì ghi "cần một gói dịch vụ". `/api/subscription` và `/api/billing` có thêm `access` `{tier, tier_name, features, course_chapters, portfolio_max, watchlist_max}`; `/api/billing` có thêm `free` `{name, access}` (quyền của bản Miễn phí cho cột đầu bảng giá); mỗi gói trong `/api/plans` có `access` `{tier_name, ask_per_day, features, course_chapters, portfolio_max, watchlist_max}`. Mục lục khóa học đánh dấu `locked` cho chương chưa mở.

**Giao diện.**
- Trang cần gói hiện thẻ "Cần gói dịch vụ" với lý do và nút Xem các gói, không chuyển trang. Trang Hôm nay hiện dòng tương tự trong từng khối.
- Menu trái có biểu tượng khóa cạnh Lọc cổ phiếu và Danh mục khi gói chưa mở (Danh mục khóa với bản miễn phí từ 29/11/2026; trang Theo dõi bên trong vẫn mở).
- Mục lục khóa học: chương chưa mở có biểu tượng khóa và dòng "Gói hiện tại chưa mở chương này".
- Bảng giá có cột Miễn phí (không chọn được, nhãn Đang dùng hoặc Mặc định) và các gói đang bán. Mỗi thẻ ghi lượt hỏi Agent mỗi ngày, chương khóa học, tính năng, số mã ở Nắm giữ và Theo dõi; phần chưa có ghi ✕. Rê chuột vào dòng ✕ ở cột Miễn phí thì hiện ổ khóa và tên gói mở được, bấm thì chọn gói đó ở thanh thanh toán.
- Thêm mã khi đã đủ: hộp thêm mã ở Nắm giữ, ô thêm mã và nút Theo dõi hiện lời nhắn kèm link Xem các gói.

## Giới hạn mã xem phân tích

Roadmap #94, duyệt ngày 29/11/2026. Hạng có `analysis_max` (bản miễn phí: 5) chỉ xem được phân tích Wyckoff của chừng ấy mã khác nhau mỗi ngày, giờ Việt Nam, đặt lại lúc 00:00. Gói tháng, gói năm, khách mời, gói ngày và admin không giới hạn, không ghi gì.

- **Tính là một lượt:** lần đầu trong ngày một mã được trả phân tích ở `GET /api/analysis/{mã}` (trang cổ phiếu), `/api/analysis/{mã}/quick` (popup Wyckoff ở Đặt lệnh), `GET /api/explanation/{mã}`, hoặc được hỏi ở `POST /api/ask` (mọi mã trong câu hỏi so sánh, cả nhóm cùng được hoặc cùng bị từ chối). Xem lại, đổi khung, tải lại, hỏi tiếp về mã đã xem đều không tính thêm.
- **Không tính:** mã `DEMO`, chỉ số (VN-Index…), trang Thị trường, Đầu tư giả lập (biểu đồ, Bảng giá, tab Thông tin không dùng engine Wyckoff), khóa học, thêm mã vào Theo dõi. Mã không có dữ liệu báo lỗi trước, không tính.
- **Quá số mã:** 403 `{detail, code: "view_limit"}`, ví dụ "Bản miễn phí xem phân tích Wyckoff tối đa 5 mã mỗi ngày (hôm nay: AAA, BBB, CCC, DDD, EEE). Gói tháng hoặc Gói năm cho xem thêm mã." Hỏi Agent bị chặn thì không giữ lượt hỏi; diễn giải bị chặn trước khi gọi LLM.
- **Theo dõi:** `GET /api/watchlist` chỉ trả giai đoạn, pha, mức gần nhất, thay đổi trong phiên cho mã đã xem hôm nay; mã khác có `locked: true`, các trường đó là `null`, giá và % ngày vẫn có.
- **Lưu trữ:** bảng `user_symbol_views (user_key, day, symbol, first_at)` (`wyckoff/symbol_views.py`); kiểm và ghi trong một giao dịch có khóa theo người dùng nên hai yêu cầu cùng lúc không vượt số mã. Chỉ lưu mã và ngày, dòng cũ hơn 30 ngày xóa khi ghi.
- **API:** `access` của `/api/subscription`, `/api/billing` có `analysis_max` và `analysis_today` (mã đã xem hôm nay, `null` khi không giới hạn); mỗi gói trong `/api/plans` có `access.analysis_max`.
- **Giao diện:** trang cổ phiếu có dòng "Đã xem N/5 mã hôm nay"; quá số mã thì thẻ lý do kèm link mở lại các mã đã xem và nút Xem các gói. Ô tìm nhanh (Ctrl K) gắn nhãn Đã xem. Theo dõi hiện ổ khóa "Chưa xem phân tích hôm nay · Xem (tính 1 mã)". Bảng giá ghi "Phân tích Wyckoff: 5 mã/ngày" hoặc "không giới hạn".
- Link tới trang cổ phiếu chỉ tải trước khung chờ `loading.tsx` (route động), không gọi phân tích, nên link hiện trên màn hình không tính lượt; link ở Theo dõi đặt thêm `prefetch={false}`.

## Gói khách mời

Roadmap #59. Tài khoản đăng ký bằng mã mời được gói **Khách mời** khi xác minh email ([luồng](accounts.md#mã-mời-qua-email)).

- Khai báo ở mục `guest` của `config/plans.yaml` (`name`, `days`, `tier`), tách khỏi `plans` nên không có giá, không hiện ở bảng giá và không mua được. `guest` là id dành riêng, không dùng cho gói bán.
- Hạng `guest`: mọi tính năng và mọi chương khóa học, hỏi Agent 20/ngày, 300/tháng, Theo dõi tối đa 100 mã. Quản trị vẫn chỉ cho admin.
- Cộng một lần cho mỗi tài khoản bằng `BillingStore.grant` với nguồn `guest`, số ngày theo mã mời (mã gửi theo yêu cầu dùng `days` của mục `guest`, mặc định 7). Không tạo đơn hay phiếu thu, không vào doanh thu.
- Menu hiện "Khách mời · còn N ngày" ở chỗ mục Quản trị (màn hẹp: hàng đầu trang; từ 1280px: cuối cột trái, thay ô gói). Trang Gói dịch vụ vẫn hiện gói hiện tại là Khách mời và hạn dùng.
- Mua gói khi còn hạn khách mời thì hạn mới nối tiếp sau ngày hết hạn như mọi lần gia hạn. Hết hạn thì về hạng `free`, không xóa dữ liệu. Không tự gia hạn khách mời; admin cộng thêm bằng nút Gia hạn (gói thường).

## Mở bán

Roadmap #96, 01/12/2026. Mục tiêu: chưa bán gói cho người dùng mới, hoàn thiện tính năng và chốt nguồn dữ liệu không vướng pháp lý ([data-source.md](data-source.md)) trước. Cờ `WYCKOFF_SALES_OPEN` (mặc định tắt) quyết định người dùng thường có thấy phần bán gói hay không; admin luôn thấy.

| Khi tắt cờ | Người dùng thường | Admin |
|---|---|---|
| Nút Xem các gói, Nâng cấp gói ở thẻ Cần gói dịch vụ, trang cổ phiếu, khóa học, Nắm giữ, Theo dõi, Hôm nay | Chữ vàng "Sắp ra mắt" (token `text-soon`) | Nút thật |
| Menu tài khoản: Gói dịch vụ và hóa đơn, dòng gói và hạn dùng | Ẩn | Hiện |
| Trang Tài khoản: tab Gói dịch vụ, nút chọn gói, thẻ gói đang dùng, link hóa đơn | Ẩn; thẻ đổi tên thành Hạn mức sử dụng | Hiện |
| `/goi-dang-ky`, `/goi-dang-ky/hoa-don/{id}` | Chuyển về trang Hôm nay | Vào được |
| `POST /api/orders` | 403 `sales_closed` | Tạo đơn |

- Cờ này chỉ ẩn phần bán. Hạng gói, hạn mức hỏi Agent, khóa chương và hạn dùng đã cộng (khách mời, `grant_plan.py`) vẫn áp như cũ.
- `/api/subscription` và `/api/billing` có thêm `sales_open`; giao diện đọc cờ này ở `web/components/billing/UpgradeLink.tsx`.
- Hộp Mở tài khoản thật có cờ riêng `WYCKOFF_REFERRAL_OPEN`, xem [referral.md](referral.md#tạm-ẩn-với-người-dùng-thường).
- Mở bán: đặt `WYCKOFF_SALES_OPEN=1` rồi khởi động lại api.

## Bảo mật

- `/api/payments/webhook` là route duy nhất của tính năng này mở khi chưa đăng nhập, vì cổng gọi về không có cookie. Route chỉ nhận thông báo có chữ ký đúng, sai thì trả 400. Kết quả luôn là `{"success": true}`, không lộ dữ liệu đơn.
- Các route khác bị khóa như mọi `/api/*`. Người dùng chỉ thấy đơn và phiếu thu của chính mình.
- Không lưu hay ghi log khóa API, checksum key. `payment_events` chỉ lưu mã đơn, số tiền, mã tham chiếu và kết quả.

## Cộng hạn bằng tay

```bash
python scripts/grant_plan.py                        # hạn dùng của mọi tài khoản đã có
python scripts/grant_plan.py admin month            # cộng một gói tháng cho admin
python scripts/grant_plan.py admin day --days 7     # cộng 7 ngày
python scripts/grant_plan.py local month --dry-run  # chỉ in hạn mới
```

Cộng bằng tay theo cùng quy tắc nối tiếp hạn dùng, ghi nguồn là `manual`, không tạo đơn hay phiếu thu.

## Còn lại

- Đăng ký nhiều tài khoản (#34). Bảng `users` hiện chỉ có tên đăng nhập, #34 mở rộng tiếp.
- Dùng thử miễn phí N ngày, tin báo sắp hết hạn. Doanh thu và gia hạn bằng tay đã có ở trang quản trị ([admin.md](admin.md)).
- Chọn cổng thật và thu tiền thật, hóa đơn điện tử: giai đoạn 3.
- Chuyển sang Postgres cùng các DB khác (#39).
