"use client";

// Cài đặt thông báo của tài khoản (#44): liên kết Telegram bằng link một lần, bật/tắt Telegram, email, gần đạt.
// Từ #50 nằm ở trang Tài khoản > Thông báo (trước đó là hộp thoại ở trang Danh mục). Công tắc là nút gạt `Toggle`.
// Chống giật: gạt là đổi ngay (lạc quan), lỗi thì trả về; không khóa các công tắc khác trong lúc lưu; lần mở lại trong
// cùng phiên trình duyệt hiện ngay bản đã tải (`cached`) rồi làm mới ở nền; lúc tải đầu là khung chờ đúng kích thước.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { SettingsSkeleton } from "@/components/settings/SettingsSkeleton";
import { ConfirmDialog, PillButton, SettingRow, SettingsSection } from "@/components/settings/SettingsUi";
import { Toggle } from "@/components/ui/Toggle";
import { ApiError, checkTelegramLink, createTelegramLink, getAlertSettings, unlinkTelegram, updateAlertSettings } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { ACCOUNT_BROKER_HREF, PORTFOLIO_HREF } from "@/lib/market";
import type { AlertSettings } from "@/lib/types";

const TOGGLE_ROW = "py-3.5 text-sm md:py-4";

type Patch = Parameters<typeof updateAlertSettings>[0];

/** Bản đã tải gần nhất, giữ trong bộ nhớ trang: chuyển qua lại giữa các mục Tài khoản không phải chờ tải lại. */
let cached: AlertSettings | null = null;

/** Áp thay đổi lên bản đang hiện trước khi server trả lời. */
function applyPatch(s: AlertSettings, p: Patch): AlertSettings {
  return {
    ...s,
    telegram: p.telegram_enabled === undefined ? s.telegram : { ...s.telegram, enabled: p.telegram_enabled },
    email: p.email_enabled === undefined ? s.email : { ...s.email, enabled: p.email_enabled },
    near_enabled: p.near_enabled ?? s.near_enabled,
    forward_enabled: p.forward_enabled ?? s.forward_enabled,
    fills: p.fills_enabled === undefined ? s.fills : { ...s.fills, enabled: p.fills_enabled },
  };
}

export function AlertSettingsPanel() {
  const [settings, setSettingsState] = useState<AlertSettings | null>(cached);
  const setSettings = (next: AlertSettings) => { cached = next; setSettingsState(next); };
  const seq = useRef(0);   // lần gạt mới nhất: kết quả của lần cũ về sau thì bỏ, công tắc không bị lật lại
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<string | null>(null); // link mở bot, chỉ có ngay sau khi tạo
  const [notFound, setNotFound] = useState(false);
  const [confirmUnlink, setConfirmUnlink] = useState(false);
  const [attempt, setAttempt] = useState(0);   // tăng khi bấm Thử lại

  useEffect(() => {
    const ctl = new AbortController();
    getAlertSettings(ctl.signal)
      .then((next) => { cached = next; setSettingsState(next); })
      .catch((err: unknown) => {
        if (ctl.signal.aborted) return;
        setError(err instanceof ApiError ? err.message : "Mất kết nối tới máy chủ. Thử lại sau.");
      });
    return () => ctl.abort();
  }, [attempt]);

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

  /** Gạt công tắc: đổi ngay trên màn hình, gửi ở nền; lỗi thì trả về trạng thái server đang có. Không bật `busy`
   *  nên các công tắc khác vẫn bấm được, không chớp mờ. */
  async function save(patch: Patch) {
    if (!settings) return;
    const before = settings;
    const mine = ++seq.current;
    setSettings(applyPatch(settings, patch));
    setError(null);
    try {
      const next = await updateAlertSettings(patch);
      if (mine === seq.current) setSettings(next);
    } catch (err) {
      if (mine !== seq.current) return;
      setSettings(before);
      setError(err instanceof ApiError ? err.message : "Không lưu được. Thử lại sau.");
    }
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
    if (!next) return;
    setSettings(next);
    setConfirmUnlink(false);
  }

  if (!settings) {
    if (!error) return <SettingsSkeleton rows={[2, 3]} />;
    return (
      <SettingsSection title="Kênh nhận thông báo">
        <SettingRow
          title="Không tải được cài đặt thông báo"
          note={<span role="alert">{error}</span>}
          actions={<PillButton onClick={() => { setError(null); setAttempt((n) => n + 1); }}>Thử lại</PillButton>}
        />
      </SettingsSection>
    );
  }
  const tg = settings.telegram;
  const email = settings.email;
  const telegramToggle = <Toggle label="Nhận qua Telegram" checked={tg.enabled} onChange={(v) => void save({ telegram_enabled: v })} className={TOGGLE_ROW} />;

  return (
    <>
      <SettingsSection title="Kênh nhận thông báo">
        {tg.linked ? (
          <>
            <SettingRow
              title="Telegram"
              note={`Đã liên kết${tg.name ? ` với ${tg.name}` : ""}${tg.linked_at ? ` từ ${fmtDate(tg.linked_at)}` : ""}`}
              actions={<PillButton disabled={busy} onClick={() => setConfirmUnlink(true)}>Hủy liên kết</PillButton>}
            />
            {telegramToggle}
          </>
        ) : (
          <>
            <SettingRow
              title="Telegram"
              note={tg.via_env ? "Đang gửi tới cuộc trò chuyện đặt trong file .env của máy chủ" : tg.can_link ? "Chưa liên kết" : "Máy chủ chưa cấu hình bot Telegram"}
              actions={tg.can_link && !link && <PillButton disabled={busy} onClick={() => void startLink()}>{busy ? "Đang tạo…" : "Tạo link liên kết"}</PillButton>}
            >
              {link && (
                <ol className="m-0 flex list-decimal flex-col gap-2.5 pl-5 text-[13px] text-fg-2">
                  <li>
                    <a href={link} target="_blank" rel="noopener noreferrer" className="font-semibold text-fg underline underline-offset-4">Mở bot trong Telegram</a>
                    {" "}và bấm Start. Link dùng một lần, hết hạn sau 15 phút.
                  </li>
                  <li>
                    Quay lại đây và bấm{" "}
                    <PillButton disabled={busy} onClick={() => void check()} className="ml-1">{busy ? "Đang kiểm tra…" : "Kiểm tra"}</PillButton>
                  </li>
                </ol>
              )}
              {notFound && <p role="status" className="m-0 text-event">Chưa thấy. Bấm Start trong Telegram rồi kiểm tra lại.</p>}
            </SettingRow>
            {tg.via_env && telegramToggle}
          </>
        )}
        <Toggle
          label="Nhận qua email"
          note={
            !email.address ? "Tài khoản này không có email đã xác minh"
              : !email.smtp ? "Máy chủ chưa cấu hình gửi email"
                : `Gửi tới ${email.address}`
          }
          checked={email.enabled && email.available}
          disabled={!email.available}
          onChange={(v) => void save({ email_enabled: v })}
          className={TOGGLE_ROW}
        />
      </SettingsSection>
      <SettingsSection
        title="Nội dung"
        hint={<>Tin báo sau mỗi phiên khi quy tắc của bạn đổi trạng thái, không có số lượng hay giá vốn. Chọn mã nhận cảnh báo ở <Link href={PORTFOLIO_HREF} className="text-fg underline underline-offset-4">Danh mục</Link>.</>}
      >
        <Toggle
          label="Báo khi gần đạt"
          note="Tắt thì chỉ báo khi đủ điều kiện chốt và khi đổi giai đoạn, pha"
          checked={settings.near_enabled}
          onChange={(v) => void save({ near_enabled: v })}
          className={TOGGLE_ROW}
        />
        <Toggle
          label="Vị thế giả định đạt quy tắc"
          note="Báo một lần khi vị thế đạt quy tắc chốt lãi hoặc chốt lỗ; chỉ mã, quy tắc và ngày"
          checked={settings.forward_enabled}
          onChange={(v) => void save({ forward_enabled: v })}
          className={TOGGLE_ROW}
        />
        {settings.fills.allowed && (
          <Toggle
            label="Báo lệnh DNSE khớp"
            note={settings.fills.connected
              ? "Trong giờ giao dịch, báo khi lệnh khớp một phần, khớp hết hoặc bị từ chối; chỉ mã, chiều và giờ. Chỉ báo lệnh cập nhật từ lúc bật"
              : <>Cần kết nối DNSE trước. <Link href={ACCOUNT_BROKER_HREF} className="text-fg underline underline-offset-4">Mở trang Kết nối DNSE</Link></>}
            checked={settings.fills.enabled}
            disabled={!settings.fills.connected && !settings.fills.enabled}
            onChange={(v) => void save({ fills_enabled: v })}
            className={TOGGLE_ROW}
          />
        )}
      </SettingsSection>
      {error && !confirmUnlink && <p role="alert" className="mx-0.5 mt-3 mb-0 text-neg">{error}</p>}
      {confirmUnlink && (
        <ConfirmDialog
          title="Hủy liên kết Telegram?"
          body="Bạn sẽ không nhận tin qua Telegram nữa. Có thể liên kết lại bất cứ lúc nào."
          confirm="Hủy liên kết"
          busy={busy}
          error={error}
          onConfirm={() => void unlink()}
          onClose={() => { setConfirmUnlink(false); setError(null); }}
        />
      )}
    </>
  );
}
