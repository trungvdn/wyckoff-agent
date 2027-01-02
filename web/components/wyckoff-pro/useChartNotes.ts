// Ghi chú của người dùng về một mã (#113): tải, viết, sửa, kéo, thu gọn, xóa kèm hoàn tác, chuyển ghi chú cũ của trình duyệt lên tài khoản.
// Dữ liệu riêng: chỉ đi qua `/api/analysis/{mã}/notes`, không vào phần hỏi AI.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { addChartNote, ApiError, collapseChartNotes, deleteChartNote, getChartNotes, getSession, importChartNotes, updateChartNote } from "@/lib/api";
import { IMPORT_BATCH, localNotes, sortNotes, type ChartNote, type NewNote, type NotePatch, type NoteSpot, type NoteSpots } from "@/lib/chartNotes";
import { fmtDate, fmtInt } from "@/lib/format";
import type { Timeframe } from "@/lib/types";
import { ownerId, readStore, writeStore } from "@/lib/wyckoffPro";

/** Ghi chú đang viết (`id` null) hoặc đang sửa. `key` đổi mỗi lần mở ô viết */
export interface NoteDraft { key: number; id: number | null; day: string; text: string; pos: NoteSpots; from: { day: string; text: string }; busy: boolean; error: string | null }
/** `focus`: việc vừa làm khiến nút đã bấm biến mất, bàn phím chuyển sang nút trong dòng báo */
export interface NoteMessage { n: number; focus?: boolean; text: string; action?: { label: string; run: () => void } }

const failText = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
export const isDirty = (x: NoteDraft) => x.text.trim() !== x.from.text.trim() || x.day !== x.from.day;

function storedNotes(who: string) {
  try {
    return localNotes(Object.keys(window.localStorage).map((k) => [k, readStore(k) ?? ""]), who);
  } catch {
    return [];        // trình duyệt chặn bộ nhớ của trang
  }
}

/** Chuyển ghi chú bản cũ lên tài khoản. Hỏi lại phiên đăng nhập mỗi lần: máy dùng chung có thể đã đổi tài khoản ở tab khác. Chỉ xóa bản trong máy khi máy chủ đã lưu; máy chủ tự bỏ bản trùng nên gọi lại không sao. */
async function moveLocalNotes(): Promise<number> {
  const old = storedNotes(ownerId((await getSession()).username ?? "khach"));
  for (let i = 0; i < old.length; i += IMPORT_BATCH) {
    const part = old.slice(i, i + IMPORT_BATCH);
    await importChartNotes(part.map(({ symbol, day, text }) => ({ symbol, day, text })));
    for (const x of part) writeStore(x.key, null);
  }
  return old.length;
}

export type ChartNotes = ReturnType<typeof useChartNotes>;

const SHORT = "(max-height: 500px)";
function watchShort(run: () => void) {
  const m = window.matchMedia(SHORT);
  m.addEventListener("change", run);
  return () => m.removeEventListener("change", run);
}

export function useChartNotes(symbol: string, narrow: boolean) {
  const short = useSyncExternalStore(watchShort, () => window.matchMedia(SHORT).matches, () => false);
  const compact = narrow || short;                                                       // điện thoại, cả khi để nằm ngang
  const [nonce, setNonce] = useState(0);
  const [data, setData] = useState<{ symbol: string; list: ChartNote[] } | null>(null);
  const [failed, setFailed] = useState<{ key: string; text: string } | null>(null);
  const [drafts, setDrafts] = useState<Record<string, NoteDraft | undefined>>({});      // theo mã: đổi mã rồi quay lại vẫn còn bản đang viết
  const [message, setMessage] = useState<NoteMessage | null>(null);
  const [shown, setShown] = useState(false);                              // ẩn sẵn; viết, mở hoặc định vị ghi chú thì hiện
  const [front, setFront] = useState<number | null>(null);                               // ghi chú vừa chạm vào, nằm trên các ghi chú khác
  const [opened, setOpened] = useState<ReadonlySet<number>>(new Set());                  // điện thoại: mặc định thu gọn, mở riêng từng cái, không lưu
  const counter = useRef(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const key = `${symbol}|${nonce}`;
  useEffect(() => {
    const ctrl = new AbortController();
    getChartNotes(symbol, ctrl.signal).then((r) => { setData({ symbol, list: r.notes }); setFailed(null); }).catch((e: unknown) => {
      if (!ctrl.signal.aborted) setFailed({ key, text: failText(e, "Chưa tải được ghi chú. Kiểm tra kết nối rồi thử lại.") });
    });
    return () => ctrl.abort();
  }, [symbol, key]);

  const say = useCallback((text: string, action?: NoteMessage["action"], focus = false) => setMessage({ n: ++counter.current, text, action, focus }), []);
  const dismiss = useCallback(() => setMessage(null), []);
  const reload = useCallback(() => setNonce((n) => n + 1), []);

  const [moving, setMoving] = useState(0);
  useEffect(() => {
    let alive = true;
    moveLocalNotes().then((n) => {
      if (!alive || !n) return;
      reload();
      say(`Đã chuyển ${fmtInt(n)} ghi chú cũ trên máy này lên tài khoản.`);
    }).catch((e: unknown) => {
      // Phiên chưa đọc được thì lần vào trang sau thử lại; ghi chú vẫn còn trong máy
      if (alive) say(failText(e, "Chưa chuyển được ghi chú cũ lên tài khoản. Ghi chú vẫn còn trên máy này."), { label: "Thử lại", run: () => setMoving((n2) => n2 + 1) });
    });
    return () => { alive = false; };
  }, [moving, reload, say]);

  /** Các lần ghi đi lần lượt để hai lần kéo liền nhau không tới máy chủ ngược thứ tự. */
  const enqueue = useCallback(<T,>(run: () => Promise<T>): Promise<T> => {
    const next = queue.current.then(run, run);
    queue.current = next.catch(() => {});
    return next;
  }, []);
  const edit = useCallback((change: (list: ChartNote[]) => ChartNote[]) => setData((cur) => (cur?.symbol === symbol ? { symbol, list: change(cur.list) } : cur)), [symbol]);

  const list = useMemo(() => (data?.symbol === symbol ? sortNotes(data.list) : []), [data, symbol]);
  const draft = drafts[symbol] ?? null;
  const setDraft = (next: NoteDraft | null) => setDrafts((all) => ({ ...all, [symbol]: next ?? undefined }));
  const patchDraft = (part: Partial<NoteDraft>) => setDrafts((all) => { const cur = all[symbol]; return cur ? { ...all, [symbol]: { ...cur, ...part } } : all; });

  /** Mở ô viết. Đang viết dở ghi chú khác thì giữ lại ô đó, không làm mất nội dung. */
  function open(next: Pick<NoteDraft, "id" | "day" | "text" | "pos">) {
    setShown(true);
    if (draft && (draft.busy || (draft.id === null && next.id === null && isDirty(draft)))) {
      // Bấm Ghi chú lần nữa khi đang viết: giữ nguyên chữ; bấm vào nến khác bằng công cụ thì chuyển sang nến đó
      const jump = !draft.busy && Object.keys(next.pos).length > 0;
      patchDraft({ key: ++counter.current, ...(jump && { day: next.day, pos: next.pos }) });
      return;
    }
    if (draft && isDirty(draft) && draft.id !== next.id) {
      patchDraft({ key: ++counter.current, error: "Lưu hoặc hủy ghi chú đang viết trước đã." });
      return;
    }
    if (draft && next.id !== null && draft.id === next.id) patchDraft({ key: ++counter.current });
    else setDraft({ ...next, key: ++counter.current, from: { day: next.day, text: next.text }, busy: false, error: null });
  }
  const begin = (day: string, pos: NoteSpots = {}) => open({ id: null, day, text: "", pos });
  const revise = (n: ChartNote) => open({ id: n.id, day: n.day, text: n.text, pos: n.pos });

  /** `spots`: chỗ đang đứng của ô viết khi người dùng chưa kéo */
  async function save(spots?: NoteSpots) {
    if (!draft || draft.busy) return;
    const { id, key: at } = draft, text = draft.text.trim();
    if (!text) return patchDraft({ error: "Ghi chú chưa có nội dung." });
    patchDraft({ busy: true, error: null });
    const day = draft.day, moved = day !== draft.from.day, pos = { ...draft.pos, ...spots };
    try {
      const saved = await enqueue(() => (id === null ? addChartNote(symbol, { day, text, pos }) : updateChartNote(symbol, id, { text, pos, ...(moved && { day }) })));
      edit((xs) => [...xs.filter((x) => x.id !== saved.id), saved]);
      if (data?.symbol !== symbol) reload();
      setOpened((s) => new Set(s).add(saved.id));
      setFront(saved.id);
      setDrafts((all) => (all[symbol]?.key === at ? { ...all, [symbol]: undefined } : all));
    } catch (e) {
      setDrafts((all) => { const cur = all[symbol]; return cur ? { ...all, [symbol]: { ...cur, busy: false, error: failText(e, "Chưa lưu được. Kiểm tra kết nối rồi bấm Lưu lại.") } } : all; });
    }
  }

  /** Đổi ngay trên màn hình rồi mới gửi; máy chủ từ chối thì trả lại như cũ. */
  function apply(n: ChartNote, patch: NotePatch, problem: string) {
    edit((xs) => xs.map((x) => (x.id === n.id ? { ...x, ...patch, pos: { ...x.pos, ...patch.pos } } : x)));
    enqueue(() => updateChartNote(symbol, n.id, patch)).catch((e: unknown) => {
      edit((xs) => xs.map((x) => (x.id === n.id ? { ...x, pos: n.pos, collapsed: n.collapsed } : x)));
      say(failText(e, problem));
    });
  }
  const move = (n: ChartNote, tf: Timeframe, spot: NoteSpot) => apply(n, { pos: { [tf]: spot } }, "Chưa lưu được chỗ mới của ghi chú. Kiểm tra kết nối rồi kéo lại.");
  const isCollapsed = (n: ChartNote) => (compact ? !opened.has(n.id) : n.collapsed);
  function collapse(n: ChartNote, on: boolean) {
    if (!on) { setShown(true); setFront(n.id); }
    if (compact) setOpened((s) => { const next = new Set(s); if (on) next.delete(n.id); else next.add(n.id); return next; });
    else if (n.collapsed !== on) apply(n, { collapsed: on }, "Chưa lưu được trạng thái thu gọn. Kiểm tra kết nối rồi thử lại.");
  }
  function collapseAll(on: boolean) {
    setShown(true);
    if (compact) return setOpened(new Set(on ? [] : list.map((n) => n.id)));
    const before = list;
    edit((xs) => xs.map((x) => ({ ...x, collapsed: on })));
    enqueue(() => collapseChartNotes(symbol, on)).catch((e: unknown) => {
      edit((xs) => xs.map((x) => ({ ...x, collapsed: before.find((b) => b.id === x.id)?.collapsed ?? x.collapsed })));
      say(failText(e, "Chưa lưu được. Kiểm tra kết nối rồi thử lại."));
    });
  }

  function remove(n: ChartNote) {
    if (draft?.id === n.id && (draft.busy || isDirty(draft))) {
      const text = "Đang sửa ghi chú này. Lưu hoặc hủy trước khi xóa.";
      patchDraft({ key: ++counter.current, error: text });
      if (compact) say(text);                                                            // ô viết có thể đang nằm ở phần Biểu đồ đã ẩn
      return;
    }
    edit((xs) => xs.filter((x) => x.id !== n.id));
    if (draft?.id === n.id) setDraft(null);
    const back: NewNote = { day: n.day, text: n.text, pos: n.pos, collapsed: n.collapsed, created: n.created };
    const restore = () => {
      dismiss();
      enqueue(() => addChartNote(symbol, back)).then((saved) => { edit((xs) => [...xs, saved]); if (compact) setOpened((s) => new Set(s).add(saved.id)); })
        .catch((e: unknown) => say(failText(e, "Chưa khôi phục được ghi chú. Kiểm tra kết nối rồi thử lại."), { label: "Thử lại", run: restore }));
    };
    say(`Đã xóa ghi chú ${symbol} phiên ${fmtDate(n.day)}.`, { label: "Hoàn tác", run: restore }, true);
    enqueue(() => deleteChartNote(symbol, n.id)).catch((e: unknown) => {
      if (e instanceof ApiError && e.status === 404) return;      // đã xóa ở máy khác
      edit((xs) => (xs.some((x) => x.id === n.id) ? xs : [...xs, n]));
      say(failText(e, "Chưa xóa được ghi chú. Kiểm tra kết nối rồi thử lại."));
    });
  }

  return {
    status: data?.symbol === symbol ? "ready" as const : failed?.key === key ? "error" as const : "loading" as const, error: failed?.text ?? null, reload,
    compact, list, draft, begin, revise, patchDraft, cancel: () => setDraft(null), save,
    say, move, isCollapsed, collapse, collapseAll, remove, shown, setShown, front, setFront, message, dismiss,
  };
}
