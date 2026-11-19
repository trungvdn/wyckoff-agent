"use client";

// Kết nối DNSE chỉ đọc (#19, docs/broker-dnse.md): nhập API key và secret của chính người dùng, chọn tiểu khoản, ngắt
// kết nối. Server kiểm tra key với DNSE rồi mới lưu (mã hóa); API không bao giờ trả lại key hay secret.
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { PLAN_REQUIRED, PlanRequired } from "@/components/billing/PlanRequired";
import { SELL_FIELD } from "@/components/forward/ForwardTestView";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ApiError, connectDnse, disconnectDnse, getBrokerStatus, getDnseAccounts, setDnseAccount } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { PORTFOLIO_HREF } from "@/lib/market";
import type { BrokerAccount, BrokerStatus } from "@/lib/types";

export function BrokerPanel() {
  const [status, setStatus] = useState<BrokerStatus | null>(null);
  const [accounts, setAccounts] = useState<BrokerAccount[] | null>(null);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState("");
  const [secret, setSecret] = useState("");
  const [confirmOff, setConfirmOff] = useState(false);

  useEffect(() => {
    const ctl = new AbortController();
    getBrokerStatus(ctl.signal)
      .then(setStatus)
      .catch((err: unknown) => {
        if (err instanceof ApiError) setError({ message: err.message, code: err.code });
      });
    return () => ctl.abort();
  }, []);

  async function run<T>(action: () => Promise<T>): Promise<T | null> {
    setBusy(true);
    setError(null);
    try {
      return await action();
    } catch (err) {
      setError(err instanceof ApiError ? { message: err.message, code: err.code } : { message: "Không thực hiện được. Thử lại sau." });
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function connect(e: FormEvent) {
    e.preventDefault();
    if (!key.trim() || !secret.trim()) return setError({ message: "Nhập cả API key và API secret." });
    const res = await run(() => connectDnse(key.trim(), secret.trim()));
    if (!res) return;
    setKey("");
    setSecret("");
    setAccounts(res.accounts);
    setStatus(res);
  }

  async function loadAccounts() {
    const res = await run(getDnseAccounts);
    if (res) setAccounts(res.accounts);
  }

  async function pick(accountNo: string) {
    const res = await run(() => setDnseAccount(accountNo));
    if (res) setStatus(res);
  }

  async function disconnect() {
    const ok = await run(async () => {
      await disconnectDnse();
      return true;
    });
    if (ok) {
      setStatus({ connected: false });
      setAccounts(null);
    }
    setConfirmOff(false);
  }

  if (error?.code === PLAN_REQUIRED && !status) return <PlanRequired message={error.message} />;

  return (
    <div className="flex max-w-[720px] flex-col gap-4 text-sm">
      <p className="m-0 text-muted">
        Lấy mã đang giữ và số dư tiền từ tài khoản DNSE để đồng bộ vào{" "}
        <Link href={PORTFOLIO_HREF} className="text-pos underline">Danh mục</Link> thay cho nhập tay. Kết nối chỉ đọc:
        hệ thống không đặt, sửa hay hủy lệnh và không bao giờ xin mã OTP.
      </p>
      {!status && !error && <p className="m-0 text-muted" role="status">Đang tải…</p>}
      {status?.connected && (
        <Card labelledBy="kn-dnse">
          <h2 id="kn-dnse" className="m-0 text-base font-semibold">DNSE</h2>
          <p className="m-0 text-muted">
            Đã kết nối bằng API key kết thúc bằng <span className="font-mono text-fg">…{status.key_tail}</span>
            {status.connected_at && ` từ ${fmtDate(status.connected_at.slice(0, 10))}`}.
            {" "}Đồng bộ lần cuối: {status.synced_at ? fmtDate(status.synced_at.slice(0, 10)) : "chưa"}.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted">Tiểu khoản</span>
            {accounts ? (
              <select
                aria-label="Tiểu khoản"
                value={status.account_no}
                disabled={busy}
                onChange={(e) => void pick(e.target.value)}
                className={SELL_FIELD}
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.id}{a.deal ? " (theo deal)" : ""}</option>
                ))}
              </select>
            ) : (
              <>
                <span className="font-mono text-fg">{status.account_no}</span>
                <Button variant="ghost" disabled={busy} onClick={() => void loadAccounts()}>Đổi tiểu khoản</Button>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {confirmOff ? (
              <>
                <span className="text-muted">Xóa key, secret khỏi hệ thống? Mã trong Danh mục vẫn giữ nguyên.</span>
                <Button variant="ghost" disabled={busy} onClick={() => void disconnect()}>Ngắt kết nối</Button>
                <Button variant="ghost" disabled={busy} onClick={() => setConfirmOff(false)}>Giữ lại</Button>
              </>
            ) : (
              <Button variant="ghost" disabled={busy} onClick={() => setConfirmOff(true)}>Ngắt kết nối</Button>
            )}
          </div>
        </Card>
      )}
      {status && !status.connected && (
        <Card labelledBy="kn-dnse">
          <h2 id="kn-dnse" className="m-0 text-base font-semibold">Kết nối DNSE</h2>
          <ol className="m-0 flex list-decimal flex-col gap-1 pl-5 text-muted">
            <li>Đăng ký Open API trên Entrade X, mục Thông tin cá nhân → Light Speed.</li>
            <li>Tạo một API key riêng cho việc này. API secret chỉ hiện một lần, chép ngay.</li>
            <li>Dán vào đây. Muốn thôi thì thu hồi key trên Entrade X hoặc bấm Ngắt kết nối.</li>
          </ol>
          <form onSubmit={connect} noValidate className="flex flex-col gap-3">
            <label className="flex flex-col gap-1.5 text-[13px] text-muted">
              API key
              <input value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" spellCheck={false} className={SELL_FIELD} />
            </label>
            <label className="flex flex-col gap-1.5 text-[13px] text-muted">
              API secret
              <input type="password" value={secret} onChange={(e) => setSecret(e.target.value)} autoComplete="new-password" spellCheck={false} className={SELL_FIELD} />
            </label>
            <p className="m-0 text-xs text-faint">
              Key và secret được mã hóa trước khi lưu, không hiện lại ở đâu và không gửi cho Agent hay vào tin cảnh báo.
            </p>
            <div>
              <Button type="submit" disabled={busy}>{busy ? "Đang kiểm tra với DNSE…" : "Kết nối"}</Button>
            </div>
          </form>
        </Card>
      )}
      {error && error.code !== PLAN_REQUIRED && <p role="alert" className="m-0 text-neg">{error.message}</p>}
    </div>
  );
}
