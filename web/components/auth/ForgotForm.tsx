"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { ApiError, forgotPassword } from "@/lib/api";
import { LOGIN_HREF } from "@/lib/market";
import { AuthShell, FIELD, LABEL, LINK } from "./AuthShell";

/** Quên mật khẩu: luôn báo cùng một câu, không cho biết email có tài khoản hay không. */
export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await forgotPassword(email.trim());
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không gửi được. Thử lại sau.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell titleId="forgot-title" title="Quên mật khẩu" lead="Nhập email đã đăng ký, chúng tôi gửi link đặt lại mật khẩu.">
      {done ? (
        <p role="status" className="m-0 text-sm text-pos">Nếu email này có tài khoản, link đặt lại đã được gửi. Link có hạn 1 giờ.</p>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <label className={LABEL}>
            Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required maxLength={254} autoFocus className={FIELD} />
          </label>
          {error && <p role="alert" className="m-0 text-sm text-neg">{error}</p>}
          <Button type="submit" disabled={busy} className="w-full">{busy ? "Đang gửi…" : "Gửi link đặt lại"}</Button>
        </form>
      )}
      <Link href={LOGIN_HREF} className={`text-[13px] ${LINK}`}>Về trang đăng nhập</Link>
    </AuthShell>
  );
}
