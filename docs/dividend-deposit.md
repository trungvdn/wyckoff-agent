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

**Bảng Dòng tiền từng năm** (`periodRows` trong `web/lib/dividends.ts`)

- Dưới tiêu đề có một dòng ghi chú đổi theo công tắc Tái đầu tư. Đang bật thì cổ tức đã dùng mua thêm cổ phiếu, lãi đã nhập gốc, nên số trong bảng không phải tiền mặt còn trong tay. Đang tắt thì chỉ cổ tức tiền mặt và lãi được giữ lại, cổ phiếu được chia thêm vẫn cộng vào số đang giữ và nhận cổ tức các đợt sau.
- Cột **Số cổ phiếu cuối kỳ** là số đang giữ ở cuối mỗi kỳ (`periods[].held[1]` nhân số vốn): mua lúc đầu, được chia thêm, mua thêm bằng cổ tức khi bật Tái đầu tư. Cột này không đổi theo đơn vị Số tiền hay Tỷ lệ trên vốn.
- Dòng **Tổng** cộng cổ tức tiền mặt, lãi tiết kiệm và phần chênh. Số cổ phiếu lấy của kỳ cuối, không cộng các năm vì mỗi năm đã gồm số của năm trước. Cổ tức cổ phiếu nhân dồn. Lãi suất sổ để trống.
- Tiền từng dòng làm tròn theo số cộng dồn nên các dòng cộng lại đúng bằng dòng Tổng và khối Dòng tiền tích lũy.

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
| `config/dividends.csv` | Đợt chia của 37 mã từ 12/2016 (mã có giá muộn hơn thì từ phiên đầu tiên có giá): ngày không hưởng quyền, ngày trả (cổ phiếu thì ghi ngày niêm yết bổ sung, không dùng để tính), tiền mặt (đồng, trước thuế), tỷ lệ cổ phiếu, giá đóng cửa thật phiên liền trước, tỷ lệ và giá quyền mua nếu chốt cùng ngày, phiên neo nếu cần (`anchor_date`, `anchor_close_vnd`) | Nhập tay từ stockanalysis.com, cophieu68.vn, VNDIRECT, CafeF |
| `config/dividend_prices.csv` | Giá đóng cửa thật của VNM, FPT, NTP, DGC, QNS, SAS, TNG, VCS từ 01/12/2016 (QNS từ 20/12/2016) tới 21/06/2019, trước khi `cache/` có dữ liệu | VNDIRECT |
| `config/deposit_rates.csv` | Lãi suất niêm yết 12 tháng bình quân của Vietcombank, BIDV, VietinBank, Agribank, mỗi năm một mức vào cuối tháng 12 | Biểu lãi suất ngân hàng và báo chí |

**Chọn mã:** năm mã đầu là VNM, REE, DPM, FPT, VCB. Ngày 27/12/2026 thêm ACB, BMI, FTS, MBB, NTP, TPB, VIB theo một quy tắc: trong 5 năm 2022–2026 có ít nhất 4 năm trả tiền mặt và ít nhất 4 năm chia thêm cổ phiếu (tính theo ngày không hưởng quyền, danh sách của VNDIRECT), giá trị giao dịch trung vị 60 phiên từ 0,5 tỷ đồng. FPT và REE cũng đạt. GDT, SAV, THG, TN1 đạt số năm nhưng giao dịch quá ít. Đây là quy tắc chọn dữ liệu để nhập, không phải đánh giá mã nào tốt.

Cùng ngày thêm nhóm **trả tiền mặt cao, đều**, 25 mã: BFC, BMP, CAT, CST, D2D, DCM, DGC, DHA, DVP, IDC, MSH, NCT, PPC, PVP, QNS, QTP, SAB, SAS, SCS, SJD, TNG, VCS, VEA, VGR, VTO. Quy tắc:

- Trả tiền mặt đủ cả 5 năm 2022–2026, tính theo ngày không hưởng quyền.
- Lợi suất tiền mặt bình quân 5 năm từ 6%/năm, trước thuế. Mỗi đợt lấy số tiền chia cho giá đóng cửa thật của phiên liền trước, cộng theo năm. Mốc 6% đặt trên lãi suất tiết kiệm bình quân cùng giai đoạn.
- Giá trị giao dịch trung vị 60 phiên từ 0,5 tỷ đồng, có giá trong `cache/`.

DPM và VNM cũng đạt, đã có từ trước. GEE (5,99%), DHC (5,97%), LHG (5,87%), NT2 (5,80%) sát mốc nhưng chưa đạt. Lợi suất cao có thể do giá cổ phiếu giảm hoặc do một năm chia đột biến (DGC 2026, PPC 2024), nên đây không phải danh sách mã nên mua.

**Đã đối chiếu:** đợt chia từ 2022 khớp danh sách của VNDIRECT cả ngày trả lẫn mức chia. Đợt trước 2022 khớp giá tham chiếu thật của ngày không hưởng quyền, riêng ngày trả chỉ có một nguồn (cophieu68.vn). Với bảy mã thêm sau, mọi đợt còn khớp hệ số điều chỉnh của DNSE, và tổng tài sản khi tái đầu tư không thuế, phí của cả 12 mã lệch giá điều chỉnh DNSE không quá 1%.

Với 25 mã trả tiền mặt cao, mỗi đợt được so với giá tham chiếu thật trên sàn (VNDIRECT) và hệ số điều chỉnh của DNSE. Giá dựng lại tại các mốc mua 1, 3, 5, 10 năm lệch giá thật không quá 0,4%.

Các kiểu sai của nguồn đã gặp, cần xem lại khi thêm đợt mới:

- VNDIRECT ghi nhầm giá đóng cửa của phiên liền trước ngày chia: lấy luôn giá tham chiếu hôm sau (FTS, VNM 13/05/2025, CafeF cũng sai với FTS) hoặc lệch vài chục đồng, không đúng bước giá (ACB, MBB, TPB, VIB). Test bảng dữ liệu bắt được loại thứ hai.
- cophieu68.vn ghi cả đợt đã dời ngày: NTP 31/12/2019 là đợt 03/01/2020, TNG 21/02/2020 là đợt 20/02/2020, TNG 13/12/2021 là đợt 13/01/2022, SCS 04/12/2017 là đợt 04/01/2018.
- cophieu68.vn chỉ ghi một trong hai đợt chốt cùng ngày: SJD 2018, 2019, 2020 (thật ra 4.500, 2.500, 2.100 đồng), DHA 04/07/2018 và 21/05/2020 (2.000 đồng), DGC 17/01/2018 (2.000 đồng). Mức đúng suy từ giá tham chiếu; SJD có thêm báo chí xác nhận.
- VNDIRECT ghi trùng một đợt dưới hai tên: CAT 23/10/2023 (1.000 đồng), QNS 16/04/2024 (2.000 đồng).
- Hai đợt chốt cùng ngày nhưng trả ở hai ngày (SJD): bảng ghi một dòng, lấy ngày trả muộn hơn.
- Chia cổ phiếu quỹ (VIB 05/07/2019 3,181%, MBB 06/01/2021 0,9237%, VCS 26/01/2021 3,09%) thì cổ đông vẫn nhận thêm cổ phiếu nhưng sàn không giảm giá tham chiếu.

**Còn thiếu:** lãi suất cuối 2017 chưa có nguồn, tạm lấy mức cuối 2016 (`estimated = 1`, trang đánh dấu `*`). Cuối 2016 chỉ có số của Vietcombank và Agribank. Điều khoản dùng lại dữ liệu của các nguồn trên chưa được rà soát, cần làm trước khi mở trang cho người dùng.

### Vì sao cần giá thật

Giá trong `cache/` đã điều chỉnh theo cổ tức, dùng thẳng thì cổ tức bị tính hai lần. `real_closes` dựng lại giá thật: giữa hai đợt chia, giá điều chỉnh chỉ khác giá thật một hệ số, hệ số lấy từ `close_before_vnd` của đợt liền sau rồi làm tròn về bước giá. Cách này không phụ thuộc hệ số điều chỉnh của nguồn giá, vốn lệch tới 1,35% với các đợt cũ của VNM.

Giá nguồn ở đúng phiên liền trước ngày chia đôi khi sai, nhất là mã UPCOM ít giao dịch và khoảng tháng 3–5/2023. Khi đó cả đoạn giá trước đợt chia lệch theo. Đợt nào gặp thì điền `anchor_date` và `anchor_close_vnd`: một phiên khác cùng đoạn, kèm giá đóng cửa thật, để quy giá thay cho phiên liền trước. Hiện có 12 đợt của BMP, CAT, IDC, QNS, QTP, VEA, VGR.

### Thêm một đợt chia

1. Thêm một dòng vào `config/dividends.csv`. Đợt đã công bố nhưng chưa tới ngày thì để trống `close_before_vnd`.
2. Qua ngày không hưởng quyền thì điền giá đóng cửa thật của phiên liền trước.
3. Chạy `pytest -q tests/test_dividend_compare.py`, deploy lại vì server đọc file trong image.

Quên thêm thì giá mới nhất lệch quá 0,3% (`STALE_TOLERANCE`) so với giá sau đợt gần nhất trong bảng. Khi đó mã này trả 409 `dividends_stale` và trang báo "vừa có đợt chia cổ tức chưa nhập", không hiện số sai. Đợt chia dưới 0,3% giá không bị phát hiện.

Thêm mã mới cũng ở file này. Mã chưa có đủ giá trong `cache/` thì thêm giá thật vào `config/dividend_prices.csv`. Đợt có quyền mua chốt cùng ngày thì điền `rights_ratio` (0.1 là 10 được mua 1) và `rights_price_vnd`.

**Sắp tới**, đã có trong bảng, còn trống `close_before_vnd`: SAB 28/12/2026 (3.000 đồng, trả 02/02/2027), NTP 29/12/2026 (5.000 đồng, trả 26/01/2027), IDC 05/01/2027 (2.000 đồng, trả 29/01/2027).

Mã chưa có giá ở mốc đang xem (FTS, VIB từ 01/2017, TPB từ 04/2018; CAT, IDC, QTP, VEA, VGR từ 24/06/2019; CST từ 04/2021) thì API trả 404 `dividends_short` kèm ngày có giá đầu tiên. Danh sách mã có `max_years` nên đổi sang mã đó trang tự về số năm dài nhất tính được.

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
