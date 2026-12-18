"use client";

// Khu trải nghiệm trực tiếp trên trang giới thiệu: 3 tab Đặt lệnh vốn ảo, Góc nhìn Phân tích, Quy tắc Danh mục. Số liệu
// minh họa, không gọi API. Chống giật: ba bảng xếp chồng trong cùng một ô lưới (bảng ẩn dùng `invisible` + `inert`), nên
// khung luôn cao bằng bảng cao nhất và đổi tab không làm trang nhảy; dòng thông báo có slot cao cố định.
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Bot, ChartCandlestick, FileText, RotateCcw, Send, SlidersHorizontal, Wallet } from "lucide-react";
import { useSwipe } from "./useSwipe";
import { estimateOrder, LOT, quickQty } from "@/components/paper/estimate";
import { fmtBoardPrice, fmtDate, fmtDec1, fmtDec2, fmtInt, fmtMillionWords, fmtMoney, fmtMultiple } from "@/lib/format";
import { PAPER_BOARD_HREF, STOCKS_HREF, WATCHLIST_HREF } from "@/lib/market";
import { DEMO_CAPITAL, DEMO_FEE_PCT, DEMO_QUOTES, DEMO_SETTLE, DEMO_TAX_PCT } from "./landingData";
import { BTN_MAIN, CARD, DemoNote, FOCUS, ModeBadge, SectionHead, WRAP } from "./parts";

const TABS = [
  { id: "lenh", label: "Đặt lệnh vốn ảo", icon: Wallet },
  { id: "phan-tich", label: "Góc nhìn Phân tích", icon: ChartCandlestick },
  { id: "quy-tac", label: "Quy tắc Danh mục", icon: SlidersHorizontal },
] as const;
type TabId = (typeof TABS)[number]["id"];

/** Lời mời và nút dưới khu trải nghiệm, theo tab đang chọn. Khách mở các trang này thì proxy.ts chuyển qua chơi thử hoặc đăng nhập. */
const NEXT: Record<TabId, { text: (capital: number) => string; label: string; href: string }> = {
  "lenh": { text: (c) => `Sẵn sàng thực hành với ${fmtMillionWords(c)} vốn ảo?`, label: "Mở bảng giá giả lập", href: PAPER_BOARD_HREF },
  "phan-tich": { text: () => "Muốn lọc cổ phiếu và hỏi AI Agent cho mã bất kỳ?", label: "Khám phá công cụ Phân tích", href: `${STOCKS_HREF}/DEMO` },
  "quy-tac": { text: () => "Nhận cảnh báo chốt lãi/cắt lỗ tự động qua Telegram?", label: "Tạo danh mục theo dõi", href: WATCHLIST_HREF },
};

const FIELD = `h-12 w-full rounded-xl border border-field-line bg-surface px-3.5 font-mono text-base tabular-nums text-fg transition-colors duration-150 hover:border-fg-2 ${FOCUS}`;

function Row({ label, children, strong = false }: { label: string; children: ReactNode; strong?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-3 py-2.5 ${strong ? "border-t border-line-strong font-semibold" : "border-t border-line first:border-t-0"}`}>
      <dt className={strong ? "text-fg" : "text-muted"}>{label}</dt>
      <dd className="text-right font-mono whitespace-nowrap tabular-nums">{children}</dd>
    </div>
  );
}

function OrderPanel({ capital }: { capital: number }) {
  const [symbol, setSymbol] = useState("FPT");
  const [raw, setRaw] = useState("500");
  const q = DEMO_QUOTES.find((x) => x.symbol === symbol) ?? DEMO_QUOTES[0];
  const n = Number(raw.replace(/\D/g, ""));
  const qty = Number.isFinite(n) ? n : 0;
  const est = estimateOrder("buy", q.price, qty, DEMO_FEE_PCT, DEMO_TAX_PCT);
  const max = quickQty("buy", 100, capital, q.price, 0, DEMO_FEE_PCT);
  const problem = qty <= 0 ? "Nhập khối lượng muốn mua"
    : qty % LOT !== 0 ? `Khối lượng phải là bội số của ${fmtInt(LOT)} (lô chẵn)`
    : est.total > capital ? `Vượt sức mua: tối đa ${fmtInt(max)} cổ phiếu ${q.symbol}` : null;
  const ok = problem == null;
  const qtyId = useId();
  const symId = useId();

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_1.1fr] md:gap-8">
      <div className="grid content-start gap-4">
        <div className="flex items-center justify-between"><ModeBadge mode="paper" /><DemoNote /></div>
        <div>
          <label htmlFor={symId} className="mb-1.5 block text-sm font-semibold text-fg-2">Mã cổ phiếu (HOSE)</label>
          <select id={symId} value={symbol} onChange={(e) => setSymbol(e.target.value)} className={`${FIELD} cursor-pointer font-sans`}>
            {DEMO_QUOTES.map((x) => <option key={x.symbol} value={x.symbol}>{x.symbol} · {x.name}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-3 gap-2 rounded-xl border border-line bg-sunken p-3 text-center text-[13px]">
          <div><p className="text-muted">Trần</p><p className="font-mono font-semibold text-ceiling tabular-nums">{fmtBoardPrice(q.ceiling)}</p></div>
          <div><p className="text-muted">TC</p><p className="font-mono font-semibold text-ref tabular-nums">{fmtBoardPrice(q.ref)}</p></div>
          <div><p className="text-muted">Sàn</p><p className="font-mono font-semibold text-floor tabular-nums">{fmtBoardPrice(q.floor)}</p></div>
        </div>
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor={qtyId} className="text-sm font-semibold text-fg-2">Khối lượng mua</label>
            <button type="button" onClick={() => setRaw(String(max))}
              className={`min-h-9 cursor-pointer rounded-lg px-2.5 text-[13px] font-semibold text-path-4 transition-colors duration-150 hover:bg-pos-soft ${FOCUS}`}>
              Tối đa <span className="font-mono tabular-nums">{fmtInt(max)}</span>
            </button>
          </div>
          <input id={qtyId} inputMode="numeric" autoComplete="off" value={raw} maxLength={7}
            onChange={(e) => setRaw(e.target.value.replace(/\D/g, ""))} aria-invalid={!ok} aria-describedby={`${qtyId}-msg`}
            className={`${FIELD} ${ok ? "" : "border-neg"}`} />
          <p id={`${qtyId}-msg`} aria-live="polite" className={`mt-1.5 h-5 truncate text-[13px] ${ok ? "text-muted" : "text-neg"}`}>
            {problem ?? `Giá đặt LO ${fmtBoardPrice(q.price)} · lô chẵn ${fmtInt(LOT)} cổ phiếu`}
          </p>
          <div className="mt-3 flex gap-2" role="group" aria-label="Chọn nhanh theo sức mua">
            {[25, 50, 75, 100].map(percent => {
              const amount = quickQty("buy", percent, capital, q.price, 0, DEMO_FEE_PCT);
              return (
                <button key={percent} type="button" disabled={!amount} onClick={() => setRaw(String(amount))}
                  className={`min-h-10 flex-1 cursor-pointer rounded-lg border border-line bg-sunken font-mono text-sm hover:border-brand hover:text-path-4 disabled:opacity-40 ${FOCUS}`}>
                  {fmtInt(percent)}%
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <div className={`rounded-2xl border border-line bg-sunken p-5 transition-opacity duration-150 ${ok ? "" : "opacity-60"}`}>
        <p className="text-sm font-bold">Ước tính lệnh mua {q.symbol}</p>
        <dl className="mt-2 text-[15px]">
          <Row label="Sức mua hiện có">{fmtMoney(capital)}</Row>
          <Row label={`Giá trị khớp (${fmtInt(qty)} × ${fmtBoardPrice(q.price)})`}>{fmtMoney(est.value)}</Row>
          <Row label={`Phí giao dịch ${fmtDec2(DEMO_FEE_PCT)}%`}>{fmtMoney(est.fee)}</Row>
          <Row label="Tổng tiền mua" strong>{fmtMoney(est.total)}</Row>
          <Row label="Sức mua còn lại"><span className={capital - est.total < 0 ? "text-neg" : ""}>{fmtMoney(capital - est.total)}</span></Row>
          <Row label="Cổ phiếu về tài khoản">{DEMO_SETTLE}</Row>
        </dl>
        <p className="mt-3 text-[13px] leading-snug text-muted">Khi bán: phí {fmtDec2(DEMO_FEE_PCT)}% và thuế {fmtDec1(DEMO_TAX_PCT)}% trên giá trị bán; tiền về T+2.</p>
      </div>
    </div>
  );
}

function AnalysisPanel() {
  const [selected, setSelected] = useState("Spring");
  const notes: Record<string, string> = {
    SC: "Áp lực bán mạnh xuất hiện sau nhịp giảm. Vùng đáy này là mốc để theo dõi các lần kiểm tra sau.",
    AR: "Giá hồi lại sau SC. Đỉnh nhịp hồi giúp xác định vùng kháng cự ban đầu của trading range.",
    Spring: "Giá xuyên xuống dưới hỗ trợ rồi quay lại trading range. Theo dõi phản ứng khi giá kiểm tra lại vùng này.",
  };
  const metrics: [string, string, string][] = [
    ["P/E", fmtMultiple(14.2), "Ngành: 16,8x"],
    ["ROE", `${fmtDec1(18.4)}%`, "4 quý gần nhất"],
    ["Nợ / Vốn chủ", `${fmtDec2(0.62)} lần`, "Mức an toàn"],
    ["Biên LN gộp", `${fmtDec1(27.5)}%`, "Tăng 3 quý liên tiếp"],
  ];
  const events: [string, string, string][] = [["SC", "Selling Climax", "12/08/2026"], ["AR", "Automatic Rally", "19/08/2026"], ["Spring", "Pha C", "04/12/2026"]];
  return (
    <div className="grid gap-6 md:grid-cols-[1.15fr_1fr] md:gap-8">
      <div>
        <div className="mb-3 flex items-center justify-between">
          <span className="flex items-center gap-2 text-sm font-bold"><FileText className="size-4 text-path-2" aria-hidden="true" />BCTC mã DEMO</span><DemoNote />
        </div>
        <dl className="grid grid-cols-2 gap-3">
          {metrics.map(([k, v, note]) => (
            <div key={k} className="rounded-xl border border-line bg-sunken p-3.5">
              <dt className="text-[13px] text-muted">{k}</dt>
              <dd className="mt-0.5 font-mono text-xl font-bold tabular-nums">{v}</dd>
              <dd className="text-xs text-muted">{note}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-4 rounded-xl border border-line bg-sunken p-3.5">
          <p className="flex items-center gap-2 text-sm font-bold"><ChartCandlestick className="size-4 text-event" aria-hidden="true" />Cấu trúc Wyckoff</p>
          <ol className="mt-2 grid grid-cols-3 gap-1 text-center">
            {events.map(([code, name, day]) => (
              <li key={code}>
                <button type="button" aria-pressed={selected === code} onClick={() => setSelected(code)}
                  className={`grid min-h-16 w-full cursor-pointer rounded-lg border border-line bg-surface p-1 hover:border-event aria-pressed:border-event ${FOCUS}`}>
                <span className="text-sm font-bold text-event">{code}</span>
                <span className="text-xs text-muted">{name}</span>
                <span className="font-mono text-[10px] tabular-nums sm:text-xs">{day}</span>
                </button>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-[13px] text-fg-2">Accumulation · Pha C · Độ tin cậy <b className="font-mono tabular-nums">{fmtInt(84)}%</b></p>
        </div>
      </div>
      <div className="flex flex-col rounded-2xl border border-line bg-sunken p-5">
        <div aria-live="polite" className="mb-5 grid rounded-xl border border-line bg-surface p-4 text-sm leading-relaxed">
          {Object.entries(notes).map(([code, note]) => (
            <p key={code} className={`[grid-area:1/1] ${selected === code ? "p2p-enter" : "invisible"}`}>
              <b className="mb-1 block text-event">{code}</b>{note}
            </p>
          ))}
        </div>
        <p className="flex items-center gap-2 text-sm font-bold"><Bot className="size-4 text-path-4" aria-hidden="true" />Tóm tắt từ AI Agent</p>
        <div className="mt-3 grid gap-3 text-[15px] leading-relaxed">
          <p className="rounded-xl rounded-tl-sm bg-surface p-3.5 text-fg-2">
            DEMO có ROE {fmtDec1(18.4)}% và nợ trên vốn chủ {fmtDec2(0.62)} lần. Về Wyckoff, giá vừa tạo Spring dưới hỗ trợ của trading range
            rồi đóng cửa trở lại trong range; cần thêm một phiên kiểm tra với khối lượng thấp để xác nhận.
          </p>
          <p className="text-[13px] text-muted">Mọi con số do engine tính từ dữ liệu; Agent chỉ diễn giải và không khuyến nghị mua bán.</p>
        </div>
      </div>
    </div>
  );
}

function RulesPanel() {
  const [tp, setTp] = useState(15);
  const [sl, setSl] = useState(7);
  const cost = 26.5;
  const tpId = useId();
  const slId = useId();
  // Giá minh họa theo quy tắc (nghìn đồng): giá vốn × (1 ± %), làm tròn 2 chữ số để hiển thị
  const tpPrice = Math.round(cost * (100 + tp)) / 100;
  const slPrice = Math.round(cost * (100 - sl)) / 100;
  const slider = (id: string, label: string, value: number, min: number, max: number, set: (v: number) => void, tone: string, accent: string, sign: string) => (
    <div>
      <div className="mb-2 flex items-baseline justify-between">
        <label htmlFor={id} className="text-sm font-semibold text-fg-2">{label}</label>
        <output htmlFor={id} className={`w-16 text-right font-mono text-xl font-bold tabular-nums ${tone}`}>{sign}{fmtInt(value)}%</output>
      </div>
      <input id={id} type="range" min={min} max={max} step={1} value={value} onChange={(e) => set(Number(e.target.value))}
        className={`h-11 w-full cursor-pointer ${accent} ${FOCUS}`} aria-valuetext={`${sign}${value}%`} />
      <div className="flex justify-between font-mono text-xs text-muted tabular-nums"><span>{sign}{min}%</span><span>{sign}{max}%</span></div>
    </div>
  );
  return (
    <div className="grid gap-6 md:grid-cols-[1fr_1.05fr] md:gap-8">
      <div className="grid content-start gap-5">
        <div className="flex items-center justify-between"><ModeBadge mode="real" /><DemoNote /></div>
        <p className="text-[15px] text-fg-2">HPG, giá vốn <b className="font-mono tabular-nums">{fmtBoardPrice(cost)}</b>. Kéo để đặt quy tắc:</p>
        {slider(tpId, "Chốt lãi khi lãi từ", tp, 5, 40, setTp, "text-pos", "accent-pos", "+")}
        {slider(slId, "Cắt lỗ khi lỗ từ", sl, 2, 20, setSl, "text-neg", "accent-neg", "-")}
        <dl className="grid grid-cols-2 gap-3 text-center">
          <div className="rounded-xl border border-line bg-sunken p-3"><dt className="text-[13px] text-muted">Giá chốt lãi</dt><dd className="font-mono text-lg font-bold text-pos tabular-nums">{fmtBoardPrice(tpPrice)}</dd></div>
          <div className="rounded-xl border border-line bg-sunken p-3"><dt className="text-[13px] text-muted">Giá cắt lỗ</dt><dd className="font-mono text-lg font-bold text-neg tabular-nums">{fmtBoardPrice(slPrice)}</dd></div>
        </dl>
      </div>
      <div className="rounded-2xl border border-line bg-sunken p-5">
        <p className="flex items-center gap-2 text-sm font-bold"><Send className="size-4 text-attn" aria-hidden="true" />Xem trước tin Telegram</p>
        <div className="mt-3 grid gap-2.5">
          {[
            ["Chốt lãi", `Lãi từ +${tp}%`, "text-pos"],
            ["Cắt lỗ", `Lỗ từ -${sl}%`, "text-neg"],
          ].map(([kind, rule, tone]) => (
            <div key={kind} className="rounded-xl rounded-tl-sm bg-surface p-3.5 text-[15px] leading-relaxed">
              <p className="text-xs font-semibold text-muted">Paper2Pro Bot</p>
              <p className="mt-0.5"><b>HPG</b> đạt quy tắc <b className={tone}>{kind}</b>: <span className="font-mono tabular-nums">{rule}</span> · đóng cửa <span className="font-mono tabular-nums">{fmtDate("2026-12-11")}</span></p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[13px] leading-snug text-muted">Tin chỉ có mã, tên quy tắc và ngày: không kèm số lượng hay giá vốn. Hệ thống không tự bán; bạn tự quyết định chốt.</p>
      </div>
    </div>
  );
}

export function InteractivePreview({ capital }: { capital: number | null }) {
  const [tab, setTab] = useState<TabId>("lenh");
  const [version, setVersion] = useState(0);
  const swipe = useSwipe(TABS.findIndex(t => t.id === tab), TABS.length, i => setTab(TABS[i].id));
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const base = useId();
  const onKey = (e: KeyboardEvent, i: number) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    const to = e.key === "Home" ? 0 : e.key === "End" ? TABS.length - 1 : d ? (i + d + TABS.length) % TABS.length : -1;
    if (to < 0) return;
    e.preventDefault();
    setTab(TABS[to].id);
    refs.current[to]?.focus();
  };
  return (
    <section id="dau-tu-gia-lap" aria-labelledby="sandbox-title" className="scroll-mt-20 bg-surface py-20 lg:py-28">
      <div className={WRAP}>
        <SectionHead id="sandbox-title" kicker="Trải nghiệm trực tiếp" title="Thử ngay trên trang, chưa cần tài khoản"
          lead="Ba góc nhỏ của Paper2Pro: tính một lệnh mua vốn ảo, đọc một mã bằng nhiều phương pháp, và đặt quy tắc cảnh báo." />
        <div className={`${CARD} overflow-hidden`}>
          <div className="p2p-toolbar flex items-center gap-2 border-b border-line bg-bg/60 p-2">
          <div role="tablist" aria-label="Bản thử" className="grid flex-1 grid-cols-3 gap-1">
            {TABS.map((t, i) => {
              const on = tab === t.id;
              return (
                <button key={t.id} ref={(el) => { refs.current[i] = el; }} type="button" role="tab" id={`${base}-${t.id}-tab`}
                  aria-selected={on} aria-controls={`${base}-${t.id}`} tabIndex={on ? 0 : -1}
                  onClick={() => setTab(t.id)} onKeyDown={(e) => onKey(e, i)}
                  className={`relative flex min-h-14 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl px-1 text-xs font-semibold sm:text-sm md:flex-row transition-colors duration-150 sm:px-5 ${FOCUS} focus-visible:-outline-offset-4 ${on ? "text-fg" : "text-muted hover:text-fg"}`}>
                  <t.icon className={`size-4.5 ${on ? "text-path-4" : ""}`} aria-hidden="true" />{t.label}
                  <span aria-hidden="true" className={`absolute inset-x-3 bottom-0 h-0.5 rounded-full transition-colors duration-150 ${on ? "bg-brand" : "bg-transparent"}`} />
                </button>
              );
            })}
          </div>
          <button type="button" title="Đặt lại cả ba bản thử" aria-label="Đặt lại cả ba bản thử" onClick={() => setVersion(v => v + 1)}
            className={`grid size-10 shrink-0 cursor-pointer place-items-center rounded-xl text-muted hover:bg-surface hover:text-path-4 ${FOCUS}`}>
            <RotateCcw size={17} />
          </button>
          </div>
          <div {...swipe} key={version} className="grid p-3 sm:p-8">
            {TABS.map((t) => {
              const on = tab === t.id;
              return (
                <div key={t.id} role="tabpanel" id={`${base}-${t.id}`} aria-labelledby={`${base}-${t.id}-tab`}
                  inert={!on} aria-hidden={!on} className={`[grid-area:1/1] transition-opacity duration-200 ${on ? "opacity-100" : "invisible opacity-0"}`}>
                  {t.id === "lenh" ? <OrderPanel capital={capital ?? DEMO_CAPITAL} /> : t.id === "phan-tich" ? <AnalysisPanel /> : <RulesPanel />}
                </div>
              );
            })}
          </div>
          {/* Lời mời theo tab: ba bản xếp chồng trong cùng ô lưới, bản ẩn `invisible` + `inert`, nên dải luôn cao bằng
              bản dài nhất và nút không đổi chỗ khi đổi tab (CLS = 0) */}
          <div className="grid border-t border-line bg-sunken/60 px-5 py-4 sm:px-8">
            {TABS.map((t) => {
              const on = tab === t.id;
              const next = NEXT[t.id];
              return (
                <div key={t.id} inert={!on} aria-hidden={!on}
                  className={`flex flex-col items-center justify-between gap-3 transition-opacity duration-200 [grid-area:1/1] sm:flex-row ${on ? "opacity-100" : "invisible opacity-0"}`}>
                  <p className="text-center text-[15px] text-fg-2 sm:text-left">{next.text(capital ?? DEMO_CAPITAL)}</p>
                  <Link href={next.href} className={`${BTN_MAIN} min-h-11 w-full sm:w-auto`}>{next.label}<ArrowRight className="size-4" aria-hidden="true" /></Link>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
