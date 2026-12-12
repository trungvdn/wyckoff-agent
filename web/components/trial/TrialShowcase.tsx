"use client";

// Cụm giao diện sản phẩm ở cột phải trang Bắt đầu chơi thử (/bat-dau), thay hình minh họa cũ: thẻ chính bảng giá + phiếu
// đặt lệnh vốn ảo (bấm được), thẻ nổi chuông thông báo khớp lệnh gối góc trên phải, thẻ nổi phân tích đa chiều và NAV gối
// góc dưới trái. Số liệu minh họa dùng chung với trang giới thiệu (components/landing/landingData.ts), không gọi API, lệnh
// không gửi đi đâu.
// Tin khớp lệnh là chuông thông báo trong app (wyckoff/paper/notices.py), không phải Telegram: tin Telegram không bao giờ có
// số lượng hay giá (bất biến 4 của CLAUDE.md).
// Từ 1280px (xl) thẻ chính chia hai cột và hai thẻ nổi `absolute`: cột bảng giá thấp hơn phiếu lệnh nên góc dưới trái trống
// cho thẻ phân tích, header chừa phần phải cho thẻ thông báo. Hẹp hơn: ba thẻ `static`, xếp dọc `gap-3`.
// Chống giật (web.md): dòng trạng thái có slot cao cố định; đổi mã, đổi chiều, đổi khối lượng không đổi chiều cao.
import { useState } from "react";
import Image from "next/image";
import { BellRing, Bot, Minus, Plus } from "lucide-react";
import { DEMO_CAPITAL, DEMO_FEE_PCT, DEMO_QUOTES, DEMO_TAX_PCT } from "@/components/landing/landingData";
import { estimateOrder, LOT, quickQty } from "@/components/paper/estimate";
import { PRICE_STATE_CLS } from "@/components/paper/labels";
import { fmtBoardPrice, fmtInt, fmtMoney, fmtPct2, fmtPnl } from "@/lib/format";

type Side = "buy" | "sell";
/** Giả định đang giữ sẵn 1.000 cổ phiếu mỗi mã để thử chiều Bán. */
const HELD = 1000;
/** NAV minh họa của tài khoản vốn ảo: lãi so với vốn đầu kỳ (đồng, %) và đường giá trị tài sản (tọa độ SVG, nhỏ là cao). */
const NAV_PNL = 8_450_000;
const NAV_PCT = 8.45;
const NAV_LINE = "0,30 12,28 24,29 36,24 48,25 60,20 72,22 84,16 96,17 108,12 120,13 132,8 144,9 156,4";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos";
const CARD = "rounded-2xl border border-line bg-surface shadow-xl";
/** Thẻ nổi: vòng viền cùng màu bề mặt tách thẻ khỏi thẻ chính bên dưới. */
const FLOAT = `${CARD} ring-4 ring-surface`;
const STEP_BTN = `grid size-11 flex-none cursor-pointer place-items-center rounded-lg border border-line bg-surface text-fg-2 transition-colors duration-150 hover:border-line-strong hover:text-fg disabled:cursor-not-allowed disabled:opacity-40 xl:size-8 ${FOCUS}`;

/** Xếp loại điểm sức khỏe BCTC minh họa: từ 75 Tốt, từ 60 Khá, dưới 60 Trung bình. */
const grade = (score: number) => (score >= 75 ? "Tốt" : score >= 60 ? "Khá" : "Trung bình");

export function TrialShowcase({ capital }: { capital: number | null }) {
  const cash = capital ?? DEMO_CAPITAL;
  const [symbol, setSymbol] = useState("HPG");
  const [side, setSide] = useState<Side>("buy");
  const [qty, setQty] = useState(500);
  const [placed, setPlaced] = useState(0); // số lần bấm Đặt lệnh: đổi `key` để thẻ thông báo nháy lại
  const q = DEMO_QUOTES.find((x) => x.symbol === symbol) ?? DEMO_QUOTES[0];
  const est = estimateOrder(side, q.price, qty, DEMO_FEE_PCT, DEMO_TAX_PCT);
  const max = side === "buy" ? quickQty("buy", 100, cash, q.price, 0, DEMO_FEE_PCT) : HELD;
  const over = qty > max;
  const sideName = side === "buy" ? "Mua" : "Bán";

  return (
    <div className="relative mx-auto flex w-full max-w-[600px] flex-col gap-3 xl:mt-5 xl:mb-6 xl:block">
      {/* Thẻ chính: bảng giá và phiếu đặt lệnh */}
      <section aria-label="Bảng giá và phiếu đặt lệnh vốn ảo (minh họa)" className={`${CARD} relative z-10 overflow-hidden`}>
        <header className="flex flex-col items-start gap-1.5 border-b border-line px-4 py-2.5 xl:pr-[270px]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 xl:flex-col xl:items-start">
            <span className="flex items-center gap-1.5 text-sm font-bold text-fg">
              <Image src="/images/logo-paper2pro-mark.png" alt="" width={18} height={18} unoptimized className="size-[18px]" />Paper2Pro
            </span>
            <span className="inline-flex h-6 items-center rounded-md bg-pos-soft px-2 text-xs font-bold whitespace-nowrap text-path-4">
              Tài khoản Vốn ảo · <span className="ml-1 font-mono tabular-nums">{fmtMoney(cash)}</span>
            </span>
          </div>
          <span className="flex items-center gap-1.5 text-xs text-muted">
            <span className="size-1.5 rounded-full bg-pos" aria-hidden="true" />Giá HOSE · HNX · UPCoM, khớp theo nến phút thật sau phiên
          </span>
        </header>

        <div className="grid xl:grid-cols-[minmax(0,1fr)_212px]">
          {/* Bảng giá mini */}
          <table className="w-full self-start text-xs tabular-nums">
            <caption className="sr-only">Bảng giá minh họa, giá nghìn đồng. Bấm một mã để chọn.</caption>
            <thead>
              <tr className="text-left text-[11px] text-muted">
                <th scope="col" className="py-1.5 pl-4 font-semibold">Mã</th>
                <th scope="col" className="py-1.5 text-right font-semibold">Trần</th>
                <th scope="col" className="py-1.5 text-right font-semibold">Sàn</th>
                <th scope="col" className="py-1.5 text-right font-semibold">TC</th>
                <th scope="col" className="py-1.5 text-right font-semibold">Khớp</th>
                <th scope="col" className="py-1.5 pr-3 text-right font-semibold">+/-</th>
              </tr>
            </thead>
            <tbody className="font-mono">
              {DEMO_QUOTES.map((r) => {
                const active = r.symbol === symbol;
                return (
                  <tr key={r.symbol} className={`border-t border-line transition-colors duration-150 ${active ? "bg-pos-soft" : "hover:bg-sunken"}`}>
                    <th scope="row" className="p-0 text-left">
                      <button type="button" onClick={() => setSymbol(r.symbol)} aria-pressed={active}
                        className={`flex min-h-11 w-full cursor-pointer items-center pl-4 font-sans text-[13px] font-bold xl:min-h-8 ${PRICE_STATE_CLS[r.state]} ${FOCUS} focus-visible:-outline-offset-2`}>
                        {r.symbol}
                      </button>
                    </th>
                    <td className="text-right text-ceiling">{fmtBoardPrice(r.ceiling)}</td>
                    <td className="text-right text-floor">{fmtBoardPrice(r.floor)}</td>
                    <td className="text-right text-ref">{fmtBoardPrice(r.ref)}</td>
                    <td className={`text-right font-semibold ${PRICE_STATE_CLS[r.state]}`}>{fmtBoardPrice(r.price)}</td>
                    <td className={`pr-3 text-right ${PRICE_STATE_CLS[r.state]}`}>{r.pct === 0 ? "0,00%" : fmtPct2(r.pct)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* Phiếu đặt lệnh nhanh */}
          <form aria-label="Phiếu đặt lệnh nhanh" onSubmit={(e) => { e.preventDefault(); if (!over) setPlaced((n) => n + 1); }}
            className="grid gap-2 border-t border-line bg-sunken/60 p-3 xl:border-t-0 xl:border-l">
            <div role="group" aria-label="Chiều lệnh" className="grid grid-cols-2 rounded-lg border border-line bg-surface p-0.5">
              {(["buy", "sell"] as const).map((s) => (
                <button key={s} type="button" aria-pressed={side === s} onClick={() => setSide(s)}
                  className={`min-h-10 cursor-pointer rounded-md text-sm font-bold transition-colors duration-150 xl:min-h-7 ${FOCUS} ${side === s ? (s === "buy" ? "bg-pos text-on-pos" : "bg-neg text-on-neg") : "text-muted hover:text-fg"}`}>
                  {s === "buy" ? "Mua" : "Bán"}
                </button>
              ))}
            </div>
            <label className="grid grid-cols-[auto_1fr] items-center gap-2 text-xs text-muted">
              Mã CP
              <select value={symbol} onChange={(e) => setSymbol(e.target.value)}
                className={`h-11 cursor-pointer rounded-lg border border-field-line bg-surface px-2 text-right text-sm font-bold text-fg xl:h-8 ${FOCUS}`}>
                {DEMO_QUOTES.map((x) => <option key={x.symbol} value={x.symbol}>{x.symbol}</option>)}
              </select>
            </label>
            <div className="grid grid-cols-[auto_1fr] items-center gap-2 text-xs text-muted">
              <span id="ts-qty">Khối lượng</span>
              <div className="flex items-center justify-end gap-1">
                <button type="button" aria-label="Giảm 100 cổ phiếu" disabled={qty <= LOT} onClick={() => setQty((v) => Math.max(LOT, v - LOT))} className={STEP_BTN}>
                  <Minus className="size-3.5" aria-hidden="true" />
                </button>
                <output aria-labelledby="ts-qty" aria-live="polite" className="w-14 text-center font-mono text-sm font-semibold text-fg tabular-nums">{fmtInt(qty)}</output>
                <button type="button" aria-label="Tăng 100 cổ phiếu" onClick={() => setQty((v) => v + LOT)} className={STEP_BTN}>
                  <Plus className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-1 border-t border-line pt-2 text-xs">
              <dt className="text-muted">Giá đặt (LO)</dt>
              <dd className={`text-right font-mono font-semibold tabular-nums ${PRICE_STATE_CLS[q.state]}`}>{fmtBoardPrice(q.price)}</dd>
              <dt className="text-muted">Sức mua</dt>
              <dd className="text-right font-mono tabular-nums">{fmtMoney(cash)}</dd>
              <dt className="font-semibold text-fg-2">{side === "buy" ? "Tổng tiền mua" : "Tiền nhận về"}</dt>
              <dd className="text-right font-mono font-semibold tabular-nums">{fmtMoney(est.total)}</dd>
              <dt className="text-muted">Phí + Thuế <span className="text-faint">(tạm tính)</span></dt>
              <dd className="text-right font-mono tabular-nums">{fmtMoney(est.fee + est.tax)}</dd>
            </dl>
            <button type="submit" disabled={over}
              className={`min-h-11 cursor-pointer rounded-lg px-2 text-[13px] font-bold whitespace-nowrap transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 xl:min-h-9 ${FOCUS} ${side === "buy" ? "bg-pos text-on-pos hover:bg-pos-hover" : "bg-neg text-on-neg hover:opacity-90"}`}>
              Đặt lệnh {sideName} thử (Vốn ảo)
            </button>
            <p aria-live="polite" className={`h-4 truncate text-[11px] leading-4 ${over ? "text-neg" : "text-faint"}`}>
              {over ? (side === "buy" ? `Vượt sức mua: tối đa ${fmtInt(max)} cổ phiếu` : `Chỉ có ${fmtInt(HELD)} cổ phiếu khả dụng`) : "Số liệu minh họa · lệnh không gửi đi"}
            </p>
          </form>
        </div>
      </section>

      {/* Thẻ nổi 1: chuông thông báo khớp lệnh, gối góc trên phải */}
      <aside key={placed} aria-label="Thông báo khớp lệnh (minh họa)" aria-live="polite"
        className={`${FLOAT} z-20 flex items-start gap-2.5 px-3 py-2.5 motion-safe:animate-toast-in xl:absolute xl:-top-5 xl:-right-3 xl:w-[262px]`}>
        <span className="grid size-8 flex-none place-items-center rounded-full bg-attn-soft text-attn"><BellRing className="size-4" aria-hidden="true" /></span>
        <div className="min-w-0 text-xs leading-4">
          <p className="flex items-baseline justify-between gap-2"><b className="text-fg">Thông báo khớp lệnh</b><span className="text-[11px] text-faint">Vừa xong</span></p>
          <p className="mt-1 text-fg-2">
            Khớp lệnh giả lập: <b className={side === "buy" ? "text-pos" : "text-neg"}>{sideName}</b>{" "}
            <span className="font-mono tabular-nums">{fmtInt(qty)}</span> <b className="text-fg">{q.symbol}</b> @ <span className="font-mono tabular-nums">{fmtBoardPrice(q.price)}</span>
          </p>
          <p className="mt-0.5 text-muted">Giá trị khớp <span className="font-mono text-fg tabular-nums">{fmtMoney(est.value)}</span></p>
        </div>
      </aside>

      {/* Thẻ nổi 2: phân tích đa chiều của mã đang chọn và NAV tài khoản, gối góc dưới trái */}
      <section aria-label={`Phân tích đa chiều ${q.symbol} và hiệu suất NAV (minh họa)`}
        className={`${FLOAT} z-20 p-3 text-xs leading-4 xl:absolute xl:-bottom-6 xl:-left-4 xl:w-[318px]`}>
        <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-1.5">
          <dt className="text-muted">Sức khỏe BCTC</dt>
          <dd className="text-right"><b className="font-mono text-pos tabular-nums">{fmtInt(q.view.health)}/100</b> <span className="text-fg-2">({grade(q.view.health)})</span></dd>
          <dt className="text-muted">Wyckoff</dt>
          <dd className="text-right"><b className="text-event">{q.view.phase} · {q.view.event}</b> <span className="text-fg-2">(Độ tin cậy <span className="font-mono tabular-nums">{fmtInt(q.view.confidence)}%</span>)</span></dd>
        </dl>
        <p className="mt-2 flex min-h-8 gap-1.5 rounded-lg bg-sunken p-2 text-fg-2">
          <Bot className="mt-px size-3.5 flex-none text-path-4" aria-hidden="true" />
          <span><b className="text-fg">Hỏi AI:</b> {q.view.note}</span>
        </p>
        <div className="mt-2 flex items-center justify-between gap-3 border-t border-line pt-2">
          <span className="text-muted">NAV <b className="font-mono text-pos tabular-nums">{fmtPnl(NAV_PNL, NAV_PCT)}</b></span>
          <svg viewBox="0 0 156 32" className="h-6 w-20 flex-none" aria-hidden="true">
            <polyline points={NAV_LINE} className="fill-none stroke-pos" strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" />
          </svg>
        </div>
      </section>
    </div>
  );
}
