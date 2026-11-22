"use client";

// Cài đặt thông báo của tài khoản (#44): liên kết Telegram bằng link một lần, bật/tắt Telegram, email, gần đạt.
// Từ #50 nằm ở trang Tài khoản > Thông báo (trước đó là hộp thoại ở trang Danh mục).
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ApiError, checkTelegramLink, createTelegramLink, getAlertSettings, unlinkTelegram, updateAlertSettings } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { ACCOUNT_BROKER_HREF, PORTFOLIO_HREF } from "@/lib/market";
import type { AlertSettings } from "@/lib/types";

function Switch({ label, note, checked, disabled, onChange }: {
  label: string;
  note?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4 has-disabled:cursor-default">
      <span className="flex flex-col">
        <span className={disabled ? "text-muted" : undefined}>{label}</span>
        {note && <span className="text-xs text-muted">{note}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="size-5 flex-none cursor-pointer accent-pos disabled:cursor-default"
      />
    </label>
  );
}

export function AlertSettingsPanel() {
  const [settings, setSettings] = useState<AlertSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<string | null>(null); // link mở bot, chỉ có ngay sau khi tạo
  const [notFound, setNotFound] = useState(false);
  const [confirmUnlink, setConfirmUnlink] = useState(false);

  useEffect(() => {
    const ctl = new AbortController();
    getAlertSettings(ctl.signal)
      .then(setSettings)
      .catch((err: unknown) => {
        if (err instanceof ApiError) setError(err.message);
      });
    return () => ctl.abort();
  }, []);

  /** Chạy một thao tác, hiện lỗi của API nếu có. Trả kết quả hoặc null khi lỗi. */
  async function run<T>(action: () => Promise<T>): Promise<T | null> {
    setBusy(true);
    setError(null);
    try {
      return await action();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không lưu được. Thử lại sau.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function save(patch: Parameters<typeof updateAlertSettings>[0]) {
    const next = await run(() => updateAlertSettings(patch));
    if (next) setSettings(next);
  }

  async function startLink() {
    setNotFound(false);
    const created = await run(createTelegramLink);
    if (created) setLink(created.url);
  }

  async function check() {
    const next = await run(checkTelegramLink);
    if (!next) return;
    setSettings(next);
    setNotFound(!next.telegram.linked);
    if (next.telegram.linked) setLink(null);
  }

  async function unlink() {
    const next = await run(unlinkTelegram);
    if (next) setSettings(next);
    setConfirmUnlink(false);
  }

  const tg = settings?.telegram;
  const email = settings?.email;

  return (
    <div className="flex max-w-[720px] flex-col gap-4 text-sm">
      <p className="m-0 text-muted">
        Tin báo sau mỗi phiên khi quy tắc của bạn đổi trạng thái. Tin không có số lượng hay giá vốn.
        Chọn mã nhận cảnh báo ở <Link href={PORTFOLIO_HREF} className="text-pos underline">Danh mục</Link>.
      </p>
      {!settings && !error && <p className="m-0 text-muted" role="status">Đang tải…</p>}
      {settings && tg && email && (
        <>
          <Card labelledBy="tb-telegram">
            <h2 id="tb-telegram" className="m-0 text-base font-semibold">Telegram</h2>
            {tg.linked && (
              <>
                <p className="m-0 text-muted">
                  Đã liên kết{tg.name && ` với ${tg.name}`}{tg.linked_at && ` từ ${fmtDate(tg.linked_at)}`}.
                </p>
                <Switch label="Nhận qua Telegram" checked={tg.enabled} disabled={busy} onChange={(v) => void save({ telegram_enabled: v })} />
                <div className="flex flex-wrap items-center gap-2">
                  {confirmUnlink ? (
                    <>
                      <span className="text-muted">Xóa liên kết này?</span>
                      <Button variant="ghost" disabled={busy} onClick={() => void unlink()}>Xóa liên kết</Button>
                      <Button variant="ghost" disabled={busy} onClick={() => setConfirmUnlink(false)}>Giữ lại</Button>
                    </>
                  ) : (
                    <Button variant="ghost" disabled={busy} onClick={() => setConfirmUnlink(true)}>Hủy liên kết</Button>
                  )}
                </div>
              </>
            )}
            {!tg.linked && (
              <>
                {tg.via_env && (
                  <>
                    <p className="m-0 text-muted">Đang gửi tới cuộc trò chuyện đặt trong file .env của máy chủ.</p>
                    <Switch label="Nhận qua Telegram" checked={tg.enabled} disabled={busy} onChange={(v) => void save({ telegram_enabled: v })} />
                  </>
                )}
                {!tg.can_link && !tg.via_env && <p className="m-0 text-event">Máy chủ chưa cấu hình bot Telegram.</p>}
                {tg.can_link && !link && (
                  <>
                    {!tg.via_env && <p className="m-0 text-muted">Chưa liên kết. Tạo link, mở trong Telegram rồi bấm Start.</p>}
                    <div>
                      <Button variant={tg.via_env ? "ghost" : "primary"} disabled={busy} onClick={() => void startLink()}>
                        {tg.via_env ? "Liên kết Telegram của tôi" : "Tạo link liên kết"}
                      </Button>
                    </div>
                  </>
                )}
                {link && (
                  <ol className="m-0 flex list-decimal flex-col gap-2 pl-5">
                    <li>
                      <a href={link} target="_blank" rel="noopener noreferrer" className="font-semibold text-pos underline">Mở bot trong Telegram</a>
                      {" "}và bấm Start. Link dùng một lần, hết hạn sau 15 phút.
                    </li>
                    <li>
                      Quay lại đây và bấm{" "}
                      <Button variant="ghost" disabled={busy} onClick={() => void check()} className="ml-1">{busy ? "Đang kiểm tra…" : "Kiểm tra"}</Button>
                    </li>
                  </ol>
                )}
                {notFound && <p role="status" className="m-0 text-event">Chưa thấy. Bấm Start trong Telegram rồi kiểm tra lại.</p>}
              </>
            )}
          </Card>
          <Card labelledBy="tb-email">
            <h2 id="tb-email" className="m-0 text-base font-semibold">Email</h2>
            <Switch
              label="Nhận qua email"
              note={
                !email.address ? "Tài khoản này không có email đã xác minh."
                  : !email.smtp ? "Máy chủ chưa cấu hình gửi email."
                    : `Gửi tới ${email.address}`
              }
              checked={email.enabled && email.available}
              disabled={busy || !email.available}
              onChange={(v) => void save({ email_enabled: v })}
            />
          </Card>
          <Card labelledBy="tb-noi-dung">
            <h2 id="tb-noi-dung" className="m-0 text-base font-semibold">Nội dung</h2>
            <Switch
              label="Báo khi gần đạt"
              note="Tắt thì chỉ báo khi đủ điều kiện chốt và khi đổi giai đoạn, pha."
              checked={settings.near_enabled}
              disabled={busy}
              onChange={(v) => void save({ near_enabled: v })}
            />
            <Switch
              label="Vị thế giả định đạt quy tắc"
              note="Báo một lần khi vị thế ở trang Giả lập mua bán đạt quy tắc chốt lãi hoặc chốt lỗ; chỉ mã, quy tắc và ngày."
              checked={settings.forward_enabled}
              disabled={busy}
              onChange={(v) => void save({ forward_enabled: v })}
            />
            {settings.fills.allowed && (
              <>
                <Switch
                  label="Báo lệnh DNSE khớp"
                  note="Trong giờ giao dịch, báo khi lệnh khớp một phần, khớp hết hoặc bị từ chối; chỉ mã, chiều và giờ, không có số lượng hay giá. Chỉ báo lệnh cập nhật từ lúc bật."
                  checked={settings.fills.enabled}
                  disabled={busy || (!settings.fills.connected && !settings.fills.enabled)}
                  onChange={(v) => void save({ fills_enabled: v })}
                />
                {!settings.fills.connected && (
                  <p className="m-0 text-[13px] text-muted">
                    Cần kết nối DNSE trước. <Link href={ACCOUNT_BROKER_HREF} className="text-pos underline">Mở trang Kết nối DNSE</Link>
                  </p>
                )}
              </>
            )}
          </Card>
        </>
      )}
      {error && <p role="alert" className="m-0 text-neg">{error}</p>}
    </div>
  );
}
