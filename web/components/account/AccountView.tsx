"use client";

// Trang Tài khoản > Tổng quan (#50): mọi số liệu do API trả (/api/account, /api/subscription, /api/usage, /api/legal/consent).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { MfaPanel } from "@/components/account/MfaPanel";
import { googleMessage } from "@/components/auth/AuthShell";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { FEATURE_LABEL } from "@/components/billing/BillingView";
import { Button } from "@/components/ui/Button";
import { Card, cx } from "@/components/ui/Card";
import { ApiError, changePassword, forgotPassword, googleStartHref, logoutOtherSessions, unlinkGoogle } from "@/lib/api";
import { fmtDate, fmtInt } from "@/lib/format";
import { ACCOUNT_HREF, BILLING_HREF, LEGAL_PAGES, PORTFOLIO_HREF, WATCHLIST_HREF } from "@/lib/market";
import type { AccountInfo, AskQuota, ConsentStatus, MfaStatus, PlanFeature, SubscriptionWithAccess } from "@/lib/types";

const INPUT = "h-11 w-full rounded-lg border border-line-strong bg-sunken px-3 text-sm text-fg outline-none focus:border-pos";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="m-0 min-w-0 break-words">{children}</dd>
    </div>
  );
}

function Tile({ label, value, children }: { label: string; value: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-[10px] border border-line bg-sunken p-3">
      <span className="text-xs text-muted">{label}</span>
      <b className="font-semibold">{value}</b>
      {children}
    </div>
  );
}

const ofLimit = (n: number, max: number | null) => (max == null ? fmtInt(n) : `${fmtInt(n)} / ${fmtInt(max)}`);

function InfoCard({ account }: { account: AccountInfo }) {
  if (!account.enabled) {
    return (
      <Card labelledBy="tk-thong-tin">
        <h2 id="tk-thong-tin" className="m-0 text-base font-semibold">Thông tin tài khoản</h2>
        <p className="m-0 text-sm text-muted">Máy chủ chưa bật đăng nhập nên chỉ chạy trên máy này, không có tài khoản riêng (docs/accounts.md).</p>
      </Card>
    );
  }
  return (
    <Card labelledBy="tk-thong-tin">
      <h2 id="tk-thong-tin" className="m-0 text-base font-semibold">Thông tin tài khoản</h2>
      <dl className="m-0 grid gap-x-6 gap-y-3.5 text-sm sm:grid-cols-2">
        <Row label={account.email ? "Email đăng nhập" : "Tên đăng nhập"}>
          {account.email ?? account.login}
          {account.verified_at && <span className="ml-2 rounded-md bg-pos-soft px-1.5 py-0.5 text-2xs font-semibold text-pos-hover">Đã xác minh</span>}
        </Row>
        <Row label="Vai trò">{account.role === "admin" ? "Quản trị viên" : "Người dùng"}</Row>
        <Row label="Ngày tạo"><span className="font-mono">{fmtDate(account.created)}</span></Row>
        <Row label="Đăng nhập bằng">
          {[account.has_password && "Email và mật khẩu", account.google?.linked && "Google"].filter(Boolean).join(", ") || "—"}
        </Row>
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
  const salesOpen = sub.sales_open === true;   // chưa mở bán: ẩn nút chọn gói, thẻ gói đang dùng và link hóa đơn
  const pct = day.limit ? Math.min(100, Math.round((day.used / day.limit) * 100)) : 0;
  return (
    <Card labelledBy="tk-goi">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="tk-goi" className="m-0 text-base font-semibold">{salesOpen ? "Gói dịch vụ" : "Hạn mức sử dụng"}</h2>
        {salesOpen && <Link href={BILLING_HREF} className="inline-flex h-11 items-center rounded-lg bg-pos px-[18px] text-sm font-semibold text-on-pos transition-colors hover:bg-pos-hover">
          {sub.status === "none" ? "Chọn gói" : "Gia hạn hoặc đổi gói"}
        </Link>}
      </div>
      <div className={cx("grid gap-3 text-sm", salesOpen ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
        {salesOpen && <Tile
          label="Gói đang dùng"
          value={sub.status === "none" ? (quota.tier === "admin" ? "Quản trị viên" : "Chưa có gói") : sub.plan_name}
        >
          {sub.status !== "none" && (
            <span className={cx("text-xs", warn ? "text-event" : "text-muted")}>
              {sub.status === "expired" ? "Đã hết hạn" : "Hết hạn"} <span className="font-mono">{fmtDate(sub.end)}</span>
              {sub.status !== "expired" && <> · còn {fmtInt(sub.days_left)} ngày</>}
            </span>
          )}
        </Tile>}
        <Tile label="Hỏi Agent hôm nay" value={<span className="font-mono">{quota.unlimited || day.limit == null ? `${fmtInt(day.used)} lượt` : `${fmtInt(day.used)} / ${fmtInt(day.limit)} lượt`}</span>}>
          {quota.unlimited || day.limit == null ? (
            <span className="text-xs text-muted">Không giới hạn</span>
          ) : (
            <span aria-hidden="true" className="block h-1.5 overflow-hidden rounded-full bg-line">
              <span className="block h-1.5 bg-pos" style={{ width: `${pct}%` }} />
            </span>
          )}
        </Tile>
        <Tile label="Nắm giữ · Theo dõi" value={<span className="font-mono">{ofLimit(account.holdings, a.portfolio_max)} · {ofLimit(account.watchlist, a.watchlist_max)} mã</span>}>
          <span className="text-xs text-muted">
            <Link href={PORTFOLIO_HREF} className="text-pos underline">Nắm giữ</Link>{" · "}
            <Link href={WATCHLIST_HREF} className="text-pos underline">Theo dõi</Link>
          </span>
        </Tile>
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

/** Đăng nhập bằng Google (#34): liên kết (điều hướng qua Google rồi về đây với `?google=`), hủy liên kết khi đã có
 *  mật khẩu. Kết quả trả về hiện ở dòng thông báo cố định chiều cao dưới mục. */
function GoogleRow({ account, result }: { account: AccountInfo; result: string | null }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(result && result !== "da-lien-ket" && result !== "da-xac-nhan" ? googleMessage(result) : null);
  const [notice, setNotice] = useState<string | null>(result === "da-lien-ket" ? "Đã liên kết Google." : null);
  const g = account.google;
  if (!g || (!g.available && !g.linked)) return null;

  async function unlink() {
    setBusy(true);
    setError(null);
    try {
      await unlinkGoogle();
      setConfirming(false);
      setNotice("Đã hủy liên kết Google.");
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không hủy được liên kết. Thử lại sau.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <span>Google</span>
          <span className="break-words text-xs text-muted">
            {g.linked
              ? <>Đã liên kết <b className="font-semibold text-fg-2">{g.linked.email}</b> ngày <span className="font-mono">{fmtDate(g.linked.linked_at)}</span></>
              : "Chưa liên kết. Liên kết để đăng nhập bằng một lần bấm."}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!g.linked && g.available && (
            <a href={googleStartHref("link", ACCOUNT_HREF)} className="inline-flex h-11 items-center rounded-lg border border-line-strong px-[18px] font-medium text-fg no-underline transition-colors hover:border-pos">
              Liên kết Google
            </a>
          )}
          {g.linked && (confirming ? (
            <>
              <span className="text-muted">Hủy liên kết?</span>
              <Button variant="ghost" disabled={busy} onClick={() => void unlink()}>Hủy liên kết</Button>
              <Button variant="ghost" disabled={busy} onClick={() => setConfirming(false)}>Giữ lại</Button>
            </>
          ) : (
            <Button
              variant="ghost"
              disabled={!account.has_password}
              title={account.has_password ? undefined : "Đặt mật khẩu trước khi hủy liên kết"}
              onClick={() => { setConfirming(true); setNotice(null); }}
            >
              Hủy liên kết
            </Button>
          ))}
        </div>
      </div>
      {notice && <p role="status" className="m-0 text-sm text-pos">{notice}</p>}
      {error && <p role="alert" className="m-0 text-sm text-neg">{error}</p>}
    </div>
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
  if (state === "sent") return <span role="status" className="text-xs text-pos">Đã gửi link đặt mật khẩu tới email.</span>;
  return (
    <Button variant="ghost" disabled={state === "busy"} onClick={() => void send()}>
      {state === "error" ? "Gửi lại link" : state === "busy" ? "Đang gửi…" : "Đặt mật khẩu"}
    </Button>
  );
}

function SecurityCard({ account, mfa, mfaPrompt, googleResult }: { account: AccountInfo; mfa: MfaStatus; mfaPrompt: boolean; googleResult: string | null }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmOthers, setConfirmOthers] = useState(false);
  const [busy, setBusy] = useState(false);
  const sessions = account.sessions;
  if (!account.enabled || !sessions) return null;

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
    <Card id="bao-mat" labelledBy="tk-bao-mat" className="scroll-mt-4">
      <h2 id="tk-bao-mat" className="m-0 text-base font-semibold">Bảo mật</h2>
      <MfaPanel status={mfa} prompt={mfaPrompt} />
      <div className="flex flex-wrap items-start justify-between gap-3 border-t border-line pt-3 text-sm">
        <div className="flex flex-col">
          <span>Mật khẩu</span>
          <span className="text-xs text-muted">
            {!account.has_password
              ? "Chưa có mật khẩu: tài khoản đăng nhập bằng Google. Đặt mật khẩu qua link gửi tới email."
              : account.can_change_password
                ? "Cần mật khẩu hiện tại. Đổi xong thì các thiết bị khác bị đăng xuất."
                : "Mật khẩu admin đặt bằng scripts/set_password.py trên máy chủ."}
          </span>
        </div>
        {account.can_change_password && !editing && (
          <Button variant="ghost" onClick={() => { setEditing(true); setNotice(null); }}>Đổi mật khẩu</Button>
        )}
        {!account.has_password && account.email && <SetPasswordButton email={account.email} />}
      </div>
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
      <GoogleRow account={account} result={googleResult} />
      <div className="flex flex-wrap items-start justify-between gap-3 border-t border-line pt-3 text-sm">
        <div className="flex flex-col">
          <span>Phiên đăng nhập</span>
          <span className="text-xs text-muted">
            {fmtInt(sessions.count)} phiên đang mở
            {sessions.current_expires && <> · phiên này hết hạn <span className="font-mono">{fmtDate(sessions.current_expires)}</span></>}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {confirmOthers ? (
            <>
              <span className="text-muted">Đăng xuất mọi thiết bị khác?</span>
              <Button variant="ghost" disabled={busy} onClick={() => void closeOthers()}>Đăng xuất</Button>
              <Button variant="ghost" disabled={busy} onClick={() => setConfirmOthers(false)}>Giữ lại</Button>
            </>
          ) : (
            <Button variant="ghost" disabled={sessions.count <= 1} onClick={() => setConfirmOthers(true)}>Đăng xuất thiết bị khác</Button>
          )}
          <LogoutButton className="border border-line-strong" />
        </div>
      </div>
      {notice && <p role="status" className="m-0 text-sm text-pos">{notice}</p>}
      {error && <p role="alert" className="m-0 text-sm text-neg">{error}</p>}
    </Card>
  );
}

function LegalCard({ consent }: { consent: ConsentStatus }) {
  // Lần đồng ý gần nhất của từng văn bản (history xếp theo thời gian)
  const latest = new Map(consent.history.map((h) => [h.doc, h]));
  return (
    <Card id="dieu-khoan" labelledBy="tk-dieu-khoan" className="scroll-mt-4">
      <h2 id="tk-dieu-khoan" className="m-0 text-base font-semibold">Điều khoản và dữ liệu</h2>
      <ul className="m-0 flex list-none flex-col gap-2 p-0 text-sm">
        {LEGAL_PAGES.map((p) => {
          const h = latest.get(p.slug);
          return (
            <li key={p.slug} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <Link href={p.href} className="text-pos underline">{p.label}</Link>
              <span className="text-xs text-muted">
                {h ? <>Đã đồng ý bản {fmtInt(h.version)} ngày <span className="font-mono">{fmtDate(h.accepted_at)}</span></> : "Chưa ghi nhận đồng ý"}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="m-0 text-xs text-muted">Token kết nối dịch vụ ngoài (DNSE, OAuth) được mã hóa và không bao giờ hiện lại giá trị.</p>
    </Card>
  );
}

export function AccountView({ account, sub, quota, consent, mfa, mfaPrompt, googleResult = null }: {
  account: AccountInfo;
  sub: SubscriptionWithAccess;
  quota: AskQuota;
  consent: ConsentStatus;
  mfa: MfaStatus;
  mfaPrompt: boolean;
  /** `?google=` khi FastAPI chuyển về sau liên kết Google (#34) */
  googleResult?: string | null;
}) {
  return (
    <main className="flex max-w-[880px] flex-col gap-4 sm:gap-5">
      <InfoCard account={account} />
      <PlanCard account={account} sub={sub} quota={quota} />
      <SecurityCard account={account} mfa={mfa} mfaPrompt={mfaPrompt} googleResult={googleResult} />
      <LegalCard consent={consent} />
    </main>
  );
}
