---
name: dung-video
description: Dựng video bài giảng khóa học (mp4 + phụ đề vtt): video cảnh Remotion có minh họa (khóa Wyckoff đã gom bài, Nhập môn) hoặc video slide AI soạn bằng scripts/build_video.py với giọng Azure hoặc edge-tts. Dùng khi người dùng muốn dựng, dựng lại, nghe thử hoặc kiểm tra video bài học (ví dụ "dựng video chương 2", "/dung-video 2-5 2-6", "video nào lỗi thời").
argument-hint: "[khóa] <mã bài...> | chuong-N | kiểm tra [--giong X] [--phong-cach toi-luoi|sang|toi-gian] [--doc] [--nhat-ky]"
---

# Dựng video bài giảng

Có hai loại video. **Video cảnh Remotion** (mục "Video cảnh Remotion" cuối file) dùng cho khóa Phương pháp Wyckoff từ
chương 1 đã gom bài (`Wyckoff-<mã bài>`) và khóa Nhập môn: ưu tiên loại này khi bài đã có kịch bản ở
`remotion/scripts/<khóa>/<mã bài>/` hoặc người dùng nói "dựng video bài 1.x khóa wyckoff". Các mục 1–7 dưới đây là
**video slide** dựng bằng `scripts/build_video.py`.

Video slide dựng từ slide và `notes` của bài có slide AI soạn (`source: llm`). Bài dùng slide theo mẫu không có lời giảng:
soạn slide trước bằng `/soan-slide`. Cách dựng và định dạng file ở `docs/course.md#video`.

Đầu vào: `$ARGUMENTS`. "kiểm tra" chỉ chạy bước 1. Không có đầu vào thì chạy bước 1 rồi hỏi bài nào.

## 1. Hiện trạng

```bash
python -X utf8 scripts/build_video.py --check                      # video đang có, còn khớp slide hay lỗi thời
python -X utf8 .claude/skills/soan-slide/scripts/lesson.py --list --chapter 2   # nguồn slide và có video chưa
```

Video lỗi thời (slide hoặc lời giảng đã sửa) không hiện trên web cho tới khi dựng lại.

## 2. Ước tính

```bash
python -X utf8 scripts/build_video.py 2-5 2-6 --dry-run            # hoặc --chapter 2
```

In số slide, số ký tự lời giảng, thời lượng ước tính; bài theo mẫu bị bỏ qua, bài đã có video khớp slide cũng bỏ qua
(trừ khi `--force`).

Lời giảng sẽ được gửi tới dịch vụ đọc bên ngoài (nội dung khóa học, không có dữ liệu người dùng). Azure tính theo ký tự:
tổng ký tự trên 50.000 (khoảng 4 chương như chương 1) thì báo con số và hỏi người dùng trước khi chạy.

## 3. Chuẩn bị

- **Thư viện**: `python -c "import playwright, imageio_ffmpeg, edge_tts"`. Thiếu thì `pip install -r requirements.txt`
  rồi `python -m playwright install chromium`.
- **Khóa Azure** (mặc định `--tts azure`): kiểm tra `.env` có `AZURE_SPEECH_KEY` và `AZURE_SPEECH_REGION` mà không in
  giá trị, ví dụ `grep -c "^AZURE_SPEECH_" .env` phải ra 2. Thiếu thì hỏi người dùng thêm vào `.env`, hoặc dùng
  `--tts edge` chỉ để nghe thử (edge-tts hay lỗi "No audio was received", script tự thử lại).
- **Web đang chạy** ở `http://localhost:3000` (trang `/khung-slide` không cần API, không cần đăng nhập):
  `curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/khung-slide` phải ra 200. Chưa chạy thì bật bằng
  preview_start `{name: "wyckoff-next"}` (cấu hình trong `.claude/launch.json`), hoặc `cd web && npm run dev` chạy nền.
  Cổng khác thì thêm `--web-url`.

## 4. Dựng

```bash
python -X utf8 scripts/build_video.py 2-5 2-6                      # hoặc --chapter 2
```

- Chạy nền (`run_in_background`) khi quá 2 bài: mỗi bài mất khoảng 1-2 phút.
- Tùy chọn: `--voice vi-VN-HoaiMyNeural` (giọng nữ; mặc định `vi-VN-NamMinhNeural`), `--rate -5%`, `--force` dựng lại,
  `--keep-work` giữ ảnh slide và âm thanh trong `data/course/video/.work` để xem lại.
- Một bài lỗi không chặn bài sau; cuối lệnh in số bài lỗi.

Theo dõi output:

- `CẢNH BÁO: slide N tràn khung`: slide quá nhiều chữ, phần dưới bị thu nhỏ. Báo người dùng; cách sửa là rút gọn slide
  đó (`/soan-slide` làm lại bài, `--force`) rồi dựng lại.
- Lỗi Playwright hoặc timeout `data-frame-ready`: web chưa chạy hoặc trang `/khung-slide` lỗi, xem log của dev server.
- Lỗi Azure 401/403: sai khóa hoặc vùng. Không in khóa ra màn hình khi gỡ lỗi.

## 5. Kiểm tra kết quả

```bash
python -X utf8 scripts/build_video.py --check --chapter 2
```

Mọi bài vừa dựng phải "khớp slide". Nếu web và API (`wyckoff-web`) đang chạy và đã đăng nhập, mở
`/khoa-hoc/wyckoff/<mã bài>` xem tab Video: phát được, phụ đề bật, bấm danh sách slide nhảy đúng chỗ.

## Phát âm thuật ngữ

Mặc định không dùng bảng phát âm: giọng tự đọc thuật ngữ tiếng Anh (Composite Man, Spring, SC...). Người dùng chọn
như vậy ngày 16/11/2026 sau khi nghe thử (`docs/course.md#phát-âm-thuật-ngữ`). Không thêm `--lexicon` khi dựng, trừ khi
người dùng yêu cầu.

Người dùng muốn thử lại bảng `config/pronunciation.yaml` thì:

1. Sửa hoặc thêm mục trong bảng (khớp nguyên từ, phân biệt hoa thường; cách đọc là âm tiết tiếng Việt).
2. Nghe thử một câu có từ đó trước khi dựng lại cả bài:
   `python -X utf8 scripts/build_video.py --say "Sau SC là AR." --lexicon --out output/phat-am/thu.mp3` (bỏ `--lexicon`
   để so), rồi mở file cho người dùng nghe.
3. Dựng bằng bảng thì mọi lệnh (`--check`, dựng) đều phải kèm `--lexicon`; thiếu thì bài dựng theo bảng bị coi là
   "PHÁT ÂM CŨ" và bị dựng lại theo kiểu không bảng.

## 6. Cập nhật tài liệu

`docs/course.md`, mục Video, đoạn "Nội dung hiện có" (CRLF: sửa bằng Edit). Số lấy từ output thật, ghi ngày hôm nay:
số bài theo chương, tổng số slide, tổng thời lượng, dung lượng, giọng, dịch vụ đọc và lỗi gặp phải. Tổng thời lượng và
dung lượng tính từ `data/course/video/<mã bài>.json` (manifest) và kích thước file `.mp4`, ví dụ:

```bash
python -X utf8 -c "import json,glob,os; fs=[f for f in glob.glob('data/course/video/*.json')]; d=sum(json.load(open(f,encoding='utf-8')).get('duration',0) for f in fs); print(len(fs), d, sum(os.path.getsize(f[:-5]+'.mp4') for f in fs)/1e6)"
```

Sửa dòng video ở mục "Chưa làm" nếu đã xong cả chương. File video không commit.

## 7. Báo kết quả

Liệt kê bài đã dựng (mã, thời lượng, dung lượng), bài bỏ qua và lý do, cảnh báo tràn khung, và số ký tự đã gửi dịch vụ đọc.

## Video cảnh Remotion

Mỗi bài 10 cảnh (`scene1`–`scene10`; bài không có câu hỏi cuối thì 9 cảnh), 16:9 `Wyckoff-<mã bài>` và 9:16
`Wyckoff-<mã bài>-doc` (cùng âm thanh, chỉ đổi khung; khóa khác tiền tố `NhapMon-`, `CoBan-`). Code cảnh ở `remotion/src/compositions/wyckoff/Chuong<N>.tsx`, đăng ký ở `remotion/src/Root.tsx`.

### Quy trình

1. Kịch bản từng cảnh `remotion/scripts/wyckoff/<mã bài>/sceneN.txt` từ bài đọc `docs/wyckoff/chapter-NN-*.md`;
   cuối bài chỉ đường trên app. Cấu trúc hook theo memory "Cấu trúc video micro-learning".
   - **Câu hỏi cuối chỉ cho bài giải thích khái niệm kỹ thuật phức tạp** (sự kiện, pha, giá và khối lượng...): hai cảnh
     câu hỏi A/B/C đếm ngược và đáp án kèm việc nhỏ (`quizScenes`).
   - **Bài giới thiệu khóa học, bài đơn giản**: không hỏi; một cảnh kết `outroScene` (ý chính của bài + việc nhỏ trên
     app), bài còn 9 cảnh. Mẫu: bài 1.1.
2. Viết cảnh trong `Chuong<N>.tsx`, `npx tsc --noEmit -p .` (trong `remotion/`), xem nhanh
   `npx remotion still Wyckoff-<L> --frame=N out.png`. Lời đọc:
   - Cảnh đọc liền nhiều thuật ngữ tiếng Anh: viết thành câu có dấu phẩy ("các khái niệm Wyckoff, như Selling Climax,
     ..."), thêm `padAfter` 0,5–0,6 giây trong `scenes.json` để chuyển cảnh không đột ngột.
3. **Dựng bằng một lệnh** (giọng, kiểm tra âm thanh, render, chụp lưới, tab Video, nhật ký):

   ```bash
   python scripts/dung_video.py wyckoff <L...|chuong-N> --dry-run    # xem kế hoạch, ước tính token Gemini trước
   python scripts/dung_video.py wyckoff <L...|chuong-N> [tham số]
   ```

   Mặc định ở `config/video.yaml` (giữ cách dựng hiện tại). Bảng tham số ở `docs/course.md#tham-số-dựng-video`. Đầu vào
   của skill `$ARGUMENTS` có tham số thì chuyển nguyên sang lệnh, ví dụ `/dung-video wyckoff 2-1 --giong Puck --doc`.
   - **Mặc định:** chỉ bản ngang, không bản dọc (`--doc` để thêm), không ghi nhật ký (`--nhat-ky` để ghi). Giọng
     Zephyr, phong cách `toi-luoi`.
   - Giọng: script đọc cả bài trong một lần (đọc riêng từng cảnh làm giọng lệch, lỗi video 1.1 ngày 03/12/2026), chỉ
     đọc lại khi lời đọc, giọng hoặc bảng phát âm đổi. Tốn token Gemini: báo con số ước tính của `--dry-run` cho người
     dùng khi dựng từ 3 bài trở lên.
   - Chạy nền (`run_in_background`) khi quá 2 bài: mỗi bài khoảng 1,5 phút mỗi khổ, thêm vài phút nếu đọc giọng.
   - Xong thì **xem ảnh lưới** `output/video-check/<khóa>-<L>[-doc].png`: chữ không chạm mép, thẻ không đè nhau, nhãn
     biểu đồ không đè nến hay nhãn khác. Script in "CẢNH BÁO" khi âm lượng cảnh lệch quá 3 dB hoặc cuối cảnh còn tiếng.
   - Có nhật ký (`--nhat-ky`): script ghi thời gian, token Gemini; token Claude thì ước tính theo mức tăng ngữ cảnh
     (`get_usage`) rồi ghi thêm vào mục đó.
   - Lệnh rời (khi cần gỡ lỗi): `scripts/tts_series.py` (giọng), `npx remotion render ... --props=<json>`,
     `scripts/nhap_mon_video.py --course <khóa> <L>` (tab Video).

### Tên gọi và thương hiệu

- Logo Mamola góc trên trái (`lessonComponent(..., true)` bật `brand`).
- Không dùng "AI Investment": gọi là "Hệ thống phân tích cổ phiếu theo phương pháp Wyckoff", nằm ở trang Phân tích cổ
  phiếu, tab Phương pháp Wyckoff (`docs/course.md`, mục tên gọi).
- Gọi "khóa học", không gọi "giáo trình".

### Minh họa cho nội dung đang nói

Cảnh nào lời đọc nói tới thứ nhìn được thì **thêm minh họa** thay vì chỉ có chữ:

| Lời đọc nhắc tới | Minh họa |
|---|---|
| Giá đi ngang, tăng, giảm; kháng cự, hỗ trợ | `PriceVolumeChart` với `lines` (kháng cự, hỗ trợ) và `zone` |
| Khối lượng lớn, nhỏ; cung, cầu | `marks` loại `volume` tô cột khối lượng |
| Sự kiện Wyckoff (SC, AR, ST, Spring, SOS, LPS, UT, UTAD, SOW...) | Nến đặc trưng (`highs`/`lows` của `barsFromCloses`) + `arrow` có nhãn tên sự kiện |
| Pha, giai đoạn, vùng tích lũy / phân phối | `zone` bao đoạn phiên, nhãn ngắn |
| Ảnh giao diện app, sơ đồ | ảnh trong `remotion/public/`, `StepChain`, `VersusComparison` |

Cảnh khái niệm thuần (chuỗi nguyên nhân, so sánh hai cách nghĩ, câu hỏi quiz) không cần biểu đồ.

Quy tắc biểu đồ (`remotion/src/components/lesson/chart.tsx`):

- Số giả định, luôn có chú thích "Minh họa, không phải giá thật"; không dùng giá mã thật.
- Mỗi dấu (`lines`, `marks`) có `at` = `cue("từ khóa", giây dự phòng)` để hiện đúng lúc lời đọc nhắc tới; nến vẽ dần
  bằng `reveal`.
- Nhãn ngắn (≤ 25 ký tự). Nhãn đường nằm mép trái, nhãn khối lượng dưới cột, nhãn mũi tên xuống ở dải trên; `zone`
  có `labelAt: "bottom"` khi mép trên đã có nhãn khác.
- Dữ liệu nến đặt thành hằng `BARS_<bài>_<ý>` đầu file, dựng bằng `barsFromCloses(closes, vols, wick, highs, lows)`.
- Biểu đồ chỉ gọi tên sự kiện (không nói về khối lượng) thì `volume={false}` để giá chiếm cả chiều cao. Các sự kiện
  gần nhau thì xen mũi tên lên, xuống (ví dụ SC, Spring, LPS chỉ lên; AR, SOS, UT chỉ xuống) để nhãn không chồng nhau.
- Biểu đồ tự chừa dải cho nhãn mũi tên xuống (trên), nhãn mũi tên lên (giữa giá và khối lượng), nhãn khối lượng
  (dưới) và nhãn đường; vẫn phải xem khung chụp vì nhãn dài có thể đè nhau.

### Bố cục khi có minh họa

- **Khổ ngang:** nửa trái giữ tiêu đề (kicker + câu hỏi lớn) như cũ; nửa phải chia đôi bằng `SplitStage`
  (`ratio={0.42}`): trên là nội dung (`RowList compact` hoặc `Beats` thẻ `row compact`), dưới là minh họa cao
  `useIllustrationHeight(0.42)`.
- **Khổ dọc:** `SplitStage` tự xếp nội dung rồi minh họa dưới tiêu đề; kiểm tra bản `-doc` cùng lúc.
- Nội dung trên tối đa 3 dòng ngắn để minh họa đủ cao; nhiều hơn thì tách cảnh hoặc bỏ minh họa.

- Trong `Chuong1.tsx` có helper `Illustrated` (`top`, `chart={(h) => <PriceVolumeChart height={h} ... />}`) gói sẵn
  `SplitStage` và chiều cao minh họa; chương sau chép helper này sang file chương mới.

Mẫu: chương 1, gồm `Bai11` cảnh 2 (chu kỳ với SC, AR, Spring, SOS, LPS, UT), `Bai12` cảnh 1, 4, `Bai13` cảnh 3–6,
`Bai14` cảnh 1, 4, 5, `Bai15` cảnh 4, 6, `Bai16` cảnh 2. Bài 1.7 (phạm vi, lộ trình) không có cảnh cần biểu đồ.

