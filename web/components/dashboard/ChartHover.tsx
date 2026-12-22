"use client";

// Phần chạy theo con trỏ của biểu đồ (22/12/2026): dòng OHLCV nổi, tooltip sự kiện, tooltip khối lượng. Vị trí con trỏ nằm
// trong `HoverStore` ngoài React; chỉ `ChartHover` nghe store này nên rê chuột không vẽ lại thẻ biểu đồ, hàng công cụ hay
// Nhật ký sự kiện, và không chạm tới biểu đồ.
import { useMemo, useSyncExternalStore } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtDateShort, fmtPct, fmtPrice, fmtRatio, fmtVolume } from "@/lib/format";
import type { Analysis, Bar, RealtimeCandle, VolumeNote, VolumeNoteKind } from "@/lib/types";
import { StateMark } from "./EventState";
import { modelOf } from "./insight";
import { useLearnMode } from "./LearnMode";
import { TIME_AXIS_PX, volumePx, type Layers } from "./priceChartEngine";
import { baseKind, KindBadge, StatusMark } from "./wyckoffUi";

export const LIVE_NOTE = "Nến đang hình thành, chưa dùng cho phân tích";

/** Nến realtime đang vẽ: vị trí và ngày trên trục thời gian. */
export type Live = { bar: RealtimeCandle; index: number; time: string };

/** Nến dưới con trỏ; `tip`: tọa độ x của nến và cỡ biểu đồ để đặt tooltip (null: chỉ đổi dòng OHLCV). */
export interface HoverState {
  index: number;
  tip: { x: number; w: number; h: number } | null;
}

export interface HoverStore {
  get: () => HoverState | null;
  set: (v: HoverState | null) => void;
  subscribe: (fn: () => void) => () => void;
}

export function createHoverStore(): HoverStore {
  let value: HoverState | null = null;
  const subs = new Set<() => void>();
  return {
    get: () => value,
    set: (v) => {
      if (v === value || (v && value && v.index === value.index && v.tip?.x === value.tip?.x && v.tip?.w === value.tip?.w && v.tip?.h === value.tip?.h)) return;
      value = v;
      for (const fn of subs) fn();
    },
    subscribe: (fn) => {
      subs.add(fn);
      return () => { subs.delete(fn); };
    },
  };
}

function LiveReadout({ d, live }: { d: Analysis; live: Live }) {
  const bar = live.bar;
  const prev = live.index > 0 ? d.bars[live.index - 1] : null;
  return (
    <span title={LIVE_NOTE} className={READOUT}>
      {fmtDateShort(bar.t, "full")} <Ohlcv bar={bar} prev={prev} />
      <span className="text-live"> · đang hình thành</span>
    </span>
  );
}

/** O H L C, biến động và khối lượng một nến; chữ cái nhạt, số đậm như bảng giá. */
function Ohlcv({ bar, prev }: { bar: Bar | RealtimeCandle; prev: Bar | null }) {
  const chg = prev ? (bar.c / prev.c - 1) * 100 : null;
  const k = (t: string) => <span className="text-muted">{t}</span>;
  return (
    <>
      {k("O")} {fmtPrice(bar.o)} {k("H")} {fmtPrice(bar.h)} {k("L")} {fmtPrice(bar.l)} {k("C")} {fmtPrice(bar.c)}{" "}
      {chg != null && <span className={chg >= 0 ? "text-pos" : "text-neg"}>{fmtPct(chg)}</span>} {k("KL")} {fmtVolume(bar.v)}
    </>
  );
}

const READOUT = "font-mono text-[11px] text-fg tabular-nums wide:text-xs";

/** OHLCV của nến đang trỏ ở góc phải đầu biểu đồ. Bỏ mã, pha (đã có ở thanh mã và cột Chẩn đoán); EMA chỉ khi bật lớp EMA. */
function Readout({ d, index, ema }: { d: Analysis; index: number; ema: boolean }) {
  const bar: Bar = d.bars[index];
  const prev = index > 0 ? d.bars[index - 1] : null;
  return (
    <span title={bar.vr != null ? `Khối lượng ${fmtRatio(bar.vr)} lần trung bình 20 phiên` : undefined} className={READOUT}>
      <span className="text-muted">{fmtDateShort(bar.t, "full")}</span> <Ohlcv bar={bar} prev={prev} />
      {ema && bar.ema_fast != null && <> <span className="text-ema-fast">EMA{d.ema_periods[0]} {fmtPrice(bar.ema_fast)}</span></>}
      {ema && bar.ema_slow != null && <> <span className="text-ema-slow">EMA{d.ema_periods[1]} {fmtPrice(bar.ema_slow)}</span></>}
    </span>
  );
}

const TIP_W = 248;

// Giải nghĩa thuật ngữ khi bật Chế độ Giải thích (định nghĩa cố định, con số nằm trong câu của engine)
const VSA_HELP: Record<VolumeNoteKind, string> = {
  selling_climax: "Bán cao trào: phiên bán tháo khối lượng rất lớn sau nhịp giảm dài, thường đánh dấu lúc lực bán cạn dần.",
  buying_climax: "Mua cao trào: phiên mua hưng phấn khối lượng rất lớn sau nhịp tăng dài, thường là lúc cầu muộn đổ vào.",
  absorption: "Hấp thụ cung: khối lượng lớn nhưng giá không giảm sâu, nghĩa là có bên nhận hết lượng bán.",
  selling_pressure: "Áp lực bán: giá vượt lên nhưng bị bán xuống đóng cửa thấp với khối lượng lớn.",
  spike: "Khối lượng đột biến: khối lượng bất thường chưa rõ phía nào thắng, cần xem các phiên sau.",
  no_supply: "Cạn cung: phiên giảm với khối lượng rất thấp, ít người còn muốn bán ở mức giá này.",
  no_demand: "Cạn cầu: phiên tăng với khối lượng rất thấp, nhịp tăng thiếu người mua theo.",
};
const VSA_TONE: Record<VolumeNote["tone"], string> = { pos: "text-pos", neg: "text-neg", event: "text-event" };

/** Thẻ giải thích nhãn khối lượng VSA của nến đang trỏ, đặt ngay trên pane khối lượng như mockup. */
function VolumeTooltip({ note, x, width, learn, height }: { note: VolumeNote; x: number; width: number; height: number; learn: boolean }) {
  const left = x + 16 + TIP_W > width ? Math.max(x - 16 - TIP_W, 4) : x + 16;
  return (
    <div role="tooltip" style={{ left, width: TIP_W, bottom: volumePx(height) + TIME_AXIS_PX + 8 }} className="pointer-events-none absolute z-20 flex flex-col gap-1 rounded-lg border border-line-strong bg-raised p-3 text-xs shadow-lg">
      <span className="flex items-baseline gap-1.5">
        <span className={cx("font-semibold", VSA_TONE[note.tone])}>{note.label}</span>
        <span className="font-mono text-muted tabular-nums">· {fmtDate(note.t)}</span>
      </span>
      <span className="leading-snug text-fg-2 tabular-nums">{note.text}</span>
      {learn && <span className="mt-1 border-t border-line pt-1.5 leading-snug text-muted">{VSA_HELP[note.kind]}</span>}
    </div>
  );
}

/** Tooltip khi con trỏ (chuột hoặc phím mũi tên) nằm trên nến có sự kiện: tên, trạng thái, ngày, giá, khối lượng và bằng
 *  chứng định lượng nếu sự kiện thuộc cấu trúc hiện tại (danh sách `events`). Không có sự kiện thì không hiện. */
function EventTooltip({ d, index, x, showRejected, hidden, width }: { d: Analysis; index: number; x: number; showRejected: boolean; hidden: string[]; width: number }) {
  const bar = d.bars[index];
  if (!bar) return null;
  const evs = d.chart_events.filter((e) => e.i === index && (showRejected || e.status !== "rejected") && !hidden.includes(baseKind(e.kind)));
  if (!evs.length) return null;
  const left = x + 16 + TIP_W > width ? Math.max(x - 16 - TIP_W, 4) : x + 16;
  return (
    <div role="tooltip" style={{ left, width: TIP_W }} className="pointer-events-none absolute top-8 z-20 flex flex-col gap-2 rounded-lg border border-line-strong bg-raised p-3 text-xs shadow-lg">
      {evs.map((e) => {
        const detail = d.events.find((w) => w.kind === e.kind && w.date === e.t);
        const me = detail ? modelOf(d).byId.get(detail.id) : undefined;
        return (
          <div key={`${e.kind}-${e.i}`} className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <KindBadge kind={e.kind} />
              {me ? <StateMark state={me.state} /> : <StatusMark status={e.status} />}
            </div>
            {detail && <span className="text-[13px] leading-snug font-semibold text-fg">{detail.text}</span>}
            {!e.current && <span className="text-muted">Thuộc cấu trúc trước</span>}
          </div>
        );
      })}
      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-t border-line pt-2 font-mono tabular-nums">
        <dt className="text-muted">Ngày</dt><dd className="m-0 text-right text-fg">{fmtDate(bar.t)}</dd>
        <dt className="text-muted">Đóng cửa</dt><dd className="m-0 text-right text-fg">{fmtPrice(bar.c)}</dd>
        <dt className="text-muted">Khối lượng</dt>
        <dd className="m-0 text-right text-fg">{fmtVolume(bar.v)}{bar.vr != null && <span className="text-muted"> · {fmtRatio(bar.vr)}× TB20</span>}</dd>
        {(() => {
          const detail = evs.map((e) => d.events.find((w) => w.kind === e.kind && w.date === e.t)).find(Boolean);
          if (!detail) return null;
          return (
            <>
              <dt className="text-muted">Biên độ</dt><dd className="m-0 text-right text-fg">{fmtRatio(detail.spread_atr)}× ATR</dd>
              <dt className="text-muted">Vị trí đóng cửa</dt><dd className="m-0 text-right text-fg">{fmtRatio(detail.close_pos)}</dd>
              {detail.confirmed_date && detail.confirmed_date !== detail.date && (
                <><dt className="text-muted">Ghi nhận</dt><dd className="m-0 text-right text-fg">{fmtDate(detail.confirmed_date)}</dd></>
              )}
            </>
          );
        })()}
      </dl>
      {evs.some((e) => d.events.some((w) => w.date === e.t)) && <span className="text-[11px] text-muted">Bấm vào nến để mở chi tiết sự kiện</span>}
    </div>
  );
}

export function ChartHover({ store, d, live, layers, hiddenKinds }: { store: HoverStore; d: Analysis; live: Live | null; layers: Layers; hiddenKinds: string[] }) {
  const hover = useSyncExternalStore(store.subscribe, store.get, () => null);
  const { on: learn } = useLearnMode();
  const noteAt = useMemo(() => new Map((d.volume_notes ?? []).map((v) => [v.i, v])), [d.volume_notes]);
  const last = d.bars.length - 1;
  const tip = hover?.tip;
  const note = hover && layers.volume && layers.vsa ? noteAt.get(hover.index) : undefined;
  return (
    <>
      {/* OHLCV của nến đang trỏ (nến cuối khi không trỏ), nổi ở góc trái trên như TradingView; không chặn chuột */}
      <div aria-live="off" className="pointer-events-none absolute top-1 left-1.5 z-10 max-w-[calc(100%-72px)] rounded bg-surface/80 px-1 leading-4">
        {live && (hover?.index ?? live.index) === live.index ? <LiveReadout d={d} live={live} /> : <Readout d={d} index={Math.min(hover?.index ?? last, last)} ema={layers.ema} />}
      </div>
      {layers.events && hover && tip && (
        <EventTooltip d={d} index={hover.index} x={tip.x} showRejected={layers.rejected} hidden={hiddenKinds} width={tip.w} />
      )}
      {note && tip && <VolumeTooltip note={note} x={tip.x} width={tip.w} height={tip.h} learn={learn} />}
    </>
  );
}
