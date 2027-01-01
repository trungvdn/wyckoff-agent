"use client";

// Hộp Phân tích Wyckoff AI (mockup Wyckoff Pro V4): ba phần Nhận định, Bằng chứng, Tín hiệu cần theo dõi do server viết theo quy tắc
// (`pro.topics`, `pro.factors`, `pro.scenarios`); chỉ câu Nhận định dùng diễn giải của LLM khi có. Câu hỏi gõ vào đi qua Hỏi Agent. Nhãn cạnh
// tiêu đề cho biết phần đang đọc do AI viết hay theo quy tắc.
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useExplanation } from "@/components/dashboard/ExplanationContext";
import { cx } from "@/components/ui/Card";
import { ASK_HISTORY_TURNS } from "@/lib/askHistory";
import { fmtDate, fmtInt, fmtPct2, fmtPrice, fmtRatio, fmtShares } from "@/lib/format";
import type { Analysis, ProScenario } from "@/lib/types";
import { dayTone } from "@/lib/dayTone";
import { weekOpen } from "@/lib/wyckoffPro";
import { CheckList } from "./CheckList";
import { clickedBackdrop, CloseButton, useSeenArea } from "./ProDialog";
import { ProIcon } from "./ProIcon";
import css from "./Pro.module.css";
import { useAsk } from "./useAsk";

const THREAD = "thread";

export function AiDialog({ data: d, exchange, open, onClose, onDraw, onFrames }: {
  data: Analysis; exchange: string | null; open: boolean; onClose: () => void; onDraw: (id: ProScenario["id"]) => void; onFrames: () => void;
}) {
  const p = d.pro;
  const ref = useRef<HTMLDialogElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const id = useId();
  useSeenArea(ref, open);
  const { state, reload } = useExplanation();
  const chat = useAsk(d.symbol, d.timeframe, open);
  const [topic, setTopic] = useState<string>("phase");
  const [question, setQuestion] = useState("");

  useEffect(() => {
    const el = ref.current;
    if (open && el && !el.open) el.showModal();
    else if (!open && el?.open) el.close();
  }, [open]);
  useEffect(() => {
    if (topic === THREAD) logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
    else logRef.current?.scrollTo({ top: 0 });
  }, [topic, chat.msgs]);

  const ai = state.status === "ok" && state.data.source !== "template" ? state.data : null;
  const shown = topic === THREAD && !chat.msgs.length ? "phase" : topic;
  const t = p.topics.find((x) => x.key === shown);
  const tabs = [...p.topics.map((x) => ({ key: x.key as string, label: x.label })), ...(chat.msgs.length ? [{ key: THREAD, label: "Hỏi đáp" }] : [])];
  const written = shown === "phase" && ai;
  const last = p.events[0];
  const reply = chat.msgs.findLast((x) => x.role === "agent");
  const byRule = shown === THREAD ? reply?.role === "agent" && reply.template : !written;
  const unanswered = shown === THREAD && (reply?.role !== "agent" || reply.error || reply.pending);       // chưa có câu trả lời: không ghi ai viết

  function submit(e: FormEvent) {
    e.preventDefault();
    const q = question.trim();
    if (!q || chat.asking || chat.blocked) return;
    setQuestion("");
    setTopic(THREAD);
    void chat.send(q);
  }

  return (
    <dialog ref={ref} aria-labelledby={`${id}-h`} onClose={onClose} onClick={(e) => { if (clickedBackdrop(e)) onClose(); }} className={cx(css.dialog, css.ai, css.tall)}>
      <div className={css.aiHead}>
        <span className={css.mark}><ProIcon name="spark" size={24} /></span>
        <div className="min-w-0">
          <h2 id={`${id}-h`}>Phân tích Wyckoff AI</h2>
          <span className={css.small}>{[d.symbol, exchange, d.timeframe, fmtDate(d.as_of)].filter(Boolean).join(" · ")}</span>
        </div>
        {!unanswered && <span className={cx(css.badge, css.climax, css.push)} title={byRule ? "Câu chữ viết theo mẫu từ số liệu, không qua AI" : "AI diễn giải từ số liệu đã tính, con số đã được kiểm tra"}>{byRule ? "Theo quy tắc" : "AI"}</span>}
        <span className={unanswered ? css.push : undefined}><CloseButton /></span>
      </div>
      <div ref={logRef} className={css.aiContent}>
        <div role="tablist" aria-label="Chủ đề" className={css.topics}>
          {tabs.map((x) => <button key={x.key} type="button" role="tab" id={`${id}-${x.key}`} aria-selected={shown === x.key} aria-controls={`${id}-p`} onClick={() => setTopic(x.key)}>{x.label}</button>)}
        </div>
        <div role="tabpanel" id={`${id}-p`} aria-labelledby={`${id}-${shown}`}>
          {t ? (
            <>
              <div className={css.between}>
                <span className={css.eyebrow}>{d.symbol} / {p.phase_title.toUpperCase()}</span>
                <span className={css.small}>Đơn vị giá · nghìn đồng</span>
              </div>
              <h3>{t.title}</h3>
              {shown !== "scenario" && <p>{written ? written.summary : t.text}</p>}
              {/* Chỗ của dòng trạng thái giữ sẵn nên phần dưới không nhảy khi AI viết xong */}
              {shown === "phase" && (
                <p role="status" className={cx(css.small, css.aiState)}>
                  {state.status === "loading" ? "AI đang viết nhận định, trong lúc chờ là bản theo quy tắc." : state.status === "error"
                    ? <>Chưa lấy được nhận định của AI, đang hiện bản theo quy tắc. <button type="button" onClick={reload} className={css.link}>Thử lại</button></>
                    : written ? "AI diễn giải từ số liệu đã tính sẵn; điểm và mốc giá vẫn theo quy tắc." : "AI chưa sẵn sàng, đang hiện bản theo quy tắc."}
                </p>
              )}
              {shown === "phase" && <div className={css.grid3}>
                <div className={css.mini}><span className={css.small}>Đóng cửa</span><strong className={dayTone(p.quote.change, p.quote.state)}>{fmtPrice(p.quote.price)}</strong><span className={css.small}><span className={dayTone(p.quote.pct, p.quote.state)}>{fmtPct2(p.quote.pct)}</span> so với {p.unit} trước</span></div>
                <div className={css.mini}><span className={css.small}>Vùng giao dịch</span><strong>{p.range ? `${fmtPrice(p.range.support)} – ${fmtPrice(p.range.resistance)}` : "—"}</strong><span className={css.small}>{p.place_label}</span></div>
                <div className={css.mini}><span className={css.small}>Khối lượng / {p.avg_label}</span><strong className={css.gold}>{weekOpen(d) ? "Chờ hết tuần" : p.quote.vol_ratio == null ? "—" : `${fmtRatio(p.quote.vol_ratio)}×`}</strong><span className={css.small}>{fmtShares(p.quote.volume)}</span></div>
              </div>}
              {shown === "volume" && (
                <ul aria-label="Tín hiệu của điểm hỗ trợ" className={cx(css.criteria, "mt-3")}>
                  {p.factors.map((f) => (
                    <li key={f.key} className={css.between}>
                      <span><b>{f.label}</b> <small>{f.value}</small></span>
                      <strong className={f.down > 0 ? "text-neg" : f.down < 0 ? "text-pos" : "text-muted"}>{f.down ? `+${fmtInt(Math.abs(f.down))} cho hướng ${f.down > 0 ? "giảm" : "tăng"}` : "Trung tính"}</strong>
                    </li>
                  ))}
                </ul>
              )}
              {shown === "scenario" && (
                <div className={css.rulePair}>
                  {p.scenarios.map((s) => (
                    <div key={s.id} className={css.mini}>
                      <b className={s.id === "up" ? "text-pos" : "text-neg"}><ProIcon name={s.id} size={16} />{s.title}</b>
                      <span className={css.small}>{s.rank} · Điểm hỗ trợ {fmtInt(s.score)}/100</span>
                      {s.checks ? <CheckList items={s.checks} /> : <p>{s.confirm}</p>}
                    </div>
                  ))}
                </div>
              )}
              {shown === "scenario" && <p className={css.small}>Hai kịch bản mô tả điều kiện. Điểm hỗ trợ theo quy tắc, không phải xác suất.</p>}
              {shown !== "scenario" && last && (
                <div className={css.evidence}>
                  <ProIcon name="flag" className={cx(css.gold, "mt-0.5 flex-none")} />
                  <span><b className={css.gold}>{last.label} · {fmtDate(last.date)}</b> {last.name} tại {fmtPrice(last.price)}{last.note ? ` (${last.note.toLowerCase()})` : ""}.</span>
                </div>
              )}
              <div className={css.aiLinks}>
                {p.scenarios.map((s) => (
                  <button key={s.id} type="button" onClick={() => onDraw(s.id)} className={cx(css.outline, s.id === "up" ? "text-pos" : "text-neg")}>
                    <ProIcon name={s.id} />Vẽ {s.label === "Phục hồi" ? "" : "hướng "}{s.label.toLowerCase()}
                  </button>
                ))}
                <button type="button" onClick={onFrames} className={cx(css.link, css.push)}><ProIcon name="layers" />Đối chiếu đa khung</button>
              </div>
            </>
          ) : (
            <div className={css.thread} aria-live="polite" aria-relevant="additions text">
              {chat.msgs.map((m, i) => m.role === "user" ? <div key={m.id} className={css.userq}>{m.text}</div> : (
                <div key={m.id} aria-busy={m.pending || undefined} className={css.answer}>
                  {m.symbols && m.symbols.length > 1 && <span className={css.small}>Dữ liệu: {m.symbols.join(", ")}</span>}
                  <p className={m.error ? "text-neg" : m.pending ? "text-muted" : undefined}>{m.text}</p>
                  {m.sub && <p className={css.small}>{m.sub}</p>}
                  {m.error && i === chat.msgs.length - 1 && !chat.blocked && <button type="button" onClick={() => void chat.send(chat.msgs[i - 1].text)} className={css.link}>Hỏi lại</button>}
                </div>
              ))}
              <button type="button" onClick={() => { chat.clear(); setTopic("phase"); }} disabled={chat.asking} className={cx(css.link, "self-start")}>Cuộc hỏi mới</button>
            </div>
          )}
        </div>
      </div>
      <div className={css.aiFoot}>
        <form onSubmit={submit} autoComplete="off" className={css.inputwrap}>
          <input value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={240} aria-label={`Hỏi về ${d.symbol}`} placeholder="Hỏi về pha, khối lượng…" />
          <button type="submit" disabled={chat.asking || !!chat.blocked || !question.trim()} className={css.primary}>Gửi <span aria-hidden="true">↑</span></button>
        </form>
        <span role="status" className={cx(css.small, chat.blocked && "text-neg")}>
          {chat.blocked ?? [chat.quota, `Nhớ ${ASK_HISTORY_TURNS} lượt gần nhất`, "Không phải khuyến nghị đầu tư"].filter(Boolean).join(" · ")}
        </span>
      </div>
    </dialog>
  );
}
