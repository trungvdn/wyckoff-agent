"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ApiError, facebookStartHref, googleStartHref, login, loginMfa, resendVerification } from "@/lib/api";
import { ACTIVATE_HREF, FORGOT_HREF, SIGNUP_HREF, TRIAL_START_HREF } from "@/lib/market";
import { AuthField } from "./AuthField";
import { AUTH_CTA, AuthDivider, AuthShell, FIELD, LABEL, LINK, SocialButtons, facebookMessage, googleMessage } from "./AuthShell";

/** Form đăng nhập. Tài khoản đã bật hai lớp (#78) thì sang bước nhập mã. Thành công thì tải lại toàn trang tới `next`
 * để các trang server đọc cookie mới. `trialOpen`: máy chủ bật chơi thử (#88), hiện link tới trang Bắt đầu.
 * `google`: máy chủ bật đăng nhập bằng Google (#34); `googleError`: mã lỗi FastAPI gắn khi chuyển về; `codeStep`: vừa
 * qua Google, tài khoản cần mã hai lớp nên mở thẳng bước nhập mã. */
export function LoginForm({ next, signupOpen, trialOpen = false, google = false, googleError = null, facebook = false, facebookError = null, codeStep = false }: {
  next: string;
  signupOpen: boolean;
  trialOpen?: boolean;
  google?: boolean;
  googleError?: string | null;
  /** Máy chủ bật đăng nhập bằng Facebook; `facebookError`: mã lỗi FastAPI gắn `?facebook=` khi chuyển về */
  facebook?: boolean;
  facebookError?: string | null;
  codeStep?: boolean;
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(googleMessage(googleError) ?? facebookMessage(facebookError) ?? "");
  const [unverified, setUnverified] = useState(false);
  const [resent, setResent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<"password" | "code">(codeStep ? "code" : "password");

  async function resend() {
    setResent(true);
    await resendVerification(username.trim()).catch(() => {});
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setUnverified(false);
    try {
      const r = await login(username.trim(), password);
      setPassword("");
      if (r.mfa_required) {
        setStep("code");
        setBusy(false);
        return;
      }
      // #98: chưa kích hoạt bằng mã mời: mã vừa được gửi tới email, sang trang nhập mã
      window.location.assign(r.activation_required ? ACTIVATE_HREF : next);
    } catch (err) {
      setPassword("");
      setUnverified(err instanceof ApiError && err.code === "email_unverified");
      setResent(false);
      setError(err instanceof ApiError ? err.message : "Không đăng nhập được. Thử lại sau.");
      setBusy(false);
    }
  }

  if (step === "code") {
    return (
      <CodeStep
        next={next}
        onRestart={(message) => {
          setStep("password");
          setError(message);
        }}
      />
    );
  }

  return (
    <AuthShell titleId="login-title" title="Đăng nhập">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <AuthField
          label="Email"
          icon="user"
          name="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="Email hoặc tên đăng nhập"
          autoComplete="username"
          inputMode="email"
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
          placeholder="Mật khẩu"
          autoComplete="current-password"
          maxLength={256}
          required
        />
        <div className="flex justify-end text-[13px]">
          <Link href={FORGOT_HREF} className={LINK}>Quên mật khẩu?</Link>
        </div>
        {error && <p role="alert" className="m-0 text-sm text-neg">{error}</p>}
        {unverified && (
          resent
            ? <p role="status" className="m-0 text-sm text-pos">Đã gửi lại link xác minh. Kiểm tra email của bạn.</p>
            : <button type="button" onClick={() => void resend()} className={`self-start border-0 bg-transparent p-0 text-sm ${LINK} cursor-pointer`}>Gửi lại link xác minh</button>
        )}
        <button type="submit" disabled={busy} className={AUTH_CTA}>
          {busy ? "Đang đăng nhập…" : "Đăng nhập"}
        </button>
      </form>
      <AuthDivider>Hoặc đăng nhập với</AuthDivider>
      <SocialButtons googleHref={google ? googleStartHref("login", next) : null} facebookHref={facebook ? facebookStartHref("login", next) : null} />
      {signupOpen && (
        <p className="m-0 text-center text-sm text-muted">
          Chưa có tài khoản? <Link href={SIGNUP_HREF} className={`font-semibold ${LINK}`}>Đăng ký ngay</Link>
        </p>
      )}
      {trialOpen && (
        <p className="m-0 border-t border-line pt-4 text-center text-[13px] text-muted">
          Muốn thử trước? <Link href={TRIAL_START_HREF} className={LINK}>Chơi thử Đầu tư giả lập</Link>, không cần email.
        </p>
      )}
    </AuthShell>
  );
}

/** Bước hai (#78): mã 6 số trong ứng dụng xác thực, hoặc một mã khôi phục. Bước này có hạn 5 phút. */
function CodeStep({ next, onRestart }: { next: string; onRestart: (message: string) => void }) {
  const [recovery, setRecovery] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await loginMfa(code.trim());
      window.location.assign(next);
    } catch (err) {
      setCode("");
      setBusy(false);
      if (err instanceof ApiError && err.code === "mfa_challenge_expired") return onRestart(err.message);
      setError(err instanceof ApiError ? err.message : "Không kiểm tra được mã. Thử lại sau.");
    }
  }

  return (
    <AuthShell
      titleId="login-title"
      title="Xác thực hai lớp"
      lead={recovery
        ? "Nhập một mã khôi phục bạn đã lưu khi bật xác thực hai lớp. Mỗi mã chỉ dùng được một lần."
        : "Mở ứng dụng xác thực trên điện thoại và nhập mã 6 số của Paper2Pro."}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className={LABEL}>
          {recovery ? "Mã khôi phục" : "Mã xác thực"}
          <input
            key={recovery ? "recovery" : "totp"}
            name="code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoComplete="one-time-code"
            inputMode={recovery ? "text" : "numeric"}
            autoCapitalize={recovery ? "characters" : "none"}
            spellCheck={false}
            maxLength={recovery ? 32 : 7}
            placeholder={recovery ? "ABCDE-FGHJK" : "123456"}
            required
            autoFocus
            className={`${FIELD} font-mono tracking-widest`}
          />
        </label>
        {error && <p role="alert" className="m-0 text-sm text-neg">{error}</p>}
        <button type="submit" disabled={busy} className={AUTH_CTA}>
          {busy ? "Đang kiểm tra…" : "Xác nhận"}
        </button>
      </form>
      <div className="flex flex-wrap justify-between gap-2 text-[13px] text-muted">
        <button
          type="button"
          onClick={() => { setRecovery(!recovery); setCode(""); setError(""); }}
          className={`border-0 bg-transparent p-0 ${LINK} cursor-pointer`}
        >
          {recovery ? "Dùng mã trong ứng dụng" : "Dùng mã khôi phục"}
        </button>
        <button type="button" onClick={() => onRestart("")} className={`border-0 bg-transparent p-0 ${LINK} cursor-pointer`}>
          Đăng nhập lại
        </button>
      </div>
    </AuthShell>
  );
}
