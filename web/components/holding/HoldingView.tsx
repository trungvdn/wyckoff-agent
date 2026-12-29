"use client";

// Thử nắm giữ `/thu-nam-giu` (docs/holding-test.md), dựng theo mockup thu-nam-giu-pro ngày 29/12/2026: bỏ một số vốn vào một mã rồi giữ
// một thời gian thì trước đây phải chịu những gì. Tỷ lệ từ `/api/stocks/{mã}/holding`; trang chỉ nhân với số vốn đang nhập (không gửi đi).
import { useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { SetStatus } from "@/components/layout/StatusContext";
import { shortName } from "@/components/paper/board/boardModel";
import { SECONDARY_BTN } from "@/components/reading/bits";
import { SymbolSearch } from "@/components/search/SymbolSearch";
import { cx } from "@/components/ui/Card";
import { ApiError, getHolding } from "@/lib/api";
import { fmtDate, fmtInt, fmtMoney, fmtPct2, fmtPctInt, fmtRate, fmtShare1 } from "@/lib/format";
import { amountOf, crossAt, MAX_MONEY, MIN_MONEY, parseMoney, pathOf, sessionsToSell, type HoldingData, type HoldingStats, type HoldingView as View } from "@/lib/holding";
import { HOLDING_HREF, holdingTarget } from "@/lib/market";
import { EntryChart } from "./EntryChart";
import { HeroArt } from "./HeroArt";
import css from "./Holding.module.css";
import { PathChart } from "./PathChart";
import { Pct, toneOf } from "./Pct";

const START_MONEY = 50_000_000, START_LOSS = 15;
const ICONS = {
  swap: "M3 7h17l-4-4M21 17H4l4 4", pie: "M21 12a9 9 0 1 1-9-9v9zM15 2v7h7a9 9 0 0 0-7-7", trend: "M2 18l7-8 4 4 8-10m-7 0h7v7", bars: "M4 20V10m6 10V4m6 16v-7m5 7V7",
  chart: "M3 4v16h18M6 14l4-5 4 3 6-8", shield: "M12 2l9 4v6q-1 7-9 10Q4 19 3 12V6zM8 12l3 3 5-6", pulse: "M3 12h5l3-9 4 18 3-9h3",
  table: "M3 4h18v16H3zM3 10h18M10 10v10", wallet: "M2 7h20v12H2zM5 7V4h14v3M16 12h6v3h-6z",
};
const Icon = ({ name }: { name: keyof typeof ICONS }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round" className={css.icon}><path d={ICONS[name]} /></svg>
);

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
  const stats = view.horizons.find((h) => h.sessions === view.sessions)?.stats, data = view.data, someReady = view.horizons.some((h) => h.stats);
  const fromTable = (sessions: number) => {
    void load(view.symbol, sessions);
    window.scrollTo(0, 0);
  };
  return (
    <div className={css.page}>
      <SetStatus kind="ok" text={`Giá tới ${fmtDate(view.as_of)}`} />
      <header className={cx(css.row, css.title)}>
        <div>
          <h1>Thử nắm giữ</h1>
          <p className={css.note}>{data && stats
            ? `${fmtInt(stats.entries)} ngày mua từ ${fmtDate(data.days[0])} đến ${fmtDate(data.days[stats.entries - 1])} · Giữ ${fmtInt(view.sessions)} phiên · Đã trừ phí và thuế`
            : `${view.symbol} có ${fmtInt(view.history)} phiên giá`}</p>
        </div>
        {someReady && <a href="#compare" className={css.compare}><Icon name="swap" />So sánh kỳ hạn</a>}
      </header>
      <div className={css.controls}>
        <div className={css.control}>
          <span>Mã cổ phiếu</span>
          <SymbolSearch onSelect={(s) => void load(s, want.sessions)} className={css.search}
            placeholder={`${want.symbol}${want.symbol === view.symbol && view.name ? ` · ${shortName(view.name).replace(/^Tập đoàn /, "")}` : ""}`} />
        </div>
        <div className={css.control}><span>Vốn giả định</span><MoneyInput onChange={setMoney} /></div>
        <div className={css.control}>
          <span>Thời gian giữ</span>
          <div role="group" aria-label="Thời gian giữ" className={css.seg}>
            {view.horizons.map((h) => <button key={h.sessions} type="button" aria-pressed={h.sessions === want.sessions} onClick={() => void load(want.symbol, h.sessions)}>{h.label}</button>)}
          </div>
        </div>
      </div>
      {error && (
        <div role="alert" className={css.alert}>
          <span>Không tải được {want.symbol}. {error} Số liệu bên dưới vẫn là của {view.symbol}, giữ {view.label}.</span>
          <button type="button" className={SECONDARY_BTN} onClick={() => void load(want.symbol, want.sessions)}>Thử lại</button>
        </div>
      )}
      <div aria-busy={busy} className={css.dim}>
        {data && stats ? (
          <>
            <Cover view={view} data={data} stats={stats} money={money} />
            <Entries view={view} data={data} money={money} loss={loss} onLoss={setLoss} at={at ?? data.ret.length - 1} onPick={setAt} />
            <Horizons view={view} onPick={fromTable} />
            <Exit symbol={view.symbol} data={data} money={money} />
            <Limits view={view} data={data} stats={stats} money={money} />
          </>
        ) : (
          <>
            <section className={css.panel}>
              <h2>{view.symbol} chưa đủ dữ liệu để thử giữ {view.label}</h2>
              <p className="mt-2! text-fg-2">Mã này mới có {fmtInt(view.history)} phiên giá, cần thêm ít nhất {fmtInt(view.sessions + 250 - view.history)} phiên. {someReady ? "Chọn thời gian giữ ngắn hơn hoặc một mã khác." : "Chọn một mã khác."}</p>
            </section>
            {someReady && <Horizons view={view} onPick={fromTable} />}
          </>
        )}
      </div>
    </div>
  );
}

/** Ô số vốn: chỉ nhận số trong khoảng cho phép; rời ô khi còn sai thì trở lại số hợp lệ gần nhất */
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
    <div className={css.field} data-bad={bad}>
      <input type="text" inputMode="numeric" autoComplete="off" aria-label="Vốn giả định, đồng" aria-invalid={bad} aria-describedby={bad ? "holding-money-hint" : undefined} value={text}
        onChange={(e) => type(e.currentTarget)} onBlur={() => bad && setText(fmtInt(valid))} />
      <small>VND</small>
      {bad && <span id="holding-money-hint" className={css.hint}>Từ {fmtMoney(MIN_MONEY)} tới {fmtMoney(MAX_MONEY)}</span>}
    </div>
  );
}

/** Khung đầu: lỗ sâu nhất trung vị bằng tiền và ba số chính */
function Cover({ view, data, stats, money }: { view: View; data: HoldingData; stats: HoldingStats; money: number }) {
  const wins = useMemo(() => data.ret.filter((v) => v > 0).length, [data]);
  return (
    <section className={cx(css.panel, css.cover)} aria-label="Kết quả chính">
      <div className={css.hero} aria-live="polite">
        <HeroArt className={css.art} />
        <div className={css.kicker}><span>{view.symbol}<i>/</i>Giữ {view.label}<i>·</i>Lỗ sâu nhất (trung vị)</span></div>
        <div className={css.big}><strong>{fmtMoney(-amountOf(money, stats.low_median))}</strong><span>{fmtPct2(stats.low_median)}</span></div>
        <p>Trong <strong>một nửa số lần mua</strong>, khoản lỗ từng chạm hoặc vượt mức này.</p>
      </div>
      <div className={css.metrics}>
        <Metric icon="pie" name="Tỷ lệ có lãi" value={fmtShare1(stats.win_pct)} note={`${fmtInt(wins)} lần`} tone={css.up} />
        <Metric icon="trend" name="Lợi nhuận trung vị" value={fmtPct2(stats.median)} note={fmtMoney(amountOf(money, stats.median), true)} tone={toneOf(stats.median)} />
        <Metric icon="bars" name="Vượt VN-Index" value={fmtShare1(stats.beat_pct)} note="số lần mua" tone={css.blue} />
      </div>
    </section>
  );
}

const Metric = ({ icon, name, value, note, tone }: { icon: keyof typeof ICONS; name: string; value: string; note: string; tone?: string }) => (
  <div className={css.metric}>
    <div className={cx(css.ico, tone)}><Icon name={icon} /></div>
    <div><div className={css.name}>{name}</div><div className={cx(css.value, tone)}>{value}<small>{note}</small></div></div>
  </div>
);

function Entries({ view, data, money, loss, onLoss, at, onPick }: {
  view: View; data: HoldingData; money: number; loss: number; onLoss: (v: number) => void; at: number; onPick: (i: number) => void;
}) {
  const { symbol, sessions: n, cost } = view, bought = fmtDate(data.days[at]);
  const path = useMemo(() => pathOf(data.close, at, n, cost), [data, at, n, cost]);
  const index = useMemo(() => (data.index ? pathOf(data.index, at, n, cost) : null), [data, at, n, cost]);
  const cross = crossAt(path, loss);
  const picks = [["Tệ nhất", data.picks.worst], ["Ở giữa", data.picks.middle], ["Tốt nhất", data.picks.best], ["Gần nhất", data.ret.length - 1]] as const;
  return (
    <>
      <div className={css.grid}>
        <section className={css.panel} aria-labelledby="entries-h">
          <div className={cx(css.row, css.head)}>
            <h2 id="entries-h"><Icon name="chart" />Kết quả theo ngày mua</h2>
            <div role="group" aria-label="Chọn nhanh lần mua" className={cx(css.seg, css.tabs)}>
              {picks.map(([name, i]) => <button key={name} type="button" aria-pressed={at === i} onClick={() => onPick(i)}>{name}</button>)}
            </div>
          </div>
          <div className={css.legend}>
            <small><i className={cx(css.dot, css.up)} />Có lãi</small><small><i className={cx(css.dot, css.down)} />Bị lỗ</small>
            <small className="ml-auto">{bought}<Pct value={data.ret[at]} className="ml-3" /></small>
          </div>
          <EntryChart data={data} loss={loss} at={at} onPick={onPick} />
          <div className={cx(css.row, css.sub)}><small>Chọn một điểm để xem diễn biến bên dưới</small><a href="#detail">{bought} ↓</a></div>
        </section>
        <Tolerance data={data} money={money} loss={loss} onLoss={onLoss} />
      </div>

      <section id="detail" className={cx(css.panel, css.anchor)} aria-labelledby="path-h">
        <div className={cx(css.row, css.head)}>
          <h2 id="path-h"><Icon name="pulse" />Diễn biến lần mua đã chọn</h2>
          <span className={css.tag}>{bought} → {fmtDate(data.days[at + n])}</span>
        </div>
        <div className={css.details}>
          <div>
            <div className={css.legend}>
              <small><i className={cx(css.dot, css.blue)} />{symbol}</small>{index && <small><i className={cx(css.dot, css.note)} />VN-Index</small>}<small>Vùng giữa 80% số lần mua</small>
            </div>
            <PathChart label={`Diễn biến lần mua ${symbol} ngày ${bought}`} path={path} index={index} band={data.band} loss={loss} />
          </div>
          <dl className={css.facts}>
            <Fact name="Lãi/lỗ khi bán"><Pct value={data.ret[at]} /></Fact>
            <Fact name="Quy đổi ra tiền">{fmtMoney(amountOf(money, data.ret[at]), true)}</Fact>
            <Fact name={data.low_at[at] ? `Lỗ sâu nhất · phiên ${fmtInt(data.low_at[at])}` : "Lỗ sâu nhất · ngay lúc mua"}><Pct value={data.low[at]} /></Fact>
            <Fact name={`Chạm ngưỡng ${fmtPctInt(loss)}`}>{cross == null ? "Không chạm" : `Phiên ${fmtInt(cross)}`}</Fact>
            {data.vs && <Fact name="VN-Index"><Pct value={data.vs[at]} /></Fact>}
          </dl>
        </div>
      </section>
    </>
  );
}

const Fact = ({ name, children }: { name: string; children: ReactNode }) => <div><dt>{name}</dt><dd>{children}</dd></div>;

function Tolerance({ data, money, loss, onLoss }: { data: HoldingData; money: number; loss: number; onLoss: (v: number) => void }) {
  const steps = data.tolerance, t = steps.find((r) => r.loss === loss) ?? steps[0], min = steps[0].loss, max = steps[steps.length - 1].loss;
  const level = fmtPctInt(loss);
  return (
    <section className={cx(css.panel, css.risk)} aria-labelledby="risk-h">
      <h2 id="risk-h"><Icon name="shield" />Ngưỡng lỗ chịu được</h2>
      <div className={css.row}><div className={cx(css.value, css.gold)}>{level}</div><strong>{fmtMoney(amountOf(money, loss))}</strong></div>
      <input type="range" min={min} max={max} step={1} value={loss} onChange={(e) => onLoss(Number(e.target.value))} aria-label="Ngưỡng lỗ" aria-valuetext={`${level}, ${fmtMoney(amountOf(money, loss))}`}
        className={css.range} style={{ "--q": `${((loss - min) / (max - min)) * 100}%` } as CSSProperties} />
      <div className={css.row}><small>{fmtPctInt(min)}</small><small>{fmtPctInt(max)}</small></div>
      <div className={css.gauge}>
        <div className={css.ring} style={{ "--stop": `${t.hit_pct}%` } as CSSProperties}><strong>{fmtShare1(t.hit_pct)}</strong></div>
        <div><strong>Đã chạm ngưỡng</strong><p>{fmtInt(t.hits)} trên {fmtInt(data.ret.length)} lần mua từng lỗ từ {level}.</p></div>
      </div>
      <small>Kết quả cuối kỳ của {fmtInt(t.hits)} lần chạm ngưỡng</small>
      <div className={cx(css.row, css.line)}><span>Quay lại có lãi</span><strong className={css.up}>{fmtShare1(t.recovered_pct)}</strong></div>
      <div className={cx(css.row, css.line)}><span>Vẫn lỗ từ {level} trở lên</span><strong className={css.down}>{fmtShare1(t.deeper_pct)}</strong></div>
      <p className={cx(css.note, "mt-1!")}>{t.hits ? `Còn lại hòa vốn hoặc lỗ dưới ${level}.` : "Chưa có lần nào chạm ngưỡng."}</p>
    </section>
  );
}

function Horizons({ view, onPick }: { view: View; onPick: (sessions: number) => void }) {
  return (
    <section id="compare" className={cx(css.panel, css.anchor)} aria-labelledby="compare-h">
      <h2 id="compare-h"><Icon name="table" />So sánh thời gian giữ</h2>
      <p className={cx(css.note, "mt-1!")}>Chọn một hàng để xem lại toàn bộ kết quả theo kỳ hạn đó.</p>
      <div className={css.scroll}>
        <table>
          <thead><tr>{["Thời gian giữ", "Có lãi", "Mốc 10% thấp nhất", "Trung vị", "Mốc 10% cao nhất", "Lỗ sâu nhất (trung vị)", "Vượt VN-Index"].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
          <tbody>
            {view.horizons.map(({ sessions, label, stats: s }) => {
              const on = sessions === view.sessions;
              // Bấm đâu trên hàng cũng chọn; nút ở cột đầu cho bàn phím, trình đọc màn hình (sự kiện nổi lên hàng)
              return s ? (
                <tr key={sessions} data-on={on} className={css.pick} onClick={() => onPick(sessions)}>
                  <th scope="row"><button type="button" aria-current={on || undefined}>{label}</button></th>
                  <td>{fmtShare1(s.win_pct)}</td><td><Pct value={s.p10} /></td><td><Pct value={s.median} /></td><td><Pct value={s.p90} /></td><td><Pct value={s.low_median} /></td><td>{fmtShare1(s.beat_pct)}</td>
                </tr>
              ) : <tr key={sessions} data-on={on}><th scope="row">{label}</th><td colSpan={6} className={css.note}>Chưa đủ dữ liệu</td></tr>;
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Exit({ symbol, data, money }: { symbol: string; data: HoldingData; money: number }) {
  const { limit, settle, liquidity_pct, per_session_vnd } = data.exit, need = sessionsToSell(money, per_session_vnd);
  return (
    <section className={css.panel} aria-labelledby="exit-h">
      <h2 id="exit-h"><Icon name="wallet" />Khả năng bán ra</h2>
      <div className={css.cols}>
        <div>
          <small>Ước tính thời gian bán hết</small><strong>{need == null ? "Không có khớp lệnh" : `${fmtInt(need)} phiên`}</strong>
          <p className={css.note}>{need == null ? `${symbol} gần như không có giao dịch trong 20 phiên gần nhất.` : `Với ${fmtRate(liquidity_pct)} giá trị khớp trung vị 20 phiên gần nhất.`}</p>
        </div>
        <div>
          <small>Chuỗi giảm hết biên độ dài nhất</small><strong>{limit.sessions ? `${fmtInt(limit.sessions)} phiên` : "Chưa có phiên nào"}</strong>
          <p className={css.note}>{limit.sessions ? `Ước tính theo giá đóng cửa đến ${fmtDate(limit.day)}.` : `Từ ${fmtDate(data.days[0])} chưa có phiên nào giảm từ ${fmtRate(limit.pct)}.`}</p>
        </div>
        <div>
          <small>Mức giảm lớn nhất sau {settle.sessions} phiên</small><strong>{settle.change_pct < 0 ? <Pct value={settle.change_pct} /> : "Chưa từng giảm"}</strong>
          <p className={css.note}>{settle.change_pct < 0 ? `Mua ngày ${fmtDate(settle.day)}, chưa trừ chi phí.` : "Theo giá đóng cửa, chưa trừ chi phí."}</p>
        </div>
      </div>
    </section>
  );
}

function Limits({ view, data, stats, money }: { view: View; data: HoldingData; stats: HoldingStats; money: number }) {
  return (
    <details open className={css.foot}>
      <summary>Cách đọc kết quả</summary>
      <p className={css.note}>Các ngày mua gần nhau có thời gian giữ chồng lấn. {fmtInt(stats.entries)} ngày mua chỉ tương ứng khoảng {fmtInt(data.windows)} quãng {view.label} tách rời.{data.windows < 15 && " Mẫu nhỏ nên tỷ lệ còn rất thô."} Một nửa số lần mua từng lỗ ít nhất {fmtMoney(-amountOf(money, stats.low_median))} trong thời gian giữ.</p>
      <p className={css.note}>Giá đóng cửa đã điều chỉnh. Phí mỗi chiều {fmtRate(view.cost.fee_pct)}, thuế bán {fmtRate(view.cost.sell_tax_pct)}. Kết quả lịch sử không dự báo tương lai và không phải khuyến nghị giao dịch. Vốn giả định chỉ nằm trong trình duyệt.</p>
    </details>
  );
}
