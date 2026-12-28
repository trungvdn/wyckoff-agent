"use client";

// Kết nối DNSE chỉ đọc (#19, docs/broker-dnse.md): nhập API key và secret của chính người dùng, chọn tiểu khoản, ngắt
// kết nối. Server kiểm tra key với DNSE rồi mới lưu (mã hóa); API không bao giờ trả lại key hay secret.
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { PLAN_REQUIRED, PlanRequired } from "@/components/billing/PlanRequired";
import { SettingsSkeleton } from "@/components/settings/SettingsSkeleton";
import { ConfirmDialog, PillButton, SettingRow, SETTINGS_INPUT, SettingsSection, StatusOk } from "@/components/settings/SettingsUi";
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
  const [attempt, setAttempt] = useState(0);   // tăng khi bấm Thử lại

  useEffect(() => {
    const ctl = new AbortController();
    getBrokerStatus(ctl.signal)
      .then(setStatus)
      .catch((err: unknown) => {
        if (ctl.signal.aborted) return;
        setError(err instanceof ApiError ? { message: err.message, code: err.code } : { message: "Mất kết nối tới máy chủ. Thử lại sau." });
      });
    return () => ctl.abort();
  }, [attempt]);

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
    if (!ok) return;
    setStatus({ connected: false });
    setAccounts(null);
    setConfirmOff(false);
  }

  if (error?.code === PLAN_REQUIRED && !status) return <PlanRequired message={error.message} />;

  if (!status) {
    if (!error) return <SettingsSkeleton rows={[4]} />;
    return (
      <SettingsSection title="Trạng thái">
        <SettingRow
          title="Không tải được trạng thái kết nối"
          note={<span role="alert">{error.message}</span>}
          actions={<PillButton onClick={() => { setError(null); setAttempt((n) => n + 1); }}>Thử lại</PillButton>}
        />
      </SettingsSection>
    );
  }
  const intro = (
    <>
      Kết nối chỉ đọc: lấy mã đang giữ và số dư tiền để đồng bộ vào <Link href={PORTFOLIO_HREF} className="text-fg underline underline-offset-4">Danh mục</Link>,
      không đặt, sửa hay hủy lệnh và không bao giờ xin mã OTP.
    </>
  );

  return (
    <>
      {status.connected ? (
        <SettingsSection title="DNSE" hint={intro}>
          <SettingRow title="Trạng thái" value={<StatusOk>Đã kết nối</StatusOk>} />
          <SettingRow
            title="API key"
            note={status.connected_at && `Kết nối từ ${fmtDate(status.connected_at.slice(0, 10))}`}
            value={<span className="font-mono">…{status.key_tail}</span>}
          />
          <SettingRow title="Đồng bộ lần cuối" value={status.synced_at ? fmtDate(status.synced_at.slice(0, 10)) : "Chưa đồng bộ"} />
          <SettingRow
            title="Tiểu khoản"
            note={accounts ? undefined : <span className="font-mono">{status.account_no}</span>}
            actions={accounts ? (
              <select
                aria-label="Tiểu khoản"
                value={status.account_no}
                disabled={busy}
                onChange={(e) => void pick(e.target.value)}
                className={`${SETTINGS_INPUT} font-mono`}
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.id}{a.deal ? " (theo deal)" : ""}</option>
                ))}
              </select>
            ) : <PillButton disabled={busy} onClick={() => void loadAccounts()}>Đổi tiểu khoản</PillButton>}
          />
          <SettingRow
            title="Ngắt kết nối"
            note="Xóa key, secret khỏi hệ thống. Mã trong Danh mục vẫn giữ nguyên."
            actions={<PillButton disabled={busy} onClick={() => setConfirmOff(true)}>Ngắt kết nối</PillButton>}
          />
        </SettingsSection>
      ) : (
        <SettingsSection title="Tài khoản chứng khoán" hint={intro}>
          <SettingRow title="Trạng thái" value="Chưa kết nối" />
          <SettingRow title="Cách lấy khóa">
            <ol className="m-0 flex list-decimal flex-col gap-1 pl-5 text-[13px] text-muted">
              <li>Đăng ký Open API trên Entrade X, mục Thông tin cá nhân → Light Speed.</li>
              <li>Tạo một API key riêng cho việc này. API secret chỉ hiện một lần, chép ngay.</li>
              <li>Dán vào ô bên dưới. Muốn thôi thì thu hồi key trên Entrade X hoặc bấm Ngắt kết nối.</li>
            </ol>
          </SettingRow>
          <form onSubmit={connect} noValidate className="flex flex-col gap-4 py-4">
            <label className="flex flex-col gap-1.5">
              API key
              <input value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" spellCheck={false} className={`${SETTINGS_INPUT} font-mono`} />
            </label>
            <label className="flex flex-col gap-1.5">
              API secret
              <input type="password" value={secret} onChange={(e) => setSecret(e.target.value)} autoComplete="new-password" spellCheck={false} className={`${SETTINGS_INPUT} font-mono`} />
            </label>
            <p className="m-0 text-[13px] text-muted">
              Key và secret được mã hóa trước khi lưu, không hiện lại ở đâu và không gửi cho Agent hay vào tin cảnh báo.
            </p>
            <PillButton type="submit" variant="primary" disabled={busy} className="self-start">{busy ? "Đang kiểm tra với DNSE…" : "Kết nối"}</PillButton>
          </form>
        </SettingsSection>
      )}
      {error && error.code !== PLAN_REQUIRED && !confirmOff && <p role="alert" className="mx-0.5 mt-3 mb-0 text-neg">{error.message}</p>}
      {confirmOff && (
        <ConfirmDialog
          title="Ngắt kết nối DNSE?"
          body="Xóa key, secret khỏi hệ thống. Mã trong Danh mục vẫn giữ nguyên."
          confirm="Ngắt kết nối"
          busy={busy}
          error={error?.message}
          onConfirm={() => void disconnect()}
          onClose={() => { setConfirmOff(false); setError(null); }}
        />
      )}
    </>
  );
}
