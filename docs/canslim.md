# CANSLIM (#115)

Yêu cầu ngày 30/12/2026. **Trạng thái: kế hoạch chờ duyệt, chưa có code.** Kế hoạch triển khai theo mockup V12 và checklist tiến độ: [canslim-ui-plan.md](canslim-ui-plan.md); chỗ hai file khác nhau thì theo file đó.

Thêm CANSLIM của William J. O'Neil (*How to Make Money in Stocks*, bản tiếng Việt *Làm giàu từ chứng khoán*) thành một phương pháp đọc cổ phiếu độc lập, song song với Wyckoff. Pha, sự kiện, giai đoạn, backtest và `engine_id` của Wyckoff không đổi; tên `wyckoff/`, `WYCKOFF_*` giữ nguyên.

## Hiện trạng dữ liệu

Đo ngày 30/12/2026 trên máy phát triển (`cache/` và Postgres, chỉ đọc). Chưa kiểm tra database trên VM.

| Chữ | Đã có | Còn thiếu |
|---|---|---|
| C, A | Bảng `financial_items`, `scripts/sync_financials.py`, `financial_view` | **Database trên máy này chưa có báo cáo của mã nào**, `.env` chưa có `FHSC_API_KEY`. `eps_ttm` trong `cache/fundamentals.csv` trống ở cả 412 mã. Trang hiện chỉ dựng hình cho doanh nghiệp thường, chưa có ngân hàng, chứng khoán, bảo hiểm. Nguồn không trả ngày công bố |
| N | Nến ngày, `high52_pct` của lượt quét | Sản phẩm mới, ban lãnh đạo mới: không có nguồn |
| S | Nến ngày | Số cổ phiếu tự do chuyển nhượng: không có nguồn |
| L | 408 cổ phiếu có từ 50 phiên, 404 mã đủ 12 tháng; RS 20, 60 phiên so với VN-Index | Xếp hạng RS trong toàn bộ mã |
| I | Khối ngoại theo phiên (#11) | Database trên máy này mới có 12 phiên (10–25/12/2026); nguồn chỉ có từ 08/04/2026. Sở hữu tổ chức, tự doanh: không có nguồn |
| M | `distribution_days` ở `wyckoff/market_breadth.py`, nến VN-Index | Trạng thái ba mức, hiệu chỉnh ngưỡng |

**Số đo ảnh hưởng tới thiết kế:**

- Ngưỡng phổ biến ở Mỹ là khoảng 5 phiên phân phối trong 25 phiên. Trong 1.250 phiên gần nhất, VN-Index có từ 5 phiên trở lên ở 49,9% số phiên (phiên phân phối: giảm từ 0,2%, khối lượng hơn phiên trước; bỏ khi chỉ số đã đóng cửa cao hơn 5%). Dùng nguyên ngưỡng đó thì chữ M báo áp lực gần như một nửa thời gian. Tỷ lệ từ 6 phiên là 34,2%, từ 7 phiên là 16,9%.
- Phiên 30/12/2026: VN-Index 1.574,46, dưới MA20 (1.628,8) và MA50 (1.682,7), 8 phiên phân phối. Chữ M là Điều chỉnh với mọi ngưỡng ở trên.
- Cùng phiên, trong 408 mã: 14 mã cách đỉnh 52 tuần tối đa 5%, 35 mã tối đa 10%; 127 mã có phiên tăng từ 2% kèm khối lượng từ 1,4 lần TB20 trong 10 phiên; 81 mã có RS từ 80. Đạt cả ba (N tới 10%, S, L): 9 mã.

## Quy tắc đề xuất

Bốn trạng thái: **Đạt**, **Cân nhắc**, **Chưa đạt**, **N/A**. Mọi ngưỡng ở `config/canslim.yaml`, có mã phiên bản.

| Chữ | Đạt | Cân nhắc | N/A khi |
|---|---|---|---|
| C | EPS quý so cùng kỳ từ 25% **và** doanh thu từ 20% | EPS từ 20% nhưng chưa đủ mức Đạt; hoặc từ lỗ sang lãi (ghi chữ, không ghi %) | Thiếu quý gần nhất hoặc cùng kỳ; báo cáo cũ quá 2 quý |
| A | EPS năm tăng ở cả 3 năm gần nhất **và** ROE từ 17% | Đạt một trong hai | Dưới 4 năm báo cáo |
| N | Giá đóng cửa cách đỉnh 52 tuần tối đa 5%, hoặc vượt đỉnh | Cách 5–10% | Dưới 250 phiên |
| S | Trong 10 phiên gần nhất có phiên tăng từ 2%, khối lượng từ 1,5 lần TB20 (20 phiên liền trước) | Khối lượng 1,4–1,5 lần | Dưới 21 phiên, khối lượng bằng 0 |
| L | RS từ 80 **và** hơn VN-Index ở ít nhất 2 trong 3 kỳ 3, 6, 12 tháng | RS từ 70, hoặc RS từ 80 nhưng chỉ hơn ở một kỳ | Dưới 12 tháng dữ liệu |
| I | Khối ngoại mua ròng cả 20 và 60 phiên | Mua ròng một trong hai kỳ | Chưa đủ 60 phiên |
| M | Xu hướng tăng: VN-Index trên MA50, MA20 trên MA50, ít phiên phân phối | Xu hướng tăng chịu áp lực: trên MA50 nhưng nhiều phiên phân phối hoặc dưới MA20 | Thiếu nến VN-Index |

- M chưa đạt là Điều chỉnh: VN-Index dưới MA50. Mốc "nhiều phiên phân phối" đề xuất là 7, chốt sau khi đo ở giai đoạn 1.
- **RS** là thứ hạng phần trăm 1–99 trong mọi mã của `cache/`, từ hiệu suất 3, 6, 9, 12 tháng với trọng số 40/20/20/20. Đây là công thức thường được dùng để mô phỏng RS Rating, không phải công thức chính thức của IBD. So với riêng VN-Index hiện kèm.
- **EPS** phải quy về cùng một số cổ phiếu, vì cổ phiếu thưởng, cổ tức cổ phiếu làm EPS giảm giả. Nguồn chỉ có số cổ phiếu hiện tại, nên giai đoạn 1 dùng tăng trưởng lợi nhuận của cổ đông công ty mẹ và ghi rõ trên thẻ. Phát hành thêm thu tiền làm số này cao hơn EPS thật.
- **Trần giá:** phiên trần thường ít khối lượng vì không còn bên bán. Chữ S ghi chú trường hợp này, không tự chuyển thành Đạt.
- **I** là khối ngoại, không phải sở hữu tổ chức như sách; thẻ ghi rõ phần thay thế.

### Điểm

Số chính là **số tiêu chí đạt trên số tiêu chí có dữ liệu** (ví dụ 4/6, 1 tiêu chí N/A). Điểm 0–100 là số phụ: Đạt 1, Cân nhắc 0,5, Chưa đạt 0, chia cho số tiêu chí có dữ liệu; dưới 5 tiêu chí có dữ liệu thì không hiện điểm. Giao diện ghi "mức khớp với tiêu chí, không phải xác suất tăng giá". Bảng lọc không mặc định xếp theo điểm.

## Kiến trúc

| Phần | Cách làm |
|---|---|
| `wyckoff/canslim/` | Gói riêng theo mẫu `wyckoff/ltsr/`: `config.py`, `criteria.py` (bảy hàm thuần), `rs.py`, `market.py`, `base.py` (nền giá), `view.py`. Ngoài `scanner._ENGINE_FILES` |
| `config/canslim.yaml` | Ngưỡng và `version` |
| `GET /api/stocks/{mã}/canslim` | Bảy thẻ: trạng thái, số thật, ngưỡng, câu giải thích, kỳ dữ liệu, bài học. Mỗi chữ tự báo lỗi, một chữ hỏng không làm hỏng trang |
| Lượt quét `scripts/scan_market.py` | Tính RS toàn thị trường một lần sau phiên, thêm cột `canslim_*` vào dòng quét; trang từng mã đọc RS từ đó |
| `/co-phieu/<mã>/canslim` | Trang con; bộ chuyển Cơ bản, Wyckoff, CANSLIM giữ nguyên mã |
| Lọc cổ phiếu | Nút Wyckoff, CANSLIM đổi cột và nhóm điều kiện; sửa cùng lúc `web/lib/screener.ts`, `wyckoff/scan_filter.py` và fixture chung |
| Hỏi Agent | Payload CANSLIM tất định cho `ask.py`, qua `validate.py`. Hiện prompt trả lời "ngoài payload" với câu hỏi cơ bản doanh nghiệp |

**Theo quy tắc dự án:** không dùng "điểm mua". Pivot của O'Neil gọi là "điểm phá vỡ nền giá", chỉ mô tả giá đang dưới, trong hay quá xa vùng đó; không có vùng mua, cắt lỗ của hệ thống. Agent không trả lời nên mua hay bán.

## Giai đoạn

Mỗi giai đoạn một PR, dùng được riêng. Giai đoạn 2 trở đi cần duyệt mockup trước khi code giao diện.

| # | Nội dung | Xong khi | Công sức | Phụ thuộc |
|---|---|---|---|---|
| 0 | Dữ liệu: thêm `FHSC_API_KEY`, tải thử 5 mã (HPG, FPT, MWG, một ngân hàng, một chứng khoán), đo số quý, số năm, mã dòng từng mẫu biểu; tải đủ; bù khối ngoại | Có bảng độ phủ C, A, I; chốt cách tính cho ngân hàng, chứng khoán | S | Khóa của người dùng |
| 1 | Engine bảy chữ, RS, chữ M, cấu hình, API; đo tỷ lệ Đạt từng chữ và chốt ngưỡng M | Test không look-ahead cho N, S, L, M; test N/A (mã mới, thiếu báo cáo, lỗ, khối lượng 0); mã DEMO đủ bảy chữ; test bất biến Wyckoff vẫn xanh | M | Làm được ngay phần N, S, L, M; C, A, I cần 0 |
| 2 | Trang CANSLIM từng mã: bảy thẻ, bộ chuyển phương pháp | Đủ ba trạng thái tải, trống, lỗi; ui-ux-reviewer đạt; typecheck, lint, build xanh | M | 1, mockup |
| 3 | Lọc cổ phiếu: cột, điều kiện, bộ lọc có sẵn, chuông bộ lọc đã lưu | Bản TypeScript và Python lọc ra cùng kết quả | M | 1, mockup |
| 4 | Nền giá: Cup with Handle, nền phẳng, điểm phá vỡ, vẽ trên biểu đồ | Không look-ahead; soát tay ít nhất 20 ca | L | 2 |
| 5 | Nút "Hỏi AI về CANSLIM mã này", câu hỏi gợi ý về nền giá và chữ M | Mọi số qua `validate.py`; hạn mức theo gói như Hỏi Agent | S–M | 2; câu về nền giá cần 4 |
| 6 | Đo trên lịch sử phần N, S, L, M và nền giá so với mức nền, placebo, theo bản đăng ký trước; bài học ngắn về bảy chữ | Kết quả ghi trên trang dù đạt hay không | M | 4 |

C và A không kiểm thử lịch sử được khi chưa có ngày công bố báo cáo: dùng ngày cuối quý sẽ là look-ahead.

## Cần người dùng quyết định

1. **Điểm tổng:** đề xuất số tiêu chí đạt là số chính, điểm 0–100 là số phụ.
2. **EPS:** đề xuất dùng tăng trưởng lợi nhuận cổ đông công ty mẹ ở giai đoạn 1.
3. **Gói:** đề xuất trang CANSLIM tính chung hạn mức số mã mỗi ngày (`analysis_max`), bộ lọc theo quyền `screener` sẵn có.

## Nguồn

Ngưỡng tra ngày 30/12/2026 từ nguồn thứ cấp, chưa đối chiếu với bản in của sách; người có sách nên soát lại trước giai đoạn 1.

- C từ 20%, ROE từ 17%, RS từ 80, cách đỉnh 52 tuần 10%: [AAII](https://www.aaii.com/journal/article/william-oneil-can-slim-approach-to-selecting-growth-stocks), [bản sửa của AAII](https://www.aaii.com/journal/article/investing-in-proven-growth-using-can-slim-revised).
- Khối lượng phá vỡ hơn trung bình 40–50%: [LuxAlgo](https://www.luxalgo.com/library/concept/cup-with-handle-base/).
- Phiên phân phối, 25 phiên, bỏ khi tăng 5%: [LuxAlgo](https://www.luxalgo.com/library/concept/distribution-days/), [GitHub](https://github.com/brianlaughlin/sp500-distribution-days-analyzer). Các nguồn không thống nhất mốc áp lực (4 tới 7 phiên).
- Mức 25% của chữ C, trọng số RS 40/20/20/20, độ sâu cốc 12–33%: kiến thức chung, chưa tìm được nguồn xác nhận.
