"use client";

// Cài đặt thông báo của tài khoản (#44): liên kết Telegram bằng link một lần, bật/tắt Telegram, email, gần đạt.
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { ApiError, checkTelegramLink, createTelegramLink, getAlertSettings, unlinkTelegram, updateAlertSettings } from "@/lib/api";
import { fmtDate } from "@/lib/format";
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

export function AlertSettingsDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [settings, setSettings] = useState<AlertSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<string | null>(null); // link mở bot, chỉ có ngay sau khi tạo
  const [notFound, setNotFound] = useState(false);
  const [confirmUnlink, setConfirmUnlink] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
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
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-[520px] max-w-[calc(100vw-32px)] rounded-xl border border-line bg-surface p-6 text-sm text-fg backdrop:bg-black/60"
    >
      <h2 id={titleId} className="m-0 text-lg font-semibold">Cài đặt thông báo</h2>
      <p className="mt-1 mb-0 text-xs text-muted">Tin báo sau mỗi phiên khi quy tắc của bạn đổi trạng thái. Tin không có số lượng hay giá vốn.</p>
      {!settings && !error && <p className="mt-4 mb-0 text-muted" role="status">Đang tải…</p>}
      {settings && tg && email && (
        <div className="mt-4 flex flex-col gap-5">
          <section aria-label="Telegram" className="flex flex-col gap-2">
            <h3 className="m-0 text-sm font-semibold">Telegram</h3>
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
          </section>

          <section aria-label="Email" className="flex flex-col gap-1 border-t border-line pt-4">
            <h3 className="m-0 text-sm font-semibold">Email</h3>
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
          </section>

          <section aria-label="Nội dung" className="flex flex-col gap-1 border-t border-line pt-4">
            <h3 className="m-0 text-sm font-semibold">Nội dung</h3>
            <Switch
              label="Báo khi gần đạt"
              note="Tắt thì chỉ báo khi đủ điều kiện chốt và khi đổi giai đoạn, pha."
              checked={settings.near_enabled}
              disabled={busy}
              onChange={(v) => void save({ near_enabled: v })}
            />
          </section>
        </div>
      )}
      {error && <p role="alert" className="mt-3 mb-0 text-neg">{error}</p>}
      <div className="mt-5 flex justify-end">
        <Button variant="ghost" onClick={() => ref.current?.close()}>Đóng</Button>
      </div>
    </dialog>
  );
}
