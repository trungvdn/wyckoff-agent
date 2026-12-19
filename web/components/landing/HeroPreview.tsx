"use client";

// Mô phỏng trong bộ nhớ. Tiền và cổ phiếu chờ về chưa được tái sử dụng.
import { useState } from "react";
import { Bot, CircleCheck, Minus, Plus, RotateCcw, Send } from "lucide-react";
import { useSwipe } from "./useSwipe";
import { QuoteChart } from "./QuoteChart";
import { PRICE_STATE_CLS } from "@/components/paper/labels";
import { estimateOrder, LOT, quickQty } from "@/components/paper/estimate";
import { fmtBoardPrice, fmtInt, fmtMoney, fmtPct2 } from "@/lib/format";
import { DEMO_CAPITAL, DEMO_FEE_PCT, DEMO_QUOTES, DEMO_TAX_PCT } from "./landingData";
import { CARD, FOCUS, ModeBadge } from "./parts";

type Side = "buy" | "sell";
/** Giả định đang giữ sẵn 1.000 cổ phiếu mỗi mã để thử chiều Bán. */
const HELD = 1000;

type DemoOrder = {
  description: string;
  side: Side;
  symbol: string;
  qty: number;
  fee: number;
  total: number;
};

const STEP_BTN = `grid size-11 flex-none cursor-pointer place-items-center rounded-lg border border-line bg-surface text-fg-2 transition-colors duration-150 hover:border-line-strong hover:text-fg disabled:cursor-not-allowed disabled:opacity-40 lg:size-9 ${FOCUS}`;

export function HeroPreview({ capital }: { capital: number | null }) {
  const initial = capital ?? DEMO_CAPITAL;
  const [panel, setPanel] = useState(0);
  const [orders, setOrders] = useState<DemoOrder[]>([]);
  const ticket = panel === 1;
  const modes = ["Phân tích đa chiều", "Đặt lệnh thử"];
  if (orders.length) modes.push(`Sổ lệnh (${fmtInt(orders.length)})`);
  const swipe = useSwipe(panel, modes.length, setPanel);
  const [cash, setCash] = useState(initial);
  const [sold, setSold] = useState<Record<string, number>>({});
  const [symbol, setSymbol] = useState("HPG");
  const [side, setSide] = useState<Side>("buy");
  const [qty, setQty] = useState(500);
  const [placed, setPlaced] = useState<string | null>(null);
  const q = DEMO_QUOTES.find((x) => x.symbol === symbol) ?? DEMO_QUOTES[0];
  const est = estimateOrder(side, q.price, qty, DEMO_FEE_PCT, DEMO_TAX_PCT);
  const available = HELD - (sold[symbol] ?? 0);
  const max = side === "buy" ? quickQty("buy", 100, cash, q.price, 0, DEMO_FEE_PCT) : available;
  const over = qty > max;
  const change = (next: number) => { setQty(Math.max(LOT, next)); setPlaced(null); };
  function place() {
    if (over) return;
    if (side === "buy") setCash(cash - est.total);
    else setSold({ ...sold, [symbol]: HELD - available + qty });
    const description = `${side === "buy" ? "Mua" : "Bán"} ${fmtInt(qty)} ${q.symbol} giá ${fmtBoardPrice(q.price)}`;
    setOrders(previous => [{ description, symbol, side, qty, fee: est.fee + est.tax, total: est.total }, ...previous]);
    setPlaced(description);
  }

  function reset() {
    setOrders([]);
    if (panel === 2) setPanel(0);
    setCash(initial);
    setSold({});
    setSymbol("HPG");
    setSide("buy");
    change(500);
  }

  function selectSymbol(next: string) {
    setSymbol(next);
    setPlaced(null);
  }

  const status = placed ? `Đã ghi lệnh minh họa: ${placed}` : over
    ? side === "buy" ? `Vượt sức mua: tối đa ${fmtInt(max)} cổ phiếu` : `Chỉ có ${fmtInt(available)} cổ phiếu khả dụng`
    : "Bấm một mã trên bảng rồi thử đặt lệnh";

  return (
    <div className="relative mx-auto flex w-full p2p-terminal max-w-[550px] flex-col gap-3 ">
      {/* Thẻ chính: bảng giá và đặt lệnh */}
      <section aria-label="Bảng giá và đặt lệnh vốn ảo (minh họa)" className={`${CARD} relative z-10 overflow-hidden`}>
        <div className="flex h-12 items-center gap-2 border-b border-line px-4">
          <ModeBadge mode="paper" />
          <span className="text-xs whitespace-nowrap text-muted">Sức mua <b className="font-mono font-semibold text-fg tabular-nums">{fmtMoney(cash)}</b></span>
          <button type="button" disabled={cash === initial && !Object.keys(sold).length && symbol === "HPG" && qty === 500 && side === "buy"} aria-label="Đặt lại demo" title="Đặt lại demo" onClick={reset}
            className={`ml-auto grid size-10 cursor-pointer disabled:invisible place-items-center rounded-lg text-muted hover:text-fg ${FOCUS}`}>
            <RotateCcw size={15} />
          </button>
        </div>
        <QuoteChart key={symbol} quote={q} />
        <div role="group" aria-label="Bảng giá minh họa" className="p2p-watch grid grid-cols-2 gap-px border-t border-line bg-line sm:hidden">
          {DEMO_QUOTES.map(r => (
            <button key={r.symbol} type="button" aria-pressed={r.symbol === symbol} onClick={() => selectSymbol(r.symbol)}
              className={`grid min-h-14 cursor-pointer grid-cols-2 items-center bg-surface px-3 py-1.5 text-left font-mono text-sm tabular-nums ${PRICE_STATE_CLS[r.state]} ${FOCUS}`}>
              <b className="font-landing">{r.symbol}</b>
              <b className="text-right">{fmtBoardPrice(r.price)}</b>
              <span className="text-xs text-muted">TC {fmtBoardPrice(r.ref)}</span>
              <span className="text-right text-xs">{r.pct === 0 ? "0,00%" : fmtPct2(r.pct)}</span>
            </button>
          ))}
        </div>
        <table className="hidden w-full text-[13px] tabular-nums sm:table">
          <caption className="sr-only">Bảng giá minh họa, giá nghìn đồng. Bấm một mã để chọn.</caption>
          <thead>
            <tr className="text-left text-xs text-muted">
              <th scope="col" className="py-1.5 pl-4 font-semibold">Mã</th>
              <th scope="col" className="py-1.5 text-right font-semibold">Trần</th>
              <th scope="col" className="py-1.5 text-right font-semibold">Sàn</th>
              <th scope="col" className="py-1.5 text-right font-semibold">TC</th>
              <th scope="col" className="py-1.5 text-right font-semibold">Khớp</th>
              <th scope="col" className="py-1.5 pr-4 text-right font-semibold">+/-</th>
            </tr>
          </thead>
          <tbody className="font-mono">
            {DEMO_QUOTES.map((r) => {
              const active = r.symbol === symbol;
              return (
                <tr key={r.symbol} onClick={() => selectSymbol(r.symbol)} className={`cursor-pointer border-t border-line transition-colors duration-150 ${active ? "bg-pos-soft" : "hover:bg-sunken"}`}>
                  <th scope="row" className="p-0 text-left">
                    <button type="button" aria-pressed={active}
                      className={`flex min-h-11 w-full cursor-pointer items-center pl-4 font-sans text-sm font-bold lg:min-h-8 ${PRICE_STATE_CLS[r.state]} ${FOCUS} focus-visible:-outline-offset-2`}>
                      {r.symbol}
                    </button>
                  </th>
                  <td className="text-right text-ceiling">{fmtBoardPrice(r.ceiling)}</td>
                  <td className="text-right text-floor">{fmtBoardPrice(r.floor)}</td>
                  <td className="text-right text-ref">{fmtBoardPrice(r.ref)}</td>
                  <td className={`text-right font-semibold ${PRICE_STATE_CLS[r.state]}`}>{fmtBoardPrice(r.price)}</td>
                  <td className={`pr-4 text-right ${PRICE_STATE_CLS[r.state]}`}>{r.pct === 0 ? "0,00%" : fmtPct2(r.pct)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div role="group" aria-label="Chế độ xem" className="flex items-center gap-5 border-y border-line px-4">
          {modes.map((label, i) => (
            <button type="button" key={label} aria-pressed={panel === i} onClick={() => setPanel(i)}
              className={`min-h-11 cursor-pointer border-b-2 border-transparent text-[13px] font-semibold text-muted hover:text-fg aria-pressed:border-brand aria-pressed:text-path-4 ${FOCUS}`}>
              {label}
            </button>
          ))}
        </div>
        <div className="grid bg-sunken/50" {...swipe}>
          {panel === 2 && (
            <section aria-label="Sổ lệnh minh họa" className="p2p-enter relative [grid-area:1/1]">
              <div className="absolute inset-0 overflow-y-auto px-3 py-2 focus-visible:outline-offset-[-3px]" tabIndex={0}>
                <p className="mb-1 text-xs text-muted">Lệnh thử gần nhất ở trên · Chờ về T+2</p>
                <ol className="divide-y divide-line">
                  {orders.map((order, i) => (
                    <li key={orders.length - i} className="py-2.5 text-[13px]">
                      <div className="flex flex-wrap justify-between gap-1">
                        <b className={order.side === "buy" ? "text-pos" : "text-neg"}>{order.description}</b>
                        <b className="font-mono">{fmtMoney(order.total)}</b>
                      </div>
                      <div className="mt-1 flex flex-wrap justify-between gap-1 text-xs text-muted">
                        <span>{order.side === "buy" ? `Chờ về ${fmtInt(order.qty)} ${order.symbol}` : "Tiền bán chờ về"}</span>
                        <span>Phí{order.side === "sell" ? ", thuế" : ""} {fmtMoney(order.fee)}</span>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </section>
          )}
          <div inert={!ticket} className={`[grid-area:1/1] ${ticket ? "p2p-enter" : "invisible"}`}>
            <div className="p2p-ticket grid content-start gap-2.5 p-3 sm:px-4">
              <div className="flex items-center gap-2">
                <div role="group" aria-label="Chiều lệnh" className="grid flex-none grid-cols-2 rounded-lg border border-line bg-surface p-0.5">
                  {(["buy", "sell"] as const).map((s) => (
                    <button key={s} type="button" aria-pressed={side === s} onClick={() => { setSide(s); setPlaced(null); }}
                      className={`min-h-10 cursor-pointer rounded-md px-3.5 text-sm font-bold transition-colors duration-150 lg:min-h-8 ${FOCUS} ${side === s ? (s === "buy" ? "bg-pos text-on-pos" : "bg-neg text-on-neg") : "text-muted hover:text-fg"}`}>
                      {s === "buy" ? "Mua" : "Bán"}
                    </button>
                  ))}
                </div>
                <span className="text-[13px] whitespace-nowrap text-muted max-sm:hidden">LO <b className="font-mono font-semibold text-fg tabular-nums">{fmtBoardPrice(q.price)}</b></span>
                <div className="ml-auto flex flex-none items-center gap-1">
                  <button type="button" aria-label="Giảm 100 cổ phiếu" disabled={qty <= LOT} onClick={() => change(qty - LOT)} className={STEP_BTN}>
                    <Minus className="size-4" aria-hidden="true" />
                  </button>
                  <output aria-live="polite" aria-label="Khối lượng" className="w-14 text-center font-mono text-[15px] font-semibold tabular-nums">{fmtInt(qty)}</output>
                  <button type="button" aria-label="Tăng 100 cổ phiếu" onClick={() => change(qty + LOT)} className={STEP_BTN}>
                    <Plus className="size-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
              <div className="p2p-cost grid content-start gap-1.5">
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[13px]">
                  <dt className="whitespace-nowrap text-muted sm:hidden">Giá LO {q.symbol}</dt>
                  <dd className="text-right font-mono tabular-nums sm:hidden">{fmtBoardPrice(q.price)}</dd>
                  <dt className="whitespace-nowrap text-muted">Phí{side === "sell" ? ", thuế" : ""}</dt>
                  <dd className="text-right font-mono tabular-nums">{fmtMoney(est.fee + est.tax)}</dd>
                  <dt className="font-semibold whitespace-nowrap text-fg-2">{side === "buy" ? "Tổng mua" : "Nhận về"}</dt>
                  <dd className="text-right font-mono font-semibold tabular-nums">{fmtMoney(est.total)}</dd>
                </dl>
              </div>
              <button type="button" disabled={over} onClick={place}
                className={`min-h-11 cursor-pointer rounded-xl text-[15px] font-bold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 lg:min-h-10 ${FOCUS} ${side === "buy" ? "bg-pos text-on-pos hover:bg-pos-hover" : "bg-neg text-on-neg hover:opacity-90"}`}>
                Đặt lệnh {side === "buy" ? "Mua" : "Bán"} thử {q.symbol}
              </button>
              <div className="p2p-feedback grid content-start gap-1 max-sm:leading-4">
                <p aria-live="polite" className={`min-h-8 text-xs leading-4 ${placed ? "text-pos" : over ? "text-neg" : "text-muted"}`}><span key={orders.length} className={placed ? "p2p-enter" : ""}>{placed && <CircleCheck aria-hidden="true" className="mr-1 inline size-3.5 align-text-bottom" />}{status}</span></p>
                <span className="text-xs text-muted">Có thể bán {fmtInt(available)} {symbol}</span>
              </div>
            </div>
          </div>
          <section aria-label={`Phân tích đa chiều ${q.symbol} (minh họa)`} aria-live="polite" inert={panel !== 0}
            className={`flex flex-col px-4 [grid-area:1/1] ${panel !== 0 ? "invisible" : "p2p-enter"}`}>
            <dl className="mt-2 grid grid-cols-3 gap-1.5 text-center">
              <div className="border-r border-line last:border-0 px-1.5 py-1.5">
                <dt className="text-[11px] text-muted">BCTC</dt>
                <dd className="font-mono text-[15px] font-bold text-pos tabular-nums">{fmtInt(q.view.health)}<span className="text-[11px] font-medium text-muted">/100</span></dd>
              </div>
              <div className="border-r border-line last:border-0 px-1.5 py-1.5">
                <dt className="text-[11px] text-muted">{q.view.phase}</dt>
                <dd className="text-[15px] font-bold text-event">{q.view.event}</dd>
              </div>
              <div className="border-r border-line last:border-0 px-1.5 py-1.5">
                <dt className="text-[11px] text-muted">Độ tin cậy</dt>
                <dd className="font-mono text-[15px] font-bold tabular-nums">{fmtInt(q.view.confidence)}%</dd>
              </div>
            </dl>
            <p className="my-auto flex items-start gap-2 text-sm leading-relaxed text-fg-2">
              <Bot className="mt-px size-3.5 flex-none text-path-4" aria-hidden="true" />
              <span><b className="text-fg">Agent:</b> {q.view.note}</span>
            </p>
            <aside aria-label="Cảnh báo Telegram (minh họa)" className="mt-2 flex flex-wrap items-center gap-x-2 border-t border-line py-3 text-xs text-muted">
              <Send className="size-3.5 text-attn" aria-hidden="true" />
              Cảnh báo Telegram
              <span className="ml-auto"><b className="text-fg">HPG</b> chạm Chốt lãi <span className="font-mono text-pos">+12,50%</span></span>
            </aside>
          </section>
        </div>
      </section>
    </div>
  );
}
