# Điều khoản, quyền riêng tư, miễn trừ trách nhiệm

Roadmap #40. Có ba văn bản: Điều khoản sử dụng, Chính sách quyền riêng tư (theo Nghị định 13/2023/NĐ-CP) và Miễn trừ trách nhiệm. Người dùng phải đồng ý bản hiện hành sau khi đăng nhập.

Trạng thái ngày 12/11/2026, giai đoạn 1:

- Do nhóm phát triển soạn, chưa qua thẩm định pháp lý; nội dung chính thức chờ kết luận của #48. Từ 02/12/2026 giao diện bỏ băng "Bản nháp" (API vẫn trả `draft`, nay là `false`; bật lại bằng cách đặt `true` ở `wyckoff/web/app.py`).
- Tên đơn vị vận hành và email liên hệ điền bằng cấu hình. Giai đoạn Beta (cập nhật 02/12/2026): `WYCKOFF_LEGAL_OPERATOR=Mamola FinTech Lab`, `WYCKOFF_LEGAL_CONTACT=mamola.support@gmail.com` (email cá nhân), đổi khi có đơn vị và email doanh nghiệp. Trên VM đặt hai biến này ở nơi `docker-compose.azure.yml` đọc `.env`.
- Soạn lại ngày 02/12/2026 cho Mamola giai đoạn Beta: Điều khoản sử dụng bản 3 (mô tả dịch vụ gồm khóa học, Đầu tư giả lập, bảng giá, giải đấu, Hành trình; bỏ gói đăng ký và thanh toán; Mục 6 Beta; tuổi tối thiểu 16), Chính sách quyền riêng tư bản 3 (thêm chơi thử, giải đấu, góp ý, liên kết giới thiệu, cookie, lưu trữ ngoài Việt Nam), Miễn trừ bản 2 (giả lập không phải thực tế, hoa hồng giới thiệu). Phương pháp Wyckoff là dịch vụ nâng cao, chưa ra mắt nên không nhắc tới; khi ra mắt phải bổ sung lại.
- Chính sách hoàn tiền chưa có. Điều khoản ghi rằng chính sách này sẽ được công bố trước khi thu phí.

## Thành phần

| File | Vai trò |
|---|---|
| `config/legal/dieu-khoan.md`, `quyen-rieng-tu.md`, `mien-tru.md` | Nội dung văn bản (Markdown), phần đầu YAML `title`, `version`, `updated` |
| `wyckoff/legal.py` | `load_docs` (đọc, thay `{{operator}}`, `{{contact}}`), `ConsentStore` (bảng `consents` trong Postgres) |
| `wyckoff/web/app.py` | Các route `/api/legal*`; middleware trả 403 `consent_required` khi chưa đồng ý |
| `web/app/dieu-khoan`, `quyen-rieng-tu`, `mien-tru` | Trang văn bản, không có menu trái, xem được khi chưa đăng nhập |
| `web/app/dong-y` | Trang đồng ý sau khi đăng nhập |
| `web/proxy.ts` | Chuyển về `/dong-y?next=` khi đã đăng nhập mà chưa đồng ý bản hiện hành |

## Quy tắc

**Khi nào phải đồng ý.**
- Máy chủ bật đăng nhập: đăng nhập xong mà chưa đồng ý bản hiện hành của cả ba văn bản thì mọi `/api/*` trả 403 `{"code": "consent_required"}`. Chỉ các route văn bản, phiên và đồng ý còn dùng được. Giao diện chuyển người dùng sang `/dong-y`, đồng ý xong thì quay lại trang đang mở.
- Máy chủ không bật đăng nhập (chỉ chạy trên `127.0.0.1`): không hỏi đồng ý.

**Ghi nhận đồng ý.**
- Ghi theo từng văn bản và phiên bản: người dùng, văn bản, phiên bản, thời điểm (bảng `consents`).
- `POST /api/legal/consent` cần `{confirm: true, versions: {slug: version}}`, với `versions` đúng bằng các bản hiện hành. Văn bản đổi giữa lúc người dùng đang đọc thì API trả 409 và người dùng phải tải lại trang.

**Đổi nội dung văn bản.**
- Sửa câu chữ không đổi nghĩa: giữ nguyên `version`, cập nhật `updated`.
- Đổi nội dung có ảnh hưởng tới người dùng: tăng `version`. Người dùng phải đồng ý lại văn bản đó; trang đồng ý gắn nhãn "Mới" cho văn bản vừa đổi.
- Không sửa lịch sử đồng ý trong bảng `consents`.

**Nhắc ở trang Gói dịch vụ.** Bước xác nhận tạo đơn có câu "Tạo đơn nghĩa là bạn đồng ý Điều khoản sử dụng", kèm link.

## API

| Method | Path | Trả về |
|---|---|---|
| GET | `/api/legal` | Danh sách `{slug, title, version, updated}`. Không cần đăng nhập |
| GET | `/api/legal/{dieu-khoan\|quyen-rieng-tu\|mien-tru}` | Văn bản `{..., markdown, draft, missing_contact}`. Không cần đăng nhập |
| GET | `/api/legal/consent` | `{required, pending, docs, history}` của tài khoản đang đăng nhập |
| POST | `/api/legal/consent` | `{confirm: true, versions}`; 409 nếu phiên bản không khớp bản hiện hành |

`/api/auth/session` có thêm `consent_pending`.

## Cấu hình

| Biến | Ý nghĩa |
|---|---|
| `WYCKOFF_LEGAL_OPERATOR` | Tên đơn vị (hoặc cá nhân) vận hành, thay `{{operator}}` |
| `WYCKOFF_LEGAL_CONTACT` | Email liên hệ về dữ liệu cá nhân, thay `{{contact}}` |

Hai biến đầu đọc từ biến môi trường hoặc `.env`. Chưa đặt thì văn bản hiện `[TÊN ĐƠN VỊ VẬN HÀNH]`, `[EMAIL LIÊN HỆ]` và cảnh báo trên trang. Văn bản sai phần đầu thì `serve.py` báo lỗi và không khởi động.

## Còn lại

- Nội dung chính thức sau ý kiến luật sư (#48). Theo Nghị định 13/2023/NĐ-CP, việc chuyển dữ liệu ra nước ngoài (gửi câu hỏi tới nhà cung cấp mô hình AI) cần hồ sơ đánh giá tác động; việc này thuộc #48.
- Đồng ý ngay ở bước đăng ký tài khoản (#34) dùng lại `ConsentStore`.
- Chức năng tự xem, tải về và xóa dữ liệu của mình theo quyền của chủ thể dữ liệu. Hiện người dùng gửi yêu cầu qua email liên hệ.
