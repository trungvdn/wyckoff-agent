"use client";

// Ảnh ghép giao diện tương tác ở phần đầu trang giới thiệu, dạng thẻ nổi xếp lớp: thẻ chính bảng giá + đặt lệnh vốn ảo
// (bấm được), thẻ cảnh báo Telegram gối góc trên phải, thẻ phân tích đa chiều gối góc dưới trái. Mã chọn trên bảng giá
// đồng bộ cả khung lệnh và thẻ phân tích. Số liệu minh họa, lệnh không gửi đi đâu.
// Màn rộng (≥ 1024px): hai thẻ phụ `absolute`; thẻ chính chừa sẵn chỗ cho chúng (header ngắn bên trái, vùng tổng tiền dồn
// sang phải, cao đủ cho thẻ phân tích có câu Agent cố định 3 dòng) nên không che nội dung. Màn hẹp: cả ba thẻ `static`, xếp dọc `gap-3`.
// Chống giật theo web.md: dòng trạng thái và mọi số động nằm trong slot cao cố định; đổi mã, đổi chiều không đổi chiều cao.
import { useState } from "react";
import { Bot, Minus, Plus, Send } from "lucide-react";
import { PRICE_STATE_CLS } from "@/components/paper/labels";
import { estimateOrder, LOT, quickQty } from "@/components/paper/estimate";
import { fmtBoardPrice, fmtInt, fmtMoney, fmtPct2 } from "@/lib/format";
import { DEMO_CAPITAL, DEMO_FEE_PCT, DEMO_QUOTES, DEMO_TAX_PCT } from "./landingData";
import { CARD, DemoNote, FOCUS, ModeBadge } from "./parts";

type Side = "buy" | "sell";
/** Giả định đang giữ sẵn 1.000 cổ phiếu mỗi mã để thử chiều Bán. */
const HELD = 1000;

/** Thẻ nổi: bóng mềm, vòng viền cùng màu bề mặt tách thẻ khỏi thẻ chính bên dưới. */
const FLOAT = "rounded-2xl border border-line bg-surface shadow-lg ring-4 ring-surface";

const STEP_BTN = `grid size-11 flex-none cursor-pointer place-items-center rounded-lg border border-line bg-surface text-fg-2 transition-colors duration-150 hover:border-line-strong hover:text-fg disabled:cursor-not-allowed disabled:opacity-40 lg:size-9 ${FOCUS}`;

export function HeroPreview({ capital }: { capital: number | null }) {
  const cash = capital ?? DEMO_CAPITAL;
  const [symbol, setSymbol] = useState("HPG");
  const [side, setSide] = useState<Side>("buy");
  const [qty, setQty] = useState(500);
  const [placed, setPlaced] = useState<string | null>(null);
  const q = DEMO_QUOTES.find((x) => x.symbol === symbol) ?? DEMO_QUOTES[0];
  const est = estimateOrder(side, q.price, qty, DEMO_FEE_PCT, DEMO_TAX_PCT);
  const max = side === "buy" ? quickQty("buy", 100, cash, q.price, 0, DEMO_FEE_PCT) : HELD;
  const over = qty > max;
  const change = (next: number) => { setQty(Math.max(LOT, next)); setPlaced(null); };
  const status = over
    ? side === "buy" ? `Vượt sức mua: tối đa ${fmtInt(max)} cổ phiếu` : `Chỉ có ${fmtInt(HELD)} cổ phiếu khả dụng`
    : placed ? `Đã ghi lệnh minh họa: ${placed}` : "Bấm một mã trên bảng rồi thử đặt lệnh";

  return (
    <div className="relative mx-auto flex w-full max-w-[460px] flex-col gap-3 lg:block lg:mt-5 lg:mb-6">
      {/* Thẻ chính: bảng giá và đặt lệnh */}
      <section aria-label="Bảng giá và đặt lệnh vốn ảo (minh họa)" className={`${CARD} relative z-10 overflow-hidden`}>
        <div className="flex h-12 items-center gap-2 border-b border-line px-4">
          <ModeBadge mode="paper" />
          <span className="text-xs whitespace-nowrap text-muted">Sức mua <b className="font-mono font-semibold text-fg tabular-nums">{fmtMoney(cash)}</b></span>
          <DemoNote className="ml-auto lg:hidden" />
        </div>
        <table className="w-full text-[13px] tabular-nums">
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
                <tr key={r.symbol} className={`border-t border-line transition-colors duration-150 ${active ? "bg-pos-soft" : "hover:bg-sunken"}`}>
                  <th scope="row" className="p-0 text-left">
                    <button type="button" onClick={() => { setSymbol(r.symbol); setPlaced(null); }} aria-pressed={active}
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
        <div className="grid gap-2.5 border-t border-line bg-sunken/60 p-3 sm:px-4">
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
          <button type="button" disabled={over} onClick={() => setPlaced(`${side === "buy" ? "Mua" : "Bán"} ${fmtInt(qty)} ${q.symbol} giá ${fmtBoardPrice(q.price)}`)}
            className={`min-h-11 cursor-pointer rounded-xl text-[15px] font-bold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 lg:min-h-10 ${FOCUS} ${side === "buy" ? "bg-pos text-on-pos hover:bg-pos-hover" : "bg-neg text-on-neg hover:opacity-90"}`}>
            Đặt lệnh {side === "buy" ? "Mua" : "Bán"} thử {q.symbol}
          </button>
          {/* Vùng tổng tiền: màn rộng dồn sang phải, góc trái chừa cho thẻ phân tích gối lên */}
          <div className="grid content-start gap-1.5 lg:min-h-[132px] lg:pl-[250px]">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[13px]">
              <dt className="whitespace-nowrap text-muted sm:hidden">Giá LO {q.symbol}</dt>
              <dd className="text-right font-mono tabular-nums sm:hidden">{fmtBoardPrice(q.price)}</dd>
              <dt className="whitespace-nowrap text-muted">Phí{side === "sell" ? ", thuế" : ""}</dt>
              <dd className="text-right font-mono tabular-nums">{fmtMoney(est.fee + est.tax)}</dd>
              <dt className="font-semibold whitespace-nowrap text-fg-2">{side === "buy" ? "Tổng mua" : "Nhận về"}</dt>
              <dd className="text-right font-mono font-semibold tabular-nums">{fmtMoney(est.total)}</dd>
            </dl>
            <p aria-live="polite" className={`line-clamp-2 h-8 text-xs leading-4 ${over ? "text-neg" : "text-muted"}`}>{status}</p>
            <DemoNote className="hidden text-right lg:block" />
          </div>
        </div>
      </section>

      {/* Thẻ phân tích đa chiều của mã đang chọn: gối góc dưới trái */}
      <section aria-label={`Phân tích đa chiều ${q.symbol} (minh họa)`} aria-live="polite"
        className={`${FLOAT} z-20 p-3 lg:absolute lg:-bottom-6 lg:-left-6 lg:w-[276px]`}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-bold">{q.symbol} <span className="font-medium text-muted">· Phân tích đa chiều</span></span>
          <DemoNote className="lg:hidden" />
        </div>
        <dl className="mt-2 grid grid-cols-3 gap-1.5 text-center">
          <div className="rounded-lg bg-sunken px-1.5 py-1.5">
            <dt className="text-[11px] text-muted">BCTC</dt>
            <dd className="font-mono text-[15px] font-bold text-pos tabular-nums">{fmtInt(q.view.health)}<span className="text-[11px] font-medium text-muted">/100</span></dd>
          </div>
          <div className="rounded-lg bg-sunken px-1.5 py-1.5">
            <dt className="text-[11px] text-muted">{q.view.phase}</dt>
            <dd className="text-[15px] font-bold text-event">{q.view.event}</dd>
          </div>
          <div className="rounded-lg bg-sunken px-1.5 py-1.5">
            <dt className="text-[11px] text-muted">Độ tin cậy</dt>
            <dd className="font-mono text-[15px] font-bold tabular-nums">{fmtInt(q.view.confidence)}%</dd>
          </div>
        </dl>
        <p className="mt-2 flex h-12 items-start gap-1.5 text-xs leading-4 text-fg-2">
          <Bot className="mt-px size-3.5 flex-none text-path-4" aria-hidden="true" />
          <span className="line-clamp-3"><b className="text-fg">Agent:</b> {q.view.note}</span>
        </p>
      </section>

      {/* Thẻ cảnh báo Telegram: gối góc trên phải */}
      <aside aria-label="Cảnh báo Telegram (minh họa)"
        className={`${FLOAT} z-20 flex items-center gap-2 px-2.5 py-2 lg:absolute lg:-top-5 lg:-right-4 lg:w-auto`}>
        <span className="grid size-7 flex-none place-items-center rounded-full bg-attn-soft text-attn"><Send className="size-3.5" aria-hidden="true" /></span>
        <div className="min-w-0 text-xs leading-4">
          <p className="font-bold">Cảnh báo Telegram</p>
          <p className="mt-0.5 whitespace-nowrap text-fg-2"><b className="text-fg">HPG</b> chạm Chốt lãi <span className="font-mono font-semibold text-pos tabular-nums">+12,50%</span></p>
        </div>
      </aside>
    </div>
  );
}
