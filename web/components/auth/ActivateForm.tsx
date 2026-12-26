"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { ApiError, activateAccount, getActivation, googleStartHref, resendActivation } from "@/lib/api";
import { LEGAL_PAGES, LOGIN_HREF, PAPER_BOARD_HREF } from "@/lib/market";
import type { ActivationInfo, LegalDocSummary } from "@/lib/types";
import { GUIDE_PARAM } from "@/components/paper/PaperGuide";
import { AUTH_CTA, AuthShell, FIELD, LABEL, LINK } from "./AuthShell";
import { takeShare } from "./GoogleSignup";

const RESEND_WAIT = 60;
const FULL_MESSAGE = "Số lượng đăng ký đã đạt giới hạn do quy định về phạm vi sử dụng dữ liệu. Mong quý vị thông cảm "
  + "và đợi khi hệ thống nâng cấp giới hạn; chúng tôi sẽ báo qua email khi có chỗ.";

/** Vào hệ thống xong thì tới Đầu tư giả lập (tab Bảng giá) và mở hộp Hướng dẫn sử dụng */
const AFTER_ACTIVATE = `${PAPER_BOARD_HREF}?${GUIDE_PARAM}=1`;

/** /kich-hoat (#98): bước hai của đăng ký. Mã mời tự gửi tới email; nhập đúng là xác minh email và vào Paper2Pro. Cookie
 *  kích hoạt do FastAPI đặt, chỉ gửi kèm /api/auth/activate*. Tài khoản tạo thẳng từ Google chưa đồng ý điều khoản thì
 *  đồng ý ở đây (`consent`). Đã đủ số tài khoản cho phép thì báo hết chỗ, không gửi mã. */
export function ActivateForm({ docs }: { docs: LegalDocSummary[] }) {
  const [agreed, setAgreed] = useState(false);
  const [info, setInfo] = useState<ActivationInfo | null>(null);
  const [expired, setExpired] = useState<string | null>(null);
  const [full, setFull] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [wait, setWait] = useState(RESEND_WAIT);   // mã vừa được gửi lúc chuyển tới trang này

  useEffect(() => {
    const ctrl = new AbortController();
    getActivation(ctrl.signal)
      .then((r) => { setInfo(r); setFull(r.full); })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setExpired(err instanceof ApiError ? err.message : "Không mở được trang kích hoạt. Thử lại sau.");
      });
    return () => ctrl.abort();
  }, []);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!code.trim() || busy || !ready) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const versions = info?.consent ? Object.fromEntries(docs.map((d) => [d.slug, d.version])) : undefined;
      await activateAccount(code.trim(), versions, versions ? takeShare() : "");
      // Tải lại cả trang để layout đọc phiên đăng nhập vừa tạo (như các form tài khoản khác)
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(AFTER_ACTIVATE);
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiError && err.code === "invite_cap_full") { setFull(true); return; }
      if (err instanceof ApiError && err.code === "activation_expired") { setExpired(err.message); return; }
      setError(err instanceof ApiError ? err.message : "Không kích hoạt được. Thử lại sau.");
    }
  }

  async function resend() {
    setError("");
    setNotice("");
    setWait(RESEND_WAIT);
    try {
      const r = await resendActivation();
      if (r.full) setFull(true);
      else setNotice("Đã gửi mã mới. Mã cũ không còn dùng được.");
    } catch (err) {
      if (err instanceof ApiError && err.code === "activation_expired") setExpired(err.message);
      else setError(err instanceof ApiError ? err.message : "Không gửi được mã. Thử lại sau.");
    }
  }

  const ready = !!info && (!info.consent || agreed);

  if (expired) {
    return (
      <AuthShell titleId="activate-title" icon="clock" title="Kích hoạt tài khoản" lead={expired}>
        <a href={googleStartHref("login")} className={`${AUTH_CTA} flex items-center justify-center no-underline`}>Đăng nhập bằng Google</a>
        <Link href={LOGIN_HREF} className={`text-center text-[13px] ${LINK}`}>Đăng nhập bằng cách khác</Link>
      </AuthShell>
    );
  }

  if (full) {
    return (
      <AuthShell titleId="activate-title" icon="clock" title="Đã đủ số lượng đăng ký" lead={FULL_MESSAGE}>
        {info?.email && (
          <p className="m-0 text-center text-[13px] text-muted">Email đã ghi nhận: <span className="font-mono text-fg-2">{info.email}</span></p>
        )}
        <Link href={LOGIN_HREF} className={`text-center text-[13px] ${LINK}`}>Về trang đăng nhập</Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      titleId="activate-title"
      icon="mail"
      title="Nhập mã mời"
      lead={<>
        Chúng tôi vừa gửi mã mời tới
        {/* Giữ chỗ để chữ không nhảy khi email tải xong */}
        {" "}<span className={`font-mono text-fg ${info ? "" : "invisible"}`}>{info?.email ?? "x***@email.com"}</span>.
        Nhập mã để xác minh email và vào Paper2Pro.
      </>}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className={LABEL}>
          Mã mời
          <input
            name="code"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            autoComplete="one-time-code"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={40}
            required
            autoFocus
            placeholder="WYK-XXXX-XXXX"
            className={`${FIELD} h-12 rounded-xl text-center font-mono text-lg tracking-widest`}
          />
          <span className="text-xs text-faint">
            Mã dùng một lần, hết hạn sau {info?.hours ?? 24} giờ. Sau một phút chưa thấy email? Xem thư mục Spam hoặc
            Quảng cáo, rồi bấm Không phải spam để thư sau vào Hộp thư đến. Email đã có tài khoản thì thư sẽ có link đăng nhập
            thay cho mã.
          </span>
        </label>
        {info?.consent && (
          <label className="flex cursor-pointer items-start gap-3 text-[13px] leading-relaxed text-fg-2">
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
        )}
        {/* Một dòng cố định cho lỗi hoặc thông báo để nút không bị đẩy xuống */}
        <p role={error ? "alert" : "status"} className={`m-0 min-h-5 text-sm ${error ? "text-neg" : "text-pos"}`}>{error || notice}</p>
        <button type="submit" disabled={!code.trim() || busy || !ready} className={AUTH_CTA}>
          {busy ? "Đang kích hoạt…" : "Kích hoạt tài khoản"}
        </button>
      </form>
      <Button variant="ghost" onClick={() => void resend()} disabled={wait > 0 || !info} className="w-full">
        {wait > 0 ? `Gửi lại mã sau ${wait} giây` : "Gửi lại mã"}
      </Button>
      <Link href={LOGIN_HREF} className={`text-center text-[13px] ${LINK}`}>Đã có tài khoản? Đăng nhập</Link>
    </AuthShell>
  );
}
