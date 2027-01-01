# Trading Range Engine mới (#116)

Engine tìm Trading Range (TR) riêng, chạy song song với bộ dò đang dùng, chỉ để admin xem và so sánh. Nó trả lời: TR nào đang tồn tại, ở đâu, từ khi nào, kết thúc khi nào, và TR nào nên dùng để phân tích, kể cả "không có".

**Trạng thái 01/01/2027: có số nền (M0), đặc tả và 60 ảnh development đã gán nhãn (M1). Trên 60 ảnh do người dùng gán, bản mẫu của đặc tả không hơn bộ dò đang chạy: [kết quả](trading-range-eval-dev.md#kết-quả-trên-60-ảnh-do-người-dùng-gán). Người dùng quyết định **dừng M2–M7** ngày 01/01/2027, giữ bộ dò đang chạy. Chưa có mã engine.**

- Bộ dò hiện tại (`wyckoff/detectors/trading_range.py`), `config/v3.yaml`, sự kiện, pha, backtest và `engine_id` không đổi.
- Đây là công cụ **mô tả**. Số TR tìm được trên dữ liệu thật gần bằng trên dữ liệu xáo trộn (bảng dưới), nên không được coi TR là tín hiệu dự báo.

## Số nền của bộ dò hiện tại

Chạy 31/12/2026: `python scripts/tr_compare.py --workers 10`, 14 giây. 311 mã có từ 300 phiên trong bản cache đóng băng `output/h8/cache`, TR xác nhận từ 01/01/2018, `config/v3.yaml`.

| Số đo | Thật | Xáo từng ngày 1 | Xáo từng ngày 2 | Xáo khối 20 phiên |
|---|---|---|---|---|
| Số TR | 6.463 | 6.908 | 6.970 | 6.917 |
| TR / 1.000 phiên | 9,93 | 10,61 | 10,71 | 10,63 |
| Chiều cao trung vị (ATR) | 4,49 | 4,62 | 4,61 | 4,49 |
| Phiên có TR hoạt động (%) | 49,1 | 40,4 | 40,9 | 46,2 |
| Phiên hoạt động mà dưới 50% của 20 close gần nhất trong biên (%) | 4,2 | 4,1 | 3,9 | 4,6 |
| Phiên hoạt động mà cả 5 close gần nhất ngoài biên (%) | 5,6 | 7,4 | 7,3 | 6,5 |
| TR có TR hẹp hơn bị che (%) | 22,5 | 12,8 | 12,2 | 18,6 |
| TR có kháng cự chỉ chạm trong một cụm dưới 3 phiên (%) | 44,1 | 40,3 | 40,5 | 44,7 |
| TR có kháng cự cao hơn close cao nhất trên 1 ATR (%) | 12,8 | 12,1 | 11,2 | 13,9 |
| TR gộp (%) | 7,8 | 7,0 | 8,3 | 7,5 |
| TR gộp cao hơn 6 ATR, giới hạn của TR thường (% số TR gộp) | 73,8 | 71,1 | 69,1 | 62,9 |

- "Bị che": trong lúc TR đang hoạt động, chính hàm dò cũ tìm được TR không cao quá 70% TR đó, dựng từ swing sau phiên xác nhận (xét 5 phiên một lần).
- Hai lỗi chính là biên chỉ có một lần chạm (44,1%) và TR hẹp hơn bị che (22,5%). TR sống quá lâu là lỗi hiếm (4,2% số phiên hoạt động).

Chín mã ví dụ, tới 31/12/2026 (`python scripts/tr_compare.py --symbols VRE,ACB,GEX,HCM,VIB,GEE,DSE,HDG,GEL --as-of 2026-12-31`):

| Mã | Close | Bắt đầu | Xác nhận | Phiên cuối | Xác nhận thoát | Hỗ trợ | Kháng cự | Cao (ATR) | 20 close gần nhất trong biên |
|---|---|---|---|---|---|---|---|---|---|
| VRE | 21,50 | 29/07/2026 | 11/11/2026 | – | đang hoạt động | 22,40 | 27,00 | 6,8 | 12 |
| ACB | 18,95 | 09/10/2026 | 06/11/2026 | 19/11/2026 | 25/11/2026 | 20,15 | 21,45 | 3,2 | 0 |
| GEX | 17,05 | 13/07/2026 | 21/09/2026 | 20/11/2026 | 27/11/2026 | 20,30 | 27,20 | 6,3 | 0 |
| HCM | 22,30 | 20/04/2026 | 09/06/2026 | – | đang hoạt động | 22,18 | 25,77 | 4,9 | 7 |
| VIB | 13,80 | 27/07/2026 | 11/09/2026 | – | đang hoạt động | 12,92 | 13,88 | 3,4 | 15 |
| GEE | 54,90 | 27/07/2026 | 28/08/2026 | 16/11/2026 | 19/11/2026 | 62,50 | 76,46 | 4,7 | 4 |
| DSE | 18,30 | 19/05/2026 | 17/06/2026 | 16/10/2026 | 21/10/2026 | 20,80 | 23,15 | 4,5 | 0 |
| HDG | 15,25 | 20/07/2026 | 30/11/2026 | – | đang hoạt động | 14,50 | 17,50 | 5,0 | 19 |
| GEL | 19,50 | 14/07/2026 | 18/09/2026 | 23/12/2026 | 28/12/2026 | 22,75 | 32,05 | 7,5 | 12 |

## Đặc tả engine mới

Mọi phép tính tại phiên `t` chỉ đọc dữ liệu tới `t`. Đầu vào: OHLCV, ATR 14 và cờ trần sàn (`add_indicators`, `add_limit_flags`). Không đọc sự kiện hay pha. Số trong ngoặc vuông là khóa của `config/trading_range.yaml`; mọi ngưỡng là giả thuyết, không phải quy tắc Wyckoff.

### 1. Phản ứng

Điểm quay đầu kiểu zigzag trên High và Low. Đang tìm đỉnh: giữ High cao nhất; khi Low của một phiên sau đó thấp hơn High ấy từ 1,5 ATR_t [`reversal_atr`] thì đỉnh được xác nhận tại `t`, rồi chuyển sang tìm đáy. Đáy đối xứng. Mỗi phiên xác nhận tối đa một điểm; phiên chưa có ATR thì bỏ qua.

Đỉnh và đáy vì vậy luôn xen kẽ: nhiều phiên sát một biên chỉ là **một** phản ứng. Mỗi phản ứng lưu phiên xảy ra, phiên được biết, giá râu (`wick`: High hoặc Low), giá thân (`body`: close xa nhất về phía biên trong phiên đó và một phiên mỗi bên) và cờ khóa trần sàn.

### 2. Hai biên

Trong cửa sổ, hỗ trợ tính như sau; kháng cự đối xứng:

1. Xếp các đáy từ thấp lên. Cụm là đáy đầu tiên có ít nhất một đáy khác cao hơn không quá 0,6 ATR_t [`zone_tol_atr`], cùng mọi đáy trong khoảng đó.
2. Mép ngoài `outer` là râu thấp nhất của cụm.
3. Mép trong `inner` là giá thân của phản ứng nông nhất trong cụm, nhưng không cách mép ngoài quá 0,8 ATR_t [`zone_max_atr`].
4. Đáy thấp hơn cụm được ghi là `rejection`, không nới biên.
5. Cụm chỉ gồm phiên khóa trần sàn không đạt.

"Trong vùng" luôn nghĩa là close nằm trong [mép ngoài hỗ trợ, mép ngoài kháng cự]. Biên và ATR đóng băng tại phiên xác nhận; mọi ngưỡng ATR sau đó dùng ATR đã đóng băng.

### 3. Tìm và xác nhận

Mỗi khi có phản ứng mới được biết tại `t`, xét các cửa sổ mở bằng một trong 40 phản ứng gần nhất, trong 250 phiên, từ cửa sổ dài nhất. **Cửa sổ phải mở bằng một phản ứng thuộc cụm biên**: phiên đó là `first_boundary`, và mọi điều kiện đo từ đó tới `t`. Đạt cả tám thì TR được xác nhận tại `t`:

| Điều kiện | Ngưỡng |
|---|---|
| Phản ứng trong cụm, mỗi phía | ≥ 2 |
| Số lượt đổi phía, gom các phản ứng liền nhau cùng phía thành một lượt | ≥ 3 |
| Độ dài | ≥ 15 phiên |
| Close trong vùng | ≥ 80% |
| Hiệu suất hướng: \|close cuối − close đầu\| / tổng thay đổi tuyệt đối | ≤ 0,3 |
| Độ trôi: độ dốc hồi quy của close × số phiên / chiều cao | ≤ 0,5 |
| Chiều cao, và hai vùng biên không chồng nhau | 2–8 ATR_t |
| Trong cửa sổ chưa từng có cú thoát theo luật mục 4 | Không có |

- **Trùng:** cửa sổ có IoU vùng giá từ 0,7 với một TR đã có, và mở trước khi TR đó được biết là đã thoát, là cùng một TR. Bản xác nhận trước được giữ, bản sau chỉ thêm phản ứng.
- **Đang hình thành (`DEVELOPING`):** một phía có cụm từ 2 phản ứng, phía kia mới có 1; các điều kiện về close trong vùng, hiệu suất hướng, chiều cao và chưa từng thoát đã đạt. Biên còn đổi được cho tới khi xác nhận. Đủ tám điều kiện thì chính bản ghi đó thành `ACTIVE`. Quá 60 phiên hoặc có cú thoát thì `INVALIDATED`.
- Tối đa 6 TR đang mở mỗi mã; vượt thì bỏ bản `DEVELOPING` ít phản ứng nhất, không bỏ TR đã xác nhận.

### 4. Vòng đời

Xét mỗi phiên sau phiên xác nhận, theo đúng thứ tự:

1. Close ngoài vùng khi đang `ACTIVE`, hoặc sang phía đối diện khi đang chờ: thành `PENDING_UP` / `PENDING_DOWN`, `break_idx` = phiên này, bộ đếm làm lại.
2. Đang chờ và close ngoài vùng: thành `EXITED_UP` / `EXITED_DOWN` khi 3 close liên tiếp vượt mép ngoài quá 0,5 ATR, hoặc ít nhất 5 trong 10 close gần nhất kể từ `break_idx` ở ngoài mép.
3. Đang chờ và close trong vùng: đủ 3 close liên tiếp trong vùng thì về `ACTIVE`. Một, hai close lẻ không xóa bộ đếm.

`EXITED_*` và `INVALIDATED` là trạng thái cuối. Giá quay lại TR cũ phải tạo bản ghi mới, dựng từ các phản ứng sau phiên biết thoát.

| Mốc | Ý nghĩa |
|---|---|
| `origin` | Phản ứng ngay trước `first_boundary`: cực trị cuối của xu hướng trước, chỉ để hiển thị |
| `first_boundary` | Phiên bắt đầu của TR |
| `detected_at` | Phiên đầu tiên engine thấy TR (kể cả khi còn đang hình thành) |
| `confirmed` | Phiên đủ điều kiện; trước phiên này không được dùng TR |
| `break`, `end` | Close đầu tiên của lần rời vùng; phiên ngay trước nó |
| `end_confirmed` | Phiên **biết** TR đã kết thúc |

Mã TR: `TR-<first_boundary>-<detected_at>` theo ngày, không đổi khi thêm dữ liệu.

### 5. Quan hệ

Xét với các TR cách nhau tối đa 60 phiên, lấy dòng đầu tiên đúng; mỗi quan hệ ghi phiên được biết.

| Quan hệ | Điều kiện |
|---|---|
| `nested` | Vùng giá nằm trong TR kia, cao tối đa 70% TR kia, ít nhất 80% thời gian nằm trong TR kia |
| `continuation` | Nối tiếp trong 20 phiên, hai biên lệch tối đa 0,6 ATR, không có TR khác xác nhận ở giữa |
| `shifted` | Tâm lệch từ 50% chiều cao TR trước, IoU vùng giá từ 0,2 |
| `sequential` | Nối tiếp, IoU vùng giá dưới 0,2 |
| `overlapping` | IoU vùng giá từ 0,2 |
| `independent` | Còn lại |

`continuation` chỉ là nhãn, không gộp hai TR.

### 6. Chọn TR để phân tích (Primary)

TR đủ điều kiện khi đạt cả ba:

- **G1:** `ACTIVE` hoặc `PENDING_*`.
- **G2:** ít nhất 50% của 20 close gần nhất trong vùng (TR chưa đủ 20 phiên thì tính từ `first_boundary`).
- **G3:** có phản ứng tại một biên (râu cách mép ngoài tối đa 0,6 ATR) trong 40 phiên gần nhất.

Trong các TR đủ điều kiện, ưu tiên nhóm có ít nhất 75% close gần nhất trong vùng, rồi chọn **TR thấp nhất về chiều cao**; lệch nhau dưới 10% thì chọn bản xác nhận trước. TR khác phải thắng 3 phiên liên tiếp mới thay được Primary đang dùng. Primary rớt G1, G2 hoặc G3 thì bỏ ngay và chọn lại trong phiên đó. Không TR nào đủ thì Primary là **không có**; TR thoát gần nhất hiện riêng ở `latest_completed`.

Không có điểm tổng: giao diện liệt kê từng điều kiện đạt hay chưa kèm số đo.

## Thử đặc tả trên dữ liệu thật

Chạy 31/12/2026 bằng mã nháp ngoài repo, ngưỡng như trên, không dò: mục 1–4, trừ mép trong, cờ khóa trần sàn và `DEVELOPING`. Primary chưa chạy, nên cột cuối suy ra bằng tay từ các TR còn mở.

| Mã | TR xác nhận gần nhất | Rời vùng, biết thoát | Primary dự kiến 31/12/2026 |
|---|---|---|---|
| VRE | 02/11–30/11, 22,80–24,70 | 21/12, 28/12 xuống | Không có |
| ACB | 10/10/2025–20/07/2026, 19,30–23,44 | 21/12, 25/12 xuống | Không có |
| GEX | 12/06–03/07, 29,50–32,25 | 06/07, 10/07 xuống | Không có |
| HCM | 28/04–09/10, 21,84–26,85 | Chưa | TR này |
| VIB | 01/12–28/12, 12,65–13,45 | 30/12, đang chờ (lên) | TR này, chờ thoát |
| GEE | 12/10–06/11, 62,69–72,32 | 12/11, 18/11 xuống | Không có |
| DSE | 21/10–30/11, 19,10–20,15 | 08/12, 10/12 xuống | Không có |
| HDG | 10/08–16/11, 14,15–17,20 | Chưa | TR này |
| GEL | 26/11–21/12, 21,95–24,45 | 24/12, 28/12 xuống | Không có |

Cột thứ hai ghi `first_boundary`–`confirmed`. Trên 155 mã: 21,2 TR / 1.000 phiên với dữ liệu thật; 20,6, 21,0 và 22,0 với ba bản placebo. **Không phân biệt được với dữ liệu xáo trộn**, như H9.

**Khác với kế hoạch đã duyệt:**

- **VRE tháng 8–10:** kế hoạch nói engine nên giữ TR 23,95–27,95 (05/08–06/10) như một TR riêng. Đặc tả này không xác nhận nó. Nhật ký của bộ dò cũ vẫn có.
- **GEX:** TR 19,70–27,20 trong kế hoạch bị loại vì không đủ 3 lượt đổi phía. TR này vốn là "vừa kết thúc" của GEX, nay thành TR tháng 6–7.
- **ACB:** có thêm một TR rộng 19,30–23,44, tới 25/12 mới biết đã thoát. Kế hoạch không nêu.
- **`DEVELOPING`:** một phản ứng đơn lẻ chưa đủ, cần 2 phản ứng một phía và 1 phía kia.
- **Trùng:** thay hai điều kiện IoU thời gian và số phản ứng chung bằng một điều kiện, vì bản cũ giữ cả hai TR gần như một ở VIB (14,24–15,76 và 14,33–15,63).

Không chỉnh ngưỡng để khớp lại các mã này; chúng chỉ nằm trong tập development.

## Bộ nhãn chuyên gia

Thước đo của engine là độ khớp với người, không phải số TR tìm được.

- **Mẫu:** 50 mã × 3 ngày = 150 ảnh, chọn bằng hạt giống cố định, **trước** khi có engine. Lấy đều ba nhóm theo hiệu suất hướng 60 phiên (thấp, vừa, cao) để có đủ ca không có TR. Chỉ lấy mã đang ở HOSE, giá trị giao dịch trung vị 250 phiên từ 0,5 tỷ đồng; các ngày của một mã cách nhau từ 40 phiên. Không dùng engine nào để chọn.
- **Chia tập** theo mã và thời gian, không mã nào ở hai tập:

  | Tập | Mã | Ngày đánh giá |
  |---|---|---|
  | Development | 20, gồm 9 mã ví dụ | 2018–2022; 9 mã ví dụ có ít nhất một ngày ở 2026 |
  | Validation | 15 | 2023–2024 |
  | Holdout | 15 | 2025–2026, mở **một lần** |

- **Ảnh:** 250 nến và khối lượng tới ngày đánh giá. Giá quy về 100 ở nến cuối, trục ngang là số phiên lùi (−249 tới 0), không ghi mã, ngày hay kết quả của engine nào.
- **Mỗi TR ghi:** phiên bắt đầu (từ, đến), phiên kết thúc hoặc "còn", vùng hỗ trợ (từ, đến), vùng kháng cự (từ, đến), vai trò (chính, bối cảnh, đã kết thúc, đang hình thành), độ chắc (cao, vừa, thấp). Một ảnh có thể có nhiều TR, "không có" hoặc "không xác định".
- **Đồng thuận:** 24 ảnh Development gán hai lần, lần hai không xem nhãn cũ ([cách làm](#lượt-gán-độc-lập)). Engine không bị đòi cao hơn mức đồng thuận.
- Kết quả ở `data/tr_labels/`, kèm bản chụp OHLCV để giá điều chỉnh về sau không làm lệch nhãn. Thư mục này **không commit**: tự sao lưu sau khi gán.

### Quy ước gán nhãn

Chốt 01/01/2027, trước khi sửa đặc tả; sửa cùng ngày ở mục 3 và 5 theo kết quả [phân xử](#phân-xử-hai-lượt). Quy ước viết theo những gì mắt thấy trên ảnh, không dùng ATR hay ngưỡng của engine. Sửa quy ước thì ghi ngày và gán lại cả Development.

1. **Khi nào là TR.** Dài từ 15 phiên, mỗi biên có ít nhất **2 lần thử riêng**. Chạm biên rồi giá phải đóng cửa về qua **giữa range** thì lần chạm sau mới tính là lần thử mới.
2. **Ghi đủ ở 60 phiên cuối.** Mọi TR còn nằm trong 60 phiên cuối đều phải ghi, kể cả TR độ chắc thấp. Phần cũ hơn chỉ cần ghi TR đáng chú ý.
3. **Trùng và lồng nhau.** Hai cách vẽ gần như một thì ghi một. TR nhỏ nằm trong TR lớn được ghi riêng khi cao không quá 70% TR lớn và tự đủ điều kiện 1. Giá còn giữ **hai biên cũ** thì là một khung, dù dài; chỉ chia đôi khi cả hai biên cùng dời sang vùng giá khác (ví dụ DEV-50).
4. **Kết thúc.** `ket_thuc` là phiên cuối trước khi giá rời vùng, khi sau đó có ít nhất 3 phiên đóng cửa ngoài vùng. Chưa đủ thì ghi `con`. Giá rời hẳn rồi quay lại là TR mới.
5. **Vai trò**, lấy dòng đầu tiên đúng:

| Vai trò | Điều kiện tại phiên 0 |
|---|---|
| `da-ket-thuc` | Đã kết thúc theo mục 4 |
| `dang-hinh-thanh` | Còn mở, người gán thấy hai biên chưa ổn định, kể cả khi đã đủ 2 lần thử mỗi phía |
| `chinh` | Còn mở, hai biên đã rõ, ít nhất 10 trong 20 phiên gần nhất đóng cửa trong vùng; nhiều TR đạt thì lấy TR **thấp nhất** |
| `boi-canh` | Còn mở, không phải hai loại trên |

6. **Độ chắc không đổi vai trò.** TR độ chắc thấp vẫn là `chinh` nếu đạt mục 5. Phân vân có TR hay không thì ghi `khong-ro`, không ghi `khong`.

Ranh giới giữa `chinh` và `dang-hinh-thanh` là nhận định của người gán, chưa có công thức. Vì vậy Primary của engine được chấm với **mọi TR còn mở**, không xét vai trò; vai trò chỉ báo cáo riêng.

Mục 5 cố ý dùng cùng ý với cổng G2 của engine: đây là định nghĩa của sản phẩm về "TR để phân tích", không phải điều engine cần chứng minh. Điều cần chứng minh là engine tìm đúng TR.

`check` báo thêm các chỗ lệch quy ước. Nó chỉ đọc nhãn và nến, không đọc engine. Đây là gợi ý xem lại, người gán quyết định.

### Cách gán

Mẫu cả 150 ảnh chốt ngày 01/01/2027 (`python scripts/tr_label_sheet.py select`, không chạy lại được). 60 ảnh development tạo bằng `python scripts/tr_label_sheet.py render --split dev`.

1. Mở `data/tr_labels/dev/xem-anh.html` bằng trình duyệt. Rê chuột để đọc số phiên và giá, phím ← → để chuyển ảnh. **Không mở `mau.csv`**: file này ghi mã và ngày của từng ảnh.
2. Điền `data/tr_labels/dev/nhan.csv` bằng Excel, lưu lại dạng CSV UTF-8. Mỗi TR một dòng; ảnh có nhiều TR thì thêm dòng cùng tên ảnh.
3. Chạy `python scripts/tr_label_sheet.py check --split dev` để bắt lỗi điền. Điền dở vẫn kiểm tra được.

| Cột | Điền |
|---|---|
| `ket_qua` | `co`, `khong` (không có TR nào đáng ghi), `khong-ro`. Hai giá trị sau thì để trống các cột còn lại |
| `bat_dau_tu`, `bat_dau_den` | Khoảng phiên bắt đầu, số âm, ví dụ −80 và −75 |
| `ket_thuc` | Phiên cuối còn trong TR, hoặc `con` nếu TR chưa kết thúc |
| `ho_tro_tu`, `ho_tro_den`, `khang_cu_tu`, `khang_cu_den` | Hai vùng biên theo giá trên ảnh, từ thấp đến cao |
| `vai_tro` | `chinh` (dùng để phân tích ở phiên 0, tối đa một), `boi-canh`, `da-ket-thuc`, `dang-hinh-thanh` |
| `do_chac` | `cao`, `vua`, `thap` |
| `ghi_chu` | Tùy ý |

Ví dụ: `DEV-00;co;-80;-75;con;95,5;96;104;105,2;chinh;cao;`

### Lượt gán độc lập

24 ảnh Development, 8 ảnh mỗi nhóm hiệu suất hướng, chọn bằng hạt giống và không nhìn nhãn lượt một. Bỏ DEV-01 và DEV-18 vì đã lộ mã. Tạo bằng `python scripts/tr_label_sheet.py second`.

1. Người gán **chưa xem** `dev/nhan.csv`, `docs/review-19-TR.md` và `docs/trading-range-eval-dev.md`. Nếu là người đã gán lượt một thì chờ ít nhất 2 tuần.
2. Mở `data/tr_labels/dev/lan2/xem-anh.html` bằng Chrome hoặc Edge và vẽ thẳng trên ảnh theo quy ước trên:
   - Kéo chuột để vẽ khung, kéo các đường của khung để chỉnh. Hai đường nét đứt là mép trong của vùng hỗ trợ và kháng cự.
   - Cạnh phải sát phiên cuối (trong 2 phiên) là còn mở; lùi vào thì là đã kết thúc và vai trò tự điền.
   - Chọn vai trò, độ chắc ở cột phải. Ảnh không có TR thì bấm "Không có TR", phân vân thì "Chưa rõ".
   - Bấm "Lưu ra file", chọn `data/tr_labels/dev/lan2/nhan-lan2.csv`. Từ đó mỗi lần sửa tự ghi vào file tới khi đóng trang. Mở lại trang thì nét vẽ vẫn còn trong trình duyệt, nhưng phải bấm lưu lại một lần.
3. Chạy `python scripts/tr_label_sheet.py check --second`.

Hai lượt được so bằng đúng cách chấm engine (IoU giá và thời gian từ 0,5). Kết quả là mức trần hợp lý cho engine.

### Phân xử hai lượt

`python scripts/tr_label_sheet.py adjudicate` tạo `data/tr_labels/dev/phan-xu/xem-anh.html` từ hai file nhãn, không sửa file nào. Chỉ dùng **sau khi** đã đo đồng thuận.

- Hai lượt hiện chồng trên ảnh là bản A và bản B, đổi chỗ ngẫu nhiên theo ảnh. Ảnh hai lượt giống nhau nằm cuối và đã điền sẵn.
- Lấy cả bản, lấy từng TR, hoặc vẽ lại. Khung xanh là bản chốt; sửa bản chốt không đổi hai bản gốc.
- Lưu ra `data/tr_labels/dev/phan-xu/nhan-chot.csv`, rồi chạy `python scripts/tr_label_sheet.py check --final`.

Bản chốt dùng làm chuẩn cho các ảnh này, không dùng để tính lại mức đồng thuận.

### 36 ảnh còn lại

`python scripts/tr_label_sheet.py rest` tạo `data/tr_labels/dev/con-lai/xem-anh.html`, cách vẽ như lượt hai. Lưu ra `nhan-con-lai.csv` cùng thư mục rồi chạy `python scripts/tr_label_sheet.py check --rest`. Cùng với bản chốt, 60 ảnh Development sẽ do một người gán theo một quy ước.

Ba ảnh ngắn hơn 250 nến (DEV-25, 26, 54) vì mã mới niêm yết. Nến vượt 7% là bình thường ở mã từng giao dịch trên HNX, UPCOM. Nguồn có một giá mở cửa sai hẳn ở DEV-18, ảnh vẽ nó trong khoảng cao thấp của phiên.

## Nghiệm thu

Khớp một TR với nhãn: IoU giá từ 0,5 **và** IoU thời gian từ 0,5. Ngưỡng chốt lại sau khi đo đồng thuận, ghi ở `docs/h11-preregistration.md` trước khi mở holdout.

| Số đo trên holdout | Ngưỡng đề xuất |
|---|---|
| Primary đúng, kể cả "không có" | Hơn bộ dò cũ ≥ 15 điểm % và hơn luôn trả "không có" |
| Primary trống khi nhãn không có TR còn mở | ≥ 80% |
| Primary khớp khi nhãn có TR còn mở | Chốt sau khi đủ 60 ảnh |
| Precision TR còn nằm trong 60 phiên cuối | ≥ 70% và hơn bộ dò cũ |
| Recall toàn bộ nhãn | ≥ 65% |
| Lệch biên, trung vị | ≤ 0,5 ATR |
| Lệch phiên bắt đầu / kết thúc, trung vị | ≤ 7 / ≤ 3 phiên |
| Số lần đổi Primary, trung vị | ≤ 1 mỗi 20 phiên |
| Gộp sai / tách sai | ≤ 10% mỗi loại |
| Không look-ahead; kết quả bộ dò cũ và `engine_id` không đổi | 100% |

Primary của bộ dò cũ là TR đang hoạt động tại phiên đó, không có thì "không có". Bảng này sửa ngày 01/01/2027 theo kết quả Development, trước khi mở Validation và Holdout: precision chỉ chấm nơi nhãn phải ghi đủ, và Primary tách hai trường hợp vì luôn trả "không có" đã đúng 72,9%. TR cũ hơn 60 phiên không có nhãn chỉ được báo cáo. Ba bản placebo được báo cáo nhưng không chấm. Không đạt thì ghi kết quả và giữ cờ tắt, không chỉnh ngưỡng rồi chạy lại trên cùng holdout.

## Ca test bắt buộc

Dữ liệu dựng bằng hàm tất định, phiên mong đợi tính tay. Biên lệch tối đa 0,3 ATR.

| # | Dữ liệu | TR | Primary |
|---|---|---|---|
| 1, 2 | Tăng đều; giảm đều | Không có | Không có |
| 3, 4 | Kênh giảm; kênh tăng | Không có, lý do độ trôi | Không có |
| 5 | Chữ nhật 20–24, 3 chu kỳ | 1 `ACTIVE`, xác nhận ở phản ứng thứ 4 | TR đó |
| 6, 7 | Như 5, một râu xuyên dưới; trên 1,5 ATR | Biên như 5, 1 `rejection` | TR đó |
| 8 | Như 5, một close ngoài rồi 3 close trong | `ACTIVE` → `PENDING` → `ACTIVE` | Không đổi |
| 9, 10 | Thoát lên; xuống và đi tiếp | `EXITED` ở close thứ 3 vượt 0,5 ATR | Không có từ phiên đó |
| 11 | Thoát rồi đi ngang ở vùng khác | 2 TR, `sequential` | Không có, rồi TR 2 |
| 12 | Hai vùng chồng 50% | 2 TR, `overlapping` hoặc `shifted` theo mục 5 | TR ôm giá gần đây |
| 13 | 21–23 trong 18–26 | 2 `ACTIVE`, `nested` | TR nhỏ |
| 14 | Nửa sau dồn xuống nửa dưới | TR con tự xác nhận | TR con |
| 15 | Quay lại vùng cũ sau 60 phiên | TR cũ vẫn `EXITED`, có bản ghi mới | Không có, rồi bản mới |
| 16 | Giá gần phẳng | Không có | Không có |
| 17 | 6 phiên liền sát hỗ trợ | Tính 1 phản ứng | Không có |
| 18 | Như 5 rồi gap 6 ATR, giá không quay lại | `EXITED`, biên giữ nguyên | Không có |
| 19 | Biên chỉ gồm phiên khóa trần sàn | Không có | Không có |
| 20 | 10 phiên, chưa có ATR | Không có, không lỗi | Không có |
| 21 | Một phản ứng; rồi 2 phản ứng một phía và 1 phía kia | Không có; `DEVELOPING` | Không có |
| 22 | Hai cửa sổ lệch 3 phiên | 1 TR, bản xác nhận trước | TR đó |
| 23 | Như 9, chưa có gì mới | `EXITED` | Không có, có `latest_completed` |
| 24 | Như 5, nối tương lai cực đoan (×3, ÷3, gap, khối lượng 0) | Mọi phiên cũ y nguyên | Không đổi |
| 25 | Lình xình quanh mép, 5 trong 10 close ngoài | `EXITED` | Không có |

Thêm: chạy tới `t` bằng chạy hết rồi cắt tại `t`, từng phiên một; gói mới không import sự kiện, pha, đánh giá lại; `result.ranges`, `events`, `phases` và `engine_id` của DEMO không đổi.

## Các bước

| Mốc | Nội dung | Trạng thái |
|---|---|---|
| M0 | Số nền, `scripts/tr_compare.py` | Xong 31/12/2026 |
| M1 | Đặc tả này, `scripts/tr_label_sheet.py` và bộ ảnh | Xong 01/01/2027; nhãn Development do AI gán, chưa đo đồng thuận; [kiểm định](trading-range-eval-dev.md) quy ước nhãn đã chốt, người dùng đã gán đủ 60 ảnh, bản mẫu không hơn bộ dò đang chạy; đã dừng M2–M7 |
| M2 | `wyckoff/trading_range/`: phản ứng, biên | – |
| M3 | Tìm, xác nhận, vòng đời | – |
| M4 | Quan hệ, Primary | – |
| M5 | API `/api/analysis/{mã}/trading-ranges`, cờ `WYCKOFF_TR_REVIEW`, chỉ admin | – |
| M6 | Chế độ xem Trading Range ở trang Phương pháp Wyckoff (mockup duyệt trước) | – |
| M7 | Đăng ký H11, nghiệm thu trên holdout | – |
