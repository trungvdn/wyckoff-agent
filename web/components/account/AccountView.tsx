"use client";

// Trang Tài khoản (#50): Hồ sơ & Tổng quan (`AccountView`: hồ sơ, thông tin, hạn mức) và Bảo mật & Phiên đăng nhập
// (`SecurityView`: hai lớp, mật khẩu, Google, phiên, điều khoản). Mọi số liệu do API trả (/api/account, /api/subscription,
// /api/usage, /api/account/profile, /api/legal/consent).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { MfaPanel } from "@/components/account/MfaPanel";
import { ProfileEditor } from "@/components/account/ProfileEditor";
import { ACTION_BUTTON, SettingRow } from "@/components/account/SettingRow";
import { facebookMessage, googleMessage } from "@/components/auth/AuthShell";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { FEATURE_LABEL } from "@/components/billing/BillingView";
import { Button } from "@/components/ui/Button";
import { Card, cx } from "@/components/ui/Card";
import { ApiError, changePassword, forgotPassword, facebookStartHref, googleStartHref, logoutOtherSessions, unlinkFacebook, unlinkGoogle } from "@/lib/api";
import { fmtDate, fmtInt } from "@/lib/format";
import { ACCOUNT_SECURITY_HREF, BILLING_HREF, LEGAL_PAGES, PORTFOLIO_HREF, WATCHLIST_HREF } from "@/lib/market";
import type { AccountInfo, AskQuota, ConsentStatus, MfaStatus, PlanFeature, ProfileResponse, SubscriptionWithAccess } from "@/lib/types";

const INPUT = "h-11 w-full rounded-lg border border-line-strong bg-sunken px-3 text-sm text-fg outline-none focus:border-pos";

/** Ô thông tin trong lưới 2 cột đều nhau của thẻ Thông tin tài khoản. */
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-[10px] border border-line bg-sunken px-3 py-2.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="m-0 flex min-h-6 min-w-0 flex-wrap items-center gap-x-2 gap-y-1 break-words text-fg">{children}</dd>
    </div>
  );
}

/** Thanh tiến độ hạn mức: xanh ngọc, từ 80% chuyển màu cảnh báo; `max` null (không giới hạn) thì rãnh trống. */
function Meter({ used, max, label }: { used: number; max: number | null; label: string }) {
  const pct = max ? Math.min(100, Math.round((used / max) * 100)) : 0;
  return (
    <span
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max ?? undefined}
      aria-valuenow={used}
      aria-valuetext={max == null ? `${fmtInt(used)}, không giới hạn` : `${fmtInt(used)} trên ${fmtInt(max)}`}
      className="block h-2 overflow-hidden rounded-full bg-line"
    >
      <span className={cx("block h-2 rounded-full transition-[width] duration-300", pct >= 80 ? "bg-notice-warn" : "bg-pos")} style={{ width: `${pct}%` }} />
    </span>
  );
}

/** Ô hạn mức: tiêu đề, số chính, thanh tiến độ, chú thích; hai ô cùng chiều cao. */
function QuotaTile({ title, value, children, foot }: { title: string; value: ReactNode; children: ReactNode; foot: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2.5 rounded-[10px] border border-line bg-sunken p-4">
      <span className="text-xs font-medium text-muted">{title}</span>
      <b className="font-mono text-lg font-semibold text-fg tabular-nums">{value}</b>
      <div className="flex flex-col gap-2">{children}</div>
      <span className="mt-auto text-xs text-muted">{foot}</span>
    </div>
  );
}

const ofLimit = (n: number, max: number | null) => (max == null ? fmtInt(n) : `${fmtInt(n)} / ${fmtInt(max)}`);

function InfoCard({ account, profile }: { account: AccountInfo; profile: ProfileResponse | null }) {
  if (!account.enabled) {
    return (
      <Card labelledBy="tk-thong-tin">
        <h2 id="tk-thong-tin" className="m-0 text-base font-semibold">Thông tin tài khoản</h2>
        <p className="m-0 text-sm text-muted">Máy chủ chưa bật đăng nhập nên chỉ chạy trên máy này, không có tài khoản riêng (docs/accounts.md).</p>
      </Card>
    );
  }
  const methods = [account.has_password && "Email và mật khẩu", account.google?.linked && "Google", account.facebook?.linked && "Facebook"].filter(Boolean).join(", ");
  return (
    <Card labelledBy="tk-thong-tin" className="gap-4">
      <h2 id="tk-thong-tin" className="m-0 text-base font-semibold">Thông tin tài khoản</h2>
      {profile && <ProfileEditor initial={profile} login={account.email ?? account.login} />}
      <dl className="m-0 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
        <Field label={account.email ? "Email đăng nhập" : "Tên đăng nhập"}>
          <span className="min-w-0 break-all">{account.email ?? account.login}</span>
          {account.verified_at && <span className="rounded-md bg-pos-soft px-1.5 py-0.5 text-2xs font-semibold text-pos-hover">Đã xác minh</span>}
        </Field>
        <Field label="Ngày tham gia"><span className="font-mono tabular-nums">{account.created ? fmtDate(account.created) : "—"}</span></Field>
        <Field label="Vai trò">{account.role === "admin" ? "Quản trị viên" : "Người dùng"}</Field>
        <Field label="Phương thức đăng nhập">{methods || "Chưa có"}</Field>
      </dl>
    </Card>
  );
}

function PlanCard({ account, sub, quota }: { account: AccountInfo; sub: SubscriptionWithAccess; quota: AskQuota }) {
  const warn = sub.status === "expiring" || sub.status === "expired";
  const a = sub.access;
  const opened = [
    ...(Object.keys(FEATURE_LABEL) as PlanFeature[]).filter((f) => a.features[f]).map((f) => FEATURE_LABEL[f]),
    a.course_chapters == null ? "toàn bộ khóa học" : a.course_chapters.length ? `khóa học chương ${a.course_chapters.join(", ")}` : null,
  ].filter(Boolean);
  const day = quota.day;
  const salesOpen = sub.sales_open === true;   // chưa mở bán: ẩn nút chọn gói, gói đang dùng và link hóa đơn
  const askUnlimited = quota.unlimited || day.limit == null;
  return (
    <Card labelledBy="tk-goi" className="gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id="tk-goi" className="m-0 text-base font-semibold">Hạn mức sử dụng</h2>
          {salesOpen && (
            <span className={cx("text-xs", warn ? "text-event" : "text-muted")}>
              {sub.status === "none" ? (quota.tier === "admin" ? "Quản trị viên" : "Chưa có gói") : <>
                {sub.plan_name} · {sub.status === "expired" ? "đã hết hạn" : "hết hạn"} <span className="font-mono tabular-nums">{fmtDate(sub.end)}</span>
                {sub.status !== "expired" && <> · còn <span className="tabular-nums">{fmtInt(sub.days_left)}</span> ngày</>}
              </>}
            </span>
          )}
        </div>
        {salesOpen && <Link href={BILLING_HREF} className="inline-flex h-11 items-center rounded-lg bg-pos px-[18px] text-sm font-semibold text-on-pos transition-colors hover:bg-pos-hover">
          {sub.status === "none" ? "Chọn gói" : "Gia hạn hoặc đổi gói"}
        </Link>}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <QuotaTile
          title="Hỏi AI trong ngày"
          value={askUnlimited ? `${fmtInt(day.used)} lượt` : `${fmtInt(day.used)} / ${fmtInt(day.limit ?? 0)} lượt`}
          foot={askUnlimited ? "Không giới hạn số lượt" : <>Còn <span className="tabular-nums">{fmtInt(day.remaining ?? 0)}</span> lượt · đặt lại 00:00 mỗi ngày</>}
        >
          <Meter used={day.used} max={askUnlimited ? null : day.limit} label="Lượt hỏi AI hôm nay" />
        </QuotaTile>
        <QuotaTile
          title="Hạn mức danh mục & theo dõi"
          value={<>{ofLimit(account.holdings, a.portfolio_max)} <span className="font-sans text-sm font-normal text-muted">nắm giữ</span> · {ofLimit(account.watchlist, a.watchlist_max)} <span className="font-sans text-sm font-normal text-muted">mã</span></>}
          foot={<>
            <Link href={PORTFOLIO_HREF} className="text-pos underline">Nắm giữ</Link>{" · "}
            <Link href={WATCHLIST_HREF} className="text-pos underline">Theo dõi</Link>
            {salesOpen && <>{" · "}<Link href={BILLING_HREF} className="font-semibold text-pos underline">Nâng cấp hạn mức</Link></>}
          </>}
        >
          <div className="grid grid-cols-[64px_minmax(0,1fr)] items-center gap-x-3 gap-y-2 text-xs text-muted">
            <span>Nắm giữ</span><Meter used={account.holdings} max={a.portfolio_max} label="Số mã nắm giữ" />
            <span>Theo dõi</span><Meter used={account.watchlist} max={a.watchlist_max} label="Số mã theo dõi" />
          </div>
        </QuotaTile>
      </div>
      <p className="m-0 text-xs text-muted">
        {salesOpen ? (<>
          {opened.length ? `Đã mở: ${opened.join(", ")}.` : "Gói hiện tại chưa mở tính năng cần gói."}{" "}
          Hóa đơn và lịch sử thanh toán ở <Link href={BILLING_HREF} className="text-pos underline">Gói dịch vụ</Link>.
        </>) : "Gói dịch vụ trả phí sắp ra mắt."}
      </p>
    </Card>
  );
}

function PasswordForm({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const ids = useId();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const current = String(form.get("current") ?? "");
    const next = String(form.get("password") ?? "");
    if (next !== String(form.get("confirm") ?? "")) {
      setError("Hai lần nhập mật khẩu mới không khớp.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await changePassword(current, next);
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không đổi được mật khẩu. Thử lại sau.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="flex max-w-[420px] flex-col gap-3 text-sm">
      <label htmlFor={`${ids}-cur`} className="flex flex-col gap-1">
        Mật khẩu hiện tại
        <input id={`${ids}-cur`} name="current" type="password" autoComplete="current-password" required className={INPUT} />
      </label>
      <label htmlFor={`${ids}-new`} className="flex flex-col gap-1">
        Mật khẩu mới
        <input id={`${ids}-new`} name="password" type="password" autoComplete="new-password" required className={INPUT} />
      </label>
      <label htmlFor={`${ids}-cf`} className="flex flex-col gap-1">
        Nhập lại mật khẩu mới
        <input id={`${ids}-cf`} name="confirm" type="password" autoComplete="new-password" required className={INPUT} />
      </label>
      {error && <p role="alert" className="m-0 text-neg">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>{busy ? "Đang lưu…" : "Đổi mật khẩu"}</Button>
        <Button variant="ghost" disabled={busy} onClick={onCancel}>Hủy</Button>
      </div>
    </form>
  );
}

/** Đăng nhập bằng Google (#34): liên kết (điều hướng qua Google rồi về trang Bảo mật với `?google=`), hủy liên kết khi đã
 *  có mật khẩu. Kết quả trả về hiện ở dòng thông báo dưới mục. */
function IdentityRow({ provider, account, result }: { provider: "google" | "facebook"; account: AccountInfo; result: string | null }) {
  const name = provider === "google" ? "Google" : "Facebook";
  const message = provider === "google" ? googleMessage : facebookMessage;
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(result && result !== "da-lien-ket" && result !== "da-xac-nhan" ? message(result) : null);
  const [notice, setNotice] = useState<string | null>(result === "da-lien-ket" ? `Đã liên kết ${name}.` : null);
  const g = provider === "google" ? account.google : account.facebook;
  if (!g || (!g.available && !g.linked)) return null;

  async function unlink() {
    setBusy(true);
    setError(null);
    try {
      await (provider === "google" ? unlinkGoogle() : unlinkFacebook());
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
      note={g.linked
        ? <>Đã liên kết {g.linked.email && <b className="font-semibold text-fg-2">{g.linked.email} </b>}ngày <span className="font-mono tabular-nums">{fmtDate(g.linked.linked_at)}</span></>
        : "Chưa liên kết. Liên kết để đăng nhập bằng một lần bấm."}
      actions={<>
        {!g.linked && g.available && (
          <a href={(provider === "google" ? googleStartHref : facebookStartHref)("link", ACCOUNT_SECURITY_HREF)} className="inline-flex h-11 w-full items-center justify-center rounded-lg border border-line-strong px-[18px] text-sm font-semibold text-fg no-underline transition-colors hover:border-muted">
            Liên kết {name}
          </a>
        )}
        {g.linked && (confirming ? (
          <>
            <span className="text-center text-xs text-muted">Hủy liên kết {name}?</span>
            <Button variant="ghost" disabled={busy} onClick={() => void unlink()} className={ACTION_BUTTON}>Hủy liên kết</Button>
            <Button variant="ghost" disabled={busy} onClick={() => setConfirming(false)} className={ACTION_BUTTON}>Giữ lại</Button>
          </>
        ) : (
          <Button
            variant="ghost"
            disabled={!account.has_password}
            title={account.has_password ? undefined : "Đặt mật khẩu trước khi hủy liên kết"}
            onClick={() => { setConfirming(true); setNotice(null); }}
            className={ACTION_BUTTON}
          >
            Hủy liên kết
          </Button>
        ))}
      </>}
    >
      {notice && <p role="status" className="m-0 text-sm text-pos">{notice}</p>}
      {error && <p role="alert" className="m-0 text-sm text-neg">{error}</p>}
    </SettingRow>
  );
}

/** Tài khoản tạo bằng Google chưa có mật khẩu: đặt qua link Quên mật khẩu gửi tới email của tài khoản. */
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
  if (state === "sent") return <span role="status" className="flex h-11 items-center justify-center text-xs text-pos">Đã gửi link tới email.</span>;
  return (
    <Button variant="ghost" disabled={state === "busy"} onClick={() => void send()} className={ACTION_BUTTON}>
      {state === "error" ? "Gửi lại link" : state === "busy" ? "Đang gửi…" : "Đặt mật khẩu"}
    </Button>
  );
}

function SecurityCard({ account, mfa, mfaPrompt, googleResult, facebookResult }: { account: AccountInfo; mfa: MfaStatus; mfaPrompt: boolean; googleResult: string | null; facebookResult: string | null }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmOthers, setConfirmOthers] = useState(false);
  const [busy, setBusy] = useState(false);
  const sessions = account.sessions;
  if (!account.enabled || !sessions) {
    return (
      <Card labelledBy="tk-bao-mat">
        <h2 id="tk-bao-mat" className="m-0 text-base font-semibold">Bảo mật</h2>
        <p className="m-0 text-sm text-muted">Máy chủ chưa bật đăng nhập nên không có mật khẩu, phiên đăng nhập hay xác thực hai lớp.</p>
      </Card>
    );
  }

  async function closeOthers() {
    setBusy(true);
    setError(null);
    try {
      const r = await logoutOtherSessions();
      setNotice(r.closed ? `Đã đăng xuất ${fmtInt(r.closed)} phiên khác.` : "Không còn phiên nào khác.");
      setConfirmOthers(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không đăng xuất được. Thử lại sau.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card id="bao-mat" labelledBy="tk-bao-mat" className="scroll-mt-4 gap-4">
      <h2 id="tk-bao-mat" className="m-0 text-base font-semibold">Bảo mật</h2>
      <MfaPanel status={mfa} prompt={mfaPrompt} />
      <SettingRow
        divided={mfa.available}
        title="Mật khẩu"
        note={!account.has_password
          ? "Chưa có mật khẩu: tài khoản đăng nhập bằng Google hoặc Facebook. Đặt mật khẩu qua link gửi tới email."
          : account.can_change_password
            ? "Cần mật khẩu hiện tại. Đổi xong thì các thiết bị khác bị đăng xuất."
            : "Mật khẩu admin đặt bằng scripts/set_password.py trên máy chủ."}
        actions={(account.can_change_password && !editing) || (!account.has_password && account.email) ? <>
          {account.can_change_password && !editing && (
            <Button variant="ghost" onClick={() => { setEditing(true); setNotice(null); }} className={ACTION_BUTTON}>Đổi mật khẩu</Button>
          )}
          {!account.has_password && account.email && <SetPasswordButton email={account.email} />}
        </> : undefined}
      >
        {editing && (
          <PasswordForm
            onCancel={() => setEditing(false)}
            onDone={() => {
              setEditing(false);
              setNotice("Đã đổi mật khẩu. Các thiết bị khác đã bị đăng xuất.");
              router.refresh();
            }}
          />
        )}
      </SettingRow>
      <IdentityRow provider="google" account={account} result={googleResult} />
      <IdentityRow provider="facebook" account={account} result={facebookResult} />
      <SettingRow
        title="Phiên đăng nhập"
        note={<>
          <span className="tabular-nums">{fmtInt(sessions.count)}</span> phiên đang mở
          {sessions.current_expires && <> · phiên này hết hạn <span className="font-mono tabular-nums">{fmtDate(sessions.current_expires)}</span></>}
        </>}
        actions={<>
          {confirmOthers ? (
            <>
              <span className="text-center text-xs text-muted">Đăng xuất mọi thiết bị khác?</span>
              <Button variant="ghost" disabled={busy} onClick={() => void closeOthers()} className={ACTION_BUTTON}>Đăng xuất</Button>
              <Button variant="ghost" disabled={busy} onClick={() => setConfirmOthers(false)} className={ACTION_BUTTON}>Giữ lại</Button>
            </>
          ) : (
            <Button variant="ghost" disabled={sessions.count <= 1} onClick={() => setConfirmOthers(true)} className={ACTION_BUTTON}>Đăng xuất thiết bị khác</Button>
          )}
          <LogoutButton className="w-full justify-center border border-line-strong" />
        </>}
      >
        {notice && <p role="status" className="m-0 text-sm text-pos">{notice}</p>}
        {error && <p role="alert" className="m-0 text-sm text-neg">{error}</p>}
      </SettingRow>
    </Card>
  );
}

function LegalCard({ consent }: { consent: ConsentStatus }) {
  // Lần đồng ý gần nhất của từng văn bản (history xếp theo thời gian)
  const latest = new Map(consent.history.map((h) => [h.doc, h]));
  return (
    <Card id="dieu-khoan" labelledBy="tk-dieu-khoan" className="scroll-mt-4">
      <h2 id="tk-dieu-khoan" className="m-0 text-base font-semibold">Điều khoản và dữ liệu</h2>
      <ul className="m-0 flex list-none flex-col p-0 text-sm">
        {LEGAL_PAGES.map((p, i) => {
          const h = latest.get(p.slug);
          return (
            <li key={p.slug} className={cx("grid items-center gap-x-6 gap-y-1 py-2.5 sm:grid-cols-[minmax(0,1fr)_220px]", i > 0 && "border-t border-line")}>
              <Link href={p.href} className="text-pos underline">{p.label}</Link>
              <span className="text-xs text-muted sm:text-right">
                {h ? <>Đã đồng ý bản <span className="tabular-nums">{fmtInt(h.version)}</span> ngày <span className="font-mono tabular-nums">{fmtDate(h.accepted_at)}</span></> : "Chưa ghi nhận đồng ý"}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="m-0 text-xs text-muted">Token kết nối dịch vụ ngoài (DNSE, OAuth) được mã hóa và không bao giờ hiện lại giá trị.</p>
    </Card>
  );
}

/** /tai-khoan: Hồ sơ & Tổng quan. `profile` null khi không đọc được hồ sơ (ẩn phần sửa, phần còn lại vẫn hiện). */
export function AccountView({ account, sub, quota, profile }: {
  account: AccountInfo;
  sub: SubscriptionWithAccess;
  quota: AskQuota;
  profile: ProfileResponse | null;
}) {
  return (
    <main className="flex flex-col gap-4 sm:gap-5">
      <InfoCard account={account} profile={profile} />
      <PlanCard account={account} sub={sub} quota={quota} />
    </main>
  );
}

/** /tai-khoan/bao-mat: Bảo mật & Phiên đăng nhập, Điều khoản và dữ liệu. */
export function SecurityView({ account, consent, mfa, mfaPrompt, googleResult = null, facebookResult = null }: {
  account: AccountInfo;
  consent: ConsentStatus;
  mfa: MfaStatus;
  mfaPrompt: boolean;
  /** `?google=` khi FastAPI chuyển về sau liên kết Google (#34) */
  googleResult?: string | null;
  facebookResult?: string | null;
}) {
  return (
    <main className="flex flex-col gap-4 sm:gap-5">
      <SecurityCard account={account} mfa={mfa} mfaPrompt={mfaPrompt} googleResult={googleResult} facebookResult={facebookResult} />
      <LegalCard consent={consent} />
    </main>
  );
}
