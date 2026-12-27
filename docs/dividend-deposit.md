# Cổ tức hay gửi tiết kiệm

Trang `/co-tuc-tiet-kiem` (#110, menu Công cụ) trả lời một câu: cùng một số vốn, mua một mã trả cổ tức đều hay gửi tiết kiệm 12 tháng thì tới hôm nay bên nào có nhiều tiền hơn. Bố cục theo mockup Codex, người dùng chọn ngày 27/12/2026.

Trang chỉ kể lại chuyện đã xảy ra. Không có dự báo, không xếp hạng mã, không khuyến nghị mua bán.

## Cách tính

`GET /api/stocks/{mã}/dividends-vs-deposit?years=5&reinvest=true&tax=true&rate=5.5` (`wyckoff/dividend_compare.py::compare_view`), không gọi mạng, không dùng LLM. `rate` bỏ trống thì theo lãi suất Big4 từng năm.

**Phía cổ phiếu**

- Mua hết vốn ở giá đóng cửa của phiên cuối cùng không sau ngày này 1, 3, 5 hoặc 10 năm trước, trừ phí mua theo `config/paper.yaml`. Cho mua cổ phiếu lẻ. Chưa bán ở cuối kỳ nên chưa có phí bán, thuế bán.
- Giữ trước ngày giao dịch không hưởng quyền thì có quyền. Từ ngày đó cổ tức tiền mặt được tính vào tài sản (đang chờ về), tới ngày trả mới có tiền.
- **Tái đầu tư:** ngày tiền về thì mua thêm ở giá đóng cửa, có phí mua. Tắt đi thì giữ tiền mặt, không sinh lời.
- **Thuế cổ tức 5%** chỉ trừ vào cổ tức tiền mặt. Cổ phiếu được chia thêm cộng thẳng vào số đang giữ.
- **Cổ tức bằng cổ phiếu** không tính là tiền mặt: số cổ phiếu tăng, giá trên sàn giảm tương ứng. Bảng Dòng tiền từng năm có cột Cổ tức cổ phiếu ghi % số cổ phiếu tăng thêm (`periods[].stock_pct`, nhiều đợt trong một kỳ thì nhân dồn).
- **Quyền mua cổ phiếu phát hành thêm** (FTS 25/07/2022, MBB 11/08/2026, đều 10 cổ phiếu được mua 1 giá 10.000 đồng) không phải cổ tức. Bỏ qua thì tài sản hụt đi vì giá tham chiếu đã giảm theo, còn thực hiện quyền thì phải bỏ thêm vốn. Trang coi như bán quyền ở giá lý thuyết rồi mua lại cổ phiếu ngay (`Dividend.rights_shares`), tính vào biến động giá, không vào cổ tức hay cột Cổ tức cổ phiếu. Kỳ xem có đợt này thì dưới bảng có một dòng nói rõ (`rights_days`).
- **Biến động giá và phí** đã gồm cổ phiếu được chia thêm từ số mua ban đầu. **Cổ tức và tái đầu tư** là phần còn lại của tổng lãi, lỗ.

**Phía tiết kiệm**

- Các sổ 12 tháng nối nhau, lãi suất chốt lúc mở sổ. Lãi nhập gốc khi bật Tái đầu tư, giữ tiền mặt khi tắt. Lãi tiết kiệm không chịu thuế.
- Lãi được chia đều theo ngày trong kỳ để vẽ đường tiết kiệm.

**Câu kết luận** (`verdictOf` trong `web/lib/dividends.ts`) xét theo tổng tài sản, rồi tách chênh lệch thành ba phần cộng lại đúng bằng nó: cổ tức trừ tiền lãi, biến động giá và phí, lãi lỗ của cổ phiếu mua bằng cổ tức (chỉ khi tái đầu tư).

### Ngăn Cách tính

Bấm một dòng của bảng Dòng tiền từng năm (hoặc Enter ở ngày kết thúc) thì mở ngăn bên phải, `PeriodDrawer`, điện thoại thì phủ cả màn hình. Phím ↑ ↓ chuyển năm, Esc đóng. Ngăn có bốn phần:

- **Cổ tức tiền mặt:** mỗi đợt một phép tính, số cổ phiếu × cổ tức mỗi cổ phiếu, trừ thuế 5%, ra số thực nhận, kèm ngày không hưởng quyền và ngày trả. Đợt chưa tới ngày trả ghi "Sẽ nhận".
- **Cổ tức cổ phiếu:** số cổ phiếu × tỷ lệ chia.
- **Số cổ phiếu trong kỳ:** từ đầu kỳ tới cuối kỳ, từng lần tăng (được chia thêm, mua thêm bằng cổ tức, quyền mua). Cổ tức chốt kỳ trước mà trả ở kỳ này thì cổ phiếu mua thêm nằm ở kỳ này.
- **Lãi tiết kiệm:** gốc của sổ × lãi suất.

Các bước do `simulate` ghi lại lúc tính (`periods[].moves`, `held`, `principal`), ngăn không tính lại từ đầu. `periodSteps` (`web/lib/dividends.ts`) nhân với số vốn và dồn phần lẻ làm tròn vào đợt cuối để các dòng cộng lại đúng bằng số ở bảng.

Mọi số server trả về là tỷ lệ trên vốn (1.0 là đúng số vốn). Trình duyệt nhân với số vốn đang nhập, nên số vốn không có trong địa chỉ trang, yêu cầu gửi đi hay database (`test_von_nhap_nhieu_kieu_va_khong_gui_len_may_chu`).

## Dữ liệu

| File | Nội dung | Nguồn |
|---|---|---|
| `config/dividends.csv` | Đợt chia của 12 mã từ 12/2016: ngày không hưởng quyền, ngày trả (cổ phiếu thì ghi ngày niêm yết bổ sung, không dùng để tính), tiền mặt (đồng, trước thuế), tỷ lệ cổ phiếu, giá đóng cửa thật phiên liền trước, tỷ lệ và giá quyền mua nếu chốt cùng ngày | Nhập tay từ stockanalysis.com, cophieu68.vn, VNDIRECT, CafeF |
| `config/dividend_prices.csv` | Giá đóng cửa thật của VNM, FPT, NTP từ 01/12/2016 tới 21/06/2019, trước khi `cache/` có dữ liệu | VNDIRECT |
| `config/deposit_rates.csv` | Lãi suất niêm yết 12 tháng bình quân của Vietcombank, BIDV, VietinBank, Agribank, mỗi năm một mức vào cuối tháng 12 | Biểu lãi suất ngân hàng và báo chí |

**Chọn mã:** năm mã đầu là VNM, REE, DPM, FPT, VCB. Ngày 27/12/2026 thêm ACB, BMI, FTS, MBB, NTP, TPB, VIB theo một quy tắc: trong 5 năm 2022–2026 có ít nhất 4 năm trả tiền mặt và ít nhất 4 năm chia thêm cổ phiếu (tính theo ngày không hưởng quyền, danh sách của VNDIRECT), giá trị giao dịch trung vị 60 phiên từ 0,5 tỷ đồng. FPT và REE cũng đạt. GDT, SAV, THG, TN1 đạt số năm nhưng giao dịch quá ít. Đây là quy tắc chọn dữ liệu để nhập, không phải đánh giá mã nào tốt.

**Đã đối chiếu:** đợt chia từ 2022 khớp danh sách của VNDIRECT cả ngày trả lẫn mức chia. Đợt trước 2022 khớp giá tham chiếu thật của ngày không hưởng quyền, riêng ngày trả chỉ có một nguồn (cophieu68.vn). Với bảy mã thêm sau, mọi đợt còn khớp hệ số điều chỉnh của DNSE, và tổng tài sản khi tái đầu tư không thuế, phí của cả 12 mã lệch giá điều chỉnh DNSE không quá 1%.

Ba kiểu sai của nguồn đã gặp, cần xem lại khi thêm đợt mới:

- VNDIRECT ghi nhầm giá đóng cửa của phiên liền trước ngày chia: lấy luôn giá tham chiếu hôm sau (FTS, VNM 13/05/2025, CafeF cũng sai với FTS) hoặc lệch vài chục đồng, không đúng bước giá (ACB, MBB, TPB, VIB). Test bảng dữ liệu bắt được loại thứ hai.
- cophieu68.vn ghi cả đợt đã dời ngày: NTP 31/12/2019 là đợt 03/01/2020.
- Chia cổ phiếu quỹ (VIB 05/07/2019 3,181%, MBB 06/01/2021 0,9237%) thì cổ đông vẫn nhận thêm cổ phiếu nhưng sàn không giảm giá tham chiếu.

**Còn thiếu:** lãi suất cuối 2017 chưa có nguồn, tạm lấy mức cuối 2016 (`estimated = 1`, trang đánh dấu `*`). Cuối 2016 chỉ có số của Vietcombank và Agribank. Điều khoản dùng lại dữ liệu của các nguồn trên chưa được rà soát, cần làm trước khi mở trang cho người dùng.

### Vì sao cần giá thật

Giá trong `cache/` đã điều chỉnh theo cổ tức, dùng thẳng thì cổ tức bị tính hai lần. `real_closes` dựng lại giá thật: giữa hai đợt chia, giá điều chỉnh chỉ khác giá thật một hệ số, hệ số lấy từ `close_before_vnd` của đợt liền sau rồi làm tròn về bước giá. Cách này không phụ thuộc hệ số điều chỉnh của nguồn giá, vốn lệch tới 1,35% với các đợt cũ của VNM.

### Thêm một đợt chia

1. Thêm một dòng vào `config/dividends.csv`. Đợt đã công bố nhưng chưa tới ngày thì để trống `close_before_vnd`.
2. Qua ngày không hưởng quyền thì điền giá đóng cửa thật của phiên liền trước.
3. Chạy `pytest -q tests/test_dividend_compare.py`, deploy lại vì server đọc file trong image.

Quên thêm thì giá mới nhất lệch quá 0,3% (`STALE_TOLERANCE`) so với giá sau đợt gần nhất trong bảng. Khi đó mã này trả 409 `dividends_stale` và trang báo "vừa có đợt chia cổ tức chưa nhập", không hiện số sai. Đợt chia dưới 0,3% giá không bị phát hiện.

Thêm mã mới cũng ở file này. Mã chưa có đủ giá trong `cache/` thì thêm giá thật vào `config/dividend_prices.csv`. Đợt có quyền mua chốt cùng ngày thì điền `rights_ratio` (0.1 là 10 được mua 1) và `rights_price_vnd`.

**Sắp tới:** NTP không hưởng quyền ngày 29/12/2026 (5.000 đồng, trả 26/01/2027), đã có trong bảng, còn trống `close_before_vnd`.

Mã niêm yết sau mốc đang xem (FTS, VIB từ 01/2017, TPB từ 04/2018) thì API trả 404 `dividends_short` kèm ngày có giá đầu tiên. Danh sách mã có `max_years` nên đổi sang mã đó trang tự về số năm dài nhất tính được.

### Nối API thật

Viết một lớp có các hàm của `DividendSource` (`symbols`, `events`, `early_closes`) hoặc `DepositSource` (`rates`) rồi truyền vào `compare_view` thay cho `default_data()` trong route. Phần tính và giao diện không đổi.

## Quyền xem

Như Thử nắm giữ: mục menu ẩn và trang chỉ admin vào được khi bật `WYCKOFF_SOON_PAGES`. Không giới hạn theo hạng gói, không tính lượt xem phân tích. Tài khoản chỉ mở mã DEMO nhận 403 `demo_only`, phiên chơi thử nhận 401 `trial_limited`.

Địa chỉ trang giữ các lựa chọn khác mặc định: `?ma=REE&nam=10&tai-dau-tu=0&thue=0&lai-suat=5.5`.

## Code và test

| Phần | File |
|---|---|
| Phần tính | `wyckoff/dividend_compare.py`, route trong `wyckoff/web/app.py` |
| Giao diện | `web/app/co-tuc-tiet-kiem/`, `web/components/dividends/` (`DividendView`, `WealthChart`, `PeriodDrawer`) |
| Quy đổi ra tiền, đọc ô nhập, câu kết luận | `web/lib/dividends.ts` |
| Test | `tests/test_dividend_compare.py`, `web/lib/dividends.test.mjs`, `tests_ui/test_dividends_ui.py` (giá giả từ `tests/dividend_cache.py`) |
