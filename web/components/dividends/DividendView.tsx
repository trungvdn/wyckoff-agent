"use client";

// Cổ tức hay gửi tiết kiệm `/co-tuc-tiet-kiem` (docs/dividend-deposit.md, bố cục theo mockup duyệt ngày 27/12/2026): cùng một số vốn, giữ
// cổ phiếu nhận cổ tức hay gửi sổ 12 tháng thì tới hôm nay mỗi bên có bao nhiêu. Tỷ lệ từ `/api/stocks/{mã}/dividends-vs-deposit`;
// trang chỉ nhân với số vốn đang nhập (số vốn không gửi đi).
import { ChevronRight, RotateCcw } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { SetStatus } from "@/components/layout/StatusContext";
import { shortName } from "@/components/paper/board/boardModel";
import { Seg, SECONDARY_BTN } from "@/components/reading/bits";
import { cx } from "@/components/ui/Card";
import { ScrollEdges } from "@/components/ui/ScrollEdges";
import { ApiError, getDividendCompare } from "@/lib/api";
import {
  amountsOf, choiceFrom, choiceOf, choiceQuery, DEFAULT_CAPITAL, DEFAULT_CHOICE, DEFAULT_RATE, DIVIDEND_YEARS, MAX_CAPITAL, MAX_RATE, MIN_CAPITAL, OFFLINE_TEXT, parseCapital, parseRate, periodRows, pickSymbol, verdictOf,
  type DividendAmounts, type DividendChoice, type DividendCompare,
} from "@/lib/dividends";
import { fmtDate, fmtDec2, fmtGrowth, fmtInt, fmtMoney, fmtNum3, fmtPct2, fmtPnl, fmtRate, fmtRate3, fmtVndWords, fmtWeight } from "@/lib/format";
import { DIVIDEND_HREF } from "@/lib/market";
import { useScrollEdges } from "@/lib/useScrollEdges";
import { WORKSPACE_FONT_CLASS } from "@/lib/workspaceFont";
import { PeriodDrawer } from "./PeriodDrawer";
import { WealthChart } from "./WealthChart";

const tone = (v: number) => (v > 0 ? "text-pos" : v < 0 ? "text-neg" : "text-ref");
const CARD = "min-w-0 rounded-2xl border border-line bg-surface p-3.5 sm:p-[22px]", H2 = "m-0 text-lg font-semibold tracking-[-0.02em]";
const FIELD = "mt-1.5 h-10 w-full min-w-0 rounded-lg border bg-surface px-2.5 text-sm font-semibold text-fg outline-none focus:border-muted", LABEL = "block text-[13px] text-muted";
const words = (vnd: number) => fmtVndWords(vnd).replace(/(triệu|tỷ)\sđồng$/, "$1");

export function DividendView({ initial }: { initial: DividendCompare }) {
  const [view, setView] = useState(initial);
  const [want, setWant] = useState<DividendChoice>(() => choiceOf(initial));
  const [error, setError] = useState<{ text: string; /** hỏi lại có thể được: lỗi mạng, máy chủ bận */ retry: boolean } | null>(null);
  const [capital, setCapital] = useState(DEFAULT_CAPITAL);
  const [rate, setRate] = useState(initial.fixed_rate_pct ?? DEFAULT_RATE);
  const [resets, setResets] = useState(0);                 // đổi khóa hai ô nhập để chữ đang gõ dở về mặc định
  const ready = useRef(new Map([[choiceQuery(choiceOf(initial)), initial]]));
  const latest = useRef(want), running = useRef<AbortController | null>(null), timer = useRef<number | undefined>(undefined);
  useEffect(() => () => { running.current?.abort(); window.clearTimeout(timer.current); }, []);

  function show(v: DividendCompare) {
    setView(v);
    setError(null);
    window.history.replaceState(null, "", `${DIVIDEND_HREF}${choiceQuery(choiceOf(v))}`);
  }
  async function load(next: DividendChoice) {
    const key = choiceQuery(next), saved = ready.current.get(key);
    if (saved) return show(saved);
    const ctl = new AbortController();
    running.current = ctl;
    try {
      const v = await getDividendCompare(next, ctl.signal);
      ready.current.set(key, v);
      if (!ctl.signal.aborted) show(v);
    } catch (err) {
      if (ctl.signal.aborted) return;
      const down = !(err instanceof ApiError) || err.status === 503;
      setError({ text: down ? OFFLINE_TEXT : err.message, retry: down || err.status === 429 || err.status >= 500 });
    }
  }
  /** `wait`: đang gõ lãi suất thì chờ dừng tay rồi mới hỏi máy chủ */
  function change(patch: Partial<DividendChoice>, wait = 0) {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    running.current?.abort();
    window.clearTimeout(timer.current);
    setWant(next);
    setError(null);
    if (wait) timer.current = window.setTimeout(() => void load(next), wait);
    else void load(next);
  }
  function reset() {
    setCapital(DEFAULT_CAPITAL);
    setRate(DEFAULT_RATE);
    setResets((n) => n + 1);
    change(DEFAULT_CHOICE);
  }

  // Địa chỉ đổi mà không phải do trang này (mục menu, Quay lại): theo địa chỉ, như Thử nắm giữ
  const query = useSearchParams(), target = choiceQuery(choiceFrom((k) => query.get(k) ?? ""));
  const follow = useEffectEvent((q: string) => {
    if (q === choiceQuery(choiceOf(view))) return;
    const p = new URLSearchParams(q), c = choiceFrom((k) => p.get(k) ?? "");
    if (c.rate != null) { setRate(c.rate); setResets((n) => n + 1); }
    change(c);
  });
  // eslint-disable-next-line react-hooks/set-state-in-effect -- địa chỉ trang là nguồn ngoài, chỉ tải khi khác lựa chọn đang hiện
  useEffect(() => follow(target), [target]);

  const busy = !error && choiceQuery(want) !== choiceQuery(choiceOf(view));
  const a = useMemo(() => amountsOf(view, capital), [view, capital]);
  return (
    <div className={cx("wy-terminal mx-auto flex w-full max-w-[1200px] flex-col gap-4 pb-16 tabular-nums", WORKSPACE_FONT_CLASS)}>
      <SetStatus kind="ok" text={`Giá tới ${fmtDate(view.to)}`} />
      <div className="flex flex-wrap items-center justify-between gap-3.5">
        <div>
          <h1 className="m-0 text-2xl font-semibold tracking-[-0.03em] sm:text-[30px]">Cổ tức hay gửi tiết kiệm?</h1>
          <p className="mt-1 mb-0 text-[13px] text-muted">So sánh giá trị tài sản và dòng tiền từ cùng một số vốn ban đầu.</p>
        </div>
        <button type="button" onClick={reset} className={cx(SECONDARY_BTN, "gap-2 bg-surface")}><RotateCcw aria-hidden="true" className="size-4" />Đặt lại</button>
      </div>

      <div className="flex flex-wrap items-start gap-x-4 gap-y-3 rounded-2xl border border-line bg-surface px-3.5 py-3.5 sm:px-5 sm:py-4">
        <SelectField label="Cổ phiếu" className="min-w-[calc(50%-8px)] flex-[1.25] lg:min-w-[150px]" value={want.symbol} onValue={(symbol) => change(pickSymbol(view.symbols, symbol, want.years))}
          options={view.symbols.map((s) => { const name = shortName(s.name); return [s.symbol, name && name !== s.symbol ? `${s.symbol} · ${name}` : s.symbol]; })} />
        <TextField key={`cap${resets}`} label="Vốn ban đầu (đ)" className="min-w-[calc(50%-8px)] flex-1 lg:min-w-[146px]" value={capital} parse={parseCapital} format={fmtInt} onValue={setCapital}
          hint={`Từ ${words(MIN_CAPITAL)} tới ${words(MAX_CAPITAL)}, ví dụ 500tr.`} />
        <div className={cx(LABEL, "min-w-full flex-[1.65] sm:min-w-[240px]")}>
          <span>Thời gian nắm giữ</span>
          <div className="mt-1.5 [&_button]:min-h-[34px] [&_button]:flex-1 [&_button]:px-1.5 [&_button]:whitespace-nowrap max-sm:[&_button]:min-h-10 [&>div]:flex">
            <Seg label="Thời gian nắm giữ" value={String(want.years)} onChange={(y) => change({ years: Number(y) })} options={DIVIDEND_YEARS.map((y) => ({ id: String(y), label: `${y} năm` }))} />
          </div>
        </div>
        <SelectField label="Lãi suất 12 tháng" className="min-w-[calc(50%-8px)] flex-1 sm:min-w-[140px]" value={want.rate == null ? "big4" : "fixed"}
          onValue={(id) => change({ rate: id === "fixed" ? rate : null })} options={[["big4", "Big4 từng năm"], ["fixed", "Cố định"]]} />
        {want.rate != null && (
          <TextField key={`rate${resets}`} label="Lãi suất (%/năm)" className="min-w-[calc(50%-8px)] flex-1 sm:min-w-[110px]" value={rate} parse={parseRate} format={fmtNum3}
            onValue={(v) => { setRate(v); change({ rate: v }, 400); }} hint={`Từ 0 tới ${MAX_RATE}%.`} />
        )}
        <div className="flex gap-x-5 text-[13px] text-fg-2 max-xl:w-full xl:mt-4 xl:flex-col">
          <Check checked={want.reinvest} onChange={(reinvest) => change({ reinvest })}>Tái đầu tư</Check>
          <Check checked={want.tax} onChange={(tax) => change({ tax })}>Trừ thuế cổ tức {fmtRate(view.tax_pct)}</Check>
        </div>
      </div>

      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-neg-soft px-3.5 py-2.5 text-sm text-fg">
          <span>{error.text} Số liệu bên dưới vẫn theo lựa chọn trước: {[view.symbol, `${view.years} năm`, view.fixed_rate_pct == null ? "lãi suất Big4" : `lãi suất ${fmtNum3(view.fixed_rate_pct)}%`,
            `${view.reinvest ? "có" : "không"} tái đầu tư`, `${view.tax ? "có" : "không"} trừ thuế cổ tức`].join(", ")}.</span>
          {error.retry && <button type="button" className={SECONDARY_BTN} onClick={() => change({})}>Thử lại</button>}
        </div>
      )}
      <div aria-busy={busy} className={cx("flex flex-col gap-4 transition-opacity", busy && "opacity-50")}>
        <div className="grid gap-4 lg:grid-cols-[2.15fr_1fr]">
          <Wealth view={view} a={a} capital={capital} />
          <Breakdown view={view} a={a} />
        </div>
        <Periods view={view} capital={capital} />
        <Method view={view} />
      </div>
    </div>
  );
}

function SelectField({ label, className, value, options, onValue }: { label: string; className: string; value: string; options: string[][]; onValue: (v: string) => void }) {
  const id = useId();
  return (
    <div className={cx(LABEL, className)}>
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onValue(e.target.value)} className={cx(FIELD, "cursor-pointer border-line-strong pl-1.5! text-ellipsis")}>
        {options.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
      </select>
    </div>
  );
}

/** Ô nhập số: sai thì trang vẫn dùng số hợp lệ gần nhất và báo dưới ô, chỉ khi dừng tay hoặc rời ô để không nhảy trang lúc đang gõ;
 *  rời ô khi đúng thì viết lại cho gọn */
function TextField({ label, className, value, parse, format, onValue, hint }: {
  label: string; className: string; value: number; parse: (text: string) => number | null; format: (v: number) => string; onValue: (v: number) => void; hint: string;
}) {
  const id = useId(), [text, setText] = useState(() => format(value)), [bad, setBad] = useState(false), timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  /** Rời ô vẫn chờ một nhịp: hiện dòng báo ngay thì nút vừa bấm bị đẩy đi, mất lượt bấm */
  function check(next: string, wait: number) {
    const v = parse(next);
    window.clearTimeout(timer.current);
    if (v != null) setBad(false);
    else timer.current = window.setTimeout(() => setBad(true), wait);
    return v;
  }
  return (
    <div className={cx(LABEL, className)}>
      <label htmlFor={id}>{label}</label>
      <input id={id} type="text" inputMode="decimal" autoComplete="off" value={text} aria-invalid={bad} aria-describedby={bad ? `${id}h` : undefined}
        onChange={(e) => { setText(e.target.value); const v = check(e.target.value, 900); if (v != null) onValue(v); }}
        onBlur={() => { const v = check(text, 150); if (v != null) setText(format(v)); }} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        className={cx(FIELD, bad ? "border-neg" : "border-line-strong")} />
      {bad && <span id={`${id}h`} role="alert" className="mt-1 block text-xs text-neg">{hint} Đang tính theo {format(value)}.</span>}
    </div>
  );
}

const Check = ({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) => (
  <label className="flex min-h-10 cursor-pointer items-center gap-2 whitespace-nowrap xl:min-h-7">
    <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 flex-none cursor-pointer accent-dividend-stock" />{children}
  </label>
);

function Wealth({ view, a, capital }: { view: DividendCompare; a: DividendAmounts; capital: number }) {
  const long = Math.max(fmtMoney(a.total).length, fmtMoney(a.bank).length, fmtPnl(a.diff).length) > 14;      // từ 1 tỷ: chữ nhỏ hơn, điện thoại xếp một cột
  const size = long ? "text-[clamp(17px,1.45vw,20px)]" : "text-[clamp(20px,1.9vw,28px)]";
  const growth = (vnd: number) => `${fmtPct2((vnd / capital - 1) * 100)} so với vốn`;
  const metric = (name: ReactNode, value: string, color: string, note: string, className?: string) => (
    <div className={cx("min-w-0 not-first:border-l not-first:border-line not-first:pl-3 sm:not-first:pl-[8%]", className)}>
      <dt className="text-[13px] text-muted">{name}</dt>
      <dd className={cx("m-0 font-[650] tracking-[-0.03em] whitespace-nowrap", size, color)}>{value}</dd>
      <dd className="m-0 text-[13px] text-muted">{note}</dd>
    </div>
  );
  return (
    <section className={CARD} aria-labelledby="wealth-h">
      <div className="flex flex-wrap items-center justify-between gap-x-3.5 gap-y-1">
        <h2 id="wealth-h" className={H2}>Giá trị tài sản</h2>
        <span className="text-[13px] text-muted">{fmtDate(view.from)} – {fmtDate(view.to)}</span>
      </div>
      <dl aria-live="polite" className={cx("my-5 grid gap-x-3 gap-y-3 sm:grid-cols-3 sm:gap-x-0", long ? "grid-cols-1 max-sm:[&>div]:border-l-0! max-sm:[&>div]:pl-0!" : "grid-cols-2")}>
        {metric(<><Dot className="bg-dividend-stock" />{view.symbol} và cổ tức</>, fmtMoney(a.total), "text-dividend-stock", growth(a.total))}
        {metric(<><Dot className="bg-dividend-bank" />Gửi tiết kiệm</>, fmtMoney(a.bank), "text-dividend-bank", growth(a.bank))}
        {metric("Chênh lệch", fmtPnl(a.diff), tone(a.diff), a.diff < 0 ? "Tiết kiệm cao hơn" : a.diff > 0 ? "Cổ phiếu cao hơn" : "Bằng nhau", cx("max-sm:border-l-0! max-sm:pl-0!", !long && "max-sm:col-span-2"))}
      </dl>
      <WealthChart view={view} capital={capital} />
    </section>
  );
}

const Dot = ({ className }: { className: string }) => <i aria-hidden="true" className={cx("mr-[7px] inline-block size-2.5 rounded-full", className)} />;

function Breakdown({ view, a }: { view: DividendCompare; a: DividendAmounts }) {
  const verdict = verdictOf(view, a, words), most = Math.max(1, a.dividends, a.interest);
  const line = (name: string, vnd: number) => (
    <div className="flex items-baseline justify-between gap-3"><dt>{name}</dt><dd className={cx("m-0 font-semibold whitespace-nowrap", tone(vnd))}>{fmtPnl(vnd)}</dd></div>
  );
  const bar = (name: string, vnd: number, text: string, fill: string) => (
    <div>
      <div className="flex items-baseline justify-between gap-3 font-semibold"><span className={text}>{name}</span><span className="whitespace-nowrap">{fmtMoney(vnd)}</span></div>
      <div aria-hidden="true" className="mt-[7px] h-2 overflow-hidden rounded-[5px] bg-raised"><div className={cx("h-full rounded-[5px]", fill)} style={{ width: `${(100 * vnd) / most}%` }} /></div>
    </div>
  );
  return (
    <section className={CARD} aria-labelledby="breakdown-h">
      <div className="flex items-center justify-between gap-3">
        <h2 id="breakdown-h" className={H2}>Lãi, lỗ từ {view.symbol}</h2>
        <span className="rounded-full bg-dividend-soft px-2.5 py-1 text-xs font-semibold text-dividend-stock">{view.years} năm</span>
      </div>
      <dl className="mt-3 mb-0 grid gap-[11px] text-sm">
        {line("Biến động giá và phí", a.price)}
        {line(view.reinvest ? "Cổ tức và tái đầu tư" : "Cổ tức tiền mặt", a.income)}
        {line("Tổng lãi, lỗ", a.pnl)}
      </dl>
      <hr className="my-[18px] border-0 border-t border-line" />
      <h2 className={H2}>Dòng tiền tích lũy</h2>
      <div className="mt-3.5 grid gap-[15px] text-sm">
        {bar("Cổ tức tiền mặt", a.dividends, "text-dividend-stock", "bg-dividend-stock")}
        {bar("Lãi tiết kiệm", a.interest, "text-dividend-bank", "bg-dividend-bank")}
      </div>
      <div className="mt-[18px] rounded-[10px] bg-dividend-soft p-3.5 text-[13px] text-fg">
        <b className="text-sm font-semibold">{verdict.title}</b>
        <p className="mt-1 mb-0">{verdict.text}</p>
        <p className="mt-1.5 mb-0 text-fg-2">
          {a.pending > 0 && `Cổ tức gồm ${words(a.pending)} đang chờ trả, gần nhất là ngày ${fmtDate(view.stock.pending_day)}. `}
          {view.reinvest ? "Dòng tiền đã tính trong tài sản, không cộng lại." : "Tiền rút ra vẫn tính vào tổng tài sản."}
        </p>
      </div>
    </section>
  );
}

function Periods({ view, capital }: { view: DividendCompare; capital: number }) {
  const [unit, setUnit] = useState<"money" | "share">("money");
  const [open, setOpen] = useState<number | null>(null);      // dòng đang mở ngăn Cách tính
  const scroller = useRef<HTMLDivElement>(null), edges = useScrollEdges(scroller, `${unit}${capital}`);
  const th = "border-b border-line bg-sunken px-3 py-3 text-right text-[13px] font-medium text-muted first:text-left", td = "border-b border-line px-3 py-3 text-right first:text-left";
  const show = (vnd: number) => (unit === "money" ? fmtMoney(vnd) : fmtWeight((vnd / capital) * 100));
  const { rows, total } = periodRows(view, capital);
  const diff = (vnd: number) => (unit === "money" ? fmtPnl(vnd) : fmtPct2((vnd / capital) * 100));
  const missing = view.periods.some((p) => p.estimated);
  return (
    <section className={CARD} aria-labelledby="periods-h">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="periods-h" className={H2}>Dòng tiền từng năm</h2>
          <p className="mt-1 mb-0 text-[13px] text-muted">Mỗi kỳ kéo dài 12 tháng kể từ ngày mua. Cổ tức tính theo ngày giao dịch không hưởng quyền. Bấm một dòng để xem cách tính.</p>
          <p className="mt-1 mb-0 text-[13px] text-fg-2">
            {view.reinvest ? "Đang bật Tái đầu tư: cổ tức về thì mua thêm cổ phiếu, lãi tiết kiệm nhập vào gốc. Các số dưới đây không phải tiền mặt còn trong tay."
              : "Đang tắt Tái đầu tư: cổ tức tiền mặt và lãi tiết kiệm được giữ lại, không sinh lời thêm. Cổ phiếu được chia thêm vẫn giữ và nhận cổ tức các đợt sau."}
          </p>
        </div>
        <div className="[&_button]:whitespace-nowrap">
          <Seg label="Đơn vị của bảng" value={unit} onChange={setUnit} options={[{ id: "money", label: "Số tiền" }, { id: "share", label: "Tỷ lệ trên vốn" }]} />
        </div>
      </div>
      <div className="relative mt-3.5">
        <div ref={scroller} className="overflow-x-auto" tabIndex={0} role="group" aria-labelledby="periods-h">
          <table className="w-full border-collapse text-sm whitespace-nowrap">
            <thead><tr>{["Kỳ kết thúc", "Cổ tức tiền mặt", "Cổ tức cổ phiếu", "Số cổ phiếu cuối kỳ", "Lãi tiết kiệm", "Cổ tức trừ lãi", "Lãi suất sổ"].map((h) => <th key={h} scope="col" className={th}>{h}</th>)}</tr></thead>
            <tbody>
              {view.periods.map((p, i) => {
                const r = rows[i];
                return (
                  <tr key={p.to} className={cx("cursor-pointer transition-colors hover:bg-raised", i === open && "bg-raised")}
                    onClick={(e) => {
                      if (window.getSelection()?.type === "Range") return;                         // đang bôi đen để chép số
                      e.currentTarget.querySelector("button")?.focus({ preventScroll: true });     // đóng ngăn thì về đúng dòng này
                      setOpen(i);
                    }}>
                    <th scope="row" className={cx(td, "font-normal")}>
                      <button type="button" aria-haspopup="dialog" aria-label={`Cách tính kỳ kết thúc ${fmtDate(p.to)}`} className="inline-flex cursor-pointer items-center gap-1 rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dividend-stock">
                        {fmtDate(p.to)}<ChevronRight aria-hidden="true" className="size-3.5 text-muted" />
                      </button>
                    </th>
                    <td className={cx(td, "text-dividend-stock")}>{show(r.dividend)}</td>
                    <td className={cx(td, p.stock_pct > 0 ? "text-dividend-stock" : "text-muted")}>{fmtGrowth(p.stock_pct)}</td>
                    <td className={td}>{fmtDec2(r.shares)}</td>
                    <td className={cx(td, "text-dividend-bank")}>{show(r.interest)}</td>
                    <td className={cx(td, tone(r.gap))}>{diff(r.gap)}</td>
                    <td className={cx(td, "relative")}>{fmtRate3(p.rate_pct)}{p.estimated && <span className="absolute">*</span>}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-sunken font-semibold">
                <th scope="row" className={cx(td, "font-semibold")}>Tổng {view.years} năm</th>
                <td className={cx(td, "text-dividend-stock")}>{show(total.dividend)}</td>
                <td className={cx(td, total.stock_pct > 0 ? "text-dividend-stock" : "text-muted")}>{fmtGrowth(total.stock_pct)}</td>
                <td className={td}>{fmtDec2(total.shares)}</td>
                <td className={cx(td, "text-dividend-bank")}>{show(total.interest)}</td>
                <td className={cx(td, tone(total.gap))}>{diff(total.gap)}</td>
                <td className={td} />
              </tr>
            </tfoot>
          </table>
        </div>
        <ScrollEdges target={scroller} edges={edges} label="bảng" />
      </div>
      <p className="mt-2.5 mb-0 text-[13px] text-muted">Cổ tức cổ phiếu là % số cổ phiếu tăng thêm trong kỳ, đã nằm trong giá trị tài sản. Cổ tức trừ lãi chỉ tính tiền mặt.
        {" "}Số cổ phiếu cuối kỳ gồm cổ phiếu mua lúc đầu, được chia thêm{view.reinvest && " và mua thêm bằng cổ tức"}; dòng Tổng ghi số đang giữ, không cộng các năm.</p>
      {view.rights_days.length > 0 && (
        <p className="mt-2.5 mb-0 text-[13px] text-muted">
          {view.symbol} chốt quyền mua thêm cổ phiếu ngày {view.rights_days.map((d) => fmtDate(d)).join(", ")}. Trang coi như bạn bán quyền này ở giá lý thuyết rồi mua lại cổ phiếu, không tính là cổ tức.
        </p>
      )}
      {missing && <p className="mt-2.5 mb-0 text-[13px] text-muted">* Chưa tìm được lãi suất cuối năm 2017, tạm lấy mức cuối năm 2016.</p>}
      {open != null && view.periods[open] && <PeriodDrawer view={view} capital={capital} index={open} onIndex={setOpen} />}
    </section>
  );
}

function Method({ view }: { view: DividendCompare }) {
  return (
    <details className={cx(CARD, "group")}>
      <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between text-[13px] font-semibold text-fg-2 [&::-webkit-details-marker]:hidden">
        Dữ liệu và cách tính
        <span aria-hidden="true" className="text-lg leading-none text-muted"><span className="group-open:hidden">+</span><span className="hidden group-open:inline">−</span></span>
      </summary>
      <div className="mt-3 grid max-w-[900px] gap-3 text-[13px] text-fg-2 [&_p]:m-0">
        <p>
          {view.reinvest ? `Cổ tức mua thêm cổ phiếu ở giá đóng cửa ngày tiền về, trừ phí mua ${fmtRate(view.fee_pct)}. Lãi nhập gốc mỗi 12 tháng.` : "Cổ tức và lãi được giữ bằng tiền mặt, không sinh lời thêm."}
          {" "}Tỷ lệ trên vốn lấy vốn ban đầu làm mẫu số. Biến động giá đã tính cổ phiếu được chia thêm.
        </p>
        <p>
          Ngày chia, ngày trả và mức cổ tức nhập tay từ nguồn công khai, đã đối chiếu với giá tham chiếu trên sàn. Giá là giá giao dịch thật, không phải giá đã điều chỉnh. Mô phỏng cho mua cổ phiếu lẻ
          và chưa bán ở cuối kỳ, nên chưa có phí bán và thuế bán. Thuế {fmtRate(view.tax_pct)} chỉ trừ vào cổ tức tiền mặt; lãi tiết kiệm không chịu thuế. Tài sản gồm cả cổ tức đang chờ trả.
        </p>
        <p>
          Lãi suất Big4 là bình quân niêm yết kỳ hạn 12 tháng của Vietcombank, BIDV, VietinBank và Agribank vào cuối năm gần ngày mở sổ nhất; cuối 2016 chỉ có số của Vietcombank và Agribank. Lãi được chia đều
          theo ngày trong kỳ để vẽ đường tiết kiệm. Kết quả quá khứ không cho biết kết quả sau này. Không phải khuyến nghị mua bán.
        </p>
      </div>
    </details>
  );
}
