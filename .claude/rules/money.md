---
paths:
  - "web/**"
  - "wyckoff/paper/**"
  - "wyckoff/fmt.py"
  - "wyckoff/dnse_trading.py"
  - "wyckoff/broker.py"
  - "wyckoff/realtime.py"
  - "wyckoff/ticks.py"
  - "wyckoff/portfolio.py"
  - "wyckoff/forward_test.py"
  - "wyckoff/contests.py"
  - "wyckoff/export_csv.py"
  - "wyckoff/billing.py"
---

# Tiền, giá, cổ phiếu

Áp dụng cho mọi tính năng mới có giá, tiền, khối lượng (Đầu tư giả lập #85, Bước giá #89, giải đấu #86, kết nối DNSE
#19/#20...). Người dùng chốt mục 1 ngày 26/11/2026 và sẽ bổ sung dần; mục 2–4 là đề xuất ghi theo code hiện có
(`wyckoff/paper/rules.py`, `wyckoff/dnse_trading.py`), sửa khi người dùng đổi. Định dạng chung (`1.725,36`, `06/11/2026`,
`—` khi thiếu, không `toFixed`/`toLocaleString`) vẫn theo `web.md`; quy tắc ở đây cụ thể hơn thì theo quy tắc ở đây.

## 1. Định dạng hiển thị (đã chốt)

| Vị trí | Đơn vị, rút gọn | Định dạng | Ví dụ |
|---|---|---|---|
| Bảng giá cổ phiếu (Market Watch: khung Bước giá, bảng giá) | Chia 1.000, cố định 2 chữ số thập phân | Dấu chấm `.` ngăn thập phân, như bảng điện chứng khoán | 25.450 đ → `25.45`; 120.000 đ → `120.00` |
| Số dư tài khoản, sức mua, giá trị lệnh | Đủ đơn vị đồng | Dấu chấm ngăn hàng nghìn, không thập phân, hậu tố `đ` | `150.250.000 đ` |
| Lãi / lỗ (P&L) | Đồng, kèm dấu `+`/`-` và tỷ lệ % 2 chữ số thập phân | Xanh (`+`, `text-pos`), đỏ (`-`, `text-neg`), vàng (`0`, token tham chiếu) | `+2.450.000 đ (+12,45%)`, `-850.000 đ (-3,20%)` |
| Biểu đồ, thanh khoản toàn thị trường | Tự rút gọn theo ngưỡng: `Tr` (≥ 1 triệu), `Tỷ` (≥ 1 tỷ) | 1–2 chữ số thập phân, bỏ số 0 thừa | 540.000.000 đ → `540 Tr`; 18.450.500.000.000 đ → `18.450,5 Tỷ` |

- Mọi hàm định dạng nằm trong `web/lib/format.ts` (giao diện) và `wyckoff/fmt.py` (chuỗi do server sinh); thêm hàm mới
  có ví dụ trong docstring thay vì định dạng tại chỗ.
- Dấu `-` của số âm là dấu trừ ASCII; số 0 không có dấu.
- Vàng "đứng giá", lãi lỗ bằng 0 là token `text-ref` (không dùng `text-event`, màu đó dành cho sự kiện Wyckoff).
- **Đã áp cho cả trang Đầu tư giả lập** (26/11/2026, `docs/paper-trading.md#định-dạng-số`): `fmtBoardPrice`,
  `boardPriceInput`, `fmtMoney`, `fmtPnl`, `fmtCompactVnd` ở `web/lib/format.ts`, `pnlTone` ở
  `web/components/paper/labels.ts`, token `text-ref`, `vn_board_price` ở `wyckoff/fmt.py`; `LiveQuote` có `board`.
  Tính năng mới về giao dịch dùng các hàm này. Trang khác (phân tích, Nắm giữ, Lọc cổ phiếu, báo cáo) vẫn `fmtPrice`
  `25,45`, `fmtMillion` cho tới khi người dùng quyết khác. Khối lượng cổ phiếu giữ `fmtVolume`; CSV giữ định dạng #66.
- % lãi lỗ do server tính bằng `ratio_pct` (`wyckoff/paper/rules.py`), giao diện không tự chia.
- Màu giá thị trường theo trạng thái so với tham chiếu do API trả (`price_state`): xanh lá tăng, đỏ giảm, vàng `text-ref`
  đứng giá, tím `text-ceiling` trần, xanh lơ `text-floor` sàn (cả đường trần, sàn trên biểu đồ).
  % thay đổi **trong phiên** của một mã không tô theo dấu, ở mọi trang: dùng `dayTone(pct, day_state)` (`web/lib/dayTone.ts`),
  `day_state` do server gửi (`market_breadth.day_state`, trong API là `day_state_of`). `signTone` chỉ cho khoảng cách, lợi suất
  nhiều phiên; lãi lỗ bằng tiền (vị thế, tài khoản) và chỉ số vẫn theo dấu.
- Cột Đã chốt (lãi lỗ đã chốt từng mã) và thẻ Lãi lỗ đã chốt ở tab Lịch sử chỉ tô màu khi khác 0 (bằng 0 là màu chữ
  thường, người dùng chốt 27/11/2026); thẻ tổng lãi lỗ, lãi lỗ trong phiên bằng 0 vẫn màu vàng.

## 2. Lưu trữ và tính toán (đề xuất)

- **Tiền là số nguyên đồng**: cột `BIGINT` (`paper_fills.value`, `fee`, `tax`, `paper_ledger`...), Python `int`, không
  lưu tiền bằng `float` hay theo nghìn đồng. Tên biến, cột có hậu tố `_vnd` khi dễ nhầm.
- **Giá lưu theo nghìn đồng** (`DOUBLE PRECISION`, như `cache/` và phần còn lại của app), nhưng luôn là bội số bước giá
  nên đổi ra đồng chính xác bằng `to_vnd` (`int(round(price_k * 1000))`). So sánh và chia lấy dư trên **đồng**, không
  trên nghìn đồng (`to_vnd(price_k) % tick == 0`, không `price_k % 0.05`).
- **Khối lượng là số nguyên cổ phiếu** (`BIGINT`).
- Tính tiền: giá trị = `to_vnd(giá) × khối lượng` (số nguyên), rồi mới tính phần trăm. Phần trăm dùng `Decimal`, làm
  tròn tới đồng `ROUND_HALF_UP` (`pct_of`). Không cộng dồn số đã làm tròn hiển thị.
- Tỷ lệ % (lãi lỗ, ROI) tính từ số nguyên đồng, chỉ làm tròn khi hiển thị.
- Số dư, vị thế tính lại từ nhật ký chỉ thêm dòng (`paper_ledger`, `paper_fills`), không lưu số dư rồi sửa tại chỗ.
- API trả tiền bằng đồng (số nguyên), giá bằng nghìn đồng; giao diện chỉ định dạng, không tự tính phí, thuế, sức mua
  (`web.md`: giao diện hiển thị con số API trả về). Ngoại lệ duy nhất: tổng tiền dự kiến ở form lệnh
  (`web/components/paper/estimate.ts`: `estimateOrder`, khối lượng tối đa khi bấm Sức mua / Khả dụng `quickQty` làm tròn xuống lô 100), cùng công
  thức `pct_of` với tỷ lệ phí, thuế của API, chỉ là ước tính.

## 3. Bước giá và lô giao dịch (đề xuất)

- Bước giá một nguồn: `wyckoff/indicators/ticks.py::tick_size`. HOSE: dưới 10.000 đ bước 10 đ, 10.000–49.950 đ bước 50 đ,
  từ 50.000 đ bước 100 đ; HNX, UPCoM: 100 đ. Không chép bảng bước giá sang nơi khác (kể cả `web/`): cần ở giao diện thì
  lấy từ API.
- Biên độ so với giá tham chiếu một nguồn: `BANDS_PCT` (HOSE 7%, HNX 10%, UPCoM 15%; `wyckoff/paper/rules.py`, cùng
  `BANDS` của `wyckoff/realtime.py`). Trần làm tròn **xuống**, sàn làm tròn **lên** theo bước giá của chính mức đó
  (`price_band`).
- Cổ phiếu HNX giao dịch ở HOSE từ 28/12/2026: quy tắc HNX chỉ còn cho phiên trước đó. Trần, sàn của một phiên cũ tính theo
  sàn của phiên đó (`SymbolInfo.exchange_on(ngày)`), không theo sàn hiện tại (`docs/data-source.md#hnx-chuyển-sang-hose`).
- Lô chẵn 100 cổ phiếu (`LOT`); khối lượng không phải bội số 100 thì từ chối, lô lẻ chưa hỗ trợ. Gợi ý khối lượng tối
  đa thì làm tròn xuống (`round_lot`).
- Loại lệnh theo sàn (`kind_supported`): LO, MTL, ATO, ATC; lệnh không có giá (MTL, ATO, ATC) tính phong tỏa theo giá trần.
- Mọi lệnh đi qua `check_order` (giả lập) hoặc `wyckoff/dnse_trading.py::check_order` (thật), mỗi dòng kiểm tra cùng
  dạng `name`, `label`, `status`, `detail` để form lệnh hiện chung một kiểu.

## 4. Sức mua và phí giả lập (đề xuất)

Tham số ở `config/paper.yaml` (`PaperConfig`), không hard-code trong code hay giao diện:

| Tham số | Mặc định | Ý nghĩa |
|---|---|---|
| `fee_pct` | 0,15 | Phí giao dịch mỗi chiều, % giá trị khớp |
| `sell_tax_pct` | 0,1 | Thuế thu nhập khi bán, % giá trị bán |
| `settle_days`, `settle_time` | 2, `13:00` | T+2 theo ngày giao dịch, giờ tiền và cổ phiếu về |

Công thức (đồng, số nguyên):

```
giá trị khớp       = to_vnd(giá) × KL
phí                = pct_of(giá trị, fee_pct)
thuế bán           = pct_of(giá trị, sell_tax_pct)
tiền mua phải trả  = giá trị + phí
tiền bán nhận về   = giá trị − phí − thuế              (về khả dụng ngày T+2, settle_time)
phong tỏa lệnh mua = to_vnd(giá đặt, hoặc giá trần với MTL/ATO/ATC) × KL + phí
tiền khả dụng      = tiền mặt − phong tỏa lệnh mua đang chờ     (gồm tiền bán chưa về T+2, dùng mua ngay)
tiền rút được      = tiền mặt − phong tỏa − tiền bán chưa về    (không gồm tiền chờ về)
tổng tài sản (NAV) = tiền mặt + giá trị cổ phiếu − dư nợ Margin
sức mua (KL tối đa)= round_lot(tiền khả dụng / (to_vnd(giá) × (1 + fee_pct/100)))
cổ phiếu khả dụng  = cổ phiếu đã về (qua T+2) − phong tỏa lệnh bán đang chờ
giá vốn            = (Σ giá trị mua + Σ phí mua) / Σ KL mua (bình quân gia quyền; điều chỉnh quyền trừ vào giá vốn)
lãi lỗ chưa chốt   = (giá gần nhất − giá vốn) × KL
lãi lỗ đã chốt     = tiền bán nhận về − giá vốn bình quân × KL bán (tab Lịch sử chia theo lý do vào lệnh bằng FIFO)
```

- Lệnh khớp một phần: phí, thuế tính theo từng lần khớp; phần phong tỏa thừa trả lại khi lệnh hết hiệu lực.
- Không bán khống: bán chỉ cổ phiếu khả dụng. Sức mua chỉ từ tiền mặt, trừ lệnh mua mã VN30 bật Margin ở tài khoản
  Tập luyện (`wyckoff/paper/margin.py`, `docs/paper-trading.md#margin`); tài khoản giải không bao giờ dùng Margin.
- Đổi công thức hay tham số là đổi kết quả giải đấu (#86): ghi vào `docs/paper-trading.md` và không áp ngược cho phiên
  đã xếp hạng.
