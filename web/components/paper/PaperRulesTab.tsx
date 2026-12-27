"use client";

// Tab Quy tắc bán ở khay dưới của trang Đặt lệnh (docs/paper-trading.md#tab-quy-tắc-bán): hàng lọc theo trạng thái mã, danh
// sách mã đang giữ bên trái, chi tiết một mã bên phải (RuleDetail: vị thế, thanh mức kích hoạt, bảng quy tắc). Mã đang xem là
// mã của khung Đặt lệnh; bấm mã trong danh sách thì cả bàn giao dịch chuyển sang mã đó. Trạng thái do server chấm
// (`evaluate_rule`, ngưỡng gần đạt `NEAR_RULE_PCT`), giao diện chỉ hiển thị. Hệ thống không tự bán, không khuyên bán.
import { ArrowLeft, Maximize, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { errMessage } from "@/components/portfolio/orderFormBits";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { Toast, type ToastMessage } from "@/components/ui/Toast";
import { deletePaperRule, getPaperRulesOverview } from "@/lib/api";
import { fmtBoardPrice, fmtDate, fmtDec2, fmtInt, fmtRate } from "@/lib/format";
import type { PaperRulesOverview, PaperRulesPosition, RuleItem } from "@/lib/types";
import { PaperRuleDialog } from "./lazyDialogs";
import { Dot, RULE_BTN, RULE_BTN_GHOST, RuleActions, RuleDetail } from "./rules/RuleDetail";
import { matches, metTone, RANK_LABEL, RANK_TONE, rankOf, ruleName, sortPositions, sortRules, type RuleFilter } from "./rules/ruleView";

type Editing = { symbol: string; rule: RuleItem | null };

const FILTERS: RuleFilter[] = ["all", 0, 1, 2, 3];

export function PaperRulesTab({ account, symbol, version = 0, onChanged, onSymbol, onSell }: {
  account: string | null;
  /** Mã đang chọn ở khung Đặt lệnh: cũng là mã đang xem ở đây khi có trong danh sách */
  symbol: string;
  /** Tăng khi quy tắc hoặc vị thế đổi (form Bán, Danh mục, lệnh khớp, tab này lưu xong): tải lại */
  version?: number;
  /** Quy tắc vừa thêm, sửa, xóa ở đây: form Bán và Danh mục tải lại */
  onChanged?: () => void;
  onSymbol: (s: string) => void;
  /** Chọn mã và chuyển khung Đặt lệnh sang chiều Bán (người dùng tự nhập giá, khối lượng) */
  onSell: (s: string) => void;
}) {
  const [loaded, setLoaded] = useState<{ key: string; data: PaperRulesOverview | null; error: string | null } | null>(null);
  const [tick, setTick] = useState(0);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [removing, setRemoving] = useState<{ symbol: string; rule: RuleItem } | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [query, setQuery] = useState("");
  /** Mở rộng: ẩn danh sách mã, chi tiết chiếm cả bề rộng (chỉ khi khay đủ rộng cho hai cột) */
  const [wide, setWide] = useState(false);
  const key = account ?? "";
  // Bộ lọc theo tài khoản: đổi tài khoản thì về Tất cả
  const [picked, setPicked] = useState<{ key: string; filter: RuleFilter }>({ key, filter: "all" });
  const filter = picked.key === key ? picked.filter : "all";
  // Mã vừa lưu, xóa quy tắc: dữ liệu mới về mà mã đã sang nhóm khác bộ lọc đang chọn thì về Tất cả để không mất mã đang xem
  const follow = useRef<string | null>(null);

  useEffect(() => {
    const ctl = new AbortController();
    getPaperRulesOverview(ctl.signal, account).then(
      (d) => {
        const p = d.positions.find((x) => x.symbol === follow.current);
        follow.current = null;
        if (p) setPicked((cur) => (cur.key === key && !matches(p, cur.filter) ? { key, filter: "all" } : cur));
        setLoaded({ key, data: d, error: null });
      },
      (err: unknown) => {
        if (!ctl.signal.aborted) setLoaded((cur) => ({ key, data: cur?.key === key ? cur.data : null, error: errMessage(err, "Không tải được quy tắc bán.").message }));
      },
    );
    return () => ctl.abort();
  }, [account, key, tick, version]);

  // Đổi tài khoản: giữ số của tài khoản trước (mờ, không sửa được) tới khi tài khoản mới về
  const fresh = loaded?.key === key;
  const data = loaded?.data ?? null;
  const stale = data != null && !fresh;
  const readOnly = data?.closed ?? false;
  const locked = stale || readOnly;
  // Trang báo lại qua `version` khi có `onChanged`; không có thì tự tải lại
  const done = (sym: string, text: string) => {
    follow.current = sym;
    setToast((t) => ({ id: (t?.id ?? 0) + 1, text: `${text} · ${sym}` }));
    if (onChanged) onChanged(); else setTick((t) => t + 1);
  };

  const positions = data ? sortPositions(data.positions) : [];
  const q = query.trim().toUpperCase();
  const shown = positions.filter((p) => matches(p, filter) && p.symbol.includes(q));
  const current = shown.find((p) => p.symbol === symbol) ?? shown[0] ?? null;
  const asOf = positions.reduce<string | null>((m, p) => (p.as_of && (!m || p.as_of > m) ? p.as_of : m), null);
  const choose = (f: RuleFilter) => { setPicked({ key, filter: f }); setQuery(""); setWide(false); };
  const single = wide && current != null;

  return (
    <section aria-labelledby="paper-rules-tab-h" aria-busy={!fresh || undefined} className="@container/rules flex min-w-0 flex-col p-4 text-fg">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="paper-rules-tab-h" className="m-0 text-xl leading-7 font-semibold">Quy tắc bán</h2>
          <p className="m-0 text-[13px] text-muted tabular-nums">
            {asOf ? `Theo giá đóng cửa ngày ${fmtDate(asOf)}` : "Theo giá đóng cửa"} · Chỉ cảnh báo, không tự bán
          </p>
        </div>
        {current && (
          <button type="button" aria-pressed={wide} onClick={() => setWide((v) => !v)} className={cx(RULE_BTN_GHOST, "flex-none @max-[680px]/rules:hidden")}>
            {wide ? <><ArrowLeft aria-hidden="true" className="size-4" /> Danh sách mã</> : <><Maximize aria-hidden="true" className="size-4" /> Mở rộng</>}
          </button>
        )}
      </div>
      {readOnly && <p role="status" className="mt-3 mb-0 rounded-md border border-line bg-sunken px-3 py-2 text-xs text-muted">Tài khoản giải đã đóng, quy tắc chỉ còn xem.</p>}
      {loaded?.error && fresh && (
        <div role="alert" className="mt-3 flex flex-wrap items-center gap-2 text-sm text-neg">
          {loaded.error}
          <Button variant="ghost" onClick={() => setTick((t) => t + 1)}>Thử lại</Button>
        </div>
      )}
      {!data && !loaded?.error && <RulesSkeleton />}
      {data && (
        <div className={cx("flex min-w-0 flex-col transition-opacity duration-150", stale && "pointer-events-none opacity-60")}>
          {positions.length === 0 ? (
            <p className="mt-3.5 mb-0 rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
              Chưa nắm giữ cổ phiếu nào. Quy tắc bán đặt cho mã đang giữ; mua xong thì thêm quy tắc ở đây hoặc ở form Bán.
            </p>
          ) : (
            <>
              <div role="group" aria-label="Lọc theo trạng thái mã" className="no-scrollbar my-3.5 flex gap-2 overflow-x-auto p-0.5 -mx-0.5">
                {FILTERS.map((f) => {
                  const on = f === filter;
                  return (
                    <button key={f} type="button" aria-pressed={on} onClick={() => choose(f)}
                      className={cx(RULE_BTN, "flex-none gap-2 border px-3", on ? "border-pos bg-pos-soft text-pos" : "border-line bg-surface text-muted hover:border-muted hover:bg-raised")}>
                      {f !== "all" && <span className={cx("inline-flex", RANK_TONE[f])}><Dot /></span>}
                      {f === "all" ? "Tất cả" : RANK_LABEL[f]}
                      <span className="rounded bg-bg px-1.5 text-fg tabular-nums">{fmtInt(positions.filter((p) => matches(p, f)).length)}</span>
                    </button>
                  );
                })}
              </div>
              {/* overflow-clip chứ không hidden: cột mã dính (sticky) theo khung cuộn của khay */}
              <div className={cx("grid min-w-0 grid-cols-[minmax(0,1fr)] overflow-clip rounded-xl border border-line bg-surface", !single && "@min-[680px]/rules:grid-cols-[minmax(226px,27%)_minmax(0,1fr)]")}>
                <div className={cx("min-w-0 border-line bg-sunken/50 @max-[680px]/rules:border-b @min-[680px]/rules:border-r", single && "@min-[680px]/rules:hidden")}>
                  <div className="@min-[680px]/rules:sticky @min-[680px]/rules:top-0">
                    <label className="m-3 flex items-center gap-2 rounded-lg border border-line-strong bg-bg px-3 text-muted focus-within:border-pos">
                      <Search aria-hidden="true" className="size-4 flex-none" />
                      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Tìm mã" placeholder="Tìm mã cổ phiếu" autoComplete="off" spellCheck={false}
                        className="h-9 w-full min-w-0 border-0 bg-transparent text-sm text-fg outline-none placeholder:text-faint" />
                    </label>
                    <SymbolList positions={shown} current={current?.symbol ?? null} onPick={onSymbol} />
                  </div>
                </div>
                {current ? (
                  <RuleDetail p={current} catalog={data.catalog} max={data.max} locked={locked}
                    onAdd={() => setEditing({ symbol: current.symbol, rule: null })}
                    onEdit={(r) => setEditing({ symbol: current.symbol, rule: r })}
                    onRemove={(r) => setRemoving({ symbol: current.symbol, rule: r })}
                    onSell={() => onSell(current.symbol)} />
                ) : (
                  <div role="status" className="px-4 py-9 text-center text-sm text-muted">
                    <h3 className="m-0 mb-1.5 text-base font-semibold text-fg">Không có mã phù hợp</h3>
                    <p className="mt-0 mb-4">Thử đổi bộ lọc hoặc bỏ từ khóa tìm kiếm.</p>
                    <button type="button" onClick={() => choose("all")} className={RULE_BTN_GHOST}>Xem tất cả</button>
                  </div>
                )}
              </div>
            </>
          )}
          {data.pending.length > 0 && (
            <section aria-labelledby="paper-rules-pending-h" className="mt-4 flex flex-col gap-1.5">
              <h3 id="paper-rules-pending-h" className="m-0 text-sm font-semibold">Quy tắc đặt trước (chưa giữ mã)</h3>
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                {data.pending.flatMap((g) => g.rules.map((r) => (
                  <li key={r.key} className="flex min-h-10 min-w-0 items-center justify-between gap-2 rounded-lg border border-line bg-surface px-3 text-[13px]">
                    <span className="min-w-0 truncate" title={r.label}><b className="font-semibold">{g.symbol}</b> · {ruleName(r)}</span>
                    {!locked && <RuleActions rule={r} symbol={g.symbol} onEdit={() => setEditing({ symbol: g.symbol, rule: r })} onRemove={() => setRemoving({ symbol: g.symbol, rule: r })} />}
                  </li>
                )))}
              </ul>
              <p className="m-0 text-xs text-muted">Mức kích hoạt tính từ phiên mua đầu tiên, sau khi lệnh mua khớp.</p>
            </section>
          )}
          <details className="mt-3.5 text-[13px] text-muted">
            <summary className="w-fit cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-pos">Quy tắc được đánh giá thế nào?</summary>
            <p className="my-2 max-w-[800px]">
              Mỗi mã thuộc một nhóm duy nhất, theo thứ tự Đã đạt, Gần đạt, Đang theo dõi, Chưa thiết lập. Nếu chưa đạt và giá đóng cửa
              cách ngưỡng tối đa {fmtRate(data.near_pct)}, quy tắc được ghi nhận là gần đạt.
            </p>
            <p className="my-2 max-w-[800px]">
              Giá tính bằng nghìn đồng, ngưỡng làm tròn theo bước giá của sàn. Lãi/lỗ tại ngưỡng giả định bán hết vị thế ở ngưỡng hiển thị, trước
              phí bán và thuế. Giá khớp có thể khác. Với đường trung bình, ngưỡng thay đổi theo từng phiên.
            </p>
            <p className="my-2 max-w-[800px]">Hệ thống gửi thông báo khi quy tắc chuyển sang Gần đạt hoặc Đạt, không tự bán. Bạn tự quyết định và đặt lệnh.</p>
          </details>
        </div>
      )}
      {editing && data && (
        <PaperRuleDialog symbol={editing.symbol} rule={editing.rule} catalog={data.catalog} onClose={() => setEditing(null)}
          quantity={data.positions.find((x) => x.symbol === editing.symbol)?.quantity ?? null}
          onSaved={() => { const e = editing; setEditing(null); done(e.symbol, e.rule ? "Đã cập nhật quy tắc" : "Đã thêm quy tắc"); }} />
      )}
      {removing && (
        <ConfirmRemove symbol={removing.symbol} rule={removing.rule} account={account}
          onClose={() => setRemoving(null)} onDone={() => { const s = removing.symbol; setRemoving(null); done(s, "Đã xóa quy tắc"); }} />
      )}
      <Toast toast={toast} />
    </section>
  );
}

/** Danh sách mã: cột dọc cuộn riêng khi khay rộng, dải ngang vuốt được khi hẹp. */
function SymbolList({ positions, current, onPick }: { positions: PaperRulesPosition[]; current: string | null; onPick: (s: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  // Mã đang xem đổi từ nơi khác (bảng giá, Nắm giữ): cuộn trong khung danh sách, không cuộn cả khay như scrollIntoView
  useEffect(() => {
    const el = box.current;
    const on = el?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (!el || !on) return;
    const [a, b] = [on.getBoundingClientRect(), el.getBoundingClientRect()];
    if (a.left < b.left || a.right > b.right) el.scrollLeft += a.left - b.left;
    if (a.top < b.top || a.bottom > b.bottom) el.scrollTop += a.top - b.top;
  }, [current]);
  return (
    <div ref={box} role="group" aria-label="Mã đang nắm giữ" className="scroll-thin flex overflow-x-auto @min-[680px]/rules:max-h-[336px] @min-[680px]/rules:flex-col @min-[680px]/rules:overflow-x-hidden @min-[680px]/rules:overflow-y-auto">
      {positions.map((p) => <SymbolRow key={p.symbol} p={p} on={p.symbol === current} onPick={() => onPick(p.symbol)} />)}
    </div>
  );
}

function SymbolRow({ p, on, onPick }: { p: PaperRulesPosition; on: boolean; onPick: () => void }) {
  const rank = rankOf(p);
  const [first] = sortRules(p);
  const same = p.rules.filter((r) => (rank === 0 ? r.met : r.near && !r.met)).length;
  const note = rank === 3 ? "Thiết lập +" : rank === 1 && first.gap_pct != null ? `Còn ${fmtDec2(Math.abs(first.gap_pct))}%` : `${fmtInt(p.rules.length)} quy tắc`;
  return (
    <button type="button" aria-pressed={on} onClick={onPick}
      className={cx("flex flex-none cursor-pointer items-center justify-between gap-2.5 border-t border-line px-3 py-2.5 @min-[900px]/rules:px-4 text-left tabular-nums transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pos @max-[680px]/rules:border-r",
        on ? "bg-pos-soft shadow-[inset_0_-3px_var(--color-pos)] @min-[680px]/rules:shadow-[inset_3px_0_var(--color-pos)]" : "hover:bg-raised")}>
      <span className="min-w-0">
        <span className="block text-[15px] font-semibold">{p.symbol}</span>
        <span className="mt-0.5 block truncate text-xs text-muted @max-[680px]/rules:hidden">{fmtInt(p.quantity)} cp · {fmtBoardPrice(p.avg_cost)}</span>
      </span>
      <span className="flex-none text-right">
        <span className={cx("inline-flex items-center gap-1.5 text-[13px] font-semibold whitespace-nowrap", rank === 0 ? metTone(first) : RANK_TONE[rank])}>
          <Dot /> {rank <= 1 && `${fmtInt(same)} `}{RANK_LABEL[rank].toLowerCase()}
        </span>
        <span className="mt-0.5 block text-xs text-muted @max-[680px]/rules:hidden">{note}</span>
      </span>
    </button>
  );
}

function ConfirmRemove({ symbol, rule, account, onClose, onDone }: {
  symbol: string;
  rule: RuleItem;
  account: string | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await deletePaperRule(rule.id, account);
      onDone();
    } catch (err) {
      setError(errMessage(err, "Không xóa được quy tắc.").message);
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} aria-labelledby="paper-rule-remove-h" aria-describedby="paper-rule-remove-d" onClose={onClose}
      className="m-auto w-[440px] max-w-[calc(100vw-32px)] rounded-2xl border border-line bg-surface p-5 text-sm text-fg backdrop:bg-black/60">
      <h2 id="paper-rule-remove-h" className="m-0 text-base font-semibold">Xóa quy tắc của {symbol}?</h2>
      <div id="paper-rule-remove-d">
        <p className="my-4 rounded-[10px] bg-sunken px-4 py-3.5 font-semibold" title={rule.label}>{ruleName(rule)}</p>
        <p className="m-0 text-fg-2">Ngừng theo dõi điều kiện này. Các quy tắc khác, vị thế và lệnh vẫn giữ nguyên.</p>
      </div>
      {error && <p role="alert" className="mt-2 mb-0 text-neg">{error}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" disabled={busy} onClick={() => ref.current?.close()} autoFocus className={RULE_BTN_GHOST}>Hủy</button>
        <button type="button" disabled={busy} onClick={() => void confirm()} className={cx(RULE_BTN_GHOST, "text-neg!")}>{busy ? "Đang xóa…" : "Xóa quy tắc"}</button>
      </div>
    </dialog>
  );
}

/** Giữ đúng khung thật: hàng lọc, cột mã, ngăn chi tiết. */
function RulesSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Đang tải quy tắc bán…</span>
      <div className="my-3.5 flex gap-2 overflow-hidden p-0.5">{[84, 104, 108, 140, 140].map((w, i) => <div key={i} className="flex-none" style={{ width: w }}><Skeleton className="h-10" /></div>)}</div>
      <div className="grid overflow-hidden rounded-xl border border-line bg-surface @min-[680px]/rules:grid-cols-[minmax(226px,27%)_minmax(0,1fr)]">
        <div className="flex flex-col gap-3 border-line p-3 @max-[680px]/rules:border-b @min-[680px]/rules:border-r">
          <Skeleton className="h-9" />
          {[0, 1, 2].map((i) => <Skeleton key={i} className={cx("h-11", i > 0 && "@max-[680px]/rules:hidden")} />)}
        </div>
        <div className="flex flex-col gap-4 p-4"><Skeleton className="h-10 w-40" /><Skeleton className="h-12" /><Skeleton className="h-36" /><Skeleton className="h-24" /></div>
      </div>
    </div>
  );
}
