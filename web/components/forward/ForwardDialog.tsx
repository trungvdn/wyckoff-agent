"use client";

// Form thêm một vị thế giả định (#60): mã, số lượng, giá mua, ngày mua và quy tắc bán (nhập tay hoặc chép từ bộ quy tắc).
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { parseCost, parseQuantity } from "@/components/portfolio/HoldingDialog";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { ApiError, addForwardPosition } from "@/lib/api";
import { fmtMillion, fmtRatio } from "@/lib/format";
import { SYMBOL_RE } from "@/lib/market";
import type { ForwardTest } from "@/lib/types";

const FIELD = "h-11 w-full rounded-lg border border-line-strong bg-sunken px-3 font-mono text-[15px] text-fg outline-none transition-colors focus:border-pos";
const LABEL = "flex flex-col gap-1.5 text-[13px] text-muted";
const pctCost = (x: number) => `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(x)}%`;

interface Picked {
  kind: string;
  value: number | null;
  label: string;
  side: "profit" | "loss";
  period: number | null;
  volMin: number;
  minSessions: number;
}

/** "-4", "5,5", "5.5" -> số; không phải số -> null. */
function parseRuleValue(raw: string): number | null {
  const t = raw.trim().replace(",", ".");
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}

export function ForwardDialog({ data, onClose, onSaved }: { data: ForwardTest; onClose: () => void; onSaved: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const kinds = data.rule_catalog.flatMap((g) => g.kinds);
  const [symbol, setSymbol] = useState("");
  const [quantity, setQuantity] = useState("");
  const [price, setPrice] = useState("");
  const [buyDate, setBuyDate] = useState("");
  const [kind, setKind] = useState(kinds[0]?.kind ?? "");
  const [value, setValue] = useState(kinds[0]?.default_value != null ? String(kinds[0].default_value) : "");
  const [side, setSide] = useState<"profit" | "loss">("loss");
  const [period, setPeriod] = useState("");
  const [volMin, setVolMin] = useState("");
  const [minSessions, setMinSessions] = useState("1");
  const [picked, setPicked] = useState<Picked[]>([]);
  const [setId, setSetId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const spec = kinds.find((k) => k.kind === kind);
  const needsValue = !!spec?.value_label;
  const needsPeriod = !!spec?.period_label;
  const fixedSide = spec?.fixed_side;
  const q = parseQuantity(quantity);
  const c = parseCost(price);

  function pickKind(next: string) {
    const s = kinds.find((k) => k.kind === next);
    setKind(next);
    setValue(s?.default_value != null ? String(s.default_value).replace(".", ",") : "");
    setPeriod(s?.default_period != null ? String(s.default_period) : "");
    setVolMin("");
    setMinSessions("1");
  }

  function addRule() {
    if (!spec) return;
    const v = needsValue || value.trim() ? parseRuleValue(value) : null;
    if (needsValue && v === null) return setError("Nhập giá trị của quy tắc.");
    if (spec.line && v !== null && v > 0) return setError("Nhập 0 hoặc số âm, ví dụ -4 là đóng cửa dưới đường 4%.");
    if (picked.length >= data.rule_limit) return setError(`Tối đa ${data.rule_limit} quy tắc cho một vị thế.`);
    let n: number | null = null;
    if (needsPeriod) {
      n = /^\d+$/.test(period.trim()) ? Number(period.trim()) : null;
      const [lo, hi] = [spec.period_min ?? 2, spec.period_max ?? 250];
      if (n === null || n < lo || n > hi) return setError(`Chu kỳ SMA là số nguyên từ ${lo} đến ${hi} phiên.`);
    }
    let vol = 0;
    let sessions = 1;
    if (spec.below_options) {
      vol = volMin.trim() ? (parseRuleValue(volMin) ?? -1) : 0;
      if (vol < 0 || vol > 100) return setError("Khối lượng tính bằng số lần trung bình 20 phiên, từ 0 đến 100.");
      sessions = /^\d+$/.test(minSessions.trim()) ? Number(minSessions.trim()) : 0;
      if (sessions < 1 || sessions > 250) return setError("Số phiên nằm dưới là số nguyên từ 1 đến 250.");
    }
    const key = (p: { kind: string; value: number | null; period: number | null; volMin: number; minSessions: number }) =>
      `${p.kind}|${p.value}|${p.period}|${p.volMin}|${p.minSessions}`;
    const item = { kind, value: v, period: n, volMin: vol, minSessions: sessions };
    if (picked.some((p) => key(p) === key(item))) return setError("Quy tắc này đã có trong danh sách.");
    const base = spec.line
      ? `Đóng cửa dưới ${spec.line}${n ?? ""}${v ? ` ${Math.abs(v)}%` : ""}`
      : needsValue && v !== null ? `${spec.label.replace(/\s*\(.*\)$/, "")} ${v}` : spec.label;
    const label = `${base}${vol ? ` · khối lượng từ ${fmtRatio(vol)} lần TB20` : ""}${sessions > 1 ? ` · ${sessions} phiên` : ""}`;
    setError(null);
    setPicked([...picked, { ...item, label, side: fixedSide ?? side }]);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const s = symbol.trim();
    if (!SYMBOL_RE.test(s)) return setError("Mã gồm 3–10 ký tự chữ hoặc số.");
    if (q === null) return setError("Số lượng phải là số nguyên lớn hơn 0.");
    if (c === null) return setError("Giá mua phải lớn hơn 0, tính bằng nghìn đồng.");
    if (!buyDate) return setError("Chọn ngày mua.");
    if (!picked.length && setId === null) return setError("Chọn ít nhất một quy tắc bán.");
    setSaving(true);
    setError(null);
    try {
      await addForwardPosition({
        symbol: s, quantity: q, buy_price: c, buy_date: buyDate,
        rules: picked.map((p) => ({ kind: p.kind, value: p.value, side: p.side, period: p.period ?? 0, vol_min: p.volMin, min_sessions: p.minSessions })),
        rule_set_id: setId,
      });
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không lưu được. Thử lại sau.");
      setSaving(false);
    }
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto max-h-[calc(100dvh-32px)] w-[520px] max-w-[calc(100vw-32px)] overflow-y-auto rounded-xl border border-line bg-surface p-6 text-sm text-fg backdrop:bg-black/60"
    >
      <h2 id={titleId} className="m-0 text-lg font-semibold">Thêm vị thế giả định</h2>
      <p className="mt-1 mb-0 text-xs text-faint">Không phải lệnh thật. Quy tắc đạt thì vị thế hiện nhãn Chốt lãi hoặc Chốt lỗ; bạn tự quyết chốt hay giữ.</p>
      <form onSubmit={submit} noValidate className="mt-4 flex flex-col gap-3.5">
        <label className={LABEL}>
          Mã cổ phiếu
          <input
            value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} autoFocus maxLength={10} spellCheck={false}
            autoCapitalize="characters" autoComplete="off" placeholder="VD: HPG"
            className={cx(FIELD, "font-semibold uppercase placeholder:font-normal placeholder:text-faint")}
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className={LABEL}>
            Số lượng (cổ phiếu)
            <input value={quantity} onChange={(e) => setQuantity(e.target.value)} inputMode="numeric" autoComplete="off" className={FIELD} />
          </label>
          <label className={LABEL}>
            Giá mua (nghìn đồng)
            <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" autoComplete="off" className={FIELD} />
          </label>
        </div>
        <label className={LABEL}>
          Ngày mua
          <input type="date" value={buyDate} onChange={(e) => setBuyDate(e.target.value)} className={cx(FIELD, "[color-scheme:dark]")} />
        </label>
        {q !== null && c !== null && (
          <p className="m-0 rounded-lg bg-sunken px-3 py-2.5 text-fg-2">
            Tổng giá vốn <span className="font-mono font-semibold">{fmtMillion(q * c * 1000)}</span>
          </p>
        )}

        <fieldset className="m-0 flex flex-col gap-2.5 rounded-lg border border-line p-3">
          <legend className="px-1 text-[13px] font-semibold">Quy tắc bán</legend>
          {data.rule_sets.length > 0 && (
            <label className={LABEL}>
              Chép từ bộ quy tắc (chỉ các quy tắc theo giá)
              <select value={setId ?? ""} onChange={(e) => setSetId(e.target.value ? Number(e.target.value) : null)} className={cx(FIELD, "font-sans")}>
                <option value="">Không dùng bộ quy tắc</option>
                {data.rule_sets.map((s) => (
                  <option key={s.id} value={s.id} disabled={s.usable === 0}>{s.name} ({s.usable}/{s.total} quy tắc dùng được)</option>
                ))}
              </select>
            </label>
          )}
          <label className={LABEL}>
            Thêm quy tắc
            <select value={kind} onChange={(e) => pickKind(e.target.value)} className={cx(FIELD, "font-sans")}>
              {data.rule_catalog.map((g) => (
                <optgroup key={g.group} label={g.group}>
                  {g.kinds.map((k) => <option key={k.kind} value={k.kind}>{k.label}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
            {needsPeriod && (
              <label className={LABEL}>
                {spec?.period_label}
                <input value={period} onChange={(e) => setPeriod(e.target.value)} inputMode="numeric" autoComplete="off" className={FIELD} />
              </label>
            )}
            {needsValue && (
              <label className={LABEL}>
                {spec?.value_label}
                <input value={value} onChange={(e) => setValue(e.target.value)} inputMode="decimal" autoComplete="off" className={FIELD} />
              </label>
            )}
            {spec?.below_options && (
              <>
                <label className={LABEL}>
                  Khối lượng từ (lần TB20 phiên)
                  <input value={volMin} onChange={(e) => setVolMin(e.target.value)} inputMode="decimal" autoComplete="off" placeholder="Bỏ trống: không xét" className={cx(FIELD, "placeholder:font-sans placeholder:text-xs placeholder:text-faint")} />
                </label>
                <label className={LABEL}>
                  Số phiên nằm dưới liên tục
                  <input value={minSessions} onChange={(e) => setMinSessions(e.target.value)} inputMode="numeric" autoComplete="off" className={FIELD} />
                </label>
              </>
            )}
            {!fixedSide && (
              <label className={LABEL}>
                Loại
                <select value={side} onChange={(e) => setSide(e.target.value as "profit" | "loss")} className={cx(FIELD, "font-sans")}>
                  <option value="loss">Chốt lỗ</option>
                  <option value="profit">Chốt lãi</option>
                </select>
              </label>
            )}
            <Button variant="ghost" onClick={addRule} className={cx("h-11", fixedSide && "sm:col-span-2")}>Thêm quy tắc</Button>
          </div>
          {spec?.value_hint && <p className="m-0 text-xs text-faint">{spec.value_hint}</p>}
          {picked.length > 0 && (
            <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
              {picked.map((p, i) => (
                <li key={`${p.kind}-${p.value}`} className="flex items-center gap-1 rounded-full bg-raised py-1 pr-1 pl-3 text-[13px]">
                  <span>{p.label}</span>
                  <button
                    type="button"
                    aria-label={`Bỏ quy tắc ${p.label}`}
                    onClick={() => setPicked(picked.filter((_, j) => j !== i))}
                    className="inline-grid size-7 cursor-pointer place-items-center rounded-full text-muted hover:text-neg"
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="m-0 text-xs text-faint">
            Hệ thống không tự bán. Lần đầu quy tắc đạt (theo giá đóng cửa) được ghi lại cùng giá mở cửa phiên sau, để so lệnh chốt
            của bạn với bán theo quy tắc; lợi suất trừ chi phí khứ hồi {pctCost(data.cost_pct)}.
          </p>
        </fieldset>

        {error && <p role="alert" className="m-0 text-neg">{error}</p>}
        <div className="mt-1 flex justify-end gap-2">
          <Button variant="ghost" disabled={saving} onClick={() => ref.current?.close()}>Hủy</Button>
          <Button type="submit" disabled={saving}>{saving ? "Đang lưu…" : "Lưu"}</Button>
        </div>
      </form>
    </dialog>
  );
}
