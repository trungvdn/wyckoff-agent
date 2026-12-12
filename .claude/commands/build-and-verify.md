---
description: Code tính năng hoặc cải tiến UI, rồi tự kiểm bằng Playwright và subagent ui-ux-reviewer, lặp tối đa 3 vòng đến PASS
argument-hint: <yêu cầu tính năng hoặc đường dẫn trang, ví dụ /dau-tu-gia-lap hoặc "thêm tab Lịch sử"> 
---

# /build-and-verify

Yêu cầu của người dùng: **$ARGUMENTS**

Thực hiện vòng lặp Closed-Loop Visual Verification sau, **tối đa 3 vòng**. Mỗi vòng gồm Bước 2 và Bước 3; Bước 4 quyết định có lặp tiếp hay không. Chỉ báo cáo cho người dùng khi đã PASS hoặc đã hết 3 vòng.

Quy tắc chung áp dụng cho mọi bước:
- Tuân theo `CLAUDE.md`: số kiểu Việt Nam, màu chỉ lấy từ token trong `web/app/globals.css`, số tài chính có `tabular-nums`, đủ ba trạng thái Loading / Empty / Error.
- Không chạy `python scripts/check.py` (đang tắt theo `CLAUDE.md`). Sau mỗi lần sửa `web/`, chạy `cd web && npm run typecheck && npm run lint`.
- Không commit, không push, không tạo PR trong lệnh này.
- Không hard-code thông tin đăng nhập vào file. Nếu trang yêu cầu đăng nhập, lấy tài khoản test từ helper trong `tests_ui/` (đọc file để biết cách), không tự tạo tài khoản thật.
- Ảnh chụp lưu vào `output/ui-verify/` (thư mục này nằm trong `.gitignore`). Tạo thư mục trước khi chụp.

## Bước 1: Code tính năng hoặc cải tiến UI

1. Phân tích `$ARGUMENTS`. Nếu là đường dẫn (bắt đầu bằng `/`), xác định trang tương ứng trong `web/app/` và các component trong `web/components/` mà trang đó dùng. Nếu là yêu cầu tính năng, tìm trang và component liên quan bằng `Grep` và `Glob`.
2. Nếu thay đổi chạm đến tính năng mới trong `docs/roadmap.md`, dừng và hỏi người dùng duyệt kế hoạch trước khi code (đúng quy ước dự án). Chỉ đi tiếp khi tính năng đã có trong roadmap hoặc là cải tiến giao diện nhỏ.
3. Sửa code. Giữ phạm vi nhỏ, không đổi logic nghiệp vụ hay công thức tính trong `wyckoff/` (engine tính, LLM chỉ diễn giải).
4. Chạy typecheck và lint của `web/`. Nếu lỗi, sửa rồi chạy lại trước khi sang Bước 2.

Ở các vòng sau (khi quay lại từ Bước 4), Bước 1 chỉ là sửa đúng các lỗi `ui-ux-reviewer` đã nêu, không sửa thêm.

## Bước 2: Chạy server, click thử, chụp ảnh và đọc console

1. **Đảm bảo môi trường chạy.**
   - API: kiểm tra `http://127.0.0.1:8000/api/docs` có trả lời không. Nếu chưa, chạy `python serve.py --no-llm` ở nền (`run_in_background`) trong thư mục gốc repo. Với mã DEMO, không cần Postgres bên ngoài thì API vẫn chạy được; nếu lỗi kết nối database, báo lại và dừng vòng này.
   - Web: kiểm tra `http://localhost:3000`. Nếu chưa chạy, chạy `npm run dev` trong thư mục `web/` ở nền. Không chạy dev server bằng Bash theo cách chặn; dùng `run_in_background`.
   - Chờ server sẵn sàng bằng cách gọi thử URL, không dùng `sleep` dài.

2. **Mở trang bằng Playwright MCP.**
   - Nếu các tool `mcp__playwright__*` chưa nạp, dùng `ToolSearch` với `select:mcp__playwright__browser_navigate,mcp__playwright__browser_snapshot,mcp__playwright__browser_click,mcp__playwright__browser_take_screenshot,mcp__playwright__browser_resize,mcp__playwright__browser_console_messages,mcp__playwright__browser_tabs,mcp__playwright__browser_wait_for` (một lần duy nhất).
   - `browser_navigate` tới `http://localhost:3000<đường-dẫn>`. Nếu bị chuyển về `/dang-nhap`, đăng nhập bằng tài khoản test rồi mở lại trang.

3. **Click thử tất cả tương tác chính.** Dùng `browser_snapshot` để lấy danh sách phần tử, rồi lần lượt:
   - Chuyển qua từng tab (ví dụ tab Đặt lệnh, Sổ lệnh, Tài sản, Lịch sử, Thực hành, Thông tin).
   - Mở từng modal, drawer, menu, dropdown.
   - Bấm thử các nút chính, kể cả đáp án, nút chọn, nút xác nhận. Với nút gửi, gửi, xóa, đặt lệnh thật: **không bấm**; chỉ bấm khi nút là điều hướng hoặc mở form, và ghi lại trong báo cáo các nút đã bỏ qua vì tác động thật.
   - Sau mỗi thao tác, ghi lại trạng thái đã đổi hay chưa. Nút bấm mà không đổi gì là lỗi tương tác.

4. **Chụp ảnh ở hai kích thước** cho từng trạng thái quan trọng (mỗi tab, mỗi modal):
   - Desktop: `browser_resize` 1440x900, chụp `output/ui-verify/<slug>-<trạng-thái>-desktop.png`.
   - Mobile: `browser_resize` 390x844, chụp `output/ui-verify/<slug>-<trạng-thái>-mobile.png`.
   - Trả `browser_resize` về một kích thước khác sau khi xong để tránh lệch cho lần sau.
   - `<slug>` là đường dẫn trang viết thường, nối bằng `-`, bỏ dấu `/`.

5. **Đọc console.** Gọi `browser_console_messages` sau khi tải trang và sau mỗi tương tác. Ghi lại mọi lỗi và cảnh báo, đặc biệt `Hydration failed`, `Text content does not match`, lỗi uncaught, lỗi React key, và các request `/api/*` trả 4xx hoặc 5xx. Lưu nội dung này để đưa cho subagent.

## Bước 3: Gọi subagent ui-ux-reviewer

Dùng Agent tool với `subagent_type: "ui-ux-reviewer"`, ở chế độ ảnh chụp (mục 0a của agent). Trong prompt, đưa đủ:
- Yêu cầu gốc (`$ARGUMENTS`) và phần code đã thay đổi trong vòng này (danh sách file).
- Danh sách đầy đủ đường dẫn ảnh Desktop và Mobile, kèm mô tả trạng thái mỗi ảnh.
- Nội dung console đã ghi ở Bước 2.
- Các tương tác đã thử và kết quả.
- Yêu cầu: duyệt theo đầy đủ quy tắc của agent (định dạng số, token màu, AI slop, layout, tương tác), trả về danh sách lỗi theo khuôn có mức lỗi và `file:dòng`, kết thúc bằng dòng `KẾT LUẬN: PASS` hoặc `KẾT LUẬN: FAIL`.

Không tự đánh giá thay subagent. Kết quả của subagent là căn cứ duy nhất để quyết định PASS.

## Bước 4: Quyết định lặp hay kết thúc

- **Nếu `KẾT LUẬN: PASS`:** sang phần báo cáo cuối.
- **Nếu `KẾT LUẬN: FAIL` và chưa hết 3 vòng:**
  1. Đọc từng lỗi trong báo cáo, mở đúng file `file:dòng` mà subagent nêu. Nếu lỗi không có vị trí, tự tìm bằng `Grep`.
  2. Sửa code để khắc phục từng lỗi BLOCK và MAJOR. Với lỗi MINOR, sửa nếu sửa nhanh và an toàn; nếu không, ghi lại là chưa sửa.
  3. Nếu subagent nghi ngờ mà bạn thấy lỗi không có thật (ví dụ đọc sai ảnh), ghi rõ lý do và không sửa.
  4. Chạy lại typecheck và lint, rồi quay về **Bước 2** cho vòng tiếp theo. Chụp lại toàn bộ ảnh, không dùng ảnh cũ.
- **Nếu đã hết 3 vòng mà vẫn FAIL:** dừng, không sửa thêm, và báo cáo các lỗi còn lại cho người dùng.

Trong mọi vòng, ghi số vòng hiện tại vào danh sách công việc để người dùng theo dõi.

## Báo cáo cuối cho người dùng

Gửi một báo cáo ngắn gồm:

1. **Kết quả:** PASS hoặc FAIL, sau bao nhiêu vòng.
2. **Đã thay đổi:** danh sách file và tóm tắt thay đổi chính.
3. **Đã kiểm:** trang, tab, modal, nút đã click; hai kích thước đã chụp; danh sách ảnh trong `output/ui-verify/` (ghi đường dẫn đầy đủ dạng link markdown).
4. **Console:** số lỗi và cảnh báo còn lại sau vòng cuối, hoặc "sạch" nếu không có.
5. **Lỗi còn lại:** từng lỗi của `ui-ux-reviewer` chưa được sửa, kèm lý do (MINOR bỏ qua, nghi ngờ, hết vòng, ngoài phạm vi).
6. **Chưa kiểm:** các nút đã bỏ qua vì tác động thật, và mọi thứ không chạy được (ví dụ server API không lên).

Không nói là đã PASS nếu `ui-ux-reviewer` chưa kết luận PASS. Không nói là đã kiểm nếu chưa chụp ảnh.
