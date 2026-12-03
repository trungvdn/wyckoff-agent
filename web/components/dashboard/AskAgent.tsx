"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { ApiError, ask, getAskQuota } from "@/lib/api";
import { ASK_HISTORY_TURNS, loadAskHistory, saveAskHistory, toTurns, type StoredMsg } from "@/lib/askHistory";
import { fmtDate, fmtInt } from "@/lib/format";
import type { AskQuota, Explanation, Timeframe } from "@/lib/types";
import { useExplanation } from "./ExplanationContext";

const MAX_QUESTION = 500;

type Msg =
  | { id: number; role: "user"; text: string }
  | { id: number; role: "agent"; text: string; sub?: string; symbols?: string[]; template?: boolean; error?: boolean; pending?: boolean };

const TEMPLATE_SUB = "Trả lời theo mẫu: LLM chưa sẵn sàng hoặc câu trả lời không qua kiểm tra số liệu.";

/** Tin nhắn đã xong (bỏ tin đang chờ và tin lỗi) để lưu và gửi làm lịch sử. */
function stored(msgs: Msg[]): StoredMsg[] {
  const out: StoredMsg[] = [];
  msgs.forEach((m, i) => {
    if (m.role === "user") {
      const next = msgs[i + 1];
      if (next?.role === "agent" && !next.error && !next.pending) out.push({ role: "user", text: m.text });
    } else if (!m.error && !m.pending) {
      out.push({ role: "agent", text: m.text, sub: m.sub, symbols: m.symbols, template: m.template });
    }
  });
  return out;
}

function sourceText(e: Pick<Explanation, "source" | "model">) {
  return e.source === "llm" || e.source === "cache" ? `Diễn giải bởi ${e.model}` : "Diễn giải theo mẫu (không dùng LLM)";
}

function AgentBubble({ text, sub, symbols, error, pending, template }: { text: string; sub?: string; symbols?: string[]; error?: boolean; pending?: boolean; template?: boolean }) {
  return (
    <div aria-busy={pending || undefined} className={cx("flex flex-col gap-1.5 rounded-[10px] border bg-sunken px-4 py-3 text-[13px] leading-relaxed wrap-anywhere", error ? "border-neg-dim" : "border-line")}>
      <span className={cx("flex items-center gap-2 text-[13px] font-semibold", error ? "text-neg" : "text-fg")}>
        {!error && !pending && (
          <span className={cx("rounded border px-1.5 py-px font-mono text-[11px] font-medium", template ? "border-line-strong text-muted" : "border-ema-slow/50 text-ema-slow")}>{template ? "MẪU" : "AI"}</span>
        )}
        Agent
        {symbols && symbols.length > 1 && <span className="ml-2 font-normal text-muted">Dữ liệu: {symbols.join(" · ")}</span>}
      </span>
      <p className={cx("m-0", pending && "after:content-['…'] motion-safe:after:animate-blink")}>{text}</p>
      {sub && <p className="m-0 text-xs text-muted">{sub}</p>}
    </div>
  );
}

/** Hết lượt theo ngày hoặc theo tháng thì trả câu báo (kèm ngày đặt lại); còn lượt thì null. */
function quotaBlocked(q: AskQuota): string | null {
  if (q.unlimited) return null;
  if (q.month.remaining === 0) return `Đã hết ${fmtInt(q.month.limit)} lượt hỏi tháng này. Đặt lại lúc 00:00 ngày ${fmtDate(q.month.resets)}.`;
  if (q.day.remaining === 0) return `Đã hết ${fmtInt(q.day.limit)} lượt hỏi hôm nay. Đặt lại lúc 00:00 ngày ${fmtDate(q.day.resets)}.`;
  return null;
}

/** "Còn 42/50 lượt hôm nay"; thêm số còn lại trong tháng khi nó ít hơn số còn lại hôm nay. */
function quotaText(q: AskQuota): string | null {
  if (q.unlimited || q.day.remaining == null || q.day.limit == null) return null;
  const month = q.month.remaining != null && q.month.remaining < q.day.remaining ? `, còn ${fmtInt(q.month.remaining)} lượt trong tháng` : "";
  return `Còn ${fmtInt(q.day.remaining)}/${fmtInt(q.day.limit)} lượt hỏi hôm nay${month}`;
}

function UserBubble({ text }: { text: string }) {
  return <div className="max-w-[80%] self-end rounded-[10px] border border-line-strong bg-raised px-3.5 py-2.5 leading-relaxed wrap-anywhere">{text}</div>;
}

/** Hỏi agent bằng ngôn ngữ tự nhiên (tab Hỏi Agent). Câu gợi ý ghép từ báo cáo hiện tại; nút Phân tích lại nằm ở khối
 *  tổng quan đầu trang. Câu trả lời gắn nhãn AI (LLM, đã kiểm tra số liệu) hoặc MẪU để tách khỏi số liệu engine. */
export function AskAgent({ symbol, tf, suggestions = [] }: { symbol: string; tf: Timeframe; suggestions?: string[] }) {
  const { state: ex } = useExplanation();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [quota, setQuota] = useState<AskQuota | null>(null);
  const nextId = useRef(0);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    getAskQuota(ctrl.signal).then(setQuota, () => {}); // không lấy được thì vẫn cho hỏi; máy chủ vẫn kiểm hạn mức
    return () => ctrl.abort();
  }, []);

  // Lịch sử của trang này trong tab (#8): đọc sau khi gắn vào trang để HTML server và client khớp nhau
  useEffect(() => {
    const restored = loadAskHistory(symbol, tf).map((m): Msg => ({ ...m, id: nextId.current++ }));
    setMsgs(restored);
  }, [symbol, tf]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [msgs, ex]);

  function update(fn: (m: Msg[]) => Msg[]) {
    setMsgs((m) => {
      const next = fn(m);
      saveAskHistory(symbol, tf, stored(next));
      return next;
    });
  }

  function onNewConversation() {
    update(() => []);
  }

  async function onAsk(e: FormEvent | null, preset?: string) {
    e?.preventDefault();
    const q = (preset ?? question).trim();
    if (!q || asking || (quota && quotaBlocked(quota))) return;
    setQuestion("");
    setAsking(true);
    const uid = nextId.current++;
    const aid = nextId.current++;
    const history = toTurns(stored(msgs));
    update((m) => [...m, { id: uid, role: "user", text: q }, { id: aid, role: "agent", text: "Agent đang trả lời", pending: true }]);
    let reply: Msg;
    try {
      const r = await ask(symbol, tf, q, history);
      setQuota(r.quota);
      const notes = [
        r.source === "template" ? TEMPLATE_SUB : null,
        r.dropped_symbols.length
          ? `Chỉ so sánh tối đa ${fmtInt(r.max_symbols)} mã mỗi câu hỏi: chưa dùng ${r.dropped_symbols.join(", ")}.`
          : null,
      ].filter(Boolean);
      reply = { id: aid, role: "agent", text: r.answer, symbols: r.symbols, template: r.source === "template", sub: notes.join(" ") || undefined };
    } catch (err) {
      reply = { id: aid, role: "agent", text: `Không trả lời được: ${(err as Error).message}`, error: true };
      if (err instanceof ApiError && err.code === "ask_quota_exceeded") getAskQuota().then(setQuota, () => {});
    }
    update((m) => m.map((x) => (x.id === aid ? reply : x)));
    setAsking(false);
  }

  const blocked = quota ? quotaBlocked(quota) : null;

  return (
    <section aria-labelledby="ask-h" className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id="ask-h" className="m-0 text-[15px] font-semibold">Hỏi Agent về {symbol}</h3>
        {ex.status === "ok" && <span className="text-xs text-muted">{sourceText(ex.data)}</span>}
      </div>
      <p className="m-0 text-xs text-muted">
        Agent chỉ diễn giải số liệu của engine; câu trả lời có con số lạ bị loại và thay bằng bản theo mẫu. Không phải khuyến nghị mua bán.
      </p>

      <div ref={logRef} aria-live="polite" aria-relevant="additions" className="flex max-h-[360px] flex-col gap-2.5 overflow-y-auto">
        {ex.status === "loading" && <AgentBubble text="Agent đang diễn giải" pending />}
        {ex.status === "error" && <AgentBubble text={`Không lấy được diễn giải: ${ex.message}`} error />}
        {ex.status === "ok" && <AgentBubble text={ex.data.summary} template={ex.data.source === "template"} />}
        {msgs.map((m) => (m.role === "user" ? <UserBubble key={m.id} text={m.text} /> : <AgentBubble key={m.id} {...m} />))}
      </div>

      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-1.5" aria-label="Câu hỏi gợi ý">
          {suggestions.map((q) => (
            <button
              key={q}
              type="button"
              disabled={asking || !!blocked}
              onClick={() => onAsk(null, q)}
              className="min-h-8 max-w-full cursor-pointer rounded-full border border-line-strong px-3 py-1 text-left text-xs text-fg-2 transition-colors hover:border-muted hover:text-fg disabled:cursor-not-allowed disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>
      )}

      <form onSubmit={onAsk} autoComplete="off" className="flex flex-wrap gap-2.5 sm:flex-nowrap">
        <label htmlFor="ask-question" className="sr-only">Câu hỏi cho agent</label>
        <input
          id="ask-question"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={MAX_QUESTION}
          placeholder={`Ví dụ: Spring này có đáng tin không? So sánh ${symbol} với HPG?`}
          className="h-11 min-w-0 flex-[1_1_100%] rounded-lg border border-line-strong bg-sunken px-3.5 outline-none transition-colors placeholder:text-faint focus:border-pos sm:flex-1"
        />
        <Button type="submit" variant="ghost" disabled={asking || !!blocked} className="flex-1 sm:flex-none">Gửi</Button>
      </form>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
        <p role="status" className={cx("m-0", blocked ? "text-neg" : "text-muted")}>
          {[quota ? (blocked ?? quotaText(quota)) : null, `Agent nhớ ${ASK_HISTORY_TURNS} lượt gần nhất trong tab này, so sánh tối đa 3 mã mỗi câu hỏi`]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {msgs.length > 0 && (
          <button type="button" onClick={onNewConversation} disabled={asking} className="cursor-pointer text-muted underline-offset-2 hover:text-fg hover:underline disabled:cursor-progress disabled:opacity-60">
            Cuộc hỏi mới
          </button>
        )}
      </div>
    </section>
  );
}
