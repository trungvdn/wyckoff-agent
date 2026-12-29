"use client";

// Hỏi đáp với agent ở hộp Phân tích Wyckoff AI (`POST /api/ask`, #8): lịch sử theo mã và khung trong sessionStorage của tab, hạn
// mức theo gói. Câu trả lời đã được server kiểm tra số liệu; bản theo mẫu có ghi chú riêng.
import { useEffect, useRef, useState } from "react";
import { ApiError, ask, getAskQuota } from "@/lib/api";
import { loadAskHistory, saveAskHistory, toTurns, type StoredMsg } from "@/lib/askHistory";
import { fmtDate, fmtInt } from "@/lib/format";
import type { AskQuota, Timeframe } from "@/lib/types";

export type Msg =
  | { id: number; role: "user"; text: string }
  | { id: number; role: "agent"; text: string; sub?: string; symbols?: string[]; template?: boolean; error?: boolean; pending?: boolean };

const TEMPLATE_SUB = "Trả lời theo mẫu: AI chưa sẵn sàng hoặc câu trả lời không qua kiểm tra số liệu.";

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

/** Hết lượt theo ngày hoặc theo tháng thì trả câu báo (kèm ngày đặt lại); còn lượt thì null. */
function blockedBy(q: AskQuota | null): string | null {
  if (!q || q.unlimited) return null;
  if (q.month.remaining === 0) return `Đã hết ${fmtInt(q.month.limit)} lượt hỏi tháng này. Đặt lại lúc 00:00 ngày ${fmtDate(q.month.resets)}.`;
  if (q.day.remaining === 0) return `Đã hết ${fmtInt(q.day.limit)} lượt hỏi hôm nay. Đặt lại lúc 00:00 ngày ${fmtDate(q.day.resets)}.`;
  return null;
}

/** "Còn 42/50 lượt hỏi hôm nay"; thêm số còn lại trong tháng khi nó ít hơn. */
function quotaText(q: AskQuota | null): string | null {
  if (!q || q.unlimited || q.day.remaining == null || q.day.limit == null) return null;
  const month = q.month.remaining != null && q.month.remaining < q.day.remaining ? `, còn ${fmtInt(q.month.remaining)} lượt trong tháng` : "";
  return `Còn ${fmtInt(q.day.remaining)}/${fmtInt(q.day.limit)} lượt hỏi hôm nay${month}`;
}

/** Gắn với một mã, một khung: component dùng hook này đặt `key` theo mã và khung. `active`: hộp đang mở. */
export function useAsk(symbol: string, tf: Timeframe, active: boolean) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [asking, setAsking] = useState(false);
  const [quota, setQuota] = useState<AskQuota | null>(null);
  const nextId = useRef(0);

  useEffect(() => {
    // Đọc sau khi gắn vào trang để HTML server và client khớp nhau
    const restored = loadAskHistory(symbol, tf).map((m): Msg => ({ ...m, id: nextId.current++ }));
    setMsgs(restored);
  }, [symbol, tf]);
  useEffect(() => {
    if (!active) return;
    const ctrl = new AbortController();
    getAskQuota(ctrl.signal).then(setQuota, () => {}); // không lấy được thì vẫn cho hỏi; máy chủ vẫn kiểm hạn mức
    return () => ctrl.abort();
  }, [active]);

  function update(fn: (m: Msg[]) => Msg[]) {
    setMsgs((m) => {
      const next = fn(m);
      saveAskHistory(symbol, tf, stored(next));
      return next;
    });
  }

  const blocked = blockedBy(quota);
  async function send(question: string): Promise<void> {
    if (!question || asking || blocked) return;
    setAsking(true);
    const uid = nextId.current++, aid = nextId.current++;
    const history = toTurns(stored(msgs));
    update((m) => [...m, { id: uid, role: "user", text: question }, { id: aid, role: "agent", text: "Đang trả lời…", pending: true }]);
    let reply: Msg;
    try {
      const r = await ask(symbol, tf, question, history);
      setQuota(r.quota);
      const notes = [
        r.source === "template" ? TEMPLATE_SUB : null,
        r.dropped_symbols.length ? `Chỉ so sánh tối đa ${fmtInt(r.max_symbols)} mã mỗi câu hỏi: chưa dùng ${r.dropped_symbols.join(", ")}.` : null,
      ].filter(Boolean);
      reply = { id: aid, role: "agent", text: r.answer, symbols: r.symbols, template: r.source === "template", sub: notes.join(" ") || undefined };
    } catch (err) {
      reply = { id: aid, role: "agent", text: `Không trả lời được: ${(err as Error).message}`, error: true };
      if (err instanceof ApiError && err.code === "ask_quota_exceeded") getAskQuota().then(setQuota, () => {});
    }
    update((m) => m.map((x) => (x.id === aid ? reply : x)));
    setAsking(false);
  }

  return { msgs, asking, blocked, quota: quotaText(quota), send, clear: () => update(() => []) };
}
