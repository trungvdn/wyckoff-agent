# Khóa học Wyckoff

Cập nhật: 11/11/2026. Roadmap #37.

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

Heading nằm trong khối ` ``` ` không được tính. Tên chương lấy từ `chapter_title` trong frontmatter, rồi heading `# Chương 1 – Tên` đầu file, cuối cùng là `CHAPTER_TITLES`.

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

Ngày 11/11/2026: 17 bài có slide AI soạn (cả chương 1: `1-1` đến `1-12`; chương 2 Part I: `2-p1`, `2-1` đến `2-4`), 202 bài dùng slide theo mẫu. Mười bảy bài này do Claude soạn trong phiên làm việc Claude Code, không gọi API. Sửa nội dung một bài thì chạy `python scripts/build_course.py --check`: slide không còn khớp bài (trích dẫn, con số) sẽ bị báo sai và bài quay về slide theo mẫu.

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
- `/khoa-hoc/<mã khóa>`: tên và mô tả khóa, số chương, số bài, số bài đã học; nút Bắt đầu hoặc Học tiếp; thẻ từng chương có thanh tiến độ; danh sách bài theo Part, Part đang học tự mở. Mỗi bài ghi số slide và nguồn slide.
- `/khoa-hoc/<mã khóa>/<mã bài>`: tab Slide và tab Bài đọc. Slide đổi bằng nút hoặc phím ←, →, PageUp, PageDown, Home, End; dưới slide là lời giảng. Cột trái (màn rộng hơn 1080px) liệt kê các bài cùng Part; cuối trang có bài trước, bài sau.
- Ba trang khóa học không có ô nhập mã cổ phiếu và pill trạng thái ở đầu trang (`Header` trả `null`); vị trí hiện bằng dòng "Khóa học / ..." trong trang.
- Tiến độ lưu ở `localStorage` của trình duyệt, riêng từng khóa (khóa `wyckoff.course.<mã khóa>.v1`): xem tới slide cuối thì bài tính là đã học. Tiến độ không đồng bộ giữa các máy; theo dõi ở server thuộc #45.
- Chưa có tài liệu trên máy chủ thì trang báo "Chưa có tài liệu khóa học".

## API

Cả ba route cần đăng nhập như mọi `/api/*`.

| Method | Path | Trả về |
|---|---|---|
| GET | `/api/courses` | Danh sách khóa đã có tài liệu: `[{id, title, provider, kind, description, chapters, total_lessons, lesson_ids}]`. Chưa có tài liệu: mảng rỗng |
| GET | `/api/courses/{course_id}` | `{id, title, provider, kind, description, chapters: [{number, title, parts: [{number, title, lessons: [{id, number, title, slides, source}]}]}], total_lessons}`. Chưa có tài liệu: `chapters` rỗng. Mã khóa không có: 404 |
| GET | `/api/courses/{course_id}/{lesson_id}` | `{id, number, title, course, chapter, part, siblings, slides, source, markdown, prev, next}`; `source` là `llm` hoặc `template`. Mã khóa hoặc mã bài không có: 404 |

## Cấu hình

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `WYCKOFF_COURSE_DIR` | `docs/wyckoff` | Thư mục tài liệu `chapter-NN-*.md` |
| `WYCKOFF_COURSE_SLIDES_DIR` | `data/course` | Thư mục file slide đã sinh |

Bản Docker chưa mount hai thư mục này ([deploy.md](deploy.md#giới-hạn)).

## Chưa làm

- Slide AI soạn cho 202 bài còn lại.
- Video dạy học từ slide và lời giảng.
- Bài tập, quiz, tiến độ ở server, bấm nhãn sự kiện trên dashboard mở đúng bài (#45).
- Phân quyền theo gói đăng ký (#36).
