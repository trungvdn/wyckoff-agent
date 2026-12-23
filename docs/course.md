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

- `/khoa-hoc`: bài đang học dở (khung hình giữa video của bài, hai bài kế tiếp, nút Học tiếp); ô tìm bài không cần gõ dấu, tìm theo tên bài, số bài, tên chương; dải Toàn bộ lộ trình, mỗi bài một cột (cột cao là bài dài, màu theo đã học, bài tiếp theo, chưa học), rê chuột hoặc phím mũi tên để xem tên bài, Enter mở bài, lọc theo có video, có quiz, chưa học; từng khóa kèm danh sách chương và tiến độ mỗi chương; thời gian và điểm đạt của ba bài thi chứng nhận (`/api/certificates`, lỗi thì ẩn phần này); mục Đang biên soạn có nút Báo tôi lưu theo tài khoản (`/api/account/course-waitlist`; chưa có job gửi tin khi mở lớp). Khóa chưa có tài liệu không hiện.
- `/khoa-hoc/<mã khóa>`: phần trăm và số bài đã học, nút Bắt đầu hoặc Học tiếp, dải bài của khóa (chỉ khóa từ 40 bài), cột chương bên trái và danh sách bài của chương đang chọn. Chương nằm trong địa chỉ (`#chuong-3`) nên Back và link chia sẻ mở đúng chương; không có thì mở chương đang học. Mỗi bài ghi Video hoặc số thẻ, số câu quiz hoặc điểm cao nhất, phút đọc; dòng Kiểm tra cuối chương ở cuối. Nút Bài tập trên biểu đồ chỉ có ở khóa Wyckoff.
- `/khoa-hoc/<mã khóa>/<mã bài>`: công tắc chế độ Slide, Video khi bài đã dựng video ([mục dưới](#video)), Bài đọc, Quiz khi bài có quiz ([mục dưới](#quiz)), Thực hành; dấu tích khi đã xong (Bài đọc không theo dõi riêng nên không có dấu). Slide đổi bằng nút hoặc phím ←, →, PageUp, PageDown, Home, End; dưới slide là lời giảng. Cột trái (màn rộng hơn 1080px, thu gọn được, nhớ ở trình duyệt) liệt kê các bài của cả chương; màn hẹp là mục Danh mục chương đóng mở. Thanh bài trước, bài sau dính đáy màn hình. Trong Bài đọc, mục `### Khái niệm`, `### Ví dụ Việt Nam`, `### Tương tác` dựng thành khối nhấn. Bài cuối của chương có bài kiểm tra thì thêm thẻ mở bài kiểm tra cuối chương. Khóa Nhập môn và Cơ bản không có tab Slide (`courseHasSlides` ở `web/lib/course.ts`).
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

**Làm bài.** Trình duyệt chỉ nhận câu hỏi và lựa chọn. Mỗi lúc một câu, có thanh `Câu i/n`; chọn đáp án thì server chấm riêng câu đó (`.../quiz/check`, không lưu) và trả đúng sai, giải thích, câu trích, lựa chọn của câu đó khóa lại. Đủ mọi câu thì bấm Xem kết quả để nộp cả đề và ghi điểm; hộp kết quả có Cáo Mầm, pháo giấy, Xem lại đáp án và Sang bài tiếp theo; nút Làm lại xóa lựa chọn. Đáp án đã xem được sau một lần nộp bất kỳ nên route chấm từng câu không mở thêm thông tin. Mỗi lần nộp ghi vào bảng `quiz_attempts` theo tài khoản (các lựa chọn, số câu đúng). Tiến độ khóa học trả kèm kết quả quiz từng bài: lần gần nhất, điểm cao nhất, số lần nộp.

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

### Video trên R2

Từ 20/12/2026 file `.mp4` của cả ba khóa có thể nằm trên Cloudflare R2 thay vì ổ đĩa VM. R2 không tính phí băng thông ra, còn Azure tính phí theo GB băng thông ra của VM. Cả khóa Phân tích cơ bản đã khoảng 1,4 GB, và mỗi lần đồng bộ trước đây gửi lại khoảng 2 GB video.

- **Chỉ mp4 lên R2.** Phụ đề `.vtt` và manifest `.json` vẫn nằm trên VM, đồng bộ bằng `scripts/sync_course.py`. Phụ đề cùng tên miền với trang nên bucket không cần CORS, và `load_video` vẫn đọc manifest để biết video còn khớp slide hay không.
- **Quyền xem giữ nguyên.** Bucket để private, không bật public hay custom domain. Trình phát vẫn gọi `/api/courses/<khóa>/<bài>/video.mp4`. Route này đi sau middleware đăng nhập và kiểm tra bài có video hợp lệ. Khi app bật R2 và bài có trong chỉ mục, route trả 302 tới URL có chữ ký (presigned GET, SigV4, hết hạn sau 6 giờ, `r2.URL_TTL_S`) kèm `Cache-Control: private, no-store`, nên mỗi lần mở bài app ký một URL mới. Trình duyệt tải và tua (`Range`) thẳng từ R2. Thẻ `<video>` không đặt `crossorigin` nên không cần CORS.
- **Chỉ mục `video/r2.json`.** `scripts/upload_course_video.py` ghi chỉ mục cạnh manifest, mỗi bài một dòng: key, sha256, kích thước, thời điểm sửa. Server dựa vào file này để biết bài nào có mp4 trên R2 (`remote_mp4_key` ở `wyckoff/course_video.py`).
- **Đường lùi.** Thiếu một trong bốn biến `WYCKOFF_R2_ACCOUNT_ID`, `WYCKOFF_R2_BUCKET`, `WYCKOFF_R2_ACCESS_KEY_ID`, `WYCKOFF_R2_SECRET_ACCESS_KEY` thì app không bật R2 và trả mp4 từ đĩa như cũ (máy cá nhân, `docker-compose.local.yml`). Lúc đó bài chỉ có mp4 trên R2 coi như chưa có video. Khi đã bật R2, bài chưa có trong chỉ mục vẫn trả file trên đĩa.
- **Code.** Chữ ký viết bằng thư viện chuẩn ở `wyckoff/r2.py`, không thêm boto3. Test so với ví dụ chuẩn của AWS (`tests/test_r2.py`).

**Tải lên** (máy cá nhân, `.env` có token R2 quyền đọc ghi). Mặc định chỉ liệt kê:

```bash
python scripts/upload_course_video.py                        # liệt kê file sẽ tải, không ghi gì
python scripts/upload_course_video.py --apply                # tải thật cả ba khóa
python scripts/upload_course_video.py --course co-ban --apply
```

- Chỉ tải file mới hoặc đã đổi: so sha256 của file trên máy với metadata `x-amz-meta-sha256` của object (HEAD). Kích thước và thời điểm sửa không đổi so với chỉ mục thì dùng lại sha256 đã ghi, khỏi băm lại.
- Key có dạng `<prefix>/<mã khóa>/<mã bài>.mp4`, prefix mặc định `course` (`WYCKOFF_R2_PREFIX` hoặc `--prefix`). Ví dụ: `course/co-ban/1-1.mp4`, `course/wyckoff/2-p1.mp4`. File thử giọng (`1-1.edge.mp4`) không lên R2.
- Ghi chỉ mục sau từng file, nên dừng giữa chừng vẫn giữ phần đã tải. Script không xóa object trên R2. mp4 xóa trên máy thì chỉ bỏ khỏi chỉ mục.

**Đồng bộ sau khi tải lên.** `sync_course.py` không gửi mp4 đã có trong chỉ mục, chỉ gửi `vtt`, `json` và `r2.json`. Trên server, thư mục `video/` được thay cả thư mục nên mp4 cũ trên đĩa VM cũng mất. Vì vậy phải bật R2 trên server **trước** lần đồng bộ này ([deploy.md](deploy.md#khóa-học)). mp4 trên máy đã đổi sau lần tải lên thì `sync_course.py` dừng và báo tên file, để server không trả video cũ trên R2 kèm phụ đề mới. Khi đó chạy lại `upload_course_video.py --apply`. `--with-mp4` gửi cả mp4 đã lên R2, dùng khi server chưa bật R2.

**Khi dựng lại video.** Dựng xong (`build_video.py` hoặc repo Studio), chạy `upload_course_video.py --apply` rồi `sync_course.py`.

**Nội dung hiện có.** Ngày 12/11/2026: 12 bài chương 1 (`1-1` đến `1-12`, 85 slide, tổng 16 phút 12 giây, 18,6 MB), giọng Azure `vi-VN-NamMinhNeural`. Azure không lỗi lần nào; dùng khoảng 12.800 ký tự, trong hạn mức miễn phí của gói F0. Ngày 13/11/2026: thêm cả 29 bài chương 2 (`2-p1` đến `2-p5`, `2-1` đến `2-24`; 188 slide, tổng 37 phút 41 giây, 39,3 MB), cùng giọng, lệnh `python scripts/build_video.py --chapter 2` qua skill `/dung-video`; khoảng 29.900 ký tự lời giảng. Lần chạy đầu 3 bài (`2-p3`, `2-10`, `2-13`) lỗi mạng `IncompleteRead` khi tải âm thanh từ Azure; chạy lại lệnh thì bỏ qua bài đã xong, dùng lại âm thanh đã đọc và dựng đủ.

**Chương 1 gom còn 7 bài (02/12/2026).** Bài 1.2 đến 1.12 gom theo ý gần nhau: 1.2 Vì sao nhận diện mô hình là chưa đủ (bài cũ 2, 3), 1.3 Giá, khối lượng và thời gian là bằng chứng (4), 1.4 Phía sau giá: cung cầu và dòng vốn lớn (9, 8), 1.5 Tư duy theo bằng chứng và xác suất (5, 6, 7), 1.6 Khung ra quyết định đầu tư (10), 1.7 Phạm vi và lộ trình khóa học (11, 12). Toàn khóa đổi "giáo trình" thành "khóa học"; chương 1 bỏ "AI Investment", gọi Hệ thống phân tích cổ phiếu theo phương pháp Wyckoff (chương 2 đến 5 còn nhắc "AI Investment System", chưa sửa). Kiểm tra cuối chương 1 đổi mã bài theo bảng trên, trích dẫn `evidence` sửa theo câu mới. Slide và video cũ của bài 1-2 đến 1-12 chuyển sang `output/chuong1-backup/` (cùng bản chương 1 cũ) nên các bài 1-2 đến 1-7 tạm dùng slide theo mẫu, chưa có video, tới khi soạn lại bằng `/soan-slide` và `/dung-video`. Tiến độ học đã ghi ở bài 1-8 đến 1-12 không còn bài tương ứng.

**Bài 1-1 theo phong cách khóa Phân tích cơ bản.** Ngày 30/11/2026 dựng lại bài 1.1 Mục đích của giáo trình bằng Remotion, cùng khung với khóa Nhập môn và Phân tích cơ bản ([mục dưới](#video-khóa-nhập-môn)): 10 cảnh, 1 phút 43 giây, giọng Gemini Zephyr, có logo, câu mở đầu, chuỗi bước sáng dần theo lời đọc, câu hỏi nhanh A/B/C đếm ngược và việc nhỏ trên app (bấm nhãn ở thẻ Sự kiện đã nhận diện). Ngày 02/12/2026 dựng lại (mục [Dựng lại bài 1-1 ngày 02/12/2026](#dựng-lại-bài-1-1-ngày-02122026)): 1 phút 45 giây. Kịch bản ở `remotion/scripts/wyckoff/1-1/sceneN.txt`, bảng phát âm `remotion/scripts/wyckoff/phat-am.txt`, cảnh ở `remotion/public/wyckoff/1-1/scenes.json`, hình ở `remotion/src/compositions/wyckoff/Chuong1.tsx` (composition `Wyckoff-1-1`). Lệnh: `python scripts/tts_series.py --dir scripts/wyckoff/1-1 --scenes scene1 ... scene10 --out-dir public/wyckoff/1-1 --lexicon scripts/wyckoff/phat-am.txt --reference public/nhap-mon/1-1/scene2.mp3 --candidates 2`, `npx remotion render Wyckoff-1-1 out/wyckoff-1-1.mp4` (trong `remotion/`), rồi `python scripts/nhap_mon_video.py --course wyckoff 1-1` ghi thẳng vào `data/course/video/` thay video dựng từ slide. Video cũ giữ ở `data/course/video/1-1.slides-namminh.*`. `build_video.py --check` báo bài này "khớp slide" vì video theo cảnh không so mã băm; `build_video.py 1-1 --force` (hoặc `--chapter 1 --force`) sẽ ghi đè bằng video dựng từ slide.

**Tên gọi trong video (dùng cho mọi video sau).** Lời đọc và hình không gọi "AI Investment" hay "hệ thống AI". Tên đúng là **Hệ thống phân tích cổ phiếu theo phương pháp Wyckoff**, nằm trong trang **Phân tích cổ phiếu**, tab **Phương pháp Wyckoff** (`/co-phieu/<mã>`; tab còn lại là Phân tích cơ bản). Câu kêu gọi cuối video chỉ rõ đường đi: "mở app, vào trang Phân tích cổ phiếu, chọn tab Phương pháp Wyckoff", rồi tới thẻ cần dùng (ví dụ thẻ Sự kiện đã nhận diện). Thương hiệu là **Mamola** (không còn FinMầm): logo ở góc trên bên trái, ảnh chính thức `remotion/public/brand/logo-mamola-*.png` chép từ `web/public/images/`.

> Từ 15/12/2026 phần dựng video Remotion chuyển sang repo [paper2pro-studio](https://github.com/trungvdn/paper2pro-studio). Đường dẫn `remotion/...` và các script `dung_video.py`, `nhap_mon_video.py` nhắc dưới đây tính trong repo đó (bỏ tiền tố `remotion/`, script ở `pipeline/`).

#### Dựng lại bài 1-1 ngày 02/12/2026

Video **Wyckoff-1-1 "Mục đích của giáo trình"** (`remotion/out/wyckoff-1-1.mp4`, đưa vào `data/course/video/1-1.mp4`): 10 cảnh, 1 phút 45 giây (3.150 khung, 30 fps), 29,6 MB. Thay đổi:

- Logo: `remotion/src/components/MamolaLogo.tsx` dùng ảnh logo Mamola chính thức (mầm hai lá bóng, chữ "Mam" xanh ngọc, "ola" trắng) thay hình SVG cũ; vị trí dòng badge tính theo chiều rộng logo (`mamolaLogoWidth`).
- Cảnh 8 "Nền tảng cho hệ thống phân tích": bỏ "AI Investment", đọc đúng tên Hệ thống phân tích cổ phiếu theo phương pháp Wyckoff trong trang Phân tích cổ phiếu; bỏ dòng "AI Investment" ở `phat-am.txt`.
- Cảnh 10: lời kết chỉ đường vào trang Phân tích cổ phiếu, tab Phương pháp Wyckoff, thẻ Sự kiện đã nhận diện; thẻ "Việc nhỏ trên app" ghi cùng đường đi.
- Chỉ đọc lại cảnh 8 và 10 (`tts_series.py --scenes scene8 scene10 --reference public/wyckoff/1-1/scene7.mp3 --candidates 3`), giữ âm thanh 8 cảnh còn lại. Bản chọn có khoảng cách giọng 2,21 tới cảnh 7, cùng khoảng với các cảnh cũ (1,83 đến 3,87). Âm thanh cũ của hai cảnh giữ ở `output/video-1-1-backup/`.

Thời gian và token (giờ máy, Claude Opus 5.5 trong Claude Code; token Gemini in ra bởi `tts_gemini.py`, token Claude ước tính theo độ tăng ngữ cảnh của phiên):

| Việc | Thời gian | Token |
|---|---|---|
| Tìm hiểu bộ dựng, kịch bản, logo mới | 23:18:29–23:20:00 (1 phút 31 giây) | Claude ~22.000 |
| Sửa kịch bản cảnh 8, 10, hình cảnh 8, thẻ việc nhỏ, logo | 23:20:00–23:21:27 (1 phút 27 giây) | Claude ~12.000 |
| Đọc lại cảnh 8, 10 bằng Gemini TTS (3 bản, chọn 1) | 23:21:27–23:22:04 (37 giây) | Gemini 2.146 (vào 351, ra 1.795); Claude ~3.000 |
| So giọng với các cảnh cũ | 23:22:04–23:22:16 (12 giây) | Claude ~1.500 |
| Render `Wyckoff-1-1` | 23:22:16–23:25:06 (2 phút 50 giây) | Claude ~1.000 |
| Chụp khung kiểm tra logo, cảnh 8, cảnh 10 | 23:25:06–23:26:27 (1 phút 21 giây) | Claude ~10.000 |
| Đưa vào tab Video (`nhap_mon_video.py --course wyckoff 1-1`) | 23:26:27–23:26:32 (5 giây) | Claude ~1.000 |
| Ghi tài liệu | 23:26:32–23:29 (khoảng 2 phút 30 giây) | Claude ~6.000 |
| **Tổng** | **khoảng 10 phút 30 giây** | **Gemini 2.146; Claude ~150.000 ngữ cảnh cuối phiên (khoảng 88.000 là phần cố định: chỉ dẫn hệ thống, công cụ, CLAUDE.md, bộ nhớ; khoảng 57.000 là các bước trên)** |

**Bản dọc 9:16 ngày 02/12/2026.** Video **Wyckoff-1-1-doc "Mục đích của giáo trình"** (`remotion/out/wyckoff-1-1-doc.mp4`, 1080×1920, 1 phút 45 giây, 3.150 khung, 29,8 MB) cho mạng xã hội: cùng audio, kịch bản, cảnh với bản ngang, chỉ đổi bố cục (`vertical: true`, thư mục composition `Khoa-hoc-Wyckoff-doc` trong `remotion/src/Root.tsx`, như bản dọc khóa Phân tích cơ bản). Không đọc lại giọng nên không tốn token Gemini. Bản dọc không đưa vào tab Video. Lệnh: `npx remotion render Wyckoff-1-1-doc out/wyckoff-1-1-doc.mp4` (trong `remotion/`).

| Việc | Thời gian | Token |
|---|---|---|
| Xem cách dựng bản dọc, thêm composition `Wyckoff-<mã>-doc`, kiểm tra kiểu | 23:32:32–23:32:53 (21 giây) | Claude ~4.000 |
| Render `Wyckoff-1-1-doc` | 23:32:53–23:36:02 (3 phút 9 giây) | Claude ~500 |
| Chụp 5 khung kiểm tra (logo, badge, chuỗi bước, cảnh 8, câu hỏi, việc nhỏ) | 23:36:02–23:36:11 (9 giây) và xem ảnh | Claude ~2.500 |
| Ghi tài liệu | 23:36:11–23:37 (khoảng 1 phút) | Claude ~2.000 |
| **Tổng** | **khoảng 4 phút 30 giây** | **Gemini 0; Claude ~9.000** |

#### Dựng bài 1-2 ngày 02/12/2026

Video **Wyckoff-1-2 "Vì sao nhận diện mô hình là chưa đủ"** (`remotion/out/wyckoff-1-2.mp4`, đưa vào `data/course/video/1-2.mp4`): 10 cảnh, 1 phút 37 giây (97,2 giây), 27 MB, cùng khung bài 1-1 (logo Mamola, câu mở đầu "Hai đáy rồi thủng đáy?", câu hỏi nhanh A/B/C đáp án C, việc nhỏ trên app: trang Phân tích cổ phiếu, tab Phương pháp Wyckoff, thẻ Kịch bản với mức Xác nhận, Vô hiệu). Kịch bản `remotion/scripts/wyckoff/1-2/`, cảnh `remotion/public/wyckoff/1-2/scenes.json`, hình `Bai12` trong `remotion/src/compositions/wyckoff/Chuong1.tsx`. Giọng: `tts_series.py --dir scripts/wyckoff/1-2 --scenes scene1 ... scene10 --out-dir public/wyckoff/1-2 --lexicon scripts/wyckoff/phat-am.txt --reference public/wyckoff/1-1/scene7.mp3 --candidates 2`, bản chọn có khoảng cách giọng 0,62 tới cảnh 7 bài 1-1. Bài này đang dùng slide theo mẫu (slide AI soạn cũ đã chuyển sang `output/chuong1-backup/`), video theo cảnh vẫn hiện ở tab Video.

| Việc | Thời gian | Token |
|---|---|---|
| Xem khung bài 1-1, bộ thành phần, thẻ trên trang Phương pháp Wyckoff (chọn thẻ Kịch bản) | 23:51:39–23:52:22 (43 giây) | Claude ~12.000 |
| Viết kịch bản 10 cảnh, `scenes.json` | 23:52:22–23:52:23 (soạn trong lúc trước đó) | Claude ~3.000 |
| Đọc giọng Gemini TTS, 2 bản, chọn 1 | 23:52:23–23:53:28 (1 phút 5 giây) | Gemini 5.394 (vào 842, ra 4.552); Claude ~1.500 |
| Dựng hình 10 cảnh (`Bai12`), đăng ký composition | 23:53:28–23:54:19 (51 giây) | Claude ~6.000 |
| Render lần 1 | 23:54:25–23:56:43 (2 phút 18 giây) | Claude ~1.000 |
| Chụp 10 khung kiểm tra, thấy 2 lỗi bố cục (dòng phụ cảnh 3 xuống hai dòng, thẻ cảnh 4 sát mép trên) | 23:56:43–23:57:11 (28 giây) | Claude ~9.000 |
| Sửa cảnh 3, 4, render lần 2, chụp lại | 23:57:11–23:58:50 (1 phút 39 giây) | Claude ~4.000 |
| Đưa vào tab Video, kiểm tra API bài 1-1, 1-2 có video | 23:58:55–23:59:30 (35 giây) | Claude ~2.000 |
| Ghi tài liệu | 23:59:30–00:00:30 (khoảng 1 phút) | Claude ~3.000 |
| **Tổng** | **khoảng 9 phút** | **Gemini 5.394; Claude ~41.500** |

**Bản dọc 9:16 bài 1-2 ngày 03/12/2026.** Video **Wyckoff-1-2-doc "Vì sao nhận diện mô hình là chưa đủ"** (`remotion/out/wyckoff-1-2-doc.mp4`, 1080×1920, 1 phút 37 giây, 27,1 MB): cùng audio, kịch bản, cảnh với bản ngang, không đọc lại giọng. Cảnh 5 ở khổ dọc rút gọn tên hai cột ("Kết luận", "Giả thuyết", phần "chắc chắn", "cần kiểm chứng" chuyển xuống dòng ghi chú) vì cột hẹp làm chữ chạm vòng VS; bản ngang giữ nguyên. Không đưa vào tab Video. Lệnh: `npx remotion render Wyckoff-1-2-doc out/wyckoff-1-2-doc.mp4` (trong `remotion/`).

| Việc | Thời gian | Token |
|---|---|---|
| Render lần 1 (composition `Wyckoff-1-2-doc` đã có sẵn từ thư mục `Khoa-hoc-Wyckoff-doc`) | 00:03:45–00:05:20 (1 phút 35 giây) | Claude ~1.500 |
| Chụp 10 khung kiểm tra, thấy chữ cảnh 5 chạm vòng VS | 00:05:20–00:05:46 (26 giây) | Claude ~6.000 |
| Sửa cảnh 5 chỉ cho khổ dọc, chụp thử một khung | 00:05:46–00:06:06 (20 giây) | Claude ~3.500 |
| Render lần 2 | 00:06:06–00:07:39 (1 phút 33 giây) | Claude ~500 |
| Ghi tài liệu | 00:07:39–00:08:30 (khoảng 1 phút) | Claude ~2.000 |
| **Tổng** | **khoảng 4 phút 45 giây** | **Gemini 0; Claude ~13.500** |

#### Dựng bài 1-3 đến 1-7, hoàn tất chương 1 (03/12/2026)

Cùng khung bài 1-1, 1-2 (logo Mamola, 10 cảnh: câu mở đầu, 7 cảnh nội dung, câu hỏi nhanh A/B/C, đáp án và việc nhỏ trên app), mỗi bài một bản ngang (tab Video) và một bản dọc 9:16 (`remotion/out/wyckoff-<mã>-doc.mp4`, không đưa vào tab Video). Kịch bản `remotion/scripts/wyckoff/<mã>/`, hình `Bai13` đến `Bai17` trong `remotion/src/compositions/wyckoff/Chuong1.tsx`. `tts_series.py` từ ngày này chờ 25 giây rồi thử lại cả khi Gemini trả 503 (quá tải), như 429.

| Bài | Video | Độ dài | Ngang / dọc | Đáp án | Việc nhỏ trên app | Khoảng cách giọng |
|---|---|---|---|---|---|---|
| 1-3 | Wyckoff-1-3 "Giá, khối lượng và thời gian là bằng chứng" | 1 phút 26 giây | 25 / 25,1 MB | A | Phân tích cổ phiếu › tab Phương pháp Wyckoff › Biểu đồ giá & khối lượng: tìm phiên khối lượng lớn | 1,75 |
| 1-4 | Wyckoff-1-4 "Phía sau giá: cung cầu và dòng vốn lớn" | 1 phút 37 giây | 26,6 / 26,8 MB | B | … › thẻ Giai đoạn | 2,84 |
| 1-5 | Wyckoff-1-5 "Tư duy theo bằng chứng và xác suất" | 1 phút 37 giây | 26,4 / 26,4 MB | A | … › Hỏi Agent: bằng chứng nào có thể bác bỏ giai đoạn hiện tại | 1,82 |
| 1-6 | Wyckoff-1-6 "Khung ra quyết định đầu tư" | 1 phút 26 giây | 23,2 / 23,4 MB | C | Đầu tư giả lập › tab Đặt lệnh › Quy tắc bán | 1,51 |
| 1-7 | Wyckoff-1-7 "Phạm vi và lộ trình khóa học" | 1 phút 14 giây | 20,4 / 20,6 MB | B | Trang Khóa học › Phương pháp Wyckoff › lộ trình 9 chương | 0,70 |

Nhật ký (một số việc chạy song song: đọc giọng ở nền trong lúc dựng hình và render):

| Việc | Thời gian | Token |
|---|---|---|
| Kiểm tra tên thẻ, trang trên app cho việc nhỏ | 00:09:44–00:11:00 (khoảng 1 phút 16 giây) | Claude ~4.000 |
| Viết kịch bản 50 cảnh, `scenes.json` 5 bài | 00:11:00–00:12:08 (khoảng 1 phút) | Claude ~9.000 |
| Đọc giọng lượt 1 (ở nền): 1-3, 1-5, 1-7 xong; 1-4, 1-6 lỗi 503 | 00:12:14–00:16:03 (3 phút 49 giây) | Gemini 17.671 (1-3: 5.172; 1-4 dở: 2.631; 1-5: 5.641; 1-7: 4.227) |
| Dựng hình 40 cảnh nội dung (`Bai13`–`Bai17`), đăng ký composition, sửa import | 00:12:08–00:14:15 (2 phút 7 giây) | Claude ~22.000 |
| Render ngang 1-3, chụp lưới khung, đưa vào tab Video | 00:14:23–00:16:02 (1 phút 39 giây) | Claude ~5.000 |
| Thêm thử lại khi 503, đọc giọng lại 1-4, 1-6 (ở nền, gặp 503 và 429 nhiều lần) | 00:16:03–00:22:15 (6 phút 12 giây) | Gemini 11.033 (1-4: 5.485; 1-6: 5.548) |
| Render ngang 1-5, 1-7, chụp, đưa vào tab Video | 00:16:18–00:19:09 (2 phút 51 giây) | Claude ~9.000 |
| Render dọc 1-3, 1-5, 1-7, chụp kiểm tra | 00:19:14–00:23:20 (4 phút 6 giây) | Claude ~13.000 |
| Render ngang 1-4, 1-6, chụp, thấy 2 cảnh thẻ sát mép trên (1-4 cảnh 7, 1-6 cảnh 8) | 00:23:29–00:26:51 (3 phút 22 giây) | Claude ~9.000 |
| Sửa 2 cảnh (xếp ngang), render lại 1-4, 1-6 | 00:26:51–00:29:41 (2 phút 50 giây) | Claude ~4.000 |
| Đưa 1-4, 1-6 vào tab Video, render dọc, chụp kiểm tra | 00:29:41–00:32:50 (3 phút 9 giây) | Claude ~9.000 |
| Kiểm tra API 7 bài đều có video, ghi tài liệu | 00:32:50–00:35:00 (khoảng 2 phút) | Claude ~5.000 |
| **Tổng bài 1-3 đến 1-7** | **khoảng 25 phút** | **Gemini 28.704; Claude ~89.000** |

**Tổng cả chương 1** (7 bài, mỗi bài bản ngang và bản dọc, 02–03/12/2026):

| Phần | Thời gian | Gemini | Claude (ước tính) |
|---|---|---|---|
| Bài 1-1: dựng lại bản ngang | khoảng 10 phút 30 giây | 2.146 | ~57.000 |
| Bài 1-1: bản dọc | khoảng 4 phút 30 giây | 0 | ~9.000 |
| Bài 1-2: bản ngang | khoảng 9 phút | 5.394 | ~41.500 |
| Bài 1-2: bản dọc | khoảng 4 phút 45 giây | 0 | ~13.500 |
| Bài 1-3 đến 1-7: ngang và dọc | khoảng 25 phút | 28.704 | ~89.000 |
| **Tổng** | **khoảng 53 phút** | **36.244** | **~210.000** |

Tổng thời lượng video chương 1: 10 phút 55 giây mỗi khổ (1-1: 1:45, 1-2: 1:37, 1-3: 1:26, 1-4: 1:37, 1-5: 1:37, 1-6: 1:26, 1-7: 1:14). Token Claude chia theo việc là ước tính theo độ tăng ngữ cảnh; ngữ cảnh cả phiên lúc xong là 321.732 token (gồm cả gom bài chương 1, phần cố định khoảng 89.000). Video 1-1 còn đọc "giáo trình" ở cảnh 4, 6, 9 (đã sửa khi dựng lại 1-1 ngày 03/12/2026, xem dưới).

#### Dựng lại 1-4 có minh họa biểu đồ (03/12/2026)

Video `Wyckoff-1-4` và `Wyckoff-1-4-doc`, 1 phút 37 giây, 26,2 / 26,4 MB, giữ nguyên giọng đọc cũ. Đây là bài mẫu đầu tiên có minh họa. Có thêm component biểu đồ giá và khối lượng `remotion/src/components/lesson/chart.tsx` (`PriceVolumeChart`, số giả định) và bố cục `SplitStage`: khổ ngang để tiêu đề bên trái, nội dung trên phải, minh họa dưới phải. Các cảnh có minh họa:

- Cảnh 1, đi ngang rồi tăng gấp đôi: mũi tên "Bán vì chán", vùng "Tăng gấp đôi".
- Cảnh 4, tăng mạnh chưa chắc khỏe: đường kháng cự, cột "KL lớn ở vùng cao", 3 mũi tên "Vượt thất bại", vùng "Cung có thể tăng".
- Cảnh 5, đi ngang lâu chưa chắc yếu: đường hỗ trợ, 3 lần kiểm tra có khối lượng thấp, vùng "Giữ cấu trúc".

Quy tắc minh họa ghi vào skill `/dung-video` (mục Video cảnh Remotion).

| Việc | Thời gian | Token |
|---|---|---|
| Đọc cảnh 1-4, kit, theme | 07:03:52–07:04:30 (38 giây) | Claude ~8.000 |
| Viết `PriceVolumeChart`, `barsFromCloses` | 07:04:30–07:05:00 (30 giây) | Claude ~5.000 |
| Thẻ gọn (`compact`), `SplitStage`, `useIllustrationHeight` | 07:05:00–07:05:32 (32 giây) | Claude ~2.000 |
| Dữ liệu nến, viết lại cảnh 1, 4, 5 | 07:05:32–07:06:21 (49 giây) | Claude ~5.000 |
| Xem nhanh, sửa nhãn đè nhau (nhãn đường sang trái, nhãn KL dưới cột, biểu đồ cao hơn), xem bản dọc | 07:06:43–07:08:25 (1 phút 42 giây) | Claude ~8.000 |
| Render ngang và dọc, chụp lưới kiểm tra | 07:09:41–07:12:39 (2 phút 58 giây) | Claude ~4.000 |
| Đưa vào tab Video | 07:12:39–07:12:54 (15 giây) | 0 |
| Nâng cấp skill `/dung-video`, ghi nhật ký | 07:12:54–07:15:00 (khoảng 2 phút) | Claude ~6.000 |
| **Tổng** | **khoảng 11 phút** | **Gemini 0, Claude ~38.000** |

Token Claude theo từng việc là số ước tính. Ngữ cảnh phiên lúc ghi là 129.278 token, sau một lần tóm tắt.

#### Minh họa biểu đồ cho cả chương 1 (03/12/2026)

Dựng lại 1-1, 1-2, 1-3, 1-5, 1-6 (ngang và dọc) với minh họa theo quy tắc của bài 1.4. Dựng lại cả 1-4 vì biểu đồ đổi chỗ chừa nhãn. Giọng đọc giữ nguyên. Bài 1-7 (phạm vi, lộ trình) không có cảnh cần minh họa nên giữ bản cũ. Các cảnh có minh họa mới:

| Bài | Cảnh | Minh họa |
|---|---|---|
| 1-1 | 2 | Một chu kỳ, gọi tên SC, AR, Spring, SOS, LPS, UT, vùng Distribution (không có khối lượng) |
| 1-2 | 1 | Hai đáy, mua vào, rồi thủng đáy |
| 1-2 | 4 | Vượt kháng cự thất bại, quay lại Trading Range |
| 1-3 | 3 | Biên độ rộng, đóng cửa gần đáy nến, bật lại tại hỗ trợ |
| 1-3 | 4 | Khối lượng rất lớn, giá gần như đứng yên |
| 1-3 | 5 | Trading Range kéo dài, kiểm tra hỗ trợ không giảm sâu |
| 1-3 | 6 | Phiên giảm mạnh, khối lượng lớn sau chuỗi giảm, phản ứng các phiên sau |
| 1-5 | 4 | Phiên −5%, khối lượng ×2 TB 20 phiên, đóng cửa gần đáy |
| 1-5 | 6 | Breakout rồi về vùng Breakout với khối lượng giảm |
| 1-6 | 2 | Giá, khối lượng, hỗ trợ, kháng cự; quan sát giữ hỗ trợ |

Có thêm vào `PriceVolumeChart`: `volume={false}`, dải chừa cho nhãn mũi tên lên và cho nhãn đường. Có thêm helper `Illustrated` trong `Chuong1.tsx`.

| Video | Thời lượng | Ngang / dọc |
|---|---|---|
| Wyckoff-1-1 | 1:45 | 29,1 / 29,3 MB |
| Wyckoff-1-2 | 1:37 | 26,7 / 26,8 MB |
| Wyckoff-1-3 | 1:26 | 24,4 / 24,4 MB |
| Wyckoff-1-4 | 1:37 | 26,2 / 26,4 MB |
| Wyckoff-1-5 | 1:37 | 26,2 / 26,2 MB |
| Wyckoff-1-6 | 1:26 | 23,0 / 23,2 MB |

| Việc | Thời gian | Token |
|---|---|---|
| Đọc lời đọc 6 bài, chọn cảnh cần minh họa | 07:41:12–07:42:20 (1 phút 8 giây) | Claude ~10.000 |
| Thêm `volume`, dải nhãn vào biểu đồ | 07:42:20–07:42:46 (26 giây) | Claude ~2.000 |
| Dữ liệu nến, viết 10 cảnh, typecheck | 07:42:46–07:44:19 (1 phút 33 giây) | Claude ~14.000 |
| Chụp xem nhanh 10 cảnh, sửa nhãn đè dòng chú thích, xem bản dọc | 07:44:19–07:46:36 (2 phút 17 giây) | Claude ~40.000 (ảnh) |
| Render 6 bài ngang và dọc, chụp lưới, đưa vào tab Video (ở nền; bản ngang 1-4 lỗi một lần, render lại) | 07:46:46–08:06:33 (19 phút 47 giây) | Claude ~5.000 |
| Cập nhật skill `/dung-video` (trong lúc render) | 07:47–07:48 | Claude ~2.000 |
| Kiểm tra lưới, ghi nhật ký | 08:06:33–08:08:00 (khoảng 1,5 phút) | Claude ~6.000 |
| **Tổng** | **khoảng 27 phút** | **Gemini 0, Claude ~79.000** |

Ngữ cảnh phiên tăng từ 129.278 lên 207.113 token. Token theo từng việc được ước tính từ mức tăng đó.

#### Dựng lại 1-1: giọng đồng đều, bỏ câu hỏi cuối (03/12/2026)

Video `Wyckoff-1-1` và `Wyckoff-1-1-doc`, 1 phút 35 giây, 9 cảnh, 26,3 / 26,5 MB. Người dùng báo ba lỗi, và có thêm một yêu cầu mới:

- **Còn đọc "giáo trình".** Đã đổi thành "khóa học" ở lời đọc cảnh 4, 6, 9, ở dòng nhỏ trên tiêu đề cảnh 4 và ở tên bài trong `scenes.json`.
- **Cảnh đọc tên sự kiện (khoảng giây 20) chuyển đột ngột, giọng ngắt quãng.** Câu cảnh 2 viết lại thành "các khái niệm Wyckoff, như Selling Climax, ...". Cảnh 2 thêm 0,6 giây nghỉ trước khi chuyển cảnh.
- **Giọng lúc cao lúc trầm.** Nguyên nhân là cảnh 8 và 10 của bản cũ được đọc riêng sau, không cùng lượt với các cảnh khác. Bản mới đọc cả bài trong một lần, chọn bản gần giọng mẫu nhất trong 3 bản. Âm lượng trung bình các cảnh từ −18,8 đến −16,9 dB, cuối mỗi cảnh đều im.
- **Yêu cầu mới:** chỉ bài giải thích khái niệm kỹ thuật phức tạp mới đặt câu hỏi cuối video. Bài 1.1 giới thiệu khóa học nên bỏ hai cảnh câu hỏi và đáp án, thay bằng một cảnh kết `outroScene` mới trong `remotion/src/components/lesson/kit.tsx`. Cảnh kết gồm ý chính "Tư duy ra quyết định" và việc nhỏ: Phân tích cổ phiếu › tab Phương pháp Wyckoff › thẻ Sự kiện đã nhận diện. Quy tắc này đã ghi vào skill `/dung-video`.

| Việc | Thời gian | Token |
|---|---|---|
| Xem lời đọc, log giọng, mốc thời gian từ cảnh 2 | 08:24:04–08:24:35 (31 giây) | Claude ~5.000 |
| Sửa lời đọc, tiêu đề, nghỉ sau cảnh 2 | 08:24:35–08:24:49 (14 giây) | Claude ~3.000 |
| Đọc giọng lần 1, 10 cảnh (bỏ vì có yêu cầu bỏ câu hỏi) | 08:24:49–08:26:11 (1 phút 22 giây) | Gemini 9.084 |
| Thêm `outroScene`, thay câu hỏi bằng cảnh kết, lời đọc cảnh 9 | 08:26:11–08:27:04 (53 giây) | Claude ~8.000 |
| Đọc giọng lần 2, 9 cảnh trong một lần, đo âm lượng | 08:27:04–08:28:30 (1 phút 26 giây) | Gemini 8.245, Claude ~2.000 |
| Render ngang và dọc, chụp lưới, đưa vào tab Video | 08:28:34–08:31:52 (3 phút 18 giây) | Claude ~8.000 |
| Skill, memory, nhật ký | 08:31:52–08:34:00 (khoảng 2 phút) | Claude ~9.000 |
| **Tổng** | **khoảng 10 phút** | **Gemini 17.329, Claude ~35.000** |

Ngữ cảnh phiên tăng từ 207.113 lên 242.131 token.

#### Sửa hình và nhịp video 1-1 (03/12/2026)

Video `Wyckoff-1-1` và `Wyckoff-1-1-doc`, 1 phút 35 giây, 26,4 / 26,6 MB. Giữ nguyên giọng đọc, Gemini 0 token. Bốn mục theo yêu cầu kiểm tra:

1. **Chính tả "Phân lọai" ở cảnh 3:** không sửa. Code đã ghi đúng "Phân loại" (ký tự `ạ` U+1EA1), hình render cũng đúng. Lúc chuyển sang thẻ "Cần / Chưa đủ", cả chuỗi mờ dần nên chữ trông nhòe.
2. **Bước 8 cảnh 7 không sáng:** bước 8 vẫn sáng đúng lúc đọc "đánh giá lại" (5,11 giây trong cảnh), nhưng viền và icon màu xanh lá, nhạt hơn màu vàng của bước 6, 7 nên trông như chưa bật. Đã bỏ màu riêng, cả 3 bước giờ sáng cùng màu vàng.
3. **Vùng Distribution ở cảnh 2:** mọi mốc trên biểu đồ (SC, AR, Spring, SOS, LPS, UT, Distribution) và thẻ Tích lũy / Phân phối hiện ở 88% thời điểm lời đọc nhắc tới. UT hiện ở giây 6,6 và Distribution ở giây 6,9 của cảnh, còn trên màn hình khoảng 2 giây trước khi chuyển cảnh (trước đây khoảng 1,2 giây).
4. **Thẻ việc nhỏ ở cảnh kết:** dòng chỉ đường tách thành 3 cụm "Phân tích cổ phiếu" › "tab Phương pháp Wyckoff" › "thẻ Sự kiện đã nhận diện". Mỗi cụm mờ cho tới khi lời đọc nhắc tới thì sáng viền vàng (mốc theo các từ "Phân tích", "tab", "thẻ"). Đây là tùy chọn `path` của `outroScene` trong `kit.tsx`, bài khác dùng lại được.

| Việc | Thời gian | Token |
|---|---|---|
| Đọc code cảnh 2, 3, 7, 9, mốc từ, chụp cảnh 3 và 7 kiểm tra | 08:37:40–08:38:20 (40 giây) | Claude ~14.000 (ảnh) |
| Sửa bước 8, nhịp biểu đồ, thêm cụm đường dẫn sáng lần lượt | 08:38:20–08:39:13 (53 giây) | Claude ~6.000 |
| Chụp xem nhanh ngang và dọc | 08:39:13–08:39:54 (41 giây) | Claude ~5.000 (ảnh) |
| Render ngang và dọc, chụp lưới, đưa vào tab Video | 08:40:03–08:43:07 (3 phút 4 giây) | Claude ~4.000 |
| Ghi nhật ký | 08:43:07–08:44:30 (khoảng 1,5 phút) | Claude ~4.000 |
| **Tổng** | **khoảng 7 phút** | **Gemini 0, Claude ~33.000** |

Ngữ cảnh phiên tăng từ 242.131 lên 275.582 token.

#### Bỏ câu hỏi cuối ở 1-7 (03/12/2026)

Video `Wyckoff-1-7` và `Wyckoff-1-7-doc`, 1 phút 3 giây (trước đây 1 phút 14 giây), 9 cảnh, 17,9 / 18,0 MB.

- Bài phạm vi và lộ trình khóa học thuộc loại bài giới thiệu, nên bỏ cảnh câu hỏi và cảnh đáp án, thay bằng cảnh kết `outroScene`. Cảnh kết gồm tiêu đề "Dạy cách nghĩ", ý chính "Không phát tín hiệu mua bán" và việc nhỏ "Xem lộ trình".
- Đường dẫn trên thẻ việc nhỏ chia thành 3 cụm "Trang Khóa học" › "Phương pháp Wyckoff" › "9 chương", mỗi cụm sáng lên khi lời đọc nhắc tới.
- Lời đọc cảnh 9: "Tóm lại, khóa học dạy cách nghĩ, không phát tín hiệu mua bán. Giờ hãy mở app, vào trang Khóa học, chọn khóa Phương pháp Wyckoff, rồi xem lộ trình chín chương nhé."
- Cả bài đọc lại trong một lần, chọn bản gần giọng mẫu nhất trong 3 bản. Âm lượng trung bình các cảnh từ −17,6 đến −16,0 dB, cuối mỗi cảnh đều im. Gemini báo hết lượt trong phút (429) 9 lần, script tự chờ rồi đọc tiếp.

| Việc | Thời gian | Token |
|---|---|---|
| Xem lời đọc, cảnh cuối, code câu hỏi | 08:51:48–08:52:00 (12 giây) | Claude ~3.000 |
| Thay câu hỏi bằng cảnh kết, lời đọc cảnh 9, danh sách cảnh | 08:52:00–08:52:14 (14 giây) | Claude ~3.000 |
| Đọc giọng 9 cảnh trong một lần (3 bản, chờ 429), đo âm lượng | 08:52:14–08:57:10 (4 phút 56 giây) | Gemini 5.571 |
| Render ngang và dọc, chụp lưới, đưa vào tab Video | 08:57:17–08:59:29 (2 phút 12 giây) | Claude ~5.000 |
| Ghi nhật ký | 08:59:29–09:00:30 (khoảng 1 phút) | Claude ~2.000 |
| **Tổng** | **khoảng 9 phút** | **Gemini 5.571, Claude ~13.000** |

Ngữ cảnh phiên tăng từ 275.582 lên 288.153 token.

#### Dựng 1-4 bằng scripts/dung_video.py (03/12/2026)

Video: `remotion/out/wyckoff-1-4.mp4` (26,2 MB). Tham số khác mặc định: không.

| Việc | Bắt đầu | Thời gian | Token Gemini |
|---|---|---|---|
| Kiểm tra âm thanh | 09:16:25 | 1 giây | 0 |
| Render ngang 16:9 | 09:16:26 | 1 phút 31 giây | 0 |
| Chụp lưới khung ngang 16:9 | 09:17:57 | 2 giây | 0 |
| Đưa vào tab Video | 09:17:58 | 2 giây | 0 |
| **Tổng** | | **1 phút 35 giây** | **0** |

Token Claude không đo được trong script; người dựng bằng Claude ghi thêm nếu cần.

## API

Mọi route cần đăng nhập như mọi `/api/*`. Tiến độ luôn là của tài khoản đang đăng nhập.

| Method | Path | Trả về |
|---|---|---|
| GET | `/api/courses` | Danh sách khóa đã có tài liệu: `[{id, title, provider, kind, level, description, chapters, total_lessons, minutes, lessons: [{id, number, title, chapter, chapter_title, minutes, quiz, video}], chapter_list: [{number, title, lessons, quiz, locked}]}]`, theo lộ trình (Nhập môn, Phân tích cơ bản, rồi Wyckoff); `level` là `basic` / `advanced`, `minutes` là tổng phút đọc ước tính; `quiz` là số câu; `video` là `{duration, still}` (giây, `still` là lúc lấy khung hình đại diện) hoặc null; `locked` là chương cần gói cao hơn. Kết quả giữ trong RAM, tính lại khi tài liệu, slide, quiz hoặc video đổi. Chưa có tài liệu: mảng rỗng. Thẻ khóa Sắp ra mắt (Phân tích kỹ thuật, Quản trị rủi ro, Dòng tiền lớn) khai báo ở `web/components/course/UpcomingCourses.tsx` và `UPCOMING_COURSES` (`wyckoff/user_settings.py`) |
| GET | `/api/courses/{course_id}` | `{id, title, provider, kind, description, chapters: [{number, title, parts: [{number, title, lessons: [{id, number, title, slides, source, quiz, minutes, video}]}], quiz}], total_lessons}`; `quiz` là số câu quiz của bài hoặc số câu kiểm tra cuối chương, 0 khi chưa có. Chưa có tài liệu: `chapters` rỗng. Mã khóa không có: 404 |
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
| POST | `/api/courses/{course_id}/{lesson_id}/quiz/check`, `/api/courses/{course_id}/chapters/{number}/quiz/check` | Thân `{question, choice}` (chỉ số). Chấm một câu, không lưu lượt làm: `{chosen, answer, correct, explain, evidence}`, kiểm tra cuối chương thêm `lesson`. Chỉ số sai: 422 |
| GET, PUT | `/api/account/course-waitlist` | Khóa sắp ra mắt đã bật nhận thông báo `{courses}`; PUT `{course, on}`. Mã không có: 404 |
| GET | `/api/courses/{course_id}/{lesson_id}/video.mp4` | Video bài giảng, hỗ trợ `Range` để tua. Bật R2 và bài đã tải lên: 302 tới URL có chữ ký trên R2 ([mục trên](#video-trên-r2)). Chưa dựng hoặc lỗi thời so với slide: 404 |
| GET | `/api/courses/{course_id}/{lesson_id}/video.vtt` | Phụ đề của video. Chưa dựng hoặc lỗi thời: 404 |
| GET | `/api/courses/{course_id}/{lesson_id}` | `{id, number, title, course, chapter, part, siblings, slides, source, markdown, quiz, video, prev, next}`; `source` là `llm` hoặc `template`; `chapter` là `{number, title, quiz, last}` (`quiz`: số câu kiểm tra cuối chương, `last`: bài cuối chương); `video` là `{duration, voice, slides: [giây bắt đầu từng slide]}` hoặc null; video theo cảnh (khóa Nhập môn) thêm `scenes: [tên từng cảnh]` và `slides` là giây bắt đầu từng cảnh. Mã khóa hoặc mã bài không có: 404 |

## Cấu hình

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `WYCKOFF_COURSE_DIR` | `docs/wyckoff` | Thư mục tài liệu `chapter-NN-*.md` |
| `WYCKOFF_COURSE_SLIDES_DIR` | `data/course` | Thư mục file slide đã sinh, `quiz/`, `video/` và `exercises.json` |
| `WYCKOFF_FUNDAMENTAL_DIR` | `docs/fundamental` | Tài liệu khóa Phân tích cơ bản doanh nghiệp |
| `WYCKOFF_R2_ACCOUNT_ID`, `WYCKOFF_R2_BUCKET` | trống | Tài khoản Cloudflare và bucket chứa mp4 ([Video trên R2](#video-trên-r2)); không bí mật |
| `WYCKOFF_R2_ACCESS_KEY_ID`, `WYCKOFF_R2_SECRET_ACCESS_KEY` | trống | Token R2. Trên Azure nằm trong Key Vault (token chỉ đọc); máy cá nhân dùng token đọc ghi để tải lên. Thiếu một trong bốn biến thì trả mp4 từ đĩa |
| `WYCKOFF_R2_PREFIX` | `course` | Thư mục gốc trên bucket, chỉ `upload_course_video.py` dùng (key ghi sẵn trong `r2.json`) |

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

### Tham số dựng video

> Từ 15/12/2026 phần dựng video Remotion chuyển sang repo [paper2pro-studio](https://github.com/trungvdn/paper2pro-studio). Đường dẫn `remotion/...` và các script `dung_video.py`, `nhap_mon_video.py` nhắc dưới đây tính trong repo đó (bỏ tiền tố `remotion/`, script ở `pipeline/`).

Video cảnh Remotion của mọi khóa (Nhập môn, Phân tích cơ bản, Phương pháp Wyckoff) dựng bằng một lệnh, mặc định trong `config/video.yaml` giữ đúng cách dựng hiện tại; ghi đè từng lần chạy bằng tham số (người dùng duyệt 03/12/2026):

```bash
python scripts/dung_video.py wyckoff 1-4 --dry-run          # kế hoạch, ước tính token Gemini, không chạy
python scripts/dung_video.py wyckoff chuong-2               # dựng cả chương theo mặc định
python scripts/dung_video.py wyckoff 1-4 --giong Puck --phong-cach sang --doc --nhat-ky
```

| Tham số (config / dòng lệnh) | Mặc định | Giá trị |
|---|---|---|
| `giong.ten` / `--giong` | Zephyr | Giọng Gemini TTS |
| `giong.toc_do` / `--toc-do` | 1,0 | Tốc độ đọc |
| `giong.giong_mau` / `--giong-mau` | `remotion/scripts/wyckoff/giong-mau.mp3` | Chọn bản đọc gần giọng mẫu nhất; chuỗi rỗng để không so |
| `giong.so_ban` / `--so-ban` | 3 | Số bản đọc cả bài để chọn |
| `giong.phat_am` / `--phat-am` | `remotion/scripts/wyckoff/phat-am.txt` | Bảng phát âm thuật ngữ |
| `giong.doc_lai` / `--doc-lai-giong` | `khi-doi-loi` | Chỉ đọc lại khi lời đọc, giọng hoặc bảng phát âm đổi (mã băm ở `voice.json` cạnh âm thanh); `luon`; `khong` |
| `phong_cach.ten` / `--phong-cach` | `toi-luoi` | `toi-luoi` nền tối lưới chấm; `sang` nền sáng; `toi-gian` nền tối trơn, không vùng sáng, phụ đề cả câu |
| `phong_cach.phu_de` / `--phu-de` | `mac-dinh` | Theo phong cách, hoặc `chay-theo-tu`, `ca-cau`, `tat` |
| `phong_cach.logo` / `--logo` | `theo-bai` | `bat`, `tat` |
| `phong_cach.minh_hoa` / `--minh-hoa` | `tu-dong` | `tat`: bỏ nửa minh họa, nội dung chiếm cả vùng |
| `xuat.ngang` / `--ngang`, `--khong-ngang` | bật | Bản 16:9 |
| `xuat.doc` / `--doc`, `--khong-doc` | tắt | Thêm bản dọc 9:16 |
| `xuat.xuat_web` / `--xuat-web`, `--khong-xuat-web` | bật | Đưa bản ngang vào tab Video |
| `cau_hoi_cuoi` / `--cau-hoi-cuoi` | `tu-dong` | Chỉ bài khái niệm kỹ thuật phức tạp có câu hỏi; `co` hoặc `khong` thì script kiểm tra kịch bản khớp, không tự sửa |
| `kiem_tra` / `--kiem-tra`, `--khong-kiem-tra` | bật | Âm lượng các cảnh lệch quá 3 dB, cuối cảnh còn tiếng; lưới khung cuối các cảnh ở `output/video-check/` |
| `nhat_ky` / `--nhat-ky` | tắt | Ghi thời gian, token Gemini từng bước vào mục này (trước mục API) |

- Phong cách truyền vào Remotion bằng `--props` (`phongCach`, `phuDe`, `logo`, `minhHoa`), đọc ở `remotion/src/theme.ts` (`COLORS`, `STYLE`); không truyền thì như cũ.
- Bản thử phong cách khác mà không đưa lên web (`--khong-xuat-web`) ghi file riêng `out/<khóa>-<bài>[-doc]-<phong cách>.mp4`, không đè bản chính.
- Đổi giọng thì âm thanh của bài bị thay bằng giọng mới; chạy lại với mặc định thì script tự đọc lại giọng mặc định.
- Thử 03/12/2026: bài 1-4 mặc định ra video như trước (1 phút 35 giây cả chuỗi, Gemini 0); 1-4 `--phong-cach sang --doc --khong-xuat-web` 3 phút cho hai khổ.

### Video khóa Nhập môn

> Từ 15/12/2026 phần dựng video Remotion chuyển sang repo [paper2pro-studio](https://github.com/trungvdn/paper2pro-studio). Đường dẫn `remotion/...` và các script `dung_video.py`, `nhap_mon_video.py` nhắc dưới đây tính trong repo đó (bỏ tiền tố `remotion/`, script ở `pipeline/`).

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

Manifest loại `"kind": "scenes"` liệt kê tên và giây bắt đầu từng cảnh; không gắn với slide nên bài dùng slide theo mẫu vẫn có tab Video, và danh sách dưới video là các cảnh (`video.scenes` của `/api/courses/{course_id}/{lesson_id}`). Bài khóa Wyckoff dùng slide theo mẫu vẫn chỉ nhận video theo cảnh; bài có slide AI soạn nhận video dựng từ slide khớp mã băm hoặc video theo cảnh (bài 1-1, [mục trên](#video)). Video theo cảnh đã in phụ đề karaoke vào hình nên trang bài học không gắn track phụ đề `.vtt` (file `.vtt` vẫn ghi để dùng sau).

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
