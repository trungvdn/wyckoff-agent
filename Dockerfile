# API FastAPI cho server. Xem docs/deploy.md.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONIOENCODING=utf-8 \
    WYCKOFF_OFFLINE=1 \
    WYCKOFF_CACHE_DIR=/data/cache \
    WYCKOFF_OUT_DIR=/data/output

WORKDIR /app
COPY requirements-prod.txt .
RUN pip install --no-cache-dir --root-user-action=ignore --disable-pip-version-check -r requirements-prod.txt

RUN useradd --create-home --uid 1000 app \
    && mkdir -p /data/cache /data/output /data/portfolio \
    && chown -R app:app /data

COPY serve.py .
COPY config ./config
COPY wyckoff ./wyckoff
# scan_market.py, send_alerts.py: chạy theo lịch trên VM bằng `exec api ... --no-update`
# (deploy/wyckoff-scan.timer, deploy/wyckoff-alerts.timer; docs/screener.md, docs/alerts.md)
# notify_fills.py theo deploy/wyckoff-fills.timer, 2 phút một lần trong phiên (#75, docs/alerts.md#lệnh-dnse-khớp)
# sync_macro.py theo deploy/wyckoff-macro.timer, check_macro.py thử nguồn vĩ mô bằng tay (#83, docs/macro.md)
# purge_ticks.py theo deploy/wyckoff-ticks-purge.timer, 03:45 mỗi ngày (#89, docs/paper-trading.md#lệnh-khớp-cả-ngày)
# sync_foreign.py theo deploy/wyckoff-foreign.timer, 16:30 mỗi phiên (#11, docs/data-source.md#khối-ngoại)
# paper_verify.py: đối chiếu khớp lệnh giả lập chạy tay trên VM (beta kín 1.3, docs/paper-trading.md#đối-chiếu-độ-đúng)
# contest.py: giải đấu theo deploy/wyckoff-contest-*.timer (create, rank + close, remind); narrate bằng tay (#86, docs/contests.md#lịch-trên-vm)
COPY scripts/migrate_to_postgres.py scripts/grant_plan.py scripts/invite.py scripts/scan_market.py scripts/send_alerts.py scripts/sync_macro.py scripts/check_macro.py scripts/notify_fills.py scripts/paper_match.py scripts/purge_trials.py scripts/purge_ticks.py scripts/contest.py scripts/pulse_settle.py scripts/sync_foreign.py scripts/feedback_overdue.py scripts/paper_verify.py scripts/macro_summary_remote.py scripts/game_waitlist.py ./scripts/

USER app
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD python -c "import urllib.request as u; u.urlopen('http://127.0.0.1:8000/api/health', timeout=4)"
CMD ["python", "serve.py", "--host", "0.0.0.0", "--port", "8000"]
