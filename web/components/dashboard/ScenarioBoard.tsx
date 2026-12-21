"use client";

// Kịch bản theo ba hướng (Giá tăng / Đi ngang / Giá giảm). Mỗi cột cùng một khung: trạng thái, điều kiện kích hoạt, vùng
// giá then chốt, bằng chứng hiện tại, điều kiện xác nhận, điều kiện vô hiệu. Nội dung lấy từ bảng kịch bản của engine
// (`wyckoff/web/scenarios.py`, #51), mức xác nhận / vô hiệu, biên range, mục tiêu P&F và mô hình thống nhất (`modelOf`:
// mức vô hiệu đã xảy ra hay chưa). Dải chỉ báo ở đầu cho biết dữ liệu đang ủng hộ hướng nào (kịch bản engine đang theo
// dõi), "Chưa xác nhận" khi engine chưa chọn kịch bản nào. Không có xác suất, không phải khuyến nghị.
import type { ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtInt, fmtPct, fmtPrice } from "@/lib/format";
import type { Analysis, Level, ScenarioEvidence, ScenarioItem, Target } from "@/lib/types";
import { useExplanation } from "./ExplanationContext";
import { modelOf, type Invalidation } from "./insight";
import { currentRange, distancePct } from "./wyckoffUi";

type Side = "up" | "flat" | "down";

// Hướng giá của từng khóa kịch bản: kịch bản dẫn tới Markup ở cột tăng, dẫn tới Markdown ở cột giảm, range kéo dài ở giữa
const SIDE_OF: Record<string, Side> = {
  markup_continue: "up", reaccumulation: "up", breakdown_fail: "up", to_accumulation: "up", accumulation: "up", markup_forming: "up",
  markdown_continue: "down", redistribution: "down", breakout_fail: "down", to_distribution: "down", distribution: "down", markdown_forming: "down",
  range_extend: "flat", range_forming: "flat",
};

const SIDES: { side: Side; title: string; hint: string; text: string; bar: string }[] = [
  { side: "up", title: "Tăng giá", hint: "Markup: cầu chiếm ưu thế, giá rời range đi lên", text: "text-pos", bar: "bg-pos" },
  { side: "flat", title: "Đi ngang", hint: "Trading range kéo dài / Tái tích lũy", text: "text-event", bar: "bg-event" },
  { side: "down", title: "Giảm giá", hint: "Markdown / Breakdown: cung chiếm ưu thế", text: "text-neg", bar: "bg-neg" },
];

export function useNarratives(): Map<string, string> {
  const { state: ex } = useExplanation();
  const narratives = new Map<string, string>();
  if (ex.status === "ok") {
    for (const s of [...ex.data.confirmation_scenarios, ...ex.data.invalidation_scenarios]) narratives.set(s.level_id, s.narrative);
  }
  return narratives;
}

function Evidence({ items }: { items: ScenarioEvidence[] }) {
  if (!items.length) return null;
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0">
      {items.map((ev, i) => {
        const mark = ev.seen === true ? "✓" : ev.seen === false ? "○" : "–";
        const state = ev.seen === true ? "đã thấy" : ev.seen === false ? "chưa thấy" : "engine chưa theo dõi trực tiếp";
        return (
          <li key={`${i}-${ev.text}`} className="flex gap-2 text-[13px] leading-snug">
            <span aria-hidden="true" className={cx("w-3 flex-none text-center font-semibold", ev.seen ? "text-pos" : "text-muted")}>{mark}</span>
            <span className={cx("min-w-0 wrap-break-word", ev.seen ? "text-fg" : "text-fg-2")}>
              {ev.text}
              <span className="sr-only"> ({state})</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function Label({ children }: { children: ReactNode }) {
  return <span className="text-[11px] font-semibold tracking-[0.08em] text-muted uppercase">{children}</span>;
}

function LevelLine({ lv, last, narrative, tone, inv }: { lv: Level; last: number | null; narrative?: string; tone: "pos" | "neg"; inv?: Invalidation }) {
  const dist = distancePct(lv.price, last);
  return (
    <li className="flex flex-col gap-0.5">
      <span className="flex items-baseline justify-between gap-3 text-[13px]">
        <span className="text-fg">{inv?.triggered && <span className="mr-1.5 rounded border border-neg/50 px-1 text-[10px] font-semibold text-neg">Đã xảy ra</span>}{lv.label}</span>
        <span className={cx("font-mono font-semibold whitespace-nowrap tabular-nums", tone === "pos" ? "text-pos" : "text-neg")}>
          {fmtPrice(lv.price)}
          {dist != null && <span className="ml-1.5 text-[11px] font-normal text-muted">{fmtPct(dist)}</span>}
        </span>
      </span>
      <span className="font-mono text-xs wrap-anywhere text-muted">{lv.condition}</span>
      {narrative && <span className="text-[13px] text-fg-2">{narrative}</span>}
    </li>
  );
}

function TargetLine({ t }: { t: Target }) {
  const down = t.direction === "down";
  return (
    <div className="flex flex-col gap-0.5 text-[13px]">
      <span className="flex items-baseline justify-between gap-3">
        <span className="text-fg">
          Mục tiêu P&amp;F {down ? "xuống" : "lên"}
          {t.provisional && <span className="ml-1.5 rounded border border-line-strong px-1 text-[10px] text-muted">tạm tính</span>}
          {t.reached && <span className="ml-1.5 rounded border border-line-strong px-1 text-[10px] text-muted">đã đạt mức thận trọng</span>}
        </span>
        <span className="font-mono font-semibold whitespace-nowrap text-event tabular-nums">
          {t.conservative === t.aggressive ? fmtPrice(t.conservative) : `${fmtPrice(t.conservative)} – ${fmtPrice(t.aggressive)}`}
        </span>
      </span>
      <span className="font-mono text-xs wrap-anywhere text-muted">
        Đếm {fmtInt(t.columns)} cột {fmtDate(t.count_from)} – {fmtDate(t.count_to)}{t.count_to_event && ` (${t.count_to_event})`} · ô {fmtPrice(t.box)} · đảo chiều {t.reversal} ô.
        {" "}Thận trọng từ {down ? `đỉnh ${fmtPrice(t.base_high)}` : `đáy ${fmtPrice(t.base_low)}`}, tích cực từ đường đếm {fmtPrice(t.count_line)}. Ước lượng, không phải dự báo.
      </span>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 border-t border-line pt-2.5">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

const None = ({ children }: { children: ReactNode }) => <p className="m-0 text-[13px] text-faint">{children}</p>;

type Status = { text: string; cls: string };

export function ScenarioBoard({ data: d }: { data: Analysis }) {
  const narratives = useNarratives();
  const model = modelOf(d);
  const last = d.bars[d.bars.length - 1]?.c ?? null;
  const cr = currentRange(d);
  const cols: Record<Side, ScenarioItem[]> = { up: [], flat: [], down: [] };
  for (const s of d.scenarios.items) cols[SIDE_OF[s.key] ?? "flat"].push(s);
  const confirm = d.levels.filter((l) => l.type === "confirm" && l.price != null);
  const invById = new Map(model.invalidations.map((x) => [x.level.id, x]));
  const invalid = model.invalidations.map((x) => x.level);
  const current = d.scenarios.items.find((s) => s.current) ?? null;
  // Mức xác nhận và mức vô hiệu đều thuộc giả thuyết hiện tại, nên nằm ở cột của giả thuyết đó: kịch bản engine đang
  // theo dõi, không có thì theo giả thuyết cấu trúc (tích lũy: tăng, phân phối: giảm), cuối cùng theo hướng giai đoạn
  const currentSide: Side | null = current ? SIDE_OF[current.key] ?? "flat" : null;
  const hypoSide: Side | null = model.hypothesis ? (model.hypothesis.side === "distribution" ? "down" : "up") : null;
  const thesisSide: Side = currentSide ?? hypoSide ?? (model.direction === "down" ? "down" : "up");
  const levelsOf = (side: Side) => (side === thesisSide ? [...confirm, ...invalid] : []);
  const statusOf = (side: Side): Status => {
    if (levelsOf(side).some((l) => invById.get(l.id)?.triggered)) return { text: "Đã vô hiệu", cls: "border-neg/50 text-neg" };
    if (side === currentSide) return { text: "Dữ liệu đang ủng hộ", cls: "border-event/50 bg-event-soft text-event" };
    if (!cols[side].length) return { text: "Chưa kích hoạt", cls: "border-line text-faint" };
    if (cols[side].some((x) => x.evidence.some((e) => e.seen === true))) return { text: "Có tín hiệu, chưa xác nhận", cls: "border-line-strong text-fg-2" };
    return { text: "Chưa xác nhận", cls: "border-line-strong text-muted" };
  };
  const zoneOf = (side: Side): ReactNode[] => {
    const out: ReactNode[] = [];
    if (cr) {
      const tag = `TR#${cr.range.id}`;
      if (side === "up") out.push(<>Kháng cự {tag} <b className="font-mono tabular-nums">{fmtPrice(cr.range.resistance)}</b></>);
      if (side === "down") out.push(<>Hỗ trợ {tag} <b className="font-mono tabular-nums">{fmtPrice(cr.range.support)}</b></>);
      if (side === "flat") out.push(<>{tag} <b className="font-mono tabular-nums">{fmtPrice(cr.range.support)} – {fmtPrice(cr.range.resistance)}</b>{cr.current ? "" : " (đã rời)"}</>);
    }
    return out;
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Dải chỉ báo: hướng dữ liệu đang ủng hộ */}
      <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-xs font-semibold tracking-[0.08em] text-muted uppercase">Dữ liệu đang ủng hộ</span>
          <span className={cx("text-sm font-semibold", currentSide ? SIDES.find((x) => x.side === currentSide)?.text : "text-fg-2")}>
            {current ? `${current.title} (${SIDES.find((x) => x.side === currentSide)?.title.toLowerCase()})` : "Chưa xác nhận: engine chưa chọn kịch bản nào"}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
          {SIDES.map((c) => <span key={c.side} className={cx("h-1.5 rounded-full", c.side === currentSide ? c.bar : "bg-pending")} />)}
        </div>
        <p className="m-0 text-[13px] text-muted">{model.state}</p>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {SIDES.map((c) => {
          const items = cols[c.side];
          const levels = levelsOf(c.side);
          const confirmLv = levels.filter((l) => l.type === "confirm");
          const invalidLv = levels.filter((l) => l.type === "invalidate");
          const target = c.side === "up" ? d.target : c.side === "down" ? d.target_down : null;
          const st = statusOf(c.side);
          const seen = items.flatMap((x) => x.evidence.filter((e) => e.seen === true));
          const need = items.flatMap((x) => x.evidence.filter((e) => e.seen !== true));
          const zone = zoneOf(c.side);
          return (
            <section key={c.side} aria-labelledby={`sc-${c.side}`} className={cx("flex min-w-0 flex-col gap-2.5 rounded-xl border bg-surface p-4", c.side === currentSide ? "border-event/50" : "border-line")}>
              <header className="flex items-start gap-2.5">
                <span aria-hidden="true" className={cx("mt-0.5 h-9 w-1 flex-none rounded-full", c.bar)} />
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <h3 id={`sc-${c.side}`} className={cx("m-0 text-base font-semibold", c.text)}>{c.title}</h3>
                  <span className="text-xs text-muted">{c.hint}</span>
                </div>
                <span className={cx("inline-flex h-6 flex-none items-center rounded-full border px-2.5 text-[11px] font-medium whitespace-nowrap", st.cls)}>
                  <span className="sr-only">Trạng thái: </span>{st.text}
                </span>
              </header>
              {items.map((s) => (
                <p key={s.key} className="m-0 text-[13px] leading-relaxed text-fg-2">
                  <span className="font-semibold text-fg">{s.title}{s.badge ? ` · ${s.badge}` : ""}: </span>{s.narrative}
                </p>
              ))}
              {!items.length && <None>Engine không theo dõi kịch bản hướng này ở trạng thái hiện tại.</None>}
              <Field label="Điều kiện kích hoạt">{need.length ? <Evidence items={need} /> : <None>{items.length ? "Các tín hiệu đã xuất hiện" : "—"}</None>}</Field>
              <Field label="Vùng giá then chốt">
                {zone.length || target ? (
                  <div className="flex flex-col gap-1.5 text-[13px] text-fg-2">
                    {zone.map((z, i) => <span key={i}>{z}</span>)}
                    {target && <div className={cx(c.side === "up" && model.targetNote && "opacity-60")}><TargetLine t={target} /></div>}
                    {c.side === "up" && model.targetNote && <span className="text-xs text-event">{model.targetNote}</span>}
                  </div>
                ) : <None>Chưa có vùng giá do engine xác định</None>}
              </Field>
              <Field label="Bằng chứng hiện tại">{seen.length ? <Evidence items={seen} /> : <None>Chưa có tín hiệu nào của hướng này</None>}</Field>
              <Field label="Điều kiện xác nhận">
                {confirmLv.length ? (
                  <ul className="m-0 flex list-none flex-col gap-2 p-0">
                    {confirmLv.map((lv) => <LevelLine key={lv.id} lv={lv} last={last} narrative={narratives.get(lv.id)} tone="pos" />)}
                  </ul>
                ) : <None>{items.length ? "Đủ các điều kiện kích hoạt ở trên; engine chưa đặt mức giá xác nhận" : "—"}</None>}
              </Field>
              <Field label="Điều kiện vô hiệu">
                {invalidLv.length ? (
                  <ul className="m-0 flex list-none flex-col gap-2 p-0">
                    {invalidLv.map((lv) => <LevelLine key={lv.id} lv={lv} last={last} narrative={narratives.get(lv.id)} tone="neg" inv={invById.get(lv.id)} />)}
                  </ul>
                ) : <None>{c.side === currentSide ? "Engine chưa đặt mức vô hiệu" : "Khi một kịch bản hướng khác được xác nhận"}</None>}
              </Field>
            </section>
          );
        })}
      </div>
      <p className="m-0 text-xs text-muted">{d.scenarios.note} ✓ đã thấy · ○ chưa thấy · – engine chưa theo dõi trực tiếp. Không có xác suất: engine chỉ mô tả điều kiện, không dự báo.</p>
    </div>
  );
}
