---
description: Xây một mini-game tài chính mới cho Paper Pro theo 4 giai đoạn (khảo sát, thiết kế chờ duyệt, code và mở khóa ở Sảnh Gieo Hạt, tự chơi thử và sửa lỗi)
argument-hint: <tên game & ý tưởng cốt lõi, ví dụ "Thanh Toán Đáy Hố: đọc biểu đồ nến và volume, chọn Spring hay Upthrust">
---

# /new-game

Yêu cầu của người dùng: **$ARGUMENTS**

Chạy tuần tự bốn giai đoạn. **Giai đoạn 2 phải dừng và chờ người dùng duyệt**; giai đoạn 3 chỉ bắt đầu khi họ trả lời "OK" hoặc đưa chỉnh sửa nhẹ. Không tự bỏ qua bước duyệt.

Quy tắc chung áp dụng cho mọi giai đoạn (theo `CLAUDE.md` và `.claude/rules/web.md`):
- Code, comment, chữ giao diện viết tiếng Việt có dấu. Thuật ngữ Wyckoff giữ tiếng Anh (SC, AR, Spring, SOS, UTAD...).
- Số hiển thị kiểu Việt Nam. Mọi số Hạt Mầm, XP, cấp, tỷ lệ, điểm, đồng hồ đếm ngược dùng `tabular-nums` (thường kèm `font-mono`).
- Không hard-code mã hex; màu lấy từ token trong `web/app/globals.css`. Game có màu chủ đề riêng `--color-game-<trò>`.
- Không lời khuyên mua bán, không xếp hạng "mã tốt nhất". Game chỉ dạy đọc tín hiệu và giải thích kiến thức.
- Không chạy `python scripts/check.py` (đang tắt theo `CLAUDE.md`). Sau mỗi lần sửa `web/`, chạy `cd web && npm run typecheck && npm run lint`.
- Không commit, không push, không tạo PR.
- Dữ liệu game phải tất định, không gọi mạng khi chơi. Không đưa khóa, token hay dữ liệu danh mục thật vào game.

**Lưu ý về skill:** các skill `game-skills`, `game-ui-frontend`, `gamified-app` và `superdesign` hiện không có trong danh sách skill đã bật. Khi tới giai đoạn 3, thử gọi từng cái bằng `Skill`. Nếu không có, dùng thay thế: `ui-ux-pro-max:ui-styling`, `ui-ux-pro-max:ui-ux-pro-max`, `example-skills:frontend-design`, cộng quy tắc trong `.claude/rules/web.md` và mục "Giao diện trò chơi" của `CLAUDE.md`. Ghi rõ trong báo cáo cái nào đã dùng, cái nào không có.

Ghi nhận thuật ngữ: codebase dùng **Hạt Mầm** (đơn vị ví, bảng `game_seeds`), không dùng "Hạt Vàng". Ruộng ở đầu Sảnh (mỗi Hạt Mầm một cây) là `FieldHero.tsx` và `field/`. Khi viết spec, dùng đúng tên trong code; nếu người dùng nói "Hạt Vàng" thì hỏi lại trong giai đoạn 2.

## Giai đoạn 1: Khảo sát và đồng bộ kiến trúc

Đọc code, không sửa file:

1. **Sảnh Gieo Hạt:** `web/components/games/arcade/ArcadeLobby.tsx` (bố cục, thẻ úp "Sắp ra mắt"), `games.ts` (danh sách game), `GameShowcase.tsx`, `art/covers.ts` (tranh từng game), `LockedDeck.tsx`, `levels.tsx` (cấp và XP), `QuestsCard.tsx` (nhiệm vụ và nhãn từng game), `SeedStore.tsx`, `SeedReceipt.tsx`, `FieldHero.tsx`, `field/` (cảnh ruộng three.js).
2. **Game đã có:** `web/components/games/replay/` (Bắt Nhịp Sóng Wyckoff: `ReplayGame.tsx`, `ReplayLobby.tsx`, `ReplaySummary.tsx`) và `web/components/games/redflag/` (Thám Tử Báo Cáo Tài Chính: `RedFlagGame.tsx`, `RedFlagLobby.tsx`, `RedFlagSummary.tsx`). Ghi lại cấu trúc route trong `web/app/tro-choi/` và layout của chúng.
3. **Server:** `wyckoff/arcade.py` (sổ `game_seeds`, `game_plays`, cộng thưởng, XP, chuỗi ngày), `wyckoff/web/arcade_routes.py`, `web/lib/games/arcade.ts`. Đọc `docs/games.md` để nắm quy ước đã chốt.

Từ đó rút ra và ghi nhận ngắn gọn (không cần báo cáo dài):
- **Design tokens:** nền, `game-card` / `game-card-hi`, `--color-game-elev-*`, `--color-game-rim-*`, bo góc, bóng đổ, màu chủ đề.
- **Chuyển động:** `framer-motion` hoặc keyframes trong `globals.css`, bọc bằng `MotionConfig reducedMotion="user"`.
- **Thưởng và tiến độ:** cách tính Hạt Mầm, XP, combo chuỗi ngày, và cách lưu tiến độ (server hay `localStorage`).
- **Ba màn hình chuẩn:** Mission Briefing (bắt đầu) → Gameplay Arena (chơi) → Debriefing (tổng kết, nút quay lại Sảnh).

## Giai đoạn 2: Bản thiết kế game (dừng để duyệt)

Viết bản tóm tắt **dưới 20 dòng**, gồm ba mục:

1. **Core Loop:** người chơi nhìn dữ liệu gì, ra quyết định gì, phản hồi thắng hay thua ra sao. Ghi số câu hỏi và thời lượng dự kiến mỗi ván (ví dụ 5–8 câu, 30–45 giây).
2. **Bộ dữ liệu mẫu:** 5–8 tình huống tài chính sát thực tế thị trường Việt Nam. Mỗi tình huống có một dòng giải thích kiến thức hiện sau lượt chơi. Dùng mã và số liệu minh họa, không dùng số của mã thật đang giao dịch.
3. **Bố cục màn hình:** tỷ lệ khu vực dữ liệu hoặc biểu đồ so với khu vực nút, và phím tắt `[1]`, `[2]`, `[3]` ứng với từng lựa chọn.

Sau bản tóm tắt, **dừng lại và hỏi đúng câu này**:

> Bạn chốt bản thiết kế này để tôi bắt đầu code và test tự động chứ?

Không viết code ở giai đoạn này. Dùng `wrap_up` với một câu hỏi duy nhất nếu có sẵn, không lặp lại bản tóm tắt trong câu hỏi.

## Giai đoạn 3: Triển khai và mở khóa trên Sảnh Gieo Hạt

Chỉ làm sau khi người dùng đồng ý. Nếu họ chỉnh sửa nhẹ thì áp dụng chỉnh sửa vào spec trước.

1. **Route:** tạo `web/app/tro-choi/<slug>/page.tsx` là Server Component (chỉ khung và tiêu đề). Mọi phần có state, tương tác hay animation nằm trong component `"use client"` đặt ở lá thấp nhất, ví dụ `web/components/games/<slug>/`.
2. **Ba màn hình:** Briefing, Arena, Debriefing. Dữ liệu mẫu đủ 5–8 tình huống, mỗi tình huống có đáp án đúng, lời giải thích và nhãn kiến thức. Phím `[1]`, `[2]`, `[3]` và nút tương ứng hoạt động.
3. **Ba trạng thái:** mọi khối số liệu có Skeleton giữ đúng khung, câu Empty rõ ràng, và thông báo Error kèm cách thử lại.
4. **Thưởng:** tính Hạt Mầm và XP theo quy tắc đã chốt ở giai đoạn 2, qua hàm dùng chung trong `wyckoff/arcade.py` và `web/lib/games/arcade.ts`. Không tự tính thưởng trong component. Nếu cần route mới, thêm vào `wyckoff/web/arcade_routes.py`.
5. **Mở khóa trên Sảnh:** thêm game vào danh sách trong `GameShowcase.tsx` (mở rộng kiểu `GameId`), gỡ game khỏi thẻ úp "Sắp ra mắt" trong `LockedDeck.tsx` nếu đang có ở đó, và đổi nút thành **"Chơi ngay"** dẫn tới route mới. Thêm nhãn nhiệm vụ trong `QuestsCard.tsx` nếu game có nhiệm vụ.
6. **Kiểm tra tĩnh:** `cd web && npm run typecheck && npm run lint`. Nếu có sửa `wyckoff/`, chạy `pytest -q tests/test_arcade*.py` (hoặc test tương ứng).

## Giai đoạn 4: Tự chơi thử và sửa lỗi

1. **Server:** đảm bảo API và web đang chạy. Dùng `.claude/launch.json` (`wyckoff-web` cho `serve.py`, `wyckoff-next` cho `npm run dev`) qua `preview_start`, hoặc chạy ở nền bằng `run_in_background`. Không chạy dev server bằng Bash chặn.
2. **Đăng nhập:** nếu route cần tài khoản, dùng phiên chơi thử như đã làm với `/dau-tu-gia-lap` (`/bat-dau`, đặt một tên thử như `ui-test`). Không nhập mật khẩu thật.
3. **Chơi thử từ đầu đến cuối bằng Playwright MCP** (`mcp__playwright__*`, nạp bằng `ToolSearch` nếu chưa có):
   - Bấm **Bắt đầu** ở Briefing.
   - Chọn đáp án ở từng vòng, kiểm tra phản hồi thắng hay thua và lời giải thích sau mỗi lượt.
   - Đi tới Debriefing và kiểm tra điểm, Hạt Mầm, XP đã cộng.
   - Bấm quay lại Sảnh Gieo Hạt và kiểm tra thẻ game hiện **Chơi ngay**.
   - Ghi lại mọi bước đã làm và bước nào không làm được (ví dụ nút cần tài khoản thật).
4. **Ảnh chụp:** ở cả ba trạng thái (Briefing, Arena, Debriefing), chụp Desktop 1440x900 và Mobile 390x844 vào `output/ui-verify/<slug>-<trạng-thái>-<desktop|mobile>.png`. Chụp trước khi đóng hộp hướng dẫn nếu có.
5. **Console:** đọc `browser_console_messages` ở mỗi trạng thái. Lỗi runtime, hydration và 4xx/5xx trên `/api/*` là lỗi.
6. **Reviewer:** gọi Agent với `subagent_type: "ui-ux-reviewer"` ở chế độ ảnh chụp (mục 0a). Truyền đủ đường dẫn ảnh, nội dung console và các bước đã chơi.
7. **Vòng sửa:** nếu kết luận là FAIL, sửa đúng các lỗi BLOCK và MAJOR theo `file:dòng` đã nêu, chạy lại typecheck và lint, chụp lại ảnh, rồi gọi reviewer lại. **Tối đa ba vòng.**

**Về mục tiêu "PASS 100%":** reviewer xếp mức lỗi là BLOCK, MAJOR và MINOR. PASS nghĩa là không còn BLOCK hoặc MAJOR. Các lỗi MINOR còn lại phải được liệt kê rõ, không được coi là đã sạch. Nếu sau ba vòng vẫn còn BLOCK hoặc MAJOR thì dừng và báo cáo, không báo là PASS.

## Báo cáo cuối

Gửi người dùng một báo cáo ngắn gồm:

1. **Kết quả:** PASS hoặc FAIL, sau bao nhiêu vòng, và danh sách lỗi MINOR còn lại.
2. **Đã thay đổi:** route, component, file server, file cấu hình Sảnh (`GameShowcase.tsx`, `LockedDeck.tsx`, `QuestsCard.tsx`).
3. **Đã chơi thử:** các bước đã chạy từ Briefing đến Debriefing, và nút quay lại Sảnh có hoạt động không.
4. **Ảnh chụp:** đường dẫn đầy đủ trong `output/ui-verify/` (dạng link markdown).
5. **Skill:** cái nào đã gọi được, cái nào không có và đã dùng thay thế gì.
6. **Chưa kiểm:** CLS, theme sáng, tablet, hover, và mọi thứ không chạy được.

Không nói là đã PASS nếu reviewer chưa kết luận PASS. Không nói là đã chơi thử nếu chưa đi đủ ba màn hình.
