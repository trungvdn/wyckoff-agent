# Hiệu ứng âm thanh video "Nhà đầu tư mới"

Âm thanh tự tổng hợp bằng `sfx.py` (không dùng file có bản quyền), ghi vào `public/mxh/nguoi-moi/sfx/` (không commit,
chạy lại script để tạo). Mốc hình bám theo từ trong lời đọc (`useCue`), âm thanh đi cùng hành động trên hình.

Nguyên tắc: tiếng giấy, bút chỉ dùng khi trên hình có tay thao tác trên giấy (tô dạ quang, gạch, khoanh, kẻ, vẽ mũi tên,
lật trang, vuốt giấy). Hình không có tay (biểu đồ đổ xuống, thẻ xuất hiện) thì dùng âm khác hoặc để im.

| Cảnh | Hành động | File |
|---|---|---|
| 1 Hook | Đường giá đổ xuống | `giam-gia.wav` (âm trầm trượt) |
| 1 Hook | Mộc đỏ "−30% TÀI KHOẢN" đập xuống ở giây 2 | `cop.wav` |
| 1, 2, 3, 4, 5, 6, 7 | Tô dạ quang chữ | `da-quang.wav` |
| 2 Thiếu 3 thứ | Dấu tích "Tiền ✓ Cố gắng ✓" | `tich.wav` |
| 2 Thiếu 3 thứ | Từng tờ giấy nhớ (nốt cao dần) | `buoc-1/2/3.wav` |
| 2 Thiếu 3 thứ | Gạch triệu chứng, vẽ dấu X (nét bút mềm) | `gach.wav`, `danh-x.wav` |
| 3 Học phí | Hóa đơn in ra (cắt theo lúc in) | `may-in.wav` |
| 3 Học phí | Mộc "ĐÃ TRẢ" | `cop.wav` |
| 4 Ba bước | Từng bước (nốt cao dần) | `buoc-1/2/3.wav` |
| 4 Ba bước | Vẽ mũi tên, cờ | `but-chi.wav` (cắt theo độ dài nét) |
| 5 Vì sao hiệu quả | Kẻ bảng | `ke-thuoc.wav` |
| 5 Vì sao hiệu quả | Từng hàng lý do (nốt cao dần), khoanh ô tiền ảo | `buoc-1/2/3.wav`, `khoanh.wav` |
| 6 Paper2Pro | Lật thẻ phác thảo sang ảnh giao diện thật | `lat-the.wav` |
| 7 Outro | Vuốt phẳng tờ giấy nhàu | `vuot-giay.wav` |
| 7 Outro | Mộc xanh ngọc logo, ngay trước khi nói "Đăng ký" | `cop-xanh.wav` |
| 7 Outro | Con trỏ bấm nút Đăng ký | `ting.wav` |
| Giữa hai cảnh | Lật trang sổ | `lat-trang.wav` |
