"""Đầu tư giả lập (roadmap #85, docs/paper-trading.md): tài khoản tiền ảo, lệnh khớp theo giá khớp thật.

- `settings`: cấu hình `config/paper.yaml` (vốn, phí, thuế, thanh khoản, T+2).
- `calendar`: ngày giao dịch, giờ phiên từng sàn, phiên áp dụng của lệnh, mốc T+2.
- `rules`: kiểm tra lệnh trước khi nhận (lô, bước giá, trần sàn, sức mua), tiền phong tỏa, phí, thuế.
- `matching`: khớp lệnh sau phiên theo nến 1 phút, chỉ xét nến từ lúc đặt lệnh.

Các module này là hàm thuần, không đọc database hay gọi mạng.
"""
