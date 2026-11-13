---
name: soan-slide
description: Soạn slide bài giảng khóa học Wyckoff ngay trong phiên Claude Code (không gọi API), cho một bài, một Part hoặc một chương trong docs/wyckoff/, rồi kiểm tra bằng validate_slides và ghi data/course/<mã bài>.json. Dùng khi người dùng muốn soạn, làm lại hoặc sửa slide AI soạn cho bài học (ví dụ "soạn slide chương 2 Part II", "/soan-slide 5-24 5-25").
argument-hint: "<mã bài...> | chương N [Part X] | còn lại"
---

# Soạn slide bài giảng

Soạn slide kiểu "AI soạn" (`source: llm`) cho bài học, giống 17 bài đã có (chương 1, chương 2 Part I): Claude đọc bài,
viết slide, script kiểm tra và ghi file. Không gọi Anthropic API, nên khác `scripts/build_course.py` (lệnh đó tốn tiền).
Đặc tả slide ở `docs/course.md#slide`; quy tắc kiểm tra là `validate_slides` trong `wyckoff/course.py`.

Đầu vào: `$ARGUMENTS`. Không có thì hỏi người dùng bài nào; "còn lại" là các bài đang dùng slide theo mẫu, theo thứ tự giáo trình.

## 1. Chọn bài

```bash
python -X utf8 .claude/skills/soan-slide/scripts/lesson.py --list --chapter 2 --part II   # hoặc mã bài, hoặc --todo
```

Mỗi dòng: mã bài, nguồn slide (`llm` đã có, `template` chưa), độ dài, số slide gợi ý, đã có video chưa.

- Bài đã `llm`: bỏ qua, trừ khi người dùng bảo làm lại. Làm lại thì video cũ thành lỗi thời (mã băm slide đổi), nói rõ điều này.
- Nhiều hơn khoảng 15 bài: báo số bài và hỏi có làm hết trong phiên này không, hay chia theo Part.

## 2. Đọc bài

```bash
python -X utf8 .claude/skills/soan-slide/scripts/lesson.py 2-5 2-6
```

In tên chương, Part, các bài cùng Part và toàn văn bài. Đọc hết bài trước khi viết. Mỗi lần đọc 2 đến 4 bài ngắn,
hoặc một bài dài.

## 3. Soạn

Viết bản nháp vào thư mục scratchpad của phiên (không ghi vào repo) bằng công cụ Write (không dùng heredoc trong shell:
dấu nháy trong tiếng Việt dễ làm hỏng lệnh), một file một bài, dạng:

```json
{"lesson": "2-5", "slides": [
  {"kind": "title", "title": "Composite Man không nhìn giá", "text": "Câu hỏi mà bài trả lời?", "notes": "..."},
  {"kind": "bullets", "title": "...", "items": ["...", "..."], "notes": "..."},
  {"kind": "summary", "title": "Điều cần nhớ", "items": ["...", "...", "..."], "notes": "..."}
]}
```

Chỉ ghi trường đang dùng; script tự điền rỗng các trường còn lại.

| `kind` | Trường | Khi nào dùng |
|---|---|---|
| `title` | `title`, `text` | Slide đầu, duy nhất. `text` là một câu hỏi mà bài trả lời |
| `bullets` | `title`, `items` (2-6) | Liệt kê ý |
| `flow` | `title`, `items` (2-6) | Chuỗi bước, nguyên nhân dẫn tới kết quả |
| `compare` | `title`, `left_label`, `left`, `right_label`, `right` (mỗi bên 2-4) | Hai cách nhìn, hai phía cung cầu, đúng và sai |
| `quote` | `title`, `text` | Một câu then chốt chép NGUYÊN VĂN từ bài |
| `schematic` | `title`, `diagram`, `highlight`, `items` (2-4) | Bài về một sự kiện hoặc pha trong trading range |
| `summary` | `title`, `items` (3-6) | Slide cuối, duy nhất |

`schematic`: `diagram` là `accumulation` (PS, SC, AR, ST, Spring, Test, SOS, LPS, A-E) hoặc `distribution`
(PSY, BC, AR, ST, UT, UTAD, SOW, LPSY, A-E); `highlight` là một trong các nhãn đó.

### Điều kiện bắt buộc (script kiểm tra)

- 4 đến 14 slide; tiêu đề tối đa 90 ký tự, mỗi ý tối đa 180, lời giảng tối đa 700.
- Mọi con số từ hai chữ số trở lên (cả trong lời giảng) phải có trong bài. Viết "%" hay "37" mà bài không có là sai.
- `quote` khớp nguyên văn (chỉ bỏ qua ký hiệu Markdown, hoa thường, khoảng trắng). Chép đúng từng chữ, kể cả dấu câu.
- Không có "nên mua", "hãy bán", "khuyến nghị mua"... trừ khi chính bài có cụm đó.

### Chất lượng (script không kiểm tra, tự rà)

- **Trung thành với bài.** Chỉ dùng ý trong bài; không thêm ví dụ, mã cổ phiếu, nhận định hay kiến thức Wyckoff ngoài bài,
  kể cả khi đúng. Bài viết tiếng Anh thì slide vẫn viết tiếng Việt, giữ thuật ngữ như bài gốc.
- **Số slide** theo gợi ý của script: bài 1.000-2.000 ký tự thường 6-7 slide, 3.000 ký tự trở lên 8-10. Bài rất dài thì
  chọn ý chính, không nhồi; tối đa 14.
- **Đa dạng kiểu slide** khi nội dung hợp: mỗi bài thường có 1 `quote`, 1 `flow` hoặc `compare`. Không ép `schematic`
  vào bài không nói về sự kiện hoặc pha.
- **Chữ trên slide ngắn**: ý là cụm câu ngắn, không chấm cuối, không Markdown. Slide nhiều ý dài dễ tràn khung video
  (`build_video.py` cảnh báo "tràn khung"): 5-6 ý thì mỗi ý nên dưới khoảng 100 ký tự.
- **Lời giảng (`notes`) để đọc thành tiếng**: 2-4 câu văn nói, thường 150-250 ký tự; giải thích thêm chứ không đọc lại
  slide. Không dùng ký hiệu đọc khó (→, /, ngoặc, gạch đầu dòng, viết tắt tiếng Việt). Câu đầu slide title giới thiệu
  bài nói về gì; slide summary chốt lại, có thể nối sang bài sau trong Part.
- Thuật ngữ tiếng Anh giữ nguyên như bài (Composite Man, Inventory, Spring...). Số viết kiểu Việt Nam như bài.

## 4. Kiểm tra và ghi

```bash
python -X utf8 .claude/skills/soan-slide/scripts/save.py <nháp.json> --model <mã model đang chạy> --dry-run
python -X utf8 .claude/skills/soan-slide/scripts/save.py <nháp.json> --model <mã model đang chạy>
```

`--model` là mã model của phiên này (ví dụ `claude-opus-5-5`); file ghi `"<model> (soạn trong phiên Claude Code)"`.
Sai thì sửa bản nháp theo lỗi rồi chạy lại; không bao giờ sửa `validate_slides` hay tài liệu gốc để qua kiểm tra.
Câu trích không khớp mà không tìm ra chỗ sai thì đổi slide đó sang `bullets`. Bài đã có file AI soạn: thêm `--force`.

Xong cả lượt:

```bash
python scripts/build_course.py --check --chapter 2
```

Phải báo 0 file sai. Nếu web đang chạy (`/khoa-hoc/wyckoff/<mã bài>`), mở vài bài xem slide hiển thị đúng, nhất là
`schematic` và slide nhiều chữ.

## 5. Cập nhật tài liệu

`docs/course.md` (CRLF: sửa bằng Edit, không dùng `sed -i`):

- Đoạn "Ngày ...: N bài có slide AI soạn (...), M bài dùng slide theo mẫu" ở mục Slide: ghi ngày hôm nay, số mới và
  danh sách bài. Lấy số bằng `lesson.py --list --todo` (dòng cuối là số bài còn theo mẫu), không đếm tay.
- Mục "Chưa làm": sửa dòng "Slide AI soạn cho ... bài còn lại".

`data/course/` không commit, nên chỉ có thay đổi tài liệu để commit.

## 6. Báo kết quả

Liệt kê bài đã soạn (mã, số slide, ký tự lời giảng), bài bỏ qua và lý do. Gợi ý bước tiếp: dựng video bằng `/dung-video`
cho các bài vừa soạn.
