# Trò chơi

Roadmap #103. Mục menu **Trò chơi** (icon tay cầm, trước là **Giải đấu**) mở trang `/tro-choi`: 6 trò chơi chứng khoán của Mamola (Thám Tử Báo Cáo Tài Chính thêm ngày 05/12/2026, nhánh `feat/103-tham-tu-bctc`). Kế hoạch duyệt ngày 05/12/2026, nhánh `feat/103-bat-nhip-song-wyckoff`.

## Nguyên tắc

- Không dùng tiền thật, không khuyến nghị mua bán (bất biến 6): trò chơi chỉ rèn mắt đọc cung cầu theo Wyckoff và kỷ luật. Màn hình chơi ghi rõ "Dữ liệu mô phỏng để luyện đọc mẫu hình Wyckoff, không phải khuyến nghị mua bán".
- Mục Trò chơi hiện với mọi thành viên, mọi gói; phiên chơi thử (#88) không thấy. Trước đây mục Giải đấu chỉ hiện khi có giải sắp mở hoặc đang diễn ra; nay Sidebar không còn gọi `/api/contests` để quyết định hiện menu.
- Đấu trí bảng điện giữ đường dẫn `/giai-dau` để link mời, thẻ chia sẻ, email cũ không hỏng.

## Sáu trò chơi

| # | Trò chơi | Nội dung | Trạng thái |
|---|---|---|---|
| 1 | Đấu trí bảng điện | Giải tháng (#86) và giải nhóm (#102), đổi tên từ Giải đấu | Đang mở, `/giai-dau` |
| 2 | Bắt Nhịp Sóng Wyckoff | Chart Replay Challenge, mục dưới | Đang mở, `/tro-choi/bat-nhip-song` |
| 6 | Thám Tử Báo Cáo Tài Chính | Financial Red-Flag Hunter: soi báo cáo tài chính 4 quý của doanh nghiệp hư cấu, khoanh vùng điểm mù, [mục dưới](#thám-tử-báo-cáo-tài-chính) | Đang mở, `/tro-choi/tham-tu-bctc` |
| 3 | Thám tử Composite Man | Đánh dấu SC, AR, ST, Spring theo thứ tự trên biểu đồ trước khi hết giờ, đối chiếu engine (dùng lại bài tập đánh dấu `wyckoff/exercises.py`) | Sắp ra mắt |
| 4 | Đọc vị dòng tiền | Giá bị che, chỉ thấy khối lượng và biên độ nến: đoán phiên tiếp theo cung hay cầu thắng | Sắp ra mắt |
| 5 | Giữ vững tay chèo | Đặt cắt lỗ, chốt lãi trước khi tua nến, xem quy tắc tự đặt giữ được tài khoản không | Sắp ra mắt |

Menu Trò chơi có mục con: Tất cả trò chơi, Đấu trí bảng điện, Bắt Nhịp Sóng Wyckoff, Thám Tử Báo Cáo Tài Chính (`web/components/layout/navItems.ts`). Tiêu đề trang ở `PageTitle.tsx`: trang `/giai-dau*` là "Đấu trí bảng điện".

## Bắt Nhịp Sóng Wyckoff

Luồng: **sảnh chờ → chơi → kết quả từng ván → hoàn thành**. Phong cách tối, xanh ngọc (`pos`) cho hành động chính, xanh điện (`game-accent`) cho điểm quyết định, vàng (`medal-gold`) cho Hạt Mầm, đỏ san hô (`neg`) cho sai; icon `lucide-react`, không emoji.

**Sảnh chờ** (`ReplayLobby`, ưu tiên điện thoại): tên, một câu giới thiệu, ba con số (5 ván, 20 giây, +10 Hạt Mầm), bảng luật chấm, nút **Bắt đầu thử thách** (Enter) và kỷ lục nằm ngay màn đầu; cách chơi 3 bước, các mẫu hình và ghi chú xếp sau (màn rộng: cột phải).

**HUD** (`ReplayHud`): tên, Ván N/5; Hạt Mầm (nảy và "+10" bay lên khi cộng), chuỗi thắng (ngọn lửa), đồng hồ vòng tròn 20 giây (đỏ ở 5 giây cuối, xám khi tạm dừng hoặc đã chốt); nút Hướng dẫn, Tạm dừng; thanh tiến độ 5 ván. Điện thoại: ba chỉ số chia đều một hàng riêng dưới tên, nhãn ván chỉ ghi số.

**Luật chấm lúc chơi**: dòng "Đáp án theo giá 15 phiên sau so với phiên 35" ngay trên ba nút, mỗi nút ghi điều kiện đúng của nút đó (Tăng từ 5%, Trong ±5%, Giảm từ 5%; `ACTION_RULE`). Điện thoại: nút Bán / Tránh rủi ro ghi gọn "Bán", biểu đồ thấp hơn để HUD, biểu đồ và ba nút vừa một màn 375×812, chú thích dưới biểu đồ chỉ hiện sau khi chọn. Chữ phụ tối thiểu 12px, màu `muted` trở lên.

Một ván:

1. Hiện 35 nến ngày và khối lượng của một mã ẩn tên (trục thời gian ghi "Phiên N", không ngày thật), hỗ trợ và kháng cự nét đứt màu sự kiện. Vạch dọc "Phiên hiện tại" ở nến 35; vùng gạch chéo "15 phiên tiếp theo" bên phải. Biểu đồ không kéo, không thu phóng, khung chừa sẵn 50 phiên nên không trượt khi tua.
2. Người chơi chọn **Mua vào (Long)**, **Đứng ngoài (Quan sát)** hoặc **Bán / Tránh rủi ro** trong 20 giây (`ReplayActions`, phím 1, 2, 3). Hết giờ tính là chưa chọn.
3. Ba nút khóa lại (nút đã chọn có viền, dấu chọn, "Đang tua nến..."), vạch đổi thành "Điểm ra quyết định của bạn", đường chấm "Giá lúc quyết định", biểu đồ tua 15 nến, mỗi nến 150 ms.
4. Tua xong mới cộng điểm, chuỗi thắng và tô thanh tiến độ, để HUD không lộ đáp án lúc tua. Thẻ kết quả (`ReplayResult`): **Chính xác!** / **Chưa chính xác** / **Hết giờ**, Hạt Mầm và chuỗi thắng (hoặc "mất chuỗi thắng"), % thay đổi 15 phiên sau kèm giá đầu, cuối, mẫu hình, lời giải thích, tín hiệu then chốt, lựa chọn của bạn và hành động phù hợp, hỗ trợ, kháng cự, vì sao lựa chọn chưa phù hợp, link bài học của khóa Wyckoff (`LessonHint`), nút **Ván tiếp theo →** (tự focus).

**Tạm dừng** (nút hoặc phím P): đồng hồ dừng, biểu đồ bị che mờ để không nhìn trước được. Chuyển tab, ẩn cửa sổ cũng tự tạm dừng. Mở Hướng dẫn (nút hoặc phím H, ?) trong lúc chọn thì tự dừng, đóng (Esc, nút X, bấm nền) thì chạy tiếp.

**Hoàn thành** (`ReplayVictory`): danh hiệu, vòng tỷ lệ đúng và Hạt Mầm đếm dần, chuỗi thắng dài nhất, kỷ lục (nhãn "Kỷ lục mới"), pháo giấy một đợt khi đúng từ 3 ván hoặc lập kỷ lục, thành tích của lượt, "Xem phân tích từng ván" (thu gọn), nút **Lượt mới** (bốc lại, xáo thứ tự), **Chơi lại 5 ván này**, **Trò chơi khác**.

| Số ván đúng | Danh hiệu |
|---|---|
| 0–2 | Tập sự Wyckoff |
| 3–4 | Thợ săn Spring |
| 5 | Composite Man |

Thành tích của lượt (`achievementsOf`, tính lại từ kết quả, không lưu): Chuỗi 3 ván, Bắt nhịp tích lũy (đúng Spring và SOS), Né bẫy phân phối (đúng UTAD và LPSY), Đọc vị pha B (đúng ván pha B), Không để hết giờ.

- Hạt Mầm chỉ để vui: kỷ lục lưu ở trình duyệt (`localStorage`, khóa `mamola.replay.best`), không lưu server, không đổi ra XP, Ngọc của Hành trình hay gói. Không có XP, cấp độ hay huy hiệu lưu lại vì server chưa có phần thưởng cho trò chơi này; không có nút âm thanh vì trò chơi chưa có âm thanh.
- Mỗi lượt gọi `POST /api/games/replay/round` lấy 5 biểu đồ thật (mục dưới); điểm, kỷ lục, danh sách đã chơi chỉ lưu ở trình duyệt. Màu theo token, không mã hex riêng. Chuyển động tắt khi bật giảm chuyển động (`prefers-reduced-motion`), pháo giấy cũng không bắn.
- Màn 1280×800 thấy đủ HUD, biểu đồ và ba nút không cần cuộn; màn hẹp ba nút vẫn một hàng, thẻ kết quả nằm dưới biểu đồ.

### Kịch bản từ biểu đồ thật

Từ ngày 05/12/2026 (người dùng duyệt), kịch bản chính là biểu đồ thật của các mã trong `cache/`, để lượt mới không lặp lại. `wyckoff/replay_bank.py` chạy engine (cấu hình `config/v3.yaml`) trên từng mã:

- Phiên quyết định là phiên engine **xác nhận** sự kiện trong nhật ký causal (`confirmed_idx`): Spring, SOS (không nội bộ), UTAD ở `result.events`, LPSY ở `result.distribution`. Pha B: phiên giữa một đoạn pha B dài từ 10 phiên, 10 phiên trước đó không có sự kiện nào được xác nhận.
- Mỗi kịch bản 35 phiên tới phiên quyết định, 15 phiên sau để tua. Hỗ trợ, kháng cự là biên của trading range đã xác nhận trước phiên quyết định. `tests/test_replay_bank.py` chạy lại engine trên dữ liệu cắt tại phiên quyết định để chứng minh không look-ahead.
- Hai kịch bản của cùng mã cách nhau ít nhất 20 phiên; mỗi mẫu hình tối đa 400 kịch bản, lấy rải đều theo mã và thời gian.
- **Đáp án theo diễn biến thật** 15 phiên sau (người dùng chọn): tăng từ 5% là Mua vào, giảm từ 5% là Bán / Tránh rủi ro, ở giữa là Đứng ngoài (`MOVE_PCT`). Ngân hàng giữ cả mẫu hình thất bại; thẻ kết quả có nhãn Mẫu hình thành công / thất bại / Chưa đi tiếp (pha B: Vẫn đi ngang / Giá rời vùng), và lời "vì sao chọn khác chưa phù hợp" chỉ hiện khi mẫu hình thành công.
- Lời giải thích dựng theo mẫu từ số của engine (khối lượng so với trung bình 20 phiên, giá thủng hoặc vượt biên, % 15 phiên sau), không gọi LLM.
- Mã và phiên quyết định ẩn khi chọn; công bố kết quả thì hiện (`HPG · 20/11/2026`) ở đầu biểu đồ, thẻ kết quả và phân tích từng ván.

```bash
python scripts/build_replay_bank.py --dry-run            # số kịch bản theo mẫu hình, đáp án, thành công / thất bại
python scripts/build_replay_bank.py                      # ghi <WYCKOFF_COURSE_SLIDES_DIR>/replay_bank.json
```

File nằm cạnh slide khóa học (mặc định `data/course/replay_bank.json`, không commit) nên `python scripts/sync_course.py --host ... --no-video` đẩy lên server cùng slide; server đọc lại khi file đổi. Chạy lại sau khi đồng bộ giá (`sync_cache.py`) khi muốn thêm biểu đồ mới, vài tuần một lần là đủ.

#### API

`POST /api/games/replay/round` (đã đăng nhập), thân `{"seen": [mã kịch bản đã chơi]}` (tối đa 3.000, trình duyệt giữ 2.500 mã gần nhất ở `localStorage`, khóa `mamola.replay.seen`). Trả `{source, scenarios, total, unseen}`: 5 kịch bản chưa chơi, mỗi mẫu hình một (hết kịch bản chưa chơi của mẫu hình nào thì chơi lại từ đầu mẫu hình đó; thiếu mẫu hình thì bù bằng mẫu hình khác). Chưa có file thì `source: "none"`, giao diện dùng 10 kịch bản tổng hợp bên dưới (ghi "Mã mô phỏng"). Kịch bản gồm cả 15 phiên sau và mã thật: điểm chỉ ở trình duyệt, không có phần thưởng server nên không cần giấu đáp án. Chỉ đọc, không cần `confirm`.

### Kịch bản tổng hợp (dự phòng)

Script `scripts/build_replay_scenarios.py` dựng nến tổng hợp tất định từ seed rồi ghi `web/lib/games/replayScenarios.json` (giá nghìn đồng, khối lượng cổ phiếu). Mỗi mẫu hình 2 biến thể (10 kịch bản); mỗi lượt bốc một biến thể của từng mẫu hình nên lượt nào cũng đủ 5 mẫu hình.

| Mẫu hình | Hành động phù hợp | Điều kiện ở nến 35 (kiểm ở `tests/test_replay_scenarios.py`) | 15 phiên sau |
|---|---|---|---|
| Spring | Mua vào | Thủng hỗ trợ, khối lượng dưới trung bình, đóng cửa lại trên hỗ trợ | +16,6%, +18,0% |
| UTAD | Bán / Tránh rủi ro | Vượt kháng cự trong 3 phiên cuối với khối lượng dưới trung bình, đóng cửa lại dưới kháng cự | -19,0%, -18,8% |
| SOS | Mua vào | Nến tăng đóng cửa trên kháng cự, khối lượng từ 2 lần trung bình 20 phiên, biên độ từ 1,5 lần | +9,8%, +9,9% |
| LPSY | Bán / Tránh rủi ro | Đã thủng hỗ trợ trước đó; 7 phiên hồi cuối nằm dưới hỗ trợ cũ, khối lượng thấp | -11,8%, -11,8% |
| Giữa pha B | Đứng ngoài | Giá trong vùng suốt đoạn cuối | -0,9%, -1,1% |

Số % lấy từ lần chạy `python scripts/build_replay_scenarios.py` ngày 05/12/2026. Sửa script thì chạy lại script và `pytest -q tests/test_replay_scenarios.py` (test so file JSON với kết quả script).

```bash
python scripts/build_replay_scenarios.py --dry-run   # in tóm tắt, không ghi
python scripts/build_replay_scenarios.py             # ghi web/lib/games/replayScenarios.json
```

### File

| File | Vai trò |
|---|---|
| `wyckoff/replay_bank.py`, `scripts/build_replay_bank.py` | Ngân hàng kịch bản biểu đồ thật, chọn lượt không lặp (`pick_round`), `ReplayBank` đọc lại file khi đổi |
| `wyckoff/web/game_routes.py` | `POST /api/games/replay/round` |
| `web/lib/games/replay.ts` | Kiểu dữ liệu, hằng số (5 ván, 20 giây, 150 ms, +10), `pickRound`, `PATTERN_GUIDE` (tín hiệu, bài học, vì sao chọn khác chưa phù hợp), `achievementsOf`, `titleFor`, kỷ lục |
| `web/lib/games/useCountUp.ts` | Số đếm dần ở màn hoàn thành |
| `web/components/games/replay/ReplayGame.tsx` | Điều phối: sảnh, ván, đồng hồ, tạm dừng, phím tắt, tua, hoàn thành |
| `web/components/games/replay/ReplayLobby.tsx`, `ReplayHud.tsx`, `ReplayActions.tsx`, `ReplayResult.tsx`, `ReplayGuide.tsx`, `ReplayVictory.tsx` | Sảnh chờ, HUD, ba nút, thẻ kết quả, hộp Hướng dẫn, màn hoàn thành |
| `web/components/games/replay/ReplayChart.tsx` | Nến và khối lượng `lightweight-charts`, tua bằng `series.update`, vạch quyết định `FocusMarker`, vùng chưa biết `FutureZone` |
| `web/components/games/GamesHub.tsx` | Trang `/tro-choi` |

## Thám Tử Báo Cáo Tài Chính

Financial Red-Flag Hunter, rèn kỹ năng đọc báo cáo tài chính của khóa Phân tích cơ bản (#93, #100). Kế hoạch duyệt ngày 05/12/2026. Chạy hết ở trình duyệt, không gọi API. Luồng: **sảnh chờ → 5 vụ án → tổng kết**.

**Hồ sơ** (`web/lib/games/redflagCases.ts`): 10 doanh nghiệp **hư cấu** (tên mã hóa, ví dụ Hồ sơ #01: Công ty BĐS Hoàng Hôn), 5 dạng rủi ro, mỗi dạng 2 biến thể. Mỗi hồ sơ có `caseTitle`, `industry`, `timeLimit` (45 giây), số liệu tỷ đồng 4 quý (Q4/2025–Q3/2026), dòng bất thường `suspectRows`, 3 phương án nhiễu và lời của Thanh tra Mamola `investigationNote`. Màn chơi ghi rõ hồ sơ hư cấu, không phải doanh nghiệp thật, không khuyến nghị mua bán.

| Dạng (`kind`) | Điểm mù | Biểu đồ đối chiếu | Bài đọc lại (khóa `co-ban`) |
|---|---|---|---|
| `fake-profit` | Lợi nhuận tăng, CFO âm nặng, phải thu tăng nhanh hơn doanh thu | Cột LNST, CFO; đường khoản phải thu | 4.2 Lợi nhuận so với dòng tiền |
| `inventory` | Tồn kho phình to, doanh thu đi ngang | Cột doanh thu; đường tồn kho chung trục | 3.2 Hàng tồn kho và khoản phải thu |
| `short-funding` | Vay ngắn hạn đầu tư tài sản dài hạn, thanh toán hiện hành < 0,8 lần | Cột nợ vay ngắn hạn, tài sản cố định; đường thanh toán hiện hành | 3.4 Khả năng thanh toán |
| `margin-decay` | Biên gộp giảm 4 quý, LNST tăng nhờ thu nhập khác | Cột LNST, thu nhập khác; đường biên gộp | 2.2 Giá vốn và biên lợi nhuận gộp |
| `clean` | Báo cáo sạch: doanh thu tăng, biên gộp mở rộng, CFO vượt LNST, nợ thấp | Cột LNST, CFO; đường biên gộp | 6.2 Dấu hiệu cảnh báo |

**Bằng chứng số liệu** trong Bản tin Kiểm toán do `evidenceOf` (`web/lib/games/redflag.ts`) tính từ chính bảng của hồ sơ (ví dụ "Khoản phải thu tăng +85,0% (900 tỷ → 1.665 tỷ), doanh thu chỉ tăng +25,0%"), không gõ tay, nên sửa số liệu thì lời giải tự đúng theo. Biên lợi nhuận gộp và hệ số thanh toán hiện hành là dòng in nghiêng tính thêm trên bảng.

**Màn chơi**: thanh trạng thái (cấp bậc, Hạt Mầm, Vụ án N/5, đồng hồ vòng 45 giây đỏ ở 10 giây cuối, tạm dừng, tiến độ 5 vụ); bàn làm việc `lg:grid-cols-12`: cột trái 7 phần là hồ sơ (bảng số liệu sáng dòng khi rê chuột, cột thay đổi 4 quý, biểu đồ đối chiếu dùng lại `ComboChart` của trang Phân tích cơ bản), cột phải 5 phần là **KẾT LUẬN ĐIỀU TRA: ĐÂU LÀ ĐIỂM MÙ LỚN NHẤT?** với 4 tập hồ sơ (thứ tự xáo mỗi lượt) và nút **Dùng kính lúp (-3 Hạt Mầm)**. Điện thoại: xếp dọc, bảng cuộn ngang.

**Luật**: phá án +15 Hạt Mầm; kính lúp (một lần mỗi vụ) loại một phương án sai và viền vàng dòng bất thường, 3 Hạt Mầm trừ vào thưởng của vụ đó (đúng được +12) để điểm không âm; sai hoặc hết giờ +0. Phím A–D hoặc 1–4 chọn, K kính lúp, P tạm dừng; tạm dừng hoặc rời tab thì hồ sơ bị che mờ.

**Kết quả từng vụ**: con dấu **PHÁ ÁN THÀNH CÔNG (+15 Hạt Mầm)** (xanh ngọc) hoặc **BỎ LỌT RỦI RO** (đỏ) đóng lên bìa hồ sơ (`animate-game-stamp`), dòng bất thường được viền vàng; cột phải thành **Bản tin Kiểm toán Mamola**: lựa chọn, điểm mù đúng, 3 câu bằng chứng, nhận xét của Thanh tra Mamola, link bài học, nút **Vụ án tiếp theo →** (Enter).

**Tổng kết**: danh hiệu theo số vụ phá được (0–2 Thực tập sinh, 3–4 Chuyên viên phân tích, 5 Kiểm toán trưởng), số vụ, Hạt Mầm đếm dần, kỷ lục (`localStorage` khóa `mamola.redflag.best`), danh sách vụ kèm dạng rủi ro và bài học, nút **Nhận bộ hồ sơ mới** (ưu tiên hồ sơ chưa gặp, `mamola.redflag.seen`), **Chơi lại bộ này**, **Trò chơi khác**. Hạt Mầm không lưu server, không đổi ra XP, Ngọc hay gói.

| File | Vai trò |
|---|---|
| `web/lib/games/redflagCases.ts` | 10 hồ sơ, nhãn chỉ tiêu, câu phương án |
| `web/lib/games/redflag.ts` | Chọn bộ hồ sơ, xáo phương án, điểm, cấp bậc, dòng bảng, `evidenceOf`, `CHART_SPEC`, `KIND_LESSON`, kỷ lục |
| `web/components/games/redflag/RedFlagGame.tsx` | Điều phối: sảnh, vụ, đồng hồ, kính lúp, tạm dừng, phím tắt, tổng kết |
| `web/components/games/redflag/RedFlagLobby.tsx`, `RedFlagHud.tsx`, `CaseFile.tsx`, `SuspectBoard.tsx`, `CaseBulletin.tsx`, `RedFlagSummary.tsx` | Sảnh chờ, thanh trạng thái, hồ sơ và con dấu, bảng nghi vấn, Bản tin Kiểm toán, tổng kết |
| `web/app/tro-choi/tham-tu-bctc/page.tsx` | Route |
