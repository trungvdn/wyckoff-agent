// Thành phần nhỏ dùng chung của trang VN-Index: khung thẻ, nhãn phiên dữ liệu, thanh độ rộng, đường giá nhỏ, trạng thái
// thiếu dữ liệu. Chữ nhỏ nhất 12px; số dùng font chữ của trang với `tabular-nums` (không font mono).
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, Inbox, RotateCw } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtClockVN, fmtDateShort, fmtDec1, fmtInt } from "@/lib/format";
import type { BreadthHistoryRow, BreadthState } from "@/lib/types";

/** Phạm vi thời gian của số liệu một thẻ:
 *  - `live`: trong phiên, số đang tươi (kèm giờ); `lunch`: nghỉ trưa; `delayed`: trong phiên nhưng nguồn trễ (kèm giờ
 *    của số cuối);
 *  - `eod`: phiên hiện tại đã đóng cửa; `prev`: số của một phiên trước phiên hiện tại; `none`: chưa có dữ liệu. */
export type DataScope = { kind: "live" | "eod" | "prev" | "lunch" | "delayed" | "none"; day: string | null; at?: Date | string | null };

const BADGE: Record<DataScope["kind"], { box: string; dot: string }> = {
  live: { box: "border-pos/40 bg-pos/10 text-pos", dot: "bg-pos motion-safe:animate-blink" },
  lunch: { box: "border-line-strong text-fg-2", dot: "bg-ref" },
  delayed: { box: "border-notice-warn/40 bg-notice-warn/10 text-notice-warn", dot: "bg-notice-warn" },
  eod: { box: "border-line-strong text-fg-2", dot: "bg-fg-2" },
  prev: { box: "border-line-strong text-fg-2", dot: "bg-notice-warn" },   // dịu hơn "trễ": chữ ghi rõ ngày, chấm vàng
  none: { box: "border-line-strong text-muted", dot: "bg-faint" },
};

/** Badge trạng thái dữ liệu dùng chung mọi thẻ của trang: chữ luôn nói rõ trạng thái và mốc (không chỉ dựa vào màu).
 *  "Trong phiên" chỉ khi số liệu đang tươi; số của phiên trước ghi rõ ngày; dữ liệu lịch sử không bao giờ mang nhãn
 *  trong phiên. Màu: trong phiên xanh, phiên trước và trễ vàng, còn lại trung tính. */
/** `shared`: thẻ dùng chung ảnh chụp trong phiên với trạng thái ở đầu trang ("Đang giao dịch · cập nhật HH:MM") thì không
 *  lặp badge "Trong phiên"; các trạng thái khác (nghỉ trưa, trễ, đã đóng, phiên trước) vẫn hiện vì khác mốc. */
export function MarketDataStatusBadge({ scope, className, shared = false }: { scope: DataScope | null; className?: string; shared?: boolean }) {
  if (!scope) return null;
  if (shared && scope.kind === "live") return null;
  if (scope.kind !== "none" && !scope.day) return null;
  const text = scope.kind === "live" ? `Trong phiên · ${fmtClockVN(scope.at ?? null)}`
    : scope.kind === "lunch" ? `Nghỉ trưa · ${fmtClockVN(scope.at ?? null)}`
    : scope.kind === "delayed" ? `Dữ liệu trễ · ${fmtClockVN(scope.at ?? null)}`
    : scope.kind === "eod" ? `Đã đóng cửa · ${fmtDateShort(scope.day)}`
    : scope.kind === "prev" ? `Phiên trước · ${fmtDateShort(scope.day)}`
    : "Chưa có dữ liệu";
  const title = scope.kind === "prev" ? `Số liệu của phiên ${fmtDateShort(scope.day)}, chưa phải phiên hiện tại`
    : scope.kind === "delayed" ? "Nguồn dữ liệu đang chậm hơn bình thường; số cuối cùng nhận được lúc này" : undefined;
  return (
    <span title={title} className={cx("inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md border px-2 text-xs font-medium whitespace-nowrap tabular-nums", BADGE[scope.kind].box, className)}>
      <span aria-hidden="true" className={cx("size-1.5 rounded-full", BADGE[scope.kind].dot)} />
      {text}
    </span>
  );
}

/** Tên cũ, giữ để các thẻ đã dùng không phải đổi. */
export const DataTag = MarketDataStatusBadge;

/** Nút "Phương pháp tính": cách tính và giới hạn dữ liệu, mở khi rê chuột hoặc bấm. */
export function Method({ children, title = "Phương pháp tính" }: { children: ReactNode; title?: string }) {
  return <HelpTip icon align="right" term={title}>{children}</HelpTip>;
}

/** Thẻ module: tiêu đề 16px, nhãn phiên, phần phụ bên phải (bộ lọc), nội dung, chú thích một dòng. */
export function Panel({ id, title, icon, tag, aside, method, children, className, note }: {
  id: string; title: ReactNode; icon?: ReactNode; tag?: ReactNode; aside?: ReactNode; method?: ReactNode;
  children: ReactNode; className?: string; note?: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={cx("flex min-w-0 flex-col gap-3.5 rounded-xl border border-line bg-surface p-4 sm:p-5", className)}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="mr-auto flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
          <h2 id={id} className="m-0 flex items-center gap-2 text-base font-semibold text-fg">
            {icon && <span aria-hidden="true" className="text-muted [&>svg]:size-[18px]">{icon}</span>}
            {title}
          </h2>
          {tag}
          {method}
        </div>
        {aside}
      </div>
      {children}
      {note && <p className="m-0 mt-auto text-xs leading-relaxed text-pretty text-muted">{note}</p>}
    </section>
  );
}

/** Nhóm nút chọn một (bộ lọc sàn, kỳ): chữ 13px, nền nổi khi chọn, cao 44px trên điện thoại. */
export function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: { id: T; label: string; title?: string }[]; onChange: (v: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex shrink-0 rounded-lg border border-line-strong bg-sunken/60 p-0.5">
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} title={o.title} onClick={() => onChange(o.id)}
          className={cx("h-8 cursor-pointer rounded-md px-2.5 text-[13px] whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-pos max-sm:h-10",
            value === o.id ? "bg-raised font-semibold text-fg shadow-sm" : "text-muted hover:text-fg")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const STATE_META: Record<BreadthState, { label: string; bar: string; text: string }> = {
  ceiling: { label: "Trần", bar: "bg-ceiling", text: "text-ceiling" },
  up: { label: "Tăng", bar: "bg-pos", text: "text-pos" },
  unchanged: { label: "Tham chiếu", bar: "bg-ref", text: "text-ref" },
  down: { label: "Giảm", bar: "bg-neg", text: "text-neg" },
  floor: { label: "Sàn", bar: "bg-floor", text: "text-floor" },
};
export const STATE_ORDER: BreadthState[] = ["ceiling", "up", "unchanged", "down", "floor"];

/** Định nghĩa độ rộng dùng chung cả trang: Tăng gồm mã trần, Giảm gồm mã sàn (một mã chỉ thuộc một trạng thái nên
 *  không cộng trùng). Nhận định của server (`live_brief`, `market_brief`) đếm cùng cách. */
export function breadthGroups(c: Record<BreadthState, number>) {
  return { up: c.up + c.ceiling, ceiling: c.ceiling, unchanged: c.unchanged, down: c.down + c.floor, floor: c.floor,
    total: STATE_ORDER.reduce((a, k) => a + c[k], 0) };
}

/** Thanh 5 màu trần / tăng / tham chiếu / giảm / sàn, bên dưới 3 nhóm chính Tăng / Tham chiếu / Giảm (số trần, sàn ghi
 *  phụ; có chữ, không chỉ dựa vào màu). `onPick`: bấm nhóm để xem danh sách mã ("up" là tăng gồm trần, "down" là giảm
 *  gồm sàn; "ceiling", "floor" riêng). `scopeLabel`: phạm vi thống kê cho chú thích. */
export function BreadthBar({ counts, onPick, active, size = "md", scopeLabel = "HOSE" }: {
  counts: Record<BreadthState, number>; onPick?: (s: BreadthState) => void; active?: BreadthState | null; size?: "sm" | "md"; scopeLabel?: string;
}) {
  const g = breadthGroups(counts);
  const dim = (k: BreadthState) => active != null && !(active === k || (active === "up" && k === "ceiling") || (active === "down" && k === "floor"));
  const pickBtn = (k: BreadthState, children: ReactNode, title: string, cls = "") => onPick ? (
    <button type="button" onClick={() => onPick(k)} aria-pressed={active === k} title={title}
      className={cx("cursor-pointer rounded-md transition-colors duration-150 hover:bg-raised focus-visible:outline-2 focus-visible:outline-pos", active === k && "bg-raised", cls)}>
      {children}
    </button>
  ) : <span className={cls}>{children}</span>;
  const col = (k: "up" | "unchanged" | "down", sub: BreadthState | null, align: string) => (
    <div className={cx("flex min-w-0 flex-col", align)}>
      {pickBtn(k, <>
        <span className="block text-xs text-muted">{STATE_META[k].label}</span>
        <span className={cx("block text-lg leading-tight font-semibold tabular-nums", STATE_META[k].text)}>{fmtInt(g[k])}</span>
      </>, k === "unchanged" ? "Xem các mã đứng giá tham chiếu" : `Xem các mã ${k === "up" ? "tăng (gồm trần)" : "giảm (gồm sàn)"}`, "-mx-1 px-1 py-0.5 text-inherit")}
      {sub && (counts[sub] > 0 ? pickBtn(sub, <span className={cx("text-xs tabular-nums", STATE_META[sub].text)}>{fmtInt(counts[sub])} mã {STATE_META[sub].label.toLowerCase()}</span>,
        `Xem các mã ${STATE_META[sub].label.toLowerCase()}`, "-mx-1 px-1") : <span className="text-xs text-faint">0 mã {STATE_META[sub].label.toLowerCase()}</span>)}
    </div>
  );
  return (
    <div className="flex flex-col gap-2">
      <div className={cx("flex w-full gap-0.5 overflow-hidden rounded-full bg-raised", size === "sm" ? "h-2" : "h-2.5")} role="img"
        aria-label={`${scopeLabel}: ${g.up} mã tăng (${g.ceiling} trần), ${g.unchanged} tham chiếu, ${g.down} giảm (${g.floor} sàn), tổng ${g.total} mã`}>
        {g.total > 0 && STATE_ORDER.map((k) => counts[k] > 0 && (
          <span key={k} className={cx(STATE_META[k].bar, "transition-opacity duration-150", dim(k) && "opacity-30")}
            style={{ width: `${(counts[k] / g.total) * 100}%` }} />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {col("up", "ceiling", "items-start text-left")}
        {col("unchanged", null, "items-center text-center")}
        {col("down", "floor", "items-end text-right")}
      </div>
    </div>
  );
}

/** Đường giá nhỏ (chỉ để nhìn hình dạng). `base`: vẽ thêm đường nét đứt ở mức này (tham chiếu). */
export function Spark({ values, className, tone, base, fill = false }: {
  values: number[]; className?: string; tone?: string; base?: number | null; fill?: boolean;
}) {
  if (values.length < 2) return null;
  const all = base != null ? [...values, base] : values;
  const lo = Math.min(...all);
  const span = Math.max(...all) - lo || 1;
  const W = 100;
  const H = 30;
  const y = (v: number) => 2 + (1 - (v - lo) / span) * (H - 4);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * W},${y(v)}`).join(" ");
  const t = tone ?? (values.at(-1)! > values[0] ? "text-pos" : values.at(-1)! < values[0] ? "text-neg" : "text-ref");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" className={cx("overflow-visible", t, className)}>
      {fill && <polygon points={`0,${H} ${pts} ${W},${H}`} fill="currentColor" opacity="0.1" />}
      {base != null && <line x1="0" x2={W} y1={y(base)} y2={y(base)} className="text-ref" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" opacity="0.7" />}
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Màu chữ theo dấu: tăng, giảm, đứng (vàng tham chiếu). Làm tròn 2 chữ số trước khi xét để -0,001 là đứng. */
export const tone = (x: number | null | undefined) => {
  if (x == null) return "text-muted";
  const r = Math.round(x * 100);
  return r > 0 ? "text-pos" : r < 0 ? "text-neg" : "text-ref";
};

export function PanelError({ message, onRetry, compact = false }: { message?: string | null; onRetry?: () => void; compact?: boolean }) {
  return (
    <div role="alert" className={cx("flex flex-col items-start gap-2 rounded-lg border border-neg/30 bg-neg-soft/40 text-sm", compact ? "p-2.5" : "p-3")}>
      <p className="m-0 flex items-start gap-2 text-fg-2">
        <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-neg" />
        Chưa tải được phần này{message ? ` (${message})` : ""}. Số liệu khác trên trang vẫn dùng được.
      </p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong px-3 text-[13px] text-fg-2 transition-colors duration-150 hover:text-fg max-sm:h-11">
          <RotateCw aria-hidden="true" className="size-3.5" />Thử lại
        </button>
      )}
    </div>
  );
}

export function PanelEmpty({ children, compact = false }: { children: ReactNode; compact?: boolean }) {
  return (
    <div className={cx("flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line px-4 text-center text-sm text-muted",
      compact ? "py-4" : "flex-1 py-8")}>
      <Inbox aria-hidden="true" className="size-5 text-faint" />
      {children}
    </div>
  );
}

export function PanelSkeleton({ rows = 6, className }: { rows?: number; className?: string }) {
  return (
    <div aria-hidden="true" className={cx("flex flex-col gap-2", className)}>
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-6" />)}
    </div>
  );
}

/** Thay đổi so với mốc trước: "+3,2 điểm %" màu theo dấu, "—" khi thiếu. */
export function Delta({ value, unit = "", label }: { value: number | null | undefined; unit?: string; label: string }) {
  return (
    <span className="inline-flex items-baseline gap-1 text-xs text-muted">
      {label}
      <span className={cx("font-medium tabular-nums", tone(value))}>
        {value == null ? "—" : `${Math.round(value * 10) > 0 ? "+" : ""}${fmtDec1(Math.round(value * 10) / 10 || 0)}${unit}`}
      </span>
    </span>
  );
}

/** Ngưỡng trạng thái gần đây: thay đổi 5 phiên của số đo chính (điểm %) từ ±MOMENTUM_PP là cải thiện / suy yếu. */
export const MOMENTUM_PP = 3;
export type Momentum = "up" | "down" | "flat" | null;
export const momentumOf = (d5: number | null, step = MOMENTUM_PP): Momentum => (d5 == null ? null : d5 >= step ? "up" : d5 <= -step ? "down" : "flat");
export const MOMENTUM_LABEL: Record<Exclude<Momentum, null>, string> = { up: "Đang cải thiện", down: "Đang suy yếu", flat: "Ổn định" };

/** Thay đổi 5 phiên của tỷ lệ mã HOSE trên MA50 (điểm %), từ lịch sử độ rộng server tính; thiếu dữ liệu thì null. */
export function ma50Change5(rows: BreadthHistoryRow[] | undefined): { d5: number | null; day: string | null } {
  const v = (rows ?? []).filter((r) => r.above50 != null);
  if (v.length < 6) return { d5: null, day: v.at(-1)?.t ?? null };
  return { d5: v.at(-1)!.above50! - v[v.length - 6].above50!, day: v.at(-1)!.t };
}

/** Kích thước thật của khung (ResizeObserver) để biểu đồ SVG vẽ theo pixel, không kéo dãn; dọn observer khi gỡ. */
export function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, ...size };
}

/** Bước chia trục đẹp (1, 2, 5 × 10^k) từ 0 tới `max`, khoảng `n` khoảng. */
export function niceTicks(max: number, n = 4): number[] {
  return niceRange(0, max, n);
}

/** Bước chia trục đẹp trong [lo, hi]. */
export function niceRange(lo: number, hi: number, n = 4): number[] {
  if (!(hi > lo)) return [lo];
  const raw = (hi - lo) / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((x) => x >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.floor(lo / step) * step; v <= hi + step * 0.999; v += step) out.push(Math.round(v * 1e6) / 1e6);
  return out;
}
