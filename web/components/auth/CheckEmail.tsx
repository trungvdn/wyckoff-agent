"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { resendVerification } from "@/lib/api";
import { LOGIN_HREF } from "@/lib/market";
import { AuthShell, LINK } from "./AuthShell";

const RESEND_WAIT = 60;

/** Sau khi đăng ký: nhắc mở link xác minh, cho gửi lại (mỗi lần cách nhau 60 giây). */
export function CheckEmail({ email }: { email: string }) {
  const [wait, setWait] = useState(0);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function resend() {
    setWait(RESEND_WAIT);
    await resendVerification(email).catch(() => {});
  }

  return (
    <AuthShell
      titleId="check-title"
      icon="mail"
      title="Kiểm tra email của bạn"
      lead={<>Chúng tôi đã gửi link xác minh tới <span className="font-mono text-fg">{email}</span>. Mở link trong 24 giờ để kích hoạt tài khoản.</>}
    >
      <p className="m-0 text-xs text-faint">Không thấy email? Xem thư mục Spam hoặc Quảng cáo.</p>
      <Button variant="ghost" onClick={() => void resend()} disabled={wait > 0} className="w-full">
        {wait > 0 ? `Gửi lại sau ${wait} giây` : "Gửi lại email"}
      </Button>
      <Link href={LOGIN_HREF} className={`text-[13px] ${LINK}`}>Về trang đăng nhập</Link>
    </AuthShell>
  );
}
