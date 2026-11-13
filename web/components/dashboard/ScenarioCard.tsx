"use client";

import type { ReactNode } from "react";
import { Card, Eyebrow, cx } from "@/components/ui/Card";
import { fmtDate, fmtInt, fmtPrice } from "@/lib/format";
import type { Level, ScenarioEvidence, ScenarioItem, Scenarios, Target } from "@/lib/types";
import { useExplanation } from "./ExplanationContext";

function Block({ tone, title, children }: { tone: "confirm" | "invalid" | "target"; title: ReactNode; children: ReactNode }) {
  const color = { confirm: "text-pos", invalid: "text-neg", target: "text-event" }[tone];
  return (
    <div className="flex flex-col gap-1 border-t border-line py-3 first:border-t-0 first:pt-0">
      <span className={cx("text-[13px] font-semibold", color)}>{title}</span>
      {children}
    </div>
  );
}

function LevelList({ levels, narratives, empty }: { levels: Level[]; narratives: Map<string, string>; empty: string }) {
  if (!levels.length) return <span className="text-[13px] text-fg-2">{empty}</span>;
  return levels.map((lv) => (
    <div key={lv.id} className="flex flex-col gap-0.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-fg">{lv.label}</span>
        <span className="font-mono font-semibold whitespace-nowrap text-fg">{fmtPrice(lv.price)}</span>
      </div>
      <span className="font-mono text-xs wrap-anywhere text-muted">{lv.condition}</span>
      {narratives.has(lv.id) && <span className="text-[13px] text-fg-2">{narratives.get(lv.id)}</span>}
    </div>
  ));
}

function TargetBlock({ t }: { t: Target | null }) {
  const down = t?.direction === "down";
  return (
    <Block
      tone="target"
      title={
        <>
          Mục tiêu {down ? "chiều xuống " : ""}(Nhân–Quả · Point &amp; Figure)
          {t?.provisional && <span className="ml-2 rounded border border-line-strong px-1.5 text-2xs font-medium text-muted">tạm tính</span>}
          {t?.reached && <span className="ml-2 rounded border border-line-strong px-1.5 text-2xs font-medium text-muted">đã đạt mức thận trọng</span>}
        </>
      }
    >
      {t ? (
        <>
          <span className="font-mono text-lg font-semibold">
            {t.conservative === t.aggressive ? fmtPrice(t.conservative) : `${fmtPrice(t.conservative)} – ${fmtPrice(t.aggressive)}`}
          </span>
          <span className="font-mono text-xs wrap-anywhere text-muted">
            Đếm {fmtInt(t.columns)} cột từ {fmtDate(t.count_from)} đến {fmtDate(t.count_to)}
            {t.count_to_event && ` (${t.count_to_event})`} · ô {fmtPrice(t.box)} · đảo chiều {t.reversal} ô
          </span>
          <span className="text-[13px] text-fg-2">
            Thận trọng: từ {down ? `đỉnh cấu trúc ${fmtPrice(t.base_high)}` : `đáy cấu trúc ${fmtPrice(t.base_low)}`}. Tích cực: từ đường đếm {fmtPrice(t.count_line)}. Ước lượng, không phải dự báo.
          </span>
        </>
      ) : (
        <span className="text-[13px] text-fg-2">Chưa đủ điều kiện: cần trading range và pha C trở lên.</span>
      )}
    </Block>
  );
}

function EvidenceList({ items }: { items: ScenarioEvidence[] }) {
  if (!items.length) return <span className="text-[13px] text-fg-2">—</span>;
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0">
      {items.map((ev) => {
        const mark = ev.seen === true ? "✓" : ev.seen === false ? "○" : "–";
        const state = ev.seen === true ? "đã thấy" : ev.seen === false ? "chưa thấy" : "cần theo dõi";
        return (
          <li key={ev.text} className="flex gap-2 text-[13px]">
            <span aria-hidden="true" className={cx("w-3 flex-none text-center font-semibold", ev.seen ? "text-pos" : "text-muted")}>
              {mark}
            </span>
            <span className={ev.seen ? "text-fg" : "text-fg-2"}>
              {ev.text}
              <span className="sr-only"> ({state})</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

const COLS = "sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1.4fr)] sm:gap-4";

function MobileLabel({ children }: { children: ReactNode }) {
  return <span className="text-2xs font-semibold tracking-[0.08em] text-muted uppercase sm:hidden">{children}</span>;
}

function ScenarioRow({ s }: { s: ScenarioItem }) {
  return (
    <div role="row" className={cx("flex flex-col gap-2 border-t border-line py-3", COLS)}>
      <div role="cell" className="flex flex-col items-start gap-1">
        <span className="text-[14px] font-semibold text-fg">
          {s.letter}. {s.title}
        </span>
        {s.badge && (
          <span
            className={cx(
              "rounded border px-1.5 text-2xs font-medium",
              s.current ? "border-event-dim bg-event-soft text-event" : "border-line-strong text-muted",
            )}
          >
            {s.badge}
          </span>
        )}
      </div>
      <div role="cell" className="flex flex-col gap-0.5">
        <MobileLabel>Diễn biến dự kiến</MobileLabel>
        <span className="text-[13px] text-fg-2">{s.narrative}</span>
      </div>
      <div role="cell" className="flex flex-col gap-1">
        <MobileLabel>Bằng chứng cần quan sát</MobileLabel>
        <EvidenceList items={s.evidence} />
      </div>
    </div>
  );
}

/** Bảng kịch bản bằng lời (engine chọn, #51); mức xác nhận / vô hiệu và mục tiêu P&F nằm trong phần gập. */
export function ScenarioCard({
  scenarios,
  levels,
  target,
  targetDown,
}: {
  scenarios: Scenarios;
  levels: Level[];
  target: Target | null;
  targetDown: Target | null;
}) {
  const { state: ex } = useExplanation();
  const narratives = new Map<string, string>();
  if (ex.status === "ok") {
    for (const s of [...ex.data.confirmation_scenarios, ...ex.data.invalidation_scenarios]) narratives.set(s.level_id, s.narrative);
  }
  return (
    <Card labelledBy="scenario-h">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <Eyebrow id="scenario-h">Kịch bản</Eyebrow>
        <span className="text-xs text-muted">{scenarios.note}</span>
      </div>
      <div role="table" aria-labelledby="scenario-h" className="flex flex-col">
        <div role="row" className={cx("hidden pb-2 text-2xs font-semibold tracking-[0.08em] text-muted uppercase", COLS)}>
          <span role="columnheader">Kịch bản</span>
          <span role="columnheader">Diễn biến dự kiến</span>
          <span role="columnheader">Bằng chứng cần quan sát</span>
        </div>
        {scenarios.items.map((s) => (
          <ScenarioRow key={s.key} s={s} />
        ))}
      </div>
      <p className="m-0 text-xs text-muted">✓ đã thấy · ○ chưa thấy · – engine chưa theo dõi trực tiếp</p>
      <details className="group border-t border-line pt-3">
        <summary className="cursor-pointer text-[13px] font-semibold text-fg-2 select-none hover:text-fg">
          Mức giá tham chiếu (xác nhận, vô hiệu, mục tiêu P&amp;F)
        </summary>
        <div className="mt-3 flex flex-col">
          <Block tone="confirm" title="Xác nhận">
            <LevelList levels={levels.filter((l) => l.type === "confirm")} narratives={narratives} empty="Không có mức xác nhận cho pha hiện tại." />
          </Block>
          <Block tone="invalid" title="Vô hiệu">
            <LevelList levels={levels.filter((l) => l.type === "invalidate")} narratives={narratives} empty="Không có mức vô hiệu cho pha hiện tại." />
          </Block>
          {(target || !targetDown) && <TargetBlock t={target} />}
          {targetDown && <TargetBlock t={targetDown} />}
        </div>
      </details>
    </Card>
  );
}
