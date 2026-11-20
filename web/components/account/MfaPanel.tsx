"use client";

// Xác thực hai lớp ở thẻ Bảo mật của trang Tài khoản (#78, docs/accounts.md#xác-thực-hai-lớp): bật (QR hoặc khóa nhập
// tay, rồi nhập mã đầu tiên), xem mã khôi phục đúng một lần, tạo lại mã, tắt. Mọi kiểm tra do API làm; thao tác cần
// xác nhận lại thì `lib/api.ts` tự mở hộp thoại `ReauthDialog`.
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { ApiError, disableMfa, enableMfa, newRecoveryCodes, startMfaSetup } from "@/lib/api";
import { fmtDate, fmtInt } from "@/lib/format";
import type { MfaSetup, MfaStatus } from "@/lib/types";

const INPUT = "h-11 w-40 rounded-lg border border-line-strong bg-sunken px-3 font-mono text-sm tracking-widest text-fg outline-none focus:border-pos";

function message(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

/** 10 mã khôi phục: chỉ hiện một lần, có tải về và sao chép; phải đánh dấu đã lưu mới đóng được. */
function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const text = `Mã khôi phục Wyckoff Agent. Mỗi mã dùng một lần khi không có điện thoại.\n\n${codes.join("\n")}\n`;

  function download() {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "wyckoff-ma-khoi-phuc.txt";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex flex-col gap-3 rounded-[10px] border border-line bg-sunken p-3">
      <div className="flex flex-col gap-1">
        <span className="font-semibold">Mã khôi phục</span>
        <span className="text-xs text-muted">
          Dùng khi mất điện thoại. Mỗi mã dùng được một lần. Mã chỉ hiện lần này: lưu vào trình quản lý mật khẩu hoặc tải về.
        </span>
      </div>
      <ol aria-label="Mã khôi phục" className="m-0 grid list-none grid-cols-2 gap-x-6 gap-y-1 p-0 font-mono text-sm">
        {codes.map((c) => <li key={c}>{c}</li>)}
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button variant="ghost" onClick={download}>Tải về (.txt)</Button>
        <Button
          variant="ghost"
          onClick={() => void navigator.clipboard?.writeText(text).then(() => setCopied(true)).catch(() => {})}
        >
          {copied ? "Đã sao chép" : "Sao chép"}
        </Button>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
        Tôi đã lưu các mã này ở nơi an toàn
      </label>
      <Button disabled={!saved} onClick={onDone} className="self-start">Xong</Button>
    </div>
  );
}

/** Bước bật: quét QR (hoặc nhập khóa tay) bằng ứng dụng xác thực, rồi nhập mã đầu tiên để xác nhận. */
function SetupStep({ setup, onCancel, onEnabled }: { setup: MfaSetup; onCancel: () => void; onEnabled: (codes: string[]) => void }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await enableMfa(code.trim());
      onEnabled(r.recovery_codes);
    } catch (err) {
      setCode("");
      setError(message(err, "Không bật được. Thử lại sau."));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-[10px] border border-line bg-sunken p-3">
      <ol className="m-0 flex list-decimal flex-col gap-1 pl-5 text-sm text-fg-2">
        <li>Cài ứng dụng xác thực trên điện thoại (Google Authenticator, Microsoft Authenticator...).</li>
        <li>Quét mã QR, hoặc nhập khóa bên dưới bằng tay.</li>
        <li>Nhập mã 6 số ứng dụng hiện ra.</li>
      </ol>
      <div className="flex flex-wrap items-center gap-4">
        {/* SVG do máy chủ dựng (segno), nền trắng nên quét được ở cả giao diện tối. Ảnh data: không qua next/image */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(setup.qr_svg)}`}
          alt="Mã QR để quét bằng ứng dụng xác thực"
          width={180}
          height={180}
          className="rounded-lg"
        />
        <div className="flex min-w-0 flex-col gap-1">
          <span id="mfa-secret-label" className="text-xs text-muted">Khóa nhập tay</span>
          <code aria-labelledby="mfa-secret-label" className="break-all font-mono text-sm text-fg">{setup.secret}</code>
          <span className="text-xs text-muted">Loại: theo thời gian, 6 chữ số, 30 giây</span>
        </div>
      </div>
      <label className="flex flex-col gap-1 text-sm">
        Mã 6 số
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoComplete="one-time-code"
          inputMode="numeric"
          maxLength={7}
          required
          className={INPUT}
        />
      </label>
      {error && <p role="alert" className="m-0 text-neg">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy || !code.trim()}>{busy ? "Đang kiểm tra…" : "Bật xác thực hai lớp"}</Button>
        <Button variant="ghost" disabled={busy} onClick={onCancel}>Hủy</Button>
      </div>
    </form>
  );
}

export function MfaPanel({ status, prompt }: { status: MfaStatus; prompt: boolean }) {
  const router = useRouter();
  const [setup, setSetup] = useState<MfaSetup | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [confirmOff, setConfirmOff] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!status.available) return null;

  async function run(fn: () => Promise<void>, fallback: string) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(message(err, fallback));
    } finally {
      setBusy(false);
    }
  }

  const begin = () => run(async () => setSetup(await startMfaSetup()), "Không tạo được khóa. Thử lại sau.");
  const regenerate = () => run(async () => setCodes((await newRecoveryCodes()).recovery_codes), "Không tạo được mã mới. Thử lại sau.");
  const turnOff = () => run(async () => {
    await disableMfa();
    setConfirmOff(false);
    router.refresh();
  }, "Không tắt được. Thử lại sau.");

  const needed = !status.enabled && (status.required || prompt);
  return (
    <div className="flex flex-col gap-3 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col">
          <span>Xác thực hai lớp</span>
          <span className="text-xs text-muted">
            {status.enabled
              ? <>Đã bật{status.enabled_at && <> từ <span className="font-mono">{fmtDate(status.enabled_at)}</span></>} · còn {fmtInt(status.recovery_left)} mã khôi phục</>
              : "Chưa bật. Khi bật, đăng nhập cần thêm mã 6 số từ ứng dụng xác thực trên điện thoại."}
          </span>
        </div>
        {!setup && !codes && (
          <div className="flex flex-wrap items-center gap-2">
            {!status.enabled && <Button disabled={busy} onClick={() => void begin()}>Bật xác thực hai lớp</Button>}
            {status.enabled && <Button variant="ghost" disabled={busy} onClick={() => void regenerate()}>Tạo mã khôi phục mới</Button>}
            {status.enabled && !status.required && (confirmOff ? (
              <>
                <span className="text-muted">Tắt xác thực hai lớp?</span>
                <Button variant="ghost" disabled={busy} onClick={() => void turnOff()}>Tắt</Button>
                <Button variant="ghost" disabled={busy} onClick={() => setConfirmOff(false)}>Giữ lại</Button>
              </>
            ) : (
              <Button variant="ghost" disabled={busy} onClick={() => setConfirmOff(true)}>Tắt xác thực hai lớp</Button>
            ))}
          </div>
        )}
      </div>
      {needed && !codes && (
        <p role="note" className="m-0 rounded-lg border border-event bg-event-soft px-3 py-2 text-fg">
          {status.required
            ? "Tài khoản admin phải bật xác thực hai lớp trước khi dùng các trang khác."
            : "Cần bật xác thực hai lớp để kết nối và dùng tài khoản DNSE."}
        </p>
      )}
      {status.enabled && status.required && (
        <span className="text-xs text-muted">Tài khoản admin hoặc đang kết nối DNSE phải giữ xác thực hai lớp.</span>
      )}
      {setup && !codes && (
        <SetupStep
          setup={setup}
          onCancel={() => setSetup(null)}
          onEnabled={(c) => { setSetup(null); setCodes(c); }}
        />
      )}
      {codes && <RecoveryCodes codes={codes} onDone={() => { setCodes(null); router.refresh(); }} />}
      {error && <p role="alert" className="m-0 text-neg">{error}</p>}
    </div>
  );
}
