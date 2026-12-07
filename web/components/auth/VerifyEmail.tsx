"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { ApiError, resendVerification, verifyEmail } from "@/lib/api";
import { ACTIVATE_HREF, LOGIN_HREF, PAPER_BOARD_HREF } from "@/lib/market";
import { AuthShell, FIELD, LABEL, LINK } from "./AuthShell";

/** Mở link xác minh: gửi token một lần, xong thì đã đăng nhập. Link sai, đã dùng hay hết hạn đều báo chung một kiểu. */
export function VerifyEmail({ token }: { token: string }) {
  const [state, setState] = useState<"checking" | "ok" | "invalid" | "error">(token ? "checking" : "invalid");
  const [email, setEmail] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const sent = useRef(false);

  useEffect(() => {
    if (!token || sent.current) return;
    sent.current = true;
    // Bỏ token khỏi thanh địa chỉ và lịch sử trình duyệt
    window.history.replaceState(null, "", window.location.pathname);
    verifyEmail(token)
      .then((s) => {
        // #98: email đã xác minh, còn bước nhập mã mời tự gửi tới email này
        if (s.activation_required) { window.location.assign(ACTIVATE_HREF); return; }
        setEmail(s.email);
        setState("ok");
      })
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.code === "invalid_token") setState("invalid");
        else { setMessage(err instanceof ApiError ? err.message : "Không xác minh được. Thử lại sau."); setState("error"); }
      });
  }, [token]);

  if (state === "checking") return <AuthShell titleId="verify-title" icon="mail" title="Đang xác minh email…" />;
  if (state === "ok") {
    return (
      <AuthShell titleId="verify-title" icon="ok" title="Email đã được xác minh"
        lead={<>Tài khoản{email && <> <span className="font-mono text-fg">{email}</span></>} đã sẵn sàng.</>}>
        <Button className="w-full" onClick={() => window.location.assign(PAPER_BOARD_HREF)}>Vào Paper2Pro</Button>
      </AuthShell>
    );
  }
  if (state === "error") {
    return (
      <AuthShell titleId="verify-title" icon="clock" title="Chưa xác minh được" lead={message}>
        <Link href={LOGIN_HREF} className={`text-[13px] ${LINK}`}>Về trang đăng nhập</Link>
      </AuthShell>
    );
  }
  return <ExpiredLink />;
}

function ExpiredLink() {
  const [email, setEmail] = useState("");
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    await resendVerification(email.trim()).catch(() => {});
    setDone(true);
  }

  return (
    <AuthShell titleId="verify-title" icon="clock" title="Link không còn hiệu lực"
      lead="Link đã hết hạn hoặc đã được dùng. Nhập email để nhận link mới.">
      {done ? (
        <p role="status" className="m-0 text-sm text-pos">Nếu email này đang chờ xác minh, link mới đã được gửi.</p>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <label className={LABEL}>
            Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required maxLength={254} className={FIELD} />
          </label>
          <Button type="submit" className="w-full">Gửi link mới</Button>
        </form>
      )}
      <Link href={LOGIN_HREF} className={`text-[13px] ${LINK}`}>Về trang đăng nhập</Link>
    </AuthShell>
  );
}
