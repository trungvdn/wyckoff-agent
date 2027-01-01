// Nét vẽ của người dùng trên một mã, một khung thời gian: tải từ tài khoản, lưu phần thay đổi, chuyển nét cũ của trình duyệt lên.
// Dữ liệu riêng: chỉ đi qua `/api/analysis/{mã}/drawings`, không vào phần hỏi AI.
import { useEffect, useMemo, useRef, useState } from "react";
import { ApiError, getChartDrawings, getSession, saveChartDrawings } from "@/lib/api";
import { noteIndex } from "@/lib/chartNotes";
import { anchor, changesOf, localPages, merge, PAGE_MAX, readPending, settle, toChanges, unanchored, writePending, type Drawing, type Pending } from "@/lib/drawings";
import type { Analysis, Timeframe } from "@/lib/types";
import { drawKey, ownerId, readStore, writeStore } from "@/lib/wyckoffPro";

type Say = (text: string, action?: { label: string; run: () => void }) => void;
interface Page { symbol: string; tf: Timeframe }

const pageKey = (p: Page) => `${p.symbol}|${p.tf}`;
const failText = (e: unknown, fallback: string) => (e instanceof ApiError && e.status >= 400 && e.status < 500 ? e.message : fallback);
/** Hỏi lại phiên đăng nhập mỗi lần: máy dùng chung có thể đã đổi tài khoản ở tab khác. */
const currentOwner = async () => ownerId((await getSession()).username ?? "khach");

function storedKeys(): string[] {
  try {
    return Object.keys(window.localStorage).filter((k) => k.includes(":draw:"));
  } catch {
    return [];        // trình duyệt chặn bộ nhớ của trang
  }
}

/** Chuyển nét còn trong trình duyệt lên tài khoản: nét của bản cũ, hoặc nét lần trước chưa lưu được. Chỉ xóa bản trong máy khi máy chủ đã lưu. */
async function moveLocalDrawings(check: () => Promise<string>): Promise<void> {
  const keys = storedKeys();
  if (!keys.length) return;
  let failed: unknown = null;
  for (const { key, symbol, tf } of localPages(keys, await check())) {
    const left = readPending(readStore(key), ownerId);
    try {
      await check();
      if (left.size) await saveChartDrawings(symbol, toChanges(tf, left));
      writeStore(key, null);
    } catch (e) {
      failed ??= e instanceof ApiError && e.status === 409 ? new ApiError(`Chưa chuyển được nét vẽ cũ của ${symbol}. ${e.message}`, e.status) : e;   // mã khác vẫn chuyển tiếp
    }
  }
  if (failed) throw failed;
}

/** Sửa bản nằm tạm trong trình duyệt của một trang: ghi phần chưa lưu (kể cả nét đã xóa), bỏ phần đã lưu; nét cũ chưa chuyển lên thì giữ nguyên.
 *  Không gọi mạng: lúc cần giữ nét nhất là lúc mất mạng hoặc hết phiên. */
function keepLocal(who: string, at: Page, left: Pending, saved: string[] = []): void {
  const key = drawKey(who, at.symbol, at.tf), all = readPending(readStore(key), ownerId);
  for (const id of saved) all.delete(id);
  for (const [id, v] of left) all.set(id, v);
  writeStore(key, writePending(all));
}

/** Phiên đăng nhập không còn là của người đã mở trang: không gửi, để nét của người này không vào tài khoản người khác. */
class OwnerChanged extends Error {}

export function useDrawings(d: Analysis, say: Say) {
  const { symbol, timeframe: tf, bars } = d, page = `${symbol}|${tf}`;
  const [lists, setLists] = useState<Record<string, Drawing[] | undefined>>({});   // nét đã lưu kèm phần chưa gửi, theo mã và khung
  const [nonce, setNonce] = useState(0);
  const pending = useRef(new Map<string, Map<string, Drawing | null>>());
  const queue = useRef<Promise<unknown>>(Promise.resolve());                       // các lần gọi đi lần lượt: tải không chen giữa hai lần lưu
  const owner = useRef<string | null>(null);                                       // người đã mở trang, chủ của mọi nét đang hiện
  const latest = useRef({ bars, page });
  useEffect(() => { latest.current = { bars, page }; });

  function enqueue<T>(run: () => Promise<T>): Promise<T> {
    const next = queue.current.then(run, run);
    queue.current = next.catch(() => {});
    return next;
  }

  async function checkOwner(): Promise<string> {
    const now = await currentOwner();
    owner.current ??= now;
    if (now !== owner.current) throw new OwnerChanged();
    return now;
  }
  function fail(e: unknown, fallback: string, retry: () => void) {
    if (e instanceof OwnerChanged) say("Phiên đăng nhập đã hết hoặc đã đổi tài khoản, nét vẽ chưa lưu được.", { label: "Tải lại trang", run: () => window.location.reload() });
    else say(failText(e, fallback), { label: "Thử lại", run: retry });
  }

  /** Gửi mọi thay đổi chưa lưu của một trang. Không gửi được thì nét vẫn trên màn hình, và nằm tạm trong trình duyệt tới lần mở sau. */
  function flush(at: Page) {
    const key = pageKey(at);
    void enqueue(async () => {
      const left = pending.current.get(key), batch = [...(left ?? [])];
      if (!left || !batch.length) return;
      try {
        const who = await checkOwner();
        keepLocal(who, at, left);
        await saveChartDrawings(at.symbol, toChanges(at.tf, new Map(batch)));
        for (const [id, v] of batch) if (left.get(id) === v) left.delete(id);
        keepLocal(who, at, left, batch.map(([id]) => id));
      } catch (e) {
        fail(e, "Chưa lưu được nét vẽ. Thay đổi vẫn còn trên màn hình.", () => flush(at));
      }
    });
  }
  function change(at: Page, diff: ReadonlyMap<string, Drawing | null>) {
    const key = pageKey(at), left = pending.current.get(key) ?? new Map<string, Drawing | null>();
    for (const [id, v] of diff) left.set(id, v);
    pending.current.set(key, left);
    if (owner.current) keepLocal(owner.current, at, left);      // giữ trước khi gửi: đóng trang hay hết phiên giữa chừng vẫn còn nét
    setLists((all) => ({ ...all, [key]: merge(all[key] ?? [], diff) }));
    flush(at);
  }

  const api = useRef({ enqueue, change, fail, checkOwner });
  useEffect(() => { api.current = { enqueue, change, fail, checkOwner }; });

  const [moving, setMoving] = useState(0);
  useEffect(() => {
    api.current.enqueue(() => moveLocalDrawings(api.current.checkOwner)).catch((e: unknown) => {
      api.current.fail(e, "Chưa chuyển được nét vẽ cũ lên tài khoản. Nét vẽ vẫn còn trên máy này.", () => { setMoving((n) => n + 1); setNonce((n) => n + 1); });
    });
  }, [moving]);
  useEffect(() => {
    let alive = true;
    const at: Page = { symbol, tf }, key = pageKey(at);
    api.current.enqueue(async () => {
      if (!alive) return null;
      await api.current.checkOwner();
      return getChartDrawings(symbol, tf);
    }).then((r) => {
      if (!alive || !r) return;
      setLists((all) => ({ ...all, [key]: merge(r.drawings, pending.current.get(key) ?? new Map()) }));
      // Nét của bản cũ chưa có giá tham chiếu: bổ sung để về sau dời được theo giá điều chỉnh
      const now = latest.current;
      if (now.page !== key) return;
      const at1 = (day: string) => noteIndex(now.bars, day, tf);
      const old = r.drawings.filter((x) => unanchored(x) && !pending.current.get(key)?.has(x.id)).map((x) => anchor(now.bars, x, at1)).filter((x) => !unanchored(x));
      if (old.length) api.current.change(at, new Map(old.map((x) => [x.id, x])));
    }).catch((e: unknown) => {
      if (alive) api.current.fail(e, "Chưa tải được nét vẽ đã lưu. Kiểm tra kết nối rồi thử lại.", () => setNonce((n) => n + 1));
    });
    return () => { alive = false; };
  }, [symbol, tf, nonce]);

  const saved = lists[page];
  const drawings = useMemo(() => (saved ?? []).map((x) => settle(bars, x, (day) => noteIndex(bars, day, tf))), [saved, bars, tf]);
  /** Danh sách mới sau một thao tác vẽ; quá số nét cho phép thì bỏ nét cũ nhất. */
  function save(next: Drawing[]) {
    const diff = changesOf(drawings, next.slice(-PAGE_MAX));
    for (const [id, v] of diff) if (v) diff.set(id, anchor(bars, v, (day) => noteIndex(bars, day, tf)));
    if (diff.size) change({ symbol, tf }, diff);
    if (next.length > PAGE_MAX) say(`Mỗi khung thời gian giữ ${PAGE_MAX} nét vẽ: nét cũ nhất vừa được bỏ.`);
  }
  return { drawings, save };
}
