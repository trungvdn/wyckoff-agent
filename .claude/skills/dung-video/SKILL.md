---
name: dung-video
description: Dựng video slide bài giảng khóa học (mp4 + phụ đề vtt) bằng scripts/build_video.py với giọng Azure hoặc edge-tts. Dùng khi người dùng muốn dựng, dựng lại, nghe thử hoặc kiểm tra video bài học (ví dụ "dựng video chương 2", "/dung-video 2-5 2-6", "video nào lỗi thời").
argument-hint: "[khóa] <mã bài...> | chuong-N | kiểm tra [--giong X] [--phong-cach toi-luoi|sang|toi-gian] [--doc] [--nhat-ky]"
---

# Dựng video bài giảng

Repo này chỉ còn **video slide** dựng bằng `scripts/build_video.py` (mục 1–7). **Video cảnh Remotion** đã chuyển sang
repo Studio (mục cuối file).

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

Từ 15/12/2026 video cảnh Remotion (khóa Wyckoff, Nhập môn, Phân tích cơ bản, video mạng xã hội) dựng ở repo [paper2pro-studio](https://github.com/trungvdn/paper2pro-studio),
không còn trong repo này. Studio ghi mp4, phụ đề `.vtt` và manifest vào thư mục khóa học của app theo hợp đồng
`wyckoff/course_video.py` (`P2P_APP_COURSE_DIR`). Người dùng muốn dựng loại này thì nói rõ cần mở repo Studio.
