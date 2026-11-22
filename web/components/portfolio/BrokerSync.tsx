"use client";

// Đồng bộ Nắm giữ từ DNSE (#19, docs/broker-dnse.md): xem trước rồi mới ghi, người dùng chọn từng mã. Mã mới lấy ngày mua
// từ DNSE; mã đã có chỉ đổi số lượng, giá vốn, giữ ngày mua; mã không còn trên DNSE không bị xóa. Số lưu lại lấy từ ảnh
// chụp DNSE ở server, giao diện chỉ gửi danh sách mã. Phần chênh số lượng khớp được với lịch sử lệnh (#69) thì ghi thành
// lệnh Mua thêm, Chốt với ngày, giá khớp thật; không khớp được thì sửa thẳng.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PLAN_REQUIRED, PlanRequired } from "@/components/billing/PlanRequired";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { ApiError, previewDnse, syncDnse } from "@/lib/api";
import { fmtDate, fmtInt, fmtMillion, fmtPrice } from "@/lib/format";
import { ACCOUNT_BROKER_HREF } from "@/lib/market";
import type { BrokerPreview, BrokerPreviewRow, BrokerSide, BrokerSyncResult, BrokerSyncStep } from "@/lib/types";

const ACTION_LABEL: Record<BrokerPreviewRow["action"], string> = {
  add: "Thêm mới",
  update: "Cập nhật",
  same: "Đã khớp",
  missing: "Không có trên DNSE",
};

const RESULT_LABEL: Record<BrokerSyncResult["result"], string> = {
  added: "đã thêm",
  updated: "đã cập nhật",
  replayed: "đã ghi theo lịch sử lệnh",
  unchanged: "không đổi",
  error: "lỗi",
};

const HISTORY_NOTE: Record<BrokerPreview["history"], string | null> = {
  ok: null,
  incomplete: "DNSE trả thiếu lịch sử lệnh nên mã thay đổi số lượng sẽ được sửa thẳng.",
  unavailable: "Không đọc được lịch sử lệnh từ DNSE nên mã thay đổi số lượng sẽ được sửa thẳng.",
};

/** Mã chọn được: thêm mới, cập nhật, hoặc không còn trên DNSE nhưng khớp được lệnh bán trong lịch sử. */
function selectable(r: BrokerPreviewRow) {
  return r.action === "add" || r.action === "update" || (r.action === "missing" && r.method === "history");
}

/** Chọn sẵn mọi mã đổi số lượng; mã chỉ lệch giá vốn (thường do phí) để người dùng tự chọn. */
function preselected(r: BrokerPreviewRow) {
  if (!selectable(r)) return false;
  return r.action !== "update" || r.local?.quantity !== r.remote?.quantity;
}

function stepLabel(s: BrokerSyncStep) {
  const what = s.kind === "buy" ? "Mua thêm" : s.side === "profit" ? "Chốt lãi" : "Chốt lỗ";
  return `${what} ${fmtInt(s.quantity)} cp · ${fmtPrice(s.price)} · ${fmtDate(s.date)}`;
}

function Plan({ row }: { row: BrokerPreviewRow }) {
  if (row.method === "history" && row.steps) {
    const diff = row.remote && row.cost_after !== null && Math.abs(row.cost_after - row.remote.cost) >= 0.0005;
    return (
      <div className="mt-1 flex flex-col gap-0.5 text-xs text-muted">
        <span>Theo lịch sử lệnh:</span>
        <ul className="m-0 list-none p-0">
          {row.steps.map((s) => (
            <li key={`${s.order_id}-${s.kind}`} className="font-mono">{stepLabel(s)}</li>
          ))}
        </ul>
        {diff && (
          <span>
            Giá vốn sau khi ghi <span className="font-mono">{fmtPrice(row.cost_after)}</span>, DNSE{" "}
            <span className="font-mono">{fmtPrice(row.remote?.cost)}</span>
          </span>
        )}
      </div>
    );
  }
  if (row.method === "direct") return <div className="mt-1 text-xs text-muted">Sửa thẳng số lượng, giá vốn</div>;
  return null;
}

function Side({ side }: { side: BrokerSide | null }) {
  if (!side) return <span className="text-faint">—</span>;
  return (
    <span className="font-mono">
      {fmtInt(side.quantity)} cp · {fmtPrice(side.cost)}
    </span>
  );
}

/** `fresh`: gọi DNSE lại ngay khi mở, không dùng ảnh chụp server đang giữ (Sổ lệnh mở sau khi lệnh vừa khớp, #74). */
export function BrokerSyncDialog({ onClose, onDone, fresh = false }: { onClose: () => void; onDone: () => void; fresh?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<BrokerPreview | null>(null);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<BrokerSyncResult[] | null>(null);

  function show(p: BrokerPreview) {
    setData(p);
    setPicked(new Set(p.rows.filter(preselected).map((r) => r.symbol)));
  }

  function fail(err: unknown) {
    setError(err instanceof ApiError ? { message: err.message, code: err.code } : { message: "Không tải được dữ liệu DNSE." });
  }

  /** Bấm Lấy lại: gọi DNSE lại, bỏ ảnh chụp đang giữ ở server. */
  async function reload() {
    setBusy(true);
    setError(null);
    try {
      show(await previewDnse(true));
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    previewDnse(fresh).then(show, fail);
  }, [fresh]);

  function toggle(symbol: string, on: boolean) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(symbol);
      else next.delete(symbol);
      return next;
    });
  }

  async function apply() {
    setBusy(true);
    setError(null);
    try {
      const res = await syncDnse([...picked]);
      setResults(res.results);
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? { message: err.message, code: err.code } : { message: "Không đồng bộ được. Thử lại sau." });
    } finally {
      setBusy(false);
    }
  }

  const notConnected = error?.code === "dnse_not_connected" || error?.code === "dnse_reconnect";
  const b = data?.balances;
  return (
    <dialog
      ref={ref}
      aria-label="Đồng bộ từ DNSE"
      onClose={onClose}
      className="m-auto w-[640px] max-w-[calc(100vw-32px)] rounded-xl border border-line bg-surface p-5 text-sm text-fg backdrop:bg-black/60"
    >
      <div className="flex flex-col gap-3">
        <p className="m-0 text-[13px] font-semibold">
          Đồng bộ từ DNSE{data && <> · tiểu khoản <span className="font-mono">{data.account_no}</span></>}
        </p>
        {!data && !error && <p role="status" className="m-0 text-muted">Đang lấy dữ liệu từ DNSE…</p>}
        {error?.code === PLAN_REQUIRED && <PlanRequired compact message={error.message} />}
        {notConnected && (
          <p className="m-0 text-muted">
            {error.message}{" "}
            <Link href={ACCOUNT_BROKER_HREF} className="text-pos underline">Mở trang Kết nối DNSE</Link>
          </p>
        )}
        {data && b && (
          <p className="m-0 text-xs text-muted">
            Tiền mặt <span className="font-mono text-fg-2">{fmtMillion(b.totalCash)}</span> · rút được{" "}
            <span className="font-mono text-fg-2">{fmtMillion(b.withdrawableCash)}</span> · nợ{" "}
            <span className="font-mono text-fg-2">{fmtMillion(b.totalDebt)}</span>
          </p>
        )}
        {data && !results && HISTORY_NOTE[data.history] && (
          <p className="m-0 text-xs text-event">{HISTORY_NOTE[data.history]}</p>
        )}
        {data && !results && (
          data.rows.length === 0 ? (
            <p className="m-0 text-muted">Tiểu khoản này không có cổ phiếu nào và Nắm giữ đang trống.</p>
          ) : (
            <div className="max-h-[50vh] overflow-auto rounded-lg border border-line">
              <table className="w-full border-collapse text-[13px]">
                <thead>
                  <tr className="text-left text-xs text-muted">
                    <th className="px-3 py-2 font-medium"><span className="sr-only">Chọn</span></th>
                    <th className="px-3 py-2 font-medium">Mã</th>
                    <th className="px-3 py-2 font-medium">Trên DNSE</th>
                    <th className="px-3 py-2 font-medium">Trong Nắm giữ</th>
                    <th className="px-3 py-2 font-medium">Việc</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => {
                    return (
                      <tr key={r.symbol} className="border-t border-line align-top">
                        <td className="px-3 py-2">
                          {selectable(r) && (
                            <input
                              type="checkbox"
                              aria-label={`Đồng bộ ${r.symbol}`}
                              checked={picked.has(r.symbol)}
                              disabled={busy}
                              onChange={(e) => toggle(r.symbol, e.target.checked)}
                              className="size-4 accent-pos"
                            />
                          )}
                        </td>
                        <td className="px-3 py-2 font-mono font-semibold">{r.symbol}</td>
                        <td className="px-3 py-2"><Side side={r.remote} /></td>
                        <td className="px-3 py-2"><Side side={r.local} /></td>
                        <td className={cx("px-3 py-2", r.action === "missing" ? "text-event" : r.action === "same" ? "text-muted" : "text-fg")}>
                          {ACTION_LABEL[r.action]}
                          <Plan row={r} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        )}
        {data && !results && (
          <p className="m-0 text-xs text-faint">
            Mã mới lấy ngày mua từ DNSE. Mã đã có: phần chênh khớp được với lịch sử lệnh thì ghi thành lệnh Mua thêm, Chốt
            với ngày và giá khớp; không khớp được thì sửa thẳng số lượng, giá vốn. Ngày mua giữ nguyên nên quy tắc theo số
            phiên nắm giữ, đỉnh từ lúc mua không đặt lại. Mã không còn trên DNSE mà không khớp được lệnh bán thì không bị
            xóa: dùng Chốt lãi / Chốt lỗ nếu đã bán.
          </p>
        )}
        {results && (
          <ul aria-label="Kết quả đồng bộ" className="m-0 flex list-none flex-col gap-1 p-0">
            {results.map((r) => (
              <li key={r.symbol} className={r.result === "error" ? "text-neg" : "text-fg-2"}>
                <span className="font-mono font-semibold">{r.symbol}</span>: {RESULT_LABEL[r.result]}
                {r.result === "replayed" && r.steps !== undefined && ` (${fmtInt(r.steps)} lệnh)`}
                {r.message && ` (${r.message})`}
              </li>
            ))}
          </ul>
        )}
        {error && !notConnected && error.code !== PLAN_REQUIRED && <p role="alert" className="m-0 text-neg">{error.message}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          {data && !results && (
            <Button variant="ghost" disabled={busy} onClick={() => void reload()}>Lấy lại</Button>
          )}
          <Button variant="ghost" disabled={busy} onClick={() => ref.current?.close()}>{results ? "Đóng" : "Hủy"}</Button>
          {data && !results && (
            <Button disabled={busy || picked.size === 0} onClick={() => void apply()}>
              {busy ? "Đang xử lý…" : `Đồng bộ ${picked.size} mã`}
            </Button>
          )}
        </div>
      </div>
    </dialog>
  );
}
