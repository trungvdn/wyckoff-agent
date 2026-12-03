import type { ReactNode } from "react";
import { LessonHint, LessonLink } from "@/components/course/LessonLink";
import { Card, Eyebrow, cx } from "@/components/ui/Card";
import { fmtDate, fmtPrice } from "@/lib/format";
import type { Confidence, PhaseInfo, StageInfo, StepStatus, TrendStrength } from "@/lib/types";

const PILL = "inline-flex h-[26px] items-center rounded-full border px-2.5 text-[13px] font-semibold whitespace-nowrap";
const SUMMARY = "flex min-h-8 cursor-pointer items-center text-[13px] text-muted hover:text-fg";

const CONFIDENCE_STYLE: Record<string, string> = {
  cao: "text-pos border-pos-dim",
  "trung bình": "text-event border-event-dim",
  thấp: "text-neg border-neg-dim",
};

const STEP_BAR: Record<StepStatus, string> = { done: "before:bg-pos-dim", current: "before:bg-pos", pending: "before:bg-pending" };
const STEP_SR: Record<StepStatus, string> = { done: " (đã qua)", current: "", pending: " (chưa tới)" };
// Tailwind cần tên class đầy đủ trong mã nguồn
const STEP_COLS: Record<number, string> = { 4: "grid-cols-4", 5: "grid-cols-5" };

/** Dải bước: pha A đến E, hoặc bốn trạng thái của Markup. `passed` false: bước chưa tới không đọc là "chưa tới" (Markup không đi tuần tự). */
function Steps({ steps, label, passed = true }: { steps: { id: string; status: StepStatus }[]; label: string; passed?: boolean }) {
  return (
    <ol aria-label={label} className={cx("mt-1 grid list-none gap-1 p-0", STEP_COLS[steps.length] ?? "grid-cols-5")}>
      {steps.map((s) => (
        <li
          key={s.id}
          aria-current={s.status === "current" ? "step" : undefined}
          className={cx(
            "flex min-w-0 flex-col gap-1.5 font-mono text-xs wrap-anywhere before:h-2 before:rounded-[2px] before:content-['']",
            STEP_BAR[s.status],
            s.status === "current" ? "font-semibold text-pos" : "text-muted",
          )}
        >
          {s.status === "current" ? `${s.id} · hiện tại` : s.id}
          {passed && <span className="sr-only">{STEP_SR[s.status]}</span>}
        </li>
      ))}
    </ol>
  );
}

function Factors({ factors }: { factors: Confidence["factors"] }) {
  if (!factors.length) return null;
  return (
    <details className="group">
      <summary className={SUMMARY}>Các yếu tố tin cậy</summary>
      <ul className="mt-2 flex list-none flex-col gap-1.5 p-0 text-[13px] text-fg-2">
        {factors.map((f) => (
          <li key={`${f.key}-${f.factor}`} className="grid grid-cols-[32px_minmax(0,1fr)] gap-2">
            <span className={cx("text-right font-mono", f.points > 0 ? "text-pos" : f.points < 0 ? "text-neg" : "text-muted")}>
              {f.points > 0 ? "+" : ""}
              {f.points}
            </span>
            <span>
              {f.factor} – {f.evidence}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}

type Verdict = NonNullable<StageInfo["accumulation"]>;

const LEVEL: Record<Verdict["level"], string> = {
  potential: "ứng viên",
  developing: "đang hình thành",
  confirmed: "đã xác nhận",
  rejected: "đã bác bỏ",
};

const metCount = (conditions: { met: boolean }[]) => conditions.filter((c) => c.met).length;
const shortType = (v: Verdict) => v.structure_type.replace("Initial ", "");

/** Danh sách điều kiện đạt hay chưa, kèm con số làm căn cứ. */
function ConditionList({ conditions }: { conditions: Verdict["conditions"] }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0 text-[13px] text-fg-2">
      {conditions.map((c) => (
        <li key={c.key} className="grid grid-cols-[40px_minmax(0,1fr)] gap-2">
          <span className={cx("font-mono", c.met ? "text-pos" : "text-muted")}>{c.met ? "Đạt" : "Chưa"}</span>
          <span>
            {c.label} – {c.detail}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Pha theo sơ đồ tích lũy, kèm điểm tin cậy của nhật ký (chỉ phía tích lũy có điểm tin cậy). */
function AccumulationPhase({ stage, phase: p, confidence: c, heading }: { stage: StageInfo; phase: PhaseInfo; confidence: Confidence; heading: string }) {
  const area = p.support != null && p.resistance != null ? ` Vùng ${fmtPrice(p.support)} – ${fmtPrice(p.resistance)}.` : "";
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-end justify-between gap-3">
        <div className="flex-1">
          <p className="m-0 text-[13px] text-muted">{heading}</p>
          <p className="m-0 text-[22px] leading-tight font-bold tracking-tight">
            <LessonLink group="accumulation" label={p.phase ?? ""}>
              {p.title}
            </LessonLink>
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          {(c.score != null || !stage.evidence) && (
            <span className={cx(PILL, CONFIDENCE_STYLE[c.level] ?? "border-line-strong text-muted")}>
              {c.score == null ? "Tin cậy: không áp dụng" : `Tin cậy ${c.level}`}
            </span>
          )}
          {c.score != null && (
            <span className="font-mono text-xs text-muted">
              điểm {c.score > 0 ? "+" : ""}
              {c.score} · thang quy tắc
            </span>
          )}
        </div>
      </div>
      <p className="m-0 leading-relaxed text-fg-2">
        {p.reason}.{p.since ? ` Từ ${fmtDate(p.since)}.` : ""}
        {area}
      </p>
      <Steps steps={p.steps} label="Tiến trình pha tích lũy A đến E" />
      <Factors factors={c.factors} />
    </div>
  );
}

/** Pha theo sơ đồ phân phối: chỉ ghi nhận, chưa có điểm tin cậy và mức giá. */
function DistributionPhase({ phase: d, heading }: { phase: NonNullable<StageInfo["distribution_phase"]>; heading: string }) {
  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="m-0 text-[13px] text-muted">{heading}</p>
        <p className="m-0 text-[22px] leading-tight font-bold tracking-tight">
          <LessonLink group="distribution" label={d.phase ?? ""}>
            {d.title}
          </LessonLink>
        </p>
      </div>
      <p className="m-0 leading-relaxed text-fg-2">
        {d.reason}.{d.since ? ` Từ ${fmtDate(d.since)}.` : ""}
      </p>
      <Steps steps={d.steps} label="Tiến trình pha phân phối A đến E" />
      <p className="m-0 text-[13px] text-muted">Chỉ ghi nhận, chưa có điểm tin cậy và mức xác nhận / vô hiệu.</p>
    </div>
  );
}

/** Bằng chứng của một giả thuyết: gập lại, bấm mới hiện từng điều kiện. */
function EvidenceDetails({ verdict: v, tone }: { verdict: Verdict; tone: StageTone }) {
  return (
    <details className="border-t border-line pt-3">
      <summary className="flex cursor-pointer flex-col gap-2 text-[13px] text-muted hover:text-fg">
        <span className="flex items-baseline justify-between gap-2">
          <span>
            Bằng chứng {shortType(v)} · {LEVEL[v.level]}
            {v.leaning ? ` · nghiêng về ${v.leaning}` : ""}
          </span>
          <span className="font-mono font-semibold whitespace-nowrap tabular-nums">
            <span className={tone.text}>{metCount(v.conditions)}</span>/{v.conditions.length}
          </span>
        </span>
        <ConditionMeter conditions={v.conditions} tone={tone.bar} />
      </summary>
      <div className="mt-2 flex flex-col gap-2">
        <ConditionList conditions={v.conditions} />
        {v.supporting.length > 0 && <p className="m-0 text-[13px] text-muted">Sự kiện làm bằng chứng, không bắt buộc: {v.supporting.join(", ")}.</p>}
        <LessonHint group="structures" label={shortType(v)} />
      </div>
    </details>
  );
}

/** Trong range: chỉ hiện giả thuyết chính (`stage.primary`); giả thuyết còn lại gập lại, bấm mới hiện pha và bằng chứng. */
function RangeBody({ stage, phase, confidence, tone }: { stage: StageInfo; phase: PhaseInfo; confidence: Confidence; tone: StageTone }) {
  const leftRange = stage.range_id == null;
  const distMain = stage.primary === "distribution";
  const mainVerdict = distMain ? stage.distribution : stage.accumulation;
  const otherVerdict = distMain ? stage.accumulation : stage.distribution;
  const accPhase = (heading: string) => <AccumulationPhase stage={stage} phase={phase} confidence={confidence} heading={heading} />;
  const distPhase = (heading: string) => stage.distribution_phase && <DistributionPhase phase={stage.distribution_phase} heading={heading} />;
  // Phía phân phối chỉ là "giả thuyết khác" khi có pha hoặc có nhãn; phía tích lũy luôn có khối pha của nhật ký
  const hasOther = distMain || stage.distribution_phase != null || otherVerdict != null;
  const otherName = otherVerdict ? shortType(otherVerdict) : distMain ? "Accumulation" : "Distribution";
  const main: ReactNode = distMain ? distPhase("Pha phân phối") : accPhase("Pha tích lũy");
  return (
    <>
      <p className="m-0 text-[13px] text-muted">
        {leftRange ? (
          `${stage.structure_type}: ${stage.reason}.`
        ) : (
          <>
            Chưa chốt{stage.prior_stage ? `, sau ${stage.prior_stage}` : ""}. Nhãn chỉ chốt khi range thoát.
          </>
        )}
      </p>
      {stage.evidence && (
        <p className="m-0 text-[13px] text-muted">
          Mức bằng chứng là độ đầy đủ của các điều kiện, không phải xác suất về hướng giá: tỷ lệ xác nhận theo mức này gần bằng dữ liệu xáo trộn.
        </p>
      )}
      {main && <div className="border-t border-line pt-3">{main}</div>}
      {mainVerdict && <EvidenceDetails verdict={mainVerdict} tone={tone} />}
      {hasOther && (
        <details className="border-t border-line pt-3">
          <summary className={SUMMARY}>
            Giả thuyết khác (1): {otherName}
            {otherVerdict ? ` · ${LEVEL[otherVerdict.level]} · ${metCount(otherVerdict.conditions)}/${otherVerdict.conditions.length}` : ""}
          </summary>
          <div className="mt-3 flex flex-col gap-3">
            {distMain ? accPhase("Nếu là tích lũy") : distPhase("Nếu là phân phối")}
            {otherVerdict && (
              <>
                <ConditionList conditions={otherVerdict.conditions} />
                {otherVerdict.supporting.length > 0 && (
                  <p className="m-0 text-[13px] text-muted">Sự kiện làm bằng chứng, không bắt buộc: {otherVerdict.supporting.join(", ")}.</p>
                )}
              </>
            )}
          </div>
        </details>
      )}
      {stage.note && <p className="m-0 border-l-2 border-event-dim pl-2.5 text-[13px] leading-relaxed text-fg-2">{stage.note}</p>}
    </>
  );
}

/** Thanh tỷ trọng khối lượng phiên tăng / phiên giảm, vạch giữa đánh dấu mốc cân bằng 50%. */
function VolumeBalance({ up, window }: { up: number; window: number }) {
  const down = 100 - up;
  const pct = (x: number) => `${Math.round(x)}%`;
  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <div
          role="img"
          aria-label={`Khối lượng ${window} phiên: phiên tăng ${pct(up)}, phiên giảm ${pct(down)}`}
          className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-pending"
        >
          <span className="rounded-l-full bg-pos" style={{ width: `${up}%` }} />
          <span className="rounded-r-full bg-neg" style={{ width: `${down}%` }} />
        </div>
        <span aria-hidden="true" title="Mốc cân bằng 50%" className="absolute -top-1 left-1/2 h-5 w-0.5 -translate-x-1/2 rounded-full bg-fg shadow-[0_0_0_2px_var(--color-surface)]" />
      </div>
      <div aria-hidden="true" className="flex justify-between font-mono text-xs tabular-nums">
        <span className="text-pos">Phiên tăng {pct(up)}</span>
        <span className="text-muted">{window} phiên</span>
        <span className="text-neg">Phiên giảm {pct(down)}</span>
      </div>
    </div>
  );
}

/** Markup / Markdown: sức mạnh cung cầu và nhịp điều chỉnh; mỗi tín hiệu là một ô nhỏ, hai cột khi thẻ đủ rộng. */
function TrendBody({ strength: s }: { strength: TrendStrength }) {
  const signals = s.signals.filter((sig) => sig.key !== "correction");
  return (
    <>
      <p className="m-0 leading-relaxed text-fg-2">{s.correction.verdict}</p>
      {s.up_volume_pct != null && <VolumeBalance up={s.up_volume_pct} window={s.window} />}
      {signals.length > 0 && (
        <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 @[300px]:grid-cols-2">
          {signals.map((sig) => (
            <li key={sig.key} className="flex min-w-0 flex-col gap-1 rounded-lg border border-line bg-sunken p-2.5">
              <span className="text-[11px] font-semibold tracking-[0.06em] text-muted uppercase">{sig.title}</span>
              <span className="text-[13px] leading-snug text-fg-2">{sig.text}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Vạch tiến độ điều kiện: mỗi điều kiện một ô theo thứ tự, ô sáng là đã đạt (rê chuột xem tên điều kiện). */
function ConditionMeter({ conditions, tone }: { conditions: { key: string; label: string; met: boolean }[]; tone: string }) {
  return (
    <ol aria-hidden="true" className="m-0 flex list-none gap-1 p-0">
      {conditions.map((c) => (
        <li key={c.key} title={`${c.label}: ${c.met ? "đạt" : "chưa"}`} className={cx("h-2 flex-1 rounded-full", c.met ? tone : "bg-pending")} />
      ))}
    </ol>
  );
}

/** Markup / Markdown: điều kiện đạt hay chưa dạng vạch tiến độ; danh sách từng tiêu chí gập lại, bấm mới hiện. */
function TrendConditions({ stage: s, tone }: { stage: StageInfo; tone: StageTone }) {
  const met = metCount(s.trend_conditions);
  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      <div className="flex items-baseline justify-between gap-2 text-[13px]">
        <span className="text-fg-2">Điều kiện {s.stage}</span>
        <span className="font-mono font-semibold tabular-nums">
          <span className={tone.text}>{met}</span>
          <span className="text-muted">/{s.trend_conditions.length} đạt</span>
        </span>
      </div>
      <ConditionMeter conditions={s.trend_conditions} tone={tone.bar} />
      <details>
        <summary className={SUMMARY}>Xem từng điều kiện</summary>
        <div className="mt-2 flex flex-col gap-2">
          <ConditionList conditions={s.trend_conditions} />
          {s.trend_supporting.length > 0 && (
            <p className="m-0 text-[13px] text-muted">Sự kiện hỗ trợ, không bắt buộc: {s.trend_supporting.join(", ")}.</p>
          )}
        </div>
      </details>
    </div>
  );
}

interface StageTone { badge: string; text: string; bar: string }

const TONES: Record<"pos" | "neg" | "acc" | "dist" | "none", StageTone> = {
  pos: { badge: "border-pos/40 bg-pos/12 text-pos", text: "text-pos", bar: "bg-pos" },
  neg: { badge: "border-neg/40 bg-neg/12 text-neg", text: "text-neg", bar: "bg-neg" },
  acc: { badge: "border-event/40 bg-event/12 text-event", text: "text-event", bar: "bg-event" },
  dist: { badge: "border-stage-dist/40 bg-stage-dist/12 text-stage-dist", text: "text-stage-dist", bar: "bg-stage-dist" },
  none: { badge: "border-line-strong bg-raised text-fg", text: "text-fg", bar: "bg-fg-2" },
};

/** Màu của giai đoạn: Markup xanh, Markdown đỏ, trong range theo giả thuyết chính (tích lũy vàng, phân phối tím). */
function stageTone(s: StageInfo): StageTone {
  if (s.stage === "Markup") return TONES.pos;
  if (s.stage === "Markdown") return TONES.neg;
  if (s.view === "range") return s.primary === "distribution" ? TONES.dist : TONES.acc;
  return TONES.none;
}

const CHIP = "inline-flex min-h-6 max-w-full flex-wrap items-center gap-x-1 rounded-md border border-line bg-sunken px-2 py-0.5 font-mono text-[11px] leading-snug text-fg-2";

function strengthStyle(s: TrendStrength): string {
  if (s.level === "trung bình") return "text-event border-event-dim";
  const favorsBuyers = (s.side === "demand") === (s.level === "mạnh");
  return favorsBuyers ? "text-pos border-pos-dim" : "text-neg border-neg-dim";
}

/**
 * Thẻ Giai đoạn: mỗi lúc chỉ hiện một giai đoạn. Trong range là giả thuyết chính kèm dải pha; Markup có dải trạng thái
 * (Early, Established, Extended, Weakening); bằng chứng và giả thuyết khác nằm trong phần gập.
 */
export function StagePhaseCard({ stage: s, phase, confidence, bare = false }: { stage: StageInfo; phase: PhaseInfo; confidence: Confidence; bare?: boolean }) {
  const inRange = s.view === "range";
  const trend = s.view === "trend";
  const markup = trend && s.stage === "Markup";
  const tone = stageTone(s);
  const showMarket = !markup && (s.market.state || s.market.structure);
  const showResolved = s.last_resolved && !(s.evidence && s.range_id == null);
  return (
    <Card labelledBy="stage-h" className={cx("@container", bare && "border-0 bg-transparent p-0 sm:p-0")}>
      <div className="flex items-center justify-between gap-3">
        <Eyebrow id="stage-h">Giai đoạn</Eyebrow>
        {s.strength && <span className={cx(PILL, strengthStyle(s.strength))}>{s.strength.headline}</span>}
        {s.evidence && (
          <span className={cx(PILL, CONFIDENCE_STYLE[s.evidence.level])}>
            Bằng chứng {s.evidence.level} · {s.evidence.met}/{s.evidence.total}
          </span>
        )}
      </div>
      <div className="flex flex-col items-start gap-1.5">
        <p className={cx("m-0 inline-flex max-w-full items-center gap-2 rounded-lg border px-3 py-1 leading-tight font-bold tracking-tight", tone.badge, inRange ? "text-lg" : "text-xl sm:text-[22px]")}>
          <span aria-hidden="true" className={cx("size-2 flex-none rounded-full", tone.bar)} />
          {s.title}
        </p>
        {!inRange && (
          <p className="m-0 font-mono text-xs text-muted">
            {s.structure_type}
            {s.since ? ` · từ ${fmtDate(s.since)}` : ""}
          </p>
        )}
      </div>
      {markup && s.trend_steps.length > 0 && <Steps steps={s.trend_steps} label="Trạng thái Markup" passed={false} />}
      {trend && !markup && s.trend_state && <p className="m-0 text-[13px] text-muted">{s.trend_state}</p>}
      {inRange && <RangeBody stage={s} phase={phase} confidence={confidence} tone={tone} />}
      {trend && s.strength && <TrendBody strength={s.strength} />}
      {!inRange && <p className="m-0 text-[13px] text-muted">{s.reason}.</p>}
      {trend && s.trend_conditions.length > 0 && <TrendConditions stage={s} tone={tone} />}
      {/* Khi Markup, tiêu đề và dải trạng thái đã nói đủ nên không lặp lại Market State */}
      {(showMarket || showResolved) && (
        <div className="flex flex-wrap gap-1.5">
          {showMarket && (
            <span className={CHIP} title="Market State tách khỏi Market Structure">
              <span className="text-muted">Market State</span> {s.market.state ?? "chưa xác định"}
            </span>
          )}
          {showMarket && s.market.structure && (
            <span className={CHIP}>
              <span className="text-muted">Cấu trúc</span> {s.market.structure}
            </span>
          )}
          {s.last_resolved && showResolved && (
            <span className={CHIP} title={`Range gần nhất: TR#${s.last_resolved.range_id} là ${s.last_resolved.label} (${fmtDate(s.last_resolved.date)})`}>
              <span className="text-muted">Range gần nhất</span> TR#{s.last_resolved.range_id} · {s.last_resolved.label}
            </span>
          )}
        </div>
      )}
      {trend && <p className="m-0 text-xs text-faint">Mô tả hiện trạng theo quy tắc, chưa kiểm định bằng backtest.</p>}
    </Card>
  );
}
