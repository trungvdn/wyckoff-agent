"use client";

// Cột phải: bốn tab Tổng quan, 3 quy luật, Mức giá, Sự kiện (mockup Wyckoff Pro V4), tab Mẫu hình (LTSR, docs/ltsr.md) và tab Ghi chú (#113). Số, điểm hỗ trợ và câu theo quy tắc lấy từ `pro`,
// `diagnosis.laws`, `momentum` do server tính; phần AI chỉ ở hộp Hỏi Wyckoff AI.
import { useId, type CSSProperties, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtDateShort, fmtDec1, fmtInt, fmtPct2, fmtPctInt, fmtPrice } from "@/lib/format";
import type { Analysis, LawTone, LtsrPattern, Momentum, ProEvent, ProScenario } from "@/lib/types";
import { signTone } from "@/lib/dayTone";
import { PHASES, phaseColor } from "@/lib/wyckoffPro";
import { CheckList } from "./CheckList";
import { PatternPanel } from "./PatternPanel";
import { ProIcon } from "./ProIcon";
import css from "./Pro.module.css";

const TABS = ["Tổng quan", "3 quy luật", "Mức giá", "Sự kiện", "Mẫu hình", "Ghi chú"];
const EVENTS_TAB = 3;
export const PATTERN_TAB = 4;
const NOTES_TAB = 5;
const OVERVIEW_EVENTS = 2;
const LAW_NAMES = { supply_demand: "Cung và cầu", cause_effect: "Nguyên nhân và kết quả", effort_result: "Nỗ lực và kết quả" };
const LAW_TONE: Record<LawTone, string> = { ok: "text-pos", warn: "text-pro", bad: "text-neg" };
const EVENT_TEXT = { climax: "text-pro", neutral: "text-pro-blue", demand: "text-pos", supply: "text-neg" };

export function AnalysisPanel({ data: d, price, notes, tab, onTab: setTab, pattern, onPattern, onAsk, onPlan, onGlossary, onEvent, onBasis }: {
  data: Analysis;
  price: number;
  /** Nội dung tab Ghi chú */
  notes: ReactNode;
  tab: number;
  onTab: (i: number) => void;
  /** Mẫu hình LTSR đang vẽ trên biểu đồ */
  pattern: LtsrPattern | null;
  onPattern: (id: string) => void;
  onAsk: () => void;
  /** Mở hộp Kế hoạch của bạn */
  onPlan: () => void;
  onGlossary: () => void;
  onEvent: (date: string) => void;
  /** Mở hộp Đánh giá kịch bản */
  onBasis: (id: ProScenario["id"]) => void;
}) {
  const id = useId();
  const p = d.pro;
  const go = (i: number) => {
    setTab(i);
    document.getElementById(`${id}-t${i}`)?.focus();
  };
  return (
    <aside aria-label="Phân tích Wyckoff" className={css.panel}>
      <div role="tablist" aria-label="Phân tích Wyckoff" className={css.tabs}>
        {TABS.map((t, i) => (
          <button key={t} type="button" role="tab" id={`${id}-t${i}`} data-notes={i === NOTES_TAB || undefined} aria-label={t} title={i === NOTES_TAB ? t : undefined} aria-selected={tab === i} aria-controls={`${id}-p`} tabIndex={tab === i ? 0 : -1} onClick={() => setTab(i)}
            onKeyDown={(e) => {
              const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
              if (step) go((i + step + TABS.length) % TABS.length);
            }}>
            {i === 0 && <ProIcon name="spark" />}{i === NOTES_TAB ? <><ProIcon name="note" /><span>{t}</span></> : t}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-p`} aria-labelledby={`${id}-t${tab}`} tabIndex={0} className={css.body}>
        {tab === 0 && <Overview d={d} onAsk={onAsk} onEvent={onEvent} onAllEvents={() => go(EVENTS_TAB)} onBasis={onBasis} />}
        {tab === 1 && d.diagnosis.laws.map((law, i) => {
          const body = <><h3>{i + 1}. {LAW_NAMES[law.key]}</h3><b className={LAW_TONE[law.tone]}>{law.verdict}</b><p>{law.detail}</p></>;
          return i ? <section key={law.key}>{body}</section> : <div key={law.key}>{body}</div>;
        })}
        {tab === 1 && <MomentumSection m={d.momentum} />}
        {tab === 2 && (
          <>
            <h3>Khoảng cách từ giá {fmtPrice(p.quote.price)}</h3>
            {p.levels.map((l) => (
              <div key={l.label} className={css.level}><span>{l.label}</span><b>{fmtPrice(l.price)}</b><span className={signTone(l.pct)}>{fmtPct2(l.pct)}</span></div>
            ))}
            {price !== p.quote.price && <p className={css.small}>Tính theo giá đóng cửa phiên {fmtDate(p.quote.date)}, không theo giá đang khớp.</p>}
            <section>Đơn vị giá · nghìn đồng/cổ phiếu</section>
          </>
        )}
        {tab === EVENTS_TAB && (
          <>
            <div className={css.between}>
              <h3>Bản đồ sự kiện</h3>
              <button type="button" onClick={onGlossary} className={css.link}>Thuật ngữ</button>
            </div>
            <p className={cx(css.small, "mb-2!")}>Chọn sự kiện để định vị trên biểu đồ.</p>
            <EventList items={p.events} onEvent={onEvent} full />
          </>
        )}
        {tab === PATTERN_TAB && <PatternPanel data={d} shown={pattern} onShow={onPattern} onEvent={onEvent} />}
        {tab === NOTES_TAB && notes}
      </div>
      <div className={css.bottom}>
        <button type="button" aria-haspopup="dialog" onClick={onAsk} className={cx(css.outline, css.ask)}><ProIcon name="spark" />Hỏi Wyckoff AI</button>
        <button type="button" aria-haspopup="dialog" onClick={onPlan} aria-label="Kế hoạch của bạn" className={css.outline}><ProIcon name="flag" />Kế hoạch</button>
      </div>
    </aside>
  );
}

/** RSI, MACD ở nến đã đóng cuối cùng (wyckoff/momentum.py): để đối chiếu với ba quy luật, không tính vào pha hay điểm hỗ trợ. */
function MomentumSection({ m }: { m: Momentum | null }) {
  const rsi = m?.rsi.at(-1) ?? null;
  return (
    <section>
      <div className={css.between}><h3>Động lượng</h3><span className={css.small}>Chỉ để đối chiếu</span></div>
      {!m ? <p>Chưa tính được RSI, MACD của mã này. Bấm nút Phân tích lại ở biểu đồ để thử lại.</p> : (
        <>
          <div className={css.momentum}><span>RSI<small>{m.rsi_period} {m.unit}</small></span><b>{fmtDec1(rsi)}</b></div>
          {rsi !== null && (
            <div aria-hidden="true" className={css.rsiScale}>
              <span className={css.rsiBand} style={{ left: `${m.rsi_levels[0]}%`, right: `${100 - m.rsi_levels[1]}%` }} />
              <span className={css.rsiMark} style={{ left: `${rsi}%` }} />
              {m.rsi_levels.map((x) => <small key={x} style={{ left: `${x}%` }}>{x}</small>)}
            </div>
          )}
          <p>{m.rsi_text}</p>
          <div className={css.momentum}><span>MACD<small>{m.macd_periods.join(", ")} · % giá</small></span><b>{fmtPct2(m.macd.at(-1))}</b></div>
          <p>{m.macd_text}</p>
          <p className={cx(css.small, "mt-3.5!")}>Không tính vào pha, sự kiện hay điểm hỗ trợ.</p>
        </>
      )}
    </section>
  );
}

function EventList({ items, onEvent, full }: { items: ProEvent[]; onEvent: (date: string) => void; full?: boolean }) {
  if (!items.length) return <p className={css.small}>Chưa có sự kiện nào của cấu trúc hiện tại.</p>;
  return (
    <ul className={css.events}>
      {items.map((e) => (
        <li key={`${e.kind}-${e.date}`}>
          <button type="button" onClick={() => onEvent(e.date)} title={`Tô sáng phiên ${fmtDate(e.date)} trên biểu đồ`} data-full={full || undefined} className={css.event}>
            <span className={cx(css.badge, css[e.tone])}>{e.label}</span>
            <span className="min-w-0"><strong title={e.name}>{e.name}</strong><small>{full ? `${fmtDate(e.date)}${e.note ? ` · ${e.note}` : ""}` : fmtDateShort(e.date)}</small></span>
            <span className={cx(css.eventPrice, full && EVENT_TEXT[e.tone])}>{fmtPrice(e.price)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

const side = (down: number) => (down > 0 ? "Nghiêng về giảm" : down < 0 ? "Nghiêng về tăng" : "Trung tính");

function Overview({ d, onAsk, onEvent, onAllEvents, onBasis }: {
  d: Analysis; onAsk: () => void; onEvent: (date: string) => void; onAllEvents: () => void; onBasis: (id: ProScenario["id"]) => void;
}) {
  const p = d.pro;
  const { lead } = p;
  const tone = lead.id === "down" ? "text-neg" : lead.id === "up" ? "text-pos" : "text-ref";
  const flat = p.down_share === null || p.up_share === null ? 0 : Math.max(100 - p.down_share - p.up_share, 0);
  // Điều kiện còn thiếu: của kịch bản ưu tiên; hai hướng bằng điểm thì mốc giá của cả hai
  const waiting = lead.id ? p.scenarios.find((s) => s.id === lead.id)?.checks : p.scenarios.flatMap((s) => s.checks?.slice(0, 1) ?? []);
  return (
    <>
      <div className={css.structure}>
        <div className="min-w-0">
          <span className={css.eyebrow}>CẤU TRÚC WYCKOFF</span>
          <h2>{p.stage}</h2>
          <span className={css.trendLine}>
            <span className={cx(css.trend, tone)}>{lead.id && <ProIcon name={lead.id} size={16} />}{lead.trend}</span>
            <span className={css.small}>{p.phase_title}</span>
          </span>
        </div>
        <div className={css.gauge} title={lead.id ? "Điểm hỗ trợ theo quy tắc của kịch bản ưu tiên, không phải xác suất" : "Hai hướng bằng điểm hỗ trợ"}>
          <div className={cx(css.ring, tone)}>
            <svg viewBox="0 0 90 90" aria-hidden="true"><circle cx="45" cy="45" r="39" /><circle cx="45" cy="45" r="39" pathLength={100} strokeDasharray={`${lead.score} 100`} /></svg>
            <span><strong>{fmtInt(lead.score)}</strong><small>/ 100</small></span>
          </div>
          <span className={css.small}>Điểm hỗ trợ</span>
        </div>
      </div>
      <ol aria-label="Năm pha Wyckoff" className={css.stage}>
        {PHASES.map((x) => (
          <li key={x} aria-current={p.phase === x ? "step" : undefined} style={{ "--phase": `var(--color-${phaseColor(d, x, d.bars.length - 1)})` } as CSSProperties}>{p.phase === x ? `Pha ${x}` : x}</li>
        ))}
      </ol>
      <div className={css.aiCard}>
        <div className={css.between}><b><ProIcon name="spark" />{lead.title}</b><span className={css.small}>Theo quy tắc</span></div>
        {waiting?.length ? (
          <>
            <p>{lead.opening}</p>
            <span className={css.waitTitle}>{lead.id ? "Điều kiện còn thiếu" : "Chờ giá qua một trong hai mốc"}</span>
            <CheckList items={waiting} />
          </>
        ) : <p>{lead.text}</p>}
        <button type="button" aria-haspopup="dialog" onClick={() => onBasis(lead.id ?? "down")} className={css.link}>Điểm hỗ trợ {fmtInt(lead.score)}/100 · Xem căn cứ <span aria-hidden="true">→</span></button>
      </div>
      <section>
        <div className={css.between}><h3>Cán cân cung cầu</h3><span className={css.small}>{p.down_window} {p.unit}{flat > 1 ? ` · đứng giá ${fmtPctInt(flat)}` : ""}</span></div>
        {p.down_share === null ? <p className={css.small}>Chưa đủ dữ liệu khối lượng, coi như trung tính.</p> : (
          <>
            <div className={css.balance} aria-hidden="true">
              <div className="bg-neg" style={{ flexGrow: p.down_share }} />
              {flat > 0 && <div className="bg-line-strong" style={{ flexGrow: flat }} />}
              <div className="bg-pos" style={{ flexGrow: p.up_share ?? 0 }} />
            </div>
            <div className={cx(css.between, css.minor)}><span>Nến giảm <b className="ml-1.5 text-neg">{fmtPctInt(p.down_share)}</b></span><span><b className="mr-1.5 text-pos">{fmtPctInt(p.up_share)}</b> Nến tăng</span></div>
          </>
        )}
        {p.down_share !== null && <span className={css.small}>{p.down_share === p.up_share ? "Hai bên ngang nhau. " : ""}Chia theo màu nến, không phải mua bán chủ động.</span>}
      </section>
      <section>
        <div className={css.between}><h3>Dữ liệu đối chiếu</h3><button type="button" aria-haspopup="dialog" onClick={onAsk} className={css.link}>Hỏi AI <span aria-hidden="true">↗</span></button></div>
        {p.factors.filter((f) => f.key !== "share").map((f) => (
          <div key={f.key} className={css.evid} title={`${f.value}. ${side(f.down)}`}>
            <span aria-hidden="true" className={cx(css.lean, f.down > 0 ? "text-neg" : f.down < 0 ? "text-pos" : "text-muted")}>{f.down > 0 ? "▼" : f.down < 0 ? "▲" : "–"}</span>
            {f.label}<span className="sr-only">, {side(f.down).toLowerCase()}</span><b>{f.brief}</b>
          </div>
        ))}
      </section>
      <section>
        <div className={css.between}>
          <h3>Bản đồ sự kiện</h3>
          {p.events.length > OVERVIEW_EVENTS && <button type="button" onClick={onAllEvents} className={css.link}>Tất cả <span aria-hidden="true">→</span></button>}
        </div>
        <EventList items={p.events.slice(0, OVERVIEW_EVENTS)} onEvent={onEvent} />
      </section>
    </>
  );
}
