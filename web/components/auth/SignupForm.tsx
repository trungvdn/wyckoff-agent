"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ApiError, googleStartHref, requestInvite, signup } from "@/lib/api";
import { rememberShare } from "./GoogleSignup";
import { LEGAL_PAGES, LOGIN_HREF, PAPER_BOARD_HREF } from "@/lib/market";
import type { LegalDocSummary } from "@/lib/types";
import { AuthField } from "./AuthField";
import { AUTH_CTA, AuthDivider, AuthShell, FIELD, LABEL, LINK, MIN_PASSWORD, PasswordMeter, SocialButtons } from "./AuthShell";
import { CheckEmail } from "./CheckEmail";

/** Xin mã mời (#59): ghi yêu cầu chờ admin duyệt; duyệt xong mã gửi qua email. Phản hồi như nhau với mọi email. */
function RequestInvite({ onBack }: { onBack: () => void }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!email.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      await requestInvite(email.trim());
      setSentTo(email.trim());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không gửi được yêu cầu. Thử lại sau.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      titleId="invite-request-title"
      title="Xin mã mời"
      lead="Nhập email của bạn. Khi admin duyệt, mã mời được gửi tới email này; tài khoản mới được dùng thử gói Khách mời."
    >
      {sentTo ? (
        <p role="status" className="m-0 leading-relaxed text-fg-2">
          Đã ghi nhận yêu cầu cho <b className="font-semibold text-fg">{sentTo}</b>. Khi được duyệt, bạn sẽ nhận email có mã mời
          (dùng một lần, có hạn). Không thấy email thì kiểm tra thư mục Spam.
        </p>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <label className={LABEL}>
            Email
            <input
              name="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={254}
              required
              autoFocus
              className={FIELD}
            />
          </label>
          {error && <p role="alert" className="m-0 text-sm text-neg">{error}</p>}
          <button type="submit" disabled={!email.trim() || busy} className={AUTH_CTA}>{busy ? "Đang gửi…" : "Gửi yêu cầu"}</button>
        </form>
      )}
      <p className="m-0 text-[13px] text-muted">
        Đã có mã? <button type="button" onClick={onBack} className={`${LINK} cursor-pointer`}>Đăng ký</button>
      </p>
    </AuthShell>
  );
}

/** Đăng ký: mã mời (khi cần), email, mật khẩu, đồng ý ba văn bản bản hiện hành (#40). Xong thì chờ xác minh email.
 *  `initialInvite`: mã trong link của email duyệt yêu cầu (`/dang-ky?invite=`, #59). */
export function SignupForm({ needInvite, docs, initialInvite = "", trial = false, share = "", google = false }: { needInvite: boolean; docs: LegalDocSummary[]; initialInvite?: string; trial?: boolean; share?: string; google?: boolean }) {
  const [asking, setAsking] = useState(false);
  const [invite, setInvite] = useState(initialInvite.toUpperCase());
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const mismatch = confirm !== "" && confirm !== password;
  const ready = agreed && password.length >= MIN_PASSWORD && confirm === password && email.trim() !== "" && (!needInvite || invite.trim() !== "");

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError("");
    try {
      await signup(email.trim(), password, invite.trim(), Object.fromEntries(docs.map((d) => [d.slug, d.version])), share);
      setPassword("");
      setConfirm("");
      setSentTo(email.trim());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không đăng ký được. Thử lại sau.");
    } finally {
      setBusy(false);
    }
  }

  if (sentTo) return <CheckEmail email={sentTo} />;
  if (asking) return <RequestInvite onBack={() => setAsking(false)} />;

  return (
    <AuthShell
      titleId="signup-title"
      title="Tạo tài khoản mới"
      lead={trial
        ? "Đăng ký miễn phí để giữ danh mục giả lập qua ngày mai. Lệnh bạn đã đặt khi chơi thử được chuyển sang tài khoản sau khi xác minh email."
        : needInvite ? "Mamola đang dùng thử với nhóm nhỏ, cần mã mời để đăng ký." : undefined}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        {needInvite && (
          <label className={LABEL}>
            Mã mời
            <input
              name="invite"
              value={invite}
              onChange={(e) => setInvite(e.target.value.toUpperCase())}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={40}
              required
              autoFocus={!initialInvite}
              placeholder="WYK-XXXX-XXXX"
              className={`${FIELD} h-12 rounded-xl font-mono tracking-wider`}
            />
            <span>
              Chưa có mã?{" "}
              <button type="button" onClick={() => setAsking(true)} className={`${LINK} cursor-pointer`}>Xin mã mời qua email</button>
            </span>
          </label>
        )}
        <AuthField
          label="Email"
          icon="mail"
          name="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={254}
          required
          autoFocus={!needInvite || Boolean(initialInvite)}
        />
        <AuthField
          label="Mật khẩu"
          icon="lock"
          password
          name="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={`Mật khẩu (từ ${MIN_PASSWORD} ký tự)`}
          autoComplete="new-password"
          maxLength={256}
          required
          hint={<PasswordMeter length={password.length} min={MIN_PASSWORD} />}
        />
        <AuthField
          label="Xác nhận mật khẩu"
          icon="lock"
          password
          name="password-confirm"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          placeholder="Xác nhận mật khẩu"
          autoComplete="new-password"
          maxLength={256}
          required
          aria-invalid={mismatch}
          hint={<span className={`min-h-4 text-xs text-neg ${mismatch ? "" : "invisible"}`} aria-live="polite">{mismatch ? "Mật khẩu xác nhận chưa khớp." : ""}</span>}
        />
        <label className="flex cursor-pointer items-start gap-3 leading-relaxed text-fg-2">
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-1 size-4 flex-none accent-pos" />
          <span>
            Tôi đồng ý với{" "}
            {LEGAL_PAGES.map((p, i) => (
              <span key={p.slug}>
                <Link href={p.href} target="_blank" className={LINK}>{p.label}</Link>
                {i < LEGAL_PAGES.length - 2 ? ", " : i === LEGAL_PAGES.length - 2 ? " và " : "."}
              </span>
            ))}
          </span>
        </label>
        {error && <p role="alert" className="m-0 text-sm text-neg">{error}</p>}
        <button type="submit" disabled={!ready || busy} className={AUTH_CTA}>{busy ? "Đang tạo tài khoản…" : "Đăng ký ngay"}</button>
      </form>
      <AuthDivider>Hoặc đăng ký nhanh với</AuthDivider>
      {/* Google (#34) không cần mã mời: email đã được Google xác minh */}
      <SocialButtons googleHref={google ? googleStartHref("login") : null} onGoogle={() => rememberShare(share)} />
      <p className="m-0 flex flex-wrap justify-center gap-x-4 gap-y-2 text-sm text-muted">
        <span>Đã có tài khoản? <Link href={LOGIN_HREF} className={`font-semibold ${LINK}`}>Đăng nhập</Link></span>
        {trial && <Link href={PAPER_BOARD_HREF} className={LINK}>Quay lại chơi thử</Link>}
      </p>
    </AuthShell>
  );
}
