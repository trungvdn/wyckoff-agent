"use client";

// Giới hạn an toàn khi đặt lệnh (#76, docs/broker-dnse.md#giới-hạn-an-toàn-76): trần một lệnh và trần tổng trong ngày,
// đơn vị đồng ở API, nhập theo triệu đồng. Server kiểm tra ở mọi lệnh đặt, sửa (check_order); ngoài Sandbox chưa đặt đủ
// hai trần thì không gửi lệnh nào. Tăng hoặc bỏ trần cần xác nhận lại (#78); giảm trần thì ghi ngay.
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, cx } from "@/components/ui/Card";
import { getDnseLimits, reauth, setDnseLimits } from "@/lib/api";
import { fmtMillion } from "@/lib/format";
import type { TradingLimits } from "@/lib/types";
import { Modal, errMessage, inputCls, parsePrice } from "./OrderTicket";

const toInput = (vnd: number | null) => (vnd == null ? "" : String(vnd / 1e6).replace(".", ","));

/** Triệu đồng (chuỗi nhập) ra đồng; để trống là bỏ trần. `undefined`: nhập sai. */
function toVnd(raw: string): number | null | undefined {
  if (!raw.trim()) return null;
  const v = parsePrice(raw);
  return v == null ? undefined : Math.round(v * 1e6);
}

function EditLimits({ limits, onClose, onSaved }: { limits: TradingLimits; onClose: () => void; onSaved: (l: TradingLimits) => void }) {
  const [orderMax, setOrderMax] = useState(toInput(limits.order_max_vnd));
  const [dailyMax, setDailyMax] = useState(toInput(limits.daily_max_vnd));
  const [secret, setSecret] = useState("");
  const [needReauth, setNeedReauth] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const o = toVnd(orderMax);
    const d = toVnd(dailyMax);
    if (o === undefined || d === undefined) return setError("Nhập số triệu đồng lớn hơn 0, hoặc để trống để bỏ trần.");
    setBusy(true);
    setError(null);
    try {
      if (needReauth) await reauth({ code: secret, password: secret });
      onSaved(await setDnseLimits(o, d));
    } catch (err) {
      const m = errMessage(err, "Không lưu được giới hạn.");
      if (m.code === "reauth_required") setNeedReauth(true);
      setError(m.code === "reauth_required" ? "Tăng hoặc bỏ trần cần xác nhận lại bằng mật khẩu hoặc mã hai lớp." : m.message);
      setBusy(false);
    }
  }

  return (
    <Modal label="Sửa giới hạn an toàn" onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Trần một lệnh (triệu đồng)</span>
            <input value={orderMax} onChange={(e) => setOrderMax(e.target.value)} inputMode="decimal" className={cx(inputCls, "font-mono")} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Trần trong ngày (triệu đồng)</span>
            <input value={dailyMax} onChange={(e) => setDailyMax(e.target.value)} inputMode="decimal" className={cx(inputCls, "font-mono")} />
          </label>
        </div>
        {needReauth && (
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Mật khẩu hoặc mã hai lớp</span>
            <input value={secret} onChange={(e) => setSecret(e.target.value)} type="password" autoComplete="current-password"
              className={inputCls} />
          </label>
        )}
        <p className="m-0 text-xs text-faint">
          Tính trên giá đặt × khối lượng, cả lệnh mua và bán, kể cả lệnh đặt trong app DNSE. Để trống là bỏ trần
          {limits.required ? "; ngoài Sandbox chưa đặt đủ hai trần thì không gửi được lệnh nào" : ""}.
        </p>
        {error && <p role="alert" className="m-0 text-neg">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" disabled={busy} onClick={onClose}>Đóng</Button>
          <Button type="submit" disabled={busy}>{busy ? "Đang lưu…" : "Lưu giới hạn"}</Button>
        </div>
      </form>
    </Modal>
  );
}

/** Thẻ Giới hạn an toàn ở Sổ lệnh. `version` đổi (sau khi đặt, sửa, hủy lệnh) thì tải lại giá trị đã dùng hôm nay. */
export function TradingLimitsCard({ version }: { version: number }) {
  const [limits, setLimits] = useState<TradingLimits | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  const load = useCallback(() => {
    getDnseLimits().then((l) => { setLimits(l); setError(null); }, (err) => setError(errMessage(err, "Không tải được giới hạn.").message));
  }, []);
  useEffect(() => load(), [load, version]);

  const used = limits?.used_today_vnd;
  const daily = limits?.daily_max_vnd;
  return (
    <Card className="gap-3" labelledBy="gioi-han">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="gioi-han" className="m-0 text-[15px] font-semibold">Giới hạn an toàn</h2>
        {limits && <Button variant="ghost" className="ml-auto" onClick={() => setEditing(true)}>Sửa</Button>}
      </div>
      {error && <p role="alert" className="m-0 text-neg">{error}</p>}
      {!limits && !error && <p role="status" className="m-0 text-muted">Đang tải…</p>}
      {limits && (
        <>
          {limits.required && !limits.complete && (
            <p role="alert" className="m-0 text-event">Chưa đặt đủ hai trần: lệnh sẽ không được gửi tới DNSE cho tới khi đặt.</p>
          )}
          <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-1 text-[13px]">
            <dt className="text-muted">Trần một lệnh</dt>
            <dd className="m-0 font-mono">{limits.order_max_vnd == null ? "Chưa đặt" : fmtMillion(limits.order_max_vnd)}</dd>
            <dt className="text-muted">Trần trong ngày</dt>
            <dd className="m-0 font-mono">{daily == null ? "Chưa đặt" : fmtMillion(daily)}</dd>
            {daily != null && (
              <>
                <dt className="text-muted">Đã dùng hôm nay</dt>
                <dd className="m-0 font-mono">{used == null ? "Không đọc được sổ lệnh" : `${fmtMillion(used)} / ${fmtMillion(daily)}`}</dd>
              </>
            )}
          </dl>
          {daily != null && used != null && (
            <div className="h-1.5 overflow-hidden rounded-full bg-sunken" aria-hidden>
              <div className={cx("h-full rounded-full", used >= daily ? "bg-neg" : "bg-pos")} style={{ width: `${Math.min(100, (used / daily) * 100)}%` }} />
            </div>
          )}
        </>
      )}
      {editing && limits && (
        <EditLimits limits={limits} onClose={() => setEditing(false)} onSaved={(l) => { setLimits(l); setEditing(false); }} />
      )}
    </Card>
  );
}
