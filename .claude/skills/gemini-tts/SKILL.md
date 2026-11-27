---
name: gemini-tts
description: Biên tập kịch bản chứng khoán lôi cuốn và chuyển văn bản tiếng Việt thành giọng nói bằng Google Gemini TTS (giọng Achernar). Dùng khi người dùng muốn tạo voiceover, lồng tiếng video chứng khoán, hoặc đọc giải thích khái niệm tài chính.
---

# Quy trình tạo Voiceover Chứng khoán Thu hút

Khi người dùng yêu cầu tạo âm thanh giải thích khái niệm chứng khoán hoặc đọc kịch bản:

## Bước 1: Biên tập kịch bản chống khô khan (Nếu người dùng chỉ đưa khái niệm thô)
Biến lý thuyết sách giáo khoa thành lời kể chuyện 1-1 giữ chân người xem:
- **Mở đầu bằng Hook (3 giây đầu):** Đặt câu hỏi nghịch lý hoặc tình huống thực tế đánh vào tâm lý nhà đầu tư (tuyệt đối không mở đầu kiểu *"Hôm nay chúng ta tìm hiểu về..."*).
- **Ẩn dụ đời thường:** Giải thích thuật ngữ qua ví dụ gần gũi (quán cà phê, đi chợ, chia bánh...).
- **Nhịp điệu ngắt nghỉ:** Viết câu ngắn dưới 20 từ. Dùng dấu ba chấm (`...`) trước các ý bất ngờ và dấu gạch ngang (`—`) để tạo điểm nhấn cảm xúc cho giọng AI.

## Bước 2: Chuẩn hóa phát âm thuật ngữ
Trước khi truyền vào `--text`, tự động chuyển đổi các ký hiệu để AI đọc mượt:
- `P/E` -> `P trên E`, `P/B` -> `P trên B`, `EPS` -> `E P S`, `ROE` -> `R O E`, `ROA` -> `R O A`.
- `VN30` -> `VN ba mươi`, `%` -> `phần trăm`.
- Giữ nguyên `VN-Index`, `HOSE`, `HNX`, `UPCoM`.

## Bước 3: Gọi lệnh xuất file âm thanh
Chạy lệnh qua công cụ Bash:
```bash
python ~/.claude/skills/gemini-tts/tts.py --text "<KỊCH_BẢN_ĐÃ_CHUẨN_HÓA>" --out "<ĐƯỜNG_DẪN_FILE.wav>" --mode short
```
- Dùng `--mode short` cho video ngắn (TikTok, Reels, Shorts) và `--mode deep` cho video phân tích dài (YouTube).
- Mặc định dùng giọng `Achernar` (nữ cố vấn sắc sảo, truyền cảm).
