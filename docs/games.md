# Trò chơi

Roadmap #103. Mục menu **Trò chơi** (icon tay cầm, trước là **Giải đấu**) mở trang `/tro-choi`: 7 trò chơi chứng khoán của Mamola (Thám Tử Báo Cáo Tài Chính thêm ngày 05/12/2026, nhánh `feat/103-tham-tu-bctc`; Đấu Trường Nến Mù cùng ngày, nhánh `feat/103-dau-truong-nen-mu`). Kế hoạch duyệt ngày 05/12/2026, nhánh `feat/103-bat-nhip-song-wyckoff`.

## Nguyên tắc

- Không dùng tiền thật, không khuyến nghị mua bán (bất biến 6): trò chơi chỉ rèn mắt đọc cung cầu theo Wyckoff và kỷ luật. Màn hình chơi ghi rõ "Dữ liệu mô phỏng để luyện đọc mẫu hình Wyckoff, không phải khuyến nghị mua bán".
- Mục Trò chơi hiện với mọi thành viên, mọi gói; phiên chơi thử (#88) không thấy. Trước đây mục Giải đấu chỉ hiện khi có giải sắp mở hoặc đang diễn ra; nay Sidebar không còn gọi `/api/contests` để quyết định hiện menu.
- Đấu trí bảng điện giữ đường dẫn `/giai-dau` để link mời, thẻ chia sẻ, email cũ không hỏng.

## Bảy trò chơi

| # | Trò chơi | Nội dung | Trạng thái |
|---|---|---|---|
| 1 | Đấu trí bảng điện | Giải tháng (#86) và giải nhóm (#102), đổi tên từ Giải đấu | Đang mở, `/giai-dau` |
| 2 | Bắt Nhịp Sóng Wyckoff | Chart Replay Challenge, mục dưới | Đang mở, `/tro-choi/bat-nhip-song` |
| 6 | Thám Tử Báo Cáo Tài Chính | Financial Red-Flag Hunter: soi báo cáo tài chính 4 quý của doanh nghiệp hư cấu, khoanh vùng điểm mù, [mục dưới](#thám-tử-báo-cáo-tài-chính) | Đang mở, `/tro-choi/tham-tu-bctc` |
| 7 | Đấu Trường Nến Mù | Đấu 1v1 với bot trên biểu đồ ẩn danh, 60 nến chạy mỗi giây một nến, [mục dưới](#đấu-trường-nến-mù) | Đang mở, `/tro-choi/dau-truong-nen-mu` |
| 3 | Thám tử Composite Man | Đánh dấu SC, AR, ST, Spring theo thứ tự trên biểu đồ trước khi hết giờ, đối chiếu engine (dùng lại bài tập đánh dấu `wyckoff/exercises.py`) | Sắp ra mắt |
| 4 | Đọc vị dòng tiền | Giá bị che, chỉ thấy khối lượng và biên độ nến: đoán phiên tiếp theo cung hay cầu thắng | Sắp ra mắt |
| 5 | Giữ vững tay chèo | Đặt cắt lỗ, chốt lãi trước khi tua nến, xem quy tắc tự đặt giữ được tài khoản không | Sắp ra mắt |

Menu Trò chơi có mục con: Tất cả trò chơi, Đấu trí bảng điện, Bắt Nhịp Sóng Wyckoff, Thám Tử Báo Cáo Tài Chính, Đấu Trường Nến Mù (`web/components/layout/navItems.ts`). Tiêu đề trang ở `PageTitle.tsx`: trang `/giai-dau*` là "Đấu trí bảng điện".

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

## Đấu Trường Nến Mù

Đấu 1v1 trên một biểu đồ ẩn danh, rèn phản xạ và kỷ luật vào ra lệnh. Kế hoạch duyệt ngày 05/12/2026, nhánh `feat/103-dau-truong-nen-mu`; giai đoạn 1 (đấu với AI) và giai đoạn 2 (thách đấu bạn bè, [bên dưới](#thách-đấu-bạn-bè)) đã làm. Đường dẫn `/tro-choi/dau-truong-nen-mu`, thẻ thứ 7 ở `/tro-choi`, mục con trong menu Trò chơi. Luồng: **sảnh chờ → đếm ngược 3 giây → 60 nến chạy → tổng kết**.

**Luật trận** (`wyckoff/duel.py`, `web/lib/games/duel.ts`):

- 80 nến ngày: 20 nến hiện sẵn, 60 nến chạy, mỗi giây một nến. Đồng hồ `60s → 00s`. Nến đánh số 1–80 ở mọi chỗ (trục biểu đồ "Nến N", HUD `Nến N/80`, nhật ký, sự kiện ở tổng kết); số nến, thời lượng, số lượt ở mọi màn lấy từ `rules` server trả.
- Hai bên cùng vốn, phí mỗi chiều và thuế bán theo `config/paper.yaml` (100.000.000 đ, 0,15%, 0,1%), tối đa 3 lượt Mua và 3 lượt Bán.
- **MUA ALL-IN** (phím B): mua số lô 100 lớn nhất mà tiền mặt trả được cả phí; đang giữ thì không mua thêm. **BÁN HẾT** (phím S). Khớp ở giá đóng cửa của nến đang hiện; lệnh đặt được từ nến 21 tới nến 79. Nút ghi trước hậu quả nếu bấm ngay ("≈ 3.900 cp, trả 99.712.000 đ", "nhận ≈ ..."), "Lượt cuối" khi còn một lượt; lệnh khớp hoặc bị từ chối (hết lượt, đang giữ, tạm dừng, đếm ngược) có dòng phản hồi dưới hai nút.
- Hết giờ: màn **HẾT GIỜ** 1,6 giây ghi khối lượng và giá tự tất toán ở nến 80, rồi sang tổng kết. Hòa khi chênh lợi nhuận dưới 0,1 điểm % (`DRAW_PCT`, cùng số ở server).
- Hết nến thứ 60 thì tự tất toán ở giá đóng cửa nến cuối (không tính lượt Bán). Tài sản = tiền mặt + cổ phiếu theo giá đóng cửa.
- Tiền là số nguyên đồng, phí, thuế làm tròn tới đồng nửa đồng lên như `pct_of`. Đây là ngoại lệ của `.claude/rules/money.md` (giao diện tự tính phí): trận chạy ở trình duyệt nên `lib/games/duel.ts` chép đúng công thức của `Book` ở server; đã đối chiếu từng lệnh của bot trên 6 kịch bản tổng hợp, trùng tới từng đồng. Giai đoạn 2 server chấm lại bằng `Book`.
- Kết quả: chênh % lợi nhuận dưới 0,1 điểm là **HÒA** (+10 Hạt Mầm), cao hơn là **CHIẾN THẮNG** (+20), thấp hơn là **THẤT BẠI** (+5).

**Ba bot** chạy ở server (khác kế hoạch ghi TypeScript: để kiểm bằng pytest trong CI và để giai đoạn 2 chấm lại cùng chỗ). `run_bot` đi lần lượt từng phiên, mỗi bước chỉ đưa cho bot các nến tới phiên đó và đúng một số ngẫu nhiên (seed theo kịch bản và bot), nên cắt dữ liệu tại phiên i thì lệnh tới phiên i không đổi (`tests/test_duel.py::test_bot_khong_look_ahead`). Bot cũng giới hạn 3 Mua, 3 Bán, không mở vị thế ở 3 phiên cuối, tái đấu ra đúng các lệnh cũ.

| Bot | Độ khó | Quy tắc |
|---|---|---|
| Tập sự (`novice`) | Dễ | Mua đuổi nến xanh có thân từ 1,5 lần trung bình 10 phiên (70%) hoặc mua cảm tính (6% mỗi phiên); cắt lỗ muộn -12%, chốt non khi lãi từ 3% (30%), bán cảm tính (4%) |
| Trader Kỷ Luật (`disciplined`) | Vừa | Mua khi đóng cửa vượt đỉnh 10 phiên với khối lượng trên trung bình 20 phiên; cắt lỗ -5%, chốt +10% |
| Composite Man Bot (`composite`) | Khó | Hỗ trợ, kháng cự là đáy, đỉnh của 20 nến đầu. Mua ở Spring (thủng hỗ trợ, khối lượng dưới trung bình, đóng cửa lấy lại hỗ trợ; mức sai là đáy Spring) hoặc SOS (nến tăng đóng cửa vượt kháng cự, khối lượng từ 1,8 lần; mức sai là 98% kháng cự). Bán khi có UTAD (vượt đỉnh 20 phiên rồi đóng cửa lại dưới, khối lượng thấp, đang lãi) hoặc đóng cửa thủng mức sai |

Giao diện theo cùng ngôn ngữ với Thám Tử Báo Cáo Tài Chính (người dùng yêu cầu 05/12/2026), màu nhận diện xanh điện `game-accent`.

**Sảnh chờ** (`DuelLobby`), hai cột như sảnh Thám Tử: cột chính có tên, ba thông số (vốn, 60 giây, 3 Mua · 3 Bán, lấy từ luật server trả), ô luật chấm và phí, danh sách chọn đối thủ (`role="radiogroup"`, phím mũi tên đổi đối thủ; mỗi thẻ có tên, nhãn độ khó Dễ / Vừa / Khó, sao, Cắt lỗ và Chốt lời tách nhãn để so nhanh), nút **Vào trận** và Hạt Mầm; cột phụ có cách chơi 3 bước, quy tắc của đối thủ đang chọn (bảng Vào lệnh, Cắt lỗ, Chốt lời khớp với bot ở `wyckoff/duel.py`), thành tích (thắng, hòa · thua, kỷ lục % lợi nhuận), thẻ Thách đấu bạn bè (nút Tạo phòng thách đấu, ô nhập mã `DUEL-XXXXX`), ghi chú. Trận kế tiếp được tải sẵn khi mở sảnh nên bấm **Vào trận** là chơi ngay; bấm lúc đang tải thì chờ đúng lượt tải đó.

**Sàn đấu** (`DuelGame`): thanh trạng thái (`DuelHud`, kiểu HUD của Thám Tử: ô icon, tên, Nến N/80 và trạng thái Sắp bắt đầu / Đang chạy / Tạm dừng / Hết giờ; % lãi lỗ và tài sản của Bạn và đối thủ hai bên đồng hồ vòng 60 giây, đỏ ở 10 giây cuối; nút tạm dừng; dải Thế trận là thanh kéo co lệch 5% bề rộng cho mỗi điểm % chênh lệch, tối đa 45%, kèm "Bạn dẫn 1,23 điểm %"); bàn đấu `lg:grid-cols-12`: cột trái 8 phần là biểu đồ có đầu khung "MÃ ẨN DANH" (`DuelChart`: khung cố định 80 phiên, thêm nến bằng `series.update`, mũi tên đậm `MUA @ 24.55` / `BÁN @ 28.20` của người chơi, mũi tên nhỏ màu `game-accent` của đối thủ, đường "Giá vốn" vàng khi đang giữ); thông báo ngắn icon `Zap` khi đối thủ khớp lệnh, đếm ngược trong vòng tròn; cột phải 4 phần là bàn lệnh (`DuelControls`: tiêu đề **RA LỆNH: MUA HAY BÁN?**, ô vị thế "100% tiền mặt" hoặc "Đang giữ ... lãi lỗ tạm tính", hai nút lớn có ô phím B / S, chấm số lượt còn lại và lý do khi bị khóa) và Nhật ký trận (`DuelLog`, lệnh hai bên mới nhất ở trên, chỉ màn rộng). Điện thoại: bàn lệnh dính ở đáy màn, đồng hồ nhỏ nổi phía trên. Giá hiển thị kiểu bảng điện (`fmtBoardPrice`), tiền đủ đồng. Phím P hoặc Esc tạm dừng, rời tab tự tạm dừng, biểu đồ bị che khi tạm dừng; hộp tạm dừng có **Tiếp tục** và **Bỏ trận** (không tính kết quả; lượt đấu phòng chưa ghi nên vào lại đấu từ đầu). Đang đấu phòng mà đóng tab, tải lại thì trình duyệt hỏi trước. Nhật ký ghi lý do lệnh của bot. Dòng miễn trừ: "Dữ liệu lịch sử để luyện phản xạ, không phải khuyến nghị mua bán".

**Tổng kết** (`DuelSummary`, thẻ căn giữa như tổng kết Thám Tử): biểu tượng, CHIẾN THẮNG / HÒA / THẤT BẠI, câu giải thích bằng số (lợi nhuận hai bên, chênh bao nhiêu điểm % hoặc luật hòa; đã trừ phí, thuế; giá tự tất toán), ba chỉ số đếm dần (lợi nhuận của bạn, của đối thủ, Hạt Mầm kèm tổng; pháo giấy màu token khi thắng hoặc lập kỷ lục, tắt khi giảm chuyển động); bảng đối chiếu tài sản cuối, lệnh đã dùng, phí và thuế đã trả, pha xử lý đỉnh nhất (cặp Mua → Bán có tỷ suất cao nhất, tính cả phí thuế); công bố mã, khoảng ngày, nhóm kịch bản, % giá 60 nến chạy, pha cuối đoạn và các sự kiện engine ghi nhận (Spring · nến 34...), ngày hiển thị `dd/mm/yyyy`, kịch bản tổng hợp ghi "Mã mô phỏng"; biểu đồ cả trận với lệnh hai bên; nút **Trận mới** (biểu đồ chưa chơi, cùng bot), **Đấu lại biểu đồ này** (đã biết diễn biến nên không cộng Hạt Mầm, không tính thành tích), **Đổi đối thủ**, **Trò chơi khác**. Hạt Mầm (`mamola.duel.seeds`), thành tích (`mamola.duel.record`), kịch bản đã chơi (`mamola.duel.seen`, 1.000 mã gần nhất) lưu `localStorage`, không lưu server, không đổi ra XP, Ngọc hay gói.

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

`POST /api/games/duel/round` (đã đăng nhập), thân `{"seen": [mã kịch bản đã chơi]}` (tối đa 3.000). Trả `{source, scenario, total, unseen}`: `source` là `real` hoặc `synthetic`; `scenario` gồm 80 nến, thông tin công bố, `bots` (lệnh và tài sản cuối của cả ba bot, tiền bằng đồng) và `rules` (vốn, phí, thuế, lô, số lượt, 20 + 60 nến). Chọn nhóm ngẫu nhiên trong các nhóm còn kịch bản chưa chơi rồi chọn trong nhóm; chơi hết thì chơi lại. Chỉ đọc, không cần `confirm`.

| File | Vai trò |
|---|---|
| `wyckoff/duel.py` | Luật (`DuelRules` từ `PaperConfig`), sổ lệnh `Book`, ba bot, `run_bot`, `with_bots`, kịch bản tổng hợp |
| `wyckoff/duel_bank.py`, `scripts/build_duel_bank.py` | Ngân hàng biểu đồ thật, `pick_one`, `DuelBank` (đọc lại file khi đổi, chưa có file thì kịch bản tổng hợp) |
| `wyckoff/web/game_routes.py` | `POST /api/games/duel/round`, route phòng thách đấu |
| `wyckoff/duel_rooms.py` | Phòng thách đấu: bảng `game_duels`, `game_duel_entries`, `DuelRoomStore`, tin cho bảng tin giải nhóm |
| `web/lib/games/duel.ts` | Kiểu dữ liệu, `buyAll`, `sellAll`, `botBookAt`, `navOf`, chấm trận, pha xử lý đỉnh nhất, thông tin bot, `localStorage` |
| `web/components/games/duel/DuelGame.tsx` | Điều phối: tải sẵn, đếm ngược, nến chạy, tạm dừng, bỏ trận, phím tắt, phản hồi lệnh, thông báo đối thủ, hết giờ và tất toán, gửi lượt đấu phòng (Gửi lại khi lỗi) |
| `web/components/games/duel/DuelLobby.tsx`, `DuelHud.tsx`, `DuelChart.tsx`, `DuelControls.tsx`, `DuelSummary.tsx` | Sảnh chờ, thanh trạng thái, biểu đồ, bàn lệnh và nhật ký trận, tổng kết |
| `web/components/games/duel/DuelRoom.tsx` | Thẻ tạo phòng sau trận, sảnh phòng `?phong=`, bảng của phòng, ô nhập mã |
| `web/app/tro-choi/dau-truong-nen-mu/page.tsx` | Route |
| `tests/test_duel.py` | Luật khớp lệnh, bot không look-ahead và đúng luật, kịch bản, API |
| `tests/test_duel_rooms.py` | Chấm lại nhật ký lệnh, phòng, bóng ma, một lượt mỗi người, tạo trước chủ phòng đấu sau, hết hạn, giải nhóm, API |

### Thách đấu bạn bè

Giai đoạn 2, cùng nhánh, làm ngày 05/12/2026. Đấu **không đồng thời** trên đúng một biểu đồ, ai đấu trước cũng được. Tạo phòng theo hai cách:

- **Tạo trước ở sảnh chờ** (người dùng yêu cầu 05/12/2026: không cần đấu bot trước): thẻ Thách đấu bạn bè có nút **Tạo phòng thách đấu**, server chọn một biểu đồ chưa chơi (gửi kèm danh sách đã chơi như `round`), cấp mã rồi mở sảnh phòng. Chủ phòng gửi mã, đấu lượt của mình lúc nào cũng được trong 7 ngày.
- **Sau một trận với bot**: màn tổng kết có thẻ **Tạo phòng thách đấu**, lượt của chủ phòng là trận vừa chơi.

Bóng ma của người nhận là chủ phòng; chủ phòng chưa đấu thì người nhận đấu một mình (HUD ghi "… (chưa đấu)"), màn tổng kết là **ĐÃ GHI KẾT QUẢ**, chưa cộng Hạt Mầm. Chủ phòng đấu sau thì bóng ma là người đã đấu trước nhất; server điền kết quả cho mọi người đã đấu (luôn so với chủ phòng) và báo từng người.

1. Tạo từ trận với bot: Trình duyệt gửi mã kịch bản và nhật ký lệnh (`[{i, side}]`, chỉ Mua, Bán); server tìm lại kịch bản (`DuelBank.find`, ngân hàng hoặc tổng hợp), **chấm lại** bằng `Book` (`wyckoff/duel.py::score_orders`: phiên trong 20..78 không giảm, mỗi lệnh phải khớp được, tất toán ở nến cuối) rồi lưu bản chụp 80 nến và luật vào phòng, cấp mã `DUEL-XXXXX` (5 ký tự, bỏ I, L, O, 0, 1). Kết quả do trình duyệt tự tính không được tin.
2. Bạn bè mở link `/tro-choi/dau-truong-nen-mu?phong=DUEL-XXXXX` hoặc nhập mã ở sảnh chờ. Sảnh phòng có tên chủ phòng (biệt danh giải đấu, chưa có thì "Nhà đầu tư"), luật, hạn nhận và bảng của phòng; người chưa đấu không thấy lợi nhuận của ai (`?` trên bảng) để không lộ mục tiêu.
3. **Nhận thách đấu** (chủ phòng: **Đấu lượt của bạn**): trận chạy như với bot, đối thủ là **bóng ma** chạy lại lệnh của chủ phòng theo từng nến (thanh VS, mốc lệnh trên biểu đồ, thông báo "… vừa MUA"). Hết nến thì gửi nhật ký lệnh, server chấm lại, so với chủ phòng (hòa khi chênh dưới 0,1 điểm %) và lưu; màn tổng kết hiện bảng của phòng thay cho nút Tái đấu.
4. Mỗi người (cả chủ phòng) đấu một phòng một lần; phòng nhận thách đấu 7 ngày (`OPEN_DAYS`), hết hạn vẫn xem được bảng. Mỗi người tạo tối đa 30 phòng một ngày (`DAILY_MAX`) và 20 lần một giờ (giới hạn tần suất của route). Hạt Mầm vẫn chỉ lưu ở trình duyệt.

**Giải nhóm**: nút **Thách đấu 1v1** ở `/giai-dau/nhom/<mã>` (giải chưa bắt đầu hoặc đang chạy) mở trò chơi với `?giai=<mã>`; nút tạo phòng ở sảnh và thẻ sau trận đổi thành gửi tới giải (gửi `league` kèm `confirm: true`, người ngoài giải nhận 404). Thành viên khác nhận chuông `duel_challenge`; bảng tin giải có tin `duel:` khi mở phòng và mỗi lượt đấu xong. Chủ phòng nhận chuông `duel_result` mỗi lượt đấu (chưa đấu thì "tới lượt bạn đấu"); chủ phòng đấu sau thì người đã đấu nhận `duel_result` kết quả của mình ([thông báo](notifications.md#giải-nhóm)). Câu chữ chỉ có biệt danh, mã phòng, thắng / thua / hòa.

| Bảng | Cột |
|---|---|
| `game_duels` | `code` (duy nhất), `owner_key`, `league_id` (giải nhóm hoặc trống), `scenario` (JSON 80 nến và thông tin công bố, không lệnh bot), `rules` (JSON), `created`, `expires` |
| `game_duel_entries` | `duel_id`, `user_key`, `role` (`owner`, `guest`), `orders`, `fills` (JSON, tiền bằng đồng), `final_nav` (đồng), `roi_pct`, `outcome` (của người nhận so với chủ phòng), `created`; duy nhất theo (`duel_id`, `user_key`) |

| Route | Việc |
|---|---|
| `POST /api/games/duels` | Thân `{scenarioId, orders, league?, confirm?}` (từ trận với bot) hoặc `{seen, league?, confirm?}` (tạo trước, server chọn biểu đồ): tạo phòng, trả phòng như route xem; lệnh sai 422, giải không phải của mình 404, gắn giải thiếu `confirm` 400 |
| `GET /api/games/duels/{mã}` | Phòng: `scenario`, `rules`, `owner.played`, `ghost` (biệt danh, vai, lệnh của đối thủ; null khi chưa ai để đấu cùng), `entries` (biệt danh, vai, % lợi nhuận và tài sản cuối khi người xem đã đấu, kết quả so với chủ phòng), `played`, `open`, `league` |
| `POST /api/games/duels/{mã}/play` | Thân `{orders}`: một lượt đấu (cả chủ phòng chưa đấu), kèm `result` (kết quả so với bóng ma, null khi chưa có; % hai bên); đã đấu, hết hạn 409 |
