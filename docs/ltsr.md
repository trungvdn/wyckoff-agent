# Mẫu hình LTSR: Kiểm tra cung – Rũ bỏ – Đảo chiều (#111)

`LOW_VOLUME_TEST_SHAKEOUT_REVERSAL`, gọi tắt LTSR: khối lượng co lại gần hỗ trợ, một phiên khối lượng thấp (T), rồi một phiên bán mạnh hơn (SO), sau đó lực bán không tiếp diễn và lực cầu quay lại.

**Đây là mẫu hình nghiên cứu riêng của Paper2Pro**, dựng trên ý cung cầu, không phải mẫu hình Wyckoff kinh điển, và **chưa có lợi thế trên dữ liệu lịch sử**: kiểm thử ngày 29/12/2026 trượt bốn trong năm tiêu chí đặt trước ([kết quả](ltsr-preregistration.md#kết-quả-chạy-ngày-29122026)). Giao diện ghi rõ cả hai điều. Hệ thống không suy ra ai đang gom hàng.

## Mã nguồn

| File | Việc |
|---|---|
| `wyckoff/ltsr/engine.py` | Máy trạng thái, đọc từng phiên; dùng lại swing, trading range, SC của pipeline (theo ngày hệ thống biết) |
| `wyckoff/ltsr/config.py`, `config/ltsr.yaml` | Ngưỡng và mã phiên bản |
| `wyckoff/ltsr/score.py` | Điểm chất lượng |
| `wyckoff/ltsr/view.py` | JSON cho API, phần thêm vào dòng quét, câu nhận xét |
| `wyckoff/ltsr/alerts.py` | Tin ở chuông |
| `wyckoff/ltsr/telegram.py` | Tin Telegram cho R, ST, C |
| `scripts/ltsr_eval.py` | Kiểm thử lịch sử |

Gói đặt ngoài pipeline và ngoài các file tính `engine_id`, ngưỡng để ở dataclass riêng thay vì `wyckoff/config.py`: pha, giai đoạn, sự kiện, backtest cũ và lịch sử bộ lọc Wyckoff không đổi. LTSR có mã phiên bản riêng (`LtsrConfig.version`).

## Trạng thái

`CONTRACTION` → `LOW_VOLUME_TEST` → `SELL_OFF` → `REJECTION` → (`RETEST`) → `CONFIRMED`; kết thúc khác là `FAILED`, `EXPIRED`. Dữ liệu không đủ thì `INVALID_DATA`. Mỗi lần chuyển ghi ngày sự kiện (`date`) và ngày hệ thống biết (`detected`); mẫu hình thất bại được giữ lại. Chạy từng phiên cho cùng kết quả như chạy một lượt (có test).

| Bước | Điều kiện mặc định |
|---|---|
| Bối cảnh | Một trong: xu hướng giảm (3 trên 5 dấu hiệu), nhịp điều chỉnh trong xu hướng tăng, 35% dưới của vùng giao dịch, gần đáy Selling Climax |
| Khối lượng thu hẹp | 3 trên 5 tiêu chí, có ít nhất một tiêu chí khối lượng; TB5 / TB20 tối đa 0,80 |
| T, phiên kiểm tra cung | Khối lượng tối đa 0,70 lần TB20 và thuộc nhóm thấp của 20 phiên hoặc thấp nhất 5 phiên; biên độ tối đa 0,80 ATR; cách hỗ trợ tối đa 1,5 ATR; phiên thu hẹp gần nhất cách tối đa 4 phiên |
| SO, phiên bán mạnh | Trong 5 phiên sau T: phiên giảm, khối lượng từ 1,30 lần và biên độ từ 1,50 lần phiên T. Khối lượng dưới TB20 vẫn được nhận nhưng bị ghi vào rủi ro |
| R, từ chối giảm | Trong 5 phiên: không giảm thêm quá 0,50 ATR và hồi từ 50% biên độ SO với cầu tham gia (chủ động), hoặc ba phiên biên độ, khối lượng tối đa 0,70 lần SO (thụ động) |
| ST, kiểm tra lại | Phiên thứ 2 tới 15 sau SO, sau một nhịp hồi: về gần đáy với khối lượng và biên độ tối đa 0,70 lần SO; xuyên nhẹ thì lấy lại trong 2 phiên. Không bắt buộc |
| C, xác nhận | Nến tăng đóng cửa ở 70% trên của biên độ, khối lượng và biên độ hơn TB5, vượt đỉnh SO hoặc đỉnh cấu trúc nhỏ và ở trên hỗ trợ. Dạng chữ V: vượt đỉnh SO trong 5 phiên với khối lượng từ TB20 |
| F, thất bại | Đóng cửa dưới đáy SO quá 1 ATR; hai phiên giảm rộng hoặc ba phiên liên tiếp đóng cửa dưới đáy SO; không lấy lại hỗ trợ trong 10 phiên; cung lớn quay lại; kiểm tra lại thất bại |
| Hết hạn | Hết 5 phiên sau T không có SO; có phiên tăng mạnh giữa T và SO (xem dưới); 20 phiên từ SO chưa xác nhận |

**Hai ngưỡng của phiên T nới ngày 30/12/2026** (khối lượng từ 0,65 lên 0,70 lần TB20, khoảng cách tới phiên thu hẹp từ 3 lên 4 phiên) theo yêu cầu người dùng từ ca VIB: T 23/12, SO 24/12, R 25/12, C 28/12/2026 ([lần 3](ltsr-preregistration.md#lần-3-nới-điều-kiện-phiên-test-ghi-trước-khi-chạy-30122026)).

**Phiên T dùng để so là phiên cuối:** gặp phiên đủ điều kiện có khối lượng không cao hơn thì phiên đó thay phiên T trước. Biểu đồ và tab chỉ hiện phiên cuối.

**Phiên tăng mạnh trước SO làm mẫu hình hết hiệu lực** (từ 29/12/2026): nến tăng, đóng cửa trên phiên trước và ở 70% trên của biên độ, khối lượng từ 1,30 lần và biên độ từ 1,50 lần phiên T. Phiên giảm sau đó là nhịp chốt lời, không phải rũ bỏ. Ví dụ CTD: T 23/12, tăng mạnh 25/12, nên 28/12/2026 không phải SO.

**Hết hiệu lực khi chưa có SO thì coi như mẫu hình không tồn tại:** tab, biểu đồ và Lọc cổ phiếu không hiện diễn biến nào của nó; engine và kiểm thử vẫn giữ đủ.

**Chỉ hiện mẫu hình đang theo dõi và mẫu hình đã xác nhận:** lần thất bại, hết hạn không có trên biểu đồ và tab, kể cả lần thất bại sau khi đã xác nhận. Tab có một câu đếm số lần không hiện (`hidden`) để danh sách không bị đọc là lần nào cũng thành công. Lọc cổ phiếu vẫn lọc được trạng thái Thất bại, chuông vẫn báo lần thất bại của phiên mới nhất (`just_failed`), kiểm thử lịch sử vẫn tính đủ.

Sau xác nhận, mức vô hiệu còn được theo dõi 20 phiên. Toàn bộ ngưỡng ở `LtsrConfig`; đổi một ngưỡng là đổi mã phiên bản và phải kiểm thử lại từ một bản đăng ký mới.

## Nỗ lực và kết quả

Bảng nỗ lực (KL / TB20) và kết quả (mức giảm giữ được, tính theo ATR, tối đa 5 phiên đã có sau sự kiện) chỉ mô tả, không đổi trạng thái.

## Điểm chất lượng

0–100, mức khớp với mô tả. **Không phải xác suất**, và điểm cao không tự chuyển trạng thái.

| Bối cảnh | Thu hẹp | T | SO | Không tiếp diễn | Lấy lại hỗ trợ | Kiểm tra lại | Cầu xác nhận |
|---|---|---|---|---|---|---|---|
| 10 | 10 | 10 | 10 | 25 | 10 | 10 | 15 |

Dạng chữ V không có kiểm tra lại: 10 điểm đó chia cho Không tiếp diễn (30) và Cầu xác nhận (20). Mỗi phần có lý do cộng, trừ. Trọng số đặt tay; trong cả hai lần kiểm thử, nhóm điểm từ 75 không tốt hơn nhóm 60–74.

Năm thứ tách riêng trong API: tiến trình (`progress`), điểm (`score`), xác nhận (`confirmation`), chất lượng dữ liệu (`data`), số liệu lịch sử (`history`, chỉ có khi `config/ltsr_history.json` cùng mã phiên bản).

## Dữ liệu

- Khối lượng 0 là thiếu dữ liệu, không bao giờ là cạn cung. Quá 3 phiên như vậy trong 20 phiên thì không nhận phiên T.
- Dưới 60 phiên, chỉ số không có khối lượng tin cậy, ATR bằng 0: `INVALID_DATA` hoặc bỏ qua phiên.
- Nghỉ giao dịch quá 15 ngày hoặc giá đóng cửa nhảy quá 25%: hủy mẫu hình đang theo dõi.
- Mở cửa, đóng cửa nằm ngoài cao, thấp thì biên độ được nới cho chứa chúng.
- Chỉ dùng nến đã đóng. Nến đang chạy trong phiên không được phân tích, nên không có trạng thái tạm trong phiên.

## Hiển thị

Trang Phương pháp Wyckoff, khung ngày. `GET /api/analysis/{mã}` có khóa `ltsr`; `null` ở khung tuần. Hạng không có `wyckoff_reading` nhận `locked: true` và câu giải thích, không có số liệu (trừ mã DEMO).

- **Lớp Mẫu hình** trên biểu đồ (`chartLayers.ts::PatternLines`, `chartEngine.ts::setPattern`): mốc T, SO, R, ST, C (token `--color-ltsr-*`), hỗ trợ lúc Test, vùng đáy và điểm giữa phiên bán mạnh, mức xác nhận, mức vô hiệu. Mặc định tắt; mở tab Mẫu hình hoặc link `?mau-hinh=1` thì bật, trừ khi người dùng đã tự tắt. Chỉ tự vẽ mẫu hình hiện tại; lần trước chỉ vẽ khi bấm trong tab, và tab ghi rõ đang vẽ lần nào. Nhãn xếp chung chỗ với nhãn Wyckoff nên không đè nhau; hết chỗ thì bỏ nhãn mức giá, vẫn còn đường và thẻ ở trục giá.
- **Tab Mẫu hình** (`PatternPanel.tsx`): chú giải ký hiệu T, SO, R, ST, C (`PATTERN_LEGEND` ở `web/lib/wyckoffPro.ts`), trạng thái, điểm, nhận xét, sáu bước đã đạt hay chưa, điều kiện kế tiếp, điều kiện vô hiệu, diễn biến, điểm thuận, rủi ro, chi tiết kỹ thuật, các lần đã xác nhận (bấm để vẽ lần đó).

"Mức hồi" là chỗ của giá đóng cửa trong biên độ phiên bán mạnh: 0% là đáy, 100% là đỉnh; ngoài khoảng đó ghi "dưới đáy", "vượt đỉnh".

## Lọc cổ phiếu

Dòng quét có thêm `ltsr_state`, `ltsr_score`, `ltsr_ago` và `ltsr` (ngày T, SO, xác nhận, tỷ lệ khối lượng, mức hồi, mã phiên bản), nằm trong JSON của `scan_rows` nên không cần migration. Điều kiện ở nhóm "Mẫu hình LTSR", bộ cột "Mẫu hình" ([screener.md](screener.md#điều-kiện-lọc)). Lượt quét trước khi có tính năng không có các cột này: mã không khớp cho tới lượt quét mới. Lịch sử bộ lọc không so hai phiên khác mã phiên bản.

## Báo ở chuông

`scripts/send_alerts.py` ghi tin cho mã ở Theo dõi và Nắm giữ khi mẫu hình chuyển sang một trong sáu trạng thái từ T trở đi, theo nến đã đóng. Khóa `ltsr:<loại>:<phiên>` nên chạy lại không báo trùng; nhiều mã cùng trạng thái trong một phiên gộp một tin. Vì khóa không có mã, mã được thêm vào Theo dõi sau khi job đã chạy thì phiên đó không báo nữa. Mã có phiên cuối cũ hơn 30 ngày thì không báo. Tin không có số lượng, giá vốn. `--dry-run` in dòng `[LTSR]`.

## Báo ở Telegram

Cùng job, cùng danh sách mã (Theo dõi, Nắm giữ) và cùng điều kiện gói với chuông, nhưng chỉ ba mốc **R**, **ST**, **C**, thành một tin riêng tới chat Telegram đã liên kết. T, SO và thất bại chỉ báo ở chuông. Không gửi email.

```text
🧭 Paper2Pro · MẪU HÌNH LTSR

HPG  R (từ chối giảm) · phiên 30/12/2026. Giá hồi mạnh, đóng cửa gần đỉnh phiên.
```

- **Mỗi mốc một dòng, gửi một lần:** bảng `user_ltsr_alerts` giữ khóa mã, mẫu hình, mốc, phiên. Hai mốc cùng phiên thì ghi cả hai (chuông chỉ ghi mốc cuối).
- **Gửi lỗi:** mốc vẫn là chưa gửi, lần chạy sau gửi lại, trong 7 ngày.
- **Chưa liên kết hoặc đã tắt Telegram:** không ghi mốc, nên lúc liên kết không nhận dồn tin cũ.
- **Mã đã tắt thông báo ở Nắm giữ:** bỏ qua, kể cả khi mã cũng ở Theo dõi.
- **Khi chỉ mở mã DEMO** (`WYCKOFF_ANALYSIS_DEMO_ONLY`, mặc định bật): người dùng thường chỉ nhận tin của DEMO, admin nhận tin của mọi mã, cả ở chuông.
- Tin không có số lượng, giá vốn, không nói mã nào đang nắm giữ, và ghi rõ mẫu hình chưa có lợi thế trên lịch sử. `--dry-run` in tin, không ghi, không gửi.

## Kiểm thử lịch sử

```bash
python scripts/ltsr_eval.py --workers 11      # -> output/ltsr/report.md, summary.json
```

Cách đo, tiêu chí, kết quả ở [ltsr-preregistration.md](ltsr-preregistration.md). Tóm tắt lần 3 (nới điều kiện phiên Test): 2.810 lần xác nhận từ 2018, 44,5% có giá cao hơn sau 20 phiên, lợi suất thấp hơn 0,39 điểm % so với phiên cùng vị trí giá. Danh sách mã là mã còn niêm yết nên có thiên lệch sống sót.

## Test

`tests/test_ltsr.py` (engine, điểm, không look-ahead, chạy từng phiên), `tests/test_ltsr_eval.py`, `tests/test_ltsr_app.py` (API, khóa theo gói, quét, chuông), `tests_ui/test_ltsr_ui.py`, `web/lib/screenerFilters.test.mjs`.
