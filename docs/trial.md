# Chơi thử không cần đăng ký (#88)

Nhà đầu tư mới nhập một cái tên ở trang Bắt đầu (`/bat-dau`) rồi vào thẳng Đầu tư giả lập (#85, [paper-trading.md](paper-trading.md)), không cần email, số điện thoại hay mã mời. Chỉ cần đăng ký khi muốn giữ danh mục qua ngày hôm sau, hoặc dùng các mục khác.

## Tóm tắt

- Bật bằng `WYCKOFF_TRIAL=1` (biến môi trường hoặc dòng trong `.env` ở gốc repo, đọc như các biến đăng nhập; đổi xong phải khởi động lại `serve.py`), mặc định tắt. Cần máy chủ có bật đăng nhập (admin trong `.env`); chưa bật đăng nhập thì mọi người đã vào được sẵn.
- Phiên chơi thử là cookie `wyckoff_trial` (`HttpOnly`, `SameSite=Lax`), hết hạn 23:59:59 giờ Việt Nam của ngày bắt đầu. Database chỉ lưu bản băm SHA-256 của token.
- Mỗi phiên là một người dùng riêng `trial:<ngẫu nhiên>`: tài khoản tập luyện 100 triệu đồng tiền ảo (`config/paper.yaml`), lệnh, khớp, sổ cái, quy tắc bán của Đầu tư giả lập. Hai phiên không thấy dữ liệu của nhau.
- Không phải đồng ý Điều khoản và Chính sách quyền riêng tư để chơi thử. Khi đăng ký tài khoản thì vẫn đồng ý như trước ([legal.md](legal.md)).
- Tên trong code là `trial` để không trùng với gói Khách mời (`guest`, #59).

## Trang và menu

| Chỗ | Người chơi thử thấy |
|---|---|
| `/bat-dau` | Dòng "Tập đầu tư chứng khoán với 100 triệu tiền ảo", ô "Bạn tên là gì?" (1–24 ký tự) và nút Bắt đầu. Bấm xong thì sang `/dau-tu-gia-lap`. Cột phải là cụm giao diện sản phẩm minh họa (`web/components/trial/TrialShowcase.tsx`, số liệu dùng chung `DEMO_QUOTES` của trang giới thiệu): thẻ chính bảng giá 4 mã và phiếu lệnh nhanh (Mua / Bán, mã, khối lượng ±100, giá LO, sức mua, tổng tiền, phí + thuế tạm tính bằng `estimateOrder`), thẻ thông báo khớp lệnh gối góc trên phải, thẻ phân tích đa chiều và NAV gối góc dưới trái; hai thẻ nổi đổi theo mã đang chọn, lệnh không gửi đi đâu. Từ 1280px hai thẻ nổi `absolute`, hẹp hơn thì ba thẻ xếp dọc dưới ô tên. Máy chủ chưa bật chơi thử thì trang báo đang tạm đóng |
| Menu trái | Chỉ Đầu tư giả lập. Màn hẹp có link nhỏ Đăng nhập · Đăng ký ở góc phải thanh trên cùng; màn rộng có thẻ "Bạn đang chơi thử" cuối menu với cùng hai link |
| `/dau-tu-gia-lap/*` | Hàng chào "Chào {tên}!" trên hàng tab (`web/components/trial/TrialBar.tsx`): giờ giữ dữ liệu, ba nhãn mục mở thêm khi đăng ký (Học: khóa học đầu tư; Chơi: thử thách, giải đấu; Thị trường: VN-Index, vĩ mô) và nút Đăng ký miễn phí; link nhỏ Đăng nhập ở cạnh nút |
| Form Đặt lệnh | Dòng nhắc dưới nút Đặt lệnh: lệnh chơi thử khớp sau phiên (từ 15:10), không khớp trong phiên; link Đăng ký để khớp trong phiên (khớp trong phiên chỉ cho tài khoản đã đăng ký, `live_orders` loại `trial:%`) |
| Trang khác, gồm Thị trường (`/thi-truong/*`) | `proxy.ts` chuyển tới `/dang-ky` |
| `/dang-ky` | Đăng ký xong nhập mã gửi tới email ở `/kich-hoat`; dòng giới thiệu nói lệnh đã đặt sẽ chuyển sang tài khoản; link "Quay lại chơi thử" |
| `/dang-nhap` | Thêm link "Chơi thử Đầu tư giả lập" khi máy chủ bật chơi thử |

Người chưa đăng nhập mở `/` hoặc `/dau-tu-gia-lap` thì tới `/bat-dau` (khi bật chơi thử); trang khác vẫn tới `/dang-nhap`. Đang chơi thử mà mở `/bat-dau` thì tới `/dau-tu-gia-lap`; đã đăng nhập thì về trang Hôm nay (`/`).

## API

| Method | Đường dẫn | Ghi chú |
|---|---|---|
| POST | `/api/trial/start` | `{name, confirm: true}`. Đặt cookie phiên chơi thử, trả `{name, expires}`. 404 khi chưa bật, 409 khi đã đăng nhập, 422 khi tên không hợp lệ hoặc hết lượt, 429 khi một địa chỉ gọi quá 20 lần một giờ. Nằm trong `PUBLIC_PATHS`, không trả dữ liệu |
| GET | `/api/auth/session` | Thêm `trial` (`{name, expires}` hoặc `null`), `trial_enabled`, `trial_capital` (vốn ảo, đồng) |

Phiên chơi thử gọi được mọi route `/api/paper*`, `/api/notifications*` và `GET` thẻ chỉ số ở Bảng giá (`/api/market/indices-intraday`, `/indices-daily`), `/api/symbols`, `/api/stocks/{mã}/summary`. Route khác, gồm `/api/market` và `/api/macro*`, trả 401 với `code: "trial_limited"`; `lib/api.ts` không chuyển về trang đăng nhập với mã này. Người chơi thử không có gói, không qua kiểm tra đồng ý văn bản hay gói (#36).

## Đăng ký và nhận dữ liệu

- **Đăng ký từ phiên chơi thử:** không cần mã mời. Phiên được đánh dấu chờ tài khoản đó nhận (`claim_login`); người dùng vẫn chơi thử tiếp tới khi bấm link xác minh. Xác minh email xong (ở trình duyệt nào cũng được) thì dữ liệu Đầu tư giả lập của phiên chuyển sang tài khoản, cookie chơi thử bị xóa, phản hồi có `trial_claimed: true`.
- **Đăng nhập từ phiên chơi thử:** nhận dữ liệu khi tài khoản tập luyện của người đó chưa có lệnh nào; đã có lệnh thì giữ tài khoản thật, dữ liệu chơi thử bỏ lại cho job dọn. Phản hồi có `trial_claimed`.
- Chuyển là đổi `user_key` của các bảng Đầu tư giả lập (`PaperStore.claim`); tài khoản tập luyện trống của người nhận được đóng. Gói Khách mời không được cộng thêm khi đăng ký không có mã mời.
- Đăng xuất bỏ luôn phiên chơi thử.

## Giới hạn

| Giới hạn | Mặc định | Biến |
|---|---|---|
| Phiên mỗi địa chỉ IP mỗi ngày | 10 | `WYCKOFF_TRIAL_PER_IP` |
| Phiên toàn hệ thống mỗi ngày | 2.000 | `WYCKOFF_TRIAL_PER_DAY` |
| Gọi `/api/trial/start` mỗi địa chỉ | 20 lần một giờ | (cố định) |

Địa chỉ IP chỉ lưu bản băm. Tên khách bỏ ký tự điều khiển, gộp khoảng trắng, tối đa 24 ký tự.

## Dọn dẹp

Phiên hết hạn lúc 23:59 nhưng dữ liệu được giữ 7 ngày để người đăng ký kịp bấm link xác minh. Quá hạn mà chưa tài khoản nào nhận thì `scripts/purge_trials.py` xóa dữ liệu Đầu tư giả lập (lệnh, khớp, sổ cái, quy tắc, sự kiện) và dòng phiên. Chạy lặp an toàn, ghi log ở `output/trial.log`.

```bash
python scripts/purge_trials.py --dry-run   # chỉ in số phiên sẽ xóa
python scripts/purge_trials.py [--days 7]
```

Trên VM Azure chạy 03:30 mỗi ngày:

```bash
sudo cp deploy/wyckoff-trial-purge.service deploy/wyckoff-trial-purge.timer /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now wyckoff-trial-purge.timer
```

## Đo lường

Thẻ Đầu tư giả lập ở trang quản trị thêm hai cột theo tuần: Chơi thử (số phiên mở trong tuần) và Thành tài khoản (trong số đó, bao nhiêu phiên đã được tài khoản nhận). Người chơi thử mở trang và đặt lệnh cũng được đếm trong các cột Mới, Kích hoạt như người dùng khác ([paper-trading.md](paper-trading.md#đo-lường)).

## Dữ liệu

Bảng `trial_sessions` (migration `trial` trong `wyckoff/schema_manifest.py`): `token_hash`, `user_key`, `name`, `ip_hash`, `created`, `expires`, `claim_login`, `claimed_by`, `claimed_at`. Dữ liệu tiền ảo của phiên nằm trong các bảng `paper_*` theo `user_key`, là dữ liệu riêng như của người dùng khác: không gửi LLM, không vào Telegram.

## Code

| Phần | File |
|---|---|
| Phiên, giới hạn, dọn | `wyckoff/trial.py` (`TrialStore`) |
| Chuyển, xóa dữ liệu | `wyckoff/paper/store.py` (`claim`, `purge`) |
| Route, middleware | `wyckoff/web/app.py` (`/api/trial/start`, `trial_allows`, đăng ký, xác minh, đăng nhập) |
| Giao diện | `web/app/bat-dau/page.tsx`, `web/components/trial/`, `web/proxy.ts`, `web/components/layout/Sidebar.tsx` |
| Test | `tests/test_trial.py`, `tests_ui/test_trial_ui.py` |

## Bước giá

Tắt mặc định. Bật `WYCKOFF_REALTIME_TRIAL=1` (cần thêm `WYCKOFF_REALTIME=1` và khóa `WYCKOFF_DNSE_MD_*`) thì phiên chơi thử gọi được
`GET /api/realtime`, `/api/realtime/{mã}/depth` và `/trades`, nên thẻ Đặt lệnh có tab Bước giá. Nến realtime
`/api/realtime/{mã}` vẫn chỉ admin. Giới hạn: 60 lần/phút mỗi phiên cho `depth`, 240 lần/phút mỗi IP, tối đa 30 mã Bước giá
đang nghe khi phiên chơi thử mở thêm mã mới (`TRIAL_DEPTH_MAX_SYMBOLS`); nhật ký xem vẫn ghi vào `realtime_sessions`.
Đây là phân phối lại dữ liệu DNSE nên chỉ bật khi đã có đồng ý của DNSE (#48) hoặc bạn chủ động chịu rủi ro.

Cùng cờ này, tab Bảng giá của phiên chơi thử nhận 3 bước giá và nước ngoài trực tiếp trong phiên như admin. Ngoài phiên,
Bảng giá (cả admin) hiện ảnh chụp Bước giá mới nhất của mã, không cũ hơn phiên giá trong `cache/` (`TickStore.latest_snapshots`),
nên sau 15:00 vẫn thấy 3 mức giá cuối phiên dù `cache/` chưa đồng bộ giá cuối ngày.
