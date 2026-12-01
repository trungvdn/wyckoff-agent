"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ApiError, getGooglePending, googleSignup, googleStartHref } from "@/lib/api";
import { ACTIVATE_HREF, LEGAL_PAGES, LOGIN_HREF, PAPER_BOARD_HREF } from "@/lib/market";
import type { GooglePending, LegalDocSummary } from "@/lib/types";
import { AUTH_CTA, AuthShell, LINK } from "./AuthShell";

const SHARE_KEY = "wyckoff_share";

/** Giữ token thẻ chia sẻ (#86) qua vòng chuyển sang Google để vẫn đếm được lượt đăng ký; không có thì bỏ qua. */
export function rememberShare(share: string) {
  try {
    if (share) sessionStorage.setItem(SHARE_KEY, share);
    else sessionStorage.removeItem(SHARE_KEY);
  } catch { /* trình duyệt chặn sessionStorage: không đếm lượt, đăng ký vẫn được */ }
}

export function takeShare(): string {
  try {
    const v = sessionStorage.getItem(SHARE_KEY) ?? "";
    sessionStorage.removeItem(SHARE_KEY);
    return v.replace(/[^0-9A-Za-z_-]/g, "").slice(0, 64);
  } catch {
    return "";
  }
}

/** /dang-ky/google (#34): email Google chưa có tài khoản. Đồng ý điều khoản bản hiện hành, không gửi email xác minh
 *  (Google đã xác minh). Chế độ mã mời (#98): tạo xong thì mã mời tự gửi tới email này, sang /kich-hoat nhập mã. Bước
 *  chờ có hạn 15 phút (cookie do FastAPI đặt). */
export function GoogleSignup({ docs }: { docs: LegalDocSummary[] }) {
  const [pending, setPending] = useState<GooglePending | null>(null);
  const [expired, setExpired] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const ctrl = new AbortController();
    getGooglePending(ctrl.signal)
      .then(setPending)
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setExpired(err instanceof ApiError ? err.message : "Không đọc được thông tin từ Google. Thử lại sau.");
      });
    return () => ctrl.abort();
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!agreed || busy || !pending) return;
    setBusy(true);
    setError("");
    try {
      const r = await googleSignup(Object.fromEntries(docs.map((d) => [d.slug, d.version])), takeShare());
      // #98: chế độ mã mời: mã đã gửi tới email Google, sang trang nhập mã
      window.location.assign(r.activation_required ? ACTIVATE_HREF : PAPER_BOARD_HREF);
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiError && (err.code === "google_expired" || err.code === "google_exists")) {
        setExpired(err.message);
        return;
      }
      setError(err instanceof ApiError ? err.message : "Không tạo được tài khoản. Thử lại sau.");
    }
  }

  if (expired) {
    return (
      <AuthShell titleId="google-signup-title" title="Đăng ký bằng Google" icon="clock" lead={expired}>
        <a href={googleStartHref("login")} className={`${AUTH_CTA} flex items-center justify-center no-underline`}>Đăng nhập bằng Google lại</a>
        <Link href={LOGIN_HREF} className={`text-center text-[13px] ${LINK}`}>Về trang đăng nhập</Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      titleId="google-signup-title"
      title="Tạo tài khoản bằng Google"
      lead={pending?.trial
        ? "Lệnh bạn đã đặt khi chơi thử được chuyển sang tài khoản mới."
        : "Email đã được Google xác minh. Tạo tài khoản xong, mã mời sẽ được gửi tới email này để kích hoạt."}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5 text-[13px] text-muted">
          Email
          {/* Giữ chỗ cùng chiều cao khi chưa tải xong để nút không nhảy */}
          <span className="flex h-11 items-center rounded-lg border border-line-strong bg-sunken px-3 text-[15px] text-fg">
            {pending ? pending.email : <span className="invisible">email@vidu.vn</span>}
          </span>
        </div>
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
        <button type="submit" disabled={!agreed || busy || !pending} className={AUTH_CTA}>
          {busy ? "Đang tạo tài khoản…" : "Tạo tài khoản"}
        </button>
      </form>
      <p className="m-0 text-center text-[13px] text-muted">
        Muốn dùng email khác? <Link href={LOGIN_HREF} className={LINK}>Về trang đăng nhập</Link>
      </p>
    </AuthShell>
  );
}
