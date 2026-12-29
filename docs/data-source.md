# Nguồn dữ liệu

Cập nhật: 11/11/2026. Tài liệu này phục vụ việc "Quyết định nguồn dữ liệu lâu dài" ở mục Đang làm của [roadmap](roadmap.md). Đây là ghi chép kỹ thuật, không phải ý kiến pháp lý.

## Hiện trạng

- Từ 20/11/2026, cấu hình của dashboard và script đồng bộ lấy giá thẳng từ DNSE Open API, `vnstock` chỉ còn là dự phòng ([Nguồn DNSE trực tiếp](#nguồn-dnse-trực-tiếp)).
- Từ 11/11/2026, giá lấy qua `vnstock` 6, nguồn chính DNSE, dự phòng SSI, cả cổ phiếu và VN-Index (`wyckoff/data/fetcher.py`). Trước đó dùng `vnstock` 5.x với nguồn VCI, KBS; `cache/` hiện có được tải bằng nguồn cũ.
- `vnstock` 6.0.0 bỏ `Quote`, `Vnstock`, `Listing` và các nguồn VCI, KBS. Nguồn còn lại là Open API chính thức của công ty chứng khoán (`dnse`, `ssi`, `tcbs`, `fhsc`), mỗi nguồn cần khóa của chính người dùng (`vnstock-oapi keys set <nguồn>`). Điều khoản DNSE mà `vnstock-oapi` tóm tắt (§2(đ)): dữ liệu chỉ phục vụ mục đích của chính khách hàng, không cung cấp cho bên thứ ba khi chưa được DNSE chấp thuận bằng văn bản.
- `cache/` có 321 file `*_1D.csv`, khoảng 31 MB, lịch sử từ 11/2016 (đếm ngày 11/11/2026). Giá đã điều chỉnh, tính bằng nghìn đồng.
- Từ 24/09/2026, PyPI để `vnstock` ở trạng thái `quarantined`, nên máy mới không cài được bằng `pip`. Server chỉ đọc CSV, không cần gói này ([deploy](deploy.md)).

## Nguồn DNSE trực tiếp

Từ 20/11/2026 (#46), dashboard, `scripts/sync_cache.py` và `scripts/scan_market.py` (cấu hình `config/v3.yaml`,
`data.provider: dnse`) lấy giá ngày thẳng từ `GET /price/ohlc` của DNSE Open API (`wyckoff/data/dnse_ohlc.py`), không qua
`vnstock`. Nguồn `dnse` của `vnstock` cũng gọi đúng endpoint này; đi thẳng thì bỏ được lõi Rust đóng của `vnstock` chạy
chung tiến trình với khóa và các lần gọi về `vnstocks.com`. `Config()`, `config/default.yaml` và `backtest.py` vẫn dùng
`vnstock` để giữ hành vi cũ.

**Khóa.** Dùng chung khóa market data production của nến realtime (#70): `WYCKOFF_DNSE_MD_API_KEY`,
`WYCKOFF_DNSE_MD_API_SECRET` (biến môi trường hoặc `.env`). DNSE chỉ cấp một khóa production tại một thời điểm, nên đổi
khóa chỉ sửa `.env` (và Key Vault khi lên Azure). Khóa không còn nằm trong Windows Credential Manager như khi đặt bằng
`vnstock-oapi keys set`.

**Số đo ngày 20/11/2026** (`scripts/check_dnse_data.py`, khóa production):

| Điểm | Kết quả |
|---|---|
| Lịch sử | Một lần gọi trả trọn lịch sử: cổ phiếu từ 03/2012, VNINDEX từ 01/2010, VN30 từ 05/2020; dưới 1 giây mỗi lần |
| Chỉ số | Gửi `type=INDEX`; `type=STOCK` với VNINDEX trả 400 `invalid symbol`. Có cả VN30, HNX30; HNX-Index là mã `HNX` (gửi `HNXINDEX` trả 400), VN100 và UPCoM-Index là `VN100`, `UPCOM` (kiểm tra 26/12/2026). Nến 1 phút có đủ cho chỉ số (thẻ chỉ số của Bảng giá, kiểm tra 28/11/2026) |
| Điều chỉnh giá | Đã điều chỉnh. Tỉ lệ close `cache/`/DNSE của 19 mã trong năm 2026 nằm trong 0,9991–1,0005, khớp hoàn toàn từ 08/2023 |
| Khối lượng | Cổ phiếu khớp 1:1; VNINDEX khoảng 0,92–0,93 lần `cache/` (định nghĩa khối lượng chỉ số khác) |
| Tần suất | 40 lần gọi liên tiếp trong 6,4 giây, không bị chặn; 320 mã khoảng 1 phút |

**Chênh lệch với `cache/` cũ** (tải bằng VCI, KBS): BSR lệch khoảng 10% giai đoạn 2018–2022 (cách điều chỉnh khác);
`cache/` của VHM có 155 phiên 2016–2017 trước khi VHM niêm yết (05/2018), nhiều khả năng của mã cũ trùng tên; VNINDEX trên
DNSE thiếu 33 phiên cũ (gần nhất 12/08/2024). Đổi nguồn không ghi đè lịch sử đã có: `get_ohlcv` chỉ tải phần mới và
nối vào khi vùng chồng lấn khớp. Khi có sự kiện quyền, vùng chồng lấn lệch thì tải lại trọn lịch sử từ DNSE (một lần
gọi), nên lịch sử cũ của mã đó theo DNSE và kết quả backtest có thể dịch nhẹ.

**Dự phòng.** DNSE lỗi (mạng, khóa) thì thử `vnstock` nếu máy có cài (`data.vnstock_fallback`, mặc định bật). Có dữ
liệu DNSE thì dùng luôn dù mã niêm yết sau ngày bắt đầu, không rơi sang `vnstock`. Sau khoảng hai tuần chạy ổn thì tắt
dự phòng, bỏ `vnstock` khỏi `requirements.txt` và xóa khóa cũ bằng `vnstock-oapi keys delete dnse`. `wyckoff/backtest/universe.py`
(danh sách rổ VN30) vẫn dùng `vnstock`; DNSE có `/market/instruments` để thay sau.

Kiểm tra trước khi đồng bộ:

```bash
python scripts/check_dnse_data.py HPG FPT VNINDEX     # khóa, độ phủ, độ khớp với cache/
python scripts/check_dnse_data.py --all --since 2025-01-01
```

## Khối ngoại

Từ 26/12/2026 (#11). Giá trị nhà đầu tư nước ngoài mua, bán theo phiên, lấy từ `GET /price/{mã}/foreign-trading` của DNSE Open API
bằng khóa market data `WYCKOFF_DNSE_MD_*` (`wyckoff/data/dnse_foreign.py`), lưu Postgres (`wyckoff/foreign_flow.py`), hiện ở
phần Khối ngoại của trang Thị trường (thẻ của từng mã bỏ cùng bố cục cũ của trang Phương pháp Wyckoff ngày 29/12/2026, API giữ). Chỉ mô tả: không vào pha, sự kiện,
độ tin cậy, backtest hay payload LLM.

**Số đo ngày 26/12/2026** (khóa production):

| Điểm | Kết quả |
|---|---|
| Dạng dữ liệu | Mỗi lần gọi một mã, khoảng tối đa 24 giờ; các lần cập nhật trong phiên, mới nhất trước, `total*` cộng dồn cả phiên nên chỉ cần `limit=1` |
| Phạm vi số | Gộp khớp lệnh, lô lẻ và thỏa thuận, nguồn không tách được |
| Độ khớp | Cổ phiếu HOSE phiên 25/12/2026: mua 1.355,4 tỷ, bán 1.845,5 tỷ, ròng -490,1 tỷ đồng; VIC -463,8 tỷ. Bằng số báo chí đăng |
| Lịch sử | Từ 08/04/2026; phiên 07/04/2026 rỗng ở mọi mã thử |
| Giờ chốt | HOSE khoảng 15:33, HNX và UPCoM còn cập nhật tới khoảng 16:11 |
| Chỉ số | VNINDEX trả rỗng, nên tổng HOSE là tổng của từng mã |
| Room | Trường room trước 23/09/2026 lẫn số của mã khác, nên không lưu |
| Giới hạn | Header báo 100.000, nhưng trả 429 `OA-400` sau khoảng 10.000 lần gọi trong ngày (6.000 lần cuối trong khoảng 5 phút); hơn 30 phút sau vẫn 429, không có `Retry-After`. Các đường khác của cùng khóa không bị ảnh hưởng |

**Lưu trữ.** `foreign_days` mỗi mã mỗi phiên một dòng: cổ phiếu và đồng, số nguyên; mã không có giao dịch khối ngoại vẫn có dòng số 0.
`foreign_sessions` ghi số mã đã hỏi và số mã lỗi của phiên; tổng HOSE chỉ hiện phiên lỗi không quá 1% số mã. Sàn của mã lấy
theo chính phiên đó, nên mã từ HNX chuyển sang chỉ vào tổng HOSE từ 28/12/2026. Danh sách mã lấy theo niêm yết hiện tại, nên tổng
HOSE của phiên cũ thiếu mã đã rời sàn từ đó tới nay. Phiên trước, cửa sổ 5, 20, 60 phiên và chuỗi phiên không nối qua phiên
thiếu số (`latest_gap`); ngày nghỉ đột xuất chưa có trong `config/holidays.yaml` cũng bị coi là phiên thiếu. So các phiên bằng giá trị, không bằng khối
lượng, vì khối lượng của nguồn chưa điều chỉnh còn `cache/` thì đã điều chỉnh.

**Đồng bộ.** `scripts/sync_foreign.py` hỏi mọi cổ phiếu HOSE và mã có nến trong `cache/`, 4 luồng: khoảng 500 lần gọi mỗi phiên,
từ 28/12/2026 khoảng 750 vì 298 mã HNX chuyển sang HOSE. Phiên dưới 150 mã có khối ngoại thì coi là nguồn chưa đủ số và không ghi;
danh sách niêm yết dưới 300 mã HOSE thì dừng với mã thoát 1.

```bash
python scripts/sync_foreign.py --dry-run     # tải phiên gần nhất và in, không ghi
python scripts/sync_foreign.py               # 5 phiên gần nhất, chỉ hỏi mã chưa có số
python scripts/sync_foreign.py --backfill    # phiên mới trước, rồi bù dần về 08/04/2026
python scripts/sync_foreign.py --refresh 2026-12-25   # hỏi lại mọi mã của một phiên rồi ghi đè, khi số đã lưu bị thiếu
```

Mỗi lượt dừng ở `--max-calls` (mặc định 5.000, khoảng 10 phiên) để không chạm giới hạn của DNSE; giới hạn tính chung cho mọi máy
dùng cùng khóa. Hết hạn mức giữa chừng thì phiên đang tải không được ghi, các phiên đã ghi giữ nguyên. Mã thoát 1 chỉ khi phiên
gần nhất chưa đủ số.

Trên VM, job chạy 16:30 thứ Hai–thứ Sáu trong container `api` và tự bù phiên cũ: cửa sổ 60 phiên đủ sau khoảng 6 tối, toàn bộ
lịch sử sau khoảng 3 đến 4 tuần. Cài một lần, sau khi image mới đã chạy:

```bash
sudo cp deploy/wyckoff-foreign.service deploy/wyckoff-foreign.timer /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now wyckoff-foreign.timer
sudo systemctl start wyckoff-foreign.service      # chạy lượt đầu ngay
journalctl -u wyckoff-foreign -n 30
```

**Điều khoản.** Như giá, điều khoản DNSE hạn chế đưa dữ liệu cho bên thứ ba; xin chấp thuận thì xin cả số khối ngoại.

**Tự doanh** chưa có: DNSE không cung cấp. FHSC và SSI có trong API nhưng cần khóa riêng và điều khoản cũng cấm cung cấp cho bên thứ ba.

## Chỉ số cơ bản

Tab Thông tin của Đầu tư giả lập cần tên công ty, ngành, số cổ phiếu lưu hành, EPS (`docs/paper-trading.md#tab-thông-tin`).
Dò ngày 27/11/2026:

- Open API DNSE chỉ có `GET /price/{mã}/secdef` (sàn, ISIN, trần, sàn, tham chiếu, ngày niêm yết); `/price/{mã}/info`,
  `/company`, `/fundamental`, `/financial`, `/instruments/{mã}` trả 404. Điều khoản DNSE cũng hạn chế đưa dữ liệu cho bên
  thứ ba.
- Endpoint công khai của TCBS (`tcanalysis`) trả 403 sau lớp chống bot; không vượt lớp này.

Dò lại ngày 28/11/2026 (vnstock 6.0.0): `vnstock` 6 vẫn có dữ liệu công ty và tài chính, chuyển sang lớp `Reference`,
`Fundamental` và chỉ qua nguồn `fhsc` (FHSC Open API, khóa `FHSC_API_KEY`, `vnstock-oapi keys set fhsc`):

| Cần | Hàm vnstock 6 | Ghi chú |
|---|---|---|
| Danh sách mã 3 sàn, ngành, cổ phiếu lưu hành | `Market("fhsc").equity.screener(exchange=...)` | cột `symbol, exchange, sector_slug, outstanding_shares, eps, pe`; 50 dòng một trang |
| Tên ngành | `Market("fhsc").sector.comparison()` | `sector_slug, name, sector_level` |
| EPS theo quý | `Fundamental().equity(mã).ratio(period="quarter", source="fhsc")` | mỗi kỳ một dòng, khóa `year, quarter`, `eps` theo đồng |

`Reference().equity.list` có cột `icb_code`, `icb_name` nhưng chỉ có nguồn dnse, ssi; bản dnse (khóa
`WYCKOFF_DNSE_MD_*`) trả đủ 1.517 cổ phiếu (HOSE 412, HNX 299, UPCOM 806) với hai cột ICB rỗng và tên cột thật là
`organ_name`. Nguồn fhsc của `Reference` chỉ có `equity.catalog` (symbol, name) và `company.info` từng mã.

### Mã HNX, UPCOM

`GET /instruments` (khóa `WYCKOFF_DNSE_MD_*`, phân trang `page`, `pageSize`) trả 2.141 dòng; cổ phiếu có `securityGroupId` = `ST`, `marketId` STO = HOSE (412), STX = HNX (299), UPX = UPCOM (806), còn lại là chứng quyền, ETF, trái phiếu, phái sinh (`wyckoff/data/dnse_instruments.py`, đo 29/11/2026).

```bash
python scripts/sync_symbols.py --from-dnse [--dry-run] [--moved-at 2026-12-28]   # mã đổi sàn, tên và mã UPCOM vào config/symbols.csv
python scripts/sync_liquid.py [--measure-only|--dry-run] # đo thanh khoản, tải nến mã đạt ngưỡng vào cache/
```

Chỉ tải nến mã đạt ngưỡng: trung vị giá trị khớp (đóng cửa × khối lượng) 20 phiên gần nhất từ 0,5 tỷ đồng mỗi phiên, có đủ 15 phiên. Đo 29/11/2026: HNX 190 mã đo được, 46 đạt; UPCOM 266 đo được, 45 đạt (ngưỡng 1 tỷ chỉ còn 33 và 31). Mã tụt dưới ngưỡng không bị gỡ; chạy lại `sync_liquid.py` mỗi tháng để thêm mã mới. Sau đó `sync_cache.py` tự cập nhật hằng ngày vì đọc mọi mã trong `cache/`.

### HNX chuyển sang HOSE

Từ 28/12/2026 cổ phiếu niêm yết trên HNX giao dịch ở HOSE: phiên cuối trên HNX là 23/12/2026, ngày 24 và 25/12 các mã này
ngừng giao dịch, giá tham chiếu ngày 28/12 là giá đóng cửa 23/12, biên độ ±7%, bước giá và loại lệnh theo HOSE. HNX-Index,
HNX30 ngừng tính. UPCoM vẫn do HNX vận hành.

- `config/symbols.csv` có thêm hai cột `old_exchange`, `moved_at`: 298 mã là `HOSE,...,HNX,2026-12-28`. BNA giữ `HNX` vì DNSE
  không còn trả mã này và chưa có tin về sàn mới; mã không có dữ liệu giá nên không hiện trong app.
- Trần, sàn của một phiên tính theo sàn **của phiên đó** (`SymbolInfo.exchange_on(ngày)`): Bảng giá, Danh mục giả lập còn hiện
  giá phiên 23/12 thì vẫn là ±10%, Thử nắm giữ đếm chuỗi giảm hết biên độ theo từng phiên.
- `sync_symbols.py --from-dnse` chuyển sàn các mã đã có trước (ghi `moved_at`, mặc định ngày chạy), rồi mới ghép danh sách
  UPCOM. Sàn trả danh sách rỗng thì script dừng, không ghi gì: bản trước 26/12/2026 sẽ xóa mọi mã HNX khi DNSE trả 0 mã.
- `sync_liquid.py` vẫn xét mã từ HNX theo ngưỡng thanh khoản riêng (`--exchange HNX`, theo `old_exchange`).
- Quy tắc của HNX trong code (biên độ, bước giá, giờ phiên, loại lệnh) giữ lại cho phiên và lệnh trước 28/12/2026.
- Thẻ chỉ số thay HNX30, HNXINDEX bằng VN100, UPCOMINDEX ([Thẻ chỉ số](paper-trading.md#thẻ-chỉ-số)); bộ lọc cũ chọn sàn HNX
  giữ nguyên và có lời giải thích ([screener.md](screener.md#sàn-hnx-trong-bộ-lọc-cũ)).

Hiện dùng: tên và sàn từ `config/symbols.csv`; số cổ phiếu lưu hành từ file Excel niêm yết của sàn, thiếu thì từ FHSC;
ngành và EPS nhập tay ở `config/fundamentals.csv`, thiếu thì từ FHSC (`python scripts/sync_fundamentals.py --fetch`,
`wyckoff/data/fhsc_fundamentals.py`). Schema không nói `eps` của dòng quý là 4 quý gần nhất hay riêng quý đó, nên lượt
`--fetch` đầu so hai cách với `eps` của screener và lưu lựa chọn (`--eps-mode ttm|sum4` để chọn tay). Chưa có khóa fhsc
trên máy phát triển thì hai ô này vẫn là `—`.

## Vì sao phải quyết định

Có hai vấn đề tách biệt nhau.

**1. Cài đặt và bảo trì.** Gói bị cách ly nên không cài được trên máy mới hay trong CI. Kể từ thế hệ 5, `vnstock` là lõi Rust đóng gói sẵn, phát hành theo giấy phép riêng; kho GitHub cũ đã lưu trữ. Như vậy phần thu thập dữ liệu đang phụ thuộc vào một gói mà dự án không tự build lại được.

**2. Quyền sử dụng dữ liệu.** Đây là vấn đề lớn hơn khi có #34–#36. Giấy phép `vnstock` bản `license-2026.11.1` công bố ngày 10/11/2026, hiệu lực từ 30/11/2026 ([giấy phép](https://vnstocks.com/onboard/giay-phep-su-dung)), quy định:

| Điểm | Nội dung |
|---|---|
| Bản Cộng đồng (miễn phí) | Chỉ cho mục đích cá nhân, học tập, nghiên cứu |
| Bản Mở rộng (trả phí) | Dùng cho công việc của chính mình, kể cả có thu nhập, trong giới hạn người dùng, thiết bị, tính năng của gói |
| Dữ liệu nguồn | `vnstock` không cấp quyền gì với dữ liệu của VCI, KBS...; người dùng tự kiểm tra điều khoản của từng nguồn về truy cập, lưu trữ, hiển thị và phân phối lại. Không gói nào có quyền bán lại dữ liệu nguồn |
| Sản phẩm cho bên thứ ba truy xuất dữ liệu | Cần thỏa thuận riêng bằng văn bản |

Hệ quả:

- **Dùng riêng như hiện nay:** vẫn nằm trong phạm vi bản Cộng đồng.
- **Mở cho người khác đăng ký và thu phí (#34–#36):** mua bản Mở rộng cũng không đủ. Dashboard hiển thị biểu đồ giá và khối lượng, tức là hiển thị lại dữ liệu nguồn cho người dùng trả phí. Quyền này phải xin từ chủ dữ liệu, không phải từ `vnstock`. VCI và KBS cung cấp dữ liệu qua `vnstock` mà không có hợp đồng với dự án này.

## Các phương án

| Phương án | Giải quyết cài đặt | Cho phép thu phí | Ghi chú |
|---|---|---|---|
| A. Giữ `vnstock` bản Cộng đồng | Không | Không | Đủ cho dùng riêng. Cần giữ một máy đã cài sẵn để đồng bộ |
| B. `vnstock` bản Mở rộng | Có thể (gói của nhà cung cấp) | Không | Chỉ mở rộng quyền dùng phần mềm, không cấp quyền dữ liệu |
| C. API của công ty chứng khoán: SSI FastConnect Data, DNSE | Có | Chưa rõ | Có EOD và realtime, gắn với tài khoản khách hàng của công ty đó. Tài liệu công khai không nói về quyền hiển thị lại cho người dùng khác; phải hỏi trực tiếp. DNSE trùng hướng với #19 |
| D. Nhà cung cấp dữ liệu có hợp đồng (ví dụ FiinGroup) | Có | Có, nếu hợp đồng ghi rõ | Thường có phí; hỏi gói cho ứng dụng có người dùng cuối |
| E. Mua trực tiếp từ Sở giao dịch (HOSE, HNX) | Có | Có, theo hợp đồng | Chưa tìm được điều khoản và biểu phí công khai |

Chưa có số liệu giá của C, D, E: tài liệu công khai của SSI và DNSE không nêu phí hay điều khoản phân phối lại (kiểm tra ngày 11/11/2026).

## Câu hỏi gửi nhà cung cấp

1. Được hiển thị giá và khối lượng cho người dùng cuối trả phí không? Có giới hạn số người dùng không?
2. Được hiển thị kết quả tính từ dữ liệu (nhãn giai đoạn, sự kiện, mức giá) không, và có khác quyền hiển thị dữ liệu thô không?
3. Có giá điều chỉnh theo cổ tức, chia tách không? Lịch sử EOD bao xa (dự án cần từ 2016 cho backtest)?
4. Có đủ mọi mã HOSE, HNX, UPCoM và các chỉ số (VN-Index) không?
5. Giới hạn tần suất gọi, cách tính phí (theo người dùng, theo request, trọn gói), thời hạn hợp đồng.
6. Được lưu dữ liệu lâu dài trên server của mình không, và khi chấm dứt hợp đồng có phải xóa không?

## Hướng đã chốt: ba giai đoạn

Người dùng chốt ngày 11/11/2026 (xem [roadmap](roadmap.md#giai-đoạn-dự-án)).

### Giai đoạn 1: phát triển nội bộ (hiện tại)

Dùng `vnstock` 6 bản Cộng đồng với khóa DNSE hoặc SSI của chủ hệ thống. Vì `vnstock` 6 chỉ còn nguồn Open API, phần lấy dữ liệu của #46 đã có từ giai đoạn này; việc còn lại của #46 là so với `cache/` cũ tải bằng VCI, KBS. Chỉ chủ hệ thống dùng, nằm trong phạm vi "cá nhân, học tập, nghiên cứu". Có thể làm cả tài khoản, gói đăng ký, phân quyền để kiểm tra chúng chạy đúng, miễn là không mở cho người khác và thanh toán chỉ chạy sandbox.

### Giai đoạn 2: thử nghiệm với Developer API

Đăng ký Developer API của công ty chứng khoán (SSI FastConnect Data hoặc DNSE) bằng tài khoản của chủ hệ thống, dùng để đối chiếu với dữ liệu `vnstock` (#46). Đây là khách hàng dùng dữ liệu cho chính mình nên nhiều khả năng nằm trong điều khoản API; vẫn phải đọc điều khoản trước khi dùng.

Về kỹ thuật: `get_ohlcv` trong `wyckoff/data/loader.py` đã nhận `source_fn` bất kỳ, nên chỉ cần viết thêm một hàm trong `fetcher.py` trả về OHLCV cùng chuẩn. Việc chính là so giá điều chỉnh với `cache/` hiện có, vì chênh lệch điều chỉnh sẽ làm đổi swing, range và sự kiện.

### Giai đoạn 3: OAuth của công ty chứng khoán

Ý tưởng: người dùng ủy quyền qua OAuth, hệ thống lấy dữ liệu bằng token của chính người đó. Hướng này có lợi vì dữ liệu đi theo quan hệ khách hàng của từng người với công ty chứng khoán, không phải hệ thống tự phân phối dữ liệu. Nhưng chưa chắc hợp pháp và chưa chắc làm được về kỹ thuật, vì những điểm sau:

1. **Phạm vi của token.** OAuth của công ty chứng khoán thường cấp quyền với tài khoản (số dư, lệnh, danh mục). Dữ liệu thị trường lấy bằng token người dùng có thể chỉ dành cho chính người đó xem, không cho bên thứ ba lưu và dùng lại.
2. **Dữ liệu dùng chung.** Engine, trình quét, trang thị trường và `cache/` dùng một bộ dữ liệu cho mọi người. Lấy bằng token của người A rồi hiển thị cho người B là phân phối lại. Muốn tránh thì mỗi người chỉ được thấy dữ liệu lấy bằng token của mình, nghĩa là quét toàn thị trường riêng cho từng người: tốn tài nguyên và dễ vượt giới hạn tần suất.
3. **Phải là đối tác.** Theo [Thời báo Tài chính](https://thoibaotaichinhvietnam.vn/xay-nen-phap-ly-mo-duong-cho-he-sinh-thai-dau-tu-so-200229.html), dự thảo Thông tư của Bộ Tài chính đề xuất công ty chứng khoán công khai danh sách đối tác kết nối qua Open API và kiểm soát phạm vi truy cập dữ liệu. Nếu được ban hành, nhiều khả năng phải ký hợp tác với từng công ty. Chưa kiểm tra trạng thái của văn bản này.
4. **Dữ liệu cá nhân.** Token và danh mục là dữ liệu cá nhân theo Nghị định 13/2023: cần đồng ý của người dùng, mã hóa, cho phép thu hồi.
5. **Người không có tài khoản.** Người dùng không mở tài khoản ở công ty đã kết nối thì không có dữ liệu, nên gói miễn phí và khóa học (#37, #45) vẫn cần một nguồn khác.

Câu hỏi cho công ty chứng khoán và luật sư (#48):

1. Ứng dụng bên thứ ba có được lấy dữ liệu thị trường bằng token OAuth của khách hàng không? Có được lưu lại không, lưu bao lâu?
2. Kết quả tính từ dữ liệu đó (nhãn giai đoạn, sự kiện, kết quả quét) có được hiển thị cho người dùng khác không?
3. Có phải ký thỏa thuận đối tác không? Điều kiện và phí?
4. Dịch vụ thu phí, mô tả trạng thái kỹ thuật và quy tắc người dùng tự đặt, có bị xem là tư vấn đầu tư chứng khoán không?

Nếu câu trả lời là không được phép, phương án dự phòng là hợp đồng dữ liệu (D hoặc E).

### Phản hồi của DNSE về OAuth

DNSE trả lời bằng văn bản (ghi nhận 25/11/2026): hiện chưa ra mắt tính năng liên kết đối tác qua OAuth OpenAPI; khi sản phẩm chính thức hoạt động, DNSE sẽ thông báo cho khách hàng.

Quyết định của người dùng (25/11/2026): **không lấy dữ liệu thị trường bằng token OAuth của khách hàng.** #47 chuyển sang không làm; câu hỏi 1–3 ở trên không còn cần hỏi. Hai hướng đang xem:

| Hướng | Cách làm | Việc cần làm trước |
|---|---|---|
| Tài khoản của chủ hệ thống | Dùng khóa market data của chủ hệ thống (như `WYCKOFF_DNSE_MD_*` hiện nay) để lấy dữ liệu cho mọi người dùng | Xin DNSE cho phép bằng văn bản; hỏi thêm Sở giao dịch (HOSE, HNX) nếu việc hiển thị lại cần giấy phép phân phối dữ liệu của Sở |
| API của bên thứ ba | Nhà cung cấp dữ liệu có hợp đồng (phương án D) hoặc mua trực tiếp từ Sở (E) | Hỏi theo [Câu hỏi gửi nhà cung cấp](#câu-hỏi-gửi-nhà-cung-cấp), so phí và điều khoản hiển thị lại |

Câu hỏi cho DNSE với hướng tài khoản của chủ hệ thống:

1. Dữ liệu lấy bằng khóa market data của một khách hàng có được hiển thị cho người dùng khác của ứng dụng (giá, khối lượng, biểu đồ) không? Có khác khi chỉ hiển thị kết quả tính (nhãn giai đoạn, sự kiện) không?
2. Có được lưu lịch sử giá trên server riêng không, và có giới hạn số người dùng hay tần suất gọi không?
3. Có cần thỏa thuận đối tác hay giấy phép từ Sở giao dịch không? Điều kiện và phí?

Câu hỏi 4 ở trên (dịch vụ thu phí có bị xem là tư vấn đầu tư) và Nghị định 13/2023 vẫn thuộc #48.

### Hướng chọn: MVP nội bộ rồi hợp tác với DNSE

Người dùng chọn ngày 25/11/2026:

1. **Giữ MVP nội bộ.** Không công khai dữ liệu; chỉ nhóm phát triển dùng, phải đăng nhập (thêm Cloudflare Access khi dựng xong môi trường Azure). Các tính năng mở cho người ngoài vẫn tắt: chơi thử `WYCKOFF_TRIAL` (#88), thu tiền thật `WYCKOFF_PAYMENTS_LIVE` (#35), mã mời chỉ cấp cho người trong nhóm.
2. **Xong MVP thì đề xuất hợp tác với DNSE (#91).** Bước đầu là chương trình cộng tác viên, tiếp thị liên kết (cùng hướng link giới thiệu của #87, chuyển từ mạng Accesstrade, Adpia sang ký trực tiếp với DNSE). Sau đó xin vào chương trình đối tác phát triển hệ sinh thái để được cấp market data hiển thị công khai.
3. **Dự phòng:** DNSE không đồng ý thì dùng API bên thứ ba có hợp đồng (phương án D, E).

Câu hỏi đưa vào đề xuất gửi DNSE, ngoài ba câu ở mục trên:

1. Nhóm phát triển vài người cùng xem dữ liệu lấy bằng khóa market data của chủ hệ thống trong giai đoạn MVP có nằm trong điều khoản Open API không?
2. Chương trình đối tác hệ sinh thái có cấp quyền hiển thị dữ liệu cho người dùng không có tài khoản DNSE không? Điều kiện (số khách mở tài khoản, phí, hợp đồng) là gì?
3. Đối tác có được dùng tên, logo DNSE trên ứng dụng không?

Quyết định chọn nguồn và ký hợp đồng thuộc về người dùng.
