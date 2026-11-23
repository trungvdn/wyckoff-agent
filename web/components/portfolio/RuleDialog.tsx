"use client";

// Form thêm / sửa / xóa một quy tắc bán, của một mã hoặc trong một bộ quy tắc (#38).
// Xem trước trạng thái trên một mã bằng API, chưa lưu gì cho tới khi bấm Lưu.
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { ApiError, addRule, addSetRule, deleteRule, deleteSetRule, previewRule, updateRule, updateSetRule, type RuleOptions } from "@/lib/api";
import { fmtPct2, fmtPrice } from "@/lib/format";
import { ruleNowText } from "@/lib/today";
import type { RuleCatalogGroup, RuleItem } from "@/lib/types";
import { parseCost } from "./HoldingDialog";

/** "-4", "−4,5" hoặc "-4%" -> số; chỉ nhận 0 hoặc số âm. */
export function parseOffset(raw: string): number | null {
  const s = raw.trim().replace("−", "-").replace("%", "").replace(",", ".").trim();
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return n <= 0 && n > -100 ? n || 0 : null;
}

/** Số có dấu, dấu thập phân là phẩy hoặc chấm: "-10", "2,5", "−3". */
export function parseNumber(raw: string): number | null {
  const s = raw.trim().replace("−", "-").replace("%", "").replace(",", ".").trim();
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) || 0 : null;
}

/** Giá trị theo loại: đường trung bình nhận 0 hoặc số âm; lãi dưới nhận cả số âm; RS nhận 0; còn lại số dương. */
function parseValue(kind: string, isOffset: boolean, raw: string): number | null {
  if (isOffset) return parseOffset(raw);
  if (kind === "pl_below") {
    const n = parseNumber(raw);
    return n !== null && n > -100 ? n : null;
  }
  if (kind === "rs_weak") {
    const n = parseNumber(raw);
    return n !== null && n >= 0 ? n : null;
  }
  return parseCost(raw);
}

/** Hai ô thêm của quy tắc "đóng cửa dưới": để trống khối lượng là không xét; số phiên là số nguyên từ 1. */
function parseOptions(volRaw: string, sessRaw: string): RuleOptions | null {
  const vol = volRaw.trim() === "" ? 0 : parseNumber(volRaw);
  const sess = sessRaw.trim() === "" ? 1 : Number(sessRaw.trim());
  if (vol === null || vol < 0 || !Number.isInteger(sess) || sess < 1) return null;
  return { vol_min: vol, min_sessions: sess };
}

const NO_OPTIONS: RuleOptions = { vol_min: 0, min_sessions: 1 };

const FIELD = "h-11 w-full rounded-lg border border-line-strong bg-sunken px-3 text-[15px] text-fg outline-none transition-colors focus:border-pos disabled:text-muted";
const LABEL = "flex flex-col gap-1.5 text-[13px] text-muted";

function Preview({ item, cost, line }: { item: RuleItem; cost: number | null; line?: string }) {
  const status = item.met ? `đạt${item.since ? ` từ ${item.since.split("-").reverse().join("/")}` : ""}` : "chưa đạt";
  const mono = "font-mono font-semibold tabular-nums";
  if (item.note) return <p className="m-0 rounded-lg bg-sunken px-3 py-2.5 text-fg-2">{item.note}.</p>;
  const priced = item.threshold !== null && (item.now_type === "price" || item.now_type === "pct");
  return (
    <div className="flex flex-col gap-0.5 rounded-lg bg-sunken px-3 py-2.5 text-fg-2">
      {item.now_type === "text" ? (
        <div>Cần giai đoạn <span className="font-semibold">{item.threshold_text}</span></div>
      ) : priced ? (
        <div>
          {item.now_type === "pct" && cost !== null && <>Giá vốn <span className={mono}>{fmtPrice(cost)}</span> → </>}
          {line && item.reference !== null && <>{line} <span className={mono}>{fmtPrice(item.reference)}</span> → </>}
          ngưỡng giá <span className={mono}>{fmtPrice(item.threshold)}</span>
        </div>
      ) : item.threshold_text ? (
        <div>Cần {item.threshold_text}</div>
      ) : null}
      <div>
        {item.now !== null && (
          <>
            Hiện tại <span className={item.now_type === "text" ? "font-semibold" : mono}>{ruleNowText(item)}</span>:{" "}
          </>
        )}
        <span className="font-semibold">{status}</span>
        {item.gap_pct !== null && <>, giá còn cách <span className={mono}>{fmtPct2(item.gap_pct)}</span></>}
      </div>
      {item.detail && <div>{item.detail}</div>}
    </div>
  );
}

/** Phần cấu hình của một quy tắc: quy tắc của mã (có `symbol`) hoặc quy tắc trong bộ. */
export type RuleDraft = Pick<RuleItem, "id" | "kind" | "value" | "side" | "sufficient" | "vol_min" | "min_sessions" | "period"> & { symbol?: string };

export function RuleDialog({ symbols, symbol: initialSymbol, rule, ruleSet, catalog, costOf, onClose, onSaved, save }: {
  symbols: string[];
  symbol: string;
  rule: RuleDraft | null;
  /** Có: quy tắc trong bộ này; mã chỉ dùng để xem trước. */
  ruleSet?: { id: number; name: string };
  catalog: RuleCatalogGroup[];
  costOf: (symbol: string) => number | null;
  onClose: () => void;
  onSaved: () => void;
  /** Có: lưu quy tắc mới qua hàm này (Đầu tư giả lập, #85), không có "Đạt là đủ", không xem trước theo Nắm giữ. */
  save?: (symbol: string, kind: string, value: number | null, side: RuleItem["side"], options: RuleOptions) => Promise<unknown>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const editing = rule !== null;
  const [symbol, setSymbol] = useState(initialSymbol);
  const [kind, setKind] = useState(rule?.kind ?? catalog[0]?.kinds[0]?.kind ?? "");
  const defaultOf = (k: string) => {
    const v = catalog.flatMap((g) => g.kinds).find((x) => x.kind === k)?.default_value;
    return v === undefined ? "" : String(v);
  };
  const [raw, setRaw] = useState(rule?.value != null ? String(rule.value).replace(".", ",") : defaultOf(kind));
  const [sideRaw, setSide] = useState<RuleItem["side"]>(rule?.side ?? "loss");
  const [sufficient, setSufficient] = useState(rule?.sufficient ?? false);
  const [volRaw, setVolRaw] = useState(rule?.vol_min ? String(rule.vol_min).replace(".", ",") : "");
  const [sessRaw, setSessRaw] = useState(rule && rule.min_sessions > 1 ? String(rule.min_sessions) : "1");
  const periodOf = (k: string) => {
    const p = catalog.flatMap((g) => g.kinds).find((x) => x.kind === k)?.default_period;
    return p === undefined ? "" : String(p);
  };
  const [periodRaw, setPeriodRaw] = useState(rule?.period ? String(rule.period) : periodOf(kind));
  const [preview, setPreview] = useState<{ key: string; item: RuleItem | null; error: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const def = catalog.flatMap((g) => g.kinds).find((k) => k.kind === kind);
  const needsValue = def?.value_label != null;
  const isOffset = def?.line !== undefined; // đường trung bình: % so với đường, 0 hoặc số âm
  const value = !needsValue ? null : parseValue(kind, isOffset, raw);
  const hasOptions = Boolean(def?.below_options);
  const needsPeriod = def?.period_label != null;
  const [periodMin, periodMax] = [def?.period_min ?? 2, def?.period_max ?? 250];
  const periodNum = /^\d+$/.test(periodRaw.trim()) ? Number(periodRaw.trim()) : null;
  const period = needsPeriod && periodNum !== null && periodNum >= periodMin && periodNum <= periodMax ? periodNum : null;
  const baseOptions = hasOptions ? parseOptions(volRaw, sessRaw) : NO_OPTIONS;
  const options = baseOptions && (!needsPeriod || period !== null) ? { ...baseOptions, period: period ?? 0 } : null;
  const ready = (!needsValue || value !== null) && options !== null;
  const side = def?.fixed_side ?? sideRaw;
  const volMin = options?.vol_min ?? 0;
  const minSessions = options?.min_sessions ?? 1;
  const key = `${symbol}|${kind}|${value}|${volMin}|${minSessions}|${period ?? 0}`;
  const canPreview = ready && symbol !== "" && !save;

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  useEffect(() => {
    if (!canPreview) return;
    const ctl = new AbortController();
    const timer = setTimeout(() => {
      previewRule(symbol, kind, value, ctl.signal, { vol_min: volMin, min_sessions: minSessions, period: period ?? 0 })
        .then((item) => setPreview({ key, item, error: null }))
        .catch((err: unknown) => {
          if (err instanceof ApiError) setPreview({ key, item: null, error: err.message });
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [key, canPreview, symbol, kind, value, volMin, minSessions, period]);

  async function run(action: () => Promise<unknown>) {
    setSaving(true);
    setError(null);
    try {
      await action();
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không lưu được. Thử lại sau.");
      setSaving(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (needsPeriod && period === null) return setError(`Chu kỳ SMA là số nguyên từ ${periodMin} đến ${periodMax} phiên.`);
    if (options === null) return setError("Khối lượng nhập 0 hoặc số dương; số phiên là số nguyên từ 1.");
    if (!ready) {
      const hint = isOffset
        ? "Nhập 0 hoặc số âm, ví dụ -4 là đóng cửa dưới đường 4%."
        : kind === "pl_below" ? "Nhập một số lớn hơn -100." : kind === "rs_weak" ? "Nhập 0 hoặc số dương." : "Nhập một số lớn hơn 0.";
      return setError(hint);
    }
    void run(() => {
      if (save) return save(symbol, kind, value, side, options);
      if (ruleSet) return rule ? updateSetRule(ruleSet.id, rule.id, kind, value, side, sufficient, options) : addSetRule(ruleSet.id, kind, value, side, sufficient, options);
      return rule ? updateRule(rule.id, kind, value, side, sufficient, options) : addRule(symbol, kind, value, side, sufficient, options);
    });
  }

  const shown = preview?.key === key && canPreview ? preview : null;
  const title = ruleSet
    ? (editing ? `Sửa quy tắc trong bộ ${ruleSet.name}` : `Thêm quy tắc vào bộ ${ruleSet.name}`)
    : (editing ? `Sửa quy tắc của ${rule.symbol}` : "Thêm quy tắc bán");

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-[480px] max-w-[calc(100vw-32px)] rounded-xl border border-line bg-surface p-6 text-sm text-fg backdrop:bg-black/60"
    >
      <h2 id={titleId} className="m-0 text-lg font-semibold">{title}</h2>
      <form onSubmit={submit} noValidate className="mt-4 flex flex-col gap-3.5">
        {symbols.length > 0 ? (
          <label className={LABEL}>
            {ruleSet ? "Xem trước trên mã" : save ? "Mã" : "Mã trong danh mục"}
            <select value={symbol} disabled={editing && !ruleSet} onChange={(e) => setSymbol(e.target.value)} className={`${FIELD} font-mono font-semibold [color-scheme:dark]`}>
              {symbols.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            {ruleSet && <span className="text-xs text-faint">Quy tắc áp dụng cho mọi mã gắn bộ này; mã ở đây chỉ để xem trước.</span>}
          </label>
        ) : (
          <p className="m-0 text-xs text-faint">Danh mục chưa có mã nào để xem trước.</p>
        )}
        <label className={LABEL}>
          Loại quy tắc
          <select value={kind} onChange={(e) => {
              setKind(e.target.value);
              setRaw(defaultOf(e.target.value)); // đơn vị mỗi loại mỗi khác nên không giữ số cũ
              setPeriodRaw(periodOf(e.target.value));
              if (!catalog.flatMap((g) => g.kinds).find((k) => k.kind === e.target.value)?.below_options) {
                setVolRaw("");
                setSessRaw("1");
              }
              setError(null);
            }} className={`${FIELD} [color-scheme:dark]`}>
            {catalog.map((g) => (
              <optgroup key={g.group} label={g.group}>
                {g.kinds.map((k) => <option key={k.kind} value={k.kind}>{k.label}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
          <legend className="mb-1.5 p-0 text-[13px] text-muted">Quy tắc này dùng để</legend>
          <div className="grid grid-cols-2 gap-2">
            {(["profit", "loss"] as const).map((s) => (
              <label
                key={s}
                className={cx(
                  "flex h-11 items-center justify-center gap-2 rounded-lg border font-semibold transition-colors",
                  side === s ? (s === "profit" ? "border-pos bg-pos-soft text-pos" : "border-neg bg-neg-soft text-neg") : "border-line-strong text-fg-2",
                  def?.fixed_side ? "cursor-not-allowed" : "cursor-pointer",
                  def?.fixed_side && side !== s && "opacity-50",
                )}
              >
                <input type="radio" name="rule-side" value={s} checked={side === s} disabled={Boolean(def?.fixed_side)} onChange={() => setSide(s)} className="sr-only" />
                {s === "profit" ? "Chốt lãi" : "Chốt lỗ"}
              </label>
            ))}
          </div>
        </fieldset>
        {!save && <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line-strong px-3 py-2.5">
          <input type="checkbox" checked={sufficient} onChange={(e) => setSufficient(e.target.checked)} className="mt-0.5 size-[18px] flex-none accent-pos" />
          <span className="flex flex-col">
            <span className="font-semibold">Đạt là đủ</span>
            <span className="text-xs text-muted">Chỉ cần quy tắc này đạt là đủ điều kiện {side === "profit" ? "chốt lãi" : "chốt lỗ"}, bất kể các quy tắc khác trong {ruleSet ? "bộ" : "nhóm"}.</span>
          </span>
        </label>}
        {needsPeriod && (
          <label className={LABEL}>
            {def?.period_label}
            <input value={periodRaw} onChange={(e) => { setPeriodRaw(e.target.value); setError(null); }} inputMode="numeric" autoComplete="off" className={`${FIELD} font-mono`} />
            <span className="text-xs text-faint">Số nguyên từ {periodMin} đến {periodMax}, ví dụ 9 là SMA9.</span>
          </label>
        )}
        {needsValue && (
          <label className={LABEL}>
            {def?.value_label}
            <input value={raw} onChange={(e) => { setRaw(e.target.value); setError(null); }} inputMode="decimal" autoComplete="off" className={`${FIELD} font-mono`} />
            {def?.value_hint && <span className="text-xs text-faint">{def.value_hint}</span>}
          </label>
        )}
        {!needsValue && def?.value_hint && <p className="m-0 text-xs text-faint">{def.value_hint}</p>}
        {hasOptions && (
          <div className="grid grid-cols-2 gap-3 max-[420px]:grid-cols-1">
            <label className={LABEL}>
              Khối lượng từ (lần TB20 phiên)
              <input value={volRaw} onChange={(e) => { setVolRaw(e.target.value); setError(null); }} inputMode="decimal" autoComplete="off" placeholder="Không xét" className={`${FIELD} font-mono`} />
            </label>
            <label className={LABEL}>
              Nằm dưới ít nhất (phiên)
              <input value={sessRaw} onChange={(e) => { setSessRaw(e.target.value); setError(null); }} inputMode="numeric" autoComplete="off" className={`${FIELD} font-mono`} />
            </label>
            <span className="col-span-full -mt-1.5 text-xs text-faint">Khối lượng tính ở phiên đầu tiên đóng cửa dưới mức. Để trống là không xét; 1 phiên là chỉ cần đóng cửa dưới mức.</span>
          </div>
        )}
        {shown?.item && <Preview item={shown.item} cost={costOf(symbol)} line={needsPeriod && period ? `SMA${period}` : def?.line} />}
        {shown?.error && <p className="m-0 rounded-lg bg-sunken px-3 py-2.5 text-event">{shown.error}</p>}
        <p className="m-0 text-xs text-faint">Tính theo giá đóng cửa. Hệ thống chỉ báo đạt hay chưa, quyết định bán thuộc về bạn.</p>
        {error && <p role="alert" className="m-0 text-neg">{error}</p>}

        {confirmDelete && rule ? (
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium">Xóa quy tắc này?</span>
            <div className="flex gap-2">
              <Button variant="ghost" disabled={saving} onClick={() => setConfirmDelete(false)}>Không</Button>
              <Button disabled={saving} onClick={() => void run(() => (ruleSet ? deleteSetRule(ruleSet.id, rule.id) : deleteRule(rule.id)))} className="bg-neg! text-on-neg! hover:enabled:opacity-90">Xóa</Button>
            </div>
          </div>
        ) : (
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {editing && <Button variant="ghost" disabled={saving} onClick={() => setConfirmDelete(true)} className="text-neg">Xóa quy tắc</Button>}
            <div className="ml-auto flex gap-2">
              <Button variant="ghost" disabled={saving} onClick={() => ref.current?.close()}>Hủy</Button>
              <Button type="submit" disabled={saving}>{saving ? "Đang lưu…" : "Lưu"}</Button>
            </div>
          </div>
        )}
      </form>
    </dialog>
  );
}
