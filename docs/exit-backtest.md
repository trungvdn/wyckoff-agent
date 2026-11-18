# Kiểm thử quy tắc bán (#14)

Câu hỏi: nếu mua tại một điểm vào rồi bán ngay khi một quy tắc bán đạt, kết quả hơn hay kém giữ tiếp tới cùng mốc thời gian? Chỉ mô tả thống kê trên dữ liệu lịch sử, không phải khuyến nghị: quyết định bán thuộc về người dùng (mục Nguyên tắc của [roadmap](roadmap.md)).

Chạy ngày 18/11/2026 trên 311 mã trong `output/h8/cache`, tín hiệu từ 01/01/2018:

```bash
python scripts/exit_eval.py --cache-dir output/h8/cache --workers 12   # khoảng 15 phút, ghi vào output/exit14/
```

Ra ba file: `trades.csv` (từng lượt), `summary.csv` (mọi nhóm, kèm hai giai đoạn 2018–2022 và 2023–nay), `report.md` (bảng đầy đủ).

## Cách đo

- **Điểm vào:** mọi sự kiện đã xác nhận của engine (`Config()` mặc định, theo `confirmed_idx`). Mua ở giá mở cửa phiên kế tiếp, giá vốn là giá đó. 14.555 điểm vào ở khung 60 phiên, 14.117 ở khung 120 phiên.
- **Nhánh giữ:** giữ tới đóng cửa phiên thứ 60 hoặc 120 kể từ ngày mua.
- **Nhánh bán theo quy tắc:** quy tắc đạt ở đóng cửa phiên `j` thì bán ở giá mở cửa phiên `j + 1`; không đạt thì giữ tới hết khung như nhánh giữ. Sau khi bán không đầu tư lại và không tính lãi tiền gửi.
- **Chi phí:** 0,3% khứ hồi (`backtest.cost_pct`) trừ cho cả hai nhánh.
- **Chấm quy tắc:** đúng hàm `portfolio.evaluate_rule` của trang Danh mục, mỗi phiên chỉ đưa vào nến tới phiên đó (tối đa 260 phiên trước ngày mua). Test `test_quy_tac_chi_dung_du_lieu_toi_phien_dang_xet` kiểm tra đổi nến về sau không làm đổi phiên đạt.
- **Bộ quy tắc** (cố định trước khi chạy, `EXIT_RULES` trong `wyckoff/backtest/exits.py`): lỗ quá 5, 8, 10%; lãi đạt 10, 20%; giảm 7, 10, 15% từ đỉnh; đóng cửa dưới SMA50, SMA200, EMA ngắn, EMA dài; phiên giảm có khối lượng từ 2 lần; phiên khối lượng lớn nhất từ lúc mua là phiên giảm; đóng cửa dưới đáy phiên giảm có khối lượng lớn nhất; khoảng trống kiệt sức sau đợt tăng từ 20%.
- **Chưa đo:** quy tắc theo cấu trúc Wyckoff (mức vô hiệu, hỗ trợ range, Distribution, Markdown) vì lớp đánh giá lại dùng dữ liệu về sau; quy tắc RS yếu, nắm giữ đủ N phiên, lãi dưới X%, mức giá tự nhập.
- **Đối chứng:** cùng số điểm vào chọn ngẫu nhiên trên dữ liệu thật, và trên ba bản placebo chuẩn (`wyckoff/backtest/placebo.py`).
- **Khoảng tin cậy** 90% của chênh lệch trung bình lấy bằng bootstrap từng lượt. Các điểm vào gần nhau chồng lấn nên khoảng này hẹp hơn thực tế.

## Kết quả

Số liệu theo %, đã trừ chi phí. "Chênh" là lợi suất trung bình của nhánh bán trừ nhánh giữ.

**Khung 60 phiên, mọi sự kiện.** Giữ: trung bình 4,3%, trung vị 0,5%, mức sụt tối đa trung bình −11,4%.

| Quy tắc | Đã bán | Chênh | Sụt tối đa sau khi bán | Bán hơn giữ |
|---|---|---|---|---|
| Lỗ quá 5% | 64,4% | −2,0 | −5,6 | 47% |
| Lỗ quá 10% | 43,6% | −1,4 | −7,9 | 44% |
| Lãi đạt 10% | 50,3% | −2,6 | −10,1 | 47% |
| Giảm 10% từ đỉnh | 72,9% | −2,6 | −6,5 | 46% |
| Dưới SMA50 | 91,4% | −2,9 | −4,0 | 48% |
| Dưới SMA200 | 70,0% | −2,3 | −5,1 | 47% |
| Dưới EMA ngắn | 100,0% | −4,4 | −2,6 | 47% |
| Phiên giảm khối lượng ≥ 2 lần | 78,0% | −2,8 | −7,0 | 46% |
| Khoảng trống kiệt sức | 7,4% | −0,4 | −11,2 | 47% |

**Khung 120 phiên, mọi sự kiện.** Giữ: trung bình 9,1%, trung vị 1,6%, sụt tối đa −15,2%. Cả 16 quy tắc có chênh âm, từ −1,0 (khoảng trống kiệt sức) đến −9,1 (EMA ngắn); sụt tối đa sau khi bán từ −2,6 đến −14,7.

Đọc kết quả:

1. **Không quy tắc nào cho lợi suất trung bình cao hơn giữ tiếp**, ở cả hai khung. Theo giai đoạn (khung 60), chênh âm ở 15 quy tắc trong cả 2018–2022 và 2023–nay; chỉ "khoảng trống kiệt sức" gần 0 (−0,8 và +0,1). Khoảng tin cậy 90% của chênh lệch trên toàn mẫu đều nằm dưới 0.
2. **Quy tắc giảm mức sụt tối đa**, càng nhạy càng giảm nhiều (đóng cửa dưới EMA: −11,4 xuống −2,6; lỗ quá 10%: xuống −7,9), và cái giá là lợi suất trung bình thấp hơn. Quy tắc ít khi đạt (khoảng trống kiệt sức) thì chênh gần 0 và sụt gần như không đổi.
3. **Ở điểm vào là sự kiện, trong các lượt bị bán chỉ 42–48% bán có lợi hơn giữ**, tức chưa tới nửa số lượt.
4. **Quy tắc chốt lãi** làm trung vị cao hơn hẳn giữ (lãi đạt 10%: 6,3% so với 0,5%) nhưng trung bình thấp hơn: chốt sớm các lượt tăng và bỏ lỡ phần tăng tiếp của vài lượt tăng mạnh.
5. **Điểm vào ngẫu nhiên và placebo cho kết quả cùng chiều và cùng cỡ** (ví dụ khung 60, lỗ quá 5%: −2,0 với sự kiện, −1,6 ngẫu nhiên thật, −1,7 đến −1,9 placebo; khung 120: −4,7, −4,2, −4,4 đến −4,7). Vậy phần lớn chênh lệch là do rời thị trường sớm trong khi giá trung bình tăng (nhánh bán không có lãi khi đứng ngoài), không riêng gì điểm vào là tín hiệu Wyckoff. Với một số quy tắc, chênh ở điểm vào sự kiện còn âm hơn ngẫu nhiên thật (khung 60: lãi đạt 10% −2,6 so với −2,0; dưới SMA50 −2,9 so với −2,6).
6. **Theo loại sự kiện** (bảng cuối `report.md`): Spring và Test ít bị ảnh hưởng nhất (chênh −0,2 đến −2,2 ở khung 60), AR, PS, SC bị ảnh hưởng nhiều nhất (đến −7,1). Spring (shakeout) và Test ra số giống hệt nhau vì cùng 970 điểm vào (cùng phiên xác nhận).

## Giới hạn

- **Thiên lệch sống sót:** cache gồm các mã đang niêm yết, nên lợi suất giữ trung bình (4,3% trong 60 phiên) có thể cao hơn thực tế. Chênh lệch bán so với giữ có thể bị lệch theo.
- **Đứng ngoài thị trường không sinh lãi:** nhánh bán không đầu tư lại tiền sau khi bán, nên bất lợi so với nhánh giữ khi giá có xu hướng tăng.
- **Giá thực hiện:** bán ở giá mở cửa phiên kế tiếp, không xét giá sàn, thanh khoản, T+2 hay khoảng trống giá lớn.
- **Điểm vào chồng lấn:** nhiều sự kiện cùng mã và gần ngày nhau, nên số điểm vào không phải số mẫu độc lập.
- **Giai đoạn:** 2018–2022 giữ trung bình 5,5%, 2023–nay 2,8% (khung 60); chênh âm ở cả hai nhưng nhỏ hơn trong 2023–nay.
- Ngưỡng quy tắc là các giá trị thường gặp, chưa tối ưu hóa; kết quả không nói quy tắc nào "tốt nhất".

## Mã nguồn

- `wyckoff/backtest/exits.py`: bộ quy tắc, `first_exit`, `simulate`, `trade_rows`, `summarize`.
- `scripts/exit_eval.py`: chạy trên cache, ghi báo cáo.
- `tests/test_exit_backtest.py`: tính lợi suất, ngưỡng quy tắc, không nhìn trước, khung ngắn và dài, chạy trên file cache tổng hợp.
