"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ApiError, facebookSignup, facebookStartHref, getFacebookPending } from "@/lib/api";
import { LEGAL_PAGES, LOGIN_HREF } from "@/lib/market";
import type { FacebookPending, LegalDocSummary } from "@/lib/types";
import { AUTH_CTA, AuthShell, FIELD, LABEL, LINK } from "./AuthShell";
import { takeShare } from "./GoogleSignup";

/** /dang-ky/facebook: tài khoản Facebook chưa liên kết với tài khoản Paper2Pro nào. Facebook không xác nhận email nên
 *  không tạo tài khoản ngay: người dùng nhập email, đồng ý điều khoản, rồi bấm link gửi tới email đó. Chỉ khi bấm link
 *  thì tài khoản được tạo và Facebook được liên kết. Phản hồi luôn giống nhau dù email đã có tài khoản hay chưa. Bước
 *  chờ có hạn 15 phút (cookie do FastAPI đặt). */
export function FacebookSignup({ docs }: { docs: LegalDocSummary[] }) {
  const [pending, setPending] = useState<FacebookPending | null>(null);
  const [expired, setExpired] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const ctrl = new AbortController();
    getFacebookPending(ctrl.signal)
      .then((p) => {
        setPending(p);
        setEmail(p.email);
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setExpired(err instanceof ApiError ? err.message : "Không đọc được thông tin từ Facebook. Thử lại sau.");
      });
    return () => ctrl.abort();
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!agreed || busy || !pending) return;
    setBusy(true);
    setError("");
    try {
      await facebookSignup(email.trim(), Object.fromEntries(docs.map((d) => [d.slug, d.version])), takeShare());
      setSent(true);
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiError && (err.code === "facebook_expired" || err.code === "facebook_exists")) {
        setExpired(err.message);
        return;
      }
      setError(err instanceof ApiError ? err.message : "Không gửi được email xác nhận. Thử lại sau.");
    }
  }

  if (expired) {
    return (
      <AuthShell titleId="facebook-signup-title" title="Đăng ký bằng Facebook" icon="clock" lead={expired}>
        <a href={facebookStartHref("login")} className={`${AUTH_CTA} flex items-center justify-center no-underline`}>Đăng nhập bằng Facebook lại</a>
        <Link href={LOGIN_HREF} className={`text-center text-[13px] ${LINK}`}>Về trang đăng nhập</Link>
      </AuthShell>
    );
  }

  if (sent) {
    return (
      <AuthShell
        titleId="facebook-signup-title"
        title="Kiểm tra email của bạn"
        icon="mail"
        lead={<>Nếu <b className="font-semibold text-fg-2">{email.trim()}</b> chưa có tài khoản, chúng tôi vừa gửi link xác nhận (hiệu lực 24 giờ). Bấm link để tạo tài khoản và liên kết Facebook. Nếu đã có tài khoản, hãy đăng nhập rồi liên kết Facebook ở trang Tài khoản.</>}
      >
        <Link href={LOGIN_HREF} className={`text-center text-[13px] ${LINK}`}>Về trang đăng nhập</Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      titleId="facebook-signup-title"
      title="Tạo tài khoản bằng Facebook"
      lead={pending?.trial
        ? "Lệnh bạn đã đặt khi chơi thử được chuyển sang tài khoản mới."
        : "Facebook không xác nhận email, nên chúng tôi gửi link xác nhận tới email bạn nhập dưới đây."}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className={LABEL}>
          Email
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            disabled={!pending}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="email@vidu.vn"
            className={FIELD}
          />
        </label>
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
        {/* Giữ chỗ dòng lỗi để nút không nhảy khi báo lỗi */}
        <p role="alert" className={`m-0 min-h-5 text-sm text-neg ${error ? "" : "invisible"}`}>{error || "—"}</p>
        <button type="submit" disabled={!agreed || busy || !pending || !email.trim()} className={AUTH_CTA}>
          {busy ? "Đang gửi…" : "Gửi link xác nhận"}
        </button>
      </form>
      <p className="m-0 text-center text-[13px] text-muted">
        Đã có tài khoản? <Link href={LOGIN_HREF} className={LINK}>Đăng nhập rồi liên kết Facebook ở trang Tài khoản</Link>
      </p>
    </AuthShell>
  );
}
