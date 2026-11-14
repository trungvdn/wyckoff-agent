"""Bộ lọc che khóa bí mật trong log (#21, wyckoff/logredact.py)."""
from __future__ import annotations

import io
import logging

import pytest

from wyckoff import logredact
from wyckoff.logredact import MASK, install, redact, secret_values, uninstall

ENV = {
    "ANTHROPIC_API_KEY": "khoa-anthropic-gia-123456",
    "WYCKOFF_SMTP_PASSWORD": "matkhau-smtp-gia",
    "TUNNEL_TOKEN": "token-tunnel-gia-abcdef",
    "WYCKOFF_DB_PASSWORD": "ngan",            # dưới 8 ký tự: không che, tránh che nhầm chữ thường gặp
    "WYCKOFF_PUBLIC_URL": "https://vi-du.test",  # tên không giống khóa: không che
}


@pytest.fixture
def captured():
    """Logger riêng ghi ra chuỗi bằng Formatter chuẩn; bật bộ lọc với ENV giả, tắt sau test.

    Vài script kiểm định gọi `logging.disable(WARNING)` cho cả tiến trình, nên bỏ tạm trong test này.
    """
    disabled = logging.root.manager.disable
    logging.disable(logging.NOTSET)
    install(ENV)
    stream = io.StringIO()
    handler = logging.StreamHandler(stream)
    handler.setFormatter(logging.Formatter("%(levelname)s %(message)s"))
    log = logging.getLogger("test_logredact")
    log.addHandler(handler)
    log.setLevel(logging.INFO)
    log.propagate = False
    yield log, stream
    log.removeHandler(handler)
    uninstall()
    logging.disable(disabled)


def test_chi_lay_bien_co_ten_giong_khoa_va_du_dai():
    values = secret_values(ENV)
    assert "khoa-anthropic-gia-123456" in values and "token-tunnel-gia-abcdef" in values
    assert "ngan" not in values and "https://vi-du.test" not in values


def test_che_gia_tri_khoa_trong_tham_so_log(captured):
    log, stream = captured
    log.info("Gọi API bằng %s, SMTP %s", ENV["ANTHROPIC_API_KEY"], ENV["WYCKOFF_SMTP_PASSWORD"])
    out = stream.getvalue()
    assert ENV["ANTHROPIC_API_KEY"] not in out and ENV["WYCKOFF_SMTP_PASSWORD"] not in out
    assert out.count(MASK) == 2


def test_che_mat_khau_trong_chuoi_ket_noi(captured):
    log, stream = captured
    log.error("Không kết nối được postgresql://wyckoff:MatKhauRat1@db.example:5432/wyckoff?sslmode=require")
    out = stream.getvalue()
    assert "MatKhauRat1" not in out
    assert f"postgresql://wyckoff:{MASK}@db.example:5432/wyckoff" in out


def test_khong_dong_vao_url_khong_co_mat_khau():
    text = "Mở http://127.0.0.1:8000/api/docs hoặc https://vi-du.test:443/khoa-hoc"
    assert redact(text) == text


def test_che_khoa_anthropic_va_token_bot_telegram_theo_mau():
    text = "sk-ant-api03-AbCdEf0123456789 và https://api.telegram.org/bot123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw/sendMessage"
    out = redact(text)
    assert "AbCdEf0123456789" not in out and "AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw" not in out
    assert out.endswith(f"/bot{MASK}/sendMessage")


def test_che_khoa_trong_traceback(captured):
    log, stream = captured
    try:
        raise RuntimeError(f"lỗi khi dùng {ENV['TUNNEL_TOKEN']}")
    except RuntimeError:
        log.exception("Không khởi động được tunnel")
    out = stream.getvalue()
    assert "Traceback" in out and ENV["TUNNEL_TOKEN"] not in out


def test_tin_binh_thuong_giu_nguyen_dinh_dang(captured):
    log, stream = captured
    log.info("Quét %d mã, %s", 1725, "xong")
    assert stream.getvalue().strip() == "INFO Quét 1725 mã, xong"


def test_goi_install_lai_khong_boc_factory_hai_lan():
    install(ENV)
    try:
        first = logging.getLogRecordFactory()
        install(ENV)
        assert logging.getLogRecordFactory() is first
    finally:
        uninstall()
    assert logredact._original_factory is None
    assert logging.getLogRecordFactory() is not first
