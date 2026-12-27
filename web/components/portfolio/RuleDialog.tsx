"use client";

// Form thêm / sửa / xóa một quy tắc bán, của một mã hoặc trong một bộ quy tắc (#38).
// Xem trước mức giá kích hoạt và trạng thái trên một mã bằng API (khung ngay trên hai nút), chưa lưu gì cho tới khi bấm
// Lưu quy tắc. Mức % dưới đường nhập số dương (4 là dưới đường 4%), gửi API số âm như trước.
import { ShieldAlert, TrendingUp } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { ApiError, addRule, addSetRule, deleteRule, deleteSetRule, previewRule, updateRule, updateSetRule, type RuleOptions } from "@/lib/api";
import { fmtMoney, fmtPct2, fmtPnl, fmtPrice } from "@/lib/format";
import { ruleNowText, ruleThresholdText } from "@/lib/today";
import { exitPnlVnd, roundToTick } from "@/components/paper/estimate";
import type { RuleCatalogGroup, RuleItem } from "@/lib/types";
import { parseCost } from "./HoldingDialog";

/** Mức % dưới đường: "4", "4,5", "4%" hoặc "-4" -> -4 (lấy trị tuyệt đối rồi đổi dấu: API nhận 0 hoặc số âm). */
export function parseOffset(raw: string): number | null {
  const s = raw.trim().replace("−", "-").replace("%", "").replace(",", ".").trim();
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = Math.abs(Number(s));
  return n < 100 ? -n || 0 : null;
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

const FIELD = "h-10 w-full rounded-lg border border-line-strong bg-sunken px-3 text-[15px] text-fg outline-none transition-colors focus:border-pos disabled:text-muted";
const LABEL = "flex flex-col gap-1.5 text-[13px] text-muted";

/** Kết quả xem trước; Đầu tư giả lập có thêm giá vốn giả định khi chưa giữ mã (giá đóng cửa gần nhất). `close`, `near_pct`
 * do server trả để tính lại ngay khi chỉ đổi mức %. */
export type RulePreview = RuleItem & {
  assumed_cost?: number | null; cost?: number | null; close?: number | null; near_pct?: number;
  /** Đầu tư giả lập: bậc bước giá của sàn để làm tròn `trigger` khi tính lại ngay ở trình duyệt */
  tick_bands?: [number, number][];
};

// Cao cố định để hai nút bên dưới không xê dịch khi nội dung đổi
const PREVIEW_BOX = "flex min-h-[112px] flex-col justify-center gap-2 rounded-lg border border-dashed border-line-strong bg-sunken p-3.5 text-xs text-fg-2 transition-opacity duration-150";

/** Hai loại theo % giá vốn đối xứng nhau: bấm bên kia ở thanh Mục đích thì đổi sang loại đối xứng, giữ mức %. */
const MIRROR: Record<string, string> = { loss_pct: "profit_pct", profit_pct: "loss_pct" };

/** Mức chọn nhanh dưới ô nhập (chỉ là lựa chọn nhanh, không phải khuyến nghị): theo % giá vốn hoặc % giảm từ đỉnh. */
const QUICK: Record<string, readonly number[]> = { loss_pct: [3, 5, 7, 10], trailing_pct: [3, 5, 7, 10], profit_pct: [5, 10, 15, 20] };

/** Tách đơn vị trong ngoặc cuối nhãn để làm hậu tố trong ô: "Mức lỗ (%)" -> ["Mức lỗ", "%"]; "Mức giá (nghìn đồng)" ->
 *  ["Mức giá kích hoạt", "nghìn đ"]; không có ngoặc thì giữ nguyên, không hậu tố. */
export function splitUnit(label: string): [string, string | null] {
  const m = /^(.*\S)\s*\(([^()]+)\)$/.exec(label.trim());
  if (!m) return [label, null];
  if (m[2] === "nghìn đồng") return [m[1] === "Mức giá" ? "Mức giá kích hoạt" : m[1], "nghìn đ"];
  return [m[1], m[2] === "%" ? "%" : m[2]];
}
const round2 = (x: number) => Math.round(x * 100) / 100;

/** Hệ số của mức % theo loại, cùng công thức `evaluate_rule` (wyckoff/portfolio.py); loại khác không tính lại được. */
function factorOf(kind: string, line: boolean, v: number): number | null {
  if (kind === "loss_pct" || kind === "trailing_pct") return 1 - v / 100;
  if (line || kind === "profit_pct" || kind === "pl_below") return 1 + v / 100;
  return null;
}

/**
 * Tính lại ngay ở trình duyệt khi chỉ đổi mức % (cùng mã, loại, chu kỳ, tùy chọn): giá gốc (đường trung bình, đỉnh, hoặc
 * giá vốn suy từ ngưỡng lần trước) × hệ số mới, so với giá đóng cửa phiên cuối. Chỉ là con số tạm cho tới khi server trả
 * kết quả của đúng mức đó (vẫn gọi API sau 250 ms); loại cần lịch sử (nằm dưới nhiều phiên, lọc khối lượng) thì không tính.
 */
export function estimatePreview(item: RulePreview, kind: string, line: boolean, value: number | null, options: RuleOptions): RulePreview | null {
  if (item.note || item.kind !== kind || item.threshold == null || item.close == null || value == null || item.value == null) return null;
  if (options.min_sessions > 1 || options.vol_min > 0) return null;
  const was = factorOf(kind, line, item.value);
  const now = factorOf(kind, line, value);
  if (was == null || now == null || was === 0) return null;
  const base = line || kind === "trailing_pct" ? item.reference : item.threshold / was;
  if (base == null) return null;
  const threshold = round2(base * now);
  const c = item.close;
  const met = kind === "loss_pct" || kind === "trailing_pct" ? c <= threshold : kind === "profit_pct" ? c >= threshold : c < threshold;
  const gap = met ? null : round2((threshold / c - 1) * 100);
  // Đầu tư giả lập: mức hiển thị làm tròn theo bước giá như server (`with_trigger`), để không nháy số lẻ rồi mới tròn
  const trigger = item.tick_bands?.length && item.trigger_mode ? roundToTick(threshold, item.tick_bands, item.trigger_mode) : null;
  return { ...item, value, threshold, trigger, met, since: null, sessions: null, fresh: false, gap_pct: gap,
    near: gap !== null && Math.abs(gap) <= (item.near_pct ?? 2) };
}

/** Chip trạng thái của quy tắc đang xem trước: Đạt (kèm ngày), Gần đạt, Chưa đạt. */
function previewChip(item: RulePreview): { text: string; cls: string } {
  const since = item.met && item.since ? ` từ ${item.since.split("-").reverse().join("/")}` : "";
  return item.met
    ? { text: `Đạt${since}`, cls: item.side === "loss" ? "bg-neg/15 text-neg" : "bg-pos/15 text-pos" }
    : item.near ? { text: "Gần đạt", cls: "bg-ref/15 text-ref" } : { text: "Chưa đạt", cls: "bg-raised text-muted" };
}

/** Một ô số của hộp mô phỏng: nhãn nhỏ, giá trị, dòng phụ. */
function Cell({ label, children, sub }: { label: string; children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="truncate text-[11px] leading-4 text-muted">{label}</span>
      {children}
      {sub && <span className="truncate text-[11px] leading-4 text-muted tabular-nums">{sub}</span>}
    </div>
  );
}

/**
 * Hộp mô phỏng kết quả ngay trên hai nút. Quy tắc theo giá: ba cột Giá kích hoạt (chữ lớn) | So với giá hiện tại (khoảng
 * cách % do server tính và giá đóng cửa) | Lãi/Lỗ dự kiến nếu bán cả vị thế ở mức đó (cần khối lượng và giá vốn thật;
 * không có thì hiện giá vốn hay giá giả định). Quy tắc khác (giai đoạn, số phiên...) giữ dòng mô tả như trước.
 */
function Preview({ item, error, stale, cost, quantity, line, price }: {
  item: RulePreview | null; error: string | null; stale: boolean; cost: number | null; quantity?: number | null; line?: string; price: (x: number) => string;
}) {
  const mono = "font-mono font-semibold tabular-nums text-fg";
  const box = cx(PREVIEW_BOX, stale && "opacity-60");
  if (error) return <div role="status" aria-label="Xem trước" className={box}><span className="text-event">{error}</span></div>;
  if (!item) {
    return (
      <div role="status" aria-label="Xem trước" aria-busy="true" className={box}>
        <span className="text-[11px] text-muted">Mô phỏng kết quả</span>
        <span className={cx(mono, "text-xl")}>—</span>
      </div>
    );
  }
  if (item.note) return <div role="status" aria-label="Xem trước" aria-busy={stale} className={box}><span>{item.note}.</span></div>;
  const chip = previewChip(item);
  const priced = item.threshold !== null && (item.now_type === "price" || item.now_type === "pct");
  const head = (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[11px] font-semibold tracking-wide text-muted uppercase">Mô phỏng kết quả</span>
      <span className={cx("flex-none rounded-full px-2 py-0.5 font-semibold", chip.cls)}>{chip.text}</span>
    </div>
  );
  if (!priced) {
    return (
      <div role="status" aria-label="Xem trước" aria-busy={stale} className={box}>
        {head}
        <span className="min-w-0">
          {item.now_type === "text" ? <>Cần giai đoạn <span className="font-semibold text-fg">{item.threshold_text}</span></>
            : item.threshold_text ? <>Cần {item.threshold_text}</>
            : item.threshold !== null ? <>Mức kích hoạt: <span className={mono}>{ruleThresholdText(item, price)}</span></>
            : "Mức kích hoạt"}
        </span>
        {item.now !== null && <span className="text-muted">Hiện tại <span className="font-mono tabular-nums text-fg-2">{ruleNowText(item, price)}</span></span>}
        {item.detail && <span className="text-muted">{item.detail}</span>}
      </div>
    );
  }
  const trigger = item.trigger ?? (item.threshold as number);
  const realCost = item.assumed_cost == null ? item.cost ?? cost : null;
  const pnl = realCost != null && quantity != null && quantity > 0 ? exitPnlVnd(trigger, realCost, quantity) : null;
  const base = line && item.reference !== null ? `${line} ${price(item.reference)}`
    : item.assumed_cost != null ? `Giả sử mua ở ${price(item.assumed_cost)}`
    : realCost != null ? `Giá vốn ${price(realCost)}` : null;
  const gap = item.gap_pct;
  return (
    <div role="status" aria-label="Xem trước" aria-busy={stale} className={box}>
      {head}
      <div className="grid grid-cols-3 gap-3 max-[400px]:grid-cols-2">
        <Cell label="Giá kích hoạt" sub={base}>
          <span className={cx(mono, "text-xl leading-6")}>{price(trigger)}</span>
        </Cell>
        <Cell label="So với giá hiện tại" sub={item.close != null ? `Giá ${price(item.close)}` : undefined}>
          <span className={cx("font-mono text-sm leading-6 font-semibold tabular-nums", gap == null ? "text-fg" : gap > 0 ? "text-pos" : gap < 0 ? "text-neg" : "text-ref")}>
            {gap == null ? (item.met ? "Đã chạm" : "—") : fmtPct2(gap)}
          </span>
        </Cell>
        <Cell label="Lãi/Lỗ dự kiến" sub={pnl != null ? "chưa trừ phí, thuế bán" : quantity == null ? "theo cả vị thế" : undefined}>
          <span className={cx("font-mono text-sm leading-6 font-semibold tabular-nums", pnl == null ? "text-muted" : pnl > 0 ? "text-pos" : pnl < 0 ? "text-neg" : "text-ref")}
            title={pnl != null ? `${fmtMoney(pnl, true)} nếu bán ${quantity} cổ phiếu ở ${price(trigger)}` : undefined}>
            {pnl == null ? "—" : fmtPnl(pnl)}
          </span>
        </Cell>
      </div>
      {item.detail && <span className="text-muted">{item.detail}</span>}
    </div>
  );
}

/** Phần cấu hình của một quy tắc: quy tắc của mã (có `symbol`) hoặc quy tắc trong bộ. */
export type RuleDraft = Pick<RuleItem, "id" | "kind" | "value" | "side" | "sufficient" | "vol_min" | "min_sessions" | "period"> & { symbol?: string };

export function RuleDialog({ symbols, symbol: initialSymbol, rule, ruleSet, catalog, costOf, quantity, onClose, onSaved, save, remove, preview: previewFn, price = fmtPrice }: {
  symbols: string[];
  symbol: string;
  rule: RuleDraft | null;
  /** Có: quy tắc trong bộ này; mã chỉ dùng để xem trước. */
  ruleSet?: { id: number; name: string };
  catalog: RuleCatalogGroup[];
  costOf: (symbol: string) => number | null;
  /** Khối lượng đang giữ của mã (Đầu tư giả lập): có thì hộp mô phỏng tính Lãi/Lỗ dự kiến ở mức kích hoạt */
  quantity?: number | null;
  onClose: () => void;
  onSaved: () => void;
  /** Có: lưu quy tắc mới qua hàm này (Đầu tư giả lập, #85), không có "Đạt là đủ", không xem trước theo Nắm giữ. */
  save?: (symbol: string, kind: string, value: number | null, side: RuleItem["side"], options: RuleOptions) => Promise<unknown>;
  /** Xóa quy tắc đang sửa. Có `save` mà không có `remove` thì không có nút Xóa quy tắc trong hộp (Đầu tư giả lập xóa
   *  bằng hộp xác nhận riêng ghi rõ mã và quy tắc) */
  remove?: (id: number) => Promise<unknown>;
  /** Có: xem trước qua hàm này (Đầu tư giả lập theo vị thế của tài khoản ảo); không có thì `/api/rules/preview` của Nắm giữ */
  preview?: (symbol: string, kind: string, value: number | null, side: RuleItem["side"], options: RuleOptions, signal: AbortSignal) => Promise<RulePreview>;
  /** Định dạng giá trong khung xem trước: mặc định `fmtPrice` (`19,73`); Đầu tư giả lập truyền `fmtBoardPrice` (`19.73`) */
  price?: (x: number) => string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const editing = rule !== null;
  const removeFn = remove ?? (save ? null : (id: number) => (ruleSet ? deleteSetRule(ruleSet.id, id) : deleteRule(id)));
  const [symbol, setSymbol] = useState(initialSymbol);
  const [kind, setKind] = useState(rule?.kind ?? catalog[0]?.kinds[0]?.kind ?? "");
  const defaultOf = (k: string) => {
    const v = catalog.flatMap((g) => g.kinds).find((x) => x.kind === k)?.default_value;
    return v === undefined ? "" : String(v);
  };
  const lineOf = (k: string) => catalog.flatMap((g) => g.kinds).find((x) => x.kind === k)?.line !== undefined;
  // Quy tắc dưới đường lưu số âm, ô nhập hiện số dương
  const [raw, setRaw] = useState(rule?.value != null
    ? String(lineOf(rule.kind) ? Math.abs(rule.value) : rule.value).replace(".", ",") : defaultOf(kind));
  const [sideRaw, setSide] = useState<RuleItem["side"]>(rule?.side ?? "loss");
  const [sufficient, setSufficient] = useState(rule?.sufficient ?? false);
  const [volRaw, setVolRaw] = useState(rule?.vol_min ? String(rule.vol_min).replace(".", ",") : "");
  const [sessRaw, setSessRaw] = useState(rule && rule.min_sessions > 1 ? String(rule.min_sessions) : "1");
  const periodOf = (k: string) => {
    const p = catalog.flatMap((g) => g.kinds).find((x) => x.kind === k)?.default_period;
    return p === undefined ? "" : String(p);
  };
  const [periodRaw, setPeriodRaw] = useState(rule?.period ? String(rule.period) : periodOf(kind));
  // Kết quả xem trước gần nhất; `base`: các thông số trừ mức % (cùng `base` thì đổi % tính lại ngay ở trình duyệt)
  const [preview, setPreview] = useState<{ key: string; base: string; item: RulePreview | null; error: string | null } | null>(null);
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
  const [valueLabel, unit] = splitUnit(def?.value_label ?? "");
  const unitText = /\([^()]+\)$/.exec((def?.value_label ?? "").trim())?.[0] ?? "";
  const quick = QUICK[kind] ?? null;
  const volMin = options?.vol_min ?? 0;
  const minSessions = options?.min_sessions ?? 1;
  const base = `${symbol}|${kind}|${volMin}|${minSessions}|${period ?? 0}|${side}`;
  const key = `${base}|${value}`;
  const canPreview = ready && symbol !== "" && (!save || previewFn !== undefined);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  /** Đổi loại quy tắc; `keepValue` giữ mức đang nhập (đổi giữa hai loại % đối xứng), không thì về mặc định của loại mới
   *  vì đơn vị mỗi loại mỗi khác. */
  function changeKind(next: string, keepValue = false) {
    setKind(next);
    if (!keepValue) setRaw(defaultOf(next));
    setPeriodRaw(periodOf(next));
    if (!catalog.flatMap((g) => g.kinds).find((k) => k.kind === next)?.below_options) {
      setVolRaw("");
      setSessRaw("1");
    }
    setError(null);
  }

  /** Thanh Mục đích: loại cố định một bên mà có loại đối xứng trong danh mục thì đổi loại, còn không thì bên kia khóa. */
  const mirror = MIRROR[kind] && catalog.some((g) => g.kinds.some((k) => k.kind === MIRROR[kind])) ? MIRROR[kind] : null;
  function pickSide(s: RuleItem["side"]) {
    if (s === side) return;
    if (!def?.fixed_side) return setSide(s);
    if (mirror) { setSide(s); changeKind(mirror, true); }
  }

  useEffect(() => {
    if (!canPreview) return;
    const ctl = new AbortController();
    const timer = setTimeout(() => {
      const opts = { vol_min: volMin, min_sessions: minSessions, period: period ?? 0 };
      (previewFn ? previewFn(symbol, kind, value, side, opts, ctl.signal) : previewRule(symbol, kind, value, ctl.signal, opts))
        .then((item) => setPreview({ key, base, item, error: null }))
        .catch((err: unknown) => {
          if (err instanceof ApiError) setPreview({ key, base, item: null, error: err.message });
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [key, base, canPreview, symbol, kind, value, volMin, minSessions, period, side, previewFn]);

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
        ? "Nhập 0 hoặc số dương dưới 100, ví dụ 4 là đóng cửa dưới đường 4%."
        : kind === "pl_below" ? "Nhập một số lớn hơn -100." : kind === "rs_weak" ? "Nhập 0 hoặc số dương." : "Nhập một số lớn hơn 0.";
      return setError(hint);
    }
    void run(() => {
      if (save) return save(symbol, kind, value, side, options);
      if (ruleSet) return rule ? updateSetRule(ruleSet.id, rule.id, kind, value, side, sufficient, options) : addSetRule(ruleSet.id, kind, value, side, sufficient, options);
      return rule ? updateRule(rule.id, kind, value, side, sufficient, options) : addRule(symbol, kind, value, side, sufficient, options);
    });
  }

  // Đúng thông số: kết quả server. Chỉ khác mức %: tính ngay ở trình duyệt. Khác thông số khác (chu kỳ, loại, mã...) hoặc
  // ô đang nhập dở: giữ kết quả cũ, mờ, tới khi server trả (không xóa trắng, không chữ "đang tính")
  const fresh = canPreview && preview?.key === key ? preview : null;
  const instant = !fresh && canPreview && preview?.item && preview.base === base
    ? estimatePreview(preview.item, kind, isOffset, value, { vol_min: volMin, min_sessions: minSessions }) : null;
  const shownItem = fresh ? fresh.item : instant ?? (preview?.error ? null : preview?.item ?? null);
  const shownError = fresh ? fresh.error : instant ? null : preview?.error ?? null;
  const stale = !fresh && !instant && preview !== null;
  const hasPreview = symbols.length > 0 && (!save || previewFn !== undefined);
  // Đầu tư giả lập mở hộp cho đúng một mã: mã nằm ở tiêu đề, không cần ô chọn chỉ có một dòng
  const single = save !== undefined && symbols.length === 1;
  const title = ruleSet
    ? (editing ? `Sửa quy tắc trong bộ ${ruleSet.name}` : `Thêm quy tắc vào bộ ${ruleSet.name}`)
    : single ? `${editing ? "Sửa" : "Thêm"} quy tắc bán · ${initialSymbol}`
    : (editing ? `Sửa quy tắc của ${rule.symbol}` : "Thêm quy tắc bán");

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto max-h-[calc(100dvh-32px)] w-full max-w-[min(512px,calc(100vw-32px))] overflow-x-hidden overflow-y-auto rounded-xl border border-line bg-surface p-6 text-sm text-fg backdrop:bg-black/60 max-[420px]:p-4"
    >
      <h2 id={titleId} className="m-0 text-lg font-semibold">{title}</h2>
      <form onSubmit={submit} noValidate className="mt-4 flex flex-col gap-4">
        {single ? null : symbols.length > 0 ? (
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
          <select value={kind} onChange={(e) => changeKind(e.target.value)} className={`${FIELD} [color-scheme:dark]`}>
            {catalog.map((g) => (
              <optgroup key={g.group} label={g.group}>
                {g.kinds.map((k) => <option key={k.kind} value={k.kind}>{k.label}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
          <legend className="mb-1.5 p-0 text-[13px] text-muted">Mục đích quy tắc</legend>
          {/* Thanh chuyển hai bên chia đều: bên đang chọn sáng màu (xanh Chốt lãi, đỏ Chốt lỗ); loại cố định một bên mà không có
              loại đối xứng thì bên kia mờ, không bấm được */}
          <div className="grid w-full grid-cols-2 gap-1 rounded-xl border border-line bg-sunken p-1">
            {(["profit", "loss"] as const).map((s) => {
              const on = side === s;
              const off = Boolean(def?.fixed_side) && !on && !mirror;
              return (
                <label key={s}
                  className={cx(
                    "flex h-10 items-center justify-center gap-2 rounded-lg border font-semibold transition-colors has-focus-visible:outline-2 has-focus-visible:outline-pos",
                    on ? (s === "profit" ? "border-pos bg-pos/20 text-pos" : "border-neg bg-neg/20 text-neg") : "border-transparent text-fg-2 hover:bg-raised",
                    off ? "cursor-not-allowed opacity-50 hover:bg-transparent" : "cursor-pointer",
                  )}>
                  <input type="radio" name="rule-side" value={s} checked={on} disabled={off} onChange={() => pickSide(s)} className="sr-only" />
                  {s === "profit" ? <TrendingUp aria-hidden="true" className="size-4" /> : <ShieldAlert aria-hidden="true" className="size-4" />}
                  {s === "profit" ? "Chốt lãi" : "Chốt lỗ"}
                </label>
              );
            })}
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
          <div className={LABEL}>
            {/* Tên truy cập giữ nguyên nhãn đầy đủ kèm đơn vị ("Mức lỗ (%)"), mắt thấy đơn vị ở hậu tố trong ô */}
            <label htmlFor={`${titleId}-value`}>{valueLabel}{unit && <span className="sr-only"> {unitText}</span>}</label>
            {/* Ô chữ (nhận cả "2,5" lẫn "2.5"), đơn vị cố định bên phải trong ô; mũi tên lên/xuống tăng giảm 0,5 như step của ô số */}
            <div className="relative">
              <input id={`${titleId}-value`} value={raw} onChange={(e) => { setRaw(e.target.value); setError(null); }} inputMode="decimal" autoComplete="off"
                className={cx(FIELD, "font-mono tabular-nums", unit && (unit.length > 2 ? "pr-20" : "pr-10"))}
                onKeyDown={(e) => {
                  if (!isOffset || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
                  e.preventDefault();
                  const n = Math.abs(parseNumber(raw) ?? 0);
                  const next = Math.min(99.5, Math.max(0, Math.round((n + (e.key === "ArrowUp" ? 0.5 : -0.5)) * 2) / 2));
                  setRaw(String(next).replace(".", ","));
                  setError(null);
                }} />
              {unit && <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[13px] font-medium text-muted">{unit}</span>}
            </div>
            {quick && (
              <div role="group" aria-label="Chọn nhanh mức" className="flex flex-wrap gap-1.5">
                {quick.map((pct) => {
                  const on = value === pct;
                  const loss = side === "loss";
                  return (
                    <button key={pct} type="button" aria-pressed={on} onClick={() => { setRaw(String(pct)); setError(null); }}
                      className={cx("inline-flex h-8 min-w-14 cursor-pointer items-center justify-center rounded-full border px-3 font-mono text-[13px] font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-pos",
                        on ? (loss ? "border-neg bg-neg/20 text-neg" : "border-pos bg-pos/20 text-pos")
                          : "border-line-strong text-fg-2 hover:bg-raised hover:text-fg")}>
                      {loss ? "-" : "+"}{pct}%
                    </button>
                  );
                })}
              </div>
            )}
            {def?.value_hint && <span className="text-xs text-faint">{def.value_hint}</span>}
          </div>
        )}
        {!needsValue && def?.value_hint && <p className="m-0 text-xs text-faint">{def.value_hint}</p>}
        {hasOptions && (
          // Giải thích dài nằm trong (?) cạnh nhãn: nhãn gắn ô nhập bằng htmlFor (nút (?) trong <label> sẽ nhận nhãn thay ô)
          <div className="grid grid-cols-2 gap-3 max-[420px]:grid-cols-1">
            <div className={LABEL}>
              <span className="inline-flex items-center gap-1.5">
                <label htmlFor={`${titleId}-vol`}>Khối lượng từ (lần TB20 phiên)</label>
                <HelpTip term="Khối lượng từ">Khối lượng tính ở phiên đầu tiên đóng cửa dưới mức, so với trung bình 20 phiên. Để trống là không xét.</HelpTip>
              </span>
              <input id={`${titleId}-vol`} value={volRaw} onChange={(e) => { setVolRaw(e.target.value); setError(null); }} inputMode="decimal" autoComplete="off" placeholder="Không xét" className={`${FIELD} font-mono`} />
            </div>
            <div className={LABEL}>
              <span className="inline-flex items-center gap-1.5">
                <label htmlFor={`${titleId}-sess`}>Nằm dưới ít nhất (phiên)</label>
                <HelpTip term="Nằm dưới ít nhất">Số phiên liên tiếp đóng cửa dưới mức. 1 phiên là chỉ cần đóng cửa dưới mức.</HelpTip>
              </span>
              <input id={`${titleId}-sess`} value={sessRaw} onChange={(e) => { setSessRaw(e.target.value); setError(null); }} inputMode="numeric" autoComplete="off" className={`${FIELD} font-mono`} />
            </div>
          </div>
        )}
        <p className="m-0 text-[11px] leading-4 text-faint">{save ? "Chỉ theo dõi giá đóng cửa. Lưu quy tắc không tạo lệnh bán." : "Theo giá đóng cửa · hệ thống chỉ báo đạt hay chưa, bạn tự quyết định bán."}</p>
        {hasPreview && (
          <Preview item={shownItem} error={shownError} stale={stale} cost={costOf(symbol)} quantity={quantity} price={price}
            line={shownItem?.kind === "below_sma_n" && shownItem.period ? `SMA${shownItem.period}`
              : catalog.flatMap((g) => g.kinds).find((k) => k.kind === shownItem?.kind)?.line} />
        )}
        {error && <p role="alert" className="m-0 text-neg">{error}</p>}

        {confirmDelete && rule && removeFn ? (
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium">Xóa quy tắc này?</span>
            <div className="flex gap-2">
              <Button variant="ghost" disabled={saving} onClick={() => setConfirmDelete(false)}>Không</Button>
              <Button disabled={saving} onClick={() => void run(() => removeFn(rule.id))} className="bg-neg! text-on-neg! hover:enabled:opacity-90">Xóa</Button>
            </div>
          </div>
        ) : (
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {editing && removeFn && <Button variant="ghost" disabled={saving} onClick={() => setConfirmDelete(true)} className="text-neg">Xóa quy tắc</Button>}
            <div className="ml-auto flex gap-2">
              <Button variant="ghost" disabled={saving} onClick={() => ref.current?.close()}>Hủy</Button>
              <Button type="submit" disabled={saving}>{saving ? "Đang lưu…" : "Lưu quy tắc"}</Button>
            </div>
          </div>
        )}
      </form>
    </dialog>
  );
}
