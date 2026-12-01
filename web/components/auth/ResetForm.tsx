"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { ApiError, resetInfo, resetPassword } from "@/lib/api";
import { ACTIVATE_HREF, FORGOT_HREF, LOGIN_HREF, PAPER_BOARD_HREF } from "@/lib/market";
import { AuthShell, FIELD, LABEL, LINK, MIN_PASSWORD, PasswordMeter } from "./AuthShell";

/** Đặt mật khẩu mới từ link trong email. Xong thì đăng nhập; mọi phiên cũ của tài khoản bị đăng xuất. */
export function ResetForm({ token: initial }: { token: string }) {
  const token = useRef(initial);
  const [state, setState] = useState<"checking" | "form" | "invalid">(initial ? "checking" : "invalid");
  const [email, setEmail] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const mismatch = again.length > 0 && again !== password;

  useEffect(() => {
    if (!initial) return;
    window.history.replaceState(null, "", window.location.pathname); // bỏ token khỏi thanh địa chỉ
    resetInfo(initial)
      .then((r) => { setEmail(r.email); setState("form"); })
      .catch(() => setState("invalid"));
  }, [initial]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || mismatch || password.length < MIN_PASSWORD) return;
    setBusy(true);
    setError("");
    try {
      const r = await resetPassword(token.current, password);
      // Đã bật hai lớp (#78): link trong email không thay được mã, đăng nhập lại bằng mật khẩu mới kèm mã
      // #98: tài khoản chưa kích hoạt bằng mã mời thì sang trang nhập mã
      window.location.assign(r.activation_required ? ACTIVATE_HREF : r.mfa_login ? LOGIN_HREF : PAPER_BOARD_HREF);
    } catch (err) {
      if (err instanceof ApiError && err.code === "invalid_token") setState("invalid");
      else setError(err instanceof ApiError ? err.message : "Không lưu được. Thử lại sau.");
      setBusy(false);
    }
  }

  if (state === "checking") return <AuthShell titleId="reset-title" title="Đặt mật khẩu mới" lead="Đang kiểm tra link…" />;
  if (state === "invalid") {
    return (
      <AuthShell titleId="reset-title" icon="clock" title="Link không còn hiệu lực" lead="Link đặt lại mật khẩu đã hết hạn hoặc đã được dùng.">
        <Link href={FORGOT_HREF} className={`text-[13px] ${LINK}`}>Nhận link mới</Link>
      </AuthShell>
    );
  }
  return (
    <AuthShell titleId="reset-title" title="Đặt mật khẩu mới"
      lead={email ? <>Cho tài khoản <span className="font-mono text-fg">{email}</span>.</> : undefined}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className={LABEL}>
          Mật khẩu mới
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password"
            maxLength={256} required autoFocus placeholder={`Từ ${MIN_PASSWORD} ký tự`} className={FIELD} />
          <PasswordMeter length={password.length} min={MIN_PASSWORD} />
        </label>
        <label className={LABEL}>
          Nhập lại mật khẩu
          <input type="password" value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" maxLength={256} required className={FIELD} />
        </label>
        {mismatch && <p className="m-0 text-sm text-neg">Hai mật khẩu chưa giống nhau.</p>}
        {error && <p role="alert" className="m-0 text-sm text-neg">{error}</p>}
        <Button type="submit" disabled={busy || mismatch || password.length < MIN_PASSWORD} className="w-full">
          {busy ? "Đang lưu…" : "Lưu mật khẩu"}
        </Button>
      </form>
    </AuthShell>
  );
}
