"""Mẫu email tài khoản (#98): mỗi email có bản chữ thường và bản HTML cùng nội dung.

HTML viết theo kiểu email giao dịch của doanh nghiệp: bảng rộng 600px, CSS inline (trình đọc thư bỏ thẻ <style>),
không ảnh ngoài, không script, có dòng xem trước (preheader) ẩn. Mọi chữ do người dùng hay hệ thống đưa vào đều qua
`html.escape`. Không có mật khẩu hay token phiên; link xác minh, đặt lại chỉ nằm trong email gửi tới chính chủ.
"""
from __future__ import annotations

from dataclasses import dataclass
from html import escape

BRAND = "Paper2Pro"
# Màu của email (không dùng token của web/: trình đọc thư không có CSS của trang)
_INK, _MUTED, _LINE, _BG, _ACCENT, _CODE_BG = "#1f2937", "#6b7280", "#e5e7eb", "#f3f4f6", "#0f766e", "#f0fdfa"
_FONT = "-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"


@dataclass(frozen=True)
class Email:
    subject: str
    text: str
    html: str


def _host(public_url: str) -> str:
    return public_url.split("://", 1)[-1].rstrip("/")


def _layout(public_url: str, *, preheader: str, heading: str, paragraphs: list[str], code: str | None = None,
            code_caption: str = "", button: tuple[str, str] | None = None, after: list[str] | None = None,
            footnote: str) -> str:
    """Khung chung. `paragraphs`, `after` là chữ thường (được escape); `button`: (nhãn, link)."""
    def para(text: str) -> str:
        return f'<p style="margin:0 0 16px;font-size:15px;line-height:24px;color:{_INK}">{escape(text)}</p>'

    body = "".join(para(p) for p in paragraphs)
    if code:
        body += (f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 20px">'
                 f'<tr><td align="center" style="background:{_CODE_BG};border:1px dashed {_ACCENT};border-radius:8px;'
                 f'padding:18px 12px">'
                 f'<div style="font-size:12px;letter-spacing:1px;text-transform:uppercase;color:{_MUTED};'
                 f'margin-bottom:6px">{escape(code_caption)}</div>'
                 f'<div style="font-family:Consolas,Menlo,monospace;font-size:28px;font-weight:700;letter-spacing:3px;'
                 f'color:{_ACCENT}">{escape(code)}</div></td></tr></table>')
    if button:
        label, url = button
        body += (f'<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 20px"><tr>'
                 f'<td style="background:{_ACCENT};border-radius:6px">'
                 f'<a href="{escape(url, quote=True)}" style="display:inline-block;padding:12px 24px;font-size:15px;'
                 f'font-weight:600;color:#ffffff;text-decoration:none">{escape(label)}</a></td></tr></table>'
                 f'<p style="margin:0 0 16px;font-size:13px;line-height:20px;color:{_MUTED}">Nút không bấm được? Chép '
                 f'link sau vào trình duyệt:<br><a href="{escape(url, quote=True)}" style="color:{_ACCENT};'
                 f'word-break:break-all">{escape(url)}</a></p>')
    body += "".join(para(p) for p in (after or []))
    host = escape(_host(public_url))
    site = escape(public_url, quote=True)
    return (
        '<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        f'<title>{escape(heading)}</title></head>'
        f'<body style="margin:0;padding:0;background:{_BG}">'
        f'<div style="display:none;max-height:0;overflow:hidden;opacity:0">{escape(preheader)}</div>'
        f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:{_BG};'
        f'font-family:{_FONT}"><tr><td align="center" style="padding:32px 12px">'
        f'<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%">'
        # Đầu thư
        f'<tr><td style="padding:0 4px 16px"><a href="{site}" style="font-size:22px;font-weight:800;color:{_ACCENT};'
        f'text-decoration:none;letter-spacing:.5px">{BRAND}</a></td></tr>'
        # Thân thư
        f'<tr><td style="background:#ffffff;border:1px solid {_LINE};border-radius:12px;padding:32px 32px 16px">'
        f'<h1 style="margin:0 0 20px;font-size:21px;line-height:28px;color:{_INK}">{escape(heading)}</h1>'
        f'{body}'
        f'<p style="margin:8px 0 16px;padding-top:16px;border-top:1px solid {_LINE};font-size:13px;line-height:20px;'
        f'color:{_MUTED}">{escape(footnote)}</p></td></tr>'
        # Chân thư
        f'<tr><td style="padding:20px 8px;font-size:12px;line-height:18px;color:{_MUTED};text-align:center">'
        f'Email tự động từ {BRAND}, vui lòng không trả lời email này.<br>'
        f'<a href="{site}" style="color:{_MUTED}">{host}</a> · '
        f'<a href="{site}/dieu-khoan" style="color:{_MUTED}">Điều khoản</a> · '
        f'<a href="{site}/quyen-rieng-tu" style="color:{_MUTED}">Quyền riêng tư</a><br>'
        f'{BRAND} không yêu cầu mật khẩu hay mã OTP qua email.</td></tr>'
        '</table></td></tr></table></body></html>')


def _text(paragraphs: list[str], public_url: str) -> str:
    return "\n\n".join(["Chào bạn,", *paragraphs, "---",
                        f"Email tự động từ {BRAND} ({public_url}), vui lòng không trả lời."]) + "\n"


def activation_code(public_url: str, code: str, hours: int, guest: str | None = None) -> Email:
    """Mã mời tự gửi ngay khi đăng ký (#98); nhập đúng mã cũng là xác minh email. `guest`: câu về gói khách mời đi kèm.
    Không có nút: người nhận chỉ cần chép mã về màn hình đang mở, và thư có mã, ít link thì ít bị xếp vào Spam."""
    intro = f"Cảm ơn bạn đã đăng ký {BRAND}. Để hoàn tất, hãy nhập mã mời dưới đây vào màn hình đang mở."
    note = f"Mã dùng một lần, chỉ dùng được với email này và hết hạn sau {hours} giờ."
    reopen = f"Đã đóng màn hình nhập mã? Đăng nhập tại {public_url}/dang-nhap để nhận mã mới."
    after = [reopen, *([guest] if guest else [])]
    foot = "Nếu bạn không đăng ký, hãy bỏ qua email này và không đưa mã cho ai; tài khoản sẽ không được kích hoạt."
    return Email(
        subject=f"{code} là mã mời kích hoạt tài khoản {BRAND}",
        text=_text([intro, f"Mã mời: {code}", note, *after, foot], public_url),
        html=_layout(public_url, preheader=f"Mã mời của bạn: {code}. {note}", heading="Mã mời kích hoạt tài khoản",
                     paragraphs=[intro], code=code, code_caption="Mã mời của bạn",
                     after=[note, *after], footnote=foot))


def verify_email(public_url: str, url: str, via: str | None = None) -> Email:
    """`via`: tên dịch vụ đăng nhập ngoài (Facebook) đã dùng để đăng ký, nói rõ trong thư vì tài khoản đó sẽ được gắn vào."""
    if via:
        intro = (f"Có người vừa đăng ký {BRAND} bằng tài khoản {via} và nhập địa chỉ email này. Bấm nút dưới đây trong 24 giờ "
                 f"để xác nhận email là của bạn; tài khoản {via} đó sẽ được liên kết để đăng nhập.")
    else:
        intro = f"Cảm ơn bạn đã đăng ký {BRAND}. Bấm nút dưới đây trong 24 giờ để xác minh địa chỉ email."
    foot = "Nếu bạn không đăng ký, hãy bỏ qua email này."
    return Email(
        subject=f"Xác minh email cho {BRAND}",
        text=_text([intro, url, foot], public_url),
        html=_layout(public_url, preheader="Xác minh email để tiếp tục đăng ký.", heading="Xác minh địa chỉ email",
                     paragraphs=[intro], button=("Xác minh email", url), footnote=foot))


def account_exists(public_url: str) -> Email:
    intro = f"Có người vừa đăng ký {BRAND} bằng email này, nhưng email đã có tài khoản."
    login, forgot = f"{public_url}/dang-nhap", f"{public_url}/quen-mat-khau"
    hint = f"Bạn có thể đăng nhập, hoặc đặt lại mật khẩu tại {forgot}."
    foot = "Nếu không phải bạn, hãy bỏ qua email này; tài khoản của bạn không thay đổi."
    return Email(
        subject=f"Email này đã có tài khoản {BRAND}",
        text=_text([intro, f"Đăng nhập: {login}", hint, foot], public_url),
        html=_layout(public_url, preheader="Email này đã có tài khoản.", heading="Email đã có tài khoản",
                     paragraphs=[intro], button=("Đăng nhập", login), after=[hint], footnote=foot))


def reset_password(public_url: str, url: str) -> Email:
    intro = "Chúng tôi nhận được yêu cầu đặt lại mật khẩu. Bấm nút dưới đây trong 1 giờ để đặt mật khẩu mới."
    foot = "Nếu bạn không yêu cầu, hãy bỏ qua email này; mật khẩu hiện tại vẫn giữ nguyên."
    return Email(
        subject=f"Đặt lại mật khẩu {BRAND}",
        text=_text([intro, url, foot], public_url),
        html=_layout(public_url, preheader="Link đặt lại mật khẩu, hiệu lực 1 giờ.", heading="Đặt lại mật khẩu",
                     paragraphs=[intro], button=("Đặt mật khẩu mới", url), footnote=foot))


def invite_approved(public_url: str, code: str, hours: int, guest: str | None = None) -> Email:
    """Mã mời admin duyệt theo yêu cầu (#59)."""
    url = f"{public_url}/dang-ky?invite={code}"
    intro = "Yêu cầu mã mời của bạn đã được duyệt."
    note = f"Đăng ký trong {hours} giờ bằng đúng email này (mã chỉ dùng một lần)."
    after = [guest] if guest else []
    foot = "Nếu bạn không xin mã, hãy bỏ qua email này."
    return Email(
        subject=f"Mã mời đăng ký {BRAND}",
        text=_text([intro, f"Mã mời: {code}", note, url, *after, foot], public_url),
        html=_layout(public_url, preheader=f"Mã mời của bạn: {code}", heading="Mã mời đăng ký", paragraphs=[intro],
                     code=code, code_caption="Mã mời của bạn", button=("Đăng ký", url), after=[note, *after],
                     footnote=foot))
