"use client";

// Xác nhận lại trước thao tác nhạy cảm (#78): API trả 403 `reauth_required` thì `lib/api.ts` gọi hộp thoại này, người
// dùng nhập mã hai lớp (hoặc mật khẩu khi chưa bật), xong thì yêu cầu được gửi lại đúng một lần. Có hiệu lực 10 phút.
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { ApiError, getSession, googleStartHref, reauth, setReauthHandler } from "@/lib/api";
import { FIELD, LABEL } from "./AuthShell";

export function ReauthDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);
  const [open, setOpen] = useState(false);
  const [mfa, setMfa] = useState(true);
  // Tài khoản tạo bằng Google, chưa có mật khẩu (#34): xác nhận lại bằng Google, chuyển trang rồi quay về đây
  const [googleOnly, setGoogleOnly] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setReauthHandler(() => new Promise<boolean>((resolve) => {
      resolver.current?.(false);   // yêu cầu trước còn chờ thì coi như hủy
      resolver.current = resolve;
      setValue("");
      setError("");
      setBusy(false);
      setOpen(true);
      getSession().then((s) => {
        setMfa(Boolean(s.mfa));
        setGoogleOnly(!s.mfa && s.has_password === false && Boolean(s.google));
      }).catch(() => {});
    }));
    return () => setReauthHandler(null);
  }, []);

  useEffect(() => {
    const d = ref.current;
    if (open && d && !d.open) d.showModal();
  }, [open]);

  function finish(ok: boolean) {
    resolver.current?.(ok);
    resolver.current = null;
    setOpen(false);
    if (ref.current?.open) ref.current.close();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !value.trim()) return;
    setBusy(true);
    setError("");
    try {
      await reauth(mfa ? { code: value.trim() } : { password: value });
      finish(true);
    } catch (err) {
      setValue("");
      setError(err instanceof ApiError ? err.message : "Không xác nhận được. Thử lại sau.");
      setBusy(false);
    }
  }

  if (!open) return null;
  if (googleOnly) {
    const here = typeof window === "undefined" ? "/" : window.location.pathname + window.location.search;
    return (
      <dialog
        ref={ref}
        aria-labelledby="reauth-title"
        onClose={() => finish(false)}
        className="m-auto w-[400px] max-w-[calc(100vw-32px)] rounded-xl border border-line bg-surface p-5 text-sm text-fg backdrop:bg-black/60"
      >
        <div className="flex flex-col gap-3">
          <h2 id="reauth-title" className="m-0 text-base font-semibold">Xác nhận lại</h2>
          <p className="m-0 text-muted">
            Tài khoản đăng nhập bằng Google nên xác nhận lại bằng Google. Xác nhận xong bạn quay lại trang này và làm lại thao tác
            trong 10 phút.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => finish(false)}>Hủy</Button>
            <a href={googleStartHref("reauth", here)} className="inline-flex h-9 items-center rounded-lg bg-pos px-4 font-semibold text-on-pos no-underline hover:bg-pos-hover">
              Xác nhận bằng Google
            </a>
          </div>
        </div>
      </dialog>
    );
  }
  return (
    <dialog
      ref={ref}
      aria-labelledby="reauth-title"
      onClose={() => finish(false)}
      className="m-auto w-[400px] max-w-[calc(100vw-32px)] rounded-xl border border-line bg-surface p-5 text-sm text-fg backdrop:bg-black/60"
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-3">
        <h2 id="reauth-title" className="m-0 text-base font-semibold">Xác nhận lại</h2>
        <p className="m-0 text-muted">
          {mfa
            ? "Thao tác này cần mã 6 số trong ứng dụng xác thực (hoặc một mã khôi phục)."
            : "Thao tác này cần nhập lại mật khẩu."} Xác nhận có hiệu lực 10 phút.
        </p>
        <label className={LABEL}>
          {mfa ? "Mã xác thực" : "Mật khẩu"}
          <input
            key={mfa ? "code" : "password"}
            type={mfa ? "text" : "password"}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            autoComplete={mfa ? "one-time-code" : "current-password"}
            inputMode={mfa ? "numeric" : undefined}
            spellCheck={false}
            maxLength={mfa ? 32 : 256}
            autoFocus
            className={mfa ? `${FIELD} font-mono tracking-widest` : FIELD}
          />
        </label>
        {error && <p role="alert" className="m-0 text-neg">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" disabled={busy} onClick={() => finish(false)}>Hủy</Button>
          <Button type="submit" disabled={busy || !value.trim()}>{busy ? "Đang kiểm tra…" : "Xác nhận"}</Button>
        </div>
      </form>
    </dialog>
  );
}
