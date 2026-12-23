"use client";

// Trận theo luật cũ của Đấu Trường Nến Mù (mua tất tay, bán hết, mỗi giây một nến), chỉ cho phòng thách đấu tạo trước ngày
// đổi luật 23/12/2026. Phòng mở 7 ngày: hết các phòng đó thì xóa cả thư mục này, `lib/games/duelClassic.ts` và nhánh luật 1
// ở `wyckoff/duel_rooms.py`. Hết nến thì gửi nhật ký lệnh lên để server chấm.
import { DoorOpen, Hourglass, Play, Zap } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtBoardPrice, fmtInt, fmtMoney, fmtPct2 } from "@/lib/format";
import { round2, type DuelRoom, type Outcome } from "@/lib/games/duel";
import {
  BAR_MS, COUNTDOWN_SECONDS, botBookAt, buyAll, classicFoe, entryOf, navOf, newBook, ordersOf, outcomeOf, roiPct, sellAll, toVnd,
  type ClassicRules, type DuelOrder,
} from "@/lib/games/duelClassic";
import { DuelChart } from "./DuelChart";
import { DuelControls, DuelLog, type DuelNotice } from "./DuelControls";
import { DuelHud, type HudState } from "./DuelHud";

type Phase = "countdown" | "running" | "ending" | "summary";
const TOAST_MS = 2500;
/** Giữ màn Hết giờ trước khi sang kết quả */
const ENDING_MS = 1600;
const TITLE: Record<Outcome | "pending", string> = { win: "Bạn thắng trận!", draw: "Hòa trận", lose: "Đối thủ thắng", pending: "Đã xong lượt của bạn" };

export function ClassicMatch({ room, rules, onSubmit, onQuit, result }: {
  room: DuelRoom;
  rules: ClassicRules;
  /** Hết nến: gửi lệnh Mua, Bán của người chơi */
  onSubmit: (orders: DuelOrder[]) => void;
  onQuit: () => void;
  /** Trạng thái gửi, bảng của phòng: hiện dưới kết quả */
  result: ReactNode;
}) {
  // Phòng tải lại sau khi gửi lượt có thể đổi đối thủ: giữ nguyên đối thủ lúc vào trận
  const [scenario] = useState(room.scenario);
  const [foe] = useState(() => classicFoe(room));
  const [phase, setPhase] = useState<Phase>("countdown");
  const [cur, setCur] = useState(rules.leadBars - 1);
  const [book, setBook] = useState(() => newBook(rules));
  const [paused, setPaused] = useState(false);
  const [count, setCount] = useState(COUNTDOWN_SECONDS);
  const [toast, setToast] = useState<{ key: number; side: "BUY" | "SELL"; text: string; price: string } | null>(null);
  const [notice, setNotice] = useState<DuelNotice | null>(null);
  const finishedRef = useRef(false);
  const noticeKey = useRef(0);

  const say = useCallback((text: string, tone: DuelNotice["tone"]) => {
    noticeKey.current += 1;
    setNotice({ key: noticeKey.current, text, tone });
  }, []);

  const last = scenario.bars.length - 1;
  const lead = rules.leadBars;
  const canTrade = phase === "running" && !paused && cur >= lead && cur < last;
  const locked = phase === "countdown" ? "Chờ đếm ngược xong"
    : phase === "ending" ? "Hết giờ: đang tất toán"
      : paused ? "Đang tạm dừng: bấm Tiếp tục (P)" : null;

  // Đếm ngược 3, 2, 1
  useEffect(() => {
    if (phase !== "countdown" || paused) return;
    const id = window.setTimeout(() => {
      if (count <= 1) setPhase("running");
      else setCount((c) => c - 1);
    }, 1000);
    return () => window.clearTimeout(id);
  }, [phase, count, paused]);

  // Mỗi giây một nến; tạm dừng thì đứng lại
  useEffect(() => {
    if (phase !== "running" || paused || cur >= last) return;
    const id = window.setTimeout(() => setCur((c) => Math.min(c + 1, last)), BAR_MS);
    return () => window.clearTimeout(id);
  }, [phase, paused, scenario, cur, last]);

  // Lệnh của đối thủ khớp ở nến vừa hiện: thông báo ngắn
  useEffect(() => {
    if (phase !== "running") return;
    const f = foe.fills.find((x) => x.i === cur && x.side !== "SETTLE");
    if (!f) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToast({ key: cur, side: f.side === "BUY" ? "BUY" : "SELL", text: `${foe.name} vừa ${f.side === "BUY" ? "MUA" : "BÁN"}`, price: fmtBoardPrice(f.price) });
    const id = window.setTimeout(() => setToast((t) => (t?.key === cur ? null : t)), TOAST_MS);
    return () => window.clearTimeout(id);
  }, [phase, foe, cur]);

  // Hết nến: tất toán ở giá đóng cửa nến cuối, gửi lượt đấu; giữ màn Hết giờ một nhịp
  useEffect(() => {
    if (phase !== "running" || cur < last || finishedRef.current) return;
    finishedRef.current = true;
    const settled = sellAll(book, rules, last, scenario.bars[last].c, true) ?? book;
    onSubmit(ordersOf(settled.fills));
    // Một lần khi hết nến (finishedRef chặn chạy lại)
    setBook(settled);
    setToast(null);
    setNotice(null);
    setPhase("ending");
  }, [phase, scenario, rules, book, cur, last, onSubmit]);

  useEffect(() => {
    if (phase !== "ending") return;
    const id = window.setTimeout(() => setPhase("summary"), ENDING_MS);
    return () => window.clearTimeout(id);
  }, [phase]);

  const buy = useCallback(() => {
    if (!canTrade) {
      if (locked) say(locked, "muted");
      return;
    }
    const r = rules;
    if (book.qty > 0) return say("Đang giữ cổ phiếu: bán trước rồi mới mua lại", "neg");
    if (book.buys >= r.maxBuys) return say(`Đã dùng hết ${r.maxBuys} lượt Mua`, "neg");
    const nb = buyAll(book, r, cur, scenario.bars[cur].c);
    if (!nb) return say("Không đủ tiền cho một lô 100 cp", "neg");
    const f = nb.fills[nb.fills.length - 1];
    setBook(nb);
    navigator.vibrate?.(25);
    say(`Đã mua ${fmtInt(f.qty)} cp @ ${fmtBoardPrice(f.price)} · còn ${r.maxBuys - nb.buys} lượt Mua`, "pos");
  }, [canTrade, locked, scenario, rules, book, cur, say]);

  const sell = useCallback(() => {
    if (!canTrade) {
      if (locked) say(locked, "muted");
      return;
    }
    const r = rules;
    if (book.qty <= 0) return say("Chưa có cổ phiếu để bán", "neg");
    if (book.sells >= r.maxSells) return say(`Hết ${r.maxSells} lượt Bán: vị thế tự tất toán khi hết giờ`, "neg");
    const nb = sellAll(book, r, cur, scenario.bars[cur].c);
    if (!nb) return;
    const f = nb.fills[nb.fills.length - 1];
    setBook(nb);
    navigator.vibrate?.(25);
    say(`Đã bán ${fmtInt(f.qty)} cp @ ${fmtBoardPrice(f.price)}, nhận ${fmtMoney(f.value - f.fee - f.tax)} · còn ${r.maxSells - nb.sells} lượt Bán`, "pos");
  }, [canTrade, locked, scenario, rules, book, cur, say]);

  const inMatch = phase === "running" || phase === "countdown";
  const togglePause = useCallback(() => {
    if (inMatch) setPaused((p) => !p);
  }, [inMatch]);

  // Rời tab, ẩn cửa sổ: tự tạm dừng
  useEffect(() => {
    if (!inMatch) return;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") setPaused(true);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [inMatch]);

  // Đang đấu phòng: đóng tab hay tải lại trang thì lượt chưa được ghi, hỏi trước
  useEffect(() => {
    if (!inMatch) return;
    const onLeave = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [inMatch]);

  // Phím tắt: B mua, S bán, P hoặc Esc tạm dừng / tiếp tục
  useEffect(() => {
    if (!inMatch) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      const k = e.key.toLowerCase();
      if (k === "b" || k === "1") {
        e.preventDefault();
        buy();
      } else if (k === "s" || k === "2") {
        e.preventDefault();
        sell();
      } else if (k === "p" || (k === "escape" && paused)) {
        e.preventDefault();
        togglePause();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inMatch, paused, buy, sell, togglePause]);

  const foeBook = useMemo(() => botBookAt(rules, foe.fills, cur), [rules, foe.fills, cur]);
  const meNav = navOf(book, scenario.bars, cur);
  const foeNav = navOf(foeBook, scenario.bars, cur);
  const entry = entryOf(book);
  const holdPct = entry ? ((toVnd(scenario.bars[cur].c) * entry.qty) / (entry.value + entry.fee) - 1) * 100 : null;
  const me = { nav: meNav, pct: roiPct(meNav, rules), fills: book.fills };
  const them = { nav: foeNav, pct: roiPct(foeNav, rules), fills: foeBook.fills };
  // Hậu quả nếu bấm ngay (cùng công thức với lệnh thật)
  const price = scenario.bars[cur].c;
  const buyFill = book.qty === 0 ? buyAll(book, rules, cur, price)?.fills.at(-1) : undefined;
  const sellFill = book.qty > 0 ? sellAll(book, rules, cur, price)?.fills.at(-1) : undefined;

  const chart = (
    <DuelChart bars={scenario.bars} cur={cur} mine={book.fills} foe={foeBook.fills} entry={entry ? entry.price : null} lead={lead} />
  );

  if (phase === "summary") {
    const outcome = foe.pending ? "pending" : outcomeOf(me.pct, roiPct(foe.finalNavVnd, rules));
    return (
      <section aria-labelledby="duel-result" className="game-card mx-auto flex w-full max-w-[1040px] animate-game-rise flex-col gap-4 rounded-2xl p-4 sm:p-6">
        <div>
          <h1 id="duel-result" className="m-0 text-2xl font-bold text-fg sm:text-3xl">{TITLE[outcome]}</h1>
          <p className="m-0 mt-1 text-sm text-fg-2 tabular-nums">
            Bạn {fmtPct2(round2(me.pct))}{!foe.pending && <>, {foe.name} {fmtPct2(round2(them.pct))}</>}. Phòng này theo luật cũ nên không cộng Hạt Mầm.
          </p>
        </div>
        <div className="h-[clamp(240px,45dvh,420px)] overflow-hidden rounded-lg border border-line bg-sunken px-1 pt-1">{chart}</div>
        {result}
      </section>
    );
  }

  const secondsLeft = last - cur;
  const hudState: HudState = phase === "ending" ? "ended" : paused ? "paused" : phase === "countdown" ? "countdown" : "running";
  const settle = book.fills.find((f) => f.side === "SETTLE");
  return (
    <div className="flex flex-col gap-3">
      <DuelHud
        foeInfo={foe} me={me} foe={them} secondsLeft={secondsLeft} totalSeconds={rules.runBars} bar={cur + 1} totalBars={scenario.bars.length}
        state={hudState} canPause={inMatch} onPause={togglePause}
        ammo={{ buys: book.buys, maxBuys: rules.maxBuys, sells: book.sells, maxSells: rules.maxSells }}
      />

      {/* Bàn đấu: biểu đồ 8 phần bên trái, bàn lệnh và nhật ký 4 phần bên phải (như bàn điều tra của Thám Tử) */}
      <div className="grid grid-cols-1 gap-3 lg:h-[clamp(500px,calc(100dvh-300px),720px)] lg:grid-cols-12 lg:gap-4">
        <section aria-label="Biểu đồ trận đấu" className="game-card relative flex animate-game-rise flex-col overflow-hidden rounded-xl border border-transparent lg:col-span-8 lg:min-h-0">
          <header className="flex items-center gap-3 border-b border-line px-3 py-2.5 sm:px-4">
            <span className="hidden size-9 shrink-0 place-items-center rounded-lg border border-game-duel/40 bg-game-duel/10 text-game-duel sm:grid">
              <Zap className="size-4.5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="m-0 font-mono text-xs font-semibold tracking-wider text-game-duel">{scenario.source === "real" ? "MÃ ẨN DANH" : "MÃ MÔ PHỎNG"}</p>
              <p className="m-0 text-sm font-bold text-fg">Nến ngày · nến {cur + 1}/{scenario.bars.length}</p>
            </div>
            <span className="hidden items-center gap-3 text-xs text-muted md:flex">
              <span className="inline-flex items-center gap-1"><span aria-hidden className="text-pos">▲</span>Bạn</span>
              <span className="inline-flex items-center gap-1"><span aria-hidden className="text-game-duel">▲</span>{foe.name}</span>
              <span className="inline-flex items-center gap-1.5"><span aria-hidden className="w-4 border-t border-dashed border-medal-gold" />Giá vốn</span>
            </span>
          </header>
          <div className="relative h-[clamp(240px,calc(100dvh-500px),560px)] px-1 pt-1 lg:h-auto lg:min-h-0 lg:flex-1">
            <div className={cx("h-full", paused && "pointer-events-none blur-md select-none")} aria-hidden={paused}>{chart}</div>
            {toast && (
              <div key={toast.key} role="status" className="pointer-events-none absolute top-2 left-2 z-10 inline-flex max-w-[70%] animate-game-rise items-center gap-2 rounded-full border border-game-duel/50 bg-bg/90 py-1 pr-3 pl-1 text-[13px] font-semibold whitespace-nowrap text-fg-2 shadow-lg backdrop-blur">
                <span className={cx("grid size-6 shrink-0 place-items-center rounded-full font-mono text-xs font-black", toast.side === "BUY" ? "bg-pos text-on-pos" : "bg-neg text-on-neg")}>{toast.side === "BUY" ? "B" : "S"}</span>
                <span className="truncate">{toast.text}</span>
                <b className="font-mono text-fg tabular-nums">@ {toast.price}</b>
              </div>
            )}
            {phase === "countdown" && !paused && (
              <div className="absolute inset-0 z-10 grid place-items-center bg-bg/45 backdrop-blur-[1px]">
                <div className="flex flex-col items-center gap-2 px-4 text-center">
                  <span key={count} role="timer" aria-label={`Bắt đầu sau ${count} giây`} className="grid size-24 animate-game-pop place-items-center rounded-full border-2 border-game-accent bg-bg/80 font-mono text-5xl font-black text-game-accent">{count}</span>
                  <span className="rounded-full bg-bg/80 px-3 py-1 text-sm text-fg-2">Đọc {lead} nến đầu. Nến {lead + 1} chạy ra sau đếm ngược.</span>
                </div>
              </div>
            )}
            {phase === "ending" && (
              <div className="absolute inset-0 z-20 grid place-items-center bg-bg/55" role="alert">
                <div className="flex animate-game-pop flex-col items-center gap-2 px-4 text-center">
                  <Hourglass className="size-8 text-neg" aria-hidden />
                  <p className="m-0 text-xl font-black tracking-wide text-fg">HẾT GIỜ</p>
                  <p className="m-0 max-w-sm text-sm text-fg-2">
                    {settle
                      ? <>Tự bán {fmtInt(settle.qty)} cp ở giá đóng cửa nến {last + 1}: {fmtBoardPrice(settle.price)}. Đang chấm kết quả sau phí, thuế...</>
                      : "Bạn đang cầm tiền mặt, không cần tất toán. Đang chấm kết quả..."}
                  </p>
                </div>
              </div>
            )}
            {paused && (
              <div className="absolute inset-0 z-20 grid place-items-center bg-bg/60">
                <div role="dialog" aria-label="Trận đang tạm dừng" className="flex animate-game-pop flex-col items-center gap-3 px-4 text-center">
                  <p className="m-0 text-lg font-bold text-fg">Đã tạm dừng</p>
                  <p className="m-0 text-sm text-muted">Biểu đồ được che lại. Còn {secondsLeft} giây.</p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Button autoFocus onClick={togglePause} className="inline-flex h-11 items-center gap-2 px-5">
                      <Play className="size-4" aria-hidden /> Tiếp tục (P)
                    </Button>
                    <Button variant="ghost" onClick={onQuit} className="inline-flex h-11 items-center gap-2">
                      <DoorOpen className="size-4" aria-hidden /> Bỏ trận
                    </Button>
                  </div>
                  <p className="m-0 max-w-xs text-xs text-muted">
                    Bỏ trận thì lượt đấu chưa được ghi, vào lại phòng để đấu từ đầu.
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>

        <div className="contents lg:col-span-4 lg:flex lg:min-h-0 lg:flex-col lg:gap-3">
          <DuelControls
            rules={rules} entry={entry} holdPct={holdPct} cash={book.cash} buys={book.buys} sells={book.sells}
            canBuy={canTrade && book.qty === 0 && book.buys < rules.maxBuys && !!buyFill}
            canSell={canTrade && book.qty > 0 && book.sells < rules.maxSells}
            onBuy={buy} onSell={sell}
            buyPreview={buyFill ? { qty: buyFill.qty, cost: buyFill.value + buyFill.fee } : null}
            sellPreview={sellFill ? { qty: sellFill.qty, receive: sellFill.value - sellFill.fee - sellFill.tax } : null}
            locked={locked} notice={notice}
          />
          <DuelLog foeName={foe.name} mine={book.fills} foe={foeBook.fills} />
        </div>
      </div>
      <p className="m-0 text-center text-xs leading-relaxed text-muted">
        Dữ liệu lịch sử để luyện phản xạ, không phải khuyến nghị mua bán.
      </p>
    </div>
  );
}
