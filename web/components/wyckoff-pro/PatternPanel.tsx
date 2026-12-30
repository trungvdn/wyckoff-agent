"use client";

// Tab Mẫu hình của cột Phân tích: LTSR, mẫu hình nghiên cứu của Paper2Pro (docs/ltsr.md). Trạng thái, điểm, câu nhận xét do server soạn từ số
// liệu của mã; giao diện chỉ hiện. Điểm chất lượng không phải xác suất nên luôn đứng cạnh câu ghi rõ điều đó.
import Link from "next/link";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtInt, fmtNum2, fmtPrice } from "@/lib/format";
import { symbolHref } from "@/lib/market";
import type { Analysis, LtsrCurrent, LtsrPattern, LtsrState } from "@/lib/types";
import { PATTERN_COLOR, PATTERN_LEGEND } from "@/lib/wyckoffPro";
import css from "./Pro.module.css";

const CHECK = { met: ["✓", "Đã đạt", "text-pos"], pending: ["○", "Chưa đạt", "text-pro"], skipped: ["–", "Không có ở mẫu hình này", "text-muted"], failed: ["✕", "Không đạt", "text-neg"] } as const;
const STATE_TONE: Partial<Record<LtsrState, string>> = { CONFIRMED: "text-pos!", FAILED: "text-neg!", EXPIRED: "text-muted!" };

export function PatternPanel({ data: d, shown, onShow, onEvent }: {
  data: Analysis;
  /** Mẫu hình đang vẽ trên biểu đồ */
  shown: LtsrPattern | null;
  onShow: (id: string) => void;
  onEvent: (date: string) => void;
}) {
  const x = d.ltsr;
  if (!x) {
    return d.timeframe === "1D"
      ? <p className={css.small}>Chưa tính được mẫu hình LTSR của {d.symbol}. Bấm Phân tích lại trên biểu đồ để thử lại.</p>
      : <p className={css.small}>Mẫu hình LTSR chỉ xét ở khung ngày. <Link href={symbolHref(d.symbol)} className={css.link}>Mở khung 1D</Link></p>;
  }
  const p = x.current;
  const old = shown && shown.id !== p?.id ? shown : null;
  const oldDate = old?.events.find((e) => e.mark)?.date;
  const drawable = p?.events.some((e) => e.mark) ? [p, ...x.past] : x.past;
  return (
    <>
      <span className={css.eyebrow}>{x.short} · NGHIÊN CỨU</span>
      <h3>{x.name}</h3>
      {!x.locked && (
        <dl aria-label="Ký hiệu trên biểu đồ" className={css.legendMarks}>
          {PATTERN_LEGEND.map((m) => (
            <div key={m.mark}>
              <dt className={css.badge} style={{ color: `var(--color-${PATTERN_COLOR[m.mark]})` }}>{m.mark}</dt>
              <dd><b>{m.name}.</b> {m.text}</dd>
            </div>
          ))}
        </dl>
      )}
      {old && oldDate && <p role="status" className={css.pastNote}>Biểu đồ đang vẽ lần {fmtDate(oldDate)} ({old.state_label.toLowerCase()}), không phải mẫu hình hiện tại.</p>}
      {x.locked ? (
        <>
          <p>{x.message}</p>
          <p><Link href="/goi-dang-ky" className={css.link}>Xem các gói</Link></p>
        </>
      ) : !x.data.ok ? <p>{x.data.problem}</p>
        : p ? <Current p={p} onEvent={onEvent} /> : <p>{d.symbol} chưa có mẫu hình LTSR ở phiên {fmtDate(x.as_of)}.</p>}
      {x.data.notes.length > 0 && <section><h3>Chất lượng dữ liệu</h3>{x.data.notes.map((n) => <p key={n}>{n}</p>)}</section>}
      {drawable.length > 0 && (
        <section>
          <h3>Vẽ trên biểu đồ</h3>
          <p className={css.small}>Chọn mẫu hình đang theo dõi hoặc một lần đã xác nhận ở {d.symbol}.</p>
          <ul className={css.events}>
            {drawable.map((q) => {
              const first = q.events.find((e) => e.mark);
              return (
                <li key={q.id}>
                  <button type="button" aria-pressed={shown?.id === q.id} onClick={() => onShow(q.id)} title="Xem trên biểu đồ" data-full className={cx(css.event, css.pastPattern)}>
                    <span className={css.badge}>{fmtInt(q.score)}</span>
                    <span className="min-w-0"><strong className={STATE_TONE[q.state]}>{q.state_label}</strong><small>{q === p ? "Lần hiện tại" : q.cause_label ?? q.confirmation_label}</small></span>
                    <span className={css.small}>{first && fmtDate(first.date)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <section className={css.small}>
        {x.hidden && <p>{x.hidden}</p>}
        {x.history && <p>{x.history}</p>}
        <p>{x.note}</p>
      </section>
    </>
  );
}

function Current({ p, onEvent }: { p: LtsrCurrent; onEvent: (date: string) => void }) {
  const marks = p.events.filter((e) => e.mark);
  return (
    <>
      <div className={css.structure}>
        <div className="min-w-0">
          <h2 className={STATE_TONE[p.state]}>{p.state_label}</h2>
          <span className={css.small}>{p.cause_label ?? p.confirmation_label} · {p.context_label}</span>
        </div>
        <div className={css.gauge} title="Mức khớp với mô tả mẫu hình, không phải xác suất giá tăng">
          <div className={cx(css.ring, "text-pro")}>
            <svg viewBox="0 0 90 90" aria-hidden="true"><circle cx="45" cy="45" r="39" /><circle cx="45" cy="45" r="39" pathLength={100} strokeDasharray={`${p.score} 100`} /></svg>
            <span><strong>{fmtInt(p.score)}</strong><small>/ 100</small></span>
          </div>
          <span className={cx(css.small, "text-center")}>Chất lượng,<br />không phải xác suất</span>
        </div>
      </div>
      <p>{p.comment}</p>
      <ul className={css.checks}>
        {p.checklist.map((c) => {
          const [mark, state, tone] = CHECK[c.status];
          return <li key={c.key}><span aria-hidden="true" title={state} className={cx(css.checkMark, tone)}>{mark}</span><span><span className="sr-only">{state}: </span>{c.label}</span></li>;
        })}
      </ul>
      {(p.next || p.invalidation) && (
        <section>
          {p.next && <><h3>Điều kiện kế tiếp</h3><p>{p.next}</p></>}
          {p.invalidation && <><h3 className={cx(p.next && "mt-3!")}>Điều kiện vô hiệu</h3><p>{p.invalidation}</p></>}
        </section>
      )}
      {marks.length > 0 && (
        <section>
          <h3>Diễn biến</h3>
          <ul className={css.events}>
            {marks.map((e) => (
              <li key={e.id}>
                <button type="button" data-full onClick={() => onEvent(e.date)} title={`Tô sáng phiên ${fmtDate(e.date)} trên biểu đồ`} className={css.event}>
                  <span className={css.badge} style={{ color: `var(--color-${PATTERN_COLOR[e.mark!]})` }}>{e.mark}</span>
                  <span className="min-w-0"><strong>{e.label}</strong><small>{fmtDate(e.date)}{e.detected !== e.date && `, nhận biết ${fmtDate(e.detected)}`}. {e.reason}</small></span>
                  <span className={css.eventPrice}>{fmtPrice(e.close)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {(p.positives.length > 0 || p.risks.length > 0) && (
        <section>
          {p.positives.length > 0 && <><h3>Điểm thuận</h3><ul className={css.points}>{p.positives.map((t) => <li key={t}>{t}</li>)}</ul></>}
          {p.risks.length > 0 && <><h3 className={cx(p.positives.length > 0 && "mt-3!")}>Rủi ro còn lại</h3><ul className={css.points}>{p.risks.map((t) => <li key={t}>{t}</li>)}</ul></>}
        </section>
      )}
      <section>
        <details className={css.tech}>
          <summary>Chi tiết kỹ thuật</summary>
          {p.effort.length > 0 && <><h4>Nỗ lực và kết quả</h4>{p.effort.map((e) => <p key={`${e.step}-${e.date}`}><b>{e.step}</b> {fmtDate(e.date)}: {e.text}</p>)}</>}
          <h4>Số đo</h4>
          {p.metrics.map((m) => <div key={m.label} className={css.evid} title={m.how}>{m.label}<b>{m.value}</b></div>)}
          <h4>Cách chấm điểm</h4>
          {p.score_parts.map((s) => (
            <div key={s.key}>
              <div className={css.evid}>{s.label}<b>{fmtNum2(s.points)}/{fmtInt(s.max)}</b></div>
              {s.reasons.map((r) => <small key={r.text} className={css.reason}><span>{r.text}</span><b className={r.delta > 0 ? "text-pos" : r.delta < 0 ? "text-neg" : "text-muted"}>{r.delta > 0 ? "+" : ""}{fmtNum2(r.delta)}</b></small>)}
            </div>
          ))}
        </details>
      </section>
    </>
  );
}
