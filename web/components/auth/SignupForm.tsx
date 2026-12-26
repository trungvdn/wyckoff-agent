"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ApiError, facebookStartHref, googleStartHref, signup } from "@/lib/api";
import { rememberShare } from "./GoogleSignup";
import { ACTIVATE_HREF, LEGAL_PAGES, LOGIN_HREF, PAPER_BOARD_HREF } from "@/lib/market";
import type { LegalDocSummary } from "@/lib/types";
import { AuthField } from "./AuthField";
import { AUTH_CTA, AuthDivider, AuthShell, LINK, MIN_PASSWORD, PasswordMeter, SocialButtons } from "./AuthShell";
import { CheckEmail } from "./CheckEmail";

/** Đăng ký: email, mật khẩu, đồng ý ba văn bản bản hiện hành (#40). `needInvite` (#98): chế độ mã
 *  mời, đăng ký xong sang thẳng /kich-hoat; mã tự gửi tới email, nhập đúng là xác minh email luôn. Chế độ mở thì chờ
 *  mở link xác minh. */
export function SignupForm({ needInvite, docs, trial = false, share = "", google = false, facebook = false }: { needInvite: boolean; docs: LegalDocSummary[]; trial?: boolean; share?: string; google?: boolean; facebook?: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const mismatch = confirm !== "" && confirm !== password;
  const ready = agreed && password.length >= MIN_PASSWORD && confirm === password && email.trim() !== "";

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError("");
    try {
      const r = await signup(email.trim(), password, Object.fromEntries(docs.map((d) => [d.slug, d.version])), share);
      // Giữ nút ở trạng thái chờ tới khi trang nhập mã hiện
      if (r.activation_required) { router.push(ACTIVATE_HREF); return; }
      setPassword("");
      setConfirm("");
      setBusy(false);
      setSentTo(email.trim());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không đăng ký được. Thử lại sau.");
      setBusy(false);
    }
  }

  if (sentTo) return <CheckEmail email={sentTo} />;

  return (
    <AuthShell
      titleId="signup-title"
      title="Tạo tài khoản mới"
      lead={trial
        ? "Đăng ký miễn phí để giữ danh mục giả lập qua ngày mai. Lệnh bạn đã đặt khi chơi thử được chuyển sang tài khoản sau khi nhập mã gửi tới email."
        : needInvite ? <span className="mx-auto block max-w-[310px] leading-relaxed">Paper2Pro đang thử nghiệm với nhóm nhỏ. Bấm đăng ký xong, mã mời được gửi tới email của bạn để nhập ở bước tiếp theo.</span> : undefined}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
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
          autoFocus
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
      <SocialButtons googleHref={google ? googleStartHref("login") : null} facebookHref={facebook ? facebookStartHref("login") : null} onGoogle={() => rememberShare(share)} />
      <p className="m-0 flex flex-wrap justify-center gap-x-4 gap-y-2 text-sm text-muted">
        <span>Đã có tài khoản? <Link href={LOGIN_HREF} className={`font-semibold ${LINK}`}>Đăng nhập</Link></span>
        {trial && <Link href={PAPER_BOARD_HREF} className={LINK}>Quay lại chơi thử</Link>}
      </p>
    </AuthShell>
  );
}
