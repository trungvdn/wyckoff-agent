"use client";

// Tab Luận điểm của bạn (docs/financials.md#luận-điểm-của-bạn): ghi vì sao quan tâm một mã và những điều kiện phải còn đúng.
// Lưu theo tài khoản (`/api/stocks/{mã}/thesis`); có báo cáo mới, server so lại và báo ở chuông khi một điều kiện đổi trạng thái.
// Trạng thái từng dòng lúc đang sửa so ngay ở trình duyệt (số hiện tại do API trả, chỉ so lớn nhỏ); bản đã lưu do server kiểm.
import { Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiError, deleteThesis, getThesis, saveThesis } from "@/lib/api";
import { fmtDate, fmtTimes, fmtWeight } from "@/lib/format";
import type { Thesis, ThesisMetric, ThesisView } from "@/lib/types";

type Row = { id: number; metric: string; op: "gte" | "lte"; raw: string };
type Draft = { note: string; rows: Row[] };
const GOAL_MAX = 10_000;   // khớp `ThesisCondition.value` ở API
let nextId = 1;

/** Đọc mốc người dùng gõ: `17,4` = `17.4`, `1.000,5` và `1.000` là nghìn kiểu Việt Nam, `0.825` là số lẻ; không đọc được thì null. */
function parseGoal(raw: string): number | null {
  const s = raw.trim();
  const plain = /^-?[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(s) ? s.replace(/\./g, "") : s;
  return /^-?\d+([.,]\d+)?$/.test(plain) ? Number(plain.replace(",", ".")) : null;
}

/** Bản chưa lưu theo mã, giữ khi đổi mã hoặc sang trang khác rồi quay lại; mất khi tải lại trang (trình duyệt hỏi trước). */
const drafts = new Map<string, Draft>();

// `raw` giữ nguyên mốc đã lưu, không làm tròn: lưu lại không được đổi số của người dùng
const toDraft = (t: Thesis | null): Draft => ({
  note: t?.note ?? "",
  rows: (t?.conditions ?? []).map((c) => ({ id: nextId++, metric: c.metric, op: c.op, raw: String(c.value).replace(".", ",") })),
});
const signature = (d: Draft) => JSON.stringify([d.note.trim(), d.rows.map((r) => [r.metric, r.op, parseGoal(r.raw) ?? r.raw])]);

/** true: còn đúng; false: không còn đúng; null: thiếu mốc hoặc doanh nghiệp chưa có số. */
function holds(row: Row, metrics: ThesisMetric[]): boolean | null {
  const now = metrics.find((m) => m.key === row.metric)?.value;
  const goal = parseGoal(row.raw);
  if (now == null || goal == null) return null;
  return row.op === "gte" ? now >= goal : now <= goal;
}

type State = { symbol: string; view: ThesisView | null; draft: Draft; error: string | null };

/** Luận điểm và bản đang sửa của một mã, giữ ở trang để đổi tab không mất chữ chưa lưu. */
export function useThesis(symbol: string) {
  const [state, setState] = useState<State>({ symbol, view: null, draft: toDraft(null), error: null });
  const [round, setRound] = useState(0);
  useEffect(() => {
    const ctl = new AbortController();
    getThesis(symbol, ctl.signal)
      .then((view) => setState({ symbol, view, draft: drafts.get(symbol) ?? toDraft(view.thesis), error: null }))
      .catch((e: unknown) => {
        if (!ctl.signal.aborted) setState({ symbol, view: null, draft: toDraft(null), error: e instanceof Error ? e.message : "Không tải được luận điểm." });
      });
    return () => ctl.abort();
  }, [symbol, round]);
  const live: State = state.symbol === symbol ? state : { symbol, view: null, draft: toDraft(null), error: null };
  const dirty = live.view != null && signature(live.draft) !== signature(toDraft(live.view.thesis));
  useEffect(() => {   // đóng, tải lại trang khi còn chữ chưa lưu: trình duyệt hỏi lại
    if (!dirty) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [dirty]);
  return {
    ...live, dirty,
    /** số điều kiện còn đúng / tổng, cho nhãn trên tab; null khi chưa có điều kiện */
    count: live.view && live.draft.rows.length ? { ok: live.draft.rows.filter((r) => holds(r, live.view!.metrics)).length, all: live.draft.rows.length } : null,
    setDraft: (draft: Draft) => {
      if (signature(draft) === signature(toDraft(live.view?.thesis ?? null))) drafts.delete(symbol); else drafts.set(symbol, draft);
      setState((s) => ({ ...s, draft }));
    },
    setThesis: (thesis: Thesis | null) => { drafts.delete(symbol); setState((s) => (s.symbol === symbol && s.view ? { ...s, view: { ...s.view, thesis }, draft: toDraft(thesis) } : s)); },
    retry: () => { setState({ symbol, view: null, draft: toDraft(null), error: null }); setRound((r) => r + 1); },
  };
}

const FIELD = "h-11 w-full min-w-0 rounded-lg border border-line-strong bg-sunken px-2.5 text-base text-fg sm:text-[15px] focus-visible:outline-2 focus-visible:outline-pos";
const SECOND = "inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong px-3.5 text-sm font-medium whitespace-nowrap text-fg hover:border-muted disabled:cursor-not-allowed disabled:opacity-50";

export function ThesisPanel({ t }: { t: ReturnType<typeof useThesis> }) {
  const { symbol, view, draft, error, dirty } = t;
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);
  const [asking, setAsking] = useState(false);
  const [notice, setNotice] = useState<{ bad: boolean; text: string } | null>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const removeButton = useRef<HTMLButtonElement>(null);
  /** Nút vừa bấm biến mất: đưa focus bàn phím về nút còn lại sau khi vẽ xong */
  const refocus = (button: typeof addButton) => requestAnimationFrame(() => button.current?.focus());

  if (error) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3 py-6 text-sm">
        <p className="m-0 text-neg">Không tải được luận điểm: {error}</p>
        <button type="button" onClick={t.retry} className={SECOND}>Thử lại</button>
      </div>
    );
  }
  if (!view) {
    return (
      <div aria-busy="true" aria-label="Đang tải luận điểm" className="grid gap-8 py-6 lg:grid-cols-[4fr_8fr] lg:gap-14">
        <Skeleton className="h-72 rounded-xl" /><Skeleton className="h-72 rounded-xl" />
      </div>
    );
  }

  const change = (d: Partial<Draft>) => { setNotice(null); t.setDraft({ ...draft, ...d }); };
  const edit = (id: number, patch: Partial<Row>) => change({ rows: draft.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
  const add = () => {
    const free = view.metrics.find((m) => !draft.rows.some((r) => r.metric === m.key)) ?? view.metrics[0];
    change({ rows: [...draft.rows, { id: nextId++, metric: free.key, op: free.key === "liabilities_to_equity" ? "lte" : "gte", raw: "" }] });
  };
  const goals = draft.rows.map((r) => parseGoal(r.raw));
  const far = goals.some((g) => g != null && Math.abs(g) > GOAL_MAX);
  const incomplete = far || goals.some((g) => g == null);
  const empty = !draft.note.trim() && draft.rows.length === 0;
  const ok = t.count?.ok ?? 0;

  const run = async (kind: "save" | "remove", action: () => Promise<string>) => {
    setBusy(kind); setNotice(null);
    try {
      setNotice({ bad: false, text: await action() });
    } catch (e: unknown) {
      const known = e instanceof ApiError && [401, 403, 404, 409, 422].includes(e.status);
      setNotice({ bad: true, text: known ? e.message : "Chưa thực hiện được. Kiểm tra kết nối rồi bấm lại." });
    } finally {
      setBusy(null); setAsking(false);
      status.current?.focus();
    }
  };
  const save = () => run("save", async () => {
    t.setThesis(await saveThesis(symbol, { note: draft.note.trim(), conditions: draft.rows.map((r, i) => ({ metric: r.metric, op: r.op, value: goals[i] as number })) }));
    return "Đã lưu luận điểm.";
  });
  const remove = () => run("remove", async () => {
    try { await deleteThesis(symbol); } catch (e: unknown) { if (!(e instanceof ApiError && e.status === 404)) throw e; }   // đã xóa ở tab khác
    t.setThesis(null);
    return "Đã xóa luận điểm.";
  });

  return (
    // khóa ô nhập lúc đang lưu: chữ gõ thêm khi chờ sẽ bị bản server trả về ghi đè
    <fieldset disabled={busy != null} className="m-0 grid min-w-0 gap-8 border-0 p-0 py-6 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-14">
      <div>
        <h2 className="m-0 text-xl font-semibold tracking-tight">Vì sao bạn quan tâm mã này?</h2>
        <p className="mt-1 mb-0 text-sm text-muted">Chỉ bạn đọc được. Không gửi cho AI, không hiện ở bảng xếp hạng.</p>
        <label htmlFor="thesis-note" className="mt-5 mb-1.5 block text-[13px] text-muted">Luận điểm</label>
        <textarea id="thesis-note" value={draft.note} maxLength={view.max_note} onChange={(e) => change({ note: e.target.value })}
          placeholder="Ví dụ: doanh thu tăng đều. Nếu giá vốn hạ, biên gộp hồi lại thì lợi nhuận sẽ tăng nhanh hơn doanh thu."
          className="block min-h-40 w-full resize-y rounded-[10px] border border-line-strong bg-sunken p-3.5 text-base leading-relaxed text-fg placeholder:text-muted focus-visible:outline-2 focus-visible:outline-pos" />
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="m-0 text-xl font-semibold tracking-tight tabular-nums">{draft.rows.length ? `${ok} trong ${draft.rows.length} điều kiện còn đúng` : "Chưa có điều kiện nào"}</h2>
          <button type="button" ref={addButton} onClick={add} disabled={draft.rows.length >= view.max_conditions} className={SECOND}><Plus aria-hidden="true" className="size-4" />Thêm điều kiện</button>
        </div>
        <p className="mt-1 mb-4 max-w-[74ch] text-sm text-muted">
          Đặt trước điều gì phải đúng, tối đa {view.max_conditions} điều kiện. Có báo cáo mới, hệ thống so lại và báo ở chuông khi một điều kiện đổi trạng thái.
          {view.label ? ` Số hiện tại lấy đến ${view.label}.` : ` ${symbol} chưa có báo cáo tài chính nên chưa so được.`}
        </p>
        <ul className="m-0 list-none p-0">
          {draft.rows.map((r, i) => {
            const m = view.metrics.find((x) => x.key === r.metric);
            const state = holds(r, view.metrics);
            const tooFar = goals[i] != null && Math.abs(goals[i]) > GOAL_MAX;
            const badGoal = tooFar || (r.raw.trim() !== "" && goals[i] == null);
            return (
              <li key={r.id} className="grid grid-cols-[72px_minmax(0,1fr)_44px] items-center gap-2 border-t border-line py-3 text-sm tabular-nums md:grid-cols-[minmax(0,1.6fr)_68px_104px_minmax(0,1fr)_136px_44px] md:gap-2.5">
                <select aria-label={`Chỉ số của điều kiện ${i + 1}`} value={r.metric} onChange={(e) => edit(r.id, { metric: e.target.value })} className={cx(FIELD, "col-span-2 md:col-span-1")}>
                  {view.metrics.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
                </select>
                <button type="button" aria-label={`Xóa điều kiện ${i + 1}`} onClick={() => { change({ rows: draft.rows.filter((x) => x.id !== r.id) }); refocus(addButton); }}
                  className="grid size-11 cursor-pointer place-items-center rounded-lg text-muted hover:bg-raised hover:text-fg md:order-last"><X aria-hidden="true" className="size-4.5" /></button>
                <select aria-label={`So sánh của điều kiện ${i + 1}`} value={r.op} onChange={(e) => edit(r.id, { op: e.target.value as Row["op"] })} className={FIELD}>
                  <option value="gte">≥</option><option value="lte">≤</option>
                </select>
                <input type="text" inputMode="decimal" aria-label={`Mốc của điều kiện ${i + 1}, ${m?.unit ?? ""}`} aria-invalid={badGoal || undefined} placeholder={`Mốc, ${m?.unit ?? ""}`} maxLength={12}
                  value={r.raw} onChange={(e) => edit(r.id, { raw: e.target.value })} className={cx(FIELD, "col-span-2 md:col-span-1", badGoal && "border-neg")} />
                <span className="col-span-2 text-[13px] text-muted md:col-span-1">Hiện tại {m?.unit === "%" ? fmtWeight(m.value) : fmtTimes(m?.value)}</span>
                <span className={cx("col-span-3 text-[13px] font-medium md:col-span-1", state == null ? "text-muted" : state ? "text-pos" : "text-notice-warn")}>
                  {tooFar ? "Mốc quá lớn" : badGoal ? "Mốc phải là số" : state == null ? (goals[i] == null ? "Nhập mốc để so" : "Chưa đủ số") : state ? "✓ Còn đúng" : "▲ Không còn đúng"}
                </span>
              </li>
            );
          })}
        </ul>
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <button type="button" onClick={save} disabled={busy != null || !dirty || incomplete || empty}
            className="h-11 min-w-36 cursor-pointer rounded-lg bg-pos px-4 text-sm font-semibold text-on-pos hover:enabled:bg-pos-hover disabled:cursor-not-allowed disabled:opacity-50">
            {busy === "save" ? "Đang lưu" : view.thesis && !dirty ? "Đã lưu" : "Lưu luận điểm"}
          </button>
          {view.thesis && (asking ? (
            <>
              <button type="button" onClick={remove} className={cx(SECOND, "min-w-24 justify-center text-neg")}>{busy === "remove" ? "Đang xóa" : "Xóa hẳn"}</button>
              <button type="button" autoFocus onClick={() => { setAsking(false); refocus(removeButton); }} className={SECOND}>Giữ lại</button>
            </>
          ) : <button type="button" ref={removeButton} onClick={() => setAsking(true)} className={SECOND}>Xóa luận điểm</button>)}
          <p ref={status} role="status" tabIndex={-1} className={cx("m-0 min-h-5 min-w-0 flex-1 basis-48 text-[13px] outline-none", notice?.bad ? "text-neg" : "text-fg-2")}>
            {notice?.text ?? (far ? "Mốc chỉ nhận từ -10.000 đến 10.000." : incomplete ? "Nhập mốc cho mọi điều kiện rồi lưu." : dirty && !empty ? "Có thay đổi chưa lưu." : view.thesis ? `Lưu ngày ${fmtDate(view.thesis.saved)}.` : "")}
          </p>
        </div>
      </div>
    </fieldset>
  );
}
