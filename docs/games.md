# Trò chơi

Roadmap #103. Mục menu **Trò chơi** (icon tay cầm, trước là **Giải đấu**) mở trang `/tro-choi`: **Sảnh Gieo Hạt** (thêm ngày 06/12/2026, nhánh `feat/103-sanh-gieo-hat`, [mục dưới](#sảnh-gieo-hạt)) với 9 trò chơi chứng khoán của Mamola (Vòng Quay Khủng Hoảng thêm ngày 06/12/2026, nhánh `feat/103-vong-quay-khung-hoang`; Thám Tử Báo Cáo Tài Chính thêm ngày 05/12/2026, nhánh `feat/103-tham-tu-bctc`; Đấu Trường Nến Mù cùng ngày, nhánh `feat/103-dau-truong-nen-mu`; Dự Đoán Phiên Mai cùng ngày, nhánh `feat/103-du-doan-phien-mai`). Kế hoạch duyệt ngày 05/12/2026, nhánh `feat/103-bat-nhip-song-wyckoff`.

## Nguyên tắc

- Không dùng tiền thật, không khuyến nghị mua bán (bất biến 6): trò chơi chỉ rèn mắt đọc cung cầu theo Wyckoff và kỷ luật. Màn hình chơi ghi rõ "Dữ liệu mô phỏng để luyện đọc mẫu hình Wyckoff, không phải khuyến nghị mua bán".
- Mục Trò chơi hiện với mọi thành viên, mọi gói; phiên chơi thử (#88) không thấy. Trước đây mục Giải đấu chỉ hiện khi có giải sắp mở hoặc đang diễn ra; nay Sidebar không còn gọi `/api/contests` để quyết định hiện menu.
- Đấu trí bảng điện giữ đường dẫn `/giai-dau` để link mời, thẻ chia sẻ, email cũ không hỏng.
- **Popup kết quả sau mỗi lượt** (09/12/2026): Bắt Nhịp Sóng, Thám Tử, Cân Định Giá, Tín Hiệu Vĩ Mô và Bản Lĩnh Vào Lệnh hiện kết quả từng lượt trong hộp thoại thay vì thẻ tại chỗ, khung chung `web/components/games/common/RoundResultModal.tsx`: dải trạng thái (đúng, chưa đúng, hết giờ) kèm điểm hay Hạt Mầm, thân cuộn được, nút đi tiếp ở chân hộp (Enter), giữ focus trong hộp, khóa cuộn trang phía sau. Nút "Xem lại" (hoặc Esc, bấm ra ngoài) thu hộp thành thanh nổi ở đáy để nhìn bàn chơi (biểu đồ lộ 15 phiên, hồ sơ, cân, bàn điều hành), mở lại hoặc đi tiếp từ thanh. Bắt Nhịp Sóng mở hộp trễ 0,9 giây để hiệu ứng trên biểu đồ kịp hiện. Nút chọn đáp án giữ chỗ ở trạng thái khóa nên bàn chơi không nhảy. Dự Đoán Phiên Mai (chấm hôm sau) và Đấu Trường Nến Mù (giao dịch liên tục) không có popup từng lượt; Vòng Quay từ luật bản 2 (23/12/2026) hiện kết quả ngay trên vòng quay; Thống Đốc từ 23/12/2026 hiện kết quả ngay trên bàn chơi.

## Mười ba trò chơi

| # | Trò chơi | Nội dung | Trạng thái |
|---|---|---|---|
| 1 | Đấu trí bảng điện | Giải tháng (#86) và giải nhóm (#102), đổi tên từ Giải đấu | Đang mở, `/giai-dau` |
| 2 | Bắt Nhịp Sóng Wyckoff | Chart Replay Challenge, mục dưới | Đang mở, `/tro-choi/bat-nhip-song` |
| 6 | Thám Tử Báo Cáo Tài Chính | Financial Red-Flag Hunter: soi báo cáo tài chính 4 quý của doanh nghiệp hư cấu, khoanh vùng điểm mù, [mục dưới](#thám-tử-báo-cáo-tài-chính) | Đang mở, `/tro-choi/tham-tu-bctc` |
| 7 | Đấu Trường Nến Mù | Đấu 1v1 với bot trên biểu đồ ẩn danh, 60 nến chạy mỗi giây một nến, [mục dưới](#đấu-trường-nến-mù) | Đang mở, `/tro-choi/dau-truong-nen-mu` |
| 8 | Dự Đoán Phiên Mai | Daily Market Pulse: phiếu 3 câu mỗi phiên (VN-Index, nhóm ngành hút tiền, thanh khoản HOSE), chốt sổ 08:45, chấm sau 15:15, [mục dưới](#dự-đoán-phiên-mai) | Đang mở, `/tro-choi/du-doan-phien-mai` |
| 9 | Vòng Quay Khủng Hoảng | Market Cycle Survivor: giám đốc quỹ 1 tỷ đồng qua 8 quý của một chu kỳ kinh tế hư cấu, đoán pha trên vòng quay, chia vốn vào 4 lớp tài sản, xử lý cú sốc 10 giây, [mục dưới](#vòng-quay-khủng-hoảng) | Đang mở, `/tro-choi/vong-quay-khung-hoang` |
| 10 | Cân Định Giá: Đắt Hay Rẻ? | Valuation Scale: đọc P/E, P/B, tăng trưởng lợi nhuận, ROE so với ngành của doanh nghiệp hư cấu, chốt Rẻ / Hợp lý / Đắt trong 60 giây, [mục dưới](#cân-định-giá-đắt-hay-rẻ) | Đang mở, `/tro-choi/can-dinh-gia` |
| 11 | Thống Đốc Ngân Hàng: Cân Bằng Lãi Suất | Gạt cần lãi suất qua 6 quý giữ ba người dân cùng yên (việc làm, giá cả, giá đô la); lãi suất có độ trễ một quý; tin ngẫu nhiên hoặc khủng hoảng 2008, 2022, [mục dưới](#thống-đốc-ngân-hàng) | Đang mở, `/tro-choi/thong-doc` |
| 12 | Tín Hiệu Vĩ Mô: Sóng Ngành Nào Lên? | 5 bản tin vĩ mô khẩn, chọn 1 trong 3 nhóm ngành hưởng lợi mạnh nhất trong 45 giây, xem chuỗi truyền dẫn, điểm Combo Streak, [mục dưới](#tín-hiệu-vĩ-mô) | Đang mở, `/tro-choi/tin-hieu-vi-mo` |
| 13 | Thử Thách Bản Lĩnh Vào Lệnh | Tactical Order Simulator: 3 lệnh mỗi ván (phiên ATO, liên tục, ATC), chọn Mua/Bán, LO/ATO/ATC/MP, giá, khối lượng, Tiền mặt hay Margin và luận điểm trong 60 giây, chấm 4 trụ cột, [mục dưới](#thử-thách-bản-lĩnh-vào-lệnh) | Đang mở, `/tro-choi/ban-linh-vao-lenh` |
| 3 | Thám tử Composite Man | Đánh dấu SC, AR, ST, Spring theo thứ tự trên biểu đồ trước khi hết giờ, đối chiếu engine (dùng lại bài tập đánh dấu `wyckoff/exercises.py`) | Sắp ra mắt |
| 4 | Đọc vị dòng tiền | Giá bị che, chỉ thấy khối lượng và biên độ nến: đoán phiên tiếp theo cung hay cầu thắng | Sắp ra mắt |
| 5 | Giữ vững tay chèo | Đặt cắt lỗ, chốt lãi trước khi tua nến, xem quy tắc tự đặt giữ được tài khoản không | Sắp ra mắt |

Menu Trò chơi có mục con: Tất cả trò chơi, Đấu trí bảng điện, Bắt Nhịp Sóng Wyckoff, Thám Tử Báo Cáo Tài Chính, Đấu Trường Nến Mù, Dự Đoán Phiên Mai, Vòng Quay Khủng Hoảng, Cân Định Giá, Thống Đốc Ngân Hàng, Tín Hiệu Vĩ Mô (`web/components/layout/navItems.ts`). Tiêu đề trang ở `PageTitle.tsx`: trang `/giai-dau*` là "Đấu trí bảng điện".

## Bắt Nhịp Sóng Wyckoff

Luồng: **sảnh chờ → chơi → kết quả từng ván → hoàn thành**. Phong cách tối, xanh ngọc (`pos`) cho hành động chính, xanh điện (`game-accent`) cho điểm quyết định, vàng (`medal-gold`) cho Hạt Mầm, đỏ san hô (`neg`) cho sai; icon `lucide-react`, không emoji.

**Sảnh chờ: Mission Briefing** (`ReplayLobby`, ưu tiên điện thoại, nâng cấp 07/12/2026): tên, câu giới thiệu, ô Mục tiêu, ba con số (5 ván, 20 giây, +10 Hạt Mầm), nút **Bắt đầu thử thách** (Enter) và kỷ lục nằm ngay màn đầu, rồi bảng luật chấm. Cột phải: 3 bước chơi có icon (Đọc biểu đồ, Ra quyết định, Xem thị trường trả lời), thanh **Chu kỳ Wyckoff** 4 đoạn (Tích lũy → Đẩy giá → Phân phối → Đè giá; rê chuột, focus hoặc chạm một đoạn để đọc giải thích ngắn, ô giải thích giữ chiều cao cố định), các mẫu hình và ghi chú.

**Battle Bar** (`ReplayHud`, trải hết chiều ngang trên biểu đồ và buồng lái): tên, Ván N/5; 5 đoạn năng lượng xiên (xanh khi đúng, đỏ khi chưa đúng, đoạn đang chơi vơi dần theo đồng hồ, đỏ ở 5 giây cuối); ô **Chuỗi Nx** (từ 2 ván liền phát sáng vàng, ngọn lửa nảy khi tăng); ô Hạt Mầm của lượt ("+10" bay lên khi cộng) kèm số dư ví chung (`useSeedWallet`, cộng khi kết thúc lượt); đồng hồ vòng tròn 20 giây; nút Hướng dẫn, Tạm dừng. Nút quay lại Sảnh Gieo Hạt nằm ngay trên (`BackToLobby` của `app/tro-choi/layout.tsx`). Desktop: biểu đồ khoảng 68% chiều ngang, buồng lái (ba phím, thẻ kết quả) bên phải; điện thoại, tablet: xếp dọc, chỉ số xuống hàng riêng.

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

- Hạt Mầm của lượt cộng vào ví chung ở server ([Sảnh Gieo Hạt](#sảnh-gieo-hạt), tối đa 50 mỗi lượt, 10 lượt có thưởng mỗi ngày; Chơi lại bộ này không cộng); kỷ lục lưu ở trình duyệt (`localStorage`, khóa `mamola.replay.best`). Hạt Mầm không đổi ra XP, Ngọc của Hành trình hay gói; không có nút âm thanh vì trò chơi chưa có âm thanh.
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

**Sảnh chờ** (`RedFlagLobby`, nâng cấp 08/12/2026): ba con số (5 vụ án, 45 giây mỗi vụ, tối đa +75 Hạt Mầm), nút **Mở hồ sơ điều tra**, luật chấm, 3 huy hiệu cấp bậc (Tập sự, Chuyên viên phân tích, Kiểm toán trưởng) mở khóa theo số vụ phá được nhiều nhất trong một lượt (`localStorage` `mamola.redflag.solved`) và 3 công cụ điều tra.

**Màn chơi**: thanh điều tra (cấp bậc, Hạt Mầm của lượt và số dư ví, đồng hồ 45 giây có thanh năng lượng: hổ phách từ 10 giây, đỏ từ 5 giây, đập nhịp; tạm dừng; 5 thẻ hồ sơ sáng đèn xanh hoặc đỏ theo kết quả). Bàn làm việc chia 55/45 khi khung rộng từ 896px (container query), hẹp hơn xếp dọc. Trái: tài liệu kiểm toán `CASE #NN`, bảng chia nhóm Kết quả kinh doanh, Cân đối kế toán, Lưu chuyển tiền tệ, Chỉ số thanh toán; cột **4 quý** tô màu theo chiều tăng giảm (không phán tốt xấu); biểu đồ đối chiếu dùng lại `ComboChart`. Phải: **KẾT LUẬN ĐIỀU TRA** với 4 thẻ (thứ tự xáo mỗi lượt) và nút **Dùng kính lúp (-3 Hạt Mầm)**.

**Đèn chiếu manh mối**: rê chuột hoặc focus vào một phương án thì 1–2 dòng của phương án đó (`OPTION_ROWS`, theo câu chữ, không theo đáp án) sáng lên kèm chấm nháy. Màn cảm ứng có nút soi riêng ở mỗi thẻ (chạm thẻ là chốt án), số của các dòng hiện ngay dưới thẻ.

**Luật**: phá án +15 Hạt Mầm; kính lúp (một lần mỗi vụ) loại một phương án sai và viền vàng dòng bất thường, 3 Hạt Mầm trừ vào thưởng của vụ đó (đúng được +12) để điểm không âm; sai hoặc hết giờ +0. Phím A–D hoặc 1–4 chọn, K kính lúp, P tạm dừng; tạm dừng hoặc rời tab thì hồ sơ bị che mờ.

**Kết quả từng vụ**: con dấu **PHÁ ÁN THÀNH CÔNG** hoặc **BỎ LỌT RỦI RO** (`--color-game-solved`, `--color-game-missed`) đóng lên bìa hồ sơ; đúng thì hạt bay lên ô Hạt Mầm. Dòng bằng chứng được khóa sáng trên bảng, gắn nhãn **Bằng chứng** (đúng), **Red-Flag** (bỏ lọt) hoặc **Khỏe** (hồ sơ sạch). Cột phải: thẻ chọn sai rung nhẹ, đáp án, khung **Thanh tra Mamola nhận xét** (3 câu bằng chứng và lời bình), link bài học, nút **Vụ án tiếp theo →** (Enter).

**Tổng kết**: danh hiệu theo số vụ phá được (0–2 Tập sự, 3–4 Chuyên viên phân tích, 5 Kiểm toán trưởng), số vụ, Hạt Mầm đếm dần, XP (bằng số Hạt Mầm server vừa cộng, tính cấp ở Sảnh), kỷ lục (`localStorage` khóa `mamola.redflag.best`), thanh thăng hạng, 5 thẻ vụ án (trạng thái, nhãn Red-Flag `KIND_TAG`, bài học), nút **Chơi lại bộ hồ sơ mới** (ưu tiên hồ sơ chưa gặp, `mamola.redflag.seen`), **Chơi lại bộ này** (không cộng Hạt Mầm), **Chơi trò khác**. Hạt Mầm của lượt cộng vào ví chung ở server ([Sảnh Gieo Hạt](#sảnh-gieo-hạt), tối đa 75 mỗi lượt, 10 lượt có thưởng mỗi ngày); kính lúp đổi ở cửa hàng của Sảnh thì dùng không bị trừ điểm. Không đổi ra XP, Ngọc hay gói.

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

**Tổng kết** (`DuelSummary`, thẻ căn giữa như tổng kết Thám Tử): biểu tượng, CHIẾN THẮNG / HÒA / THẤT BẠI, câu giải thích bằng số (lợi nhuận hai bên, chênh bao nhiêu điểm % hoặc luật hòa; đã trừ phí, thuế; giá tự tất toán), ba chỉ số đếm dần (lợi nhuận của bạn, của đối thủ, Hạt Mầm kèm tổng; pháo giấy màu token khi thắng hoặc lập kỷ lục, tắt khi giảm chuyển động); bảng đối chiếu tài sản cuối, lệnh đã dùng, phí và thuế đã trả, pha xử lý đỉnh nhất (cặp Mua → Bán có tỷ suất cao nhất, tính cả phí thuế); công bố mã, khoảng ngày, nhóm kịch bản, % giá 60 nến chạy, pha cuối đoạn và các sự kiện engine ghi nhận (Spring · nến 34...), ngày hiển thị `dd/mm/yyyy`, kịch bản tổng hợp ghi "Mã mô phỏng"; biểu đồ cả trận với lệnh hai bên; nút **Trận mới** (biểu đồ chưa chơi, cùng bot), **Đấu lại biểu đồ này** (đã biết diễn biến nên không cộng Hạt Mầm, không tính thành tích), **Đổi đối thủ**, **Trò chơi khác**. Hạt Mầm cộng vào ví chung ở server ([Sảnh Gieo Hạt](#sảnh-gieo-hạt), tối đa 20 mỗi trận, 20 trận có thưởng mỗi ngày), thành tích (`mamola.duel.record`), kịch bản đã chơi (`mamola.duel.seen`, 1.000 mã gần nhất) lưu `localStorage`, không lưu server, không đổi ra XP, Ngọc hay gói.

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

## Dự Đoán Phiên Mai

Daily Market Pulse, trò điểm danh hằng ngày. Kế hoạch duyệt ngày 05/12/2026, nhánh `feat/103-du-doan-phien-mai`. Đường dẫn `/tro-choi/du-doan-phien-mai`, thẻ thứ 8 ở `/tro-choi`, mục con trong menu Trò chơi, banner nhắc ở trang Hôm nay và `/thi-truong`. Giao diện cùng bố cục với Thám Tử Báo Cáo Tài Chính (người dùng yêu cầu 05/12/2026). Luồng: **sảnh chờ → bàn dự đoán (3 câu) → xem lại phiếu → Gieo Hạt → phiếu đã gieo → màn Trả kết quả** sau khi phiên được chấm.

**Phiếu 3 câu** cho phiên giao dịch kế tiếp (`config/pulse.yaml`, `wyckoff/pulse.py`):

| Câu | Lựa chọn | Chấm sau phiên |
|---|---|---|
| VN-Index phiên mai sẽ đóng cửa như thế nào? | Xanh tăng điểm, Đi ngang / Tham chiếu, Đỏ giảm điểm | Thay đổi điểm đóng cửa so với phiên trước: trên +2 là Xanh, dưới -2 là Đỏ, từ -2 đến +2 là Đi ngang (`index_flat_points`) |
| Nhóm ngành nào sẽ hút dòng tiền mạnh nhất phiên mai? | Ngân hàng, Chứng khoán, Bất động sản, Thép & Vật liệu | Nhóm có tổng giá trị giao dịch (giá đóng cửa × khối lượng các mã trong rổ) tăng mạnh nhất so với phiên trước; bằng nhau thì cả hai nhóm đều đúng. Rổ mã ở `sectors`, mã thiếu trong `cache/` thì bỏ qua |
| Thanh khoản sàn HOSE phiên mai sẽ ra sao so với hôm nay? | Bùng nổ, Tương đương hôm nay, Sụt giảm / Cạn cung | Khối lượng khớp của VN-Index (cột volume trong `cache/VNINDEX_1D.csv`): trên +10% Bùng nổ, dưới -10% Sụt giảm, còn lại Tương đương (`volume_band_pct`) |

Thưởng (`rewards`): đúng 1 câu +5, đúng 2 câu +15, đúng cả 3 câu +30 Hạt Mầm kèm huy hiệu **Nhà Tiên Tri Phố Wall**. Sai không trừ điểm.

### Cửa sổ phiếu

Giờ Việt Nam, ngày nghỉ theo `config/holidays.yaml` (`wyckoff/paper/calendar.py`):

- Phiếu của phiên T mở lúc 15:00 (`open_at`) của phiên giao dịch liền trước T và chốt sổ lúc **08:45** (`lock_at`) sáng phiên T. Thứ Bảy, Chủ nhật, ngày nghỉ thì phiên kế tiếp là ngày giao dịch đầu tiên sau đó (ví dụ tối thứ Sáu đếm ngược tới 08:45 thứ Hai).
- Từ 08:45 tới 15:00 của một phiên không có phiếu mở: phiếu phiên đó đã khóa, phiếu phiên sau chưa mở. Sảnh hiện đồng hồ tới giờ mở.
- Trong cửa sổ mở, người chơi đổi lựa chọn bao nhiêu lần cũng được; quá 08:45 thì server trả 409. Đồng hồ đếm ngược theo giờ server (`now` trong phản hồi).

### Chấm và Hạt Mầm

Sớm nhất 15:15 (`results_at`), khi `cache/` đã có nến VN-Index của phiên T: `PulseStore.settle` ghi đáp án vào `pulse_results`, số câu đúng và Hạt Mầm vào từng phiếu, một dòng vào sổ `game_seeds` (`ref = pulse:<ngày>`, duy nhất theo người dùng nên chấm lại không cộng hai lần) và chuông `pulse_result` (nhóm Giải đấu). Server tự chấm khi có người mở trang hoặc banner sau giờ đó; lịch trên VM chấm cho mọi người ([bên dưới](#lịch-chấm)).

`game_seeds` là sổ Hạt Mầm chung ở server, chỉ thêm dòng (`source`: `pulse`, `pulse_sim`). Từ ngày 06/12/2026 mọi trò ghi vào sổ này ([Sảnh Gieo Hạt](#sảnh-gieo-hạt)): `welcome`, `quest`, `store` (số âm), `replay`, `redflag`, `duel`, `cycle`.

**Bản tin phiên** (3 dòng: VN-Index, khối lượng khớp HOSE, nhóm ngành mạnh nhất / yếu nhất và giá trị giao dịch) viết theo mẫu từ số liệu phiên gần nhất, không gọi LLM. Không có dòng khối ngoại vì `cache/` không có số liệu này.

**Tỷ lệ cộng đồng** tính từ phiếu thật của phiên đang mở; dưới 20 phiếu (`crowd_min_votes`) thì không hiện tỷ lệ. **Tiên Tri Tuần**: tỷ lệ câu đúng trong tuần (thứ Hai – Chủ nhật, tuần này chưa chấm phiên nào thì lấy tuần trước), cần ít nhất 3 phiên đã chấm (`board_min_sessions`, ít hơn nếu tuần mới có ít phiên), Top 5 (`board_size`), người xem ngoài Top 5 thì thêm dòng của mình. Tên là biệt danh giải đấu (#86), chưa đặt thì "Người chơi ẩn danh"; không có email, tên đăng nhập.

### Máy phát triển

`WYCKOFF_PULSE_DEV=1` (chỉ máy phát triển):

- Nút **[Test] Giả lập đóng cửa phiên & Trả thưởng** ở góc trái dưới. Server tạo kết quả ngẫu nhiên (mỗi câu một nửa khả năng trùng lựa chọn), cộng Hạt Mầm với `source = 'pulse_sim'`, mở màn Trả kết quả. Không ghi `pulse_results`, không đổi phiếu thật, không vào bảng xếp hạng.
- Tỷ lệ cộng đồng và bảng tuần dùng số liệu mẫu (`SAMPLE_CROWD`, `SAMPLE_BOARD`) khi chưa có dữ liệu thật, luôn ghi "Số liệu mẫu (máy phát triển)".

Tắt cờ thì route `/simulate` trả 404 và không có số liệu mẫu.

### Giao diện

Cùng bố cục Thám Tử Báo Cáo Tài Chính (`web/components/games/pulse/`):

- **Sảnh chờ** (`PulseLobby`): tên, chuỗi điểm danh, ba thông số, luật chấm, đồng hồ chốt sổ, nút **Mở phiếu dự đoán**, cách chơi, bậc thưởng.
- Sảnh và phiếu đã gieo có cột phải `lg:col-span-4`: **Tiên Tri Tuần**, **5 phiên dự đoán gần nhất** (ngày, đúng N/3, Hạt Mầm).
- **Bàn dự đoán**: thanh trạng thái `PulseHud` (Câu N/3, chuỗi, Hạt Mầm, đồng hồ đỏ ở 10 phút cuối, tiến độ 3 câu bấm để quay lại). Bên trái 7 cột là **Hồ sơ phiên** (`PulseDossier`: bản tin, dòng liên quan tới câu đang mở viền vàng, diễn biến giá 4 nhóm ngành). Bên phải 5 cột là câu hỏi (`PulseQuestion`: phím A–D hoặc 1–4, Enter sang câu sau, mũi tên trái quay lại). Chọn xong hiện **thanh tâm lý đám đông**: xanh ngọc là tỷ lệ chọn giống bạn, đỏ là chọn khác, kèm "đi cùng số đông" hay "đi ngược đám đông". Bước cuối **xem lại phiếu** (`PulseReview`) với nút **Gieo Hạt Dự Đoán** sáng khi đủ 3 câu.
- Gieo xong có thông báo "Đã ghi nhận phiếu dự đoán! Quay lại vào 15:15 … để nhận tới +30 Hạt Mầm". Sau đó là **phiếu đã gieo** (`PulseTicket`: con dấu ĐÃ GIEO HẠT, 3 lựa chọn, đồng hồ, nút **Thay đổi lựa chọn** tới 08:45) và thẻ phiếu phiên trước (chờ kết quả hoặc đã chấm).
- **Màn Trả kết quả** (`PulseResult`): danh hiệu theo số câu đúng, Hạt Mầm đếm dần, tổng mới, huy hiệu khi 3/3, bảng đối chiếu từng câu (bạn chọn, thị trường). Pháo giấy khi đúng từ 2 câu. Tự mở một lần cho mỗi phiên vừa chấm (`mamola.pulse.seen` ở localStorage).
- **Banner** `PulseBanner` ở Hôm nay và Thị trường: chưa gieo thì đếm ngược tới giờ chốt sổ, đã gieo thì ngày, phiếu vừa chấm thì kết quả. Phiên chơi thử (#88) không thấy (API trả 401).

### Lịch chấm

`scripts/pulse_settle.py` (`--dry-run` chỉ in phiên sẽ chấm và đáp án) chạy trong container api bằng `deploy/wyckoff-pulse.service`, `deploy/wyckoff-pulse.timer` lúc 17:05 thứ Hai – thứ Sáu:

```bash
sudo cp deploy/wyckoff-pulse.service deploy/wyckoff-pulse.timer /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now wyckoff-pulse.timer
```

### API

| Route | Việc |
|---|---|
| `GET /api/games/pulse` | Màn hình chơi: `session` (phiên, giờ mở, chốt sổ, có kết quả, `open` / `waiting`), `questions`, `rewards`, `mine`, `crowd`, `bulletin`, `streak`, `seeds`, `oracle`, `last` (phiếu gần nhất đã khóa, kèm đối chiếu khi đã chấm), `history`, `board`, `dev` |
| `GET /api/games/pulse/summary` | Banner: phiên, trạng thái, đã gieo chưa, chuỗi, phiếu gần nhất |
| `POST /api/games/pulse/vote` | Thân `{index, sector, volume}`: gieo hoặc đổi phiếu; lựa chọn sai 422, ngoài cửa sổ 409 |
| `POST /api/games/pulse/simulate` | Chỉ khi `WYCKOFF_PULSE_DEV=1` (không thì 404): giả lập đóng cửa và trả thưởng |

| Bảng | Cột |
|---|---|
| `pulse_votes` | `user_key`, `day`, `index_pick`, `sector_pick`, `volume_pick`, `created`, `updated`, `correct`, `seeds`, `resolved_at`; duy nhất theo (`user_key`, `day`) |
| `pulse_results` | `day` (khóa), `data` (JSON số đo và đáp án), `created` |
| `game_seeds` | `user_key`, `source`, `ref`, `amount`, `created`; duy nhất theo (`user_key`, `ref`) |

### File

| File | Vai trò |
|---|---|
| `config/pulse.yaml` | Mốc giờ, ngưỡng chấm, thưởng, rổ mã nhóm ngành |
| `wyckoff/pulse.py` | Cửa sổ phiếu, số đo từ `cache/`, bản tin, chấm, sổ Hạt Mầm, cộng đồng, bảng tuần, giả lập |
| `wyckoff/web/pulse_routes.py` | Route `/api/games/pulse*` |
| `scripts/pulse_settle.py`, `deploy/wyckoff-pulse.*` | Chấm sau phiên theo lịch |
| `web/lib/games/pulse.ts` | Kiểu dữ liệu, màu theo lựa chọn, đánh dấu đã xem kết quả |
| `web/components/games/pulse/` | `PulseGame` (điều phối), `PulseLobby`, `PulseHud`, `PulseDossier`, `PulseQuestion` (câu hỏi, xem lại phiếu), `PulseTicket`, `PulseResult`, `PulseSide` (Tiên Tri Tuần, lịch sử), `PulseBanner` |
| `web/app/tro-choi/du-doan-phien-mai/page.tsx` | Route |
| `tests/test_pulse.py` | Cửa sổ phiếu (cuối tuần, ngày nghỉ, 08:45), ngưỡng chấm, thưởng, chấm lại không cộng hai lần, chuỗi, tách người dùng, tỷ lệ cộng đồng, bảng tuần, giả lập chỉ ở máy phát triển, API |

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

Valuation Scale, thẻ thứ 6 ở lưới Sảnh Gieo Hạt. Người dùng giao ngày 06/12/2026 (đề bài chi tiết: 5 tình huống, giao diện, lưới 3 x 2), nhánh `feat/103-sanh-gieo-hat`. Rèn đọc chỉ số định giá của khóa Phân tích cơ bản chương 5 (P/E, P/B, ROE, PEG). Chạy hết ở trình duyệt; chỉ gửi kết quả lượt lên ví chung. Luồng: **sảnh chờ → 5 doanh nghiệp → tổng kết**. Đường dẫn `/tro-choi/can-dinh-gia`, mục con trong menu Trò chơi.

**Tình huống** (`web/lib/games/valuationCases.ts`): 8 doanh nghiệp **hư cấu**, ẩn tên mã (`companyAlias`, ví dụ "Mã ẩn #A17 · Cỗ máy thép cũ"), mỗi tình huống có `industry`, một câu bối cảnh `teaser`, `metrics` (P/E, P/B, tăng trưởng EPS %/năm, ROE %, mỗi chỉ số kèm trung bình ngành), 3 dấu hiệu từ báo cáo `signals` (nợ vay, dòng tiền, cổ tức, lãi bất thường), `correctVerdict` (`UNDERVALUED` / `FAIR` / `OVERVALUED`), nhãn đáp án `verdictLabel`, lời Cố vấn Mamola `mentorExplanation` và bài khóa Cơ bản để đọc lại. 5 tình huống gốc theo đề bài:

| Tình huống | P/E (ngành) | Điểm chốt | Đáp án |
|---|---|---|---|
| Bẫy giá trị, thép | 6,5x (14x) | Doanh thu, lợi nhuận giảm 3 năm, nợ vay 2,1 lần vốn chủ | Đắt |
| GARP, phần mềm | 15x (15x) | Lợi nhuận +35%/năm, ROE 24%, PEG 0,43 | Rẻ |
| Bong bóng, năng lượng | 45x (16x) | P/B 5,2x, ROE 8%, dòng tiền kinh doanh âm | Đắt |
| Chu kỳ ở đáy, vận tải biển | 40x (12x) | Cả ngành lãi giảm ở đáy chu kỳ giá cước nên P/E vọt; P/B 0,8x, nợ 0,3 lần, giá cước quý gần nhất +20% | Rẻ |
| Cân bằng, cấp nước | 13,5x (13x) | +12%/năm, ROE 16%, cổ tức tiền mặt đều | Hợp lý |

Thêm 3 biến thể để các lượt không lặp y hệt: ngân hàng P/B dưới 1 mà ROE cao hơn ngành (Rẻ), P/E thấp giả tạo vì lãi bán công ty con (Đắt, có thêm `core`: P/E 17x và lợi nhuận −15%/năm trên lãi cốt lõi), hàng tiêu dùng P/B cao đi kèm ROE cao (Hợp lý). Rà soát 06/12/2026: số liệu, dấu hiệu, đáp án và lời cố vấn của từng tình huống khớp nhau; dấu hiệu "doanh thu giảm 3 năm" thuộc A17 (thép), không thuộc D21 (vận tải biển). Mỗi lượt lấy 5 tình huống, ưu tiên chưa gặp (`mamola.valuation.seen`).

**Luật** (`web/lib/games/valuation.ts`): 60 giây mỗi câu (người dùng đổi từ 15 giây ngày 06/12/2026), đúng +10 Hạt Mầm, sai hoặc hết giờ +0, xong lượt thưởng thêm +10 (`COMPLETION_BONUS`); lượt tối đa 60. Một câu chỉ chấm một lần (`answeredRef`), bấm trùng lúc hết giờ không ghi hai kết quả. Phím 1 Rẻ, 2 Hợp lý, 3 Đắt, P tạm dừng (Esc tiếp tục), rời tab tự tạm dừng và che số liệu. Danh hiệu theo số câu đúng: 0–2 Người mua theo P/E, 3–4 Nhà phân tích giá trị, 5 Bậc thầy định giá. Kỷ lục ở `mamola.valuation.best`. Chơi lại bộ đã biết đáp án không cộng Hạt Mầm.

**PEG** trong bảng giải thích do `pegText` tính từ `metrics` của chính tình huống (P/E ÷ tăng trưởng EPS), không gõ tay: dưới 0,5 món hời tăng trưởng, dưới 1 hấp dẫn, quanh 1 hợp lý, trên 1,5 bắt đầu đắt, trên 2 kỳ vọng quá cao; tăng trưởng không dương thì ghi PEG không tính được và riêng P/E không đủ kết luận (lời trung tính, đúng cho cả D21 đáp án Rẻ). Tình huống có `core` (lãi một lần) thì ghi PEG trên số báo cáo là ảo rồi tính lại trên lãi cốt lõi.

**Giao diện** (`web/components/games/valuation/`), cùng bố cục Thám Tử Báo Cáo Tài Chính, màu nhận diện `verdict-fair`:

- **Thanh trạng thái** (`ValuationHud`): tên trò, Doanh nghiệp N/5 (từ `lg` kèm số câu đúng, dải tiến độ gọn hơn), số dư **Ví Hạt Mầm** chung (`useSeedWallet`), Hạt Mầm của lượt này, đồng hồ vòng 60 giây (đỏ ở 10 giây cuối), nút tạm dừng, dải tiến độ 5 doanh nghiệp. Điện thoại có đồng hồ nhỏ nổi ở góc trái dưới.
- **Thẻ doanh nghiệp** (`CompanyCard`, 7/12 cột từ `lg`, vừa một màn hình 1280 x 800): tên ẩn danh, ngành, bối cảnh; hàng trên là **chiếc cân 2 đĩa** thu gọn (`ValuationScale compact`, khoảng 65%) cạnh khung dấu hiệu từ báo cáo. Cân SVG: đĩa trái "Giá trị", đĩa phải "Thị giá" (phải trả); rê chuột hay focus nút thì cân nghiêng thử (Rẻ nghiêng trái, Hợp lý cân bằng, Đắt nghiêng phải); chốt xong cân chuyển trong 500ms về **đáp án đúng** (không theo lựa chọn) kèm nhãn "Đáp án"; chưa chọn thì đung đưa nhẹ (tắt khi giảm chuyển động). **Thẻ KPI 2 x 2** (`MetricsBoard`, `grid-cols-2`): mỗi thẻ có tên và gợi ý (P/E • Hệ số giá/lãi, P/B • Giá/Giá trị sổ sách, Tăng trưởng EPS, ROE • Hiệu quả sinh lời), số của doanh nghiệp cỡ lớn cạnh "Ngành: …", thanh đối chiếu có vạch ngành ở giữa và chấm doanh nghiệp (`benchPos`: P/E, P/B theo tỷ lệ log, gấp 4 lần chạm mép; chỉ số % theo chênh điểm, 30 điểm chạm mép), nhãn `badgeOf` ("Dưới giá trị sổ sách", "Lợi nhuận sụt giảm", "Cao gấp 3,3x ngành", "Thấp hơn ngành 54%", "Nhanh hơn ngành 23 điểm %", "Ngang ngành" khi lệch dưới 10%, hoặc dưới 2 điểm % với chỉ số %). Màu theo hướng từng chỉ số kéo định giá: xanh ngọc về phía rẻ (P/E, P/B thấp hơn; tăng trưởng, ROE cao hơn), đỏ về phía đắt, xanh dương ngang ngành; đây là gợi ý từng chỉ số, không phải đáp án (bẫy giá trị có P/E xanh nhưng tăng trưởng đỏ). Dấu hiệu từ báo cáo hiện trung tính.
- **3 nút chốt** (`VerdictButtons`, 5/12 cột): RẺ — MÓN HỜI (`verdict-cheap` #10B981), HỢP LÝ — TÍCH SẢN (`verdict-fair` #38BDF8), ĐẮT — BONG BÓNG (`verdict-rich` #EF4444), chữ `on-verdict`; token ở `app/globals.css`, giao diện Sáng dùng sắc đậm hơn. Điện thoại (dưới `lg`): thẻ doanh nghiệp dài nên thêm thanh 3 nút gọn dính đáy màn (`VerdictDock`, chỉ dựng ở màn hẹp, `data-floating-bottom` đẩy nút Lắng Nghe lên trên), đồng hồ nhỏ nổi ngay trên thanh.
- **Bảng giải thích** (`VerdictPanel`, thay chỗ 3 nút): Cân chuẩn / Lệch cân / Hết giờ, +10 Hạt Mầm, bạn chốt gì, đáp án, dòng PEG, lời Cố vấn Mamola cạnh linh vật, link bài đọc lại, nút **Câu tiếp theo** (Enter).
- **Tổng kết** (`ValuationSummary`): danh hiệu, số câu đúng, Hạt Mầm đếm dần, dòng cách tính "20 Hạt Mầm (2 câu đúng) + 10 Hạt Mầm (Thưởng hoàn thành) = 30" (chơi lại bộ đã biết đáp án ghi không cộng Hạt Mầm), kỷ lục, danh sách doanh nghiệp kèm bạn chốt và đáp án, dòng xác nhận ví (`SeedReceipt`), pháo giấy khi đúng từ 4 câu hoặc lập kỷ lục; nút Bộ doanh nghiệp mới, Chơi lại bộ này, Trò chơi khác.

Hạt Mầm cộng vào ví chung ở server qua `POST /api/games/plays` (`game = "valuation"`, `PLAY_MAX` 60, `DAILY_PLAYS` 10). Màn chơi ghi rõ doanh nghiệp hư cấu, không phải doanh nghiệp thật, không khuyến nghị mua bán.

### File

| File | Vai trò |
|---|---|
| `web/lib/games/valuationCases.ts` | 8 tình huống, kiểu `ValuationCase`, `Verdict`, 60 giây mỗi câu |
| `web/lib/games/valuation.ts` | Chọn bộ, kết luận và màu, so sánh với ngành (`compareOf`, `leanOf`, `benchPos`, `badgeOf`), `pegText`, thưởng hoàn thành, danh hiệu, kỷ lục |
| `web/components/games/valuation/ValuationGame.tsx` | Điều phối: sảnh, câu, đồng hồ, tạm dừng, phím tắt, gửi kết quả lên ví |
| `web/components/games/valuation/ValuationLobby.tsx`, `ValuationHud.tsx`, `CompanyCard.tsx`, `ValuationScale.tsx`, `MetricsBoard.tsx`, `VerdictButtons.tsx`, `VerdictPanel.tsx`, `ValuationSummary.tsx` | Sảnh chờ, thanh trạng thái, thẻ doanh nghiệp, chiếc cân, bảng chỉ số, 3 nút, bảng giải thích, tổng kết |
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

Sóng Ngành Nào Lên? Kế hoạch duyệt ngày 08/12/2026 (người dùng gọi thưởng là "Hạt Vàng"; dùng Hạt Mầm của ví chung). Trang `/tro-choi/tin-hieu-vi-mo`, chạy hết ở trình duyệt, không gọi mạng khi chơi.

**Luật** (`web/lib/games/macroSignal.ts`): 5 vòng, 45 giây mỗi vòng. Mỗi vòng là một "Bản tin vĩ mô khẩn" kèm 3–4 chỉ số có mũi tên tăng, giảm; người chơi chọn 1 trong 3 nhóm ngành hưởng lợi trực tiếp và mạnh nhất (`[1]` `[2]` `[3]`, `P` tạm dừng, `Enter` sang vòng sau). Hết giờ tính là sai. Câu đúng được 100 điểm nhân hệ số Combo Streak (×1, ×1,5, ×2, ×2,5, ×3 theo số câu đúng liên tiếp) cộng 2 điểm mỗi giây còn lại; sai mất chuỗi. Hạt Mầm: +7 mỗi câu đúng, đúng đủ 5/5 thêm +10 và danh hiệu "Nhà Chiến Lược Vĩ Mô" (tối đa 45). Danh hiệu khác: 3–4 câu đúng "Nhà Phân Tích Vĩ Mô", ít hơn "Người Đọc Tin Tập Sự". Thứ tự 3 nhóm ngành trộn mỗi ván. Kỷ lục điểm ở `mamola.signal.best`, bản tin đã gặp ở `mamola.signal.seen` (ưu tiên bản tin chưa gặp).

**Bản tin** (`web/lib/games/macroSignalCases.ts`): 8 bản tin minh họa (NHNN hạ lãi suất → Bất động sản; USD/VND tăng → Xuất khẩu & Dệt may; CPI vượt trần → Tiêu dùng thiết yếu; PMI Mỹ, EU vượt 50 → Cảng biển & Logistics; nới hạn mức tín dụng → Ngân hàng; giá dầu Brent tăng → Dầu khí; lãi suất tiết kiệm thấp, nâng hạng → Chứng khoán; đầu tư công tăng → Xây dựng & Vật liệu). Mỗi bản tin có chuỗi truyền dẫn 4 mắt xích, nhãn kiến thức, một dòng bài học và lý do hai nhóm còn lại chưa phải đáp án. Số liệu minh họa, không phải số của một kỳ công bố; không có mã cổ phiếu, không khuyến nghị mua bán.

**Giao diện** (`web/components/games/signal/`), màu chủ đề `--color-game-signal`: Briefing (3 bước chơi, bảng hệ số Combo, luật Hạt Mầm, kỷ lục); Arena gồm thanh trạng thái (điểm, Combo Streak, ví, đồng hồ, 5 ô vòng), bản tin bên trái (khoảng 60%), 3 nút ngành bên phải (điện thoại: thanh 3 nút dính đáy); sau khi chốt, nút đáp án và nút đã chọn có nhãn chữ (không chỉ màu), khung chuỗi truyền dẫn hiện từng mắt xích bên dưới. Debriefing: danh hiệu, điểm, Hạt Mầm, câu đúng, Combo dài nhất, nhật ký 5 bản tin, nút chơi ván mới, về Sảnh.

Hạt Mầm cộng vào ví chung ở server qua `POST /api/games/plays` (`game = "signal"`, `PLAY_MAX` 45, `DAILY_PLAYS` 10); điểm của bảng xếp hạng là điểm của ván.

### File

| File | Vai trò |
|---|---|
| `web/lib/games/macroSignalCases.ts` | 8 bản tin, danh mục nhóm ngành `SECTORS`, kiểu `SignalCase`, `Indicator` |
| `web/lib/games/macroSignal.ts` | Luật, `resolveRound`, hệ số Combo, Hạt Mầm, danh hiệu, chọn bộ, kỷ lục, định dạng chỉ số |
| `web/components/games/signal/SignalGame.tsx` | Điều phối: briefing, vòng, đồng hồ, tạm dừng, phím tắt, gửi kết quả lên ví |
| `web/components/games/signal/SignalBriefing.tsx`, `SignalHud.tsx`, `BulletinCard.tsx`, `SectorChoices.tsx`, `TransmissionChain.tsx`, `SignalDebrief.tsx` | Briefing, thanh trạng thái, bản tin, 3 nút ngành, chuỗi truyền dẫn, tổng kết |
| `web/app/tro-choi/tin-hieu-vi-mo/page.tsx` | Trang |

## Thử Thách Bản Lĩnh Vào Lệnh

Tactical Order Simulator. Kế hoạch duyệt ngày 09/12/2026, nhánh `feat/arcade-giot-suong`. Trang `/tro-choi/ban-linh-vao-lenh`, game id `order`, màu chủ đề `--color-game-order`. Luyện tư duy đặt lệnh: cùng một nhận định, đặt sai loại lệnh, giá, khối lượng hay đòn bẩy vẫn thua.

**Luật:** một ván 3 vòng, mỗi phiên một vòng theo thứ tự ATO, khớp lệnh liên tục, ATC; mỗi phiên rút ngẫu nhiên 1 trong 2 tình huống. Mỗi vòng 60 giây: chọn Mua/Bán, loại lệnh LO, ATO, ATC, MP (MP chỉ ở phiên liên tục, HOSE; ATO, ATC, MP khóa ô giá), giá, khối lượng (nút 25/50/75/100% sức mua hoặc cổ phiếu đang giữ, làm tròn lô 100), nguồn vốn Tiền mặt hay Margin 50% (hiện Rtt dự kiến), và bắt buộc chọn 1 trong 3 luận điểm (phím `[1]` `[2]` `[3]`). Hết giờ thì vòng đó 0 điểm.

**Chấm điểm** (server, `wyckoff/order_drill.py`), 100 điểm: Chiến thuật Loại lệnh 25, Tối ưu Điểm giá 25, Quản trị Khối lượng & Đi vốn 25, Kỷ luật Margin & Quản trị Rủi ro 25 (15 cho Rtt, Margin, 10 cho luận điểm). Mua bán ngược chiều tình huống thì trụ Loại lệnh và Điểm giá 0. Lệnh sai luật (lô, biên độ, bước giá, vượt sức mua, bán quá số đang giữ) bị từ chối 422, người chơi sửa và gửi lại trong thời gian còn lại. Bảng chấm ghi bẫy đã mắc (FOMO, Trượt giá, Quá tải đòn bẩy, Bán tháo cảm tính, Sai phiên...), lời giải từng trụ, bài học và lệnh mẫu khi dưới 85 điểm. Rtt = NAV / giá trị cổ phiếu ký quỹ × 100, ngưỡng Call 40%, bán giải chấp 30% theo `PaperConfig`; lời chấm Margin nêu giá giảm bao nhiêu % thì chạm Call.

**Tình huống** (6, mã và số liệu hư cấu, sàn HOSE): HTX tin tốt dư mua trần (ATO), PVM tin xấu dư bán sàn (ATO), DKN về sát hỗ trợ dư bán dày (liên tục), SBC Rtt sát Call (liên tục), TLA thanh khoản mỏng (ATC), VNB dòng tiền ETF cuối phiên (ATC). Biểu đồ nến tất định từ mốc giá và seed, sổ lệnh 3 bước giá. Đáp án chỉ ở server: `POST /api/games/order/start` trả đề bài không có đáp án, `POST /api/games/order/score` chấm từng lệnh.

**Thưởng:** mỗi lệnh từ 85 điểm +30 Hạt Mầm và +1 Giọt Sương, dưới 85 +10 Hạt Mầm (tối đa 90 Hạt Mầm, 3 Giọt Sương một ván). Cuối ván gửi `POST /api/games/plays` (`game = "order"`, `detail.answers` là 3 lệnh); server chấm lại bằng `run_reward` (đủ 3 lệnh, đúng thứ tự phiên, thời gian mỗi lệnh 3–62 giây), không tin điểm trình duyệt. `PLAY_MAX` 90, `DAILY_PLAYS` 10; Giọt Sương theo trần ngày chung. Điểm của ván ở Bảng Vàng là điểm trung bình 3 lệnh.

**Giao diện** (`web/components/games/order/`): Briefing (3 phiên, 4 trụ cột, luật thưởng); Arena gồm thanh trạng thái (vòng, đồng hồ, Hạt Mầm), banner tình huống (giờ phiên, bối cảnh, giá tham chiếu, trần, sàn, biểu đồ, sổ lệnh bấm giá để điền, tài khoản: tiền mặt, cổ phiếu, dư nợ, NAV, hạn mức Margin, Rtt) bên trái và thẻ Đặt lệnh bên phải (điện thoại: xếp dọc, biểu đồ gọn 20 nến); Debrief là hộp chấm điểm từng vòng; Tổng kết có danh hiệu, Hạt Mầm, Giọt Sương, XP do server xác nhận và 3 thẻ lệnh.

### File

| File | Vai trò |
|---|---|
| `wyckoff/order_drill.py` | 6 tình huống, đề bài, kiểm tra lệnh, chấm 4 trụ cột, `run_reward` |
| `wyckoff/web/arcade_routes.py` | `/api/games/order/start`, `/api/games/order/score` |
| `web/lib/games/order.ts` | Kiểu, hằng số, ước tính lệnh ở form (chỉ hiển thị) |
| `web/components/games/order/OrderGame.tsx` | Điều phối: lobby, vòng, đồng hồ, gửi lệnh, gửi kết quả lên ví |
| `web/components/games/order/OrderLobby.tsx`, `ScenarioBanner.tsx`, `DrillChart.tsx`, `DrillBook.tsx`, `DrillTicket.tsx`, `DebriefModal.tsx`, `OrderSummary.tsx` | Briefing, banner và tài khoản, biểu đồ, sổ lệnh, thẻ Đặt lệnh, bảng chấm, tổng kết |
| `web/app/tro-choi/ban-linh-vao-lenh/page.tsx` | Trang |
| `tests/test_order_drill.py` | Chấm điểm, bẫy, Rtt, lệnh sai luật, `run_reward`, API |

## Sảnh Gieo Hạt

Mamola Arcade. Kế hoạch duyệt ngày 06/12/2026, nhánh `feat/103-sanh-gieo-hat`. Trang `/tro-choi` (`GamesHub` dựng `web/components/games/arcade/ArcadeLobby.tsx`), menu Trò chơi giữ nguyên. Đề bài muốn ví lưu `localStorage`; người dùng duyệt giữ ở server để không sửa tay được số dư, đổi quà và Bảng Vàng có ý nghĩa.

### Ví Hạt Mầm dùng chung

- Hai chỉ số tách bạch như XP và Gems (09/12/2026): **Hạt Mầm** là điểm kinh nghiệm chỉ tăng không giảm, **Giọt Sương** là tài nguyên quý hiếm để đổi quà ([bên dưới](#giọt-sương)).
- Sổ `game_seeds` (chỉ thêm dòng) là nguồn của Hạt Mầm: **Hạt Mầm** (`balance` = `total`) là tổng các dòng dương, đổi quà không trừ (dòng âm `store` của bản cũ bị bỏ qua). Người chơi mới nhận **50 Hạt Mầm** một lần (`ref = 'welcome'`) ở lần đầu đọc ví.
- **5 cấp bậc** theo tổng tích lũy (`LEVELS`): 0 Hạt Giống Mới Gieo, 400 Mầm Xanh Tập Sự, 1.200 Cây Non Vững Vàng, 3.000 Nhà Đầu Tư Bản Lĩnh, 7.000 Cổ Thụ Thị Trường. Mỗi cấp một huy hiệu riêng kiểu bậc hạng (`LevelEmblem.tsx`): Đồng, Bạc, Vàng, Bạch Kim, Huyền Thoại, khung và cây khác nhau.
- **Rương Quà**: nhận thưởng đủ mọi nhiệm vụ trong ngày thì mở rương nhận thêm `CHEST_SEEDS` (20) Hạt Mầm, một lần mỗi ngày; server chốt ở `ArcadeStore.chest` / `claim("chest")` (dòng `chest` trong `game_quest_claims`, `chest` trong `/api/games/lobby`), thẻ `QuestsCard` ở Sảnh. Đổi mức thưởng ở `CHEST_SEEDS`. Xem thử giao diện: `/tro-choi/xem-thu-nhiem-vu` (bản dev).
- **Chuỗi ngày chơi**: số ngày liên tiếp (giờ Việt Nam) có lượt chơi (`game_plays`) hay phiếu dự đoán (`pulse_votes`), tính tới hôm nay hoặc hôm qua nếu hôm nay chưa chơi.
- **Lượt chơi** (`game_plays`): Bắt Nhịp Sóng, Thám Tử, Đấu Trường, Cân Định Giá, Thống Đốc Ngân Hàng, Tín Hiệu Vĩ Mô, Bản Lĩnh Vào Lệnh chạy ở trình duyệt nên gửi kết quả lên `POST /api/games/plays` với mã ván ngẫu nhiên (gửi lại không cộng hai lần). Server kẹp Hạt Mầm theo trần mỗi ván (`PLAY_MAX`: 50, 75, 20, 60, 50, 45, 90) và số ván có thưởng mỗi ngày (`DAILY_PLAYS`: 10, 10, 20, 10, 10, 10, 10). Kết quả là tự báo, trần thưởng là giới hạn; Dự Đoán Phiên Mai, Vòng Quay và Bản Lĩnh Vào Lệnh do server chấm. Vòng Quay ghi lượt chơi trong giao dịch chốt quý 8.
- Trình duyệt giữ bản sao ví trong `useSeedWallet` (`web/lib/games/arcade.ts`); trò chơi gọi `reportPlay` rồi hiện dòng xác nhận `SeedReceipt` (đã cộng, tổng ví, hoặc đã đủ ván có thưởng hôm nay).

### Giọt Sương

Kế hoạch duyệt ngày 09/12/2026, nhánh `feat/arcade-giot-suong`. **Chỉ nhận từ Thử thách Thực chiến** (`DEW_GAMES`): Đấu Trường Nến Mù, Vòng Quay Khủng Hoảng, Thử Thách Bản Lĩnh Vào Lệnh. Tưới cây, nhiệm vụ hằng ngày, Rương Quà, quà khởi nghiệp và 6 trò Luyện tập nhanh (Dự Đoán Phiên Mai, Bắt Nhịp Sóng, Thám Tử Báo Cáo Tài Chính, Cân Định Giá, Thống Đốc, Tín Hiệu Vĩ Mô) chỉ cho Hạt Mầm. Thám Tử bỏ Giọt Sương từ 09/12/2026 (người dùng chốt), `wyckoff/redflag_answers.py` (đáp án để chấm lại) bị xóa.

- Sổ riêng `game_dew` (chỉ thêm dòng, `ref` duy nhất theo người dùng): dương là nhận, âm là đổi quà (`source = 'store'`). `wallet()` trả `dew` (khả dụng), `dew_total` (tổng đã nhận), `dew_today`, `dew_cap`.
- **Bậc thưởng 1 tới 3**, server chấm lại, không tin điểm trình duyệt tự báo: Đấu Trường thắng bot Tập sự, Kỷ luật, Composite Man (`DEW_BOT_TIER`; `detail` có `scenarioId`, `bot`, `orders`, chấm lại bằng `score_orders` và `run_bot`); Vòng Quay danh hiệu Người Sống Sót, Nhà Quản Lý Quỹ, Bậc Thầy (`DEW_CYCLE_TIER`, hạng Bài Học không có). Chơi lại bộ đã biết đáp án (`practice`) không có.
- **Trần**: mỗi trò một lần có thưởng mỗi ngày, tối đa `DEW_DAILY_CAP` = 3 Giọt Sương mỗi ngày (giờ Việt Nam), `grant_dew` ghi trong giao dịch. Kết quả trả `dew_note`: `not_met`, `game_done`, `day_cap`, `duplicate`.
- **Giới hạn đã biết**: đáp án Thám Tử nằm trong bản build của trình duyệt, nên server chỉ chặn kết quả khai khống, không chặn người đọc mã nguồn; trần mỗi ngày là lớp bảo vệ còn lại. Muốn chặt hơn thì chuyển hồ sơ về server (như Vòng Quay).
- **Cửa hàng** trừ Giọt Sương (`STORE`: Kính lúp ×5 giá 2, Vé VIP 5, Huy hiệu Nhà Tạo Lập 10, Case Study 15, Khiên Bảo Vệ Chuỗi 3, Thẻ Nhân Đôi Hạt Mầm 6, Radar Dòng Tiền Cá Mập 8, Khung Avatar "Bò Tót Phố Wall" 12). Đổi quà không trừ Hạt Mầm nên không tụt cấp.
- **Quà chuyển đổi**: migration 3 tặng `LEGACY_DEW` = 3 Giọt Sương một lần cho người đã có Hạt Mầm ngoài quà khởi nghiệp (không tính vào trần ngày). Vật phẩm đã mua bằng Hạt Mầm giữ nguyên.
- Giao diện: icon pha lê `DewIcon.tsx` (token `--color-dew`, `-deep`, `-soft`, `-rim`, `-on-dew`; khung viền `dew-frame`, vệt sáng `animate-dew-glint`); bảng tài khoản ở thanh trên cùng có hai ví `SeedWalletRow` (Hạt Mầm bên trái, Giọt Sương bên phải, rê chuột hiện giải thích); thẻ Thử thách Thực chiến có huy hiệu CƠ HỘI NHẬN GIỌT SƯƠNG, độ khó theo sao, "+1 đến +3 Giọt Sương" và cách đạt; `SeedReceipt` có dòng Giọt Sương cho trò thử thách.

### Bố cục

Tiêu đề trang vẽ ở server (`GamesHub.tsx`), phần dưới là client (`ArcadeLobby`). Trang chia 5 tab (`GameSubNav.tsx`: công tắc có biểu tượng, nền tab đang chọn trượt bằng `layoutId` của framer-motion, badge vàng số quà nhiệm vụ chưa nhận trên tab Sảnh chơi; `role="tablist"`, mũi tên trái phải chuyển tab, hàng tab cuộn ngang ở màn hẹp): **Sảnh chơi** (hồ sơ, nhiệm vụ, 6 Game Mode Cards, Sắp ra mắt), **Bảng xếp hạng**, **Thi đấu**, **Đổi quà** (cửa hàng), **Túi đồ** (món đã đổi, badge số món đang có). Tab ghi vào `?muc=` (`sanh` bỏ trống, `bang-xep-hang`, `thi-dau`, `doi-qua`, `tui-do`; `web/components/games/arcade/tabs.ts`; link cũ `?muc=tro-choi` về Sảnh chơi) nên tải lại hay chia sẻ link vẫn mở đúng tab. Các tab giữ trong DOM, ẩn bằng `hidden`, nên đổi tab không gọi lại API; tab vừa hiện trượt vào 220ms (`animate-game-tab-in`). Ngoài mũi tên trái phải, Home, End về tab đầu, tab cuối. Giao diện Game Hub (07/12/2026) dùng bề mặt `game-card` / `game-card-hi` (viền gradient, bóng đổ sâu) và token `--color-game-*` ở `web/app/globals.css` (xem mục Giao diện Game Hub).

- **Hồ sơ người chơi** (`ProfileCard`, tab Sảnh chơi, 7/12 cột): huy hiệu cấp bậc nổi khối, danh hiệu, thanh kinh nghiệm tới cấp kế tiếp (`progress_pct`, vệt sáng chạy `animate-game-shimmer`), hàng HUD ba ô: Hạt Mầm (nhảy số, là điểm đến của hạt bay `WALLET_TARGET_ID`), chuỗi ngày chơi, Giọt Sương (khung `dew-frame`, tooltip giải thích); thang 5 cấp bậc, rê hoặc focus vào node hiện tên danh hiệu. Cột phải là **Cây Hạt Vàng** (`GoldenTree.tsx`): cây SVG lớn dần theo cấp (hạt nảy mầm, mầm hai lá, cây non, cây có quả vàng, cổ thụ phát sáng), nút **Tưới Cây Hạt Vàng** một lần mỗi ngày (`POST /api/games/water`, +`WATER_SEEDS` = 5 Hạt Mầm, dòng sổ `source = 'water'`): giọt nước rơi, hạt sáng bay lên, số "+5" nảy, ví và thanh kinh nghiệm cập nhật. Hạt Mầm tưới cây tính vào tổng tích lũy (cấp bậc), không tính Bảng Vàng tuần và chuỗi ngày chơi. Mọi số do server tính.
- **Nhiệm vụ hằng ngày** (`QuestsCard`, tab Sảnh chơi, 5/12 cột, `QUESTS`): Chốt phiếu Dự Đoán Phiên Mai +10, Hoàn thành 1 lượt Bắt Nhịp Sóng +15, Phá 1 vụ án Thám Tử +15. Mỗi thẻ có thanh tiến độ 0/1 hoặc 1/1 (server chỉ trả đã làm hay chưa). Làm xong thì nút Nhận thưởng phát sáng (một lần mỗi ngày, bảng `game_quest_claims`); bấm thì 10 hạt bay theo đường cong về ô ví (`CoinFlight.tsx`, portal, `animate-game-fly`), số dư cập nhật lúc hạt tới. Chưa làm có link Làm ngay. Nút cố định rộng 118px nên đổi trạng thái không nhảy layout.
- **Game Mode Cards** (`GameShowcase`, chia hai nhóm từ 09/12/2026): **Thử thách Thực chiến** (`ChallengeCard`: Bản Lĩnh Vào Lệnh, Đấu Trường Nến Mù, Vòng Quay; lưới 2 cột, từ màn `xl` 3 cột; banner cao, khung `dew-frame`, huy hiệu CƠ HỘI NHẬN GIỌT SƯƠNG, độ khó theo sao, khoảng Giọt Sương và cách đạt, nút Vào thử thách, rê thì nhấc 6px bằng framer-motion) và **Luyện tập nhanh** (6 thẻ thường gồm cả Thám Tử, chỉ Hạt Mầm, màn `xl` 3 thẻ mỗi hàng, Dự Đoán Phiên Mai giữ badge phiên). Cả 8 trò (bản cũ ghi 6 trò): Dự Đoán Phiên Mai, Bắt Nhịp Sóng, Thám Tử, Đấu Trường Nến Mù 1v1, Vòng Quay, Cân Định Giá. Mỗi thẻ: minh họa (`GamePreview`) phủ vầng màu chủ đề của trò (`--color-game-replay`, `-redflag`, `-duel`, `-cycle`, `-valuation`, `-pulse`), biểu tượng nổi khối, nhãn độ khó cố định của giao diện (Tân thủ: Phiên Mai; Thực tập sinh: Sóng Wyckoff, Thám Tử, Cân Định Giá; Cao thủ: Nến Mù, Vòng Quay) kèm 3 vạch, thời lượng, thưởng tối đa (trần `PLAY_MAX` của server), kỷ lục cá nhân từ `stats` (Skeleton khi chưa tải), nút Chơi dạng phím bấm. Rê chuột: thẻ nhấc 4px, viền sáng màu trò, minh họa phóng nhẹ. Dự Đoán Phiên Mai giữ badge phiên và đồng hồ.
- **Đổi quà bằng Giọt Sương** (`SeedStore`, tab Đổi quà, 8 vật phẩm trên lưới 4 cột x 2 hàng từ màn `lg`, `STORE`, bảng `game_items`): số dư "Giọt Sương khả dụng" nổi bật ở đầu tab. Dưới tiêu đề là thanh lọc nhanh: Tất cả, Có thể đổi ngay (chưa "Sắp có", chưa sở hữu món một lần, đủ Giọt Sương), Tiện ích, Epic & Huyền thoại, mỗi nút kèm số món tính từ số dư hiện tại. Gói 5 Kính Lúp Thám Tử (2), Huy Hiệu "Nhà Tạo Lập" (10, một lần, hiện cạnh biệt danh ở bảng giải nhóm qua `LeagueStore.founders`), Khung Avatar "Bò Tót Phố Wall" (12, một lần, viền vàng phát sáng quanh ảnh đại diện ở Bảng Vàng tuần, bảng từng trò và bảng giải nhóm: cờ `frame` của `/api/games/lobby`, `/api/games/boards/{trò}`, `LeagueStore.frames` qua `ArcadeStore.framed`). Khiên Bảo Vệ Chuỗi (3) và Thẻ Nhân Đôi Hạt Mầm 24h (6) mở bán từ 10/12/2026. Vé Tạo Giải Đấu VIP (5), Bộ Case Study Wyckoff Chuyên Sâu (15) và Radar Dòng Tiền Cá Mập 7 ngày (8) hiện "Sắp có"; Radar chỉ được mô tả trạng thái dòng tiền, không gợi ý mua bán. Chưa có Giọt Sương thì có dòng nói cách kiếm. Bấm Đổi lần đầu hỏi lại, lần hai gửi `{confirm: true}`; đổi ghi dòng âm vào `game_dew`, không đụng Hạt Mầm. Vật phẩm chỉ dùng trong trò chơi, không đổi ra gói hay tiền (docs/journey.md).
- **Túi đồ** (`InventoryTab`, tab Túi đồ, `inventory` của `/api/games/lobby`, `ArcadeStore.inventory`): mọi món đã từng đổi, lưới 4 cột từ màn `lg`. Hai hàng lọc: trạng thái (Tất cả, Sẵn sàng dùng, Đang kích hoạt, Đã dùng hết, kèm số món) và nhóm công năng (`ITEM_GROUP`: Trợ giúp trò chơi, Tăng cường & Phân tích, Huy hiệu & Khung). Mỗi thẻ có số còn lại (`x5 lượt`), số đã dùng, nhãn trạng thái và nút theo loại (`ITEM_KIND`): Kính lúp "Vào phá án" mở Thám Tử; Thẻ Nhân Đôi "Kích hoạt" (bấm hai lần, `POST /api/games/items/{món}/activate` với `{confirm: true}`), đang hiệu lực thì viền xanh ngọc và đồng hồ đếm ngược tới `active_until`; Khiên là món bị động, nhãn "Tự động kích hoạt khi lỡ ngày"; Huy hiệu, Khung có nút "Trang bị" / "Đang trang bị" (`POST /api/games/items/{món}/equip`, bảng `game_equips`; tháo thì không hiện trên bảng xếp hạng). Bộ lọc không còn món thì có câu nói rõ và nút "Sang cửa hàng Đổi quà". Luật ở server:
  - **Khiên Bảo Vệ Chuỗi**: hôm qua không chơi, hôm kia có chơi (hoặc đã được khiên giữ) thì lần mở ví kế tiếp tự trừ một khiên (`game_items`, `ref = 'freeze:<ngày lỡ>'`), ngày đó tính như có chơi trong chuỗi. Lỡ từ hai ngày liên tiếp thì khiên không cứu và không bị trừ. Chuỗi của người khác trên Bảng Vàng chỉ được giữ sau khi chính họ mở ví.
  - **Thẻ Nhân Đôi Hạt Mầm**: kích hoạt trừ một thẻ, hiệu lực 24 giờ (`TIMED_HOURS`), không kích hoạt chồng. Trong thời gian đó, mỗi lần cộng Hạt Mầm từ trò chơi, Vòng Quay, Dự Đoán Phiên Mai, nhiệm vụ, Rương Quà có thêm một dòng bằng số đó (`seed_bonus`, `source = 'double'`, trường `bonus` trong kết quả ván và nhận thưởng). Phần thêm tính vào cấp bậc nhưng không vào Bảng Vàng tuần; tưới cây và quà khởi nghiệp không nhân. Giọt Sương không nhân.
- **Bảng Vàng Gieo Hạt tuần này** (`WeeklyBoard`, tab Bảng xếp hạng): top 5 Hạt Mầm nhận từ thứ Hai, không tính quà khởi nghiệp và tưới cây; biệt danh mục Giải đấu (chưa có thì "Nhà đầu tư"), cấp, chuỗi ngày chơi; dòng của mình tô `pos`. Từ màn `lg`: Bảng Vàng 7/12 cột kèm ô "Còn trống" tới hạng 5, bên phải thẻ **Vị trí của bạn** (`BoardStanding`, 5/12 cột): hạng của mình nếu có trong top 5 và số Hạt Mầm cần để vượt hạng trên (hạng 1 thì hơn hạng 2 bao nhiêu), chưa có tên thì số chỗ trống hoặc Hạt Mầm của hạng 5 (API chỉ trả top 5 nên không đoán hạng thật), cấp, chuỗi ngày, nhiệm vụ hôm nay và nút sang tab Trò chơi, ngày bảng mới (thứ Hai tuần sau). Màn hẹp chỉ có Bảng Vàng.
- Thi đấu: thẻ Đấu trí bảng điện (giải đấu). Từ màn `lg` có thêm khung **Khu Giải đấu ở trang riêng** (`ContestGateway` trong `GamesHub.tsx`): nói rõ thi đấu diễn ra ở trang `/giai-dau` bằng tài khoản giải riêng, không dùng Hạt Mầm, liên kết Giải tháng, Giải nhóm của bạn, Tạo giải nhóm, Thể lệ (icon mũi tên ra ngoài) và nút Đi tới khu Giải đấu.
- **Sắp ra mắt** (`LockedDeck.tsx`, cuối tab Sảnh chơi, tách bằng đường kẻ đứt): 3 thẻ úp (Thám tử Composite Man, Đọc vị dòng tiền, Giữ vững tay chèo), minh họa mờ sau lớp kính mờ (`backdrop-blur`), ổ khóa lắc khi rê. Nút **Nhắc tôi** có công tắc bật / tắt (núm trượt framer-motion), ghi vào danh sách chờ ở server (xem [Nhắc tôi](#nhắc-tôi)); bấm lần nữa để bỏ.
- Mọi trang `/tro-choi/*` có nút **Quay lại Sảnh Gieo Hạt** ở góc trên bên trái (`BackToLobby` trong `web/app/tro-choi/layout.tsx`).

### Nhắc tôi

Thẻ úp Sắp ra mắt có nút Nhắc tôi. Server lưu danh sách chờ ở bảng `game_waitlist` (người dùng, trò, lúc đăng ký, `notified_at`), mã trò là `SOON_GAMES`
trong `wyckoff/arcade.py`. Khi một trò ra mắt, người vận hành chạy:

```bash
python scripts/game_waitlist.py list                                            # số người chờ theo trò, không in danh tính
python scripts/game_waitlist.py launch composite-man --href /tro-choi/<đường-dẫn> --dry-run
```

`launch` ghi một tin chuông loại `game_launch` (nhóm Giải đấu, link vào trò) cho mỗi người đang chờ rồi đánh dấu `notified_at`, nên chạy lại không nhắc hai
lần. Không gửi email hay Telegram. Ra mắt xong thì chuyển thẻ khỏi `LockedDeck.tsx`, `SOON_GAMES` giữ mã để lịch sử còn đọc được.

### Giao diện Game Hub

Nâng cấp ngày 07/12/2026 cho Sảnh chơi, Bắt Nhịp Sóng Wyckoff và Thám Tử Báo Cáo Tài Chính. Hiệu ứng là keyframes trong `@theme static` của
`web/app/globals.css` và `framer-motion` (người dùng thêm cùng ngày: tab trượt, Cây Hạt Vàng, chuyển trạng thái nhiệm vụ, thẻ nổi bật, công tắc Nhắc tôi).
Cả hai tắt khi người dùng bật giảm chuyển động (`MotionConfig reducedMotion="user"` ở `ArcadeLobby`).

| Token / lớp | Công dụng |
|---|---|
| `--color-game-elev-1/2/3` | Ba tầng nền nổi dần: thẻ, ô HUD và thẻ đang rê, phím bấm |
| `--color-game-rim-hi`, `-rim-lo`, `-shadow` | Viền gradient sáng mép trên, bóng đổ; dùng qua lớp `game-card`, `game-card-hi` |
| `--color-game-xp`, `-xp-glow` | Thanh kinh nghiệm và vệt sáng chạy qua |
| `--color-game-<trò>` | Màu chủ đề của Game Mode Card |
| `--color-game-locked` | Thẻ úp Sắp ra mắt |
| `--color-game-paper`, `-spotlight` | Nền giấy Hồ sơ mật, đèn chiếu dòng số liệu |

| Hiệu ứng | Thời gian | Dùng ở |
|---|---|---|
| `game-shimmer` | 2,4 giây, lặp | Thanh kinh nghiệm (hiệu ứng lặp duy nhất của Sảnh, ngoài viền nhiệm vụ chờ nhận) |
| `game-fly` | 750ms | Hạt bay về ví khi nhận thưởng |
| `game-tab-in` | 220ms | Nội dung tab vừa hiện |
| `game-flash-pos`, `game-flash-neg` | 600ms | Viền chớp xanh / đỏ trên biểu đồ Bắt Nhịp Sóng khi công bố kết quả |
| `game-shake` | 320ms | Khung biểu đồ rung khi chọn sai |
| `game-boing` | 520ms | Chuông Nhắc tôi khi bật |

- **Bắt Nhịp Sóng Wyckoff:** ba nút là phím bấm vật lý (thân phím dày 5px theo màu hành động, nắp phím tắt 1, 2, 3, nhấn thì lún xuống, đã chọn giữ lún).
  Biểu đồ: vệt sáng `--color-game-spotlight` quanh phiên ra quyết định, chấm nhấp nháy ở nến cuối đang hiện, trục giá và trục phiên dùng font mono (chữ số đều cột). Khi đúng: viền biểu đồ sáng xanh, 12 hạt mầm bung ra, số % diễn biến 15 phiên bay lên, đúng từ 2 ván liền có nhãn "Chuỗi Nx"; số % ở thẻ kết quả đếm từ 0. Chuỗi không nhân thưởng: mỗi
  ván đúng vẫn +10 Hạt Mầm (người dùng chọn 07/12/2026). Khi sai: viền đỏ, khung biểu đồ rung, thuật ngữ then chốt trong lời giải thích được tô sáng (LPS, LPSY, Spring, UTAD, SOS, SOW, "thanh khoản cạn kiệt", "khối lượng thấp"...; `KEY_TERMS` ở `ReplayResult.tsx`). Enter hoặc Space sang ván tiếp. Màn tổng kết: vòng tỷ lệ đúng đếm từ 0%, huy hiệu thành tích có thanh tiến độ (`have`/`need` của `achievementsOf`), phân tích từng ván dạng accordion với nhãn Đúng / Chưa đúng / Hết giờ.
- **Thám Tử Báo Cáo Tài Chính:** hồ sơ có nền giấy, dải mép bìa, kẹp giấy và dấu MẬT (nhường chỗ cho con dấu kết luận). Rê chuột hoặc focus vào một
  phương án thì chiếu đèn các dòng số liệu phương án đó nói tới (`OPTION_ROWS` ở `web/lib/games/redflag.ts`), các dòng khác mờ đi. Đèn gắn theo câu chữ
  của phương án, phương án nhiễu cũng chiếu dòng của nó, nên không lộ đáp án; "Báo cáo sạch" không chiếu dòng nào.

### API

| Route | Việc |
|---|---|
| `GET /api/games/wallet` | Ví: `balance` (= `total`, Hạt Mầm chỉ tăng), `dew`, `dew_total`, `dew_today`, `dew_cap`, cấp (`level`, `title`, `icon`, `next_title`, `missing`, `progress_pct`), `streak`, `played_today`, `items`, `levels` |
| `GET /api/games/lobby` | `wallet`, `quests`, `stats` (mỗi trò: `plays`, `best`, `wins`, `seeds`), `store`, `board`, `reminders` (trò sắp ra mắt đã bấm Nhắc tôi) |
| `POST /api/games/plays` | `{game, ref, score, won, seeds, detail}`; trả `seeds` thực cộng, `dew` (Giọt Sương, chỉ Thử thách), `dew_note`, `capped`, `duplicate`, `wallet`. 120 lần mỗi giờ |
| `POST /api/games/quests/{mã}/claim` | Nhận thưởng nhiệm vụ; 409 khi chưa làm hoặc đã nhận |
| `POST /api/games/store/buy` | `{item, confirm: true}`; 409 khi không đủ Giọt Sương, đã có, món sắp có; 400 khi thiếu `confirm` |
| `POST /api/games/items/magnifier/use` | Dùng một kính lúp trong kho; 409 khi hết |
| `POST /api/games/water` | Tưới Cây Hạt Vàng: +5 Hạt Mầm một lần mỗi ngày, trả `seeds`, `wallet`; 409 khi đã tưới. Ví có `watered_today`, `water_seeds` |
| `POST /api/games/soon/{trò}/remind` | `{on: true|false}` bật / tắt Nhắc tôi; trả `reminders`. 422 khi mã trò không có trong `SOON_GAMES`. 60 lần mỗi giờ |

### File

- **Bảng xếp hạng theo từng trò chơi:** tab Bảng xếp hạng có danh sách loại bảng (Bảng Vàng tuần và 6 trò), bấm vào thì mở một bảng. `GET /api/games/boards/{trò}` (`ArcadeStore.game_board`): top 20, kèm dòng của người xem và hạng thật nếu ngoài top; xếp theo điểm cao nhất của từng người (`game_plays.score`, hòa thì nhiều ván hơn), Dự Đoán Phiên Mai theo số phiếu đúng; danh sách và số người chơi ở `game_boards` của `/api/games/lobby`. Điểm của trò chạy ở trình duyệt là tự báo.

| File | Vai trò |
|---|---|
| `wyckoff/arcade.py` | Ví Hạt Mầm và Giọt Sương, cấp bậc, chuỗi ngày, lượt chơi có trần, nhiệm vụ, cửa hàng, kính lúp, Bảng Vàng, bảng `game_plays`, `game_quest_claims`, `game_items`, `game_dew`; `grant_dew` |
| `wyckoff/web/arcade_routes.py` | Route `/api/games/wallet`, `lobby`, `plays`, `quests`, `store`, `items`, `soon` |
| `scripts/game_waitlist.py` | Số người chờ theo trò, báo trò ra mắt cho người bấm Nhắc tôi |
| `web/lib/games/arcade.ts` | Kiểu dữ liệu, kho ví `useSeedWallet`, `reportPlay` |
| `web/components/games/arcade/` | `ArcadeLobby`, `GameSubNav`, `ProfileCard`, `GoldenTree`, `QuestsCard`, `CoinFlight`, `GameShowcase`, `LockedDeck`, `SeedStore`, `BoardsTab`, `SeedReceipt`, `BackToLobby`, `levels.tsx`, `DewIcon`, `SeedWalletRow` |
| `tests/test_arcade.py` | Cấp bậc, chuỗi ngày, quà khởi nghiệp, lượt chơi trùng, trần mỗi ngày, nhiệm vụ, cửa hàng, kính lúp, huy hiệu, Bảng Vàng, API; Giọt Sương (chỉ Thử thách, Thám Tử không có, chấm lại Đấu Trường, trần ngày, quà chuyển đổi) |
