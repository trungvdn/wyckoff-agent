# Khóa học Wyckoff

Cập nhật: 12/11/2026. Roadmap #37, #45.

Trang `/khoa-hoc` liệt kê các khóa học; mỗi khóa dựng từ tài liệu Markdown, mỗi bài có một bộ slide và nguyên văn bài đọc. Hiện có một khóa, mã `wyckoff` ("Phương pháp Wyckoff"). Video chưa làm.

Khóa học khai báo ở `COURSES` trong `wyckoff/course.py` (tên, đơn vị, loại, mô tả) và gắn với một `CourseStore` trong `wyckoff/web/app.py`. Thêm khóa mới: thêm một mục vào `COURSES` và một `CourseStore` trỏ tới thư mục tài liệu của khóa đó.

## Tài liệu nguồn

- Đặt ở `docs/wyckoff/`, tên file `chapter-NN-ten.md`. Thư mục này **không commit** (`.gitignore`), vì nội dung khóa học dự kiến thu phí.
- Hiện có 9 chương, 219 bài (đếm bằng `CourseStore.outline()` ngày 11/11/2026): chương 1 có 12 bài, chương 2 có 29, chương 3 có 27, chương 4 có 25, chương 5 và 6 mỗi chương 49, chương 7 có 5, chương 8 có 18, chương 9 có 5.
- Tên file chỉ gồm chữ thường, số và gạch nối. File không đúng mẫu (bản nháp như `chapter-09-markup(draft).md`) bị bỏ qua; hai file trùng số chương thì lấy file đứng trước theo tên.
- Server đọc lại tài liệu khi file `.md` thay đổi, không cần khởi động lại.

## Cách tách bài (`wyckoff/course.py::parse_chapter`)

| Trong tài liệu | Thành |
|---|---|
| Heading `Part I`, `Part II`... | Một Part; heading ngay sau đó là tên Part |
| Heading `Phần A – Tên` (chương 7, 9) | Một Part, tên nằm ngay trong heading |
| Heading đánh số `5.24 Spring` hoặc `7.1. Tên` | Một bài, mã `5-24`, `7-1` |
| Chương 1: heading `## 3. ...` (không chia Part) | Một bài, mã `1-3`; đề mục con `### 4.1. ...` nằm trong bài |
| Đoạn giữa heading Part và bài đầu tiên, từ 400 ký tự chữ | Bài "Mở đầu Part II", mã `5-p2` (số là thứ tự của Part trong chương) |
| Đoạn trước Part đầu tiên, hoặc trước bài đầu tiên của chương không chia Part | Không thành bài (tổng quan chương 7, 9; câu trích đầu chương 1) |
| Phần sau bài cuối của Part (Tổng kết, Author's Reflection) | Thuộc bài cuối đó |

Heading nằm trong khối ` ``` ` không được tính. Tên chương lấy từ `chapter_title` trong frontmatter, rồi heading `# Chương 1 – Tên` đầu file, cuối cùng là `CHAPTER_TITLES`. Mô tả một dòng trên thẻ chương lấy từ `chapter_summary` trong frontmatter (thiếu thì thẻ không có mô tả). Mỗi bài trong `/api/courses/<khóa>` có `minutes`: phút đọc ước tính `reading_minutes` (150 tiếng mỗi phút, làm tròn lên), trang khóa học hiện `~3 phút · 4 thẻ`.

## Slide

Mỗi slide là một object có đủ các trường; trường không dùng để rỗng.

| `kind` | Trường dùng | Hiển thị |
|---|---|---|
| `title` | `title`, `text` | Slide đầu: tên bài và câu dẫn |
| `bullets` | `title`, `items` | Gạch đầu dòng |
| `flow` | `title`, `items` | Các bước nối bằng mũi tên |
| `compare` | `title`, `left_label`, `left`, `right_label`, `right` | Hai cột so sánh |
| `quote` | `title`, `text` | Câu trích nguyên văn |
| `schematic` | `title`, `items`, `diagram`, `highlight` | Sơ đồ Accumulation hoặc Distribution, tô sáng một điểm (SC, Spring, UTAD...) hoặc một pha (A đến E) |
| `summary` | `title`, `items` | Slide cuối: điều cần nhớ |

`notes` là lời giảng của slide, sẽ dùng làm lời đọc cho video.

Có hai nguồn slide, trang web ghi rõ nguồn của từng bài:

- **Theo mẫu** (`template_slides`): dựng thẳng từ đề mục, gạch đầu dòng, khối ` ``` ` và trích dẫn của bài. Tất định, không dùng LLM, không có lời giảng. Mọi bài đều có.
- **AI soạn**: file `data/course/<mã bài>.json`. Chỉ được dùng khi qua `validate_slides`; file hỏng, sai phiên bản (`SLIDES_VERSION`) hoặc không qua kiểm tra thì bài quay về slide theo mẫu.

Ngày 19/11/2026: 191 bài có slide AI soạn (cả chương 1: `1-1` đến `1-12`; cả chương 2: 29 bài, `2-p1` đến `2-p5` và `2-1` đến `2-24`; cả chương 3: 27 bài, `3-p1` đến `3-p5` và `3-1` đến `3-22`; cả chương 4: 25 bài, `4-p1` đến `4-p5` và `4-1` đến `4-20`; cả chương 5: 49 bài, `5-p1` đến `5-p8` và `5-1` đến `5-41`; cả chương 6: 49 bài, `6-p1` đến `6-p8` và `6-1` đến `6-41`), 28 bài dùng slide theo mẫu (đếm bằng `lesson.py --list --todo`). Các bài này do Claude soạn trong phiên làm việc Claude Code, không gọi API; cách làm đó đóng gói thành skill `/soan-slide` (`.claude/skills/soan-slide/`: script in bài, script kiểm tra bằng `validate_slides` rồi ghi file). Sửa nội dung một bài thì chạy `python scripts/build_course.py --check`: slide không còn khớp bài (trích dẫn, con số) sẽ bị báo sai và bài quay về slide theo mẫu.

### Kiểm tra slide (`validate_slides`)

- Từ 4 đến 14 slide; slide đầu là `title`, slide cuối là `summary`; đủ trường và đúng kiểu.
- `quote` phải khớp nguyên văn bài gốc (bỏ qua ký hiệu Markdown, chữ hoa thường, khoảng trắng).
- Mọi con số từ hai chữ số trở lên phải có trong bài.
- Không có câu khuyến nghị mua bán ("nên mua", "hãy bán"...), trừ khi chính bài gốc có cụm đó.
- Slide nào cũng có `notes`; tiêu đề tối đa 90 ký tự, mỗi ý tối đa 180 ký tự, mỗi danh sách tối đa 6 ý.
- `schematic` chỉ nhận điểm và pha có trên sơ đồ (`DIAGRAM_MARKS`, khớp `web/components/course/WyckoffSchematic.tsx`).

## Sinh slide bằng LLM

```bash
python scripts/build_course.py --dry-run --chapter 2 --part I   # liệt kê bài sẽ sinh, không gọi API
python scripts/build_course.py --chapter 2 --part I             # sinh một Part
python scripts/build_course.py 5-24 5-25                        # sinh vài bài theo mã
python scripts/build_course.py --all                            # mọi bài chưa có file slide
python scripts/build_course.py --check                          # kiểm tra các file slide đang có, không gọi API
```

- Mỗi bài gọi LLM một lần; sai kiểm tra thì gửi lỗi cho LLM thử lại 1 lần; vẫn sai thì không ghi file, bài giữ slide theo mẫu.
- Lệnh sinh **tốn tiền API**: cần `ANTHROPIC_API_KEY` (biến môi trường hoặc `.env`). Chạy `--dry-run` trước.
- Bài đã có file thì bỏ qua, trừ khi thêm `--force`.
- Đổi prompt hoặc `OUTPUT_SCHEMA` thì tăng `PROMPT_VERSION`; đổi cấu trúc slide thì tăng `SLIDES_VERSION`.

## Giao diện

- `/khoa-hoc`: mỗi khóa một thẻ (hình bìa là sơ đồ Accumulation, đơn vị, tên khóa, loại, số chương, số bài, mô tả, nhãn và thanh tiến độ). Bấm thẻ để mở khóa. Khóa chưa có tài liệu không hiện.
- `/khoa-hoc/<mã khóa>`: tên và mô tả khóa, số chương, số bài, số bài đã học, số bài đã làm quiz; nút Bắt đầu hoặc Học tiếp, nút Bài tập; thẻ từng chương có thanh tiến độ; danh sách bài theo Part, Part đang học tự mở. Mỗi bài ghi số slide và nguồn slide; bài có quiz thêm nhãn "Quiz", đã làm thì ghi điểm cao nhất ("Quiz 4/5"). Chương có bài kiểm tra cuối chương thêm dòng "Kiểm tra cuối chương" dưới danh sách bài, kèm số câu và điểm cao nhất.
- `/khoa-hoc/<mã khóa>/<mã bài>`: tab Slide, tab Video khi bài đã dựng video ([mục dưới](#video)), tab Bài đọc và tab Quiz khi bài có quiz ([mục dưới](#quiz)). Slide đổi bằng nút hoặc phím ←, →, PageUp, PageDown, Home, End; dưới slide là lời giảng. Cột trái (màn rộng hơn 1080px) liệt kê các bài cùng Part; cuối trang có bài trước, bài sau. Bài cuối của chương có bài kiểm tra thì thêm thẻ mở bài kiểm tra cuối chương. Khóa Nhập môn chỉ có tab Video, Bài đọc, Quiz (mở sẵn tab Video) và mục lục không đếm thẻ (`courseHasSlides` ở `web/lib/course.ts`, 29/11/2026).
- `/khoa-hoc/<mã khóa>/kiem-tra/<số chương>`: bài kiểm tra cuối chương ([mục dưới](#kiểm-tra-cuối-chương)).
- `/khoa-hoc/<mã khóa>/bai-tap` và `/khoa-hoc/<mã khóa>/bai-tap/<mã đề>`: bài tập đánh dấu sự kiện ([mục dưới](#bài-tập)).
- Các trang khóa học không có ô nhập mã cổ phiếu và pill trạng thái ở đầu trang (`Header` trả `null`); vị trí hiện bằng dòng "Khóa học / ..." trong trang.
- Tiến độ lưu ở server theo tài khoản (#45, `wyckoff/course_progress.py`), đồng bộ giữa các máy: xem tới slide cuối thì bài tính là đã học, xem lại không bỏ đánh dấu; vị trí gần nhất (bài, slide) cho nút Học tiếp. Mỗi lần đổi slide giao diện cập nhật ngay rồi gửi `PUT` theo thứ tự.
- Trước #45 tiến độ nằm ở `localStorage` (khóa `wyckoff.course.<mã khóa>.v1`). Lần đầu mở trang khóa học sau khi cập nhật, bản đó được gộp lên server (`progress/import`: thêm bài đã học, vị trí gần nhất chỉ lấy khi server chưa có, bài không còn trong tài liệu bị bỏ) rồi xóa khỏi trình duyệt.
- Chưa có tài liệu trên máy chủ thì trang báo "Chưa có tài liệu khóa học".

## Liên kết từ dashboard

Trên trang cổ phiếu, nhãn có bài học tương ứng được gạch chân chấm, bấm để mở bài (#45). Bảng ánh xạ cố định ở `COURSE_LINKS` trong `wyckoff/course.py`:

| Nhãn | Bài |
|---|---|
| Sự kiện SC (cả SC failed), AR, ST, Spring, Test, SOS (cả SOS nội bộ), LPS | `5-21` đến `5-27` |
| Sự kiện BC (cả BC failed), AR(d), ST(d), UT, UTAD, SOW (cả SOW nội bộ của bài tập), LPSY | `6-21` đến `6-27` |
| Pha A–E theo sơ đồ tích lũy | `5-7` đến `5-11` |
| Pha A–E theo sơ đồ phân phối | `6-7` đến `6-11` |
| Loại cấu trúc Accumulation, Re-accumulation, Distribution, Re-distribution | `5-6`, `5-36`, `6-6`, `6-36` |

- Chỗ có link: cột tên của thẻ "Sự kiện đã nhận diện", tên pha trên thẻ Giai đoạn, dòng "Bài học: …" trong phần bằng chứng. Nhãn vẽ trên biểu đồ giá không bấm được.
- PS chưa có bài riêng trong giáo trình nên không có link.
- API chỉ trả bài đang có trong tài liệu, kèm tên bài; máy chủ chưa có `docs/wyckoff/` thì nhãn hiện như chữ thường. Đổi số bài trong tài liệu thì sửa `COURSE_LINKS`.

## Bài tập

Bài tập đánh dấu sự kiện trên biểu đồ thật (`wyckoff/exercises.py`). Không gọi LLM, không đổi engine. Hai bộ đề (`SETS`):

| Bộ | Đánh dấu | Đoạn biểu đồ (mọi sự kiện neo đã xác nhận ở lớp đánh giá lại) |
|---|---|---|
| Tích lũy (#45) | SC, Spring, SOS | SC, rồi Spring, rồi SOS breakout hoặc reclaim; Spring và SOS nằm trong 140 phiên sau SC |
| Phân phối (#55) | BC, UTAD, SOW | BC, rồi SOW breakdown (không tính SOW nội bộ) trong 140 phiên sau BC; UT, UTAD không bắt buộc |

**Đề.** Một đoạn biểu đồ ngày của một cổ phiếu, đã ẩn mã và ngày (trục ghi "Phiên 1", "Phiên 2"...). Mỗi mã tối đa một đề cho mỗi bộ: đoạn gần nhất đủ điều kiện ở bảng trên. Đoạn bắt đầu 40 phiên trước cao trào (SC hoặc BC), kết thúc 10 phiên sau ngày xác nhận SOS hoặc SOW (ít nhất 80, nhiều nhất 240 phiên) và trước phiên cuối của dữ liệu ít nhất 20 phiên để lớp đánh giá lại kịp kết luận.

**Đáp án của engine.** Mọi sự kiện của bộ mà dashboard vẽ, có phiên trong đoạn và được ghi nhận trước khi đoạn kết thúc, kể cả sự kiện về sau bị bác bỏ: SC, BC của nhật ký (BC ở nhật ký phân phối) và của lớp đánh giá lại; Spring, SOS, UT, UTAD, SOW theo định nghĩa mới (lớp đánh giá lại). SOS, SOW trong range ghi là "SOS nội bộ", "SOW nội bộ". Sự kiện cùng loại cách nhau tối đa 3 phiên được gộp thành một (ví dụ SC được phát hiện ở hai phiên liền nhau; SOS nội bộ ngay trước SOS breakout; UT ngay trước UTAD): giữ sự kiện có trạng thái tốt nhất, các phiên còn lại vẫn được tính khi chấm.

**UT và UTAD.** Dấu UTAD được so với cả UT và UTAD của engine; kết quả ghi đúng nhãn engine. Lý do: engine chỉ gọi là UTAD khi có Markup trước range và range đã qua pha B, còn lại là UT, nên UTAD đã xác nhận rất hiếm (đo ngày 13/11/2026 trên 317 mã: 1 mã có đoạn BC, UTAD, SOW breakdown đều xác nhận; 7 mã nếu tính cả UT; 91 mã có BC rồi SOW breakdown).

**Chấm.** Dấu của người học khớp với sự kiện engine cùng loại nếu lệch tối đa 3 phiên; ghép cặp gần nhất trước, mỗi dấu và mỗi sự kiện dùng một lần. Kết quả chia ba nhóm: khớp, engine có mà người học chưa đánh dấu, người học đánh dấu mà engine không ghi nhận; mỗi sự kiện kèm trạng thái của lớp đánh giá lại và link sang bài học. Sau khi nộp mới hiện mã và ngày. Trang ghi rõ đây là mức khớp với engine, không phải đáp án đúng hay sai.

**Lưu.** Mỗi lần nộp ghi vào bảng `exercise_attempts` theo tài khoản (các dấu, số khớp, bỏ sót, thừa). Danh sách đề và trang làm bài hiện kết quả lần nộp gần nhất và số lần nộp.

**Giao diện.** Trang danh sách chia hai nhóm Tích lũy và Phân phối, mỗi nhóm có đề mẫu đứng đầu rồi "Bài tập tích lũy 1", "Bài tập phân phối 1"... API `GET /api/courses/<khóa>/exercises` trả `sets` (mã bộ, tên, loại dấu) và `set` của từng đề; nộp dấu không thuộc bộ của đề thì trả 422. Trên trang làm bài, chọn loại (SC, Spring, SOS hoặc BC, UTAD, SOW) rồi bấm vào nến để đánh dấu, bấm lại để bỏ; bàn phím: ←, →, PageUp, PageDown, Home, End chọn phiên, Enter đánh dấu. Sau khi nộp, biểu đồ hiện ngày thật, dấu khớp màu xanh, dấu thừa màu đỏ, sự kiện engine là mũi tên vàng ghi "(engine)".

### Ngân hàng đề

```bash
python scripts/build_exercises.py --dry-run                  # chỉ in các đề sẽ dựng
python scripts/build_exercises.py                            # ghi data/course/exercises.json, mỗi bộ tối đa 60 đề
python scripts/build_exercises.py --limit 100 --symbols HPG,FPT
python scripts/build_exercises.py --set phan-phoi            # chỉ dựng lại một bộ, giữ đề của bộ kia trong file
```

- Script chỉ đọc `cache/` (chế độ offline, không gọi vnstock), dùng cấu hình của dashboard (`config/v3.yaml`), phân tích mỗi mã một lần cho cả hai bộ. Bộ nào nhiều đề hơn `--limit` thì lấy rải đều theo danh sách mã.
- File ghi vào `<WYCKOFF_COURSE_SLIDES_DIR>/exercises.json`, không commit. Server đọc lại khi file đổi. File bản 1 (trước #55, chưa có trường `set`) vẫn đọc được và coi là bộ tích lũy; phiên bản khác bị bỏ qua. Mã đề tích lũy giữ cách đặt cũ nên dựng lại không làm mất lượt nộp đã có.
- Đề mẫu dựng lúc chạy từ dữ liệu tổng hợp, đứng đầu nhóm của nó, để máy chưa có file đề vẫn có bài: `demo` từ DEMO (tích lũy), `demo-phan-phoi` từ `make_wyckoff_distribution` (BC, UT bị bác bỏ, UTAD, SOW breakdown).
- Ngày 12/11/2026: `python scripts/build_exercises.py` trên 317 cổ phiếu trong `cache/` ghi 60 đề (giới hạn mặc định).
- Ngày 13/11/2026 (#55): chạy lại trên 317 cổ phiếu ghi 120 đề, tích lũy 60 và phân phối 60 (91 mã đủ điều kiện, lấy rải đều). Đáp án của 60 đề phân phối: 84 BC, 60 SOW, 3 SOW nội bộ, 9 UT, 1 UTAD; 10 đề có UT hoặc UTAD.

## Quiz

Trắc nghiệm theo bài (#45): 3 đến 5 câu, mỗi câu 3 hoặc 4 lựa chọn và đúng một đáp án. Khác bài tập, quiz chấm đúng sai vì câu hỏi chỉ hỏi nội dung của bài, không hỏi kết quả của engine.

**File.** `<WYCKOFF_COURSE_SLIDES_DIR>/quiz/<mã bài>.json` (mặc định `data/course/quiz/`, không commit), dạng `{version, lesson, questions: [{question, options, answer, explain, evidence}]}`; `answer` là chỉ số trong `options`, `explain` là lời giải thích, `evidence` là câu trích từ bài làm căn cứ.

**Kiểm tra (`validate_quiz`).** File chỉ được dùng khi đạt hết, không thì bài không có tab Quiz:

- Số câu, số lựa chọn trong giới hạn; các lựa chọn khác nhau; không trùng câu hỏi; `answer` là chỉ số hợp lệ.
- `evidence` trích nguyên văn từ bài (so sau khi bỏ ký hiệu Markdown và khoảng trắng thừa).
- Mọi con số (từ hai chữ số) có trong bài; không có câu khuyến nghị mua bán (cùng quy tắc với slide).
- Đúng `QUIZ_VERSION`.

`python scripts/build_course.py --check` kiểm tra cả file slide và file quiz; sửa bài thì chạy lại để biết quiz còn khớp không.

**Nội dung hiện có.** Ngày 12/11/2026: 14 bài sự kiện có quiz, tổng 60 câu: `5-21` đến `5-27` (SC, AR, ST, Spring, Test, SOS, LPS) và `6-21` đến `6-27` (BC, AR, ST, UT, UTAD, SOW, LPSY). Claude soạn trong phiên làm việc Claude Code, không gọi API; `build_course.py --check` báo 14 file đạt. Ngày 13/11/2026 (skill `/soan-quiz`, `claude-opus-5-5`): thêm 25 bài chương 2, 84 câu (`2-p1`, `2-1` đến `2-24`; bỏ 4 bài mở đầu Part II đến V dưới 900 ký tự); tổng 39 bài, 144 câu; `build_course.py --check --chapter 2` báo 54 file (29 slide, 25 quiz), 0 file sai. Đáp án chương 2 rải ở vị trí 0, 1, 2, 3 lần lượt 23, 24, 21, 16 câu. Chưa có lệnh sinh quiz bằng LLM; soạn thêm quiz theo bài hoặc kiểm tra cuối chương trong phiên Claude Code bằng skill `/soan-quiz` (`.claude/skills/soan-quiz/`: `scripts/save.py` kiểm tra bằng `validate_quiz` hoặc `validate_chapter_quiz` rồi ghi file, cảnh báo khi đáp án dồn vào một vị trí).

**Làm bài.** Trình duyệt chỉ nhận câu hỏi và lựa chọn; đáp án, giải thích và trích dẫn trả về sau khi nộp. Phải chọn đủ mọi câu mới nộp được. Kết quả hiện đúng bao nhiêu câu, tô đáp án, lựa chọn sai, kèm giải thích và câu trích; nút Làm lại xóa lựa chọn. Mỗi lần nộp ghi vào bảng `quiz_attempts` theo tài khoản (các lựa chọn, số câu đúng). Tiến độ khóa học trả kèm kết quả quiz từng bài: lần gần nhất, điểm cao nhất, số lần nộp.

### Kiểm tra cuối chương

Trắc nghiệm ôn lại cả chương: 8 đến 12 câu, mỗi câu lấy từ một bài trong chương, cùng giới hạn và cách chấm như quiz theo bài.

**File.** `<WYCKOFF_COURSE_SLIDES_DIR>/quiz/chuong-<số chương>.json`, dạng `{version, chapter, questions: [{lesson, question, options, answer, explain, evidence}]}`; `lesson` là mã bài nguồn của câu.

**Kiểm tra (`validate_chapter_quiz`).** Mỗi câu qua các kiểm tra của `validate_quiz`, so với đúng bài ghi ở `lesson` (câu trích và con số phải có trong bài đó); `lesson` là một bài của chương; câu hỏi phủ ít nhất 6 bài khác nhau (hoặc mọi bài nếu chương ít hơn 6 bài). `build_course.py --check` kiểm tra cả file này.

**Làm bài.** Câu hỏi không lộ bài nguồn; nộp xong mỗi câu kèm link bài nguồn để ôn lại. Lượt nộp lưu chung bảng `quiz_attempts` với khóa `chuong-<số chương>`, nên tiến độ khóa học có thêm mục `quiz["chuong-1"]`.

**Nội dung hiện có.** Ngày 12/11/2026: chương 1 có 10 câu, mỗi câu một bài từ `1-1` đến `1-10`. Claude soạn trong phiên làm việc Claude Code, không gọi API. Ngày 13/11/2026: chương 2 có 11 câu, mỗi câu một bài, rải qua cả năm Part (`2-2`, `2-3`, `2-6`, `2-8`, `2-10`, `2-11`, `2-14`, `2-16`, `2-18`, `2-19`, `2-24`), soạn bằng skill `/soan-quiz` (`claude-opus-5-5`); `build_course.py --check --chapter 2` báo 55 file, 0 file sai. Chưa có lệnh sinh bằng LLM.

## Video

Video bài giảng (#37) dựng từ slide và lời giảng (`notes`) của bài có slide do AI soạn; bài dùng slide theo mẫu không có lời giảng nên không dựng.

**Cách dựng** (`scripts/build_video.py`, logic thuần ở `wyckoff/course_video.py`):

1. Chụp từng slide ở trang `/khung-slide` của web bằng Playwright: khung 1280×720, tỉ lệ điểm ảnh 1,5 nên ảnh 1920×1080; khung rộng hơn 1080px nên slide dùng bố cục màn rộng như trang bài học (sơ đồ nằm cạnh chữ, sơ đồ luồng xếp ngang). Trang không gọi API và không cần đăng nhập; script đẩy slide vào qua `window.__showSlide`, chờ `data-slide-ready` rồi chụp. Slide vẫn dài hơn khung thì được thu nhỏ cho vừa vì video không cuộn được.
2. Đọc lời giảng từng slide bằng dịch vụ đọc, chọn bằng `--tts`: `azure` (mặc định; Azure AI Speech qua REST, khóa `AZURE_SPEECH_KEY` và vùng `AZURE_SPEECH_REGION` trong `.env`, ví dụ `southeastasia`) hoặc `edge` (gói `edge-tts`, không cần khóa, chỉ để nghe thử). Giọng mặc định `vi-VN-NamMinhNeural` (chọn ngày 12/11/2026 sau khi nghe thử bài 1-1 với edge HoaiMy, Azure HoaiMy và Azure NamMinh), đổi bằng `--voice` (giọng nữ `vi-VN-HoaiMyNeural`); tốc độ `--rate` (ví dụ `-5%`). Thuật ngữ tiếng Anh mặc định đọc như giọng tự đọc; bảng phát âm là tùy chọn ([mục dưới](#phát-âm-thuật-ngữ)). Âm thanh lưu theo mã băm của giọng, lời giảng và cách đọc các thuật ngữ có trong câu nên dựng lại không đọc lại.
3. Mỗi slide thành một đoạn: nghỉ 0,5 giây, giọng đọc, nghỉ 0,9 giây; slide không có lời giảng đứng 3 giây. ffmpeg (`imageio-ffmpeg`) mã hóa H.264 và AAC rồi ghép các đoạn.
4. Phụ đề `.vtt` chia lời giảng theo câu, thời gian chia theo độ dài câu trong khoảng giọng đọc.

**File.** `<WYCKOFF_COURSE_SLIDES_DIR>/video/<mã bài>.mp4`, `.vtt` và `.json` (manifest: phiên bản, mã băm slide, giọng, mã băm bảng phát âm, thời điểm bắt đầu từng slide), không commit. Sửa slide hay lời giảng thì mã băm đổi: video coi như lỗi thời, không hiện trên web cho tới khi dựng lại.

**Lệnh.** Cần `npm run dev` (hoặc `--web-url`) đang chạy và cài thêm `edge-tts`, `playwright` (rồi `python -m playwright install chromium`), `imageio-ffmpeg` (có trong `requirements.txt`, không có trong `requirements-prod.txt`).

```bash
python scripts/build_video.py 1-1 --dry-run   # thời lượng ước tính, không gọi dịch vụ đọc
python scripts/build_video.py 1-1             # dựng một bài; --chapter 1 cho cả chương, --force dựng lại
python scripts/build_video.py 1-1 --tts edge --force    # nghe thử bằng edge-tts, không cần khóa
python scripts/build_video.py --check         # video nào còn khớp slide, bài nào phát âm cũ
python scripts/build_video.py --say "Sau SC là AR." --out output/thu.mp3   # nghe thử một câu; --lexicon để so với bảng phát âm
```

Skill `/dung-video` (`.claude/skills/dung-video/`) chạy các bước này: kiểm tra thư viện, khóa Azure, web đang chạy, ước tính, dựng, `--check` rồi cập nhật mục "Nội dung hiện có".

Lời giảng được gửi tới dịch vụ đọc bên ngoài (nội dung khóa học, không có dữ liệu người dùng). Giọng tiếng Việt của `edge-tts` hay trả "No audio was received" (khoảng 3/4 số lần gọi, 11/2026) nên script thử lại tối đa 15 lần mỗi slide.

### Phát âm thuật ngữ

Giọng tiếng Việt đọc chữ tiếng Anh (Composite Man, Spring, SC...) theo kiểu tiếng Việt. **Mặc định giữ cách đọc này, không dùng bảng phát âm:** ngày 16/11/2026, sau khi nghe bốn mẫu bên dưới, người dùng chọn kiểu không bảng. Video chương 1, 2 đều đọc theo kiểu này.

Bảng phát âm `config/pronunciation.yaml` (#56) vẫn có, bật bằng `--lexicon` (hoặc `--lexicon <file>` dùng bảng khác). Bảng ghi mỗi thuật ngữ một cách đọc bằng âm tiết tiếng Việt, ví dụ `Composite Man: "câm pó dít men"`, `SC: "ét xi"`. Bảng chỉ đổi phần gửi dịch vụ đọc; phụ đề và slide giữ chữ gốc.

- Khớp nguyên từ, phân biệt hoa thường, cụm dài khớp trước (`Retail Investor` trước `Retail`, `Part II` trước `Part I`).
- Azure: thuật ngữ thành `<sub alias="...">` trong SSML. edge-tts không nhận SSML riêng nên thay thẳng vào văn bản.
- Giọng đa ngôn ngữ của Azure (tên có `Multilingual`, ví dụ `--voice en-US-AndrewMultilingualNeural`): không dùng cách đọc trong bảng mà đặt thuật ngữ trong `<lang xml:lang='en-US'>`, phần còn lại trong `<lang xml:lang='vi-VN'>`, để giọng đọc thuật ngữ bằng tiếng Anh.
- Manifest ghi mã băm các mục bảng có trong bài (rỗng khi không dùng bảng). `--check` và lệnh dựng so với cách đọc của lần chạy hiện tại: video đọc theo bảng khác (hoặc theo bảng khi lần chạy không dùng bảng) thì `--check` báo "PHÁT ÂM CŨ", lần dựng sau (không cần `--force`) dựng lại bài đó. Video vẫn hiện trên web trong lúc chờ.

Bản đầu của bảng (16/11/2026) có các cụm tiếng Anh trong lời giảng chương 1, 2 và các sự kiện Wyckoff. Đếm trong lời giảng của 41 bài có video (42.682 ký tự), các cụm gặp nhiều nhất là Composite Man (110 lần), Wyckoff (28), Evidence (25), Confidence (19), Retail Investor (13). Bốn mẫu nghe thử cùng một câu (`--say`, giọng NamMinh), ở `output/phat-am/`, không commit:

- không bảng (được chọn);
- có bảng, viết tắt đọc như chữ cái tiếng Anh ("ét xi", "ây a");
- giọng `en-US-AndrewMultilingualNeural`;
- viết tắt kiểu tiếng Việt ("ét xê", "a rờ").

Cùng ngày đã dựng 17 bài chương 1, 2 theo bảng, sau đó dựng lại theo kiểu không bảng.

**Giao diện.** Bài có video hợp lệ thêm tab Video cạnh Slide: thẻ `<video>` có phụ đề tiếng Việt bật sẵn, dưới là danh sách slide kèm thời điểm, bấm để nhảy tới; slide đang chiếu được tô. Xem hết video ghi bài đã học như xem tới slide cuối.

**Nội dung hiện có.** Ngày 12/11/2026: 12 bài chương 1 (`1-1` đến `1-12`, 85 slide, tổng 16 phút 12 giây, 18,6 MB), giọng Azure `vi-VN-NamMinhNeural`. Azure không lỗi lần nào; dùng khoảng 12.800 ký tự, trong hạn mức miễn phí của gói F0. Ngày 13/11/2026: thêm cả 29 bài chương 2 (`2-p1` đến `2-p5`, `2-1` đến `2-24`; 188 slide, tổng 37 phút 41 giây, 39,3 MB), cùng giọng, lệnh `python scripts/build_video.py --chapter 2` qua skill `/dung-video`; khoảng 29.900 ký tự lời giảng. Lần chạy đầu 3 bài (`2-p3`, `2-10`, `2-13`) lỗi mạng `IncompleteRead` khi tải âm thanh từ Azure; chạy lại lệnh thì bỏ qua bài đã xong, dùng lại âm thanh đã đọc và dựng đủ.

## API

Mọi route cần đăng nhập như mọi `/api/*`. Tiến độ luôn là của tài khoản đang đăng nhập.

| Method | Path | Trả về |
|---|---|---|
| GET | `/api/courses` | Danh sách khóa đã có tài liệu: `[{id, title, provider, kind, level, description, chapters, total_lessons, minutes, lessons: [{id, number, title, chapter, chapter_title}]}]`, theo lộ trình (Nhập môn, Phân tích cơ bản, rồi Wyckoff); `level` là `basic` / `advanced`, `minutes` là tổng phút đọc ước tính. Chưa có tài liệu: mảng rỗng. Thẻ khóa Sắp ra mắt (Phân tích kỹ thuật, Quản trị rủi ro, Dòng tiền lớn) khai báo ở `web/components/course/CourseCatalog.tsx` |
| GET | `/api/courses/{course_id}` | `{id, title, provider, kind, description, chapters: [{number, title, parts: [{number, title, lessons: [{id, number, title, slides, source, quiz}]}], quiz}], total_lessons}`; `quiz` là số câu quiz của bài hoặc số câu kiểm tra cuối chương, 0 khi chưa có. Chưa có tài liệu: `chapters` rỗng. Mã khóa không có: 404 |
| GET | `/api/courses/{course_id}/links` | `{events, accumulation, distribution, structures}`, mỗi nhóm `{nhãn: {id, title}}`. Mã khóa không có: 404 |
| GET | `/api/courses/{course_id}/progress` | `{done: [mã bài theo thứ tự học xong], last: {id, slide} hoặc null, quiz: {mã bài hoặc chuong-N: {count, score, total, best, at}}}` |
| PUT | `/api/courses/{course_id}/progress` | Thân `{lesson_id, slide, finished}` (`slide` từ 0 tới 99); trả tiến độ mới. Mã bài không có: 404 |
| POST | `/api/courses/{course_id}/progress/import` | Thân `{done: [...], last: {id, slide} hoặc null}` (tối đa 1.000 bài); trả tiến độ sau khi gộp |
| GET | `/api/courses/{course_id}/exercises` | `{course: {id, title}, exercises: [{id, title, bars, attempt}]}`; `attempt` là lần nộp gần nhất `{count, matched, missed, extra, at}` hoặc null. Khóa không có bài tập: 404 |
| GET | `/api/courses/{course_id}/exercises/{exercise_id}` | `{id, title, bars: [{o, h, l, c, v}], kinds, tolerance, course, attempt}`; không có mã, ngày, đáp án |
| POST | `/api/courses/{course_id}/exercises/{exercise_id}/attempts` | Thân `{marks: [{i, kind}]}` (tối đa 30 dấu sau khi bỏ trùng; `i` là số thứ tự phiên từ 0). Trả `{matched, missed, extra, counts, marks, reveal: {symbol, start, end, dates}, attempt}`. Dấu sai loại hoặc ngoài biểu đồ: 422 |
| GET | `/api/courses/{course_id}/chapters/{number}/quiz` | `{course: {id, title}, chapter: {number, title, lessons}, questions: [{question, options}], result}`; không có đáp án và bài nguồn. Chương chưa có bài kiểm tra hợp lệ: 404 |
| POST | `/api/courses/{course_id}/chapters/{number}/quiz/attempts` | Thân `{answers}` như quiz theo bài. Trả như quiz theo bài, mỗi phần tử `results` thêm `lesson: {id, number, title}`. Thiếu câu hoặc chỉ số sai: 422 |
| GET | `/api/courses/{course_id}/{lesson_id}/quiz` | `{lesson: {id, number, title}, questions: [{question, options}], result}`; không có đáp án; `result` là kết quả quiz của bài hoặc null. Bài chưa có quiz hợp lệ: 404 |
| POST | `/api/courses/{course_id}/{lesson_id}/quiz/attempts` | Thân `{answers: [chỉ số lựa chọn theo thứ tự câu]}`, đủ mọi câu. Trả `{score, total, results: [{chosen, answer, correct, explain, evidence}], result}`. Thiếu câu hoặc chỉ số sai: 422 |
| GET | `/api/courses/{course_id}/{lesson_id}/video.mp4` | Video bài giảng, hỗ trợ `Range` để tua. Chưa dựng hoặc lỗi thời so với slide: 404 |
| GET | `/api/courses/{course_id}/{lesson_id}/video.vtt` | Phụ đề của video. Chưa dựng hoặc lỗi thời: 404 |
| GET | `/api/courses/{course_id}/{lesson_id}` | `{id, number, title, course, chapter, part, siblings, slides, source, markdown, quiz, video, prev, next}`; `source` là `llm` hoặc `template`; `chapter` là `{number, title, quiz, last}` (`quiz`: số câu kiểm tra cuối chương, `last`: bài cuối chương); `video` là `{duration, voice, slides: [giây bắt đầu từng slide]}` hoặc null; video theo cảnh (khóa Nhập môn) thêm `scenes: [tên từng cảnh]` và `slides` là giây bắt đầu từng cảnh. Mã khóa hoặc mã bài không có: 404 |

## Cấu hình

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `WYCKOFF_COURSE_DIR` | `docs/wyckoff` | Thư mục tài liệu `chapter-NN-*.md` |
| `WYCKOFF_COURSE_SLIDES_DIR` | `data/course` | Thư mục file slide đã sinh, `quiz/`, `video/` và `exercises.json` |
| `WYCKOFF_FUNDAMENTAL_DIR` | `docs/fundamental` | Tài liệu khóa Phân tích cơ bản doanh nghiệp |

Bản Docker đặt hai biến thành `/data/course/docs` và `/data/course/slides`, nội dung đẩy lên bằng `scripts/sync_course.py` ([deploy.md](deploy.md#khóa-học)). `docker-compose.local.yml` mount thẳng `docs/wyckoff` và `data/course` của máy phát triển.

## Khóa Nhập môn chứng khoán (micro-learning)

Khóa thứ hai (`nhap-mon`, `wyckoff/course.py::COURSES`) cho người mới, mỗi bài một khái niệm theo mô hình 3-1-1: 3 phút khái niệm, 1 phút ví dụ ở Việt Nam (HOSE, HNX, UPCoM, VN30), 1 phút tương tác (câu hỏi nhanh và việc nhỏ trên app).

- Tài liệu ở `docs/intro/chapter-NN-*.md` (commit được, khác `docs/wyckoff/`), thư mục đổi bằng `WYCKOFF_INTRO_DIR`. Mỗi bài là một heading `## N.M Tên`, ba mục con `### Khái niệm`, `### Ví dụ Việt Nam`, `### Tương tác`; mục con không đánh số `1.` để parser không nhầm với bài.
- Slide, quiz ở `data/course/nhap-mon/` (tách khỏi khóa Wyckoff vì mã bài `1-1`, `2-4` trùng nhau). Tiến độ lưu theo mã khóa.
- Mở cho mọi tài khoản: `access.FREE_COURSES` bỏ qua giới hạn chương của gói, mục lục không khóa.
- Con số luật sàn (biên độ, giờ phiên, bước giá, T+2) có thể đổi: đối chiếu thông báo HOSE, HNX trước khi đưa lên server. Giá trong ví dụ là giả định, không khuyến nghị mua bán.
- Đã soạn đủ 20 bài: chương 1 (4 bài), chương 2 (5 bài), chương 3 Đọc bảng giá (4 bài), chương 4 Nhìn vào doanh nghiệp (4 bài: lợi nhuận và EPS, vốn hóa, P/E, cổ tức và giá điều chỉnh) và chương 5 Rủi ro và kỷ luật (3 bài: đa dạng hóa, quy tắc bán viết trước, margin). Chương 4, 5 soạn ngày 29/11/2026; `CourseStore.outline()` tách đúng 20 bài.
- Quiz: cả 20 bài đều có quiz (79 câu, 3 đến 4 câu mỗi bài; ngày 29/11/2026 thêm 28 câu cho 7 bài chương 4, 5), Claude soạn trong phiên bằng `/soan-quiz`, qua `validate_quiz`; `build_course.py --check` báo 20 file, 0 file sai. Đáp án rải ở vị trí 0, 1, 2, 3 lần lượt 19, 21, 19, 20 câu. Script của skill đọc khóa Wyckoff, nên chạy khóa này với `WYCKOFF_COURSE_DIR=docs/intro` và `WYCKOFF_COURSE_SLIDES_DIR=data/course/nhap-mon`. Chưa có kiểm tra cuối chương.
- Lên server: `sync_course.py` đẩy `docs/intro/` vào `data/course/intro` (`WYCKOFF_INTRO_DIR` trong `docker-compose.azure.yml`) và `data/course/nhap-mon/` vào `data/course/slides/nhap-mon`; `--no-video` giữ video đang có của cả hai khóa.

### Video khóa Nhập môn

Video bài học dựng bằng Remotion (`remotion/`) theo phong cách video ngắn của kênh (nền tối lưới chấm, tiêu đề in hoa có chữ tô màu, thẻ minh họa động, phụ đề karaoke, giọng Gemini Zephyr), nhưng khổ ngang 1920×1080, 30 fps như video khóa Wyckoff: tiêu đề cột trái, thẻ cột phải, phụ đề dải dưới, dòng "Nhập môn chứng khoán · Bài N.M" góc trên và thanh tiến độ ở đáy. Bố cục ngang là `WIDE_LAYOUT` (`remotion/src/lib/layout.tsx`); các video dọc `Tap*` vẫn dùng bố cục cũ.

Cấu trúc mỗi bài (khoảng 2 phút): câu mở đầu đánh vào túi tiền hoặc sự tò mò, phần Khái niệm chia cảnh mỗi ý một thẻ, Ví dụ Việt Nam, câu hỏi nhanh A/B/C có đếm ngược 3 giây rồi công bố đáp án (khác bản đăng mạng xã hội) và việc nhỏ trên app. Không có "Follow kênh", không giới thiệu bài sau.

Các bước cho một bài (ví dụ `1-1`):

1. Kịch bản từng cảnh ở `remotion/scripts/nhap-mon/<mã bài>/sceneN.txt` (chữ hiển thị trên phụ đề), cách đọc thuật ngữ ở `phat-am.txt` (`FPT => Ép Pê Tê`).
2. Giọng đọc cả bài trong một lần gọi để các cảnh cùng chất giọng, cần `WYCKOFF_GEMINI_API_KEY`:

   ```bash
   cd remotion
   python scripts/tts_series.py --dir scripts/nhap-mon/1-1 --scenes scene1 ... scene10 --out-dir public/nhap-mon/1-1 \
       --lexicon scripts/nhap-mon/1-1/phat-am.txt --reference public/tap2.mp3 --candidates 2
   ```

   Ra `public/nhap-mon/<mã bài>/sceneN.mp3` (không commit) và `sceneN.json` (thời gian từng từ). Tên cảnh và khoảng chờ sau cảnh (`padAfter`, đếm ngược của câu hỏi) ở `scenes.json` cùng thư mục.
3. Hình từng cảnh ở composition `NhapMon-<mã bài>` (`remotion/src/compositions/NhapMon11.tsx`, khung chung `src/lib/lesson.tsx`). Nhịp hình đặt theo cụm từ của lời đọc (`cue("Thứ hai", ...)`), nên tạo lại giọng không phải chỉnh mốc giây. Xem trước bằng `npm run dev`, chụp một khung bằng `npx remotion still NhapMon-1-1 out/x.png --frame=540`.
4. Render: `npx remotion render NhapMon-1-1 out/nhap-mon-1-1.mp4` (khoảng 30 MB cho 2 phút).
5. Đưa vào tab Video: `python scripts/nhap_mon_video.py 1-1` (thêm `--dry-run` để chỉ in). Script chép mp4, ghi phụ đề `.vtt` (mỗi câu một dòng, câu dài tách ở dấu phẩy) và manifest vào `<WYCKOFF_COURSE_SLIDES_DIR>/nhap-mon/video/`, từ chối khi độ dài video lệch dòng thời gian quá 0,5 giây (render cũ).

Manifest loại `"kind": "scenes"` liệt kê tên và giây bắt đầu từng cảnh; không gắn với slide nên bài dùng slide theo mẫu vẫn có tab Video, và danh sách dưới video là các cảnh (`video.scenes` của `/api/courses/{course_id}/{lesson_id}`). Bài khóa Wyckoff vẫn chỉ nhận video dựng từ slide AI soạn, khớp mã băm. Video theo cảnh đã in phụ đề karaoke vào hình nên trang bài học không gắn track phụ đề `.vtt` (file `.vtt` vẫn ghi để dùng sau).

Đã dựng đủ 20 bài chương 1 đến 5 (ngày 29/11/2026, giọng Gemini Zephyr):

| Bài | Cảnh | Độ dài |
|---|---|---|
| 1.1 Cổ phiếu là gì | 10 | 2 phút 1 giây |
| 1.2 Vì sao công ty phát hành cổ phiếu | 9 | 1 phút 36 giây |
| 1.3 HOSE, HNX và UPCoM khác nhau thế nào | 9 | 1 phút 30 giây |
| 1.4 VN-Index và VN30 | 9 | 1 phút 34 giây |
| 2.1 Công ty chứng khoán và tài khoản | 9 | 1 phút 21 giây |
| 2.2 Các phiên giao dịch trong ngày | 9 | 1 phút 37 giây |
| 2.3 Các loại lệnh: LO, ATO, ATC, MP | 9 | 1 phút 33 giây |
| 2.4 Giá tham chiếu, giá trần và giá sàn | 9 | 1 phút 34 giây |
| 2.5 Lô giao dịch, bước giá và T+2 | 9 | 1 phút 40 giây |
| 3.1 Đọc bảng giá điện tử | 9 | 1 phút 37 giây |
| 3.2 Khối lượng giao dịch | 9 | 1 phút 45 giây |
| 3.3 Biểu đồ nến Nhật | 9 | 1 phút 35 giây |
| 3.4 Hỗ trợ và kháng cự | 9 | 1 phút 42 giây |
| 4.1 Lợi nhuận và EPS | 9 | 1 phút 40 giây |
| 4.2 Vốn hóa thị trường | 9 | 1 phút 22 giây |
| 4.3 Chỉ số P/E | 9 | 1 phút 29 giây |
| 4.4 Cổ tức và giá điều chỉnh | 9 | 1 phút 39 giây |
| 5.1 Đừng bỏ hết trứng vào một giỏ | 9 | 1 phút 35 giây |
| 5.2 Viết quy tắc bán trước khi mua | 9 | 1 phút 46 giây |
| 5.3 Margin: đòn bẩy hai chiều | 9 | 1 phút 43 giây |

Chương 4 dựng ngày 29/11/2026 (`remotion/src/compositions/nhap-mon/Chuong4.tsx`); bảng phát âm thêm `EPS`, `P/E`. Chương 5 dựng cùng ngày (`Chuong5.tsx`); bảng phát âm thêm `margin`, `call margin`.

Bài 1.2 trở đi dùng chung bộ khung ở `remotion/src/components/lesson/` (`kit.tsx`: khung cảnh, nhịp, thẻ, câu hỏi nhanh; `visuals.tsx`: bảng giá, nến, khối lượng, phiên, bước giá), mỗi chương một file trong `remotion/src/compositions/nhap-mon/`. Kịch bản ở `remotion/scripts/nhap-mon/<bài>/sceneN.txt`, bảng phát âm chung `remotion/scripts/nhap-mon/phat-am.txt`. Tạo giọng một bài:

```bash
cd remotion
python scripts/tts_series.py --dir scripts/nhap-mon/2-4 --scenes scene1 scene2 scene3 scene4 scene5 scene6 scene7 scene8 scene9 --out-dir public/nhap-mon/2-4 --lexicon scripts/nhap-mon/phat-am.txt --reference public/nhap-mon/1-1/scene2.wav --candidates 2
```

Lượt gọi Gemini không có hạn chờ: một lượt treo thì tiến trình đứng mãi, nên chạy kèm `timeout 900` và chạy lại bài đó.

## Khóa Phân tích cơ bản doanh nghiệp (micro-learning)

Khóa thứ ba (`co-ban`, `wyckoff/course.py::COURSES`, #93) học sau Nhập môn, cùng mô hình 3-1-1 và cùng cách tách bài. Dạy đọc báo cáo tài chính doanh nghiệp niêm yết; không khuyến nghị mua bán, không xếp hạng mã (bất biến 6), chương 6 chỉ mô tả cách đọc.

- Tài liệu ở `docs/fundamental/chapter-NN-*.md` (commit được), thư mục đổi bằng `WYCKOFF_FUNDAMENTAL_DIR`. Cấu trúc bài như khóa Nhập môn: `## N.M Tên`, ba mục con `### Khái niệm (3 phút)`, `### Ví dụ Việt Nam (1 phút)`, `### Tương tác (1 phút)`. Số liệu trong ví dụ là giả định, đơn vị tỷ đồng.
- Quiz ở `data/course/co-ban/quiz/` (cùng quy tắc `validate_quiz`); khóa này không có slide nên giao diện chỉ hiện tab Video, Bài đọc, Quiz (`courseHasSlides` ở `web/lib/course.ts`).
- Mở cho mọi tài khoản (`access.FREE_COURSES`).
- Đã soạn đủ 24 bài, 6 chương (đếm bằng `CourseStore.outline()` ngày 29/11/2026, test `test_fundamental_course_docs_in_repo`): chương 1 Hiểu doanh nghiệp (4 bài: mô hình kinh doanh, ngành và chu kỳ, lợi thế cạnh tranh, báo cáo và công bố thông tin), chương 2 Báo cáo kết quả kinh doanh (5: doanh thu, giá vốn và biên gộp, chi phí và lợi nhuận ròng, tăng trưởng YoY và QoQ, chất lượng lợi nhuận), chương 3 Bảng cân đối kế toán (4: tài sản, nợ, vốn chủ; tồn kho và phải thu; nợ vay và đòn bẩy; khả năng thanh toán), chương 4 Báo cáo lưu chuyển tiền tệ (3: ba dòng tiền, lợi nhuận so với dòng tiền, dòng tiền tự do), chương 5 Chỉ số và định giá (5: ROE và ROA, P/B, P/E, EV/EBITDA, so sánh cùng ngành), chương 6 Từ số liệu đến nhận định (3: đặc thù ngành, dấu hiệu cảnh báo, checklist).
- Lên server: `sync_course.py` đẩy `docs/fundamental/` vào `data/course/fundamental` (`WYCKOFF_FUNDAMENTAL_DIR` trong `docker-compose.azure.yml`) và `data/course/co-ban/` vào `data/course/slides/co-ban`.
- Quiz: cả 24 bài đều có quiz (84 câu, 3 đến 4 câu mỗi bài), Claude soạn ngày 29/11/2026 trong phiên bằng `/soan-quiz` (`claude-sonnet-5-5`), qua `validate_quiz`; `build_course.py --check` báo 24 file, 0 file sai. Đáp án rải ở vị trí 0, 1, 2, 3 lần lượt 22, 21, 20, 21 câu. Script của skill đọc khóa Wyckoff, nên chạy khóa này với `WYCKOFF_COURSE_DIR=docs/fundamental` và `WYCKOFF_COURSE_SLIDES_DIR=data/course/co-ban`. Kiểm tra cuối chương (cùng ngày, `/soan-quiz`): đủ 6 chương, 49 câu (chương 1, 2, 3, 4, 5 mỗi chương 8 câu, chương 6 có 9 câu), mỗi bài của chương đều được hỏi ít nhất một câu; đáp án rải ở vị trí 0, 1, 2, 3 lần lượt 13, 12, 12, 12 câu; `build_course.py --check` báo 30 file, 0 file sai.
- Video (Remotion, cùng khung với khóa Nhập môn, giọng Gemini Zephyr): ngày 29/11/2026 dựng đủ 4 bài chương 1 (1.1 Mô hình kinh doanh 1 phút 50 giây, 10 cảnh; 1.2 Ngành và chu kỳ 1 phút 33 giây; 1.3 Lợi thế cạnh tranh 1 phút 43 giây (dựng lại ngày 30/11/2026: cảnh "Nhận ra lợi thế" giải thích lãi cao một năm có thể do chuyển nhượng tài sản, nhu cầu thời vụ hay chu kỳ, thay cho câu "thường là may mắn"); 1.4 Báo cáo và công bố thông tin 1 phút 37 giây; ba bài sau mỗi bài 9 cảnh; độ dài theo `nhap_mon_video.py`). Kịch bản ở `remotion/scripts/co-ban/<bài>/sceneN.txt`, bảng phát âm `remotion/scripts/co-ban/phat-am.txt`, cảnh ở `remotion/public/co-ban/<bài>/scenes.json`, hình ở `remotion/src/compositions/co-ban/Chuong1.tsx` (composition `CoBan-<bài>`, dòng góc trên "Phân tích cơ bản · Bài N.M"). Câu hỏi nhanh trong video giữ ba lựa chọn A, B, C của bài (bỏ D, đáp án không đổi). Bài 1.4 làm trên website doanh nghiệp nên thẻ ghi "Việc nhỏ" (`taskLabel` của `quizScenes`). Lệnh: `python scripts/tts_series.py --dir scripts/co-ban/1-2 --scenes scene1 ... scene9 --out-dir public/co-ban/1-2 --lexicon scripts/co-ban/phat-am.txt --reference public/nhap-mon/1-1/scene2.mp3 --candidates 2`, `npx remotion render CoBan-1-2 out/co-ban-1-2.mp4` (trong `remotion/`), rồi `python scripts/nhap_mon_video.py --course co-ban 1-2` ghi vào `data/course/co-ban/video/`. Bản dọc 9:16 (1080×1920) cho mạng xã hội của cả 4 bài: composition `CoBan-<bài>-doc` (cùng audio, kịch bản và cảnh, bố cục `VERTICAL_LAYOUT`), `npx remotion render CoBan-1-1-doc out/co-ban-1-1-doc.mp4`; chỉ để đăng mạng, không đưa vào tab Video. Chưa dựng 20 bài chương 2 đến 6.
- Quy định về thời hạn công bố báo cáo và thuế suất trong bài có thể đổi: đối chiếu thông báo của sàn và UBCKNN trước khi đưa lên server.

## Chưa làm

- Slide AI soạn cho 28 bài còn lại (chương 7 trở đi).
- Video cho các chương 3 trở đi (cần slide do AI soạn trước).
- Đồng bộ video khóa Nhập môn lên server.
- Video cho 20 bài chương 2 đến 6 của khóa Phân tích cơ bản doanh nghiệp (chương 1 đã có, xem mục trên).
- Quiz cho các bài ngoài 14 bài sự kiện và chương 2; kiểm tra cuối chương cho chương 3 trở đi; lệnh sinh quiz bằng LLM.
- Bài tập cho phía phân phối (BC, UTAD, SOW).
- Phân quyền theo gói đăng ký (#36).
