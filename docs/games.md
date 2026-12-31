# Trò chơi

Roadmap #103. Mục menu **Trò chơi** (icon tay cầm, trước là **Giải đấu**) mở trang `/tro-choi`: **Sảnh Gieo Hạt** (thêm ngày 06/12/2026, nhánh `feat/103-sanh-gieo-hat`, [mục dưới](#sảnh-gieo-hạt)) với 10 trò chơi chứng khoán của Paper2Pro (Vòng Quay Khủng Hoảng thêm ngày 06/12/2026, nhánh `feat/103-vong-quay-khung-hoang`; Thám Tử Báo Cáo Tài Chính thêm ngày 05/12/2026, nhánh `feat/103-tham-tu-bctc`; Đấu Trường Nến Mù cùng ngày, nhánh `feat/103-dau-truong-nen-mu`; Dự Đoán Phiên Mai cùng ngày, nhánh `feat/103-du-doan-phien-mai`). Kế hoạch duyệt ngày 05/12/2026, nhánh `feat/103-bat-nhip-song-wyckoff`.

## Nguyên tắc

- Không dùng tiền thật, không khuyến nghị mua bán (bất biến 6): trò chơi chỉ rèn mắt đọc cung cầu theo Wyckoff và kỷ luật. Màn hình chơi ghi rõ "Dữ liệu mô phỏng để luyện đọc mẫu hình Wyckoff, không phải khuyến nghị mua bán".
- Mục Trò chơi hiện với mọi thành viên, mọi gói; phiên chơi thử (#88) không thấy. Trước đây mục Giải đấu chỉ hiện khi có giải sắp mở hoặc đang diễn ra; nay Sidebar không còn gọi `/api/contests` để quyết định hiện menu.
- Đấu trí bảng điện giữ đường dẫn `/giai-dau` để link mời, thẻ chia sẻ, email cũ không hỏng.
- **Kết quả sau mỗi lượt**: từ 23/12/2026 hiện ngay trên bàn chơi (Bắt Nhịp Sóng, Thám Tử, Cân Định Giá, Thống Đốc, Tín Hiệu Vĩ Mô, Vòng Quay, Bản Lĩnh Vào Lệnh, Composite Man, La Bàn Dòng Tiền). Dự Đoán Phiên Mai chấm sau phiên hôm sau.

## Mười bốn trò chơi

| # | Trò chơi | Nội dung | Trạng thái |
|---|---|---|---|
| 1 | Đấu trí bảng điện | Giải tháng (#86) và giải nhóm (#102), đổi tên từ Giải đấu | Đang mở, `/giai-dau` |
| 2 | Bắt Nhịp Sóng Wyckoff | Giá vừa vượt mép vùng đi ngang: gọi Đi tiếp, Quay lại hoặc chờ thêm nến, 5 con sóng biểu đồ thật, [mục dưới](#bắt-nhịp-sóng-wyckoff) | Đang mở, `/tro-choi/bat-nhip-song` |
| 6 | Thám Tử Báo Cáo Tài Chính | Financial Red-Flag Hunter: ghim hai dòng không khớp nhau trong báo cáo 4 quý của doanh nghiệp hư cấu rồi kết luận, [mục dưới](#thám-tử-báo-cáo-tài-chính) | Đang mở, `/tro-choi/tham-tu-bctc` |
| 7 | Đấu Trường Nến Mù | Đấu 1v1 với bot trên biểu đồ ẩn danh, 10 hiệp giăng lưới cắt lỗ, để lãi chạy, [mục dưới](#đấu-trường-nến-mù) | Đang mở, `/tro-choi/dau-truong-nen-mu` |
| 8 | Dự Đoán Phiên Mai | Daily Market Pulse: mỗi phiên gieo 10 hạt lên 5 ô của hai luống (VN-Index, khối lượng HOSE), chốt sổ 08:45, chấm sau 15:15, [mục dưới](#dự-đoán-phiên-mai) | Đang mở, `/tro-choi/du-doan-phien-mai` |
| 9 | Vòng Quay Khủng Hoảng | Market Cycle Survivor: giám đốc quỹ 1 tỷ đồng qua 8 quý của một chu kỳ kinh tế hư cấu, đoán pha trên vòng quay, chia vốn vào 4 lớp tài sản, xử lý cú sốc 10 giây, [mục dưới](#vòng-quay-khủng-hoảng) | Đang mở, `/tro-choi/vong-quay-khung-hoang` |
| 10 | Cân Định Giá: Đắt Hay Rẻ? | Valuation Scale: mở từng quả cân là chỉ số của doanh nghiệp hư cấu, gõ búa tìm quả rỗng ruột, chốt Rẻ / Hợp lý / Đắt, [mục dưới](#cân-định-giá-đắt-hay-rẻ) | Đang mở, `/tro-choi/can-dinh-gia` |
| 11 | Thống Đốc Ngân Hàng: Cân Bằng Lãi Suất | Gạt cần lãi suất qua 6 quý giữ ba người dân cùng yên (việc làm, giá cả, giá đô la); lãi suất có độ trễ một quý; tin ngẫu nhiên hoặc khủng hoảng 2008, 2022, [mục dưới](#thống-đốc-ngân-hàng) | Đang mở, `/tro-choi/thong-doc` |
| 12 | Tín Hiệu Vĩ Mô: Sóng Ngành Nào Lên? | Đọc tin, cắm cờ đoán thuyền ngành nào nổi, thuyền nào chìm theo thứ nó thu và trả, tránh tin nhiễu, rồi thả sóng qua 5 chặng, [mục dưới](#tín-hiệu-vĩ-mô) | Đang mở, `/tro-choi/tin-hieu-vi-mo` |
| 13 | Thử Thách Bản Lĩnh Vào Lệnh | Cầu thang giá: mua hoặc bán đủ 8 thùng hàng trước khi chuông reo, mỗi nhịp chọn trả thêm để khớp ngay hay đứng chờ giá tốt hơn, [mục dưới](#thử-thách-bản-lĩnh-vào-lệnh) | Đang mở, `/tro-choi/ban-linh-vao-lenh` |
| 3 | Thám tử Composite Man | Năm vụ, mỗi vụ lần theo SC, AR, ST, Spring đúng thứ tự trên biểu đồ mô phỏng trong 45 giây, có vụ không có Spring, [mục dưới](#thám-tử-composite-man) | Đang mở, `/tro-choi/tham-tu-composite-man` |
| 14 | La Bàn Dòng Tiền | Money Flow Compass: đọc tin nóng, đặt 10 đồng xu lên 6 nhóm tài sản qua 4 pha của chu kỳ, đón hai nhóm tiền chảy về, [mục dưới](#la-bàn-dòng-tiền) | Đang mở, `/tro-choi/la-ban-dong-tien` |
| 4 | Đọc vị dòng tiền | Giá bị che, chỉ thấy khối lượng và biên độ nến: đoán phiên tiếp theo cung hay cầu thắng | Sắp ra mắt |
| 5 | Giữ vững tay chèo | Đặt cắt lỗ, chốt lãi trước khi tua nến, xem quy tắc tự đặt giữ được tài khoản không | Sắp ra mắt |

Menu Trò chơi có mục con: Tất cả trò chơi, Đấu trí bảng điện, Bắt Nhịp Sóng Wyckoff, Thám Tử Báo Cáo Tài Chính, Đấu Trường Nến Mù, Dự Đoán Phiên Mai, Vòng Quay Khủng Hoảng, Cân Định Giá, Thống Đốc Ngân Hàng, Tín Hiệu Vĩ Mô, Thám tử Composite Man, La Bàn Dòng Tiền (`web/components/layout/navItems.ts`). Tiêu đề trang ở `PageTitle.tsx`: trang `/giai-dau*` là "Đấu trí bảng điện".

## Bắt Nhịp Sóng Wyckoff

Bản đầu duyệt ngày 05/12/2026 (35 nến, chọn Mua / Đứng ngoài / Bán trong 20 giây). Từ ngày 23/12/2026 đổi sang **luật gọi sóng** (mockup duyệt cùng ngày, nhánh `improve/103-bat-nhip-goi-song`). Đường dẫn `/tro-choi/bat-nhip-song`. Luồng: **sảnh → 5 con sóng → tổng kết**.

### Vì sao đổi luật

Đo trên 2.000 kịch bản cũ: "Đứng ngoài" là đáp án hay đúng nhất ở cả 5 mẫu hình (44–55%), còn thấy Spring rồi chọn Mua chỉ đúng 22%. Người chơi đọc đúng mẫu hình vẫn hay bị chấm sai. Luật mới hỏi đúng một câu đọc được trên biểu đồ, và thưởng cho việc chọn thời điểm.

### Luật gọi sóng

- Mỗi con sóng là một lần giá vượt biên của trading range đã xác nhận. Người chơi thấy 30 nến trước, nến vượt biên, khối lượng, hai mép bờ; không có mã, ngày.
- **Đi tiếp**: 10 nến sau giá đóng cửa vẫn ngoài biên vừa vượt. **Quay lại**: đã về trong vùng. **Chờ 1 nến**: xem thêm, tối đa 3 lần. Không giới hạn giờ. Phím 1, 2, 3.
- Gọi đúng sau 0, 1, 2, 3 nến chờ: 100, 90, 80, 70 m. Gọi sai: −50 m. Mỗi sóng đúng 10 Hạt Mầm (tối đa 50 mỗi lượt, 10 lượt có thưởng mỗi ngày).
- **Hệ thống** chơi cùng, theo một quy tắc cố định chỉ đọc nến đã hiện (`system_call`): giá đóng cửa cách biên từ nửa độ rung (ATR 14 nến trước) thì gọi theo phía của nó, còn sát mép thì chờ, hết 3 nến thì buộc gọi.
- Sau mỗi sóng hiện lời giải thích cách gọi của hệ thống, chỗ lời gọi của bạn khác, và tên dáng sóng. Dấu B, H trên biểu đồ là lúc bạn và hệ thống gọi, khung nét đứt là phần sát mép bờ.

| Diễn biến | Tên dáng sóng |
|---|---|
| Vượt đỉnh, đi tiếp | SOS |
| Vượt đỉnh, rơi lại | UTAD |
| Thủng đáy, đi tiếp | SOW |
| Thủng đáy, bật lại | Spring |

Tên đặt theo diễn biến giá trong trò chơi, không phải sự kiện engine xác nhận. **Sổ sóng** ghi các dáng đã gặp (ở trình duyệt).

**Số đo để cân bằng** (6.877 lần vượt biên của 407 mã, ngày 23/12/2026): 51% đi tiếp; gọi theo phía nến đóng cửa đúng 61% khi gọi ngay, 75% khi chờ đủ 3 nến. Trên ngân hàng 1.600 sóng hệ thống đúng 69%, trung bình 48 m mỗi sóng. Đây là số để cân bằng trò chơi, không phải tín hiệu giao dịch.

### Ngân hàng sóng

`wyckoff/replay_bank.py` (`waves_of`) chạy engine cấu hình `config/v3.yaml` trên từng mã trong `cache/`:

- Range đã xác nhận trước nến vượt biên và còn hiệu lực; nến chỉ vượt một phía; 3 nến trước đóng cửa trong vùng. Độ rung lấy từ 14 nến trước. `tests/test_replay_bank.py` chạy lại engine trên dữ liệu cắt tại nến vượt biên để chứng minh không look-ahead.
- Giá từ 5 nghìn đồng, giá trị khớp trung bình 20 phiên từ 5 tỷ đồng. Hai sóng cùng mã cách nhau hơn 10 phiên. Bỏ sóng mà nến chấm còn cách biên dưới nửa độ rung vì kết quả không rõ.
- Mỗi dáng tối đa 400 sóng, lấy rải đều theo mã và thời gian. Mỗi lượt bốc 5 sóng, dáng của từng sóng bốc độc lập nên không đếm được còn mấy sóng Đi tiếp; tránh sóng đã chơi và trùng mã.
- Chưa có file, hoặc file của luật cũ (`version` khác 2), thì dùng 20 sóng tổng hợp dựng sẵn trong module; dưới biểu đồ ghi "Biểu đồ mô phỏng".

```bash
python scripts/build_replay_bank.py --dry-run            # số sóng theo dáng, tỷ lệ hệ thống gọi đúng
python scripts/build_replay_bank.py                      # ghi <WYCKOFF_COURSE_SLIDES_DIR>/replay_bank.json
```

File nằm cạnh slide khóa học (mặc định `data/course/replay_bank.json`, không commit) nên `python scripts/sync_course.py --host ... --no-video` đẩy lên server cùng slide; server đọc lại khi file đổi. **Khi đưa luật mới lên server phải dựng lại và đẩy file này**, nếu không người chơi chỉ gặp sóng tổng hợp. Sau đó dựng lại vài tuần một lần để thêm biểu đồ mới.

### API

- `POST /api/games/replay/round` (đã đăng nhập), thân `{"seen": [mã sóng đã chơi]}` (tối đa 3.000, trình duyệt giữ 2.500 mã gần nhất). Trả `{source, rules, waves, total, unseen}`; mỗi sóng có 41 nến, đáp án `real`, `beyond` (khoảng cách tới biên sau 0–3 nến chờ), `system`.
- Hết lượt gửi `POST /api/games/plays` với `detail.calls` (5 lời gọi `{id, w, out}`). Server **chấm lại** mét, số sóng đúng, Hạt Mầm (`judge`), không dùng số trình duyệt tự báo; không chấm được thì trả 422. Lượt không có `calls` (trang còn mở bản cũ) vẫn được cộng Hạt Mầm như trước nhưng không vào kỷ lục.
- Trình duyệt nhận cả 10 nến sau nên người rành kỹ thuật vẫn xem trước được đáp án; giới hạn là 10 lượt có thưởng mỗi ngày.

**Lượt của luật cũ** giữ nguyên trong database nhưng không vào kỷ lục và Bảng Vàng (`arcade.COMPARABLE`), vì điểm cũ tối đa 50 còn luật mới tính bằng mét. Tiêu chí chứng nhận hạ từ 80% xuống 60% ([certificates.md](certificates.md)); ván luật cũ vẫn tính trong 5 lượt gần nhất. Trình duyệt dùng khóa mới `mamola.replay.best2`, `mamola.replay.seen2`, `mamola.replay.book`.

### File

| File | Vai trò |
|---|---|
| `wyckoff/replay_bank.py`, `scripts/build_replay_bank.py` | Luật, cách gọi của hệ thống, chấm lại, dựng và đọc ngân hàng, sóng tổng hợp, chọn lượt |
| `wyckoff/web/game_routes.py`, `wyckoff/arcade.py` | `POST /api/games/replay/round`; `_replay_judge` khi ghi lượt |
| `web/lib/games/replay.ts` | Kiểu, điểm, lời giải thích (`explain`), lời khuyên (`habitOf`), kỷ lục, sổ sóng |
| `web/components/games/replay/ReplayGame.tsx` | Điều phối: tải lượt, nến chạy, ba thẻ, phím tắt, gửi kết quả |
| `web/components/games/replay/WaveChart.tsx` | Biểu đồ SVG: mặt nước, mép bờ, cột đích, người lướt sóng; trục giá chỉ tính từ nến đã hiện |
| `web/components/games/replay/ReplayLobby.tsx`, `ReplaySummary.tsx`, `parts.tsx`, `art.tsx` | Sảnh, tổng kết (đường vào bờ, xem lại từng sóng), sổ sóng, hình vẽ |
| `tests/test_replay_bank.py`, `web/lib/replay.test.mjs` | Luật, không look-ahead, chọn lượt, chấm lại, API; lời giải thích |

## Thám Tử Báo Cáo Tài Chính

Financial Red-Flag Hunter, rèn kỹ năng đọc báo cáo tài chính của khóa Phân tích cơ bản (#93, #100). Chạy hết ở trình duyệt, chỉ gửi kết quả lượt lên ví chung. Luật bản 2 "ghim bằng chứng" (mockup duyệt 23/12/2026, nhánh `improve/103-tham-tu-ghim-bang-chung`).

**Vì sao đổi luật.** Bản cũ mỗi hồ sơ chỉ bày các dòng liên quan tới vụ đó và bốn câu trả lời dài viết riêng: chỉ đọc tên dòng đã biết chắc đáp án ở 6 trên 10 hồ sơ, và 10 hồ sơ thì hai lượt là hết. Bản mới bày đủ 10 dòng giống nhau ở mọi hồ sơ, câu trả lời giống nhau ở mọi vụ, nên phải nhìn số.

**Một vụ (60 giây).**

1. Hồ sơ có 10 dòng, 4 quý (Q4/25 tới Q3/26, tỷ đồng), tên gọi dễ hiểu; rê chuột thấy tên trên báo cáo thật (`ROWS`).
2. Bấm hai dòng để ghim. Chỉ đỏ nối hai dòng, **bảng đối chất** vẽ thay đổi của chúng so với quý đầu trên cùng một trục và tô phần hở. Ghim dòng thứ ba thì dòng ghim trước nhất được gỡ.
3. Đủ hai ghim mới đóng dấu một trong năm kết luận (thứ tự cố định).
4. Con dấu PHÁ ÁN / BỎ LỌT / HẾT GIỜ, lời giải hiện ngay cạnh hồ sơ: vì sao, cặp nên ghim (nút **Xem cặp này**), chỗ dễ nhầm, tên dòng trên báo cáo thật, bài học.

| Kết luận (`kind`) | Điều kiện trên bảng số (`TESTS`) | Cặp nên ghim | Bài (khóa `co-ban`) |
|---|---|---|---|
| Lãi chưa thu được tiền (`fake-profit`) | Khách còn nợ tăng nhanh hơn 2 lần doanh thu, lợi nhuận tăng, dòng tiền kinh doanh 4 quý âm | Khách còn nợ, doanh thu | 4.2 |
| Hàng ế trong kho (`inventory`) | Hàng tồn kho tăng nhanh hơn 2 lần doanh thu, dòng tiền kinh doanh 4 quý âm | Hàng tồn kho, doanh thu | 3.2 |
| Vay ngắn hạn nuôi tài sản dài hạn (`short-funding`) | Tài sản dài hạn tăng trên 20%, vay ngắn hạn tăng hơn 60% phần tăng đó | Vay ngắn hạn, tài sản dài hạn | 3.4 |
| Lãi nhờ bán tài sản (`one-off`) | Biên gộp giảm hơn 1 điểm mỗi quý, lãi bán tài sản quý cuối hơn nửa lợi nhuận | Lãi bán tài sản, lợi nhuận sau thuế | 2.2 |
| Hồ sơ sạch, không có án (`clean`) | Không dính điều kiện nào | Lợi nhuận, dòng tiền (hoặc cặp riêng của hồ sơ) | 6.2 |

Doanh thu đi ngang hoặc giảm thì mức so sánh tính là 5%. Mỗi loại nhận vài cặp bằng chứng (`PROOFS`), không chỉ cặp nên ghim.

**Điểm** (`pointsFor`): kết luận đúng +10, thêm +5 khi hai dòng đã ghim chứng minh được; kính lúp (một lần mỗi vụ) khoanh một dòng của cặp nên ghim, trừ 3, kính trong kho đổi ở Sảnh thì không trừ; sai hoặc hết giờ +0. Tối đa 75 mỗi lượt, 10 lượt có thưởng mỗi ngày. Phím 1–5 kết luận, K kính lúp, P tạm dừng; tạm dừng hoặc rời tab thì số liệu bị che.

**Hồ sơ** (`web/lib/games/redflagCases.ts`): 20 doanh nghiệp **hư cấu**, mỗi kết luận 4 hồ sơ. Chỉ gõ tay các dòng gốc; lợi nhuận gộp, lợi nhuận sau thuế, dòng tiền kinh doanh và tiền cuối quý do `build` tính nên sổ sách khớp, còn kết luận do `truthOf` suy từ số liệu. Muốn thêm hồ sơ thì thêm một dòng vào `RAW` rồi chạy `npm run test:unit`: test chặn hồ sơ dính hai kết luận, tiền âm, hồ sơ sạch nằm gần ranh giới. Lượt 5 vụ (`pickRun`) ưu tiên hồ sơ chưa gặp, đi từ dễ tới khó, có ít nhất 3 loại kết luận và không loại nào quá 2 lần.

| Mẹo nhìn một dòng | Đúng trên 20 hồ sơ |
|---|---|
| Lợi nhuận tăng thì cho là sạch, không tăng thì cho là ế hàng | 6 |
| Dòng tiền quý cuối âm thì cho là bán chịu, dương thì cho là sạch | 8 |
| Vay ngắn hạn tăng trên 50% thì cho là lệch kỳ hạn, còn lại sạch | 8 |
| Theo dòng tăng % nhiều nhất | 9 |

**Tổng kết**: danh hiệu theo số kết luận đúng (0–2 Tập sự, 3–4 Chuyên viên phân tích, 5 Kiểm toán trưởng), năm hồ sơ, và **Bạn hay nhìn vào đâu** (`habitOf`): số dòng đã ghim theo ba báo cáo kèm một lời khuyên. Không còn nút chơi lại bộ cũ vì đã biết đáp án.

**Kỷ lục** tính lại từ đầu: trình duyệt dùng khóa `mamola.redflag.best2`, `.seen2`; lượt gửi kèm `detail.rules = 2`, server chỉ lấy lượt đó cho kỷ lục và bảng xếp hạng (`REDFLAG_RULES`, `COMPARABLE` ở `wyckoff/arcade.py`). Hạt Mầm đã có, kính lúp trong kho và số ván tính cho chứng nhận năng lực (`detail.solved`) giữ nguyên.

| File | Vai trò |
|---|---|
| `web/lib/games/redflagCases.ts` | Luật, 20 hồ sơ, điểm, chọn lượt; không import |
| `web/lib/games/redflag.ts` | Tên dòng, câu giải thích tính từ số, danh hiệu, thói quen, lưu ở trình duyệt |
| `web/components/games/redflag/RedFlagGame.tsx` | Điều phối: sảnh, vụ, đồng hồ, kính lúp, tạm dừng, phím tắt, tổng kết |
| `CaseFile.tsx`, `ContrastBoard.tsx`, `VerdictPanel.tsx`, `CaseVerdict.tsx` (cùng thư mục) | Hồ sơ và chỉ đỏ, bảng đối chất, năm kết luận, lời giải |
| `RedFlagLobby.tsx`, `RedFlagHud.tsx`, `RedFlagSummary.tsx`, `art.tsx`, `styles.ts` (cùng thư mục) | Sảnh, thanh trạng thái, tổng kết, hình vẽ, nút |
| `web/lib/redflag.test.mjs`, `tests_ui/test_redflag_ui.py` | Test luật và bộ hồ sơ; test chơi trọn một lượt trên máy tính và điện thoại |

## Đấu Trường Nến Mù

Đấu 1v1 trên một biểu đồ ẩn danh. Bản đầu duyệt ngày 05/12/2026 (60 nến chạy mỗi giây một nến, Mua tất tay, Bán hết). Từ ngày 23/12/2026 đổi sang **luật lưới đỡ** (mockup duyệt cùng ngày, nhánh `improve/103-dau-truong-luoi-do`), giữ nguyên [Thách đấu bạn bè](#thách-đấu-bạn-bè) và [Giọt Sương](#giọt-sương). Đường dẫn `/tro-choi/dau-truong-nen-mu`. Luồng: **sảnh → 10 hiệp → tổng kết**.

### Luật lưới đỡ

Vì sao đổi: luật cũ thưởng phản xạ và không có khái niệm rủi ro. Luật mới bắt chọn mức cắt lỗ trước khi vào, và thưởng thói quen tốt kể cả khi thua, vì một trận 60 nến phần lớn vẫn là may rủi.

- 80 nến ngày: 20 nến hiện sẵn, rồi 10 hiệp, mỗi hiệp 6 nến. Đầu hiệp mỗi bên chọn một thẻ, hai thẻ cùng lật, nến mới chạy. Không giới hạn giờ.
- **Lưới** là mức cắt lỗ, đo bằng độ rung (ATR 14 nến). Lệnh khớp ở giá đóng cửa nến cuối trước hiệp.

| Đang | Thẻ | Mã | Nghĩa |
|---|---|---|---|
| Đứng ngoài | Đứng ngoài | `O` | Chờ hiệp sau |
| | Vào, lưới gần | `N` | Lưới cách giá 1,2 độ rung: mua nhiều, dễ ngã |
| | Vào, lưới xa | `F` | Lưới cách giá 2,5 độ rung: mua ít, khó ngã |
| Giữ cổ phiếu | Giữ lưới | `H` | Để yên |
| | Kéo lưới lên | `U` | Lưới lên cách giá 2 độ rung, không bao giờ hạ; nút khóa khi không cao hơn |
| | Bán hết | `X` | Về đứng ngoài |

- Khối lượng tính theo lưới để chạm lưới mất cỡ 2% vốn, chẵn lô 100, không quá tiền mặt. Nến có giá thấp nhất chạm lưới thì bán hết ở giá lưới, mở cửa đã thấp hơn thì bán ở giá mở cửa ("ngã"). Hết trận tất toán ở giá đóng cửa nến 80. Phí, thuế theo `config/paper.yaml`, tiền là số nguyên đồng.
- Lợi nhuận cao hơn thì thắng, chênh dưới 0,1 điểm % là hòa. Cả trận không vào sân thì không được thắng và không có đai.
- **Ba đai kỷ luật**, mất khi phạm lỗi ít nhất một lần: *Không bắt dao rơi* (vào khi giá ở nửa dưới biên 20 nến và nền giá đang dốc xuống), *Ngã thì nghỉ một hiệp* (vào lại ngay hiệp sau khi ngã), *Không bán non* (bán khi lãi từ 2,5 độ rung trở xuống).
- **Hạt Mầm**: thắng 8, hòa 4, mỗi đai 4, tối đa 20. Trận với bot do server chấm lại cả thắng thua, đai, Hạt Mầm từ 10 lựa chọn (`detail.picks`).

**Đối thủ và hệ thống** chạy ở server, chỉ nhận số đo của các nến đã hiện (`feats`), mỗi hiệp hai số ngẫu nhiên theo seed của kịch bản và bot (`tests/test_duel_net.py::test_khong_nhin_truoc`):

| Bên | Vào sân | Khi đang giữ |
|---|---|---|
| Tập sự (Dễ) | Lưới gần khi giá vừa tăng hơn 0,8 độ rung, vừa ngã, hoặc cảm tính (30%) | Lãi trên 2% thì bán (60%), không kéo lưới |
| Trader Kỷ Luật (Vừa) | Lưới xa khi giá ở một phần tư trên của biên 20 nến và khối lượng tăng | Có lãi là kéo lưới |
| Composite Man (Khó) | Lưới gần ở vùng thấp vắng người, hoặc ở đỉnh đông người | Kéo lưới khi lãi trên 1,5 độ rung, bán ở đỉnh vắng người |
| Hệ thống | Lưới gần khi giá ở nửa trên và nền giá dốc lên hơn 0,5 độ rung; không vào ở hiệp cuối | Để yên, chỉ kéo khi lãi trên 6 độ rung |

Kiểm trên 2.205 đoạn thật của 176 mã (23/12/2026, bản tính của mockup): lợi nhuận trung bình mỗi trận của hệ thống 0,82%, Composite Man 0,56%, Trader Kỷ Luật 0,48%, Tập sự -0,24%, chọn bừa 0,16%. Chọn bừa nhưng bỏ cả ba lỗi của đai thì hơn 0,46 ± 0,12 điểm %. Đây là phép đo để cân bằng trò chơi trên dữ liệu đã có, không phải kiểm chứng giao dịch theo `docs/h8-investigation.md`.

### Màn hình đấu trường

- **Sảnh** (`DuelLobby`): ba bước chơi bằng hình, chọn đối thủ (`radiogroup`, phím mũi tên), thẻ Thách đấu bạn bè. Trận kế tiếp được tải sẵn.
- **Trận** (`NetMatch`, `NetChart`): % hai bên, số hiệp, thanh kéo co; biểu đồ SVG tự vẽ, cửa sổ trượt 52 nến (điện thoại 34), nhân vật đứng trên lưới ở đúng mức giá, vạch "gần", "xa", "kéo tới đây" trước khi chọn; ba thẻ (phím 1, 2, 3). Bỏ trận thì không tính. Đang đấu phòng mà đóng tab thì trình duyệt hỏi trước.
- **Tổng kết** (`NetSummary`): kết quả của bạn, đối thủ, hệ thống; mã và khoảng ngày; ba đai (lỡ ở hiệp nào); biểu đồ cả trận với đường giữ của bạn và hệ thống; lưới 10 hiệp, bấm để đọc vì sao hệ thống chọn như vậy (mã lý do từ server, câu chữ ở `words.ts`).
- Giảm chuyển động: thẻ hiện ngắn hơn, nến chạy nhanh, không rung.

### Kịch bản đấu trường

`wyckoff/duel_bank.py` chạy engine (`config/v3.yaml`) trên từng mã trong `cache/`, cắt đoạn 80 phiên:

| Nhóm | Điều kiện |
|---|---|
| `spring`, `sos`, `utad` | Sự kiện engine xác nhận (`confirmed_idx`) ở `result.events` (SOS không nội bộ) rơi vào phiên chạy thứ 10–40 (độ lệch tất định theo mã, ngày) |
| `sow` | SOW được xác nhận ở `result.distribution`, cùng cách |
| `quiet` | 60 phiên chạy không có sự kiện nào được xác nhận |

Phiên đầu của hai đoạn cùng mã cách nhau ít nhất 40 phiên; mỗi nhóm tối đa 150 kịch bản, lấy rải đều. Kèm mã, khoảng ngày, tối đa 8 sự kiện được xác nhận trong đoạn (PS, SC, AR, ST, Spring, SOS, LPS, UTAD, BC, SOW, LPSY), pha ở phiên cuối, % giá 60 phiên chạy: chỉ hiện ở màn tổng kết.

```bash
python scripts/build_duel_bank.py --dry-run            # số kịch bản theo nhóm
python scripts/build_duel_bank.py                      # ghi <WYCKOFF_COURSE_SLIDES_DIR>/duel_bank.json
```

File nằm cạnh `replay_bank.json` (mặc định `data/course/`, không commit), `sync_course.py` đẩy lên server cùng slide; server đọc lại khi file đổi. Thử ngày 05/12/2026 trên 5 mã (HPG, FPT, VNM, SSI, MWG): 118 kịch bản (Spring 16, SOS 33, UTAD 14, SOW 25, không sự kiện 30).

**Kịch bản tổng hợp** (`make_synthetic`, dự phòng khi server chưa có file): 6 dạng tất định theo seed, giá bội số 50 đ: Tích lũy có Spring, Bứt phá SOS, Phân phối có UTAD, Xu hướng giảm, Đi ngang, Bẫy giảm (thủng hỗ trợ với khối lượng lớn rồi bật mạnh).

#### API

`POST /api/games/duel/round` (đã đăng nhập), thân `{"seen": [mã kịch bản đã chơi]}` (tối đa 3.000). Trả `{source, scenario, total, unseen}`: `source` là `real` hoặc `synthetic`; `scenario` gồm 80 nến, thông tin công bố, `bots` (10 lựa chọn của từng bot, dạng `"ONHU..."`), `system` (`picks`, `why`) và `rules` (`version: 2`, vốn, phí, thuế, số hiệp, khoảng cách lưới, mức thưởng). Một nửa số trận có sóng tăng từ 15% (`has_rally`), nửa còn lại không. Chọn nhóm ngẫu nhiên trong các nhóm còn kịch bản chưa chơi rồi chọn trong nhóm; chơi hết thì chơi lại. Chỉ đọc, không cần `confirm`.

| File | Vai trò |
|---|---|
| `wyckoff/duel_net.py` | Luật lưới đỡ: số đo, sổ tiền, đai, ba bot, hệ thống, `play`, `judge` |
| `wyckoff/duel.py` | `DuelRules` từ `PaperConfig`, kịch bản tổng hợp; `Book`, `score_orders` của luật cũ |
| `wyckoff/duel_bank.py`, `scripts/build_duel_bank.py` | Ngân hàng biểu đồ thật, `pick_one`, `DuelBank` (đọc lại file khi đổi, chưa có file thì kịch bản tổng hợp) |
| `wyckoff/web/game_routes.py` | `POST /api/games/duel/round`, route phòng thách đấu |
| `wyckoff/duel_rooms.py` | Phòng thách đấu: bảng `game_duels`, `game_duel_entries`, `DuelRoomStore`, tin cho bảng tin giải nhóm |
| `web/lib/games/duelNet.ts` | Bản chép luật để chạy nến, đối chiếu từng đồng với `web/lib/fixtures/duel-net.json` |
| `web/lib/games/duel.ts` | Kiểu dữ liệu, đối thủ, phòng, biểu đồ đã chơi (`localStorage`) |
| `web/components/games/duel/DuelGame.tsx` | Điều phối: tải sẵn, phòng, gửi kết quả |
| `web/components/games/duel/` `DuelLobby`, `NetMatch`, `NetChart`, `NetSummary`, `pictures`, `words` | Sảnh, trận, biểu đồ, tổng kết, hình vẽ, câu chữ |
| `web/components/games/duel/classic/`, `web/lib/games/duelClassic.ts` | Luật cũ, chỉ cho phòng tạo trước ngày đổi luật |
| `web/components/games/duel/DuelRoom.tsx` | Thẻ tạo phòng sau trận, sảnh phòng `?phong=`, bảng của phòng, ô nhập mã |
| `web/app/tro-choi/dau-truong-nen-mu/page.tsx` | Route |
| `tests/test_duel_net.py`, `web/lib/duelNet.test.mjs` | Lưới, đai, thưởng, không nhìn trước, bộ số đối chiếu (đổi luật thì chạy `python -m tests.test_duel_net`) |
| `tests/test_duel.py` | Sổ lệnh luật cũ, kịch bản, API |
| `tests/test_duel_rooms.py` | Chấm lại nhật ký lệnh, phòng, bóng ma, một lượt mỗi người, tạo trước chủ phòng đấu sau, hết hạn, giải nhóm, API |

### Thách đấu bạn bè

Giai đoạn 2, cùng nhánh, làm ngày 05/12/2026. Đấu **không đồng thời** trên đúng một biểu đồ, ai đấu trước cũng được. Tạo phòng theo hai cách:

- **Tạo trước ở sảnh chờ** (người dùng yêu cầu 05/12/2026: không cần đấu bot trước): thẻ Thách đấu bạn bè có nút **Tạo phòng thách đấu**, server chọn một biểu đồ chưa chơi (gửi kèm danh sách đã chơi như `round`), cấp mã rồi mở sảnh phòng. Chủ phòng gửi mã, đấu lượt của mình lúc nào cũng được trong 7 ngày.
- **Sau một trận với bot**: màn tổng kết có thẻ **Tạo phòng thách đấu**, lượt của chủ phòng là trận vừa chơi.

Bóng ma của người nhận là chủ phòng; chủ phòng chưa đấu thì người nhận đấu một mình (HUD ghi "… (chưa đấu)"), màn tổng kết ghi **Đã xong lượt của bạn**, không cộng Hạt Mầm. Chủ phòng đấu sau thì bóng ma là người đã đấu trước nhất; server điền kết quả cho mọi người đã đấu (luôn so với chủ phòng) và báo từng người.

**Luật nằm trong phòng** (`rules.version`): phòng tạo từ ngày 23/12/2026 theo luật lưới đỡ, `game_duel_entries.orders` lưu chuỗi 10 lựa chọn, đối thủ lật đúng lựa chọn của họ ở từng hiệp. Phòng cũ không có `version` vẫn đấu bằng Mua, Bán và chấm bằng `score_orders`, không cộng Hạt Mầm. Phòng mở 7 ngày nên 7 ngày sau khi deploy có thể xóa `classic/`, `duelClassic.ts` và nhánh luật cũ ở `duel_rooms.py` (phòng cũ khi đó chỉ còn bảng kết quả). Lời giải của hệ thống chỉ trả sau khi đã đấu; đấu xong thì mở lại được bằng nút Xem lại trận.

1. Tạo từ trận với bot: Trình duyệt gửi mã kịch bản và 10 lựa chọn (`picks`); server tìm lại kịch bản (`DuelBank.find`, ngân hàng hoặc tổng hợp), **chấm lại** bằng `wyckoff/duel_net.py::play` (đủ 10 lựa chọn, mỗi lựa chọn hợp với lúc đang giữ hay đứng ngoài) rồi lưu bản chụp 80 nến và luật vào phòng, cấp mã `DUEL-XXXXX` (5 ký tự, bỏ I, L, O, 0, 1). Kết quả do trình duyệt tự tính không được tin.
2. Bạn bè mở link `/tro-choi/dau-truong-nen-mu?phong=DUEL-XXXXX` hoặc nhập mã ở sảnh chờ. Sảnh phòng có tên chủ phòng (biệt danh giải đấu, chưa có thì "Nhà đầu tư"), luật, hạn nhận và bảng của phòng; người chưa đấu không thấy lợi nhuận của ai (`?` trên bảng) để không lộ mục tiêu.
3. **Nhận thách đấu** (chủ phòng: **Đấu lượt của bạn**): trận chạy như với bot, đối thủ là **bóng ma** lật lại lựa chọn của chủ phòng ở từng hiệp. Hết 10 hiệp thì gửi 10 lựa chọn, server chấm lại, so với chủ phòng (hòa khi chênh dưới 0,1 điểm %) và lưu; màn tổng kết hiện bảng của phòng thay cho nút Tái đấu.
4. Mỗi người (cả chủ phòng) đấu một phòng một lần; phòng nhận thách đấu 7 ngày (`OPEN_DAYS`), hết hạn vẫn xem được bảng. Mỗi người tạo tối đa 30 phòng một ngày (`DAILY_MAX`) và 20 lần một giờ (giới hạn tần suất của route). Hạt Mầm theo kết quả server chấm (`result.seeds`), không có Giọt Sương.

**Giải nhóm**: nút **Thách đấu 1v1** ở `/giai-dau/nhom/<mã>` (giải chưa bắt đầu hoặc đang chạy) mở trò chơi với `?giai=<mã>`; nút tạo phòng ở sảnh và thẻ sau trận đổi thành gửi tới giải (gửi `league` kèm `confirm: true`, người ngoài giải nhận 404). Thành viên khác nhận chuông `duel_challenge`; bảng tin giải có tin `duel:` khi mở phòng và mỗi lượt đấu xong. Chủ phòng nhận chuông `duel_result` mỗi lượt đấu (chưa đấu thì "tới lượt bạn đấu"); chủ phòng đấu sau thì người đã đấu nhận `duel_result` kết quả của mình ([thông báo](notifications.md#giải-nhóm)). Câu chữ chỉ có biệt danh, mã phòng, thắng / thua / hòa.

| Bảng | Cột |
|---|---|
| `game_duels` | `code` (duy nhất), `owner_key`, `league_id` (giải nhóm hoặc trống), `scenario` (JSON 80 nến và thông tin công bố, không lệnh bot), `rules` (JSON), `created`, `expires` |
| `game_duel_entries` | `duel_id`, `user_key`, `role` (`owner`, `guest`), `orders`, `fills` (JSON, tiền bằng đồng), `final_nav` (đồng), `roi_pct`, `outcome` (của người nhận so với chủ phòng), `created`; duy nhất theo (`duel_id`, `user_key`) |

| Route | Việc |
|---|---|
| `POST /api/games/duels` | Thân `{scenarioId, picks, league?, confirm?}` (từ trận với bot) hoặc `{seen, league?, confirm?}` (tạo trước, server chọn biểu đồ): tạo phòng, trả phòng như route xem; lệnh sai 422, giải không phải của mình 404, gắn giải thiếu `confirm` 400 |
| `GET /api/games/duels/{mã}` | Phòng: `scenario`, `rules`, `owner.played`, `ghost` (biệt danh, vai, lệnh của đối thủ; null khi chưa ai để đấu cùng), `entries` (biệt danh, vai, % lợi nhuận và tài sản cuối khi người xem đã đấu, kết quả so với chủ phòng), `played`, `open`, `league` |
| `POST /api/games/duels/{mã}/play` | Thân `{picks}` (phòng luật cũ: `{orders}`): một lượt đấu (cả chủ phòng chưa đấu), kèm `result` (kết quả so với bóng ma, null khi chưa có; % hai bên); đã đấu, hết hạn 409 |

## Dự Đoán Phiên Mai

Daily Market Pulse, trò điểm danh hằng ngày. Kế hoạch đầu duyệt ngày 05/12/2026 (phiếu 3 câu trắc nghiệm). Từ ngày 23/12/2026 đổi sang **luật gieo hạt** (mockup duyệt cùng ngày, nhánh `improve/103-phien-mai-gieo-hat`). Đường dẫn `/tro-choi/du-doan-phien-mai`, banner nhắc ở `/thi-truong`, trang Hôm nay nhắc trong Cần bạn xem và Học và luyện. Luồng: **sảnh → gieo hai luống → vườn ngủ → trời sáng** sau khi phiên được chấm, thêm **vườn tập** chơi được bất cứ lúc nào.

### Vì sao đổi luật

Phiếu cũ bắt chọn một đáp án cho mỗi câu nên đúng sai phần nhiều nhờ may, câu nhóm ngành gần như ngẫu nhiên, và phải chờ một ngày mới biết kết quả. Luật mới cho người chơi nói mình tin tới đâu, có lời giải của hệ thống để so và có vườn tập để thấy kết quả ngay.

### Luật gieo hạt

Hai luống, mỗi luống 10 hạt rải lên 5 ô (`config/pulse.yaml`, `wyckoff/pulse_garden.py`). Mốc tính theo % thay đổi so với phiên trước, làm tròn hai chữ số, đúng mốc thì thuộc ô bên trái:

| Luống | Ô | Mốc |
|---|---|---|
| VN-Index mai đi đâu? | Rơi mạnh, Rơi, Quanh đây, Tăng, Tăng mạnh | -1,2; -0,4; 0,4; 1,2 (`index_edges_pct`) |
| Chợ mai đông hay vắng? (khối lượng khớp HOSE) | Vắng hẳn, Vắng bớt, Như nay, Đông lên, Đông hẳn | -25; -10; 10; 25 (`volume_edges_pct`) |

Ô trúng có 0 tới 10 hạt thì hái được 0, 3, 6, 8, 10, 11, 12, 13, 14, 15, 15 Hạt Mầm (`yields`): trồng dày thì chen nhau, hạt sau không hơn hạt trước. Tối đa 30 mỗi phiên, trượt thì 0, không trừ.

**Hệ thống gieo thế nào.** Lấy 150 phiên cũ giống phiên vừa đóng cửa nhất: luống chỉ số theo độ rung (trung bình mũ của |% thay đổi|, span 10), luống khối lượng theo khối lượng so với trung bình 20 phiên. Đếm hôm sau rơi vào ô nào, rồi đặt từng hạt vào ô có phần hái thêm trung bình lớn nhất. Chỉ dùng nến trước phiên được đoán (`test_he_thong_khong_nhin_truoc`). Cách gieo cho phiên đang mở **không có trong phản hồi API**, chỉ mở sau 08:45.

Mô phỏng trên 600 phiên VN-Index tới 23/12/2026: hệ thống trung bình 14,3 Hạt Mầm mỗi phiên, rải đều 12, gieo bừa 10,9, dồn cả vào một ô 10,5. Hướng tăng giảm gần như không đoán được; độ rung và khối lượng đoán được phần nào.

**Vườn tập:** 3 phiên thật trong 700 phiên gần nhất (bỏ 12 phiên cuối), giấu ngày tới khi trời sáng, chấm ở trình duyệt, không cộng Hạt Mầm.

**Phiếu 3 câu cũ** (`plots` trống) vẫn được chấm theo luật cũ (`index_flat_points`, `volume_band_pct`, `sectors`, `rewards`); gieo lại trước giờ chốt sổ thì phiếu mới thay phiếu cũ.

### Cửa sổ phiếu

Giờ Việt Nam, ngày nghỉ theo `config/holidays.yaml` (`wyckoff/paper/calendar.py`):

- Phiếu của phiên T mở lúc 15:00 (`open_at`) của phiên giao dịch liền trước T và chốt sổ lúc **08:45** (`lock_at`) sáng phiên T. Thứ Bảy, Chủ nhật, ngày nghỉ thì phiên kế tiếp là ngày giao dịch đầu tiên sau đó (ví dụ tối thứ Sáu đếm ngược tới 08:45 thứ Hai).
- Từ 08:45 tới 15:00 của một phiên không có phiếu mở: phiếu phiên đó đã khóa, phiếu phiên sau chưa mở. Sảnh hiện đồng hồ tới giờ mở.
- Trong cửa sổ mở, người chơi dời hạt bao nhiêu lần cũng được; quá 08:45 thì server trả 409. Đồng hồ đếm ngược theo giờ server (`now` trong phản hồi).

### Chấm và Hạt Mầm

Sớm nhất 15:15 (`results_at`), khi `cache/` đã có nến VN-Index của phiên T: `PulseStore.settle` ghi số đo và ô trúng vào `pulse_results`, Hạt Mầm hái được vào từng phiếu, một dòng vào sổ `game_seeds` (`ref = pulse:<ngày>`, duy nhất theo người dùng nên chấm lại không cộng hai lần) và chuông `pulse_result` (nhóm Giải đấu). Server tự chấm khi có người mở trang hoặc banner sau giờ đó; lịch trên VM chấm cho mọi người ([bên dưới](#lịch-chấm)).

`game_seeds` là sổ Hạt Mầm chung ở server, chỉ thêm dòng (`source`: `pulse`, `pulse_sim`). Từ ngày 06/12/2026 mọi trò ghi vào sổ này ([Sảnh Gieo Hạt](#sảnh-gieo-hạt)): `welcome`, `quest`, `store` (số âm), `replay`, `redflag`, `duel`, `cycle`.

**Tỷ lệ cả vườn** là phần hạt của mọi người ở từng ô trong phiên đang mở, chỉ hiện sau khi đã gieo và từ 20 phiếu (`crowd_min_votes`). **Tiên Tri Tuần**: Hạt Mầm trung bình mỗi phiên trong tuần (thứ Hai – Chủ nhật, tuần này chưa chấm phiên nào thì lấy tuần trước), cần ít nhất 3 phiên đã chấm (`board_min_sessions`, ít hơn nếu tuần mới có ít phiên), Top 5 (`board_size`), người xem ngoài Top 5 thì thêm dòng của mình. Bảng xếp hạng theo trò ở Sảnh Gieo Hạt xếp theo tổng Hạt Mầm đã hái. Tên là biệt danh giải đấu (#86), chưa đặt thì "Người chơi ẩn danh"; không có email, tên đăng nhập.

### Máy phát triển

`WYCKOFF_PULSE_DEV=1` (chỉ máy phát triển): nút **[Test] Giả lập trời sáng** cho bướm đậu ngẫu nhiên, cộng Hạt Mầm với `source = 'pulse_sim'`, không ghi `pulse_results`, không đổi phiếu thật, không vào bảng xếp hạng. Tỷ lệ cả vườn và bảng tuần dùng số liệu mẫu (`SAMPLE_CROWD`, `SAMPLE_BOARD`) khi chưa có dữ liệu thật, luôn ghi rõ là mẫu. Tắt cờ thì route `/simulate` trả 404 và không có số liệu mẫu.

### Giao diện

- **Sảnh** (`PulseLobby`): ba bước chơi, nút Gieo cho phiên mai, Dạo vườn tập, đồng hồ. Bên dưới là phiếu phiên trước, Tiên Tri Tuần, 5 phiên gần nhất.
- **Bàn gieo** (`SowBoard`, `GardenBed`): mỗi luống có dải 20 phiên gần nhất (cột chỉ số tô màu theo ô, cột khối lượng có đường trung bình), bấm ô để thêm hạt, nút trừ để bớt, số trên ô là phần hái được nếu trúng. Điện thoại xếp dọc, nút chính dính đáy. Dải chưa có phiên vừa đóng cửa (trước khi đồng bộ giá) thì ghi rõ.
- **Vườn ngủ** (`SleepingGarden`): phiếu đã gieo, Dời hạt tới 08:45; sau đó hiện cách gieo của hệ thống ("máy").
- **Trời sáng** (`RevealBoard`): bướm bay qua vài ô rồi đậu ô trúng, hoa nở; phần hái được so với hệ thống và hai câu tần suất. Tự mở một lần cho mỗi phiên vừa chấm (`mamola.pulse.seen` ở localStorage). Giảm chuyển động thì hiện ngay.
- **Banner** `PulseBanner` ở Thị trường (trang Hôm nay có cột riêng trong Học và luyện): chưa gieo thì đếm ngược, đã gieo thì ngày, vừa chấm thì số Hạt Mầm. Phiên chơi thử (#88) không thấy (API trả 401).

### Lịch chấm

`scripts/pulse_settle.py` (`--dry-run` chỉ in phiên sẽ chấm và ô trúng) chạy trong container api bằng `deploy/wyckoff-pulse.service`, `deploy/wyckoff-pulse.timer` lúc 17:05 thứ Hai – thứ Sáu:

```bash
sudo cp deploy/wyckoff-pulse.service deploy/wyckoff-pulse.timer /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now wyckoff-pulse.timer
```

### API

| Route | Việc |
|---|---|
| `GET /api/games/pulse` | Màn hình chơi: `session` (phiên, giờ mở, chốt sổ, có kết quả, `open` / `waiting`), `beds`, `yields`, `strip`, `mine`, `crowd`, `streak`, `seeds`, `last` (phiếu gần nhất đã khóa, `round` kèm cách gieo của hệ thống và ô trúng khi đã chấm), `history`, `board`, `dev` |
| `GET /api/games/pulse/summary` | Banner: phiên, trạng thái, đã gieo chưa, chuỗi, phiếu gần nhất |
| `GET /api/games/pulse/practice` | Vườn tập: 3 phiên thật đã qua, kèm kết quả và cách gieo của hệ thống |
| `POST /api/games/pulse/vote` | Thân `{plots: [[5 số], [5 số]]}`, mỗi luống đúng 10 hạt: gieo hoặc dời hạt; sai 422, ngoài cửa sổ 409 |
| `POST /api/games/pulse/simulate` | Chỉ khi `WYCKOFF_PULSE_DEV=1` (không thì 404): giả lập đóng cửa và trả thưởng |

| Bảng | Cột |
|---|---|
| `pulse_votes` | `user_key`, `day`, `plots` (JSON hai luống), `index_pick`, `sector_pick`, `volume_pick` (chỉ phiếu cũ), `created`, `updated`, `correct`, `seeds`, `resolved_at`; duy nhất theo (`user_key`, `day`) |
| `pulse_results` | `day` (khóa), `data` (JSON số đo, `win` là ô trúng), `created` |
| `game_seeds` | `user_key`, `source`, `ref`, `amount`, `created`; duy nhất theo (`user_key`, `ref`) |

### File

| File | Vai trò |
|---|---|
| `config/pulse.yaml` | Mốc giờ, mốc chia ô, phần hái; ngưỡng của phiếu cũ |
| `wyckoff/pulse_garden.py` | Luật gieo hạt: chia ô, phần hái, dải lịch sử, cách gieo của hệ thống, vườn tập |
| `wyckoff/pulse.py` | Cửa sổ phiếu, số đo từ `cache/`, chấm, sổ Hạt Mầm, cộng đồng, bảng tuần, giả lập |
| `wyckoff/web/pulse_routes.py` | Route `/api/games/pulse*` |
| `scripts/pulse_settle.py`, `deploy/wyckoff-pulse.*` | Chấm sau phiên theo lịch |
| `web/lib/games/pulse.ts` | Kiểu dữ liệu, đếm hạt, danh hiệu, đánh dấu đã xem kết quả (test: `web/lib/pulse.test.mjs`) |
| `web/components/games/pulse/` | `PulseGame` (điều phối), `PulseLobby`, `SowBoard`, `GardenBed`, `HistoryStrip`, `GardenArt` (mầm, hoa, bướm), `RevealBoard`, `PulseTicket` (vườn ngủ, phiếu phiên trước), `PracticeWalk` (vườn tập), `GardenHud`, `PulseSide`, `PulseBanner` |
| `web/app/tro-choi/du-doan-phien-mai/page.tsx` | Route |
| `tests/test_pulse.py` | Cửa sổ phiếu (cuối tuần, ngày nghỉ, 08:45), mốc chia ô, số hạt, chấm lại không cộng hai lần, phiếu cũ, hệ thống không nhìn trước, chuỗi, tách người dùng, tỷ lệ cộng đồng, bảng tuần, giả lập chỉ ở máy phát triển, API |

## Vòng Quay Khủng Hoảng

Market Cycle Survivor. Kế hoạch duyệt ngày 06/12/2026; **luật bản 2** và giao diện vòng quay duyệt theo mockup ngày 23/12/2026, nhánh `improve/103-vong-quay-luat-moi`. Đường dẫn `/tro-choi/vong-quay-khung-hoang`. Người chơi giữ quỹ 1.000.000.000 đ qua 8 quý của một chu kỳ kinh tế hư cấu. Luồng: **sảnh → (đọc tin, đoán pha, chia vốn → cú sốc nếu có → kim quay, kết quả) × 8 → tổng kết**.

### Vì sao đổi luật

Bản 1 hiện sẵn tên pha trên bản tin, mà pha quyết định luôn lớp tài sản thắng. Mô phỏng 4.000 ván: dồn 100% theo nhãn pha đạt Bậc Thầy mọi ván (lãi trung bình 154%), để 100% tiền mặt cả ván vẫn đạt Nhà Quản Lý Quỹ mọi ván.

### Luật

- **4 lớp tài sản:** Tăng trưởng; Phòng thủ (cộng cổ tức 1,5% mỗi quý); Vàng (vàng và trái phiếu Chính phủ); Tiền mặt (lãi tiết kiệm của quý = lãi suất năm / 4, không lỗ).
- **12 sự kiện** trong 5 pha theo thứ tự Phục hồi → Bùng nổ → Lạm phát → Khủng hoảng → Tạo đáy (`EVENTS` ở `wyckoff/cycle_game.py`). Mỗi ván bốc 8 sự kiện: ba pha 2 quý, hai pha 1 quý, không lặp.
- **Bản tin trước khi chốt** chỉ có tiêu đề, ba mức thấp / vừa / cao (lãi suất, giá cả, hưng phấn) và một manh mối. Không có tên pha, mã sự kiện, lợi suất.
- **Đoán pha:** chạm một pha trên vòng quay trước khi chốt, không bắt buộc. Số lần đoán đúng hiện ở tổng kết, chưa có thưởng.
- **Đi ngược kịch bản:** mỗi quý có xác suất 32% (`REVERSE_P`) đi ngược với pha: pha thuận lợi thì Tăng trưởng giảm, pha khó khăn thì hồi (`REVERSED`). **Manh mối** cho biết đi thuận hay ngược, đúng 80% số lần (`TIP_ACCURACY`).
- **Cú sốc giữa quý:** hai lần mỗi ván, một ở quý 2 hoặc 3, một ở quý 5 hoặc 6. Chốt tỷ trọng xong mới hiện, có 10 giây chọn Giảm rủi ro (bán nửa Tăng trưởng), Giữ nguyên, Mua thêm (chuyển tối đa 20% từ Tiền mặt). Cú sốc có thật thì Tăng trưởng mất thêm 14 điểm %, chỉ là tin đồn thì bật lại 12 điểm %. Tin có nguồn chính thức thường là thật, tin đồn thường không (đúng 85%). Giờ tính ở server: quá 10 giây cộng 3 giây độ trễ mạng thì coi là giữ nguyên, tải lại trang không được thêm giờ.
- **Lợi suất thật** = lợi suất cơ sở + tác động cú sốc + nhiễu (Tăng trưởng ±3, Phòng thủ ±1,5, Vàng ±2 điểm %, Tiền mặt không nhiễu). Server bốc cả ván lúc bắt đầu và giữ kín.
- **Tỷ trọng** bước 5%, tổng đúng 100% (server kiểm tra, sai thì 422); giao diện đổi mỗi lần 10%, Tiền mặt là phần còn lại.
- **Phí đổi tỷ trọng** 0,3% trên phần vốn chuyển lớp, gồm cả lần xử lý cú sốc; quý 1 không tính.
- **Tiền là số nguyên đồng** (`.claude/rules/money.md`), lãi lỗ và phí làm tròn tới đồng `ROUND_HALF_UP`. Max Drawdown đo trên NAV cuối mỗi quý, kể cả vốn ban đầu.
- **Mốc so sánh** là Chia đều 25% cân bằng lại mỗi quý trên cùng lợi suất, không tính phí. Không vẽ VN-Index vì sự kiện là hư cấu.

### Danh hiệu và Hạt Mầm

| Danh hiệu | Điều kiện | Hạt Mầm |
|---|---|---|
| Bậc Thầy Chu Kỳ | Hơn Chia đều từ 20 điểm %, sụt giảm không quá 7%, không quý nào chốt quá 60% vào một lớp | +25 |
| Nhà Quản Lý Quỹ Bản Lĩnh | Hơn Chia đều từ 8 điểm %, sụt giảm không quá 15% | +15 |
| Người Sống Sót Qua Bão | Không lỗ và không kém Chia đều quá 3 điểm % | +10 |
| Bài Học Quản Trị Rủi Ro | Còn lại | +5 |

Ngưỡng chọn theo mô phỏng 1.500 ván mỗi cách chơi (tỷ lệ % số ván):

| Cách chơi | Bậc Thầy | Quản Lý Quỹ | Sống Sót | Bài Học |
|---|---|---|---|---|
| Đọc manh mối, nghiêng vừa phải, xử lý cú sốc theo nguồn tin | 59 | 32 | 8 | 2 |
| Chỉ đoán đúng pha, nghiêng vừa phải | 32 | 37 | 21 | 10 |
| Đoán đúng pha, dồn 100% | 0 | 57 | 30 | 13 |
| Chia đều cả ván | 0 | 0 | 89 | 11 |
| 100% tiền mặt cả ván | 0 | 24 | 41 | 36 |
| Chọn ngẫu nhiên | 0 | 22 | 31 | 47 |

`test_can_bang_cach_choi` giữ các tính chất này; đổi `EVENTS`, `REVERSED`, cú sốc hay ngưỡng thì mô phỏng lại.

Giọt Sương: Người Sống Sót +1, Nhà Quản Lý Quỹ +2, Bậc Thầy +3, xem [Giọt Sương](#giọt-sương). Hạt Mầm ghi vào sổ chung `game_seeds` với `source = 'cycle'`, `ref = 'cycle:<mã ván>'` nên mỗi ván cộng một lần, tối đa 3 ván có thưởng mỗi ngày (giờ Việt Nam). Bắt đầu ván mới khi đang dở thì ván cũ bị bỏ, không thưởng.

**Ván của luật cũ** giữ nguyên trong database (`cycle_runs.rules = 1`, `game_plays.detail` không có `rules`) nhưng không chơi tiếp được, không vào kỷ lục và bảng xếp hạng vì không so được với luật mới (`arcade.COMPARABLE`).

### Giao diện

Màu chủ đề `game-cycle`, ít chữ và ít số (`web/components/games/cycle/`):

- **Sảnh** (`CycleLobby`): vòng quay minh họa, ba bước chơi, nút Bắt đầu chu kỳ (có ván dở thì Chơi tiếp và Ván mới), kỷ lục, lượt có thưởng; danh hiệu và luật tính bấm mới mở.
- **Thanh trạng thái** (`CycleHud`): 8 quý tô màu theo pha đã lộ, tổng tài sản, % tích lũy; trong lúc kim quay vẫn hiện số quý trước.
- **Vòng quay** (`CycleWheel`): 5 pha bấm được để đoán; chốt xong kim quay 1,7 giây tới pha thật, tâm vòng hiện lãi lỗ của quý; hạt số quanh vành là các quý đã qua. Giảm chuyển động thì hiện ngay.
- **Bản tin và kết quả** (`NewsPanel`): cùng một khung, cao tối thiểu bằng nhau để vòng quay không nhảy; kết quả có mức hơn kém Chia đều, tác động cú sốc, bảng chi tiết và bài học bấm mới mở.
- **Bàn chia vốn** (`FundTowers`): bốn cột mười vạch, nút + và −, ba mẫu Phòng thủ / Chia đều / Tấn công; chốt xong mỗi cột hiện lợi suất. Nút chốt dính đáy trên điện thoại.
- **Cú sốc** (`ShockDialog`): hộp thoại đếm ngược, ba lựa chọn; hết giờ tự gửi Giữ nguyên.
- **Tổng kết** (`CycleSummary`): danh hiệu, hơn kém Chia đều, sụt giảm, số lần đoán đúng, Hạt Mầm, Giọt Sương, biểu đồ (`NavChart`), từng quý bấm để xem lại; pháo giấy khi đạt từ Nhà Quản Lý Quỹ.

### API

| Route | Việc |
|---|---|
| `GET /api/games/cycle` | Sảnh: `seeds`, `rewards_left`, `daily_rewards`, `best_pct`, `active` (ván dở, kể cả cú sốc đang chờ), `rules` |
| `POST /api/games/cycle/start` | Ván mới (60 lần mỗi giờ), trả bản tin quý 1 |
| `POST /api/games/cycle/{id}/allocate` | Thân `{quarter, weights, guess?}`; trả `history`, `series`, bản tin quý sau, `finished` ở quý 8; quý có cú sốc thì trả `shock` (`title`, `seconds`, `left`), chưa có kết quả. Dữ liệu sai hoặc ván không có: 422; quý đã chốt: 409 |
| `POST /api/games/cycle/{id}/shock` | Thân `{quarter, choice: cut / hold / buy}`; trả như `allocate`. Không có cú sốc đang chờ: 409 |

### File

| File | Vai trò |
|---|---|
| `wyckoff/cycle_game.py` | Sự kiện, bốc ván, cú sốc, phí, tính quý bằng đồng (`play`), danh hiệu, bảng `cycle_runs` (`rules`, `pending`), `CycleStore` |
| `wyckoff/web/cycle_routes.py` | Route `/api/games/cycle*` |
| `web/lib/games/cycle.ts` | Kiểu dữ liệu, 4 lớp tài sản, 5 pha, mẫu tỷ trọng |
| `web/components/games/cycle/` | `CycleGame` (điều phối), `CycleLobby`, `CycleHud`, `CycleWheel`, `NewsPanel`, `FundTowers`, `ShockDialog`, `NavChart`, `CycleSummary` |
| `web/app/tro-choi/vong-quay-khung-hoang/page.tsx` | Route |
| `tests/test_cycle_game.py` | Bốc ván, tỷ lệ đi ngược và manh mối, phí, cú sốc và giờ server, không lộ đáp án, cân bằng cách chơi, danh hiệu, thưởng, ván luật cũ, API |

## Cân Định Giá: Đắt Hay Rẻ?

Valuation Scale, rèn đọc chỉ số định giá của khóa Phân tích cơ bản (P/E, P/B, ROE, chất lượng lợi nhuận). Bản đầu 06/12/2026; **luật tự tay cân** duyệt theo mockup ngày 23/12/2026, nhánh `improve/103-can-dinh-gia-tu-tay-can`. Đường dẫn `/tro-choi/can-dinh-gia`, chạy hết ở trình duyệt, chỉ gửi kết quả lượt lên ví chung. Luồng: **sảnh chờ → 5 khách → tổng kết**.

Vì sao đổi: ở bản đầu chiếc cân chỉ để ngắm, bốn chỉ số và ba dấu hiệu bày sẵn, tô sẵn màu, người chơi bấm một trong ba nút; chỉ có 8 tình huống nên nhanh thuộc.

### Luật

- Mỗi khách là một doanh nghiệp **hư cấu** với một câu tự giới thiệu, thường để lộ manh mối ("À, có bán một công ty con").
- **Sáu quả cân úp:** P/E, P/B, Tăng trưởng, ROE, Nợ vay, Tiền thật (ngân hàng thay hai quả cuối bằng Nợ xấu, Dự phòng). Mở quả nào, quả đó rơi xuống đĩa Giá trị hoặc Giá phải trả theo lực kéo `w` (−4 tới 4), ngang ngành thì không kéo; cân và kim nghiêng theo tổng.
- **Quả rỗng ruột** (`hollow`): số trông mạnh nhưng do khoản một lần hoặc chu kỳ. Cả lượt có **2 nhát búa** (`KNOCKS`): gõ trúng thì vỡ, các quả cùng nguyên nhân đang trên cân vỡ theo; gõ nhầm thì biết quả đó đặc ruột.
- **Chốt** Rẻ / Hợp lý / Đắt sau khi mở ít nhất 3 quả (`MIN_OPEN`). Không có đồng hồ: áp lực nằm ở việc mở thêm hay chốt.
- **Đáp án** (`truthOf`): đủ sáu quả, bỏ quả rỗng; tổng từ +3 là Rẻ, từ −3 là Đắt, ở giữa là Hợp lý (`LEAN`). Chốt xong các quả còn lại lần lượt lên cân, quả rỗng vỡ, kim dừng ở đáp án.
- **Hạt Mầm:** giữ 5 mầm, từ quả thứ tư mỗi quả mất một mầm; đúng thì mỗi mầm còn giữ được 2 Hạt Mầm (10, 8, 6, 4), sai thì 0; tiếp đủ 5 khách +10 (`COMPLETION_BONUS`), lượt tối đa 60.
- **Danh hiệu** theo số khách cân đúng: 0–2 Người mua theo P/E, 3–4 Nhà phân tích giá trị, 5 Bậc thầy định giá.
- Phím 1 Rẻ, 2 Hợp lý, 3 Đắt, Esc cất búa.

### Bộ doanh nghiệp

21 khách ở `web/lib/games/valuationCases.ts` (7 Rẻ, 6 Hợp lý, 8 Đắt; 9 khách có quả rỗng ruột). Mỗi lượt 5 khách, ưu tiên khách chưa gặp (`mamola.valuation.seen2`), luôn có 1–3 khách mang quả rỗng và ít nhất hai đáp án khác nhau (`goodRun`). Thêm khách thì thêm biểu tượng ở `CompanyIcon.tsx` và chạy `npm run test:unit` trong `web/`: test kiểm hướng kéo khớp với số so với ngành, tỷ lệ ba đáp án, câu chữ và độ cân bằng.

Độ cân bằng, trung bình trên mọi cách chọn quả của 21 khách:

| Cách chơi | Đúng | Hạt Mầm mỗi khách |
|---|---|---|
| Xem tiền, nợ, tăng trưởng trước, mở thêm khi kim sát ranh, búa luôn trúng | 100% | 7,7 |
| Mở 3 quả bất kỳ, búa luôn trúng | 74% | 7,4 |
| Mở 3 quả bất kỳ, không dùng búa | 57% | 5,7 |
| Mở cả 6 quả, búa luôn trúng | 100% | 4,0 |
| Mở cả 6 quả, không dùng búa | 71% | 2,9 |

Hạt Mầm cộng vào ví chung qua `POST /api/games/plays` (`game = "valuation"`, `PLAY_MAX` 60, `DAILY_PLAYS` 10); `detail.correct` dùng cho tiêu chí chứng nhận ([certificates.md](certificates.md)). Kỷ lục trên máy ở `mamola.valuation.best2`, tách khỏi điểm luật cũ; Bảng Vàng ở server vẫn tính chung vì mức tối đa không đổi. Bỏ nút Chơi lại bộ này vì đã biết đáp án.

### File

| File | Vai trò |
|---|---|
| `web/lib/games/valuationCases.ts` | 21 khách, luật cân, chọn lượt; không import để `node --test` chạy được |
| `web/lib/games/valuation.ts` | Nhãn, màu, cách hiện số, danh hiệu, kỷ lục |
| `web/lib/valuation.test.mjs` | Test luật, bộ khách, độ cân bằng |
| `web/components/games/valuation/ValuationGame.tsx` | Điều phối lượt, thẻ khách, thẻ kết quả, nút chốt |
| `web/components/games/valuation/BalanceScale.tsx` | Chiếc cân SVG nghiêng bằng lò xo, quả cân gõ được |
| `web/components/games/valuation/WeightShelf.tsx` | Kệ sáu quả cân, mầm đang giữ, búa |
| `web/components/games/valuation/ValuationLobby.tsx`, `ValuationSummary.tsx`, `CompanyIcon.tsx` | Sảnh, tổng kết, biểu tượng |
| `web/app/tro-choi/can-dinh-gia/page.tsx` | Trang |

## Thống Đốc Ngân Hàng

Cân Bằng Lãi Suất. Bản đầu duyệt ngày 08/12/2026; **luật độ trễ** duyệt theo mockup ngày 23/12/2026, nhánh `improve/103-thong-doc-do-tre`. Trang `/tro-choi/thong-doc`, chạy hết ở trình duyệt, chỉ gửi kết quả ván lên ví chung. Luồng: **sảnh chọn kịch bản → 6 quý → tổng kết**.

Vì sao đổi: ở bản đầu mỗi biến cố có đúng một đáp án, ba chỉ số luôn lệch cùng phía và vạch "sức ép biến cố" gần như chỉ sẵn nút cần bấm. Cái khó thật của chính sách tiền tệ (độ trễ, được bên này mất bên kia) không có trong trò.

### Luật

- **Ba người dân**, mỗi người một mức nguyên từ -4 tới 4: anh thợ (việc làm), chị bán rau (giá cả), chú tàu hàng (giá đô la). Yên ổn khi mức trong -1 tới 1. Không hiện số, chỉ có gương mặt và thước chín ô.
- **Mỗi quý:** người lệch từ 2 trở lên tự hồi 1 mức → lãi suất quý trước ngấm vào việc làm và giá cả → tin mới đẩy các mức (`shock`) → người chơi quyết định → chốt. Không có đồng hồ.
- **Cần lãi suất** 5 nấc, mỗi nấc 0,5 điểm %: tăng 1 nấc hạ giá đô la 1 mức **ngay**, hạ việc làm và giá cả 1 mức ở **quý sau**; hạ lãi suất thì ngược lại.
- **Đô la dự trữ:** bắt đầu 2, tối đa 5; mỗi quý bán 1 (giá đô la -1) hoặc mua 1 (+1).
- **Trấn an:** 2 lần mỗi nhiệm kỳ, mỗi quý một người, kéo người đó 1 mức về giữa.
- **Tin đồn quý sau** cho biết tin gì, đẩy ai theo hướng nào, không cho biết độ mạnh.
- **Mất ghế:** có người ở ±4 khi chốt quý thì nhiệm kỳ dừng.
- **Hạt Mầm:** quý cả ba cùng yên +5, đủ 6 quý +20 (tối đa 50). Danh hiệu: đủ 6 quý "Thống Đốc Bản Lĩnh", 4–5 "Phó Thống Đốc Vững Tay", ít hơn "Thống Đốc Tập Sự", mất ghế "Rời ghế sớm". Chơi lại ngay kịch bản lịch sử vừa chơi, kể cả qua sảnh, không cộng Hạt Mầm vì đã thấy tin và lời giải.

### Lựa chọn tối ưu của hệ thống

Thêm ngày 23/12/2026. Chốt quý xong, bàn thống đốc hiện lựa chọn của người chơi cạnh lựa chọn của hệ thống kèm lý do từng việc; tổng kết xem lại được từng quý, mở sẵn quý đầu tiên còn cách tốt hơn.

- `advise` (`governorEvents.ts`) duyệt hết mọi quyết định của các quý còn lại, **bắt đầu từ đúng tình hình người chơi đang có**. Xếp theo số quý yên giữ được, bằng nhau thì chọn cách ít lệch, ít việc, giữ lại lượt trấn an. Khoảng 10 ms mỗi quý.
- `best`, `yours`: số quý yên còn giữ được nếu theo hệ thống, và nếu đi nước của người chơi rồi chơi tối ưu. Bằng nhau thì ghi "tốt ngang nhau", không chê nước khác hệ thống.
- `reasonsOf` (`governor.ts`) tạo lý do theo luật cố định: bỏ riêng một việc rồi xem ai lệch hơn trong quý này hoặc sau tin quý sau. Không dùng LLM.
- Hệ thống biết trước các tin sau, người chơi chỉ có tin đồn; giao diện nói rõ điều này.

### Kịch bản

- **Thường:** 6 trong 12 tin hư cấu, ưu tiên tin chưa gặp (`mamola.governor.seen2`). `pickEvents` chỉ phát ván còn từ 3 đường giữ yên đủ 6 quý (`countWins` duyệt hết mọi quyết định).
- **2008** (Q4/2007 → Q1/2009) và **2022** (Q1/2022 → Q2/2023): 6 quý theo thứ tự lịch sử, chốt xong có dòng Chuyện thật (`fact`), tổng kết có diễn biến VN-Index (`outcome`). Mốc lãi suất 2022–2023 khớp `SBV_POLICY_DECISIONS`, GDP quý I/2023 khớp `GDP_HISTORY` ở `wyckoff/macro_sources.py`; số 2008 là số thường được dẫn. 2008 khó hơn hẳn: chỉ còn 3 trạng thái cuối giữ yên đủ 6 quý.
- Mức của ba người là mô phỏng thu nhỏ, không phải số thật. Không nêu mã, không khuyến nghị mua bán.

Độ cân bằng, số quý yên trung bình trên 6 ở chế độ Thường (`web/lib/governor.test.mjs` giữ các ngưỡng này):

| Cách chơi | Quý yên |
|---|---|
| Để nguyên lãi suất | khoảng 1,8 |
| Thấy nóng mới tăng, thấy nguội mới hạ | khoảng 1,3 |
| Tính quý này và hướng của tin đồn quý sau | khoảng 5,7 |

Hạt Mầm cộng vào ví chung qua `POST /api/games/plays` (`game = "governor"`, `PLAY_MAX` 50, `DAILY_PLAYS` 10; `detail.safe` là số quý yên). Kỷ lục trên máy ở `mamola.governor.best2`, tách khỏi điểm luật cũ; Bảng Vàng ở server vẫn tính chung vì mức tối đa không đổi.

### File

| File | Vai trò |
|---|---|
| `web/lib/games/governorEvents.ts` | Luật, 12 tin, 2 kịch bản, chọn ván giải được; không import để `node --test` chạy được |
| `web/lib/games/governor.ts` | Nhãn, câu kết quả, bài học, danh hiệu, thưởng, kỷ lục |
| `web/lib/governor.test.mjs` | Test luật, kịch bản, độ cân bằng (`npm run test:unit`) |
| `web/components/games/governor/GovernorGame.tsx` | Điều phối các quý, đô la dự trữ, trấn an, gửi kết quả lên ví |
| `web/components/games/governor/RateLever.tsx`, `PeopleRow.tsx`, `NewsCard.tsx` | Cần gạt lãi suất, ba người dân và thước, thẻ tin và kết quả quý |
| `web/components/games/governor/AdviceCard.tsx` | So lựa chọn của người chơi với hệ thống, lý do |
| `web/components/games/governor/Citizen.tsx`, `CityView.tsx` | Tranh người dân, thành phố (màu `--color-gov-*`) |
| `web/components/games/governor/GovernorLobby.tsx`, `GovernorSummary.tsx` | Sảnh, tổng kết |
| `web/app/tro-choi/thong-doc/page.tsx` | Trang |

## Tín Hiệu Vĩ Mô

Sóng Ngành Nào Lên? Bản đầu duyệt ngày 08/12/2026; **luật thuyền ngành** duyệt theo mockup ngày 23/12/2026, nhánh `improve/103-tin-hieu-thuyen-nganh`. Trang `/tro-choi/tin-hieu-vi-mo`, chạy hết ở trình duyệt, chỉ gửi kết quả ván lên ví chung. Kết quả từng chặng hiện ngay trên bàn chơi, không dùng popup chung.

Vì sao đổi: bản đầu có 8 bản tin, mỗi tin ứng với đúng một nhóm ngành và tiêu đề gần như nói luôn đáp án, nên chơi hai ván là thuộc; chuỗi truyền dẫn chỉ để đọc sau khi đã trả lời.

### Luật

- **Bốn thứ đổi giá:** lãi vay, đô la, dầu, đơn hàng. Tin không nói thẳng nó đẩy thứ nào, người chơi tự suy ra.
- **Tám thuyền ngành**, mỗi chặng có 6. Mỗi thuyền ghi rõ thứ nó **thu** và thứ nó **trả**, hai biểu tượng là nhiều. Thu thứ đang đắt lên thì nổi, trả thứ đang đắt lên thì chìm; nhiều tin cùng chặng thì cộng lại, có khi bù nhau.
- **Cắm 1 tới 3 cờ** đoán nổi hoặc chìm, rồi thả sóng: từng tin chạy một, mặt biển dâng hạ theo. Đúng hướng được Hạt Mầm bằng độ mạnh của thuyền; sai hướng hoặc thuyền đứng yên mất một trong 3 mạng. Hết mạng thì chuyến đi dừng, Hạt Mầm đã hái vẫn giữ.
- **Năm chặng** (`STAGES`): một tin; một tin đẩy hai thứ; một tin và một tin nhiễu; hai tin; hai tin và một tin nhiễu. Tin nhiễu (tin đồn không nguồn, báo cũ chia sẻ lại) không đẩy gì.
- **Thưởng:** về bến nguyên 3 mạng thêm 10, tối đa 45 mỗi ván. Danh hiệu: nguyên mạng và hái từ 85% "Thuyền Trưởng Vĩ Mô", từ 60% "Hoa Tiêu Vững Tay", ít hơn "Thủy Thủ Tập Sự", hết mạng "Đắm giữa dòng tin". Không có đồng hồ.
- **Hệ thống sẽ cắm gì:** sau mỗi chặng hiện ba thuyền chạy mạnh nhất (`bestFlags`) kèm lý do theo luật cố định (`reasonOf`), không dùng LLM.

Tin là hư cấu; quan hệ thu, trả giản lược để dạy cơ chế, không phải mô hình của từng doanh nghiệp. Không có mã cổ phiếu, không khuyến nghị mua bán.

Hạt Mầm trung bình mỗi ván (`web/lib/macroSignal.test.mjs` giữ các ngưỡng chính):

| Cách chơi | Hạt Mầm |
|---|---|
| Đọc đúng hết | khoảng 36 |
| Tin cả tin nhiễu | khoảng 26 |
| Mỗi chặng chỉ cắm một cờ | khoảng 21 |
| Bấm bừa | dưới 5, gần như luôn đắm |

Hạt Mầm cộng vào ví chung qua `POST /api/games/plays` (`game = "signal"`, `PLAY_MAX` 45, `DAILY_PLAYS` 10), điểm xếp hạng là Hạt Mầm của ván. **Ván của luật cũ** (điểm Combo tới hơn 1.000) giữ nguyên trong database nhưng không vào kỷ lục và Bảng Vàng: `detail.rules = 2` (`SIGNAL_RULES`, `COMPARABLE` ở `wyckoff/arcade.py`). Kỷ lục trên máy ở `mamola.signal.best2`, tin đã gặp ở `mamola.signal.seen2`.

### File

| File | Vai trò |
|---|---|
| `web/lib/games/macroSignalCases.ts` | Luật, đội thuyền, tin tức, chọn ván; không import để `node --test` chạy được |
| `web/lib/games/macroSignal.ts` | Kết quả ván, danh hiệu, thưởng, kỷ lục |
| `web/lib/macroSignal.test.mjs` | Test luật và độ cân bằng (`npm run test:unit`) |
| `web/components/games/signal/SignalGame.tsx` | Điều phối các chặng, thả sóng, gửi kết quả lên ví |
| `web/components/games/signal/SeaRow.tsx` | Mặt biển và thuyền, vẽ bằng requestAnimationFrame (màu `--color-sea-*`) |
| `web/components/games/signal/NewsStrip.tsx`, `BoatCell.tsx`, `StageResult.tsx`, `icons.tsx` | Tin, ô thuyền và nút cắm cờ, kết quả chặng, biểu tượng |
| `web/components/games/signal/SignalLobby.tsx`, `SignalSummary.tsx` | Sảnh, tổng kết |
| `web/app/tro-choi/tin-hieu-vi-mo/page.tsx` | Trang |

## Thử Thách Bản Lĩnh Vào Lệnh

Trang `/tro-choi/ban-linh-vao-lenh`, game id `order`. Bản đầu (09/12/2026) điền thẻ Đặt lệnh rồi chấm 4 trụ cột. Từ 23/12/2026 dùng **luật bản 2, cầu thang giá** (mockup duyệt cùng ngày): bản đầu chỉ có 6 tình huống, luận điểm đúng luôn là câu đầu tiên, và lệnh LO khoảng 35% ở giá tham chiếu hoặc giá dự kiến đạt từ 85 điểm ở cả 6 tình huống.

**Luật:** mỗi bậc thang là một mức giá. Mỗi phiên mua hoặc bán đủ 8 thùng trong 3 hay 4 nhịp; mỗi nhịp chọn một bậc:

- **LO** ở bậc có hàng đối ứng: khớp ngay từ bậc đầu tới bậc đã chọn, phần còn lại đứng chờ ở bậc đó. LO ở bậc chưa có hàng: đứng chờ, giá đi tới thì khớp vài thùng (vừa chạm bậc thì một nửa).
- **MP**: khớp hết ngay, quét từng bậc nên càng nhiều thùng giá càng xấu.
- **Chuông reo** còn hàng thì khớp ở giá chung ATC, còn nhiều thì giá xấu; riêng Chuông đòi nợ bị bán giải chấp, xấu thêm 4 bậc.

Hàng người hai phía cho biết giá dễ đi hướng nào (có ngoại lệ). Ba phiên của ván (`MISSIONS`): **Chợ đông** (mua, mỗi bậc 2–3 thùng, 4 nhịp), **Chợ vắng** (bán, mỗi bậc 1–2 thùng, 4 nhịp), **Chuông đòi nợ** (bán, 3 nhịp, giá dễ đi ngược hơn). Phím: mũi tên trái, phải đổi bậc, Enter đặt LO, M là MP.

**Hệ thống** chơi cùng phiên bằng quy tắc cố định (`system_pick`), chỉ đọc hàng người, hàng trên bậc và số nhịp còn lại: phía mình đông thì khớp bậc đầu; phía kia đông thì chờ 1–2 bậc; cân nhau thì đứng đầu hàng chờ, trừ khi còn nhiều hàng ít nhịp; nhịp cuối của Chuông đòi nợ thì bán hết. Hết phiên hiện các thùng của hai bên trên cùng trục giá, và ở từng nhịp hệ thống sẽ chọn gì trong đúng tình thế của người chơi, vì sao.

**Đạt phiên** khi giá bình quân vào vùng khéo (từ `GOOD_SCORE` = 60 điểm; mỗi bậc giá 20 điểm quanh giá giữa hai phía bình quân cả phiên) hoặc không thua hệ thống. Mô phỏng 1.500 phiên mỗi loại (`test_khong_co_cach_choi_luoi`): MP ngay đạt dưới 30%, chọn bừa dưới 50%; luôn lấy bậc đầu dưới 60% ở Chợ đông, dưới 65% ở Chợ vắng, cao hơn ở Chuông đòi nợ vì phiên này cần hành động sớm.

**Server giữ ván** (`order_runs`): bốc cả ba phiên lúc bắt đầu, chỉ gửi nhịp đang chơi (hàng trên bậc, số người), không gửi giá sẽ đi đâu. Mỗi nhịp gửi `POST /api/games/order/{id}/place` (`step` là số bậc so với bậc đầu tiên có hàng, bỏ trống là MP); server khớp, trả kết quả nhịp và nhịp sau; gửi lại nhịp đã đặt thì 409. Rời trang thì ván được giữ, sảnh có nút Chơi tiếp.

**Thưởng:** phiên đạt +30 Hạt Mầm và +1 Giọt Sương, chưa đạt +10 Hạt Mầm; tối đa `DAILY_REWARDS` = 10 ván có Hạt Mầm mỗi ngày, Giọt Sương theo trần ngày chung. Ghi trong giao dịch của nhịp cuối, `POST /api/games/plays` không còn nhận `order`. Điểm của ván (Bảng Vàng, kỷ lục) là trung bình điểm ba phiên; lượt của luật bản 1 không tính (`ORDER_RULES` trong `arcade.COMPARABLE`). Thắng khi đạt từ 2 phiên.

Trò chơi không còn dạy lệnh ATO, tính Margin và luận điểm vào lệnh; đòn bẩy chỉ còn ở Chuông đòi nợ.

### File

| File | Vai trò |
|---|---|
| `wyckoff/order_drill.py` | Bốc phiên, khớp từng nhịp, hệ thống, chấm, lời giải thích, `OrderStore`, migration `order` |
| `wyckoff/web/order_routes.py` | `/api/games/order`, `/start`, `/{id}/place` |
| `web/lib/games/order.ts` | Kiểu, xem trước lệnh, câu chữ (test `web/lib/order.test.mjs`) |
| `web/components/games/order/OrderGame.tsx` | Điều phối: sảnh, nhịp, diễn lại kết quả, phím tắt |
| `web/components/games/order/StairStage.tsx` | Cầu thang giá |
| `web/components/games/order/OrderResults.tsx` | Kết quả phiên, tổng kết, so với hệ thống, xem lại từng nhịp |
| `web/components/games/order/OrderLobby.tsx`, `art.tsx` | Sảnh, hình vẽ, nút |
| `web/app/tro-choi/ban-linh-vao-lenh/page.tsx` | Trang |
| `tests/test_order_drill.py`, `tests_ui/test_order_ui.py` | Khớp, không nhìn trước, cân bằng, thưởng, API; chơi trọn một ván trên trình duyệt |

## Thám tử Composite Man

Trang `/tro-choi/tham-tu-composite-man`, game id `composite`. Mockup chơi được duyệt ngày 26/12/2026, nhánh `feat/103-tham-tu-composite-man`. Chạy hết ở trình duyệt, chỉ gửi kết quả ván lên ví chung. Biểu đồ là mô phỏng, không phải mã thật.

Khác kế hoạch đầu (đối chiếu engine trên biểu đồ thật như bài tập đánh dấu ở `wyckoff/exercises.py`): biểu đồ được **dựng quanh đáp án**, nên đáp án biết trước, đúng định nghĩa trong [event-definitions.md](event-definitions.md) và không đổi khi engine đổi. Mỗi hạt giống cho một biểu đồ khác, chơi lại không thuộc lòng được.

### Luật

- **Năm vụ mỗi ván**, lấy từ 8 kịch bản, từ dễ tới khó. Mỗi vụ lần theo SC, AR, ST, Spring đúng thứ tự.
- **Nến chạy dần** (95 ms một nến) tới lúc dấu đủ xác nhận rồi mới hỏi, nên không lộ phần sau. Mỗi bước có ba nến tình nghi: bấm thẻ, chạm nến trên biểu đồ hoặc phím `1`, `2`, `3`.
- **Bước Spring** luôn có lựa chọn 3 là "Chưa có Spring". Mỗi ván có một hoặc hai vụ không có Spring (CM-06 thủng thật, CM-07 đáy cao dần).
- **45 giây mỗi vụ**, chỉ trừ lúc đang chọn: đứng lại khi nến chạy, khi đọc lời giải, khi tab bị ẩn và khi hộp Góp ý đang mở. Hết giờ thì các bước còn lại tính lỡ, hiện cả biểu đồ và đáp án.
- **Chọn sai** vẫn đi tiếp: lời giải nói vì sao nến đã chọn chưa đạt, vì sao đáp án đạt, số lấy từ chính các nến đã hiện (`reasonOf`), không dùng LLM.
- **Thưởng:** mỗi dấu đúng 2 Hạt Mầm, đủ bốn dấu của một vụ thêm 2, tối đa 50 mỗi ván. Không có Giọt Sương.
- **Danh hiệu** theo số dấu đúng trên 20: từ 19 "Cái bóng của Composite Man", từ 14 "Thám tử phòng nến", từ 8 "Tập sự theo dấu", ít hơn "Người qua đường". Ván thắng tính từ 14 dấu.

| Mã | Kịch bản | Bài học |
|---|---|---|
| CM-01 | Bến Sông Vắng | SC là lúc bán tháo dồn dập rồi giá ngừng giảm |
| CM-02 | Tiếng Nổ Đến Sớm | Khối lượng lớn nhất chưa chắc là SC |
| CM-03 | Nhịp Hồi Giả | AR là nơi nhịp hồi mạnh đầu tiên dừng lại |
| CM-04 | Lần Gõ Cửa Ồn Ào | Về đáy SC mà khối lượng còn lớn thì chưa phải ST đạt |
| CM-05 | Vết Trầy Dưới Đáy | ST xuyên nhẹ đáy SC, chưa phải Spring |
| CM-06 | Sàn Nhà Sập | Thủng hỗ trợ mà không lấy lại là thủng thật |
| CM-07 | Kẻ Không Quay Lại | Tích lũy không bắt buộc có Spring |
| CM-08 | Cú Rũ Ầm Ĩ | Spring khối lượng lớn vẫn hợp lệ, càng cần chờ Test |

Đo trên 1.600 biểu đồ (`web/lib/composite.test.mjs` giữ ngưỡng): chọn nến biên độ rộng nhất hoặc khối lượng lớn nhất ở bước SC chỉ đúng dưới 70%. AR luôn là đỉnh cao nhất trong ba nến vì đó chính là định nghĩa.

Hạt Mầm cộng qua `POST /api/games/plays` (`game = "composite"`, `PLAY_MAX` 50, `DAILY_PLAYS` 10), điểm xếp hạng là Hạt Mầm của ván; `detail` có `rules` (1), `hits` và mã, hạt giống từng vụ. Kỷ lục trên máy lưu ở khóa `paper2pro.composite.best`.

### File

| File | Vai trò |
|---|---|
| `web/lib/games/compositeCases.ts` | 8 kịch bản, bộ sinh biểu đồ, lời giải, luật chấm, danh hiệu; không import để `node --test` chạy được |
| `web/lib/games/composite.ts` | Câu hỏi từng bước, lời khuyên, kỷ lục trên máy |
| `web/lib/composite.test.mjs` | Test bộ sinh (định nghĩa, biên độ 7%, mẹo chọn bừa) và luật (`npm run test:unit`) |
| `web/components/games/composite/CompositeGame.tsx` | Điều phối ván, phím tắt, gửi kết quả lên ví |
| `web/components/games/composite/CaseChart.tsx` | Biểu đồ nến SVG, dấu giày, nến tình nghi, hỗ trợ và kháng cự |
| `web/components/games/composite/CaseClock.tsx`, `SuspectCards.tsx`, `CaseVerdict.tsx` | Đồng hồ, ba thẻ nến phóng to, lời giải |
| `web/components/games/composite/CompositeLobby.tsx`, `CompositeSummary.tsx`, `art.tsx` | Mở đầu, tổng kết và xem lại năm vụ, tranh (màu `--color-trail-*`) |
| `web/app/tro-choi/tham-tu-composite-man/page.tsx` | Trang |
| `tests_ui/test_composite_ui.py` | Chơi trọn một ván trên máy tính và điện thoại, hết giờ |

## La Bàn Dòng Tiền

Money Flow Compass. Trang `/tro-choi/la-ban-dong-tien`, game id `compass`. Mockup chơi được duyệt ngày 26/12/2026 (dải tranh bốn pha chọn bản "Mỏng còn nửa"), nhánh `feat/103-la-ban-dong-tien`. Người chơi đọc tin rồi đặt 10 đồng xu lên 6 nhóm tài sản qua 4 pha của một chu kỳ kinh tế hư cấu. Luồng: **sảnh → (đọc tin, đặt xu, chốt, kim quay, điểm của pha) × 4 → tổng kết**, khoảng 3 phút.

### Luật

- **6 nhóm:** Chứng khoán (gồm ngân hàng), Nhà đất, Vật liệu, Bán lẻ, Điện nước, Tiền và vàng. Mỗi xu là 10% vốn, tối đa 5 xu một nhóm, đủ 10 xu mới chốt được. Sang pha mới xu vẫn nằm ở chỗ cũ, muốn đổi thì lấy về rồi đặt lại.
- **4 pha cố định thứ tự:** Phục hồi → Tăng trưởng → Tạo đỉnh → Suy thoái. Tên pha, hai nhóm pha đó thường đẩy và hai tin nền hiện sẵn, giống nhau ở mọi ván.
- **Tin nóng** (`HOTS`, 32 tin, mỗi pha 8) mới quyết định hai nhóm tiền chảy về, nên thuộc lòng "pha nào nhóm nấy" không đủ. Mỗi tin có tiêu đề, một câu mô tả và bài học hiện sau khi chốt. Tin của 3 ván gần nhất không bốc lại.
- **Lợi suất** = lợi suất nền của pha + sức đẩy của tin nóng + nhiễu ±1,0 điểm %. Khoảng cách giữa nhóm thứ hai và thứ ba luôn hơn hai lần nhiễu nên nhiễu không đổi được đáp án.
- **Chỉ số chung** mô phỏng: Chứng khoán 40%, Nhà đất 20%, Vật liệu 15%, Bán lẻ 15%, Điện nước 10%, không có Tiền và vàng. Không dùng VN-Index vì tin là hư cấu.
- **Server giữ ván** (`compass_runs`): bốc cả bốn pha lúc bắt đầu; lợi suất, nhóm dẫn dắt, bài học chỉ trả về sau khi chốt. Tải lại trang thì chơi tiếp đúng pha đang dở; bắt đầu ván mới thì ván dở bị bỏ, không thưởng.

### Chấm điểm, danh hiệu, thưởng

Mỗi pha tối đa 100 điểm (`judge`, tính bằng số nguyên):

| Phần | Điểm | Cách tính |
|---|---|---|
| Hơn chỉ số chung | 50 | Phần quỹ đi được từ chỉ số chung tới mức trung bình của hai nhóm mạnh nhất; thua chỉ số chung thì 0 |
| Đúng nơi tiền tới | 30 | 3 điểm mỗi xu nằm ở hai nhóm mạnh nhất |
| Giữ vốn | 20 | Trừ 4 điểm mỗi xu nằm ở nhóm giảm từ 10% trở lên |

Điểm ván là trung bình bốn pha, cũng là số **Hạt Mầm** (tối đa 100, tối đa 3 ván có thưởng mỗi ngày theo giờ Việt Nam). Là Thử thách Thực chiến nên có [Giọt Sương](#giọt-sương):

| Danh hiệu | Từ điểm | Giọt Sương |
|---|---|---|
| Bậc Thầy Luân Chuyển | 85 | 3 |
| Người Dẫn Dòng | 75 | 2 |
| Người Theo Kịp Dòng | 65 | 1 |
| Người Lỡ Dòng | 0 | 0 |

Đo cân bằng (3.000 ván mô phỏng mỗi cách chơi, 26/12/2026):

| Cách chơi | Điểm trung bình | Đạt 65 / 75 / 85 (% số ván) |
|---|---|---|
| Đặt 5 và 5 xu đúng hai nhóm dẫn dắt | 100 | 100 / 100 / 100 |
| Nhóm được tin nóng đẩy, cùng một nhóm pha thường đẩy | 85 | 96 / 84 / 52 |
| Chỉ thuộc lòng hai nhóm của pha | 62 | 42 / 19 / 3 |
| Dồn vào Tiền và vàng, Điện nước cả ván | 48 | |
| Bấm bừa | 31 | |
| Chia đều | 27 | |

### Giao diện

Màu chủ đề `game-compass`, mặt la bàn sơn mài dùng token `--color-compass-*`, tranh dùng `--color-art-*` như Sảnh:

- **Mặt la bàn** (`Compass`): trống đồng ở giữa, sáu đĩa quanh vành, mỗi đĩa có nút + và −, chồng xu và %. Chốt xong kim quay 1,5 giây về nhóm mạnh nhất, xu chảy từ hai nhóm yếu sang hai nhóm mạnh. Vị trí tính bằng % khung (container query); chiều cao khung phải đặt rõ, để tự động thì cỡ mặt trống tính ra 0.
- **Dải bốn pha** (`PhaseStrip`): tranh triền ruộng từ bình minh tới đêm mưa, cao 58px (máy tính), 44px (máy tính bảng), 35px (điện thoại); người chơi đi bộ sang pha kế, pha đã xong có con dấu điểm.
- **Cột tin và kết quả** (`Briefing`): tin nóng, hai tin nền; chốt xong là điểm của pha, quỹ so với chỉ số chung, ba thanh điểm và bài học. Nút chốt dính đáy trên điện thoại.
- **Phím tắt:** 1 tới 6 đặt xu, Shift + số lấy lại, Enter để chốt và sang pha.
- Giảm chuyển động: kim, người đi bộ về chỗ ngay, không có xu chảy.

### API

| Route | Việc |
|---|---|
| `GET /api/games/compass` | Sảnh: `rewards_left`, `daily_rewards`, `best`, `active` (ván dở), `titles` |
| `POST /api/games/compass/start` | Ván mới, trả tin pha 1 |
| `POST /api/games/compass/{id}/place` | Thân `{round, coins}` (`round` 1 tới 4, `coins` là số xu từng nhóm); trả `history`, tin pha sau, `finished` ở pha 4, `dew`, `dew_note`, `bonus`. Dữ liệu sai hoặc ván không có: 422; pha đã chốt: 409 |

### File

| File | Vai trò |
|---|---|
| `wyckoff/compass_game.py` | Pha, tin nóng, bốc ván, chấm điểm, danh hiệu, bảng `compass_runs`, `CompassStore` |
| `wyckoff/web/compass_routes.py` | Route `/api/games/compass*` |
| `web/lib/games/compass.ts`, `web/lib/compass.test.mjs` | Kiểu dữ liệu, nhóm, đặt xu, phím tắt, đường triền ruộng; test (`npm run test:unit`) |
| `web/components/games/compass/` | `CompassGame` (điều phối), `CompassLobby`, `Compass`, `PhaseStrip`, `Briefing`, `CompassSummary`, `art.ts` (tranh), `styles.ts` |
| `web/app/tro-choi/la-ban-dong-tien/page.tsx` | Trang |
| `tests/test_compass_game.py` | Bốc ván, khoảng cách nhóm, chấm điểm, không lộ đáp án, cân bằng cách chơi, thưởng, API |
| `tests_ui/test_compass_ui.py` | Chơi trọn ván ở năm cỡ màn hình, chơi tiếp ván dở, lỗi mạng; `WYCKOFF_UI_SHOTS=<thư mục>` để chụp ảnh từng màn |

## Sảnh Gieo Hạt

Mamola Arcade. Kế hoạch duyệt ngày 06/12/2026, nhánh `feat/103-sanh-gieo-hat`. Trang `/tro-choi` (`GamesHub` dựng `web/components/games/arcade/ArcadeLobby.tsx`), menu Trò chơi giữ nguyên. Đề bài muốn ví lưu `localStorage`; người dùng duyệt giữ ở server để không sửa tay được số dư, đổi quà và Bảng Vàng có ý nghĩa.

### Ví Hạt Mầm dùng chung

- Hai chỉ số tách bạch như XP và Gems (09/12/2026): **Hạt Mầm** là điểm kinh nghiệm chỉ tăng không giảm, **Giọt Sương** là tài nguyên quý hiếm để đổi quà ([bên dưới](#giọt-sương)).
- Sổ `game_seeds` (chỉ thêm dòng) là nguồn của Hạt Mầm: **Hạt Mầm** (`balance` = `total`) là tổng các dòng dương, đổi quà không trừ (dòng âm `store` của bản cũ bị bỏ qua). Người chơi mới nhận **50 Hạt Mầm** một lần (`ref = 'welcome'`) ở lần đầu đọc ví.
- **5 cấp bậc** theo tổng tích lũy (`LEVELS`): 0 Hạt Giống Mới Gieo, 400 Mầm Xanh Tập Sự, 1.200 Cây Non Vững Vàng, 3.000 Nhà Đầu Tư Bản Lĩnh, 7.000 Cổ Thụ Thị Trường. Mỗi cấp một huy hiệu riêng (`LevelEmblem.tsx`, tranh ở `art/emblems.ts`), khung và loài cây khác nhau, cùng loài với cây mốc trên [ruộng](#ruộng-bậc-thang).
- **Rương Quà**: nhận thưởng đủ mọi nhiệm vụ trong ngày thì mở rương nhận thêm `CHEST_SEEDS` (20) Hạt Mầm, một lần mỗi ngày; server chốt ở `ArcadeStore.chest` / `claim("chest")` (dòng `chest` trong `game_quest_claims`, `chest` trong `/api/games/lobby`), thẻ `QuestsCard` ở Sảnh. Đổi mức thưởng ở `CHEST_SEEDS`. 
- **Chuỗi ngày chơi**: số ngày liên tiếp (giờ Việt Nam) có lượt chơi (`game_plays`) hay phiếu dự đoán (`pulse_votes`), tính tới hôm nay hoặc hôm qua nếu hôm nay chưa chơi.
- **Lượt chơi** (`game_plays`): Bắt Nhịp Sóng, Thám Tử, Đấu Trường, Cân Định Giá, Thống Đốc Ngân Hàng, Tín Hiệu Vĩ Mô chạy ở trình duyệt nên gửi kết quả lên `POST /api/games/plays` với mã ván ngẫu nhiên (gửi lại không cộng hai lần). Server kẹp Hạt Mầm theo trần mỗi ván (`PLAY_MAX`: 50, 75, 20, 60, 50, 45) và số ván có thưởng mỗi ngày (`DAILY_PLAYS`: 10, 10, 20, 10, 10, 10). Kết quả là tự báo, trần thưởng là giới hạn; Dự Đoán Phiên Mai, Vòng Quay, Bản Lĩnh Vào Lệnh, La Bàn Dòng Tiền và Đấu Trường (trận với bot) do server chấm. Vòng Quay ghi lượt chơi trong giao dịch chốt quý 8, Bản Lĩnh Vào Lệnh trong giao dịch của nhịp cuối, La Bàn Dòng Tiền trong giao dịch chốt pha 4.
- Trình duyệt giữ bản sao ví trong `useSeedWallet` (`web/lib/games/arcade.ts`); trò chơi gọi `reportPlay` rồi hiện dòng xác nhận `SeedReceipt` (đã cộng, tổng ví, hoặc đã đủ ván có thưởng hôm nay).

### Giọt Sương

Kế hoạch duyệt ngày 09/12/2026, nhánh `feat/arcade-giot-suong`. **Chỉ nhận từ Thử thách Thực chiến** (`DEW_GAMES`): Đấu Trường Nến Mù, Vòng Quay Khủng Hoảng, Thử Thách Bản Lĩnh Vào Lệnh, La Bàn Dòng Tiền. Tưới cây, nhiệm vụ hằng ngày, Rương Quà, quà khởi nghiệp và 6 trò Luyện tập nhanh (Dự Đoán Phiên Mai, Bắt Nhịp Sóng, Thám Tử Báo Cáo Tài Chính, Cân Định Giá, Thống Đốc, Tín Hiệu Vĩ Mô) chỉ cho Hạt Mầm. Thám Tử bỏ Giọt Sương từ 09/12/2026 (người dùng chốt), `wyckoff/redflag_answers.py` (đáp án để chấm lại) bị xóa.

- Sổ riêng `game_dew` (chỉ thêm dòng, `ref` duy nhất theo người dùng): dương là nhận, âm là đổi quà (`source = 'store'`). `wallet()` trả `dew` (khả dụng), `dew_total` (tổng đã nhận), `dew_today`, `dew_cap`.
- **Bậc thưởng 1 tới 3**, server chấm lại, không tin điểm trình duyệt tự báo: Đấu Trường thắng bot Tập sự, Kỷ luật, Composite Man (`DEW_BOT_TIER`; `detail` có `scenarioId`, `bot`, `picks`, chấm lại bằng `duel_net.judge`, cả Hạt Mầm); Vòng Quay danh hiệu Người Sống Sót, Nhà Quản Lý Quỹ, Bậc Thầy (`DEW_CYCLE_TIER`, hạng Bài Học không có); Bản Lĩnh Vào Lệnh mỗi phiên đạt một Giọt Sương; La Bàn Dòng Tiền từ 65, 75, 85 điểm (`DEW_COMPASS_TIER`). Chơi lại bộ đã biết đáp án (`practice`) không có.
- **Trần**: mỗi trò một lần có thưởng mỗi ngày, tối đa `DEW_DAILY_CAP` = 3 Giọt Sương mỗi ngày (giờ Việt Nam), `grant_dew` ghi trong giao dịch. Kết quả trả `dew_note`: `not_met`, `game_done`, `day_cap`, `duplicate`.
- **Giới hạn đã biết**: đáp án Thám Tử nằm trong bản build của trình duyệt, nên server chỉ chặn kết quả khai khống, không chặn người đọc mã nguồn; trần mỗi ngày là lớp bảo vệ còn lại. Muốn chặt hơn thì chuyển hồ sơ về server (như Vòng Quay).
- **Cửa hàng** trừ Giọt Sương, danh mục và giá ở `STORE`, xem [Đổi quà](#đổi-quà). Đổi quà không trừ Hạt Mầm nên không tụt cấp.
- **Quà chuyển đổi**: migration 3 tặng `LEGACY_DEW` = 3 Giọt Sương một lần cho người đã có Hạt Mầm ngoài quà khởi nghiệp (không tính vào trần ngày). Vật phẩm đã mua bằng Hạt Mầm giữ nguyên.
- Giao diện: icon pha lê `DewIcon.tsx` (token `--color-dew`, `-deep`, `-soft`, `-rim`, `-on-dew`); bảng tài khoản ở thanh trên cùng có hai ví `SeedWalletRow` (Hạt Mầm bên trái, Giọt Sương bên phải, rê chuột hiện giải thích); thẻ Thử thách Thực chiến có huy hiệu CƠ HỘI NHẬN GIỌT SƯƠNG, độ khó theo sao, "+1 đến +3 Giọt Sương" và cách đạt; `SeedReceipt` có dòng Giọt Sương cho trò thử thách.

### Bố cục

Trang tràn ngang màn hình (`isWideFramePage`), nội dung trong khung 1.440px. `GamesHub.tsx` (server) dựng danh sách giải cho tab Thi đấu, phần còn lại là client (`ArcadeLobby`). Trang chia 5 tab (`GameSubNav.tsx`: vạch chân tab đang chọn trượt bằng `layoutId` của framer-motion, bên phải là ví Hạt Mầm, Giọt Sương, chuỗi ngày; badge số quà nhiệm vụ chưa nhận trên tab Sảnh chơi; `role="tablist"`, mũi tên trái phải chuyển tab, hàng tab cuộn ngang ở màn hẹp): **Sảnh chơi** (ruộng, Việc hôm nay, 11 trò chơi, Bảng Vàng tuần, Sắp ra mắt), **Bảng xếp hạng**, **Thi đấu**, **Đổi quà** (cửa hàng), **Túi đồ** (món đã đổi, badge số món đang có). Tab ghi vào `?muc=` (`sanh` bỏ trống, `bang-xep-hang`, `thi-dau`, `doi-qua`, `tui-do`; `web/components/games/arcade/tabs.ts`; link cũ `?muc=tro-choi` về Sảnh chơi) nên tải lại hay chia sẻ link vẫn mở đúng tab. Các tab giữ trong DOM, ẩn bằng `hidden`, nên đổi tab không gọi lại API; tab vừa hiện trượt vào 220ms (`animate-game-tab-in`). Ngoài mũi tên trái phải, Home, End về tab đầu, tab cuối. Giao diện Game Hub (07/12/2026) dùng bề mặt `game-card` / `game-card-hi` (viền gradient, bóng đổ sâu) và token `--color-game-*` ở `web/app/globals.css` (xem mục Giao diện Game Hub).

- **Ruộng bậc thang** (`FieldHero.tsx`): số cây (Hạt Mầm tích lũy), còn bao nhiêu cây thì lên cấp, nút Tưới ruộng (+`WATER_SEEDS` = 5 Hạt Mầm, dòng sổ `source = 'water'`; tính vào cấp bậc, không tính Bảng Vàng tuần và chuỗi ngày chơi), xem [mục riêng](#ruộng-bậc-thang).
- **Việc hôm nay** (`QuestsCard`, `QUESTS`): Chốt phiếu Dự Đoán Phiên Mai +10, Hoàn thành 1 lượt Bắt Nhịp Sóng +15, Phá 1 vụ án Thám Tử +15, và Rương Quà, trên một hàng 4 cột. Mỗi ô có thưởng kèm icon hạt mầm bên trái, nút bên phải. Chưa làm có nút gradient Làm ngay (link); làm xong có nút Nhận thưởng (một lần mỗi ngày, bảng `game_quest_claims`), bấm thì 10 hạt bay về ví ở hàng tab (`CoinFlight.tsx`, `animate-game-fly`), số dư và ruộng cập nhật lúc hạt tới. Mỗi ô giữ chỗ cho nút nên đổi trạng thái không nhảy layout.
- **Chơi gì bây giờ?** (`GameShowcase`, danh sách ở `games.ts`): lọc theo thời lượng (Tất cả, 1–2, 3, 4–5 phút). Bốn **Thử thách Thực chiến** ở thẻ lớn, bảy trò luyện nhanh ở hàng nhỏ, cách trình bày ở [Thẻ trò chơi](#thẻ-trò-chơi). Mỗi trò một tranh (`art/covers.ts`) có một chi tiết cử động khi rê, thời lượng, thưởng tối đa (trần của server), kỷ lục cá nhân từ `stats`; Dự Đoán Phiên Mai hiện giờ chốt hoặc giờ mở phiếu.
- **Bảng Vàng tuần này** (`WeeklyTop.tsx`): top 5 từ `board` của `/api/games/lobby`, nút Xem mọi bảng mở tab Bảng xếp hạng.
- **Đổi quà** (`GiftStore`), **Túi đồ** (`InventoryTab`): xem [Đổi quà](#đổi-quà) và [Túi đồ](#túi-đồ). Luật của hai món tiện ích ở server:
  - **Khiên Bảo Vệ Chuỗi**: hôm qua không chơi, hôm kia có chơi (hoặc đã được khiên giữ) thì lần mở ví kế tiếp tự trừ một khiên (`game_items`, `ref = 'freeze:<ngày lỡ>'`), ngày đó tính như có chơi trong chuỗi. Lỡ từ hai ngày liên tiếp thì khiên không cứu và không bị trừ. Chuỗi của người khác trên Bảng Vàng chỉ được giữ sau khi chính họ mở ví.
  - **Thẻ Nhân Đôi Hạt Mầm**: kích hoạt trừ một thẻ, hiệu lực 24 giờ (`TIMED_HOURS`), không kích hoạt chồng. Trong thời gian đó, mỗi lần cộng Hạt Mầm từ trò chơi, Vòng Quay, Dự Đoán Phiên Mai, nhiệm vụ, Rương Quà có thêm một dòng bằng số đó (`seed_bonus`, `source = 'double'`, trường `bonus` trong kết quả ván và nhận thưởng). Phần thêm tính vào cấp bậc nhưng không vào Bảng Vàng tuần; tưới cây và quà khởi nghiệp không nhân. Giọt Sương không nhân.
- **Bảng Vàng Gieo Hạt tuần này** (`WeeklyBoard`, tab Bảng xếp hạng): top 5 Hạt Mầm nhận từ thứ Hai, không tính quà khởi nghiệp và tưới cây; biệt danh mục Giải đấu (chưa có thì "Nhà đầu tư"), cấp, chuỗi ngày chơi; dòng của mình tô `pos`. Từ màn `lg`: Bảng Vàng 7/12 cột kèm ô "Còn trống" tới hạng 5, bên phải thẻ **Vị trí của bạn** (`BoardStanding`, 5/12 cột): hạng của mình nếu có trong top 5 và số Hạt Mầm cần để vượt hạng trên (hạng 1 thì hơn hạng 2 bao nhiêu), chưa có tên thì số chỗ trống hoặc Hạt Mầm của hạng 5 (API chỉ trả top 5 nên không đoán hạng thật), cấp, chuỗi ngày, nhiệm vụ hôm nay và nút sang tab Trò chơi, ngày bảng mới (thứ Hai tuần sau). Màn hẹp chỉ có Bảng Vàng.
- Thi đấu: thẻ Đấu trí bảng điện (giải đấu). Từ màn `lg` có thêm khung **Khu Giải đấu ở trang riêng** (`ContestGateway` trong `GamesHub.tsx`): nói rõ thi đấu diễn ra ở trang `/giai-dau` bằng tài khoản giải riêng, không dùng Hạt Mầm, liên kết Giải tháng, Giải nhóm của bạn, Tạo giải nhóm, Thể lệ (icon mũi tên ra ngoài) và nút Đi tới khu Giải đấu.
- **Sắp ra mắt** (`LockedDeck.tsx`, cuối tab Sảnh chơi): Đọc vị dòng tiền, Giữ vững tay chèo. Nút **Nhắc tôi** ghi vào danh sách chờ ở server (xem [Nhắc tôi](#nhắc-tôi)); bấm lần nữa để bỏ.
- Mọi trang `/tro-choi/*` có nút **Quay lại Sảnh Gieo Hạt** ở góc trên bên trái (`BackToLobby` trong `web/app/tro-choi/layout.tsx`).

### Thẻ trò chơi

`GameShowcase.tsx`, chữ và số ở `games.ts`; sắp lại ngày 27/12/2026. Cả thẻ là một link.

- **Hàng nhãn thông số** (`Specs`): thời lượng, độ khó (Dễ, Vừa, Khó mỗi mức một màu, token `--color-level-*`), Hạt Mầm viết gọn (`Tối đa 90`,
  `+25/ván`, `+30/phiên`; trình đọc màn hình vẫn đọc đủ "Hạt Mầm").
- **Thẻ lớn:** tên và mô tả (tối đa 2 dòng) ở trên; thông số và một dòng Giọt Sương ở đáy khối chữ nên bốn thẻ thẳng nhau dù tên dài ngắn khác nhau.
  Dòng Giọt Sương chỉ ghi điều kiện ngắn (`challenge.dew`), rê hoặc bấm thì tooltip `HelpTip` hiện đủ điều kiện và số giọt từng mức (`challenge.how`,
  khớp `DEW_*` ở `wyckoff/arcade.py`). Thanh chân có viền trên: thành tích bên trái (đã chơi thì kèm cúp), nút cùng cỡ bên phải (`CARD_CTA`):
  phím đặc có gờ đáy như nút chính trong trò, màu theo từng trò (`CARD_KEY` ở `styles.ts`: vàng chợ, xanh đấu trường, tím chu kỳ, hồng la bàn).
- **Icon** (`RewardIcons.tsx`): đồng hồ, mầm, giọt, cúp, dấu hỏi, mũi tên vẽ phẳng hai tông, sáng trái, tối phải như tranh bìa; mầm và giọt dùng chung với
  Trang trí ruộng, Việc hôm nay.
- **Thẻ nhỏ:** tranh vuông bên trái; bên phải ba tầng: tên và mô tả một dòng, hàng nhãn, thành tích. Dự Đoán Phiên Mai thay thành tích bằng nhãn
  đếm ngược tới giờ chốt (`--color-pulse-open`) hoặc giờ mở phiếu.

### Đổi quà

Mockup duyệt ngày 24/12/2026, nhánh `improve/103-doi-qua`; giá, tác dụng của món cũ và cách kiếm Giọt Sương giữ nguyên. Danh mục là `STORE` ở
`wyckoff/arcade.py`: 29 món, 26 món đổi được, 3 món "Sắp mở" (`soon`, chỉ xem giá). Thêm món thì thêm một dòng `Gift`, tranh cùng mã ở
`art/gifts.ts`; món mới có cách dùng riêng thì thêm câu ở `giftInfo.ts`.

| Nhóm | Đổi được | Sắp mở |
|---|---|---|
| Tiện ích | Gói 5 Kính Lúp 2, Khiên Bảo Vệ Chuỗi 3, Thẻ Nhân Đôi 6 | Radar Dòng Tiền 8, Case Study 15 |
| Tết 2027 (tới hết 21/02/2027, `TET_UNTIL`) | Nền Thẻ Lì Xì 3, Khung Hoa Đào 5, Cây Nêu 6 | |
| Hồ sơ | Khung Sen Hồng 4, Khung Trống Đồng 9, Khung Bò Tót 12; danh hiệu Thợ Săn Spring 6, Tay Lái Vững 6, Nhà Tạo Lập 10 | |
| Ruộng | Đèn Lồng 3, Bù Nhìn Rơm 3, Đàn Cò 4, Đống Rơm 4, Cầu Tre 5, Hoa Ban 5, Chòi Canh 6, Hoa Đăng 6, Guồng Nước 7, Trâu 8, Cối Xay Gió 8 | |
| Giải đấu và chia sẻ | Câu Cổ Vũ Nhà Nông 1, Nền Thẻ Đêm Sao 4, Áo Dài Trao Giải 7 | Vé VIP 5 |

- **Trang** (`GiftStore.tsx`): số dư, mục tiêu, bộ lọc kèm số món, các nhóm, ba Thử thách cho giọt kèm số đã nhận hôm nay (`DewEarn`), Sổ Giọt Sương
  (`DewLedger`: ngày, nội dung, số giọt, số còn lại; server gửi tối đa 200 dòng gần nhất).
- **Mục tiêu**: mỗi người một món (`game_goals`), tự bỏ khi đổi được món đó. "Sớm nhất là" tính theo trần 3 giọt mỗi ngày.
- **Hộp đổi** (`GiftDialog`, `GiftPreview`): xem thử món trên hồ sơ, bảng giải, thẻ chia sẻ với nút Hiện tại / Khi dùng; bấm Đổi một lần là gửi
  `{confirm: true}`, vì hộp đã nói rõ số giọt dùng, số còn lại và không hoàn lại. Đổi xong có nút Trang bị ngay hoặc Kích hoạt ngay.
- **Quà theo mùa** quá `until`: server từ chối đổi và chỉ trả món cho người đã có; món đã đổi dùng mãi.
- **Món trang bị** có ô (`slot`): `frame`, `title`, `card`, `phrases`, `outfit` và mười hai ô của món trên ruộng, mỗi ô một món một lúc. Nơi khác đọc qua `ArcadeStore.worn(ô, người dùng)`:
  khung ở Bảng Vàng, bảng từng trò, bảng giải nhóm; danh hiệu cạnh biệt danh ở bảng giải nhóm (`AvatarFrame.tsx`: `AvatarFrame`, `HonorTag`);
  câu cổ vũ ở bảng tin giải nhóm; nền thẻ ở thẻ chia sẻ (`docs/contests.md#thẻ-chia-sẻ`);
  áo dài ở lễ trao giải (`docs/contests.md#nhân-vật`).
- Vật phẩm chỉ dùng trong trò chơi và giải đấu, không đổi ra gói hay tiền (docs/journey.md). Radar chỉ được mô tả trạng thái, không gợi ý mua bán.
- Tranh dùng chung token `--color-art-*` với tranh trò chơi, một chi tiết cử động khi rê, không có 3D (người dùng chốt ngày 24/12/2026). Hộp đổi của món trên ruộng có link
  "Xem trên ruộng của bạn" sang Sảnh chơi.

### Túi đồ

Mỗi món đã đổi một hàng (`inventory` của `/api/games/lobby`, `ArcadeStore.inventory`): trạng thái và một nút. Kính lúp mở Thám Tử; Thẻ Nhân Đôi hỏi
lại rồi kích hoạt và đếm ngược; Khiên tự dùng nên không có nút; món trang bị thì Trang bị / Tháo ra (server tháo món cùng ô); hết món thì Đổi thêm.
Món trang bị mới đổi mặc định chưa trang bị.

### Nhắc tôi

Thẻ úp Sắp ra mắt có nút Nhắc tôi. Server lưu danh sách chờ ở bảng `game_waitlist` (người dùng, trò, lúc đăng ký, `notified_at`), mã trò là `SOON_GAMES`
trong `wyckoff/arcade.py`. Khi một trò ra mắt, người vận hành chạy:

```bash
python scripts/game_waitlist.py list                                            # số người chờ theo trò, không in danh tính
python scripts/game_waitlist.py launch composite-man --href /tro-choi/tham-tu-composite-man --dry-run
```

Trên VM chạy trong container `api` (script có trong image từ 26/12/2026):

```bash
docker compose -f docker-compose.azure.yml exec -T api python scripts/game_waitlist.py launch composite-man --href /tro-choi/tham-tu-composite-man --dry-run
```

`launch` ghi một tin chuông loại `game_launch` (nhóm Giải đấu, link vào trò) cho mỗi người đang chờ rồi đánh dấu `notified_at`, nên chạy lại không nhắc hai
lần. Không gửi email hay Telegram. Ra mắt xong thì chuyển thẻ khỏi `LockedDeck.tsx`, `SOON_GAMES` giữ mã để lịch sử còn đọc được.

### Ruộng bậc thang

Mockup duyệt ngày 24/12/2026, nhánh `improve/103-sanh-ruong-bac-thang`; cách tính điểm, phần thưởng và API giữ nguyên. Đầu tab Sảnh chơi là
cảnh ruộng 3D (`FieldHero.tsx`): **mỗi Hạt Mầm tích lũy là một cây lúa**, tối đa bằng ngưỡng cấp cuối (7.000 cây).

- Bốn tầng ruộng ứng với bốn lần lên cấp. Số cây của một tầng là hiệu hai ngưỡng `levels[].floor` do server trả (400, 800, 1.800, 4.000) nên
  kín một tầng là lên một cấp. Tầng đã xong chín vàng, tầng đang trồng màu xanh, tầng chưa tới là mặt nước. Người gieo hạt đứng ở cây mới nhất.
- Mỗi cấp một cây mốc và một huy hiệu cùng loài: hạt nứt vỏ, mầm hai lá, đào nở hoa, phượng vĩ, cây đa vàng treo đèn lồng.
- **Tưới ruộng** (`POST /api/games/water`, một lần mỗi ngày): mưa rơi khi bấm, 1,1 giây sau cây mới mọc. Lỗi thì báo câu, bấm lại được.
- Bộ màu Tối là ruộng ban đêm. Màu cảnh là token `--color-field-*`, màu tranh trò chơi là `--color-art-*`, cả hai ở `web/app/arcade.css`.
- three.js nạp riêng bằng `import()` sau khi trang hiện. Khung ngoài màn hình hoặc tab ẩn thì ngừng vẽ; người dùng bật giảm chuyển động thì
  chỉ vẽ khi có thay đổi. Máy không chạy được WebGL thấy ảnh chụp sẵn `web/public/images/games/ruong-{sang,toi}.webp` và hàng huy hiệu.
- Màn hẹp: dưới 1.024px mốc xa chỉ còn huy hiệu; dưới 640px chỉ hiện mốc đang đứng và mốc kế tiếp.
- Đổi số cấp bậc (khác 5) thì phải sửa `STEPS` ở `field/terrain.ts` và `MILESTONES` ở `field/flora.ts`.

### Trang trí ruộng

Mockup duyệt ngày 24/12/2026, nhánh `improve/103-qua-3d`; thanh trượt và bảy món làng quê thêm ngày 27/12/2026, nhánh `improve/103-trang-tri-ruong`.
Mục ngay dưới khung ruộng (`FieldArea.tsx`, `DecorShelf.tsx`): Cây Nêu, Dây Đèn Lồng, Đàn Cò, Cầu Tre, Trâu Về Đồng, Chòi Canh Ruộng, Guồng Nước Tre,
Bù Nhìn Rơm, Đống Rơm Vàng, Khóm Hoa Ban Trắng, Đèn Lồng Hoa Đăng, Cối Xay Gió Tre. Mỗi món một ô trang bị nên bày cùng lúc được cả mười hai. Món
trang trí không cho Hạt Mầm, Giọt Sương, không ảnh hưởng xếp hạng.

- **Thanh trượt:** mọi món trên một hàng, thẻ rộng bằng nhau: 5 thẻ khi mục rộng từ 1.080px, 4 từ 860px, 3 từ 640px, hẹp hơn thì thẻ 248px và mép thẻ
  kế tiếp. Hai nút mũi tên ở mép trái, mép phải của hàng, ngang giữa tranh, cuộn một cụm (số thẻ đang thấy trọn, tối đa 3), mờ đi khi đã ở đầu hoặc cuối.

- **Xem thử / Xem gần:** máy quay tới sát chỗ đặt món, khối chữ thay bằng tên món, trạng thái và nút; món chưa có cũng xem được, chưa đổi gì.
  Đang xem thử thì góc khung ruộng có nhãn "Đang xem thử: tên món" và nút Tắt xem thử; món đã có thì dùng nút Về toàn cảnh. Phím Escape đóng cả hai.
- **Nút và giá** (`styles.ts`: `TRY`, `CTA`; `RewardIcons.tsx`): nút viền Xem thử có icon mắt; món đang mở thì nút tô xanh, ghi Đang thử (món đã có,
  máy không có WebGL: Đang xem), bấm lần nữa là tắt. Giá là ô bo tròn có icon giọt sương. Nút cao 30px, vùng chạm nới tới 44px bằng `::before`; bề
  rộng cố định và chỉ nhích bằng transform nên đổi trạng thái không xê dịch thẻ. Màu ở token `--color-dewdrop*`, `--color-seedling*`, `--color-try`,
  `--color-cta-*` trong `web/app/arcade.css`.
- **Đổi** tại chỗ gọi cùng API với hộp đổi (`{confirm: true}`), dòng trạng thái nói rõ số giọt còn lại và không hoàn lại; đổi xong bày luôn
  (gọi thêm `equip`). Đổi ở tab Đổi quà thì vẫn mặc định đang cất. Đã có thì bày hoặc cất bằng công tắc ở đây hoặc ở Túi đồ.
- **Mô hình** ở `field/props.ts` (chỗ đặt, góc nhìn, năm món đầu), `field/village.ts` (bảy món làng quê), `field/kit.ts` (khối dùng chung): món bày
  hoặc xem thử lần đầu mới dựng; khối đứng yên cùng chất liệu được gộp (`bake`), nút tự chuyển động đánh dấu bằng `moving`, chuyển động tính trong
  `tick(t)` với t luôn từ 0 trở lên. Thêm món: một dòng `Gift` có ô riêng, mã ở `DECOR_IDS` (`giftInfo.ts`), một mục ở `recipes`, tranh ở
  `art/gifts.ts` hoặc `art/village.ts`. Chỗ đặt tránh cây mốc, nhãn cấp bậc và các món khác vì có thể bày cả mười hai món cùng lúc; màn hẹp có chỗ
  đặt riêng.
- Máy không chạy được WebGL vẫn đổi, bày được, dòng trạng thái báo không xem thử 3D được.
- Nhãn cấp bậc đè lên khối chữ hay nút Tưới ruộng thì dời xuống dưới khối chữ, phải dời xa cây quá thì ẩn (hay gặp ở cấp 4, 5 trên màn hẹp).

### Giao diện Game Hub

Nâng cấp ngày 07/12/2026 cho Sảnh chơi, Bắt Nhịp Sóng Wyckoff và Thám Tử Báo Cáo Tài Chính. Hiệu ứng là keyframes trong `@theme static` của
`web/app/globals.css` và `framer-motion` (người dùng thêm cùng ngày: vạch tab trượt).
Cả hai tắt khi người dùng bật giảm chuyển động (`MotionConfig reducedMotion="user"` ở `ArcadeLobby`).

| Token / lớp | Công dụng |
|---|---|
| `--color-game-elev-1/2/3` | Ba tầng nền nổi dần: thẻ, ô HUD và thẻ đang rê, phím bấm |
| `--color-game-rim-hi`, `-rim-lo`, `-shadow` | Viền gradient sáng mép trên, bóng đổ; dùng qua lớp `game-card`, `game-card-hi` |
| `--color-game-xp` | Thanh kinh nghiệm |
| `--color-game-<trò>` | Màu chủ đề của Game Mode Card |
| `--color-game-paper`, `-spotlight` | Nền giấy Hồ sơ mật, đèn chiếu dòng số liệu |

| Hiệu ứng | Thời gian | Dùng ở |
|---|---|---|
| `game-fly` | 750ms | Hạt bay về ví khi nhận thưởng |
| `game-tab-in` | 220ms | Nội dung tab vừa hiện |
| `game-flash-pos`, `game-flash-neg` | 600ms | Viền chớp xanh / đỏ khi công bố kết quả |
| `game-shake` | 320ms | Khung biểu đồ rung khi chọn sai |
| `game-boing` | 520ms | Chuông Nhắc tôi khi bật |

- **Bắt Nhịp Sóng Wyckoff:** giao diện thay ngày 23/12/2026, xem [mục riêng](#bắt-nhịp-sóng-wyckoff).
- **Thám Tử Báo Cáo Tài Chính:** hồ sơ nền giấy `--color-game-paper`, hai dòng ghim màu `--color-redflag-a`, `--color-redflag-b`, chỉ đỏ
  `--color-redflag-thread`; con dấu đập xuống khi kết luận. Khung hẹp thì đồng hồ và bảng đối chất dính trên đầu.

### API

| Route | Việc |
|---|---|
| `GET /api/games/wallet` | Ví: `balance` (= `total`, Hạt Mầm chỉ tăng), `dew`, `dew_total`, `dew_today`, `dew_cap`, cấp (`level`, `title`, `icon`, `next_title`, `missing`, `progress_pct`), `streak`, `played_today`, `items`, `levels` |
| `GET /api/games/lobby` | `wallet`, `quests`, `stats` (mỗi trò: `plays`, `best`, `wins`, `seeds`), `store` (`group`, `slot`, `until`, `ended`), `inventory`, `goal`, `dew_book` (`count`, `rows`), `dew_games_today`, `board`, `reminders` (trò sắp ra mắt đã bấm Nhắc tôi) |
| `POST /api/games/plays` | `{game, ref, score, won, seeds, detail}`; trả `seeds` thực cộng, `dew` (Giọt Sương, chỉ Thử thách), `dew_note`, `capped`, `duplicate`, `wallet`. 120 lần mỗi giờ |
| `POST /api/games/quests/{mã}/claim` | Nhận thưởng nhiệm vụ; 409 khi chưa làm hoặc đã nhận |
| `POST /api/games/store/buy` | `{item, confirm: true}`; 409 khi không đủ Giọt Sương, đã có, món sắp mở, quà hết mùa; 400 khi thiếu `confirm` |
| `POST /api/games/goal` | `{item}`: đặt món làm mục tiêu, `null` để bỏ; trả `goal`; 409 khi món đã có hoặc chưa mở. 60 lần mỗi giờ |
| `POST /api/games/items/{món}/activate`, `/equip` | Kích hoạt món có thời hạn (`{confirm: true}`); trang bị hoặc tháo (`{equipped}`), trả `inventory` |
| `POST /api/games/items/magnifier/use` | Dùng một kính lúp trong kho; 409 khi hết |
| `POST /api/games/water` | Tưới ruộng: +5 Hạt Mầm một lần mỗi ngày, trả `seeds`, `wallet`; 409 khi đã tưới. Ví có `watered_today`, `water_seeds` |
| `POST /api/games/soon/{trò}/remind` | `{on: true|false}` bật / tắt Nhắc tôi; trả `reminders`. 422 khi mã trò không có trong `SOON_GAMES`. 60 lần mỗi giờ |

### File

- **Bảng xếp hạng theo từng trò chơi:** tab Bảng xếp hạng có danh sách loại bảng (Bảng Vàng tuần và 6 trò), bấm vào thì mở một bảng. `GET /api/games/boards/{trò}` (`ArcadeStore.game_board`): top 20, kèm dòng của người xem và hạng thật nếu ngoài top; xếp theo điểm cao nhất của từng người (`game_plays.score`, hòa thì nhiều ván hơn), Dự Đoán Phiên Mai theo số phiếu đúng; danh sách và số người chơi ở `game_boards` của `/api/games/lobby`. Điểm của trò chạy ở trình duyệt là tự báo.

### Người chơi máy

Bảng còn ít người thì server thêm người chơi máy để bảng không trống (`wyckoff/arcade_machines.py`, duyệt ngày 31/12/2026). Người xem luôn biết đó là máy:

- Mười tên cố định (`NAMES`), luôn có nhãn **Máy** cạnh tên (`MachineTag.tsx`) và một câu giải thích dưới bảng. Không đặt tên giống người thật, không bỏ nhãn.
- Không phải tài khoản: dòng máy chỉ sinh lúc trả API (`machine: true`, `rank: null`), không ghi database, không tính vào số người chơi, trang quản trị, giải đấu hay thưởng.
- Người thật luôn đứng trước và có hạng riêng dù ít điểm hơn. Bảng Vàng tuần có từ 5 người thật, bảng từng trò có từ 10 người thật thì không còn dòng máy.
- Điểm là mốc đặt sẵn (`WEEK_SEEDS`, `SCORES`), tất định theo tuần, bảng và tên; Bảng Vàng tăng dần từ thứ Hai tới Chủ Nhật. Không có cấp, chuỗi ngày, số ván.
- Mặc định bật; `WYCKOFF_ARCADE_MACHINES=0` tắt.

| File | Vai trò |
|---|---|
| `wyckoff/arcade.py` | Ví Hạt Mầm và Giọt Sương, cấp bậc, chuỗi ngày, lượt chơi có trần, nhiệm vụ, cửa hàng, kính lúp, Bảng Vàng, bảng `game_plays`, `game_quest_claims`, `game_items`, `game_equips`, `game_goals`, `game_dew`; `grant_dew` |
| `wyckoff/arcade_machines.py` | Người chơi máy lấp chỗ trống ở bảng xếp hạng, luôn có nhãn Máy |
| `wyckoff/web/arcade_routes.py` | Route `/api/games/wallet`, `lobby`, `plays`, `quests`, `store`, `items`, `soon` |
| `scripts/game_waitlist.py` | Số người chờ theo trò, báo trò ra mắt cho người bấm Nhắc tôi |
| `web/lib/games/arcade.ts` | Kiểu dữ liệu, kho ví `useSeedWallet`, `reportPlay` |
| `web/components/games/arcade/` | `ArcadeLobby`, `GameSubNav`, `FieldHero`, `field/` (cảnh three.js: `terrain.ts` hình ruộng và chỗ từng cây, `flora.ts` cây mốc, `scene.ts` dựng và vẽ, `props.ts` món trang trí, `RiceField.tsx` nhãn mốc và ảnh dự phòng), `FieldArea` (khung ruộng và mục Trang trí ruộng), `art/` (tranh trò chơi, món quà, huy hiệu), `games.ts`, `WeeklyTop`, `QuestsCard`, `CoinFlight`, `GameShowcase`, `LockedDeck`, `GiftStore`, `GiftCard`, `GiftDialog`, `GiftPreview`, `DewPips`, `DewEarn`, `giftInfo.ts`, `InventoryTab`, `AvatarFrame`, `BoardsTab`, `MachineTag`, `SeedReceipt`, `BackToLobby`, `levels.tsx`, `DewIcon`, `SeedWalletRow` |
| `tests/test_arcade.py` | Cấp bậc, chuỗi ngày, quà khởi nghiệp, lượt chơi trùng, trần mỗi ngày, nhiệm vụ, cửa hàng, kính lúp, huy hiệu, Bảng Vàng, API; Giọt Sương (chỉ Thử thách, Thám Tử không có, chấm lại Đấu Trường, trần ngày, quà chuyển đổi) |
| `tests_ui/test_arcade_ui.py` | Sảnh chơi: ruộng ở ba cỡ màn hình và hai bộ màu, tưới, nhận thưởng, bộ lọc, máy không có WebGL, API lỗi; Đổi quà: mục tiêu, xem thử, đổi, trang bị, sổ giọt, lỗi từ server |
