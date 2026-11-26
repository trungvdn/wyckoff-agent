# Đầu tư giả lập

Roadmap #85. Menu mới **Đầu tư giả lập**, tách mục con Giả lập mua bán (#60) khỏi Danh mục thành mục riêng ở menu trái. Người dùng có tài khoản tiền ảo, đặt lệnh như ở công ty chứng khoán; lệnh khớp theo giá khớp thật trên HOSE, HNX, UPCOM; cổ phiếu và tiền về theo T+2. Mục tiêu là cho người mới tập đặt lệnh và kỷ luật dòng tiền trước khi đầu tư thật.

Kế hoạch và mockup trình ngày 22/11/2026, người dùng chốt cùng ngày ([Quyết định](#quyết-định)). Mockup vẽ trong phiên Claude Code, chưa đăng; số liệu trong mockup chỉ để minh họa.

Trang chỉ mô tả trạng thái tài khoản ảo và quy tắc bán đạt hay chưa. Không khuyến nghị mua bán, không xếp hạng mã. Bảng xếp hạng người chỉ có ở giải đấu ([contests.md](contests.md), #86) và không hiện mã, lệnh hay danh mục của ai (mục Nguyên tắc của [roadmap](roadmap.md#nguyên-tắc)).

## Mục tiêu sản phẩm

- Chứng minh tính năng giải quyết được nỗi đau của người mới (Product-Market Fit): sợ mất tiền khi chưa quen đặt lệnh, chưa hiểu T+2, bước giá, trần sàn.
- Mốc: 10.000 – 50.000 người dùng hoạt động, tỷ lệ chuyển sang đầu tư thật cao (kết nối DNSE, #19).
- Người dùng hoạt động: mở trang hoặc đặt lệnh ít nhất một lần trong 30 ngày.

Mốc này cần mở đăng ký rộng, nên phụ thuộc điều kiện chuyển giai đoạn của dự án ([Giai đoạn dự án](roadmap.md#giai-đoạn-dự-án)): hiện đăng ký chỉ bằng mã mời, VM có 1 GiB RAM, các mục bảo mật #23, #78–#82 chưa xong.

## Vị trí

| Tab | Đường dẫn | Nội dung |
|---|---|---|
| Tổng quan | `/dau-tu-gia-lap` | Thẻ tài sản, danh mục, form đặt lệnh, lệnh trong ngày |
| Sổ lệnh | `/dau-tu-gia-lap/so-lenh` | Mọi lệnh, lọc theo trạng thái, hủy lệnh chờ |
| Lịch sử | `/dau-tu-gia-lap/lich-su` | Sổ cái tiền, lệnh đã khớp, lãi lỗ đã chốt, xuất CSV |

- Mục menu "Đầu tư giả lập" ngang hàng Danh mục; Danh mục bỏ mục con Giả lập mua bán (còn Nắm giữ, Theo dõi, Sổ lệnh DNSE).
- Trang Giả lập mua bán cũ (#60, vị thế nhập tay) bỏ khỏi giao diện, không chuyển sang menu mới. Bảng `ft_positions`, `ft_rules` giữ trong database, không xóa. `/danh-muc/kiem-tra-quy-tac-ban` chuyển hướng sang `/dau-tu-gia-lap`.
- Mọi người dùng đã đăng nhập, không phân gói.
- Màn hẹp dưới 1280px: hàng tab ở đầu trang như Danh mục (#71).

## Giai đoạn

| Giai đoạn | Khớp lệnh | Điều kiện |
|---|---|---|
| 1 | Sau phiên, theo nến 1 phút DNSE từ lúc đặt lệnh | Làm ngay |
| 2 | Trong phiên, từng lệnh khớp thật (`tick_extra.G1`), [chi tiết](#khớp-trong-phiên) | Đã có code, tắt mặc định (`WYCKOFF_PAPER_LIVE=1`); MVP nội bộ, bật công khai cần thỏa thuận phân phối dữ liệu với DNSE ([Bản quyền dữ liệu](#bản-quyền-dữ-liệu)) |
| 3 | Như giai đoạn 2, nhiều worker | Hạ tầng production (#81) |

Tài liệu này mô tả chi tiết giai đoạn 1 và 2 (mục [Khớp trong phiên](#khớp-trong-phiên)); giai đoạn 3 chỉ ghi hướng làm.

## Tài khoản ảo

- Mỗi người dùng một tài khoản, tạo khi mở trang lần đầu. Vốn ban đầu 100.000.000 đồng (trong config).
- **Đặt lại vốn:** xóa lệnh, sổ cái, danh mục của tài khoản ảo, cấp lại vốn ban đầu. Cần `{confirm: true}`, ghi số lần đặt lại.
- Tiền tính bằng đồng, lưu kiểu số nguyên (`BIGINT`) để không lệch do số thực; giá lệnh nhập theo nghìn đồng như phần còn lại của app (`61,00`).

| Số dư | Cách tính |
|---|---|
| Tiền mặt | Tổng sổ cái (vốn, mua, bán, phí, thuế) |
| Phong tỏa | Tiền giữ cho lệnh mua đang chờ: giá đặt × khối lượng còn lại + phí |
| Tiền chờ về | Tiền bán chưa tới mốc T+2 |
| Tiền khả dụng (sức mua) | Tiền mặt − phong tỏa − tiền chờ về |
| Giá trị cổ phiếu | Khối lượng × giá đóng cửa gần nhất trong `cache/` |
| Tổng tài sản | Tiền mặt + giá trị cổ phiếu |

## Quy tắc đặt lệnh (OMS)

Kiểm tra trước khi nhận lệnh, dùng lại `check_order` và `tick_size` của #20 (`wyckoff/dnse_trading.py`, `wyckoff/indicators/ticks.py`). Lệnh sai thì trả từng dòng kiểm tra như form lệnh DNSE.

| Kiểm tra | Quy tắc |
|---|---|
| Khối lượng | Lô chẵn, bội số của 100. Lô lẻ chưa làm |
| Bước giá | HOSE: dưới 10.000đ bước 10đ; 10.000 – 49.950đ bước 50đ; từ 50.000đ bước 100đ. HNX, UPCOM: 100đ |
| Trần, sàn | Giá tham chiếu là giá đóng cửa phiên trước; biên HOSE ±7%, HNX ±10%, UPCOM ±15% (cùng `BANDS` của `wyckoff/realtime.py`). Ngày đầu niêm yết và ngày giao dịch không hưởng quyền lấy giá tham chiếu từ `secdef` của DNSE |
| Loại lệnh | LO mọi sàn; ATO chỉ HOSE; ATC HOSE, HNX. UPCOM không có ATO, ATC. MP chưa làm ở giai đoạn 1 vì cần giá trong phiên |
| Lệnh mua | Tiền khả dụng ≥ giá đặt × khối lượng + phí mua. Đủ thì phong tỏa số tiền này. ATO, ATC phong tỏa theo giá trần |
| Lệnh bán | Cổ phiếu khả dụng (đã qua T+2, chưa phong tỏa) ≥ khối lượng. Đủ thì phong tỏa số cổ phiếu này |
| Số lệnh | Tối đa 50 lệnh chờ một lúc, chống lạm dụng |

**Phiên áp dụng của lệnh:**

| Lúc đặt (giờ Việt Nam) | Lệnh thuộc phiên |
|---|---|
| Ngày giao dịch, trước 9:00 | Phiên hôm đó, khớp từ đầu phiên |
| Trong giờ giao dịch (9:00 – 11:30, 13:00 – 14:45; UPCOM tới 15:00) | Phiên hôm đó, chỉ khớp với giá từ phút sau lúc đặt |
| Nghỉ trưa | Phiên hôm đó, khớp từ 13:00 |
| Sau giờ giao dịch, ngày nghỉ | Phiên giao dịch kế tiếp |

ATO đặt sau 9:15 (HOSE), ATC đặt sau 14:45 thì sang phiên kế tiếp. Lệnh là lệnh trong ngày: chưa khớp hết thì phần còn lại hết hạn cuối phiên, mở phong tỏa. Hủy được lệnh đang chờ; lệnh đã bắt đầu khớp ở giai đoạn 1 chỉ được biết sau phiên, nên hủy trong phiên là hủy phần chưa khớp tính tới lúc hủy.

### Giá tham chiếu và sàn của mã

`wyckoff/paper/quotes.py`, dùng cho form lệnh và kiểm tra trước khi nhận lệnh:

- **Sàn:** `marketId` trong `/price/{mã}/secdef` của DNSE (khóa market data `WYCKOFF_DNSE_MD_*`), lưu đệm theo ngày; lỗi thì hỏi lại lần sau. Không lấy được thì báo "Chưa xác định được sàn", không đoán. Mã DEMO coi là HOSE để chạy thử không cần mạng.
- **Giá tham chiếu:** lệnh thuộc phiên hôm nay dùng `basicPrice` của `secdef` (đúng cả ngày giao dịch không hưởng quyền). Lệnh thuộc phiên sau (đặt sau giờ đóng cửa, ngày nghỉ) hoặc không có `secdef`: giá đóng cửa phiên giao dịch liền trước trong `cache/`. Cache chưa có phiên đó (chưa đồng bộ giá sau phiên) thì báo lỗi và chờ đồng bộ.
- Giá trị cổ phiếu trong thẻ tài sản tính theo đóng cửa gần nhất trong `cache/` (giá đã điều chỉnh); lệnh khớp lưu giá thật.

## Khớp lệnh giai đoạn 1

Khác sàn thật (lệnh của người dùng khớp với nhau), lệnh giả lập khớp theo giá khớp thật của thị trường. Giai đoạn 1 chạy một lần sau phiên (`scripts/paper_match.py`, sau khi đồng bộ giá):

1. Lấy các mã có lệnh thuộc phiên hôm nay.
2. Tải nến 1 phút của hôm nay cho từng mã qua DNSE REST `/price/ohlc` (`resolution=1`, cùng cách `RealtimeHub.prime` làm) bằng khóa market data `WYCKOFF_DNSE_MD_*`. Chỉ server dùng, không trả nến phút cho trình duyệt.
3. Với mỗi lệnh, chỉ xét các nến phút **bắt đầu sau lúc đặt lệnh**. Đây là chỗ chống look-ahead: lệnh đặt lúc 10:30 không được khớp nhờ giá thấp lúc 10:00.
4. Ghi lệnh khớp vào sổ cái, cập nhật danh mục, mở phong tỏa phần thừa.

| Lệnh | Quy tắc khớp |
|---|---|
| ATO | Giá mở cửa của phiên (khớp lệnh định kỳ mở cửa), toàn bộ khối lượng trong giới hạn thanh khoản |
| ATC | Giá đóng cửa của phiên |
| LO mua, giá đặt ≥ giá mở của phút đầu tiên được xét | Khớp ngay ở giá mở của phút đó (lệnh "chủ động", không trả cao hơn giá thị trường) |
| LO mua, chờ | Phút nào có giá thấp nhất **nhỏ hơn** giá đặt thì khớp ở giá đặt. Giá thấp nhất **bằng** giá đặt thì chỉ khớp một phần (lệnh phải xếp hàng ở mức giá đó) |
| LO bán | Đối xứng: giá đặt ≤ giá mở thì khớp ở giá mở; chờ thì khớp khi giá cao nhất lớn hơn giá đặt, bằng giá đặt thì một phần |

**Mô phỏng thanh khoản:** khối lượng khớp của một lệnh trong một phút không vượt quá 10% khối lượng khớp thật của phút đó (trong config); phần còn lại chuyển sang phút sau, hết phiên thì khớp một phần. Lệnh khớp ở mức giá đặt (giá chạm đúng mức) chỉ lấy tối đa một nửa giới hạn này. Lệnh của nhiều người dùng trên cùng mã không cộng dồn với nhau ở giai đoạn 1: mỗi lệnh xét riêng với khối lượng thật. Khối lượng khớp làm tròn xuống lô 100.

**Trần, sàn không còn đối ứng:** phiên mà giá cao nhất bằng giá thấp nhất bằng giá trần thì lệnh mua không khớp (không còn người bán); đối xứng với giá sàn cho lệnh bán. Quy tắc này đề ra cho giải đấu ([contests.md](contests.md#xếp-hạng)), áp dụng cho mọi tài khoản.

**Thiếu dữ liệu:** không tải được nến phút thì thử lại ở lần chạy sau (lịch chạy hai lần sau phiên). Tới đầu phiên kế tiếp vẫn không có thì lệnh hết hạn với lý do "Thiếu dữ liệu khớp", mở phong tỏa. Không khớp bằng nến ngày cho lệnh đặt trong phiên.

Nến phút của DNSE là giá thật chưa điều chỉnh, cùng mặt bằng với giá đặt của hôm nay. Sổ cái lưu giá thật lúc khớp, không đổi khi `cache/` điều chỉnh giá về sau.

## Job khớp sau phiên

`scripts/paper_match.py` (lõi ở `wyckoff/paper/job.py`, tải nến ở `wyckoff/paper/minutes.py`):

- Gom các (phiên, mã) còn lệnh chờ, chỉ lấy phiên đã đóng cửa quá 5 phút. Mỗi cặp tải nến phút một lần rồi chốt lệnh của mọi người dùng.
- Tải lỗi, hoặc DNSE trả rỗng, thì lệnh giữ nguyên để lần chạy sau thử lại; tới giờ mở cửa phiên kế tiếp vẫn thiếu thì hết hạn (`no_data`). Lỗi của một mã không chặn các mã khác; lần chạy có mã lỗi thoát mã 1.
- Chạy lặp an toàn: lệnh đã chốt không xét lại, mỗi lệnh chốt dưới khóa của tài khoản.
- `--dry-run` tải nến và in số lệnh sẽ khớp hết, khớp một phần, hết hạn của từng mã, không ghi. `--date` giới hạn phiên được chốt. Nhật ký ở `output/paper.log`, không có người dùng, số tiền hay khối lượng.

```bash
python scripts/paper_match.py --dry-run
python scripts/paper_match.py
```

Lịch 15:10 và 16:40 thứ Hai – thứ Sáu; lần 16:40 thử lại mã tải lỗi lúc 15:10.

- VM: `deploy/wyckoff-paper.service` và `.timer`, chạy trong container `api` (dùng khóa `WYCKOFF_DNSE_MD_*` như nến realtime), `Persistent=true` nên VM tắt thì chạy bù khi bật lại.

  ```bash
  sudo cp deploy/wyckoff-paper.service deploy/wyckoff-paper.timer /etc/systemd/system/
  sudo systemctl daemon-reload && sudo systemctl enable --now wyckoff-paper.timer
  ```

- Windows (máy phát triển):

  ```powershell
  $action = New-ScheduledTaskAction -Execute "python" -Argument "scripts\paper_match.py" -WorkingDirectory "C:\Backend Engineer\wyckoff_agent"
  $trigger = @((New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday,Tuesday,Wednesday,Thursday,Friday -At 15:10), (New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday,Tuesday,Wednesday,Thursday,Friday -At 16:40))
  Register-ScheduledTask -TaskName "Wyckoff Paper Match" -Action $action -Trigger $trigger
  ```

## Hạch toán và thanh toán T+2

Mọi thay đổi tiền đi qua sổ cái `paper_ledger` (chỉ thêm dòng, không sửa). Đặt lệnh, khớp, hủy, hết hạn của cùng một tài khoản chạy tuần tự bằng khóa theo người dùng (`Conn.lock`), trong một transaction Postgres.

| Thời điểm | Mua | Bán |
|---|---|---|
| Đặt lệnh | Phong tỏa tiền | Phong tỏa cổ phiếu |
| Khớp (ngày T) | Trừ tiền (giá khớp × khối lượng + phí), cổ phiếu ở trạng thái Chờ về | Trừ cổ phiếu, tiền (sau phí, thuế) ở trạng thái Chờ về |
| 13:00 ngày T+2 | Cổ phiếu Khả dụng, bán được từ phiên chiều | Tiền Khả dụng |

- Không có cronjob chuyển trạng thái: mỗi lô cổ phiếu và mỗi khoản tiền bán lưu mốc `available_at`; trạng thái tính lúc đọc, nên không chạy sót hay chạy lặp.
- Vị thế không có bảng riêng: số lượng, giá vốn bình quân (gồm phí mua) và lãi lỗ đã chốt tính lại từ `paper_fills` lúc đọc; tiền mặt bằng tổng `paper_ledger`. Tiền và cổ phiếu đang phong tỏa tính từ lệnh còn chờ.
- Hủy lệnh trước giờ áp dụng của lệnh thì mở phong tỏa ngay; hủy trong phiên thì ghi mốc hủy, job sau phiên chỉ giữ phần khớp ở các nến phút bắt đầu trước mốc đó rồi mới mở phong tỏa.
- T+2 tính theo ngày giao dịch: lịch nghỉ lễ ở `config/holidays.yaml`. Năm 2025, 2026 lấy từ các ngày thường không có phiên VNINDEX trong `cache/` (đối chiếu ngày 24/11/2026); năm sau thêm khi Sở giao dịch công bố.
- Mốc 13:00 T+2 (cổ phiếu về sau phiên sáng) theo quy định hiện hành; để trong config nếu quy định đổi.

**Phí và thuế** (trong `config/paper.yaml`):

| Khoản | Mức |
|---|---|
| Phí giao dịch | 0,15% giá trị khớp, mỗi chiều |
| Thuế thu nhập khi bán | 0,1% giá trị bán |

**Lãi lỗ:** giá vốn bình quân gia quyền (như Nắm giữ, #65), gồm phí mua. Lãi lỗ chưa chốt theo giá đóng cửa gần nhất; lãi lỗ đã chốt trừ phí và thuế bán. Giai đoạn 1 cập nhật sau phiên, giai đoạn 2 cập nhật qua WebSocket.

**Quyền (cổ tức, chia tách):** làm ở #86 bước 2 (`wyckoff/paper/rights.py`, xong ngày 24/11/2026), cho cả tài khoản tập luyện và tài khoản giải. Không có nguồn dữ liệu sự kiện quyền, nên phát hiện qua giá đã điều chỉnh của `cache/`:

- Sau khi khớp lệnh, `scripts/paper_match.py` ghi mốc giá đóng cửa của phiên mới nhất trong cache cho mỗi mã đang có trong tài khoản ảo (bảng `paper_marks`, không ghi đè).
- Lần chạy sau, so mốc của phiên liền trước với giá cache hiện tại của cùng phiên. Lệch quá 0,5% thì phiên mới nhất là ngày giao dịch không hưởng quyền. Mỗi tài khoản đang mở giữ mã tới cuối phiên liền trước (kể cả phần chờ về) được bù tiền = số cổ phiếu × (mốc − giá đã điều chỉnh) × 1.000 đồng. Khoản bù ghi vào bảng `paper_rights` và dòng sổ cái `rights` ("Điều chỉnh quyền", mốc giờ 15:00 ngày không hưởng quyền).
- Tiền bù trừ vào giá vốn của vị thế, nên lãi lỗ chưa chốt không lệch vì giá đã điều chỉnh. Tổng tài sản không đổi vì quyền.
- Mọi loại quyền đều quy ra tiền, không cộng thêm cổ phiếu. Ví dụ: giữ 1.000 cổ phiếu, mốc 27,00, cổ tức bằng cổ phiếu 10% làm giá cũ còn 24,30, thì được bù 2.700.000 đồng. Giá tăng vì gộp cổ phiếu thì bị trừ tiền.
- Người mua đúng ngày không hưởng quyền không được bù. Chạy lặp an toàn: mỗi (tài khoản, mã, ngày) chỉ ghi một lần.
- Thiếu mốc của phiên liền trước (job không chạy sau phiên đó) thì không đoán, chỉ in "thiếu mốc". Cache sửa số liệu dưới 0,5% thì bỏ qua.
- Test: `tests/test_paper_rights.py`.

## Định dạng số

Theo quy tắc chung [.claude/rules/money.md](../.claude/rules/money.md#1-định-dạng-hiển-thị-đã-chốt), áp cho cả trang (Tổng quan, Sổ lệnh, Lịch sử, Bước giá, form lệnh, tài khoản giải) từ 26/11/2026:

| Loại | Ví dụ | Hàm (`web/lib/format.ts`) |
|---|---|---|
| Giá cổ phiếu, nghìn đồng, kiểu bảng điện | `25.45`, `120.00` | `fmtBoardPrice`; ô nhập giá `boardPriceInput` (đọc cả `25,45`) |
| Tiền: tài sản, sức mua, phong tỏa, giá trị lệnh, phí | `150.250.000 đ` | `fmtMoney` |
| Lãi lỗ kèm % | `+2.450.000 đ (+12,45%)` | `fmtPnl`; màu `pnlTone` (xanh, đỏ, vàng `text-flat` khi bằng 0) |
| Giá trị khớp ở Bước giá | `540 Tr`, `6,52 Tỷ` | `fmtCompactVnd` |

Khối lượng cổ phiếu giữ `fmtVolume` (`24,6 tr`), file CSV giữ định dạng của #66. Phần trăm do server tính (`ratio_pct` ở `wyckoff/paper/rules.py`), giao diện không tự chia:

| Trường | Mẫu số |
|---|---|
| `pnl_pct` | Vốn của tài khoản |
| `positions[].unrealized_pct` | Giá vốn còn lại (gồm phí mua) |
| `positions[].day_pnl_pct` | Số cổ phiếu đầu phiên × giá tham chiếu + tiền mua hôm nay |
| `day_pnl_pct` | Tổng tài sản đầu phiên (tổng tài sản − lãi lỗ trong phiên) |
| `positions[].realized_pct`, `/api/paper/history` `realized[].realized_pct`, `realized_total_pct` | Giá vốn của phần đã bán (`Position.sold_cost_vnd`) |
| `reasons.rows[].realized_pct`, `reasons.realized_total_pct` | Giá vốn các lô đã bán theo FIFO |

Câu kiểm tra lệnh do server sinh dùng `vn_board_price` (`wyckoff/fmt.py`): `Trong khoảng sàn 25.25 – trần 28.95`, `Phong tỏa 13.520.250 đ`.

### Lãi lỗ trong phiên

Thẻ Lãi lỗ trong phiên và cột Trong phiên luôn có số (26/11/2026), không còn chỉ khi bật khớp trong phiên. Giá của phiên mới nhất lấy theo thứ tự:

1. Giá khớp trực tiếp từ hub (khi bật khớp trong phiên), đồng thời ghi vào bảng `paper_day_marks`.
2. Giá trực tiếp đã ghi của phiên mà `cache/` chưa có nến (sau 15:05 hub ngừng, trước khi đồng bộ giá cuối ngày).
3. Đóng cửa cuối trong `cache/` so với đóng cửa phiên trước làm tham chiếu.

`paper_day_marks` là dữ liệu thị trường, mỗi mã một dòng: phiên mới ghi đè phiên cũ nên bảng không lớn dần. Lệnh khớp của phiên sau phiên của giá được trừ khỏi số cổ phiếu cuối phiên. Đứng giá tham chiếu thì `0 đ (0,00%)` màu vàng; khi phiên của số không phải hôm nay, thẻ ghi thêm `phiên 26/11/2026`.

### Danh mục và lệnh

- Cột Giá thị trường tô màu theo `price_state` của API (`up` xanh lá, `down` đỏ, `ref` vàng, `ceiling` tím `text-ceiling`, `floor` xanh lơ `text-floor`); trần, sàn tính bằng `price_band` từ tham chiếu và sàn giao dịch trong `config/symbols.csv` (DEMO là HOSE). Mã chưa có sàn thì chỉ xanh, đỏ, vàng.
- Cột Đã chốt chỉ tô màu khi khác 0.
- Lệnh đã khớp (một phần hoặc hết) bấm vào dòng để xem giá khớp bình quân, giá trị khớp, phí, thuế bán, tổng tiền đã trả hoặc nhận về và giá vốn mỗi cổ phiếu (`fill_value`, `fill_fee`, `fill_tax`, `avg_fill_price` của lệnh).
- Đường trần, sàn trên biểu đồ màu tím, xanh lơ (token `--color-ceiling`, `--color-floor`).

### Form đặt lệnh: khối lượng và tổng tiền dự kiến

Ô Khối lượng (cổ phiếu) có nút − và + (mỗi lần 100, tối thiểu 100) và chú thích Bội số của 100. Phía trên nút Kiểm tra lệnh là khung tổng tiền dự kiến (`web/components/paper/estimate.ts`), cùng công thức `pct_of` của server với tỷ lệ phí, thuế trong `config` của `/api/paper`:

| Chiều | Dòng |
|---|---|
| Mua | Giá trị lệnh (giá × khối lượng), Phí tạm tính, Tổng tiền cần có |
| Bán | Giá trị lệnh, Phí tạm tính, Thuế bán, Tiền nhận về dự kiến |

Mua ATO, ATC tính theo giá trần như tiền phong tỏa, bán ATO, ATC theo tham chiếu. Đây chỉ là ước tính; tiền phong tỏa và số khớp do server tính.

## Biểu đồ cổ phiếu

Tab Tổng quan có biểu đồ của mã đang chọn trong form lệnh (bấm một dòng danh mục hay sổ lệnh cũng đổi mã):

- Nến ngày và khối lượng từ `cache/`, như trang Cổ phiếu; toàn bộ lịch sử trong `cache/`; khung 3 tháng, 6 tháng, 1 năm, 3 năm, tất cả.
- Dấu mua (tam giác lên, dưới nến) và bán (tam giác xuống, trên nến) tại phiên có lệnh khớp của chính người dùng, kèm giá khớp khi rê chuột.
- Đường ngang: giá vốn bình quân (nét liền), giá đặt của lệnh đang chờ (nét đứt), trần và sàn của phiên.
- Nến hôm nay đang hình thành (#89): chỉ admin trên máy chủ bật `WYCKOFF_REALTIME=1`, khi nút Trực tiếp ở trang Cổ phiếu
  đang bật (cùng `localStorage`). Vẽ như các phiên khác (thân đặc, có bấc, cột khối lượng) nhưng màu theo giá tham chiếu:
  từ tham chiếu trở lên xanh (bằng tham chiếu vẫn xanh), dưới đỏ; cập nhật mỗi 3 giây bằng `update` của thư viện, không dựng lại biểu đồ. Cạnh
  tiêu đề là dòng giá trực tiếp bản gọn (`LiveQuote`). Nến này chỉ để xem: lệnh giả lập vẫn khớp sau phiên theo nến 1
  phút. Người dùng thường chỉ có nến đã đóng, chờ giai đoạn 2 (cùng điều kiện bản quyền dữ liệu).

Thư viện: TradingView Lightweight Charts (`lightweight-charts` 5, giấy phép Apache 2.0), web đã dùng cho `PriceChart`, `MarketChart`, `MacroChart`. Ghi nguồn "Biểu đồ: TradingView Lightweight Charts" dưới biểu đồ như các trang khác. Dùng lại `chartPrimitives.ts`, `chartTime.ts`.

Về sau chuyển sang thư viện đầy đủ của TradingView (Advanced Charts) khi được TradingView cấp phép: thư viện này không có trên npm, phải đăng ký và được duyệt cho từng dự án, tự host file và viết datafeed. Để đổi gọn, biểu đồ của trang này nằm sau một component bọc (`PaperChart`) nhận dữ liệu nến, dấu khớp, đường giá; phần còn lại của trang không gọi thẳng thư viện.

## Quy tắc bán

Vị thế trong tài khoản ảo gắn quy tắc bán như #60 (cùng `evaluate_rule`, chỉ quy tắc tính được từ chuỗi giá). Quy tắc đạt thì hiện nhãn Chốt lãi / Chốt lỗ; hệ thống không tự bán, người dùng tự đặt lệnh bán. Form lệnh Bán hiện trạng thái quy tắc như #77. Cảnh báo "vị thế giả lập đạt quy tắc" (#60) áp dụng cho cả vị thế ở đây, tin chỉ có mã, quy tắc và ngày.

- Quy tắc gắn với mã trong tài khoản ảo đang mở (bảng `paper_rules`), tối đa 10 quy tắc một mã; đặt trước khi mua cũng được. Đặt lại vốn thì tài khoản mới bắt đầu không có quy tắc.
- Chấm theo giá vốn bình quân của tài khoản ảo (gồm phí mua) và phiên mua đầu của lần nắm giữ hiện tại (từ 0 cổ phiếu); nến ngày lấy như Giả lập mua bán (`ForwardTester.load_bars`). Khớp hôm nay mà cache chưa có phiên đó thì quy tắc chưa đạt.
- Thêm, xóa quy tắc ở khối Quy tắc bán dưới form lệnh khi chọn chiều Bán (dùng lại hộp thoại thêm quy tắc của Nắm giữ, không có "Đạt là đủ"). Bảng Danh mục có nhãn Chốt lãi / Chốt lỗ cạnh mã khi có quy tắc của bên đó đang đạt.
- Cảnh báo dùng công tắc "Vị thế giả định đạt quy tắc"; mỗi quy tắc báo một lần cho mỗi lần nắm giữ ([alerts.md](alerts.md#đầu-tư-giả-lập-85)).
- Code: `wyckoff/paper/exits.py` (`rule_rows`, `unalerted`), route `/api/paper/rules*`, `web/components/paper/PaperRules.tsx`.

## Form đặt lệnh

Nâng cấp ngày 24/11/2026 để người mới đỡ nhầm. Mọi kiểm tra vẫn ở server; form chỉ hiển thị.

- **Quy đổi giá:** dưới ô giá có dòng `= 20.400 đ/cp · Giá trị lệnh: 2.040.000 đ (chưa gồm phí)`. ATO, ATC tạm tính theo giá tham chiếu. Tiền phong tỏa gồm phí do server tính khi bấm Kiểm tra lệnh.
- **Gợi ý giá:** chữ mờ trong ô giá là đóng cửa phiên mới nhất (`last_close` của báo giá). Nằm ngoài biên độ phiên áp dụng thì lấy giá tham chiếu.
- **Giá ngoài trần sàn:** ô giá viền đỏ, dòng `Cao hơn giá trần 28,90.` kèm nút Đặt bằng giá trần (dưới sàn tương tự). Nút Đặt lệnh khóa tới khi giá về trong biên độ. Form không tự sửa số người dùng nhập.
- **Thuật ngữ:** dấu (?) cạnh Loại lệnh, Giá, Lô 100, Tham chiếu, Trần, Sàn, Sức mua, Khả dụng, Chờ về, Phong tỏa, Giá vốn, Đã chốt, Phí + thuế, Lý do vào lệnh. Rê chuột hoặc bấm để mở, Esc hoặc bấm ra ngoài để đóng (`components/ui/HelpTip.tsx`, nội dung ở `components/paper/glossary.tsx`).
- **Nút Mua, Bán:** tô màu đặc (Mua `pos`, Bán `neg`); nút chưa chọn mờ đi.

## Sửa lệnh

Thêm ngày 25/11/2026. Nút **Sửa** cạnh Hủy ở Lệnh trong ngày và tab Sổ lệnh, chỉ với lệnh LO đang chờ khớp. Hộp Sửa lệnh
có giá mới và KL mới, nút Kiểm tra (cùng các dòng kiểm tra như lúc đặt lệnh) rồi Lưu sửa lệnh.

- **Như sàn thật:** sửa là hủy phần chưa khớp của lệnh cũ ngay lúc sửa (như Hủy) rồi đặt lệnh mới cùng mã, chiều, phiên,
  giá tham chiếu và lý do vào lệnh. Lệnh mới chỉ khớp với nến từ lúc sửa nên mất thứ tự ưu tiên.
- **KL mới là tổng muốn có:** phần lệnh cũ khớp trước lúc sửa vẫn giữ và được trừ khi chốt sau phiên (`_target` đi ngược
  chuỗi `replaces`). Lệnh cũ đã khớp đủ trước lúc sửa thì lệnh mới đóng với lý do `filled_before_modify`.
- **Phong tỏa:** khi kiểm tra, tiền (hoặc cổ phiếu) lệnh cũ đang phong tỏa dùng lại được cho lệnh mới. Sửa trong phiên thì
  lệnh cũ còn chờ chốt cùng lệnh mới; cặp lệnh chỉ phong tỏa phần lớn hơn của hai lệnh, không khóa hai lần.
- **Không sửa được:** lệnh đã khớp xong, đã hủy, đã sửa, lệnh ATO, ATC (hủy rồi đặt lại), lệnh sau giờ đóng cửa chờ khớp
  sau phiên, tài khoản giải đã kết thúc. Server trả 409 kèm lý do.
- **Trạng thái:** lệnh cũ "Đã sửa" (`reason = modified`; sửa trong phiên thì "Đã sửa, chờ chốt phần khớp trước lúc sửa"),
  lệnh mới ghi "Sửa từ lệnh #…". Cột `paper_orders.replaces` (migration 5), API trả thêm `replaced_by`. CSV ghi lý do
  "đã sửa". Lệnh sửa tính là một lần đặt lệnh trong số đo (`paper_events`) và giới hạn 60 lệnh mỗi phút.
- `scripts/paper_match.py --dry-run` chưa trừ phần lệnh cũ đã khớp khi xem trước lệnh mới; lần chạy thật thì trừ.

Test `tests/test_paper_modify.py`.

## Lý do vào lệnh

Ngay trên nút Kiểm tra lệnh có một hàng chip chọn một, không bắt buộc (mặc định Không ghi). Nhãn cố định ở `wyckoff/paper/reasons.py`, server từ chối nhãn sai chiều (422).

| Chiều | Nhãn |
|---|---|
| Mua | Mua theo hỗ trợ Wyckoff, Mua tích sản, Tập đặt lệnh, Mua thử nghiệm, Khác |
| Bán | Chốt lãi, Cắt lỗ, Bán theo quy tắc, Tập đặt lệnh, Khác |

- Lưu ở cột `paper_orders.reason_tag` (migration `paper` số 4). Lệnh trả `tag`, `tag_label`; Sổ lệnh hiện nhãn dưới chiều lệnh; CSV sổ lệnh thêm cột Lý do vào lệnh.
- Tab Lịch sử có thẻ **Kết quả theo lý do vào lệnh**: mỗi lý do của lệnh mua có số lệnh mua đã khớp, số lệnh đã bán (một phần hoặc hết), lãi lỗ đã chốt, số lệnh có lãi.
- Lãi lỗ gán theo FIFO: phần bán khớp vào lô mua cũ nhất trước, có phí mua, phí bán, thuế bán; tiền bù điều chỉnh quyền chia đều theo cổ phiếu vào các lô đang mở. Tổng có thể lệch nhẹ so với lãi lỗ đã chốt theo giá vốn bình quân, thẻ có ghi chú.
- Dưới 5 lệnh mua đã bán thì thẻ ghi "chưa đủ để kết luận". Thẻ chỉ mô tả kết quả của chính người dùng, không xếp hạng, không gợi ý.
- Lý do là dữ liệu riêng: không gửi LLM, không vào bảng giải đấu.

## Bước giá

Bước giá (#89) chung thẻ với form Đặt lệnh ở cột phải tab Tổng quan, hàng tab [Đặt lệnh] [Bước giá] (duyệt ngày
25/11/2026). Tab Đặt lệnh chỉ có form; tab Bước giá giống bảng giá của app môi giới, từ trên xuống:

- 3 mức giá mua và bán tốt nhất kèm khối lượng (cổ phiếu); thanh Dư mua / Dư bán.
- Khối Giá (2 hàng × 3 cột): Sàn, TC, Trần; Thấp, TB, Cao trong ngày.
- Khối Giao dịch cùng kiểu: giá khớp gần nhất, tổng KL, tổng GT; nước ngoài mua, bán, room khi DNSE có gửi (không có thì khối
  chỉ còn một hàng).
- Lệnh khớp với tab con [Thời gian] (giờ, M/B bên chủ động, KL khớp, giá khớp, +/- so với tham chiếu, 50 lệnh mới nhất)
  và [Mức giá] (KL khớp theo từng giá, phần mua và bán chủ động), kèm thanh Khớp chủ động mua so với bán. Danh sách và
  các tổng đọc từ lệnh khớp đã lưu của cả phiên ([Lệnh khớp cả ngày](#lệnh-khớp-cả-ngày)): tab Thời gian hiện 50 lệnh
  mới nhất, nút "Xem thêm" tải tiếp từng trang 100 lệnh; thẻ ghi giờ bắt đầu lưu và các khoảng hở.
- Bấm một giá (cả Sàn, TC, Trần) để điền vào ô Giá, chuyển loại lệnh về LO và quay về tab Đặt lệnh. Lệnh giả lập vẫn khớp
  sau phiên theo nến 1 phút như [Khớp lệnh giai đoạn 1](#khớp-lệnh-giai-đoạn-1): tab chỉ để tham khảo.
- Màu giá so với tham chiếu: trên xanh, dưới đỏ, bằng vàng.
- Tài khoản không có quyền realtime chỉ thấy thẻ Đặt lệnh như trước, không có hàng tab.

Dữ liệu từ WebSocket DNSE production qua `RealtimeHub` của #70 (`wyckoff/realtime.py`), kênh `top_price`,
`tick_extra`, `foreign` của bảng lô chẵn G1. Hub chỉ đăng ký các kênh này cho mã đang mở khung (hạn riêng 30 giây, gia
hạn mỗi lần gọi `GET /api/realtime/{mã}/depth`), giữ ảnh chụp mới nhất trong RAM, không ghi vào `cache/`; riêng lệnh
khớp được lưu vào database ([Lệnh khớp cả ngày](#lệnh-khớp-cả-ngày)).
Giao diện hỏi lại mỗi 2 giây trong giờ giao dịch khi tab đang hiện; ngoài giờ hỏi một lần để xem ảnh chụp cuối ngày.

Đơn vị chốt bằng `scripts/dnse_stream_probe.py --depth` và dữ liệu thật của khung trong phiên 25/11/2026:

| Trường | Đơn vị DNSE | API trả |
|---|---|---|
| `price` của mức giá, `matchPrice`, `avgPrice` | nghìn đồng | nghìn đồng |
| `qtty` của mức giá, `matchQtty`, `totalVolumeTraded`, `totalBidQtty` | 10 cổ phiếu | cổ phiếu |
| `grossTradeAmount` | tỷ đồng (SHS: 48.620 x 10 cp x 13,41 = 6,52 tỷ) | đồng |
| `totalBuyVolume`, `totalSellVolume`, `foreignerOrderLimitQuantity` | cổ phiếu (HPG 09:27: NN mua 162.700, bán 567.300 trong tổng KL 1.411.200; nhân 10 thì NN bán vượt tổng KL) | cổ phiếu |

- HOSE gửi 3 mức và **không gửi** dư mua, dư bán; HNX, UPCoM gửi 10 mức kèm dư mua, dư bán. Với HOSE, API cộng các mức
  đang hiện và đặt `totals_from_levels`, khung ghi rõ điều này. Khung chỉ hiện 3 mức cho mọi sàn.
- Kênh `foreign` không gửi gì trong hai lần probe lúc 09:07 và 09:15, có dữ liệu từ khoảng 09:27; mục nước ngoài chỉ
  hiện khi đã có message. Kiểm tra chéo: giá TB x tổng KL = tổng GT (HPG 09:27: 20,523 x 1.411.200 = 28,96 tỷ).
- Message bước giá có `time` dạng `{Seconds, Nanos}`; mức trống (giá 0) bị bỏ.
- Chưa có lệnh khớp nào trên luồng (vừa mở khung) thì Thấp, Cao, KL lấy từ nến hôm nay gộp từ nến 1 phút REST, chưa
  có TB, GT.

Quyền: cùng điều kiện với nến realtime ([broker-dnse.md](broker-dnse.md#nến-realtime-70)). Chỉ admin, máy chủ đặt
`WYCKOFF_REALTIME=1` và có khóa `WYCKOFF_DNSE_MD_*`; tài khoản khác nhận 403 và khung không hiện. Mỗi lần xem ghi vào
`realtime_sessions`. Mở cho người dùng khác là phân phối lại dữ liệu, chờ thỏa thuận với DNSE (#48). Mã `DEMO` không có
khung vì là dữ liệu tổng hợp.

### Lệnh khớp cả ngày

DNSE không có REST trả danh sách lệnh khớp đầu ngày: lệnh khớp chỉ đến qua kênh `tick_extra` lúc khớp. Vì vậy máy chủ
tự nghe từ 09:00 tới 15:05, không chờ có người mở khung (`wyckoff/ticks.py`, duyệt ngày 26/11/2026):

- **Mã nghe cả phiên:** `tape_symbols` trong `config/paper.yaml` (mặc định rổ VN30), mã đang giữ trong tài khoản giả
  lập đang mở, mã có lệnh LO chờ khớp hôm nay (nạp lại mỗi phút), và mã có người mở Bước giá trong ngày (từ lúc mở tới
  hết phiên). `TickRecorder` chạy nền trong tiến trình api khi bật nến realtime, mỗi 2 giây giao danh sách cho
  `RealtimeHub.tape_symbols` (đăng ký `tick_extra` như mã có lệnh chờ).
- **Lưu:** mỗi lệnh khớp một dòng trong `realtime_ticks` (mã, phiên, giờ, giá, KL, bên chủ động, KL cộng dồn `volume`),
  ghi theo lô mỗi 2 giây. KL cộng dồn tăng dần và không trùng trong ngày nên vừa là thứ tự (`seq` trong API) vừa là khóa
  bỏ lặp: message gửi lại sau khi đăng ký lại không vào hai lần. Lệnh không có KL hay KL cộng dồn bị bỏ.
- **Phần hở:** `realtime_tick_coverage` ghi các khoảng nghe liên tục (bắt đầu đăng ký tới lần ghi cuối). Mất kết nối,
  khởi động lại server hay mã thêm giữa phiên thì có khoảng hở; nến phút không cho lại từng lệnh khớp nên không bù. Thẻ
  ghi "Lưu từ 09:00:02, hở 10:15:20–10:17:05" (hở khi hai khoảng cách nhau quá 15 giây).
- **Đọc:** `GET /api/realtime/{mã}/depth` trả 50 lệnh mới nhất, mức giá, tổng chủ động, `count`, `coverage` của phiên hôm
  nay từ database; `GET /api/realtime/{mã}/trades?before=<seq>&limit=100` trả trang cũ hơn (tối đa 500). Server khởi
  động lại thì vẫn đọc được phần đã lưu; ngoài giờ vẫn xem được cả phiên vừa rồi tới hết ngày.
- **Dọn:** giữ 20 phiên gần nhất bằng `python scripts/purge_ticks.py` (`--dry-run` chỉ in). Trên VM Azure chạy lúc
  03:45 mỗi ngày bằng `deploy/wyckoff-ticks-purge.timer`, cài một lần:

  ```bash
  sudo cp deploy/wyckoff-ticks-purge.service deploy/wyckoff-ticks-purge.timer /etc/systemd/system/
  sudo systemctl daemon-reload && sudo systemctl enable --now wyckoff-ticks-purge.timer
  ```

- **Tải ước lượng:** VN30 vài nghìn lệnh khớp mỗi mã một phiên, cỡ 100–200 nghìn dòng một ngày, 2–4 triệu dòng cho 20
  phiên (ước lượng, chưa đo trên dữ liệu thật).
- Dữ liệu thị trường, không gắn người dùng. Quyền xem như Bước giá: chỉ admin, bật `WYCKOFF_REALTIME=1` (#48).

## Xuất CSV

Nút Xuất CSV ở tab Sổ lệnh và ở thẻ Lệnh đã khớp của tab Lịch sử, cùng định dạng với #66 (UTF-8 có BOM, `;`, số kiểu `1.725,36`, ngày `24/11/2026`; [forward-test.md](forward-test.md#xuất-csv)). Chỉ tài khoản ảo đang mở của người đăng nhập; tên file không có dữ liệu.

| File | Cột |
|---|---|
| `dau-tu-gia-lap-so-lenh-<ngày>.csv` | Ngày đặt, Giờ đặt, Phiên, Mã, Sàn, Chiều, Loại lệnh, Giá đặt (nghìn đồng), Khối lượng, Đã khớp, Trạng thái, Lý do, Lý do vào lệnh |
| `dau-tu-gia-lap-lenh-khop-<ngày>.csv` | Phiên, Giờ khớp, Mã, Chiều, Khối lượng, Giá khớp (nghìn đồng), Giá trị, Phí, Thuế (đồng), Về tài khoản |

## Đo lường

Bảng `paper_events`: người dùng, ngày, loại sự kiện. Không lưu số tiền, mã hay khối lượng. Không dùng công cụ phân tích bên thứ ba.

| Chỉ số | Định nghĩa |
|---|---|
| Kích hoạt | Người dùng có lệnh khớp đầu tiên, tính trên số người mở trang |
| Hoạt động | Mở trang hoặc đặt lệnh trong 30 ngày |
| Quay lại | Hoạt động lại sau 7 ngày, 30 ngày kể từ lần đầu |
| Chuyển đổi | Bấm "Mở tài khoản tại …" ở màn hình Chuyển sang tài khoản thật và chuyển đổi được mạng tiếp thị liên kết hoặc đối tác xác nhận ([referral.md](referral.md), #87); bấm "Kết nối DNSE" và kết nối xong (#19) trong 30 ngày sau |

Trang quản trị (#42) hiện số tổng hợp theo tuần, chỉ admin.

- Ghi sự kiện: `open` khi mở tab Tổng quan (`GET /api/paper`), `order` khi đặt lệnh, `reset` khi đặt lại vốn; mỗi người một dòng mỗi ngày cho mỗi loại.
- Thẻ Đầu tư giả lập ở trang quản trị: 8 tuần gần nhất (tuần bắt đầu thứ Hai). Mới: mở trang lần đầu trong tuần. Kích hoạt: lệnh khớp đầu tiên trong tuần (ngày khớp đầu lấy từ `paper_fills`), cùng tỷ lệ chung trên số người đã mở trang. Hoạt động 30 ngày: mở trang hoặc đặt lệnh trong 30 ngày tới cuối tuần. Quay lại: trong nhóm người mới của tuần, số người còn hoạt động từ 7, 30 ngày sau ngày đầu, trên số người đã đủ ngày.
- Chơi thử (#88): số phiên chơi thử mở trong tuần và số phiên đã thành tài khoản ([trial.md](trial.md#đo-lường)).
- Chuyển đổi chưa đo, chờ #87 và nút Kết nối DNSE (#19).
- Code: `wyckoff/paper/metrics.py`, `paper` trong `/api/admin`.

## Chơi thử

Người chưa có tài khoản dùng được Đầu tư giả lập qua trang Bắt đầu (`/bat-dau`), chỉ cần nhập tên, dữ liệu giữ tới 23:59 hôm đó; đăng ký thì lệnh đã đặt chuyển sang tài khoản (#88, [trial.md](trial.md)).

## Dữ liệu và quyền riêng tư

- Tài khoản ảo, lệnh, danh mục là dữ liệu riêng (`for_user`): không gửi LLM, không vào tin cảnh báo kèm số lượng hay giá.
- Bảng mới (migration trong module): `paper_accounts`, `paper_orders`, `paper_fills`, `paper_ledger`, `paper_rules`, `paper_rule_alerts` (quy tắc đã báo), `paper_events`.
- Đặt lệnh, hủy lệnh là thao tác trong app, không ra ngoài; đặt lại vốn cần `{confirm: true}`.

## Bản quyền dữ liệu

Khóa market data `WYCKOFF_DNSE_MD_*` là của chủ hệ thống. Nến realtime (#70) chỉ cho admin vì cho người khác xem là phân phối lại ([broker-dnse.md](broker-dnse.md#nến-realtime-70)).

- Giai đoạn 1: server dùng nến phút để khớp sau phiên, không hiện nến phút hay bảng giá; người dùng chỉ thấy giá khớp của lệnh mình (giá đặt, giá mở cửa, giá đóng cửa, hoặc giá mở của một phút). Vẫn cần hỏi DNSE việc dùng dữ liệu theo cách này cho người dùng khác, gộp vào #48.
- Giai đoạn 2 (bảng giá, khớp từng tick, báo khớp tức thì) cần thỏa thuận phân phối dữ liệu với DNSE trước khi bật cho người ngoài. Từ 25/11/2026 dự án là MVP nội bộ (chỉ nhóm phát triển, [data-source.md](data-source.md#hướng-chọn-mvp-nội-bộ-rồi-hợp-tác-với-dnse)) nên khớp trong phiên chỉ bật ở máy, môi trường nội bộ.

## Khớp trong phiên

Giai đoạn 2, thêm ngày 25/11/2026. Bật bằng `WYCKOFF_PAPER_LIVE=1`, cần thêm `WYCKOFF_REALTIME=1` và khóa
`WYCKOFF_DNSE_MD_*` (dùng chung kết nối WebSocket với nến realtime #70). Tắt thì mọi lệnh khớp sau phiên như giai đoạn 1.

- **Phạm vi:** lệnh LO của tài khoản đã đăng ký, cả tài khoản giải. ATO, ATC, phiên chơi thử (#88) vẫn khớp sau phiên.
  Chưa có lệnh MP.
- **Nguồn:** `RealtimeHub` đăng ký kênh `tick_extra.G1` cho mã có lệnh chờ (`match_symbols`), như mã đang mở Bước giá.
  Mỗi lệnh khớp thật (giá `P`, khối lượng `V` cổ phiếu) gửi tới `PaperLive.on_trade`. Message lặp lại (tổng khối lượng
  trong ngày không tăng) bị bỏ.
- **Luật khớp** (`LiveMatcher` trong `wyckoff/paper/live.py`), chỉ xét lệnh khớp từ lúc lệnh vào sổ, không look-ahead:

  | Lệnh | Quy tắc |
  |---|---|
  | LO mua, còn chủ động (mọi lệnh khớp từ lúc đặt đều có `P` ≤ giá đặt) | Khớp ở `P` |
  | LO mua, đã nằm chờ (đã gặp `P` > giá đặt) | `P` < giá đặt: khớp ở giá đặt; `P` bằng giá đặt: chỉ khớp một phần |
  | LO bán | Đối xứng |

- **Thanh khoản:** mỗi lệnh khớp thật cộng `liquidity_pct`% (10%) của `V` vào hạn mức của lệnh giả lập, chạm đúng giá
  đặt thì nhân `touch_fraction` (0,5); hạn mức đủ lô 100 thì khớp. Lệnh khớp nhỏ được cộng dồn qua nhiều lần.
- **Trần, sàn không còn đối ứng:** lệnh mua không khớp ở giá trần khi giá thấp nhất trong ngày cũng là giá trần (chỉ
  khớp ở trần từ đầu phiên); đối xứng với giá sàn cho lệnh bán. Giai đoạn 1 xét cả phiên; trong phiên chỉ biết tới lúc đó.
- **Ghi sổ:** mỗi lần khớp ghi ngay vào `paper_fills` và sổ cái (`PaperStore.apply_live`, dưới khóa tài khoản), đủ khối
  lượng thì lệnh `filled`. Cột `paper_orders.live_until` (migration 6) là mốc cuối luồng tick đã xét lệnh liên tục,
  ghi lúc khớp và 15 giây một lần.
- **Hủy, sửa:** lệnh đang khớp trực tiếp thì phần đã khớp tới lúc hủy đã biết, nên hủy hay sửa đóng lệnh cũ ngay (mở
  phong tỏa ngay), không chờ job sau phiên.
- **Phần hở:** lệnh vào sổ trễ (mã vừa đăng ký, mất kết nối, server khởi động lại) thì phần từ `live_until` (hoặc lúc
  đặt) tới lúc luồng bắt đầu nghe được bù bằng nến 1 phút như giai đoạn 1, chỉ nến trọn phút; rồi khớp tiếp theo tick.
  Phút đang dở lúc luồng bắt đầu nghe bị bỏ qua.
- **Job sau phiên** vẫn chạy (lịch 15:10, 16:40): lệnh có `live_until` chỉ được khớp bằng nến phút từ phút sau mốc đó,
  như lệnh đã nằm chờ (không khớp chủ động ở nến đầu); không khớp hai lần cùng một đoạn.
- **Giao diện:** `/api/paper` có `live_matching`. Khi bật và còn lệnh chờ, trang Tổng quan hỏi lại mỗi 3 giây lúc tab đang
  hiện; lệnh khớp thêm thì hiện một dòng "Lệnh #… khớp thêm … cổ phiếu" và vẽ lại dấu khớp trên biểu đồ.
- **Giá danh mục trực tiếp:** khi bật, `/api/paper` báo cho `PaperLive.watch` các mã đang giữ và mã có lệnh khớp hôm nay;
  mỗi vòng 5 giây hub nghe nến của các mã đó tới 60 giây sau lần mở trang cuối. Giá trị cổ phiếu, tổng tài sản, lãi lỗ
  tính theo giá khớp gần nhất hôm nay (`price`, `price_source: "live"`, `price_at`); chưa có giá khớp hoặc giá tham chiếu
  lệch giá đóng cửa trong `cache/` (chờ điều chỉnh quyền) thì vẫn theo giá đóng cửa. Lãi lỗ trong phiên
  (`day_pnl_vnd`, từng mã và cả danh mục) = giá trị bây giờ − số cổ phiếu đầu phiên × giá tham chiếu − tiền mua hôm nay
  (gồm phí) + tiền bán hôm nay (sau phí, thuế); tổng là `null` khi một mã thiếu giá trực tiếp. Có cổ phiếu thì trang
  hỏi lại mỗi 3 giây khi `live_prices` (trong phiên), 60 giây khi ngoài phiên. Chỉ để hiển thị: xếp hạng giải, job sau
  phiên, quy tắc bán vẫn dùng giá đóng cửa; tài khoản giải đã kết thúc và phiên chơi thử không dùng giá trực tiếp.
- **Giới hạn:** vòng khớp chạy trong tiến trình api (lifespan của FastAPI), nên api phải chạy một tiến trình. Postgres là
  nguồn gốc; sổ trong RAM nạp lại 5 giây một lần và ngay khi đặt, hủy, sửa lệnh.

Test `tests/test_paper_live.py` (tick giả, nến phút giả, không gọi mạng).

## Giai đoạn 3

- **Giai đoạn 3:** Redis Streams giữa bộ thu dữ liệu và bộ khớp khi API chạy nhiều tiến trình; dịch vụ WebSocket riêng. Kafka không cần ở quy mô này. Làm cùng #81.

## Các bước

| Bước | Nội dung |
|---|---|
| 1. Tài liệu | File này, dòng #85 trong roadmap. Ngày 22/11/2026 |
| 2. Lõi tính | `wyckoff/paper/rules.py` (kiểm tra lệnh, phiên áp dụng), `wyckoff/paper/matching.py` (khớp theo nến phút, thanh khoản), `wyckoff/paper/calendar.py` (ngày giao dịch, T+2, `config/holidays.yaml`). Hàm thuần, test không gọi mạng, có test lệnh không khớp nhờ giá trước lúc đặt. Xong ngày 24/11/2026: thêm `wyckoff/paper/settings.py` (`config/paper.yaml`, khóa sai thì báo lỗi), phiên áp dụng nằm ở `calendar.session_for`, `tests/test_paper.py` |
| 3. Sổ cái | `wyckoff/paper/store.py`: migration, `PaperStore.for_user` (đặt, hủy, khớp, hết hạn, đặt lại vốn, số dư), test Postgres: tổng sổ cái khớp số dư, phong tỏa mở đúng. Xong ngày 24/11/2026: bỏ bảng `paper_lots` (vị thế tính từ `paper_fills`), đặt lại vốn đóng tài khoản cũ và mở tài khoản mới, giữ lịch sử; `tests/test_paper_store.py` |
| 4. Job khớp | `scripts/paper_match.py [--dry-run] [--date]`: tải nến phút DNSE, khớp, hết hạn lệnh; lịch Task Scheduler trên máy và `wyckoff-paper.timer` trên VM ([release.md](release.md)). Xong ngày 24/11/2026: [Job khớp sau phiên](#job-khớp-sau-phiên), `tests/test_paper_job.py` (nến DNSE giả, không gọi mạng) |
| 5. API và giao diện | `/api/paper*`, menu mới, bỏ trang Giả lập mua bán cũ khỏi Danh mục, tab Tổng quan, Sổ lệnh, Lịch sử; form lệnh dùng lại `OrderTicket.tsx`; biểu đồ `PaperChart` ([Biểu đồ cổ phiếu](#biểu-đồ-cổ-phiếu)); [handoff-dashboard.md](handoff-dashboard.md), test giao diện `tests_ui/`. Xong ngày 24/11/2026: route ở `wyckoff/web/paper_routes.py`, giá tham chiếu và sàn ở `wyckoff/paper/quotes.py` ([Giá tham chiếu](#giá-tham-chiếu-và-sàn-của-mã)), `components/paper/` (form `PaperTicket` dùng lại ô nhập, cách đọc giá, hộp thoại của `OrderTicket.tsx`, không dùng cả form vì form đó gắn với OTP, gói vay DNSE); `tests/test_paper_api.py`, `tests_ui/test_paper_ui.py` thay `test_forward_ui.py`; `scripts/seed_demo.py` đặt lại tài khoản ảo của tài khoản thử |
| 6. Quy tắc bán, CSV, đo lường | `paper_rules`, nhãn Chốt lãi / Chốt lỗ, cảnh báo; xuất CSV (`export_csv.py`); `paper_events` và số tổng hợp ở trang quản trị. Xong ngày 24/11/2026: [Quy tắc bán](#quy-tắc-bán), [Xuất CSV](#xuất-csv), [Đo lường](#đo-lường); bảng `paper_rule_alerts` để báo một lần mỗi lần nắm giữ; chuyển đổi chưa đo; `tests/test_paper_rules.py`, test giao diện thêm, xóa quy tắc ở form Bán |

Mỗi bước một PR. Liên quan nhưng khác: #9 Mô phỏng chiến lược là backtest một chiến lược trên dữ liệu lịch sử, không phải tài khoản người dùng tự đặt lệnh.

## Quyết định

Người dùng chốt ngày 22/11/2026:

| Câu hỏi | Quyết định |
|---|---|
| Trang Giả lập mua bán cũ (#60) | Bỏ khỏi giao diện, dữ liệu giữ trong database. Lúc đầu chốt đổi tên thành tab Vị thế nhập tay, bỏ cùng ngày sau khi xem lại mockup |
| Cách khớp ở giai đoạn 1 | Tạm thời sau phiên theo nến 1 phút; khớp trong phiên chờ thỏa thuận dữ liệu với DNSE |
| Vốn, phí, thuế, thanh khoản | 100.000.000 đồng (sửa ngày 22/11/2026, trước là 500.000.000 đồng); phí 0,15% mỗi chiều; thuế bán 0,1%; khớp tối đa 10% khối lượng mỗi phút |
| Lô lẻ, lệnh MP, lệnh điều kiện | Chưa làm |
| Tiền bán | Tạm thời chờ T+2 như đặc tả, chưa cho mua ngay bằng tiền bán |
| Phân quyền | Mọi người dùng, không phân gói |
| Biểu đồ | TradingView Lightweight Charts; đổi sang Advanced Charts khi được cấp phép |
