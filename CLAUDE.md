# CLAUDE.md

Chỉ dẫn cho Claude Code khi làm việc trong repo này. Quy tắc chi tiết theo vùng code nằm trong `.claude/rules/` và tự nạp khi sửa file tương ứng (bảng cuối file).

## Dự án

Phân tích cổ phiếu Việt Nam theo phương pháp Wyckoff. Engine Python tính toàn bộ (sự kiện, pha, giai đoạn, tin cậy), LLM chỉ diễn giải; API FastAPI và giao diện Next.js.

- Code, comment, tài liệu và giao diện viết tiếng Việt; thuật ngữ Wyckoff giữ tiếng Anh (SC, AR, Spring, SOS...).
- Số hiển thị kiểu Việt Nam (`1.725,36`, `06/11/2026`), giá tính bằng nghìn đồng (đã điều chỉnh).
- Máy chạy Windows. Mã `DEMO` dùng dữ liệu tổng hợp (`wyckoff/synthetic.py`) nên test và demo chạy không cần mạng.
- Giá ngày lấy thẳng từ DNSE Open API (`wyckoff/data/dnse_ohlc.py`, `data.provider: dnse` trong `config/v3.yaml`, #46) bằng khóa market data `WYCKOFF_DNSE_MD_*` trong `.env`, dùng chung với nến realtime #70. `vnstock` 6 chỉ còn là dự phòng và nguồn của `Config()` / `backtest.py` (khóa đặt bằng `vnstock-oapi keys set <nguồn>`); gói đang bị PyPI cách ly. Server chỉ đọc CSV trong `cache/` ([docs/data-source.md](docs/data-source.md#nguồn-dnse-trực-tiếp)).

## Lệnh

```bash
python scripts/check.py                     # chạy đủ các bước CI trên máy (pytest, typecheck, lint, build, test giao diện); đang tắt: chỉ chạy khi người dùng yêu cầu
pytest -q tests_ui                           # test giao diện Playwright (#67), cần requirements-ui.txt, chromium và bản build của web/ (docs/ui-tests.md)
python scripts/seed_demo.py --dry-run       # tài khoản thử cho test giao diện, chỉ chạy với Postgres trên máy này
pytest -q                                   # toàn bộ test, không gọi mạng; test có database tự chạy Postgres bằng Docker hoặc dùng WYCKOFF_TEST_DATABASE_URL
pytest tests/test_detectors.py::test_no_lookahead   # một test
python run.py --demo                        # CLI trên dữ liệu tổng hợp -> output/
python run.py HPG --explain --no-llm        # báo cáo HTML, diễn giải theo mẫu
python backtest.py                          # event study, dùng Config() mặc định
python scripts/event_explore.py --event sos --cache-dir output/h8/cache  # số đo khám phá so với placebo (bc, sos, ps, ut, sow; structure: đếm LPS, nhãn, pha D; lps: LPS xuyên nhẹ bật so với tắt; early: Spring, UT xuyên trước mốc bật so với tắt; behavior: LPS từ chối giá thấp, Markup lấy lại kháng cự; ar: AR dời lên đỉnh cao hơn, SOW trùng phiên SC; restart: Spring thất bại vì đáy mới mở cú xuyên mới; springtest: Spring tại phiên rũ bỏ, Test xuyên hỗ trợ; scmulti: SC nhiều phiên; scvol: SC so volume thật, phiên cầu phủ định cú thủng đáy SC; sclowvol: SC một phiên volume thấp; armargin: ngưỡng dời AR; shallowexit: thoát range nông chờ xác nhận; deepnegate: phiên sau phủ định cú thoát sâu; scinrange: SC dưới hỗ trợ range được lấy lại là Spring; stspring: ST trùng phiên Spring; closebound, hybridbound: Spring, SOS, LPS, Test, UTAD với biên range theo close, biên lai so với biên cấu trúc)
python scripts/h9_eval.py --cache-dir output/h8/cache --reference-v3     # chấm H9 theo docs/h9-preregistration.md (thật và ba bản placebo)
python scripts/range_boundary_compare.py --cache-dir output/h8/cache --workers 10  # #52: biên range theo pivot so với biên cấu trúc, ca thoát sai -> output/range52/
python scripts/exit_eval.py --cache-dir output/h8/cache --workers 12   # #14: bán theo quy tắc so với giữ tiếp, điểm vào là sự kiện, đối chứng ngẫu nhiên và placebo -> output/exit14/ (docs/exit-backtest.md)
python serve.py --no-llm                    # API http://127.0.0.1:8000/api/docs
cd web && npm run dev                       # giao diện http://localhost:3000, cần serve.py đang chạy
cd web && npm run typecheck && npm run lint && npm run build
python scripts/sync_cache.py --no-upload    # cập nhật giá vào cache/
python scripts/sync_course.py --host user@server [--no-video]  # đẩy tài liệu, slide, quiz, video khóa học lên server (docs/deploy.md#khóa-học)
python scripts/sync_symbols.py --dry-run    # #90: tên công ty cho ô tìm cổ phiếu, từ file Excel niêm yết của sàn (mặc định data/co-phieu-niem-yet/cp-niem-yet.xlsx, HOSE) vào config/symbols.csv; giữ tên thường gọi
python scripts/rotate_data_key.py --dry-run   # mã hóa lại token của người dùng sau khi đổi WYCKOFF_DATA_KEY (docs/database.md#đổi-khóa-dữ-liệu)
sudo WYCKOFF_KEYVAULT=<vault> python3 scripts/keyvault_secrets.py --dry-run  # trên VM Azure: khóa từ Key Vault ra /run/wyckoff/secrets (docs/deploy.md#khóa-trong-key-vault)
python scripts/check_dnse_data.py HPG FPT VNINDEX  # nguồn DNSE trực tiếp (#46): khóa, độ phủ, độ khớp với cache/
python scripts/check_vnstock.py HPG --compare-cache  # vnstock (dự phòng): khóa từng nguồn, độ phủ, độ khớp với cache/
python scripts/check_macro.py [--source nso imf]   # #83: thử từng nguồn vĩ mô (NHNN, Cục Thống kê, IMF, World Bank, FRED), kỳ mới nhất, độ trễ; chỉ đọc (docs/macro.md#kiểm-tra-nguồn)
python scripts/sync_macro.py [--dry-run] [--backfill 2015]  # #83: số liệu vĩ mô vào Postgres, có ngày công bố; FRED cần WYCKOFF_FRED_API_KEY (docs/macro.md#đồng-bộ); --source lich chỉ lịch công bố FRED (docs/macro.md#lịch-công-bố)
python scripts/scan_market.py [--no-update] [--dry-run] # quét mọi mã cho trang Lọc cổ phiếu; lịch 15:15 bằng Task Scheduler (docs/screener.md#chạy-tự-động)
python scripts/send_alerts.py --dry-run     # cảnh báo Telegram và email theo từng tài khoản, chỉ in
python scripts/notify_fills.py --dry-run [--any-time]  # #75: báo lệnh DNSE khớp, chỉ in; lịch 2 phút một lần trong phiên (docs/alerts.md#lệnh-dnse-khớp)
python scripts/purge_trials.py --dry-run    # #88: in số phiên chơi thử quá 7 ngày chưa ai nhận sẽ xóa; lịch 03:30 (docs/trial.md#dọn-dẹp)
python scripts/purge_ticks.py --dry-run     # #89: lệnh khớp cả ngày của Bước giá, giữ 20 phiên gần nhất; lịch 03:45 (docs/paper-trading.md#lệnh-khớp-cả-ngày)
python scripts/paper_match.py --dry-run     # #85: khớp lệnh Đầu tư giả lập sau phiên bằng nến phút DNSE, rồi điều chỉnh quyền (#86), in số lệnh, không ghi; lịch 15:10, 16:40 (docs/paper-trading.md#job-khớp-sau-phiên)
python scripts/contest.py rank --dry-run    # #86: giải đấu (list, create, rank, close, remind, narrate), xếp hạng phiên chưa xếp, không ghi; remind: nhắc lễ trao giải; narrate: thuyết minh lễ bằng Azure; chưa có lịch (docs/contests.md#script)
python scripts/ceremony_demo.py --people 30 --dry-run  # #86: lễ trao giải thử với người tham gia ngẫu nhiên, chỉ Postgres trên máy này; --xoa dọn (docs/contests.md#lễ-thử)
python scripts/forward_test_ready.py --no-update  # chỉ in vị thế giả định đang đạt tiêu chí Chốt lãi / Chốt lỗ của trang Giả lập mua bán (#60), không ghi, không có lịch
python scripts/build_course.py --check      # kiểm tra slide, quiz và kiểm tra cuối chương đã có; --dry-run --chapter 2 liệt kê bài sẽ sinh (sinh thật tốn tiền API)
python scripts/build_video.py 1-1 --dry-run  # video bài giảng từ slide và lời giảng, cần web đang chạy (docs/course.md#video)
python scripts/build_video.py --say "Sau SC là AR." --out output/thu.mp3  # nghe thử một câu; --lexicon đọc theo config/pronunciation.yaml (#56, mặc định không dùng)
python scripts/build_exercises.py --dry-run # đề bài tập đánh dấu SC, Spring, SOS và BC, UTAD, SOW từ cache/; bỏ --dry-run để ghi data/course/exercises.json
python scripts/set_password.py --write      # đặt tài khoản admin vào .env (docs/deploy.md)
python scripts/reset_mfa.py <login> --dry-run   # tắt hai lớp khi mất điện thoại và mã khôi phục (docs/accounts.md#xác-thực-hai-lớp)
gh workflow run deploy.yml [-f commit=abc1234]  # deploy lên VM Azure qua az vm run-command; trên VM: deploy/deploy.sh main|<commit>|--status (docs/release.md#deploy-tự-động)
python scripts/invite.py [--uses 5] [--list] # mã mời đăng ký tài khoản (docs/accounts.md)
python scripts/grant_plan.py admin month --dry-run  # cộng hạn gói bằng tay (docs/subscription.md)
python scripts/llm_usage.py --days 7 --by user     # lượt dùng và chi phí LLM theo ngày, người dùng, model (docs/llm-usage.md)
python scripts/migrate_to_postgres.py --dry-run     # chép một lần các file SQLite cũ (data/*.db) sang WYCKOFF_DATABASE_URL (docs/database.md)
```

## Kiến trúc

**Pipeline** (`wyckoff/pipeline.py::analyze` → `AnalysisResult`): chỉ báo → swing → trading range → sự kiện (SC/Spring/SOS, rồi PS/AR/ST/LPS/UTAD) → vòng đời sự kiện → pha A–E → giai đoạn → đánh giá lại (`revision.py`).

- `result.events` / `result.phases`: nhật ký causal tại từng thời điểm, nguồn duy nhất cho backtest và điểm tin cậy.
- `result.revision`: đánh giá lại nhãn bằng dữ liệu về sau (tiềm năng → xác nhận → bác bỏ), dashboard vẽ theo lớp này. Cùng nhóm "chỉ ghi nhận" với phía phân phối, vòng đời và giai đoạn.
- Cấu hình: ngưỡng trong dataclass `wyckoff/config.py`. Dashboard và `run.py` dùng `config/v3.yaml`; `Config()`, `config/default.yaml`, `backtest.py` và test giữ hành vi cũ.

**LLM** (`wyckoff/agent/`): `payload.py` dựng JSON tất định → `explain.py` / `ask.py` gọi Claude → `validate.py` kiểm tra mọi con số, ngày và ID có trong payload → sai thì thử lại 1 lần rồi về báo cáo theo mẫu (`report.py`). Hỏi Agent (#8) nhớ 6 lượt do trình duyệt gửi kèm (server không lưu) và so sánh tới 3 mã: `build_ask_payload` ghép payload từng mã và bảng so sánh, câu nhắc đúng một mã thì số phải thuộc payload của mã đó (`docs/llm-usage.md#hội-thoại-nhiều-lượt`).

**Dịch vụ và web:**

| Module | Vai trò |
|---|---|
| `wyckoff/service.py` | Tải OHLCV theo khung (1W gộp từ 1D), `run_analysis`, bối cảnh VN-Index (`load_market`, `prepare_index`), `update_symbol` / `cached_symbols` cho script |
| `wyckoff/web/store.py` | `Settings` (biến `WYCKOFF_*`), `AnalysisStore` (cache theo mã và khung, có TTL), `scan_runner`; tách khỏi app để script dùng được |
| `wyckoff/web/viewmodel.py` | `build_view`: JSON cho dashboard; danh mục, cảnh báo và trình quét đều đọc view model này |
| `wyckoff/web/app.py` | Các route `/api/*`; middleware trả 401 khi chưa đăng nhập, trừ `PUBLIC_PATHS` và tiền tố `PUBLIC_PREFIXES` (thẻ chia sẻ #86, `is_public_path`) |
| `wyckoff/web/auth.py` | Tài khoản: admin trong `.env` (`WYCKOFF_AUTH_USER`, `WYCKOFF_AUTH_PASSWORD_HASH`), người dùng tự đăng ký bằng email và mã mời (xin mã ở trang đăng ký, admin duyệt, kèm gói Khách mời 7 ngày, #59); băm scrypt, phiên, token xác minh và đặt lại mật khẩu (`docs/accounts.md`). Để trống admin thì không bật đăng nhập và chỉ chạy trên `127.0.0.1` |
| `wyckoff/alerts.py`, `wyckoff/alert_channels.py` | Cảnh báo sau phiên: so trạng thái, soạn tin, gửi Telegram; nơi nhận theo từng người dùng (chat Telegram tự liên kết bằng mã một lần, email, công tắc gần đạt), `user_channels` chọn kênh (`docs/alerts.md`). Báo lệnh DNSE khớp (#75) ở `wyckoff/fill_notices.py`: loại tin, bảng `user_order_notices`, công tắc `fills_since`; tin không có số lượng hay giá |
| `wyckoff/mailer.py`, `wyckoff/web/ratelimit.py` | Gửi email qua SMTP (chưa cấu hình thì ghi ra log); giới hạn tần suất cho các route tài khoản |
| `wyckoff/course.py` | Khóa học: tách `docs/wyckoff/chapter-NN-*.md` thành bài, slide theo mẫu, kiểm tra slide do LLM sinh (`validate_slides`), `COURSES` và `CourseStore` cho `/api/courses`, `COURSE_LINKS` (nhãn dashboard -> bài học); quiz theo bài (`validate_quiz`, `data/course/quiz/`) và kiểm tra cuối chương (`validate_chapter_quiz`, `quiz/chuong-N.json`); tiến độ học, lượt làm bài tập và quiz theo người dùng ở `wyckoff/course_progress.py`; bài tập đánh dấu sự kiện (chọn đoạn, đáp án của engine, chấm) ở `wyckoff/exercises.py`; video bài giảng (dòng thời gian, phụ đề, manifest, bảng phát âm thuật ngữ `config/pronunciation.yaml`, tùy chọn) ở `wyckoff/course_video.py`. Tài liệu và `data/course/` không commit |
| `wyckoff/llm_usage.py` | Chi phí LLM và hạn mức hỏi Agent (#41): bảng `llm_usage` (token, chi phí USD theo `config/llm_prices.yaml`, không lưu câu hỏi), giữ chỗ lượt hỏi có khóa theo người dùng, hạn mức theo hạng gói (`ask_quota` trong `tiers` của `config/plans.yaml`, #36), trần chi phí ngày `WYCKOFF_LLM_DAILY_BUDGET_USD` (`docs/llm-usage.md`) |
| `wyckoff/admin.py` | Trang quản trị (#42): `AdminStore` đọc tài khoản, gói, đơn, `llm_usage` cho `/api/admin`; nhật ký `admin_log`; khóa, mở khóa qua `Auth.set_locked`, gia hạn qua `BillingStore.grant`; chỉ admin (`docs/admin.md`) |
| `wyckoff/billing.py`, `wyckoff/payments.py` | Gói đăng ký: đơn, hạn dùng, phiếu thu; cổng thanh toán: mặc định cổng giả lập, PayOS thu tiền thật chỉ bật khi có `WYCKOFF_PAYMENTS_LIVE=1` (`docs/subscription.md`) |
| `wyckoff/access.py` | Phân quyền theo hạng gói (#36): `tiers` trong `config/plans.yaml` (hạn mức hỏi Agent, tính năng, chương khóa học, số mã `portfolio_max` / `watchlist_max` của #43), middleware trả 403 `plan_required` theo đường dẫn (`requirement`); hết hạn không xóa dữ liệu (`docs/subscription.md#phân-quyền`) |
| `wyckoff/portfolio.py` (chốt, #61) | Chốt lãi, chốt lỗ ở Nắm giữ: `PortfolioStore.close` / `closed` / `reopen`, bảng `user_closed_positions` lưu kèm quy tắc và bộ quy tắc của mã; lịch sử chốt so sánh bằng `ForwardTester` của #60; `/api/portfolio/{symbol}/close`, `/api/portfolio/closed` (`docs/forward-test.md#chốt-ở-nắm-giữ`). Mua thêm (#65): `buy` / `buys` / `undo_buy`, bảng `user_holding_buys`, giá vốn bình quân gia quyền, ngày mua đầu giữ nguyên; `/api/portfolio/{symbol}/buy` (`docs/forward-test.md#mua-thêm`) |
| `wyckoff/mfa.py` | Xác thực hai lớp (#78): TOTP RFC 6238, mã khôi phục (chỉ lưu SHA-256), QR bằng `segno`; khóa TOTP qua `SecretStore` (`totp`); trạng thái ở `accounts.mfa_*`, `sessions.mfa_at` / `reauth_at`; đăng nhập hai bước `/api/auth/login/mfa`, xác nhận lại `/api/auth/reauth` (10 phút) trước thao tác DNSE, đổi mật khẩu; `WYCKOFF_MFA_ENFORCE=1` bắt buộc với admin và `/api/broker/*` (`docs/accounts.md#xác-thực-hai-lớp`) |
| `wyckoff/user_settings.py` | Cài đặt cá nhân (#73): bảng `user_settings` (giao diện `dark` / `light` / `system`; bố cục thẻ trang Vĩ mô `macro_cards`, #83), `/api/account/settings`, cookie `wyckoff_theme` đặt lúc lưu và lúc đăng nhập để `app/layout.tsx` áp bộ màu trước khi vẽ; trang `/tai-khoan/cai-dat` (`docs/handoff-dashboard.md#design-tokens-used`) |
| `wyckoff/macro.py`, `wyckoff/macro_sources.py`, `wyckoff/macro_view.py`, `wyckoff/macro_calendar.py` | Vĩ mô trong nước và thế giới (#83): danh mục chuỗi `SERIES`, bảng `macro_observations` có ngày công bố (`MacroStore.series_as_of` không look-ahead, số bị sửa thêm dòng mới); bộ tách số NHNN, Cục Thống kê (Excel), IMF, World Bank, FRED và bảng nhập tay (`SBV_POLICY_DECISIONS`, `PMI_HISTORY`, `GDP_HISTORY`) dùng chung cho `check_macro.py` và `sync_macro.py`; server chỉ đọc database (`docs/macro.md`); `macro_view.py` tính thẻ chỉ số và chuỗi cho `/api/macro*`, tab Vĩ mô Việt Nam / Thế giới trong `/thi-truong`; Tóm tắt kỳ này (`wyckoff/agent/macro_summary.py`: payload tất định, kiểm tra, bản theo mẫu) do `sync_macro.py` viết vào bảng `macro_summaries`; Lịch công bố (`macro_calendar.py`: sắp công bố 60 ngày, vừa công bố 30 ngày; lịch FRED của CPI, việc làm Mỹ trong bảng `macro_calendar` do nguồn `lich` ghi, họp FOMC chép tay ở `FOMC_MEETINGS`, Cục Thống kê và PMI theo quy tắc ước tính; không có số dự báo) trong `calendar` của `/api/macro` |
| `wyckoff/watchlist.py` | Danh sách theo dõi (#43): bảng `user_watchlist` (mã, ngày thêm; không số lượng, giá vốn), `watch_row` từ view model; trang `/danh-muc/theo-doi`, `/api/watchlist` (`docs/watchlist.md`) |
| `wyckoff/forward_test.py` | Giả lập mua bán (#60, giao diện bỏ ở #85, đường dẫn chuyển sang `/dau-tu-gia-lap`; bảng và API giữ): vị thế giả định (bảng `ft_positions`, `ft_rules`, có số lượng và giá mua nên là dữ liệu riêng), quy tắc theo giá chấm bằng `evaluate_rule`; hệ thống không tự bán: quy tắc đạt thì hiện nhãn Chốt lãi / Chốt lỗ, người dùng tự chốt, lần đầu quy tắc đạt được lưu làm tín hiệu (bán theo quy tắc giả định ở mở cửa phiên sau); lệnh chốt trừ `backtest.cost_pct`, so với giữ tiếp ở 5/20/60 phiên và với bán theo quy tắc; mọi người dùng, không phân gói, tối đa 50 vị thế; trang `/danh-muc/kiem-tra-quy-tac-ban`, `/api/forward-test` (`docs/forward-test.md`) |
| `wyckoff/paper/` | Đầu tư giả lập (#85), đang làm: `settings.py` (`config/paper.yaml`: vốn, phí, thuế, thanh khoản, T+2), `calendar.py` (giờ phiên từng sàn, `config/holidays.yaml`, `session_for` phiên áp dụng và mốc nến sớm nhất, `settle_at` T+2), `rules.py` (`check_order`: loại lệnh theo sàn, lô 100, bước giá, trần sàn, sức mua, số lệnh chờ; tiền phong tỏa, phí, thuế bằng đồng), `matching.py` (`match_order` theo nến 1 phút, chỉ nến từ lúc đặt, giới hạn thanh khoản, trần sàn không còn đối ứng), `store.py` (`PaperStore.for_user`: bảng `paper_accounts`, `paper_orders`, `paper_fills`, `paper_ledger` chỉ thêm dòng; đặt, hủy, `settle_session` khớp sau phiên, số dư và vị thế tính từ lệnh khớp, đặt lại vốn mở tài khoản mới; giá cuối phiên `paper_day_marks` mỗi mã một dòng cho lãi lỗ trong phiên), `minutes.py` (nến phút DNSE `/price/ohlc` `resolution=1`), `job.py` (`run_match`: phiên đã đóng, mỗi mã tải một lần, lỗi thì giữ lệnh tới đầu phiên sau, cho `scripts/paper_match.py`), `quotes.py` (sàn, giá tham chiếu từ `secdef` DNSE hoặc đóng cửa phiên trước), `rights.py` (điều chỉnh quyền #86: mốc `paper_marks`, bù tiền `paper_rights` khi giá cũ trong `cache/` bị điều chỉnh, trừ vào giá vốn), `exits.py` (quy tắc bán `paper_rules` chấm bằng `evaluate_rule` theo giá vốn ảo, nhãn Chốt lãi / Chốt lỗ, quy tắc chưa báo cho `send_alerts.py` qua `paper_rule_alerts`), `metrics.py` (số đo tuần từ `paper_events` cho `/api/admin`), `reasons.py` (lý do vào lệnh `paper_orders.reason_tag`, lãi lỗ đã chốt theo lý do khớp FIFO cho tab Lịch sử); route `/api/paper*` (cả quy tắc, CSV) ở `wyckoff/web/paper_routes.py`, trang `/dau-tu-gia-lap` (Tổng quan, Sổ lệnh, Lịch sử) ở `web/components/paper/`, menu riêng thay Giả lập mua bán (#60); giai đoạn 1 xong, còn giai đoạn 2, 3 (`docs/paper-trading.md`) |
| `wyckoff/contests.py` | Giải đấu đầu tư giả lập (#86), đang làm: `config/contests.yaml` (vốn, thời gian đăng ký, điều kiện nhận giải, giải thưởng, biệt danh chặn); `ContestStore` (bảng `contests`, `contest_entries`, `contest_standings` mỗi phiên một bản không sửa, `contest_profiles` biệt danh, `contest_prizes`); tài khoản giải qua `PaperStore.in_contest` (cột `paper_accounts.contest_id`, không đặt lại vốn, đóng thì chỉ xem); xếp hạng theo ROI, bằng thì sụt giảm thấp hơn, `board` không có mã, lệnh, tổng tài sản; `close` ghi người thắng, chưa cộng gói; route `/api/contests*` ở `wyckoff/web/contest_routes.py` (tài khoản giải qua `/api/paper*?account=<mã>`), thể lệ `config/legal/the-le-giai-dau.md` (đồng ý theo phiên bản ở `contest_entries.rules_version`); trang `/giai-dau`, chi tiết, thể lệ ở `web/components/contests/`, ô chọn tài khoản `web/components/paper/PaperAccount.tsx` (`?tai-khoan=`); thẻ chia sẻ `wyckoff/share_cards.py` (`ShareStore`, bảng `share_cards`, route công khai tiền tố `/api/share/` qua `PUBLIC_PREFIXES`), trang `/chia-se/<token>` và ảnh next/og ở `web/components/share/`; trao thưởng phía admin `wyckoff/contest_awards.py` (`ContestAwards`: bảng phiên cuối, xem lệnh ghi `admin_log`, loại thì người thắng chọn lại qua `refresh_prizes`, cộng gói `source="contest"` đánh dấu `granted_at` trước, email), route `/api/admin/contests*`, thẻ Giải đấu ở `/quan-tri` (`web/components/admin/ContestsAdmin.tsx`); nhân vật ở lễ trao giải (bảng `contest_avatars`, `/api/contests/avatar`, trang `/giai-dau/nhan-vat`, dựng three.js ở `web/components/avatar/`, lựa chọn ở `web/lib/avatar.ts`); lịch lễ `wyckoff/ceremonies.py` (`CeremonyStore`: bảng `contest_ceremonies`, `contest_ceremony_rsvps`, `contest_ceremony_reminders`; `send_reminders` cho `scripts/contest.py remind`), đóng băng bảng 5 phiên cuối (`freeze_sessions`, `ContestStore.visible_day`, `reveal`, cột `contests.board_revealed_at`), trang `/giai-dau/<mã>/le-trao-giai`, mục lịch lễ ở hộp Duyệt (`CeremonyAdmin.tsx`); hội trường 3D (#86 bước 7d, 7e): kịch bản tất định tối đa 10 phút `wyckoff/ceremony_show.py` (mở màn, từng giải 20 giây, phát biểu của 3 hạng đầu, gộp giải thấp khi quá giờ, bảng chung cuộc lúc công bố bảng, bế mạc; huy chương theo nhãn giải; câu thuyết minh có khóa file, `narrate`; đoạn chưa tới không gửi nội dung), người có mặt, vỗ tay, icon cảm xúc (`CeremonyStore.beat`, `hall`, bảng `contest_ceremony_presence`, ghế nhận diện bằng `seat_id`), lời phát biểu admin duyệt (`contest_ceremony_speeches`), nhạc admin chọn và file thuyết minh ở `data/ceremony/` (không commit), admin tạm dừng cộng thời gian vào giờ kết thúc; cảnh three.js (người trao giải, huy chương), âm thanh (vỗ tay từ file mẫu, nhạc, thuyết minh), xem lại ở `web/components/hall/`; lễ thử `scripts/ceremony_demo.py` (`docs/contests.md#hội-trường`) |
| `wyckoff/trial.py` | Chơi thử không cần đăng ký (#88, bật bằng `WYCKOFF_TRIAL=1`): `TrialStore` (bảng `trial_sessions`, token chỉ lưu băm, hết hạn 23:59, giới hạn theo IP và ngày, `stale` cho `scripts/purge_trials.py`); cookie `wyckoff_trial`, người dùng `trial:<ngẫu nhiên>` chỉ gọi `/api/paper*` và GET Thị trường (khác trả 401 `trial_limited`), không cần đồng ý văn bản; đăng ký không cần mã mời, xác minh hoặc đăng nhập thì `PaperStore.claim` chuyển dữ liệu; trang `/bat-dau` (`web/components/trial/`) (`docs/trial.md`) |
| `wyckoff/export_csv.py` | Ghi chú lý do chốt và xuất CSV (#66): ghi chú ở cột `note` (`user_closed_positions`) và `sell_note` (`ft_positions`), tối đa `NOTE_MAX_CHARS`, dữ liệu riêng; CSV danh mục, lịch sử chốt, Giả lập mua bán cho Excel tiếng Việt (BOM, `;`, `1.725,36`), chặn công thức ở ô chữ; `/api/portfolio/export/*`, `/api/forward-test/export` (`docs/forward-test.md#xuất-csv`) |
| `wyckoff/dnse.py`, `wyckoff/broker.py` | Kết nối DNSE chỉ đọc (#19): client ký HMAC chỉ có lệnh GET (`/accounts`, `positions`, `balances`), không gọi OTP hay route lệnh; key, secret của người dùng lưu qua `SecretStore` (`dnse_api_key`, `dnse_api_secret`), bảng `user_broker`, `user_broker_symbols`; xem trước rồi đồng bộ vào Nắm giữ (thêm, cập nhật giữ ngày mua, không xóa); khớp với lịch sử lệnh (#69): phần chênh số lượng thành lệnh Mua thêm, Chốt với ngày, giá khớp thật, lệnh đã dùng ở `user_broker_fills`, không khớp được thì sửa thẳng; `/api/broker/dnse*`, trang `/tai-khoan/ket-noi`, tính năng `broker` (`docs/broker-dnse.md`) |
| `wyckoff/dnse_trading.py` | Đặt lệnh qua DNSE (#20): client riêng cho OTP, trading token, đặt, sửa, hủy lệnh LO cổ phiếu; `check_order` (lô 100, bước giá, trần/sàn, sức mua; giới hạn an toàn #76: trần một lệnh, trần trong ngày theo sổ lệnh DNSE ở bảng `user_trading_limits`, ngoài Sandbox bắt buộc đặt, tăng trần cần xác nhận lại) trước khi gửi; sổ lệnh; token lưu qua `SecretStore` (`dnse_trading_token`, 8 giờ), nhật ký `user_broker_orders`; chỉ admin, bật bằng `WYCKOFF_DNSE_TRADING=1`, ngoài Sandbox cần `WYCKOFF_DNSE_TRADING_LIVE=1`; trang `/danh-muc/so-lenh` (`docs/broker-dnse.md#đặt-lệnh-20`) |
| `wyckoff/realtime.py` | Nến realtime (#70): `RealtimeHub` giữ một WebSocket tới DNSE production khi có mã đang xem trong 09:00–15:05 (gia hạn 30 giây mỗi lần gọi API), ảnh chụp ban đầu gộp từ nến 1 phút REST và giá tham chiếu `secdef`, nến chỉ trong RAM, không vào store/cache nên phân tích vẫn dùng nến đã đóng; `realtime_bar` trả `live`, `waiting`, `closed`, `held` (giá đã điều chỉnh, chờ đồng bộ); khóa riêng `WYCKOFF_DNSE_MD_*` tách khỏi khóa Sandbox của người dùng; chỉ admin, bật bằng `WYCKOFF_REALTIME=1`; nhật ký `realtime_sessions`; `/api/realtime*` (`docs/broker-dnse.md#nến-realtime-70`). Bước giá ở Đầu tư giả lập (#89): kênh `top_price`, `tick_extra`, `foreign` chỉ đăng ký cho mã đang mở khung (`touch_depth`, `depth_leases`), `parse_depth` (khối lượng 10 cổ phiếu, GT tỷ đồng, HOSE không có dư mua dư bán), `Tape` (lệnh khớp từ lúc bắt đầu nghe, theo mức giá, khớp chủ động), `depth_view` cho `/api/realtime/{mã}/depth`; lệnh khớp cả phiên (nghe từ 09:00 `tape_symbols` của `config/paper.yaml`, mã giả lập đang giữ, có lệnh chờ, mã đã mở Bước giá) lưu vào `realtime_ticks` bởi `TickRecorder` ở `wyckoff/ticks.py`, trang cũ hơn `/api/realtime/{mã}/trades`, thẻ `PaperTradeCard` gộp Đặt lệnh và Bước giá ở `web/components/paper/PaperDepth.tsx` (`docs/paper-trading.md#bước-giá`) |
| `wyckoff/sealed.py` | Token của từng người dùng (DNSE #19, OAuth #47) mã hóa AES-256-GCM bằng `WYCKOFF_DATA_KEY` vào bảng `user_secrets`; `SecretStore.for_user`, `SecretValue` không in được giá trị; không route nào trả giá trị gốc (`docs/database.md#khóa-bí-mật-của-người-dùng`) |
| `wyckoff/db.py` | Postgres (`WYCKOFF_DATABASE_URL`, bắt buộc với API và script dùng dữ liệu; #49 bỏ SQLite): pool dùng chung, `Conn` (tham số `?`, `insert`, `lock`), migration đánh số `MIGRATIONS` theo từng module (`docs/database.md`) |
| `wyckoff/legal.py` | Điều khoản, quyền riêng tư, miễn trừ (văn bản ở `config/legal/*.md`, bản nháp) và ghi đồng ý theo phiên bản; chưa đồng ý thì API trả 403 `consent_required` (`docs/legal.md`) |
| `web/` | Next 16 App Router, React 19, Tailwind 4; trình duyệt gọi `/api/*` qua rewrite sang FastAPI; `proxy.ts` chuyển về `/dang-nhap` khi chưa đăng nhập |

## Bất biến (áp dụng mọi lúc)

1. **Không look-ahead.** Kết quả tại phiên `i` chỉ dùng dữ liệu tới `i`; `test_no_lookahead` và `test_lifecycle_no_lookahead` phải luôn xanh. Nến hôm nay bị bỏ nếu chạy trước 15:00 giờ VN.
2. **Lớp "chỉ ghi nhận" không làm đổi** pha, tin cậy hay kết quả backtest.
3. **Code tính mọi con số, LLM chỉ diễn giải.**
4. **Dữ liệu danh mục là thông tin riêng:** không gửi cho LLM, tin Telegram không có số lượng hay giá vốn. Mỗi người dùng chỉ đọc và sửa dữ liệu của mình (`for_user`).
5. **Thao tác ra ngoài** (gửi Telegram, bắt đầu quét, tạo đơn thanh toán) cần thân JSON `{confirm: true}`. Hạn dùng chỉ được cộng khi thông báo thanh toán có chữ ký hợp lệ và đúng số tiền.
6. **Không khuyến nghị mua bán**, không xếp hạng "mã tốt nhất": chỉ mô tả trạng thái và quy tắc đạt hay chưa (mục Nguyên tắc cuối `docs/roadmap.md`).

## Quy ước làm việc

- Tính năng mới trong `docs/roadmap.md`: trình bày kế hoạch hoặc mockup để người dùng duyệt **trước khi code**. Xong thì chuyển dòng sang "Đã xong", ghi ngày và link PR.
- Giả thuyết mới phải đăng ký trước và vượt kiểm định placebo, kiểm soát vị trí giá (`docs/h8-investigation.md`); `config/h*.yaml` là giả thuyết không chấp nhận, để tắt. Placebo dùng chung nằm ở `wyckoff/backtest/placebo.py` (`STANDARD_PLACEBOS`, `placebo_frame`).
- Nhiều file dùng CRLF (`docs/`, `README.md`, `.gitignore`...): sửa bằng script thì đọc/ghi nhị phân; `sed -i` trong Git Bash làm mất `\r`.
- **Kiểm tra CI trên máy (`python scripts/check.py`) đang tắt** theo yêu cầu người dùng ngày 22/11/2026: không tự chạy, kể cả trước khi push; chỉ chạy khi người dùng yêu cầu. Trong lúc làm vẫn chạy file test của vùng đang sửa (`pytest -q tests/test_<vùng>.py`) và `npm run typecheck && npm run lint` khi sửa `web/`. Người dùng bật lại thì xóa dòng này.
- Tên nhánh có dạng `<loại>/<mô-tả>`: chữ thường, không dấu, nối bằng `-`, ngắn gọn; có thể thêm số roadmap (`feat/34-dang-ky-tai-khoan`). Loại:

  | Tiền tố | Dùng khi |
  |---|---|
  | `feat/` | Tính năng mới (dùng `feat`, không dùng `feature`) |
  | `fix/` | Sửa lỗi |
  | `improve/` | Cải tiến tính năng đã có: giao diện, hiệu năng, định nghĩa lại sự kiện |
  | `refactor/` | Đổi cấu trúc code, không đổi hành vi |
  | `docs/` | Chỉ sửa tài liệu, roadmap |
  | `test/` | Chỉ thêm hoặc sửa test |
  | `ci/` | GitHub Actions, công cụ build |
  | `chore/` | Dependency, cấu hình, dọn dẹp |

  Ứng dụng Claude desktop tự tạo nhánh `claude/<tên>` cho mỗi phiên. Trước lần push đầu tiên, đổi sang tên đúng quy tắc bằng `git branch -m <loại>/<mô-tả>`. Không mở PR từ nhánh `claude/`.
- CI (`.github/workflows/ci.yml`) chạy `pytest -q` (có service Postgres cho mọi test có database), `typecheck`, `lint`, `build` của `web/` và job `ui` (test giao diện `tests_ui/`, #67) trên mỗi PR vào `main`. Mọi thay đổi vào `main` đi qua PR. Từ 14/11/2026 repo là private trên gói GitHub Free nên `main` không còn bảo vệ, check `python`, `web` vẫn chạy nhưng không chặn merge: không push thẳng vào `main`. Dependency mới mà test cần phải có trong `requirements-prod.txt`.
- Tài liệu: đặc tả giao diện và bảng API ở `docs/handoff-dashboard.md`; tính năng ở `docs/screener.md`, `docs/alerts.md`, `docs/deploy.md`, `docs/release.md` (đưa từng loại thay đổi lên server), `docs/subscription.md`, `docs/database.md`, `docs/legal.md`, `docs/course.md`, `docs/accounts.md`, `docs/llm-usage.md`, `docs/admin.md`, `docs/watchlist.md`, `docs/exit-backtest.md` (kiểm thử quy tắc bán), `docs/forward-test.md` (Giả lập mua bán), `docs/paper-trading.md` (Đầu tư giả lập, #85), `docs/trial.md` (chơi thử không cần đăng ký, #88), `docs/contests.md` (giải đấu, #86), `docs/referral.md` (mở tài khoản thật qua link giới thiệu, #87), `docs/ui-tests.md` (test giao diện), `docs/broker-dnse.md` (kết nối DNSE); định nghĩa ở `docs/event-definitions.md`, `docs/stage-definitions.md`, `docs/revision-rules.md`.

## Quy tắc theo vùng (`.claude/rules/`)

| File | Nạp khi sửa | Nội dung chính |
|---|---|---|
| `engine.md` | detectors, indicators, backtest, pipeline, pha, revision, stages | Chống look-ahead, ba test bất biến, lớp chỉ ghi nhận |
| `config.md` | `config.py`, `config/`, `backtest.py`, script kiểm định | Mặc định giữ hành vi cũ, quy trình giả thuyết |
| `agent.md` | `wyckoff/agent/` | Payload tất định, version, `validate.py`, `FakeClient` |
| `data-privacy.md` | portfolio, alerts, scanner, `wyckoff/web/`, `db.py` | Quyền riêng tư, schema và migration Postgres, `{confirm: true}`, `--dry-run` |
| `web.md` | `web/` | Luồng dữ liệu, `lib/format.ts`, token màu, lệnh kiểm tra |
| `money.md` | `web/`, `wyckoff/paper/`, DNSE, danh mục, giải đấu, `fmt.py` | Định dạng tiền, giá, lãi lỗ; tiền số nguyên đồng; bước giá, lô 100; công thức sức mua, phí, thuế |
| `tests.md` | `tests/` | Không gọi mạng, dữ liệu DEMO, `Config()`, không nới test bất biến |
| `docs.md` | `docs/`, `README.md`, `CLAUDE.md` | Định dạng, CRLF, roadmap, tài liệu theo tính năng |

Skill (`.claude/skills/`, gọi bằng `/tên`): `/soan-slide` soạn slide khóa học ngay trong phiên, không gọi API; `/soan-quiz` soạn quiz theo bài hoặc kiểm tra cuối chương, cũng không gọi API; `/dung-video` dựng video bài giảng từ slide (`docs/course.md`).
