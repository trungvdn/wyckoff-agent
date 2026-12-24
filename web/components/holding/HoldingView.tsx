"use client";

// Thử nắm giữ `/thu-nam-giu` (docs/holding-test.md, mockup duyệt ngày 24/12/2026): bỏ một số tiền vào một mã rồi giữ một thời gian
// thì trước đây phải chịu những gì. Tỷ lệ từ `/api/stocks/{mã}/holding`; trang chỉ nhân với số tiền đang nhập (số tiền không gửi đi).
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from "react";
import { SetStatus } from "@/components/layout/StatusContext";
import { shortName } from "@/components/paper/board/boardModel";
import { Seg, SECONDARY_BTN } from "@/components/reading/bits";
import { SymbolSearch } from "@/components/search/SymbolSearch";
import { cx } from "@/components/ui/Card";
import { ApiError, getHolding } from "@/lib/api";
import { fmtCompactVnd, fmtDate, fmtInt, fmtMoney, fmtPct, fmtPctInt, fmtPnl, fmtRate, fmtShare1 } from "@/lib/format";
import { amountOf, crossAt, MAX_MONEY, MIN_MONEY, parseMoney, pathOf, roundMoney, sessionsToSell, type HoldingData, type HoldingHorizon, type HoldingView as View } from "@/lib/holding";
import { HOLDING_HREF, holdingTarget, PAPER_HREF } from "@/lib/market";
import { WORKSPACE_FONT_CLASS } from "@/lib/workspaceFont";
import { EntryChart } from "./EntryChart";
import { PathChart } from "./PathChart";

const START_MONEY = 50_000_000, START_LOSS = 15;
const tone = (v: number) => (v > 0 ? "text-pos" : v < 0 ? "text-neg" : "text-ref");
const H2 = "m-0 text-[17px] font-semibold", SECTION = "border-t border-line pt-5", SUB = "m-0 text-[13px] text-muted";

export function HoldingView({ initial }: { initial: View }) {
  const [view, setView] = useState(initial);
  const [want, setWant] = useState<{ symbol: string; sessions: number }>({ symbol: initial.symbol, sessions: initial.sessions });
  const [error, setError] = useState<string | null>(null);
  const [money, setMoney] = useState(START_MONEY);
  const [loss, setLoss] = useState(START_LOSS);
  const [at, setAt] = useState<number | null>(null);      // null: lần mua gần nhất đã đủ thời gian giữ
  const cache = useRef(new Map([[`${initial.symbol}-${initial.sessions}`, initial]]));
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), []);

  function show(v: View) {
    setView(v);
    setAt(null);
    setError(null);
    window.history.replaceState(null, "", `${HOLDING_HREF}?ma=${v.symbol}&phien=${v.sessions}`);
  }
  async function load(symbol: string, sessions: number) {
    running.current?.abort();
    setWant({ symbol, sessions });
    setError(null);
    const key = `${symbol}-${sessions}`, ready = cache.current.get(key);
    if (ready) return show(ready);
    const ctl = new AbortController();
    running.current = ctl;
    try {
      const v = await getHolding(symbol, sessions, ctl.signal);
      cache.current.set(key, v);
      if (!ctl.signal.aborted) show(v);
    } catch (err) {
      if (!ctl.signal.aborted) setError(err instanceof ApiError ? err.message : "Mất kết nối tới máy chủ.");
    }
  }

  // Địa chỉ đổi mà không phải do trang này (mục menu, Quay lại): Next có thể dùng lại bản cũ với `initial` của mã khác, nên theo địa chỉ
  const query = useSearchParams(), target = holdingTarget(query.get("ma") ?? "", query.get("phien") ?? "");
  const follow = useEffectEvent((symbol: string, sessions: number) => {
    if (symbol !== view.symbol || sessions !== view.sessions) void load(symbol, sessions);
  });
  // eslint-disable-next-line react-hooks/set-state-in-effect -- địa chỉ trang là nguồn ngoài, chỉ tải khi khác mã đang hiện
  useEffect(() => follow(target.symbol, target.sessions), [target.symbol, target.sessions]);

  const busy = !error && (want.symbol !== view.symbol || want.sessions !== view.sessions);
  const stats = view.horizons.find((h) => h.sessions === view.sessions)?.stats;
  return (
    <div className={cx("wy-terminal mx-auto flex w-full max-w-[1240px] flex-col gap-6 pb-16 tabular-nums", WORKSPACE_FONT_CLASS)}>
      <SetStatus kind="ok" text={`Giá tới ${fmtDate(view.as_of)}`} />
      <div className="flex flex-wrap items-center gap-2.5 text-base text-fg-2">
        <span>Bỏ</span>
        <MoneyInput onChange={setMoney} />
        <span>đ vào</span>
        <SymbolSearch onSelect={(s) => void load(s, want.sessions)} placeholder={`${want.symbol}${want.symbol === view.symbol && view.name ? `  ${shortName(view.name).replace(/^Tập đoàn /, "")}` : ""}`}
          className="w-[280px]! max-sm:w-full! [&_input]:text-ellipsis [&_input]:placeholder:font-semibold [&_input]:placeholder:text-fg [&_input]:placeholder:opacity-100" />
        <span>và giữ</span>
        <div className="flex max-sm:w-full [&_button]:whitespace-nowrap max-sm:[&_button]:flex-1 max-sm:[&_button]:px-1 max-sm:[&>div]:w-full">
          <Seg label="Thời gian giữ" value={String(want.sessions)} onChange={(id) => void load(want.symbol, Number(id))}
            options={view.horizons.map((h) => ({ id: String(h.sessions), label: h.label }))} />
        </div>
      </div>
      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-neg-soft px-3.5 py-2.5 text-sm text-fg">
          <span>Không tải được {want.symbol}. {error} Số liệu bên dưới vẫn là của {view.symbol}, giữ {view.label}.</span>
          <button type="button" className={SECONDARY_BTN} onClick={() => void load(want.symbol, want.sessions)}>Thử lại</button>
        </div>
      )}
      <div aria-busy={busy} className={cx("flex flex-col gap-6 transition-opacity", busy && "opacity-50")}>
        {view.data && stats ? (
          <>
            <header>
              <h1 aria-live="polite" className="m-0 max-w-[880px] text-[22px] leading-[1.28] font-semibold tracking-[-0.015em] text-balance sm:text-[29px]">
                Mua {view.symbol} rồi giữ {view.label}: {fmtPctInt(stats.win_pct)} số lần có lãi. Một nửa số lần, có lúc bạn lỗ từ {fmtMoney(roundMoney(amountOf(money, -stats.low_median)))} trở lên.
              </h1>
              <p className="mt-1.5 mb-0 max-w-[76ch] text-sm text-fg-2">
                Tính trên {fmtInt(stats.entries)} ngày mua, từ {fmtDate(view.data.days[0])} tới {fmtDate(view.data.days[stats.entries - 1])}. Ở giữa là {fmtPct(stats.median)}; cứ 10 lần có 1 lần kết thúc ở {fmtPct(stats.p10)} hoặc tệ hơn.
              </p>
            </header>
            <Entries view={view} data={view.data} money={money} loss={loss} onLoss={setLoss} at={at ?? view.data.ret.length - 1} onPick={setAt} />
            <Horizons view={view} onPick={(n) => void load(view.symbol, n)} />
            <Exit symbol={view.symbol} data={view.data} money={money} />
            <Limits view={view} data={view.data} entries={stats.entries} />
          </>
        ) : (
          <>
            <header>
              <h1 className="m-0 max-w-[880px] text-[22px] leading-[1.28] font-semibold tracking-[-0.015em] text-balance sm:text-[29px]">{view.symbol} chưa đủ dữ liệu để thử giữ {view.label}.</h1>
              <p className="mt-1.5 mb-0 max-w-[76ch] text-sm text-fg-2">Mã này mới có {fmtInt(view.history)} phiên giá, cần thêm ít nhất {fmtInt(view.sessions + 250 - view.history)} phiên. {view.horizons.some((h) => h.stats) ? "Chọn thời gian giữ ngắn hơn hoặc một mã khác." : "Chọn một mã khác."}</p>
            </header>
            {view.horizons.some((h) => h.stats) && <Horizons view={view} onPick={(n) => void load(view.symbol, n)} />}
          </>
        )}
      </div>
    </div>
  );
}

/** Ô số tiền: chỉ nhận số trong khoảng cho phép; rời ô khi còn sai thì trở lại số hợp lệ gần nhất */
function MoneyInput({ onChange }: { onChange: (vnd: number) => void }) {
  const [text, setText] = useState(fmtInt(START_MONEY));
  const [valid, setValid] = useState(START_MONEY);
  const bad = parseMoney(text) == null;
  function type(el: HTMLInputElement) {
    const digits = el.value.replace(/\D/g, "").slice(0, 12), shown = digits ? fmtInt(Number(digits)) : "";
    // Thêm dấu chấm làm con trỏ nhảy về cuối: đặt lại sau đúng số chữ số đứng trước nó
    let left = el.value.slice(0, el.selectionStart ?? el.value.length).replace(/\D/g, "").length, caret = 0;
    for (; left > 0 && caret < shown.length; caret++) if (/\d/.test(shown[caret])) left--;
    el.value = shown;
    el.setSelectionRange(caret, caret);
    setText(shown);
    const v = parseMoney(digits);
    if (v != null) { setValid(v); onChange(v); }
  }
  return (
    <span className="relative">
      <input type="text" inputMode="numeric" autoComplete="off" aria-label="Số tiền, đồng" aria-invalid={bad} aria-describedby={bad ? "holding-money-hint" : undefined} value={text}
        onChange={(e) => type(e.currentTarget)} onBlur={() => bad && setText(fmtInt(valid))}
        className={cx("h-10 w-[150px] rounded-lg border bg-sunken px-3 text-right font-semibold text-fg outline-none focus:border-muted", bad ? "border-neg" : "border-line-strong")} />
      {bad && <span id="holding-money-hint" className="absolute top-full left-0 z-10 mt-1 rounded-md bg-raised px-2 py-1 text-xs whitespace-nowrap text-fg">Từ {fmtMoney(MIN_MONEY)} tới {fmtMoney(MAX_MONEY)}</span>}
    </span>
  );
}

function Entries({ view, data, money, loss, onLoss, at, onPick }: {
  view: View; data: HoldingData; money: number; loss: number; onLoss: (v: number) => void; at: number; onPick: (i: number) => void;
}) {
  const { symbol, sessions: n, cost } = view, t = data.tolerance.find((r) => r.loss === loss) ?? data.tolerance[0];
  const path = useMemo(() => pathOf(data.close, at, n, cost), [data, at, n, cost]);
  const index = useMemo(() => (data.index ? pathOf(data.index, at, n, cost) : null), [data, at, n, cost]);
  const ret = data.ret[at], low = data.low[at], cross = crossAt(path, loss), bought = fmtDate(data.days[at]);
  const pnl = (pct: number) => <span className={tone(pct)}>{fmtPnl(amountOf(money, pct), pct)}</span>;
  return (
    <>
      <section className={SECTION} aria-labelledby="entries-h">
        <div className="mb-4 grid items-center gap-x-10 gap-y-3 md:grid-cols-[minmax(260px,340px)_1fr]">
          <div>
            <label htmlFor="holding-loss" className="flex justify-between font-semibold"><span>Mức lỗ tôi chịu được</span><span>{fmtPctInt(loss)} = {fmtMoney(amountOf(money, loss))}</span></label>
            <input id="holding-loss" type="range" min={data.tolerance[0].loss} max={data.tolerance[data.tolerance.length - 1].loss} step={1} value={loss} onChange={(e) => onLoss(Number(e.target.value))}
              aria-valuetext={`${fmtPctInt(loss)}, ${fmtMoney(amountOf(money, loss))}`} className="mt-1 h-8 w-full cursor-pointer accent-fg max-sm:h-11" />
          </div>
          <p aria-live="polite" className="m-0 min-h-[72px] max-w-[70ch] text-base text-fg-2 md:min-h-12 [&_b]:font-semibold [&_b]:text-fg">
            {t.hits ? <><b>{fmtPctInt(t.hit_pct)} số lần</b> có lúc lỗ quá mức này. Trong những lần đó, tới ngày bán: <b>{fmtPctInt(t.recovered_pct)}</b> về có lãi, <b>{fmtPctInt(t.deeper_pct)}</b> vẫn lỗ từ {fmtPctInt(loss)} trở lên.</>
              : `Chưa lần nào lỗ tới mức này trong ${view.label}.`}
          </p>
        </div>
        <div className="mb-2.5 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div>
            <h2 id="entries-h" className={H2}>Mua vào từng ngày thì sao</h2>
            <p className={SUB}>Mỗi vị trí theo chiều ngang là một ngày mua. Rê hoặc chạm để xem lần mua đó.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {([["Lần tệ nhất", data.picks.worst], ["Lần ở giữa", data.picks.middle], ["Lần tốt nhất", data.picks.best], ["Lần gần nhất", data.ret.length - 1]] as const).map(([name, i]) => (
              <button key={name} type="button" onClick={() => onPick(i)} className={cx(SECONDARY_BTN, "font-normal!")}>{name}</button>
            ))}
          </div>
        </div>
        <EntryChart data={data} loss={loss} at={at} onPick={onPick} />
      </section>

      <section className={cx(SECTION, "grid gap-x-9 gap-y-4 md:grid-cols-[minmax(0,1fr)_330px]")} aria-labelledby="path-h">
        <div className="min-w-0">
          <h2 id="path-h" className={H2}>Lần mua ngày {bought}</h2>
          <div className="mt-1.5 mb-1.5 flex flex-wrap gap-x-[18px] gap-y-1 text-[13px] text-fg-2">
            <Key className="h-[3px] bg-market-rest">{symbol}</Key>
            {index && <Key className="h-[3px] bg-muted">VN-Index, cùng số tiền</Key>}
            <Key className="h-2.5 bg-market-rest/25">Ở mỗi phiên, 8 trong 10 lần mua nằm trong vùng này</Key>
          </div>
          <PathChart label={`Đường đi của lần mua ${symbol} ngày ${bought}`} path={path} index={index} band={data.band} lowAt={data.low_at[at]} loss={loss} />
        </div>
        <dl className="m-0">
          <Fact name={`Bán ngày ${fmtDate(data.days[at + n])}`}>{pnl(ret)}</Fact>
          <Fact name={data.low_at[at] ? `Lúc sâu nhất, phiên thứ ${data.low_at[at]}` : "Lúc sâu nhất, ngay lúc mua"}>{pnl(low)}</Fact>
          <Fact name={`Mức chịu được ${fmtPctInt(loss)}`}>
            {cross == null ? "Không chạm" : <>Vượt ở phiên thứ {cross} <small className="text-[13px] font-normal text-fg-2">{cross === n ? "là ngày bán" : ret > 0 ? "rồi về có lãi" : ret > path[cross] ? "rồi lỗ ít hơn lúc đó" : "rồi lỗ sâu hơn nữa"}</small></>}
          </Fact>
          {data.vs && <Fact name="Cùng tiền vào VN-Index">{pnl(data.vs[at])}</Fact>}
        </dl>
      </section>
    </>
  );
}

const Key = ({ className, children }: { className: string; children: ReactNode }) => (
  <span><i aria-hidden="true" className={cx("mr-[7px] inline-block w-4 rounded-sm align-middle", className)} />{children}</span>
);

const Fact = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className="border-b border-grid py-2.5"><dt className="text-[13px] text-muted">{name}</dt><dd className="m-0 mt-px text-base font-semibold">{children}</dd></div>
);

function Horizons({ view, onPick }: { view: View; onPick: (sessions: number) => void }) {
  const th = "border-b border-line py-[7px] pl-2 text-right align-bottom text-xs font-medium text-muted sm:pl-3.5", td = "h-11 border-b border-grid pl-2 text-right text-[13px] whitespace-nowrap sm:pl-3.5 sm:text-sm";
  const cells = (s: NonNullable<HoldingHorizon["stats"]>) => (
    <>
      <td className={td}>{fmtPctInt(s.win_pct)}</td><td className={td}>{fmtPct(s.p10)}</td><td className={td}>{fmtPct(s.median)}</td><td className={cx(td, "max-md:hidden")}>{fmtPct(s.p90)}</td>
      <td className={cx(td, "max-md:pr-2.5")}>{fmtShare1(-s.low_median)}</td><td className={cx(td, "pr-2.5 max-md:hidden")}>{fmtPctInt(s.beat_pct)}</td>
    </>
  );
  return (
    <section className={SECTION} aria-labelledby="longer-h">
      <h2 id="longer-h" className={H2}>Giữ lâu hơn có đỡ hơn không</h2>
      <p className={cx(SUB, "mb-2.5")}>Cùng mã, đã trừ phí mua, phí bán và thuế bán.</p>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th scope="col" className={cx(th, "pl-2.5! text-left!")}>Thời gian giữ</th><th scope="col" className={th}>Số lần có lãi</th>
            <th scope="col" className={th}>10% lần kém nhất<br />từ mức này trở xuống</th><th scope="col" className={th}>Lần ở giữa</th><th scope="col" className={cx(th, "max-md:hidden")}>10% lần tốt nhất<br />từ mức này trở lên</th>
            <th scope="col" className={cx(th, "max-md:pr-2.5")}>Một nửa số lần<br />từng lỗ ít nhất</th><th scope="col" className={cx(th, "pr-2.5 max-md:hidden")}>Hơn VN-Index</th>
          </tr>
        </thead>
        <tbody>
          {view.horizons.map((h) => {
            const on = h.sessions === view.sessions;
            return (
              <tr key={h.sessions} className={cx(on && "bg-sunken font-semibold")}>
                <th scope="row" className={cx(td, "pl-2.5! text-left!", on ? "font-semibold" : "font-normal")}>
                  {h.stats ? <button type="button" aria-current={on || undefined} onClick={() => onPick(h.sessions)} className="min-h-11 cursor-pointer underline decoration-line-strong underline-offset-4 hover:decoration-fg">{h.label}</button> : <span className="text-muted">{h.label}</span>}
                </th>
                {h.stats ? cells(h.stats) : <td colSpan={6} className={cx(td, "pr-2.5 text-muted")}>Chưa đủ dữ liệu</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function Exit({ symbol, data, money }: { symbol: string; data: HoldingData; money: number }) {
  const { limit, settle, traded_vnd, liquidity_pct, per_session_vnd } = data.exit, need = sessionsToSell(money, per_session_vnd);
  return (
    <section className={SECTION} aria-labelledby="exit-h">
      <h2 id="exit-h" className={cx(H2, "mb-3")}>Lúc muốn bán</h2>
      <div className="grid gap-x-7 gap-y-5 md:grid-cols-3">
        <Risk name={`Bán hết ${fmtMoney(money)}`} value={need == null ? "Không có khớp lệnh" : need === 1 ? "Trong một phiên" : `${fmtInt(need)} phiên`}>
          {need == null ? `${symbol} gần như không có giao dịch trong 20 phiên gần nhất.` : <>Nếu chỉ chiếm {fmtRate(liquidity_pct)} giá trị khớp. {symbol} khớp khoảng {fmtCompactVnd(roundMoney3(traded_vnd), true)}{traded_vnd >= 1e6 && " đồng"} mỗi phiên trong 20 phiên gần nhất.</>}
        </Risk>
        <Risk name="Chuỗi giảm hết biên độ dài nhất" value={limit.sessions ? `${fmtInt(limit.sessions)} phiên liền` : "Chưa có phiên nào"}>
          {limit.sessions ? <>Tới {fmtDate(limit.day)}, giá mất {fmtShare1(-(limit.change_pct ?? 0))}. Những phiên như vậy (giảm từ {fmtRate(limit.pct)}) thường không có người mua để bán ra.</> : <>Từ {fmtDate(data.days[0])} chưa có phiên nào giảm từ {fmtRate(limit.pct)}.</>}
        </Risk>
        <Risk name="Cổ phiếu chưa về, chưa bán được" value={settle.change_pct < 0 ? `Mất tới ${fmtShare1(-settle.change_pct)} sau ${settle.sessions} phiên` : `Chưa từng giảm sau ${settle.sessions} phiên`}>
          {settle.change_pct < 0 && <>Lần mua {fmtDate(settle.day)}. </>}Mua hôm nay thì sớm nhất chiều ngày T+{settle.sessions} mới bán được.
        </Risk>
      </div>
    </section>
  );
}

/** Giá trị khớp viết ba chữ số có nghĩa: 282649760000 -> 283000000000 */
function roundMoney3(vnd: number): number {
  const step = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, vnd))) - 2);
  return Math.round(vnd / step) * step;
}

const Risk = ({ name, value, children }: { name: string; value: string; children: ReactNode }) => (
  <div><p className={SUB}>{name}</p><p className="mt-0.5 mb-[3px] text-xl font-semibold">{value}</p><p className="m-0 text-[13.5px] text-fg-2">{children}</p></div>
);

function Limits({ view, data, entries }: { view: View; data: HoldingData; entries: number }) {
  return (
    <section className={SECTION} aria-labelledby="limits-h">
      <h2 id="limits-h" className={cx(H2, "mb-2")}>Đọc số này thế nào cho đúng</h2>
      <div className="grid max-w-[86ch] gap-[7px] text-[13.5px] text-fg-2 [&_p]:m-0">
        <p>Các ngày mua gần nhau có kết quả gần giống nhau. {fmtInt(entries)} lần mua ở trên chỉ gồm khoảng {fmtInt(data.windows)} quãng {view.label} tách rời{data.windows < 15 && ", nên tỷ lệ phần trăm còn rất thô"}.</p>
        <p>Đây là chuyện đã xảy ra với {view.symbol}, không phải xác suất của lần mua sắp tới. Doanh nghiệp và thị trường đã khác trước.</p>
        <p>Giá đóng cửa đã điều chỉnh, phí {fmtRate(view.cost.fee_pct)} mỗi chiều, thuế bán {fmtRate(view.cost.sell_tax_pct)}. Không phải khuyến nghị mua bán.</p>
      </div>
      <Link href={`${PAPER_HREF}?ma=${view.symbol}`} className={cx(SECONDARY_BTN, "mt-[18px]")}>Thử mua {view.symbol} bằng vốn ảo</Link>
    </section>
  );
}
