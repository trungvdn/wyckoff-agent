"use client";

// Mục Bảo mật của khung Cài đặt: Đăng nhập (hai lớp, mật khẩu, Google, Facebook), Phiên đăng nhập, Điều khoản và dữ liệu.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useSyncExternalStore, type FormEvent } from "react";
import { MfaPanel } from "@/components/account/MfaPanel";
import { facebookMessage, googleMessage } from "@/components/auth/AuthShell";
import { useLogout } from "@/components/auth/LogoutButton";
import { ConfirmDialog, PillButton, PillLink, SettingRow, SETTINGS_INPUT, SettingsDialog, SettingsSection } from "@/components/settings/SettingsUi";
import { ApiError, changePassword, facebookStartHref, forgotPassword, googleStartHref, logoutOtherSessions, unlinkFacebook, unlinkGoogle } from "@/lib/api";
import { deviceName } from "@/lib/device";
import { fmtDate, fmtInt } from "@/lib/format";
import { ACCOUNT_SECURITY_HREF, LEGAL_PAGES } from "@/lib/market";
import type { AccountInfo, ConsentStatus, MfaStatus } from "@/lib/types";

const PASSWORD_FIELDS = [
  { name: "current", label: "Mật khẩu hiện tại", autoComplete: "current-password" },
  { name: "password", label: "Mật khẩu mới", autoComplete: "new-password" },
  { name: "confirm", label: "Nhập lại mật khẩu mới", autoComplete: "new-password" },
];

function PasswordDialog({ onDone, onClose }: { onDone: () => void; onClose: () => void }) {
  const ids = useId();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const next = String(form.get("password") ?? "");
    if (next !== String(form.get("confirm") ?? "")) {
      setError("Hai lần nhập mật khẩu mới không khớp.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await changePassword(String(form.get("current") ?? ""), next);
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không đổi được mật khẩu. Thử lại sau.");
      setBusy(false);
    }
  }

  return (
    <SettingsDialog title="Đổi mật khẩu" onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        {PASSWORD_FIELDS.map((f) => (
          <div key={f.name} className="flex flex-col gap-1.5">
            <label htmlFor={`${ids}-${f.name}`}>{f.label}</label>
            <input id={`${ids}-${f.name}`} name={f.name} type="password" autoComplete={f.autoComplete} required className={SETTINGS_INPUT} />
          </div>
        ))}
        <p className="m-0 text-[13px] text-muted">Đổi xong thì các thiết bị khác bị đăng xuất.</p>
        {error && <p role="alert" className="m-0 text-neg">{error}</p>}
        <div className="flex items-center justify-between gap-3">
          <PillButton disabled={busy} onClick={onClose}>Hủy</PillButton>
          <PillButton type="submit" variant="primary" disabled={busy}>{busy ? "Đang lưu…" : "Lưu mật khẩu"}</PillButton>
        </div>
      </form>
    </SettingsDialog>
  );
}

/** Đăng nhập bằng Google (#34), Facebook: liên kết (điều hướng qua nhà cung cấp rồi về trang này với `?google=`,
 *  `?facebook=`), hủy liên kết khi đã có mật khẩu. */
function IdentityRow({ provider, account, result }: { provider: "google" | "facebook"; account: AccountInfo; result: string | null }) {
  const google = provider === "google";
  const name = google ? "Google" : "Facebook";
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    result && result !== "da-lien-ket" && result !== "da-xac-nhan" ? (google ? googleMessage : facebookMessage)(result) : null,
  );
  const [notice, setNotice] = useState<string | null>(result === "da-lien-ket" ? `Đã liên kết ${name}.` : null);
  const identity = google ? account.google : account.facebook;
  if (!identity || (!identity.available && !identity.linked)) return null;
  const linked = identity.linked;

  async function unlink() {
    setBusy(true);
    setError(null);
    try {
      await (google ? unlinkGoogle() : unlinkFacebook());
      setConfirming(false);
      setNotice(`Đã hủy liên kết ${name}.`);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không hủy được liên kết. Thử lại sau.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SettingRow
      title={name}
      note={linked
        ? <>{linked.email && `${linked.email} · `}Liên kết ngày {fmtDate(linked.linked_at)}{!account.has_password && " · Đặt mật khẩu trước khi hủy liên kết"}</>
        : undefined}
      actions={linked
        ? <PillButton disabled={!account.has_password} aria-label={`Hủy liên kết ${name}`} onClick={() => { setConfirming(true); setNotice(null); setError(null); }}>Hủy liên kết</PillButton>
        : <PillLink external href={(google ? googleStartHref : facebookStartHref)("link", ACCOUNT_SECURITY_HREF)} label={`Liên kết ${name}`}>Liên kết</PillLink>}
    >
      {notice && <p role="status" className="m-0 text-pos">{notice}</p>}
      {error && !confirming && <p role="alert" className="m-0 text-neg">{error}</p>}
      {confirming && (
        <ConfirmDialog
          title={`Hủy liên kết ${name}?`}
          body={`Lần sau bạn đăng nhập bằng email và mật khẩu. Có thể liên kết lại ${name} bất cứ lúc nào.`}
          confirm="Hủy liên kết"
          busy={busy}
          error={error}
          onConfirm={() => void unlink()}
          onClose={() => { setConfirming(false); setError(null); }}
        />
      )}
    </SettingRow>
  );
}

/** Tài khoản tạo bằng Google, Facebook chưa có mật khẩu: đặt qua link Quên mật khẩu gửi tới email của tài khoản. */
function SetPasswordButton({ email }: { email: string }) {
  const [state, setState] = useState<"idle" | "busy" | "sent" | "error">("idle");
  async function send() {
    setState("busy");
    try {
      await forgotPassword(email);
      setState("sent");
    } catch {
      setState("error");
    }
  }
  if (state === "sent") return <span role="status" className="text-[13px] text-pos">Đã gửi link tới email.</span>;
  return (
    <>
      {state === "error" && <span role="alert" className="text-[13px] text-neg">Chưa gửi được.</span>}
      <PillButton disabled={state === "busy"} onClick={() => void send()}>
        {state === "error" ? "Gửi lại link" : state === "busy" ? "Đang gửi…" : "Đặt mật khẩu"}
      </PillButton>
    </>
  );
}

function LoginSection({ account, mfa, mfaPrompt, googleResult, facebookResult }: {
  account: AccountInfo; mfa: MfaStatus; mfaPrompt: boolean; googleResult: string | null; facebookResult: string | null;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const methods = [account.has_password && "Email và mật khẩu", account.google?.linked && "Google", account.facebook?.linked && "Facebook"].filter(Boolean).join(", ");
  return (
    <SettingsSection title="Đăng nhập" id="bao-mat">
      {mfa.available && <MfaPanel status={mfa} prompt={mfaPrompt} />}
      <SettingRow title="Phương thức đăng nhập" value={methods || "Chưa có"} />
      <SettingRow
        title="Mật khẩu"
        note={!account.has_password
          ? "Chưa có mật khẩu. Đặt mật khẩu qua link gửi tới email."
          : !account.can_change_password ? "Mật khẩu admin đặt bằng scripts/set_password.py trên máy chủ." : undefined}
        actions={account.can_change_password
          ? <PillButton onClick={() => { setEditing(true); setNotice(null); }}>Đổi mật khẩu</PillButton>
          : !account.has_password && account.email ? <SetPasswordButton email={account.email} /> : undefined}
      >
        {notice && <p role="status" className="m-0 text-pos">{notice}</p>}
      </SettingRow>
      <IdentityRow provider="google" account={account} result={googleResult} />
      <IdentityRow provider="facebook" account={account} result={facebookResult} />
      {editing && (
        <PasswordDialog
          onClose={() => setEditing(false)}
          onDone={() => {
            setEditing(false);
            setNotice("Đã đổi mật khẩu. Các thiết bị khác đã bị đăng xuất.");
            router.refresh();
          }}
        />
      )}
    </SettingsSection>
  );
}

const noSubscribe = () => () => {};

function SessionSection({ sessions }: { sessions: NonNullable<AccountInfo["sessions"]> }) {
  const router = useRouter();
  const { logout, busy: leaving } = useLogout();
  const device = useSyncExternalStore(noSubscribe, () => deviceName(navigator.userAgent), () => "");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const others = Math.max(0, sessions.count - 1);

  async function closeOthers() {
    setBusy(true);
    setError(null);
    try {
      const r = await logoutOtherSessions();
      setNotice(r.closed ? `Đã đăng xuất ${fmtInt(r.closed)} phiên khác.` : "Không còn phiên nào khác.");
      setConfirming(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không đăng xuất được. Thử lại sau.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SettingsSection title="Phiên đăng nhập">
      <SettingRow title="Thiết bị này" note={sessions.current_expires && `Phiên hết hạn ${fmtDate(sessions.current_expires)}`} value={device} />
      <SettingRow
        title="Các thiết bị khác"
        note={others ? `${fmtInt(others)} phiên đang mở` : "Không có phiên nào khác"}
        actions={<PillButton disabled={!others} onClick={() => { setConfirming(true); setNotice(null); }}>Đăng xuất thiết bị khác</PillButton>}
      >
        {notice && <p role="status" className="m-0 text-pos">{notice}</p>}
      </SettingRow>
      <SettingRow title="Đăng xuất khỏi thiết bị này" actions={<PillButton disabled={leaving} onClick={() => void logout()}>Đăng xuất</PillButton>} />
      {confirming && (
        <ConfirmDialog
          title="Đăng xuất thiết bị khác?"
          body="Phiên trên thiết bị này được giữ lại. Các thiết bị khác phải đăng nhập lại."
          confirm="Đăng xuất"
          busy={busy}
          error={error}
          onConfirm={() => void closeOthers()}
          onClose={() => { setConfirming(false); setError(null); }}
        />
      )}
    </SettingsSection>
  );
}

function LegalSection({ consent }: { consent: ConsentStatus }) {
  // Lần đồng ý gần nhất của từng văn bản (history xếp theo thời gian)
  const latest = new Map(consent.history.map((h) => [h.doc, h]));
  return (
    <SettingsSection title="Điều khoản và dữ liệu" id="dieu-khoan" hint="Token kết nối dịch vụ ngoài (DNSE, OAuth) được mã hóa và không bao giờ hiện lại giá trị.">
      {LEGAL_PAGES.map((p) => {
        const h = latest.get(p.slug);
        return (
          <SettingRow
            key={p.slug}
            title={<Link href={p.href} className="text-fg underline decoration-line-strong max-md:-my-3 max-md:inline-block max-md:py-3 underline-offset-4 hover:decoration-fg">{p.label}</Link>}
            value={h ? `Đã đồng ý bản ${fmtInt(h.version)} · ${fmtDate(h.accepted_at)}` : "Chưa ghi nhận đồng ý"}
          />
        );
      })}
    </SettingsSection>
  );
}

/** /tai-khoan/bao-mat. `googleResult`, `facebookResult`: tham số FastAPI gắn khi chuyển về sau liên kết. */
export function SecurityView({ account, consent, mfa, mfaPrompt, googleResult = null, facebookResult = null }: {
  account: AccountInfo;
  consent: ConsentStatus;
  mfa: MfaStatus;
  mfaPrompt: boolean;
  googleResult?: string | null;
  facebookResult?: string | null;
}) {
  return (
    <>
      {account.enabled && account.sessions ? (
        <>
          <LoginSection account={account} mfa={mfa} mfaPrompt={mfaPrompt} googleResult={googleResult} facebookResult={facebookResult} />
          <SessionSection sessions={account.sessions} />
        </>
      ) : (
        <SettingsSection title="Đăng nhập" id="bao-mat">
          <SettingRow title="Chưa bật đăng nhập" note="Máy chủ chưa bật đăng nhập nên không có mật khẩu, phiên đăng nhập hay xác thực hai lớp." />
        </SettingsSection>
      )}
      <LegalSection consent={consent} />
    </>
  );
}
