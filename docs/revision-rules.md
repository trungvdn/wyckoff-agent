# Đánh giá lại nhãn: tiềm năng, xác nhận, bác bỏ (05/11/2026)

Mã nguồn: `wyckoff/revision.py`, ngưỡng trong `RevisionConfig`. Test: `tests/test_revision.py`.

## Hai góc nhìn

| | Biểu đồ hồi cứu | Nhật ký tại từng thời điểm |
|---|---|---|
| Câu hỏi | Với dữ liệu đến hôm nay, đoạn này là gì? | Tại phiên đó, hệ thống biết gì? |
| Nguồn | `result.revision`, trạng thái cuối | `result.events`, `result.phases`, `result.stages`, `status_at(t)` |
| Dùng cho | Dashboard | Backtest, điểm tin cậy, H1–H8 |

Lớp này chỉ ghi nhận. Sự kiện mới không có điểm tin cậy và không vào backtest. Dashboard vẫn hiện điểm tin cậy của nhật ký.

## Quy tắc

| Loại | Tiềm năng khi | Xác nhận khi | Bác bỏ khi |
|---|---|---|---|
| Markdown, từ range | Range thoát xuống; hoặc đã bị bác bỏ rồi thủng lại đủ tiêu chí thoát range | Đủ 5 điều kiện trong `docs/stage-definitions.md` | Trước xác nhận: close >= support. Sau xác nhận, trong 60 phiên: close >= resistance hoặc SOS reclaim |
| Markdown, từ SMA | 5 close liên tiếp dưới SMA50 đang giảm | Đủ 5 điều kiện, hỗ trợ là đáy swing gần nhất khi vào xu hướng | Close trên SMA50 lúc vào xu hướng |
| Markup, từ range | Range thoát lên | Xem `docs/stage-definitions.md` (Candidate, Developing, Confirmed) | Close < support (trong 60 phiên nếu đã xác nhận) |
| Markup, từ SMA | 5 close liên tiếp trên SMA50 đang tăng | Như trên, cần có nền giá | Close dưới SMA50 lúc vào xu hướng |
| Spring | Xuyên hỗ trợ của range, có dấu hiệu từ chối giá thấp | Lấy lại hỗ trợ, và có phiên demand, hoặc phản ứng tăng 2 ATR, hoặc Test thành công. Dashboard từ 25/12/2026 (`spring_strict`): phải thủng đáy cũ của range; xác nhận từ phiên sau phiên lấy lại hỗ trợ, bằng phiên demand, close vượt high phiên lấy lại, hoặc Test | Xem `docs/event-definitions.md` |
| LPS | Xem `docs/event-definitions.md` | Xem `docs/event-definitions.md` | Xem `docs/event-definitions.md` |
| BC | Bối cảnh tăng, biên độ tăng lớn, volume đột biến | Phản ứng giảm 2 ATR trong 10 phiên, hoặc có AR(d), hoặc giá ngừng tăng với volume giảm | Close vượt đỉnh ứng viên quá 0,5 ATR, hoặc hết 30 phiên không có phản ứng. Xem `docs/event-definitions.md` |
| PS | Bối cảnh giảm, vùng đáy mới, volume và biên độ lớn, có dấu hiệu cầu, rồi phản ứng tăng trong 5 phiên | SC mới đã xác nhận, cách 3 đến 40 phiên, đáy thấp hơn low PS; ứng viên gần SC nhất | Không có phản ứng, thủng sâu trước phản ứng, có ứng viên gần SC hơn, không có SC, hoặc SC bị bác bỏ. Xem `docs/event-definitions.md` |
| Range là Accumulation | Xem `docs/stage-definitions.md` (Candidate, Developing) | Xem `docs/stage-definitions.md` | Xem `docs/stage-definitions.md` |
| SOS | Nến tăng mạnh, volume cao, vượt resistance (breakout, reclaim) hoặc đỉnh swing trong range (nội bộ) | Follow-through 3 phiên | Trong 3 phiên: close dưới mức đã vượt. Sau xác nhận, trong 60 phiên: theo `phase.d_invalid_mode` (mặc định dưới giữa range); SOS nội bộ: dưới support. Xem `docs/event-definitions.md` |
| SOW | Nến giảm mạnh, volume cao, thủng support (breakdown) hoặc đáy swing trong range (nội bộ) | Nội bộ: follow-through 3 phiên. Breakdown trên dashboard (`sow_hold_bars`, 15, từ 02/01/2027): 15 phiên sau phiên thủng không có close trên support, vì trước đó còn có thể là Spring hoặc shakeout; chưa xác nhận thì không gắn nhãn | Breakdown trên dashboard: một close trên support trong 15 phiên đó. Khi `sow_hold_bars` = 0: Trong 3 phiên: close lấy lại mức đã thủng; breakdown với `break_retest_max` (dashboard, 0,25): chỉ khi close đi lại vào range quá 25% chiều cao, hồi nông hơn thì chờ tiếp tối đa 60 phiên và xác nhận khi close dưới low phiên SOW. SC cùng phiên về sau bị bác bỏ thì không còn loại SOW. Sau xác nhận, trong 60 phiên: close trên giữa range; SOW nội bộ: trên resistance. Xem `docs/event-definitions.md` |
| LPSY | Xem `docs/event-definitions.md` | Xem `docs/event-definitions.md` | Xem `docs/event-definitions.md` |
| UT, UTAD | Vượt resistance, có dấu hiệu từ chối giá cao | Quay lại dưới resistance trong 5 phiên, rồi trong 15 phiên có phiên cung, giảm 2 ATR từ đỉnh, hoặc close dưới giữa range | Không quay lại (breakout), đỉnh mới, không có yếu kém; sau xác nhận, close vượt đỉnh upthrust trong 60 phiên. Xem `docs/event-definitions.md` |
| Sự kiện khác | Theo `lifecycle` | Theo `lifecycle` | Theo `lifecycle`; AR, ST theo SC; AR(d), ST(d) theo BC |

Trên biểu đồ hồi cứu: Spring liên quan đến cú thoát đã xác nhận làm cả vùng từ phiên Spring đến phiên trước SOS thành pha C; Spring bị bác bỏ thì vùng đó trở lại chờ xác nhận. Range là Accumulation được vẽ một đoạn liền từ đầu range đến trước Markup, thay cho nhãn theo hướng thoát (Initial Accumulation sau Markdown, Re-accumulation sau Markup).

Xu hướng kết thúc mà chưa đủ điều kiện thì giữ nguyên tiềm năng. Volume và độ sâu khi thoát xuống chỉ ghi vào `details` (`breakdown`), không dùng để quyết định nhãn.

## Đồng bộ cấu trúc và pha

Bật trong `config/v3.yaml` từ 22/12/2026, `Config()` để tắt. Mục đích là nhãn cấu trúc, pha và sự kiện mới nhất không nói ngược nhau. Lớp này chỉ ghi nhận: nhật ký sự kiện, pha của nhật ký, điểm tin cậy và backtest không đổi (`tests/test_structure_sync.py::test_chi_ghi_nhan`).

| Khóa `revision` | Quy tắc |
|---|---|
| `acc_breakdown_rejects` | Accumulation, Re-accumulation chưa xác nhận bị bác bỏ khi `ranges.exit_bars` close liên tiếp dưới support quá `ranges.exit_atr` ATR, hoặc close dưới support khi có SOW phá hỗ trợ còn hiệu lực. Lấy lại support thì mở lại từ mức tiềm năng |
| `redistribution` | Range sau Markdown có thêm giả thuyết Re-distribution ([định nghĩa](stage-definitions.md#re-distribution)). Mức cao hơn được gọi tên; cùng mức và không nghiêng bên nào thì ghi "Trading Range chưa phân định" |
| `phase_alignment` | Trong Markdown, Markup: pha E khi đã xác nhận, "chờ xác nhận" khi chưa. Range chưa rõ bên có pha A, B, C trung tính. Close cuối vượt biên quá `ranges.exit_atr` ATR thì chờ xác nhận, trừ khi cùng phía cấu trúc và đã ở pha D, E |
| `phase_c_max_bars: 60` | Pha C không có D sau 60 phiên thì về pha B |
| `phase_b_first_reaction`, `phase_c_approach` | Từ 31/12/2026: mốc pha B theo nhịp thử lại đầu tiên, pha C từ đầu nhịp giá đi vào phép thử, kể cả phép thử còn tiềm năng ([định nghĩa](stage-definitions.md#dải-pha-trên-biểu-đồ)) |
| `phase_c_last_test`, `phase_d_swing_break`, `phase_e_first_break`, `break_retest_max` | Từ 31/12/2026: pha C khi không có Spring / UT, pha D từ close phá swing cuối trong range khi chưa có SOW / SOS trước cú thoát, pha E và cuối khung range tính từ cú phá biên, SOW chờ qua nhịp hồi kiểm tra support ([định nghĩa](stage-definitions.md#dải-pha-trên-biểu-đồ)) |
| `phase_d_fades` | Giá đóng cửa ở nửa đối diện của range đủ `acc_demand_bars` phiên liên tiếp thì bỏ mốc pha D |
| `psy_events` | Nhận diện [PSY](event-definitions.md#psy-preliminary-supply) |

Râu nến xuyên biên mà close còn trong range không đổi cấu trúc hay pha.

**Số nhãn trước và sau**, 402 mã trong `cache/`, mỗi mã đo tại phiên cuối (21/12/2026) và 40 phiên trước đó, 804 mẫu, chạy ngày 22/12/2026. Đây là phép đếm mâu thuẫn hiển thị, không phải đo hiệu quả dự báo:

| Tình trạng | Trước | Sau |
|---|---|---|
| Nhãn phía tăng khi close đã dưới support | 58 (7,2%) | 16 (2,0%) |
| Như trên, sâu hơn 0,5 ATR | 36 (4,5%) | 5 (0,6%) |
| Đang trong range mà không có pha | 59 (7,3%) | 0 |
| "Chưa có cấu trúc" | 90 (11,2%) | 13 (1,6%) |
| "Cấu trúc vô hiệu" | 95 (11,8%) | 3 (0,4%) |
| "Trading Range chưa phân định" (nhãn mới) | 0 | 145 (18,0%) |

Trong 16 mẫu còn lại, 11 mẫu thủng nông hơn 0,5 ATR (chưa coi là phá biên); 5 mẫu sâu hơn thì pha ghi "Dưới hỗ trợ, chờ xác nhận".

## Biên range theo close

`ranges.pivot_source: close` trong `config/v3.yaml`, dùng cho dashboard và `run.py`. Từ 16/11/2026 (#52), pivot của close chỉ dùng để tìm cửa sổ range; biên là High cao nhất, Low thấp nhất của cửa sổ (`ranges.boundary: structural`, [định nghĩa](stage-definitions.md#biên-trading-range)). Số đo khám phá bên dưới đo trước ngày đó. `Config()` và `config/default.yaml` giữ `high_low`, nên `backtest.py`, `config/h*.yaml` và test tái lập như cũ. Muốn dashboard dùng cấu hình mặc định: đặt `WYCKOFF_CONFIG` rỗng.

## Số đo khám phá

Cache H8, 311 mã, từ 2018, `config/v3.yaml`. Số đếm gồm cả ứng viên chưa từng xác nhận. "Từng xác nhận" là tỷ lệ từng đạt xác nhận, kể cả sau đó bị bác bỏ.

| Loại | n thật | Từng xác nhận, thật / placebo (%) | Cuối cùng bác bỏ, thật / placebo (%) | Còn tiềm năng, thật / placebo (%) |
|---|---|---|---|---|
| Markdown từ range | 3.692 | 9,1 / 9,6 | 42,4 / 48,6 | 49,2 / 43,1 |
| Markdown từ SMA | 1.283 | 3,2 / 3,6 | 29,9 / 32,6 | 67,3 / 64,4 |
| Markup từ range | 4.131 | 27,7 / 26,3 | 8,0 / 7,5 | 28,5 / 34,6 |
| Markup từ SMA | 1.331 | 10,6 / 10,2 | 29,2 / 30,7 | 52,1 / 50,0 |
| Spring | 9.590 | 54,2 / 55,1 | 76,7 / 77,5 | 0,4 / 0,2 |
| SOS | 4.520 | 81,3 / 81,1 | 45,5 / 47,4 | 6,0 / 5,8 |
| UTAD | 2.274 | 35,8 / 39,4 | 70,9 / 77,6 | 8,4 / 3,3 |

Định nghĩa và số đo của LPS, SC, PS, BC, SOS, SOW, LPSY, UT, UTAD, AR, ST và Spring: `docs/event-definitions.md`. Số đo của Markdown và Accumulation: `docs/stage-definitions.md`.

Các tỷ lệ này gần với placebo, nên chúng mô tả hành vi của quy tắc, chưa phải bằng chứng về lợi thế. Trạng thái "xác nhận" không phải tín hiệu. Chưa kiểm định; muốn dùng để ra quyết định cần đăng ký giả thuyết riêng, gồm placebo và đối chứng vị trí giá như `docs/h8-investigation.md`.

## Giới hạn

- Khám phá trên cùng mẫu với H8, ngưỡng gợi ra một phần từ ca SZC, placebo một seed, chưa tính phí.
- Điểm tin cậy và mức giá trên dashboard vẫn lấy từ nhật ký, chưa theo trạng thái đánh giá lại.
- Backtest chưa chạy với `pivot_source: close`, nên các số liệu backtest đã công bố thuộc cấu hình high_low.
