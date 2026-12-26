"""Gửi email xác minh tài khoản và đặt lại mật khẩu (#34, docs/accounts.md).

- Có WYCKOFF_SMTP_HOST: gửi qua SMTP (Gmail mật khẩu ứng dụng, Resend, Brevo, SES...).
- Không có: ghi nội dung email (kèm link) vào log của máy chủ, chỉ dùng khi phát triển.
Không ghi mật khẩu SMTP vào log hay thông báo lỗi.
"""
from __future__ import annotations

import logging
import smtplib
import ssl
from dataclasses import dataclass, field
from email.message import EmailMessage
from email.utils import formataddr, formatdate, make_msgid
from typing import Protocol

logger = logging.getLogger(__name__)


class Mailer(Protocol):
    def send(self, to: str, subject: str, body: str, html: str | None = None) -> None: ...


class LogMailer:
    """Chưa cấu hình SMTP: in email ra log để người phát triển mở link."""

    def send(self, to: str, subject: str, body: str, html: str | None = None) -> None:
        logger.warning("Chưa cấu hình SMTP, email không được gửi. Tới %s: %s\n%s", to, subject, body)


@dataclass
class FakeMailer:
    """Cho test: giữ email trong bộ nhớ."""
    sent: list[tuple[str, str, str]] = field(default_factory=list)
    html: list[str | None] = field(default_factory=list)   # bản HTML của từng email trong `sent` (#98)

    def send(self, to: str, subject: str, body: str, html: str | None = None) -> None:
        self.sent.append((to, subject, body))
        self.html.append(html)


class MailError(RuntimeError):
    """Không gửi được email. Nội dung chỉ có tên lỗi, không có địa chỉ hay thông tin đăng nhập."""


class SmtpMailer:
    def __init__(self, host: str, port: int, user: str, password: str, sender: str, *, security: str = "starttls",
                 timeout: float = 15) -> None:
        if security not in {"starttls", "ssl", "none"}:
            raise ValueError("WYCKOFF_SMTP_SECURITY phải là starttls, ssl hoặc none.")
        self.host, self.port, self.user, self._password = host, port, user, password
        self.sender, self.security, self.timeout = sender, security, timeout

    def send(self, to: str, subject: str, body: str, html: str | None = None) -> None:
        """Gửi ở nền cho các email tài khoản: lỗi chỉ ghi log, người dùng vẫn nhận phản hồi chung."""
        try:
            self.send_strict(to, subject, body, html)
        except MailError:
            pass

    def send_strict(self, to: str, subject: str, body: str, html: str | None = None) -> None:
        """Như `send` nhưng ném MailError khi không gửi được (cảnh báo cần biết để lần sau gửi lại). Có `html` thì gửi
        email hai phần (chữ thường và HTML, `wyckoff/email_templates.py`)."""
        msg = EmailMessage()
        msg["From"] = formataddr(("Paper2Pro", self.sender))
        msg["To"] = to
        msg["Subject"] = subject
        msg["Date"] = formatdate()   # thiếu Date thì bộ lọc thư rác trừ điểm; smtplib không tự thêm
        msg["Message-ID"] = make_msgid(domain=self.sender.split("@")[-1])
        msg["Auto-Submitted"] = "auto-generated"   # email tự động: máy chủ thư không gửi trả lời tự động
        msg.set_content(body)
        if html:
            msg.add_alternative(html, subtype="html")
        ctx = ssl.create_default_context()
        try:
            if self.security == "ssl":
                server: smtplib.SMTP = smtplib.SMTP_SSL(self.host, self.port, timeout=self.timeout, context=ctx)
            else:
                server = smtplib.SMTP(self.host, self.port, timeout=self.timeout)
            with server:
                if self.security == "starttls":
                    server.starttls(context=ctx)
                if self.user:
                    server.login(self.user, self._password)
                server.send_message(msg)
            from wyckoff import telemetry
            telemetry.track_event("email_sent")   # chỉ đếm, không có địa chỉ hay tiêu đề (chi phí email, Workbook)
        except (smtplib.SMTPException, OSError) as exc:
            # Không có thông tin đăng nhập trong thông báo; người dùng vẫn nhận phản hồi chung
            logger.error("Không gửi được email tới %s qua %s:%s (%s).", to, self.host, self.port, type(exc).__name__)
            raise MailError(type(exc).__name__) from None


def make_mailer(host: str, port: int, user: str, password: str, sender: str, security: str) -> Mailer:
    if not host.strip():
        return LogMailer()
    return SmtpMailer(host.strip(), port, user.strip(), password, sender.strip() or user.strip(), security=security)
