---
name: soan-quiz
description: Soạn quiz trắc nghiệm khóa học Wyckoff ngay trong phiên Claude Code (không gọi API), theo bài (3-5 câu, data/course/quiz/<mã bài>.json) hoặc kiểm tra cuối chương (8-12 câu, quiz/chuong-N.json), rồi kiểm tra bằng validate_quiz / validate_chapter_quiz và ghi file. Dùng khi người dùng muốn soạn, làm lại hoặc sửa quiz cho bài học hay chương (ví dụ "soạn quiz chương 2", "/soan-quiz 5-28 5-29", "kiểm tra cuối chương 3").
argument-hint: "<mã bài...> | chương N [Part X] | cuối chương N"
---

# Soạn quiz

Quiz theo bài và kiểm tra cuối chương do Claude soạn trong phiên, giống 14 quiz sự kiện (`5-21` đến `5-27`, `6-21` đến
`6-27`) và kiểm tra cuối chương 1 đã có. Không gọi Anthropic API. Đặc tả ở `docs/course.md#quiz`; quy tắc kiểm tra là
`validate_quiz` và `validate_chapter_quiz` trong `wyckoff/course.py`. Quiz chấm đúng sai, nên câu hỏi chỉ hỏi nội dung
của bài, không hỏi kết quả của engine hay giá cổ phiếu.

Đầu vào: `$ARGUMENTS`. Không có thì hỏi người dùng. Hiểu như sau:

| Đầu vào | Làm gì |
|---|---|
| Mã bài (`5-28 5-29`) | Quiz cho từng bài |
| `chương N` hoặc `chương N Part X` | Quiz cho mọi bài chưa có quiz trong phạm vi đó, rồi hỏi có soạn kiểm tra cuối chương không (chỉ khi cả chương) |
| `cuối chương N` | Chỉ kiểm tra cuối chương |

## 1. Hiện trạng

```bash
python -X utf8 .claude/skills/soan-slide/scripts/lesson.py --list --chapter 2   # cột quiz và dòng "Kiểm tra cuối chương"
```

- Bài đã có quiz: bỏ qua, trừ khi người dùng bảo làm lại.
- Không soạn quiz theo bài cho bài "Mở đầu Part" (`N-pK`) ngắn dưới khoảng 900 ký tự: ít ý để hỏi. Ghi vào danh sách
  bỏ qua kèm lý do.
- Nhiều hơn khoảng 15 bài: báo số bài và hỏi có làm hết trong phiên này không, hay chia theo Part.

## 2. Đọc bài

```bash
python -X utf8 .claude/skills/soan-slide/scripts/lesson.py 2-5 2-6
```

Đọc hết bài trước khi viết câu hỏi. Kiểm tra cuối chương: đọc mọi bài trong chương (theo Part, mỗi lần 3-6 bài), ghi
chú ý chính từng bài rồi mới chọn câu.

## 3. Soạn

Viết bản nháp vào thư mục scratchpad của phiên bằng công cụ Write (không dùng heredoc trong shell: dấu nháy trong tiếng
Việt dễ làm hỏng lệnh), một file một bài hoặc một chương.

Quiz theo bài:

```json
{"lesson": "2-5", "questions": [
  {"question": "...?", "options": ["...", "...", "..."], "answer": 1,
   "explain": "...", "evidence": "Câu chép nguyên văn từ bài."}
]}
```

Kiểm tra cuối chương: `{"chapter": 2, "questions": [...]}`, mỗi câu thêm `"lesson": "2-5"` là bài nguồn.

| Trường | Nội dung |
|---|---|
| `question` | Câu hỏi, tối đa 240 ký tự |
| `options` | 3 hoặc 4 lựa chọn, khác nhau, mỗi lựa chọn tối đa 160 ký tự |
| `answer` | Chỉ số (từ 0) của lựa chọn đúng duy nhất |
| `explain` | Giải thích vì sao đáp án đúng (và vì sao lựa chọn hấp dẫn nhất là sai), tối đa 400 ký tự |
| `evidence` | Một câu hoặc cụm chép NGUYÊN VĂN từ bài làm căn cứ, tối đa 300 ký tự |

### Điều kiện bắt buộc (script kiểm tra)

- Quiz theo bài: 3 đến 5 câu. Kiểm tra cuối chương: 8 đến 12 câu, phủ ít nhất 6 bài khác nhau (hoặc mọi bài nếu chương
  ít hơn 6 bài); câu trích và con số của mỗi câu phải có trong đúng bài ghi ở `lesson`.
- Không trùng câu hỏi; lựa chọn không trùng nhau (so sau khi bỏ hoa thường, ký hiệu).
- `evidence` khớp nguyên văn (chỉ bỏ qua ký hiệu Markdown, hoa thường, khoảng trắng). Chép đúng từng chữ, kể cả dấu câu;
  không ghép hai câu cách xa nhau. Câu trích kết thúc bằng chữ in đậm (`**Composite Man**.`) thì bỏ dấu chấm cuối:
  ký hiệu `**` bị thay bằng khoảng trắng nên dấu chấm bị tách ra.
- Mọi con số từ hai chữ số trở lên (cả trong lựa chọn sai và giải thích) phải có trong bài.
- Không có "nên mua", "hãy bán", "khuyến nghị mua"... trừ khi chính bài có cụm đó. Cẩn thận với lựa chọn sai: chúng
  cũng bị kiểm tra.

### Chất lượng (script không kiểm tra, tự rà)

- **Hỏi ý chính, không hỏi chi tiết vặt.** Mỗi câu kiểm tra một ý mà người học cần hiểu: định nghĩa, nguyên nhân,
  phân biệt hai khái niệm, áp dụng vào một tình huống bài đã mô tả. Không hỏi "bài nhắc tới bao nhiêu ví dụ".
- **Chỉ một đáp án đúng theo bài.** Đọc lại từng lựa chọn sai: nếu có thể cãi là đúng theo bài thì sửa.
- **Lựa chọn sai hợp lý**: lấy từ hiểu lầm mà bài nêu ra (bài hay có "Một sai lầm phổ biến là...", "Retail thường
  nghĩ..."). Không dùng lựa chọn vô lý hay đùa, không dùng "Tất cả các ý trên".
- **Lựa chọn cùng độ dài và giọng văn**; đáp án đúng không được dài nhất một cách lộ liễu.
- **Trộn vị trí đáp án**: rải đều 0, 1, 2, 3 trong một bài và cả chương. Quiz đang có lệch về vị trí 1 (31/70 câu), đừng
  lặp lại. Script cảnh báo khi hơn nửa số câu cùng vị trí.
- Câu hỏi không lộ đáp án qua từ khóa trùng với một lựa chọn duy nhất.
- Thuật ngữ tiếng Anh giữ như bài (Composite Man, Spring, SOS...). Viết tiếng Việt, không Markdown.
- Kiểm tra cuối chương: rải câu qua các Part, ưu tiên ý được bài tổng kết hoặc Key Takeaways nhấn mạnh; câu hỏi không
  nhắc tên bài (trang web giấu bài nguồn tới khi nộp).

## 4. Kiểm tra và ghi

```bash
python -X utf8 .claude/skills/soan-quiz/scripts/save.py <nháp.json> --model <mã model đang chạy> --dry-run
python -X utf8 .claude/skills/soan-quiz/scripts/save.py <nháp.json> --model <mã model đang chạy>
```

`--model` là mã model của phiên này (ví dụ `claude-opus-5-5`); file ghi `"author": "<model> (soạn trong phiên Claude Code)"`.
Sai thì sửa bản nháp theo lỗi rồi chạy lại; không bao giờ sửa `validate_quiz` hay tài liệu gốc để qua kiểm tra. Câu
trích không khớp mà không tìm ra chỗ sai thì chọn một câu khác ngắn hơn trong bài. File đã có: thêm `--force`.

Xong cả lượt:

```bash
python scripts/build_course.py --check --chapter 2
```

Phải báo 0 file sai (lệnh kiểm tra cả slide, quiz và kiểm tra cuối chương). Nếu web và API đang chạy và đã đăng nhập,
mở `/khoa-hoc/wyckoff/<mã bài>` tab Quiz hoặc `/khoa-hoc/wyckoff/kiem-tra/<số chương>`, làm thử một lượt.

## 5. Cập nhật tài liệu

`docs/course.md` (CRLF: sửa bằng Edit hoặc script đọc ghi nhị phân, không dùng `sed -i`):

- Mục Quiz, đoạn "Nội dung hiện có": ghi ngày hôm nay, số bài có quiz, tổng số câu, danh sách bài. Đếm bằng script
  từ `data/course/quiz/*.json` (bỏ `chuong-*`), không đếm tay.
- Mục Kiểm tra cuối chương, đoạn "Nội dung hiện có": thêm chương mới, số câu, các bài được hỏi.
- Mục "Chưa làm": sửa dòng quiz.

`data/course/` không commit, nên chỉ có thay đổi tài liệu để commit.

## 6. Báo kết quả

Liệt kê quiz đã soạn (mã bài hoặc chương, số câu, vị trí đáp án), bài bỏ qua và lý do, và nhắc rằng đáp án chỉ dựa trên
nội dung bài, người dùng nên đọc lại vài câu trước khi mở cho học viên.
