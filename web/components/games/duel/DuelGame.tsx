"use client";

// Đấu Trường Nến Mù (#103, docs/games.md#đấu-trường-nến-mù): sảnh chờ -> đếm ngược 3 giây -> 60 nến chạy mỗi giây một
// nến -> tổng kết. Kịch bản và lệnh của bot lấy từ `POST /api/games/duel/round` (tải sẵn khi mở sảnh); lệnh của người
// chơi tính ở trình duyệt bằng cùng công thức với server (`lib/games/duel.ts`). Rời tab hoặc ẩn cửa sổ thì trận tự tạm
// dừng; tạm dừng thì biểu đồ bị che. Hạt Mầm, thành tích, kịch bản đã chơi lưu localStorage.
// Thách đấu bạn bè (giai đoạn 2): `?phong=` mở sảnh phòng, đối thủ là bóng ma chạy lại lệnh của chủ phòng; hết nến thì
// gửi nhật ký lệnh để server chấm lại (`POST /api/games/duels/{mã}/play`). Sau trận với bot có thẻ tạo phòng; `?giai=`
// (nút Thách đấu 1v1 ở trang giải nhóm) gửi lời thách đấu tới thành viên giải.
import { Clock3, Play, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { errMessage } from "@/components/portfolio/OrderTicket";
import { cx } from "@/components/ui/Card";
import { getDuelRound, getDuelRoom, getLeague, playDuelRoom } from "@/lib/api";
import { fmtBoardPrice } from "@/lib/format";
import {
  BAR_MS, COUNTDOWN_SECONDS, EMPTY_DUEL_RECORD, botBookAt, botFoe, buyAll, entryOf, markSeen, navOf, newBook, ordersOf,
  outcomeOf, readRecord, readSeeds, readSeen, roiPct, roomArena, roomFoe, saveResult, sellAll, toVnd,
  type Book, type BotId, type DuelArena, type DuelFoe, type DuelRoom, type DuelScenario, type Outcome,
} from "@/lib/games/duel";
import { DUEL_GAME_HREF } from "@/lib/market";
import { DuelChart } from "./DuelChart";
import { DuelControls, DuelLog } from "./DuelControls";
import { DuelLobby } from "./DuelLobby";
import { ChallengeCreate, RoomBoard, RoomLobby } from "./DuelRoom";
import { DuelSummary } from "./DuelSummary";
import { DuelHud } from "./DuelHud";

type Phase = "lobby" | "countdown" | "running" | "summary";
/** `pending`: phòng chưa có ai để đấu cùng, kết quả có sau khi người kia đấu (không cộng Hạt Mầm) */
type Finish = { outcome: Outcome | "pending"; seeds: number; newBest: boolean };

const noSubscribe = () => () => {};
const TOAST_MS = 2200;

export function DuelGame({ roomCode = null, leagueCode = null }: {
  /** Mã phòng thách đấu từ `?phong=` */
  roomCode?: string | null;
  /** Mã giải nhóm từ `?giai=`: lời thách đấu tạo sau trận gửi tới thành viên giải */
  leagueCode?: string | null;
}) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("lobby");
  const [bot, setBot] = useState<BotId>("disciplined");
  const [prepared, setPrepared] = useState<DuelScenario | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scenario, setScenario] = useState<DuelArena | null>(null);
  const [foe, setFoe] = useState<DuelFoe | null>(null);
  /** Trận đang chơi là lượt nhận thách đấu của phòng này */
  const [playing, setPlaying] = useState<string | null>(null);
  const [room, setRoom] = useState<DuelRoom | null>(null);
  const [roomLoading, setRoomLoading] = useState(false);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [league, setLeague] = useState<{ code: string; name: string } | null>(null);
  const [cur, setCur] = useState(0);
  const [book, setBook] = useState<Book | null>(null);
  const [paused, setPaused] = useState(false);
  const [count, setCount] = useState(COUNTDOWN_SECONDS);
  const [toast, setToast] = useState<{ key: number; text: string } | null>(null);
  const [finish, setFinish] = useState<Finish | null>(null);
  const storedRecord = useSyncExternalStore(noSubscribe, readRecord, () => EMPTY_DUEL_RECORD);
  const storedSeeds = useSyncExternalStore(noSubscribe, readSeeds, () => 0);
  const [after, setAfter] = useState<{ seeds: number; record: typeof storedRecord } | null>(null);
  const finishedRef = useRef(false);
  const fetchingRef = useRef(false);

  /** Tải sẵn trận kế tiếp để bấm Vào trận là chơi ngay. */
  const prefetch = useCallback(async (): Promise<DuelScenario | null> => {
    if (fetchingRef.current) return null;
    fetchingRef.current = true;
    setError(null);
    try {
      const r = await getDuelRound(readSeen());
      setPrepared(r.scenario);
      return r.scenario;
    } catch {
      setError("Không tải được biểu đồ. Kiểm tra kết nối rồi bấm lại.");
      return null;
    } finally {
      fetchingRef.current = false;
    }
  }, []);

  useEffect(() => {
    // Tải sẵn một lần khi mở sảnh; lỗi thì hiện thông báo, bấm Vào trận sẽ thử lại
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void prefetch();
  }, [prefetch]);

  // Mở phòng thách đấu theo `?phong=`
  useEffect(() => {
    if (!roomCode) return;
    const ctl = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRoomLoading(true);
    setRoomError(null);
    setRoom(null);
    setPhase("lobby");
    getDuelRoom(roomCode, ctl.signal)
      .then(setRoom)
      .catch((e) => {
        if (!ctl.signal.aborted) setRoomError(errMessage(e, "Không mở được phòng thách đấu.").message);
      })
      .finally(() => {
        if (!ctl.signal.aborted) setRoomLoading(false);
      });
    return () => ctl.abort();
  }, [roomCode]);

  // Tên giải nhóm cho thẻ gửi lời thách đấu (`?giai=`); không phải thành viên thì không gắn giải
  useEffect(() => {
    if (!leagueCode) return;
    const ctl = new AbortController();
    getLeague(leagueCode, ctl.signal)
      .then((lg) => setLeague({ code: leagueCode, name: lg.name }))
      .catch(() => {
        if (!ctl.signal.aborted) setLeague(null);
      });
    return () => ctl.abort();
  }, [leagueCode]);

  const begin = (s: DuelArena, f: DuelFoe, code: string | null = null) => {
    finishedRef.current = false;
    setScenario(s);
    setFoe(f);
    setPlaying(code);
    setCur(s.rules.leadBars - 1);
    setBook(newBook(s.rules));
    setPaused(false);
    setToast(null);
    setFinish(null);
    setCount(COUNTDOWN_SECONDS);
    setPhase("countdown");
  };

  const start = async () => {
    if (loading) return;
    let s = prepared;
    if (!s) {
      setLoading(true);
      s = await prefetch();
      setLoading(false);
      if (!s) return;
    }
    markSeen(s.id);
    setPrepared(null);
    begin(s, botFoe(s, bot));
    void prefetch();
  };

  const acceptRoom = () => {
    if (!room) return;
    setRoomError(null);
    begin(roomArena(room), roomFoe(room), room.code);
  };

  /** Rời phòng thách đấu về sảnh đấu với bot */
  const toBots = () => {
    setPlaying(null);
    setPhase("lobby");
    if (roomCode) router.push(DUEL_GAME_HREF);
  };

  const last = scenario ? scenario.bars.length - 1 : 0;
  const lead = scenario?.rules.leadBars ?? 20;
  const canTrade = phase === "running" && !paused && cur >= lead && cur < last;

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
    if (phase !== "running" || paused || !scenario || cur >= last) return;
    const id = window.setTimeout(() => setCur((c) => Math.min(c + 1, last)), BAR_MS);
    return () => window.clearTimeout(id);
  }, [phase, paused, scenario, cur, last]);

  // Lệnh của đối thủ khớp ở nến vừa hiện: thông báo ngắn
  useEffect(() => {
    if (phase !== "running" || !foe) return;
    const f = foe.fills.find((x) => x.i === cur && x.side !== "SETTLE");
    if (!f) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToast({ key: cur, text: `${foe.name} vừa ${f.side === "BUY" ? "MUA" : "BÁN"} @ ${fmtBoardPrice(f.price)}` });
    const id = window.setTimeout(() => setToast((t) => (t?.key === cur ? null : t)), TOAST_MS);
    return () => window.clearTimeout(id);
  }, [phase, foe, cur]);

  // Hết nến: tất toán ở giá đóng cửa nến cuối, chấm trận, lưu Hạt Mầm
  useEffect(() => {
    if (phase !== "running" || !scenario || !foe || !book || cur < last || finishedRef.current) return;
    finishedRef.current = true;
    const settled = sellAll(book, scenario.rules, last, scenario.bars[last].c, true) ?? book;
    const mePct = roiPct(navOf(settled, scenario.bars, last), scenario.rules);
    const foePct = roiPct(foe.finalNavVnd, scenario.rules);
    const outcome = foe.pending ? "pending" : outcomeOf(mePct, foePct);
    const saved = outcome === "pending" ? { seeds: readSeeds(), record: readRecord(), newBest: false } : saveResult(outcome, mePct);
    if (playing) {
      // Lượt nhận thách đấu: server chấm lại cùng công thức và lưu lên bảng của phòng
      playDuelRoom(playing, ordersOf(settled.fills)).then(setRoom).catch((e) => setRoomError(errMessage(e, "Không gửi được kết quả lên bảng của phòng.").message));
    }
    setBook(settled);
    setAfter({ seeds: saved.seeds, record: saved.record });
    setFinish({ outcome, seeds: saved.seeds, newBest: saved.newBest });
    setToast(null);
    setPhase("summary");
  }, [phase, scenario, foe, book, cur, last, playing]);

  const buy = useCallback(() => {
    if (!canTrade || !scenario || !book) return;
    const nb = buyAll(book, scenario.rules, cur, scenario.bars[cur].c);
    if (nb) setBook(nb);
  }, [canTrade, scenario, book, cur]);
  const sell = useCallback(() => {
    if (!canTrade || !scenario || !book) return;
    const nb = sellAll(book, scenario.rules, cur, scenario.bars[cur].c);
    if (nb) setBook(nb);
  }, [canTrade, scenario, book, cur]);
  const canPause = phase === "running" || phase === "countdown";
  const togglePause = useCallback(() => {
    if (canPause) setPaused((p) => !p);
  }, [canPause]);

  // Rời tab, ẩn cửa sổ: tự tạm dừng
  useEffect(() => {
    if (!canPause) return;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") setPaused(true);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [canPause]);

  // Phím tắt: B mua, S bán, P hoặc Esc tạm dừng / tiếp tục
  useEffect(() => {
    if (!canPause) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      const k = e.key.toLowerCase();
      if (k === "b") {
        e.preventDefault();
        buy();
      } else if (k === "s") {
        e.preventDefault();
        sell();
      } else if (k === "p" || (k === "escape" && paused)) {
        e.preventDefault();
        togglePause();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canPause, paused, buy, sell, togglePause]);

  if (phase === "lobby" || !scenario || !foe || !book) {
    if (roomCode) {
      return <RoomLobby code={roomCode} room={room} loading={roomLoading} error={roomError} onAccept={acceptRoom} onBots={toBots} />;
    }
    return (
      <DuelLobby
        rules={prepared?.rules ?? scenario?.rules ?? null} bot={bot} onBot={setBot}
        record={after?.record ?? storedRecord} seeds={after?.seeds ?? storedSeeds}
        loading={loading} error={error} onStart={start} league={league}
      />
    );
  }

  const rules = scenario.rules;
  const foeBook = botBookAt(rules, foe.fills, cur);
  const meNav = navOf(book, scenario.bars, cur);
  const foeNav = navOf(foeBook, scenario.bars, cur);
  const entry = entryOf(book);
  const holdPct = entry ? ((toVnd(scenario.bars[cur].c) * entry.qty) / (entry.value + entry.fee) - 1) * 100 : null;
  const me = { nav: meNav, pct: roiPct(meNav, rules), fills: book.fills };
  const them = { nav: foeNav, pct: roiPct(foeNav, rules), fills: foeBook.fills };

  const chart = (
    <DuelChart bars={scenario.bars} cur={cur} mine={book.fills} foe={foeBook.fills} entry={entry ? entry.price : null} />
  );

  if (phase === "summary" && finish) {
    return (
      <DuelSummary
        scenario={scenario} foeName={foe.name} outcome={finish.outcome} me={me} foe={them} seeds={finish.seeds} newBest={finish.newBest}
        chart={chart}
        challenge={playing ? (
          room?.played ? <RoomBoard room={room} />
            : roomError ? <p className="m-0 text-sm text-neg" role="alert">{roomError}</p>
              : <p className="m-0 text-sm text-muted" role="status">Đang gửi kết quả lên bảng của phòng...</p>
        ) : (
          <ChallengeCreate key={`${scenario.id}-${book.fills.length}-${finish.seeds}`} scenarioId={scenario.id} orders={ordersOf(book.fills)} league={league} />
        )}
        onRematch={playing ? undefined : () => begin(scenario, foe)}
        onChangeBot={playing ? toBots : () => setPhase("lobby")}
        changeLabel={playing ? "Đấu với bot" : "Đổi đối thủ"}
      />
    );
  }

  const session = Math.max(0, cur - (lead - 1));
  const secondsLeft = last - cur;
  const hudState = paused ? "paused" : phase === "countdown" ? "countdown" : "running";
  return (
    <div className="flex flex-col gap-3">
      <DuelHud
        foeInfo={foe} me={me} foe={them} secondsLeft={secondsLeft} totalSeconds={rules.runBars} session={session} runBars={rules.runBars}
        state={hudState} canPause={canPause} onPause={togglePause}
      />

      {/* Bàn đấu: biểu đồ 8 phần bên trái, bàn lệnh và nhật ký 4 phần bên phải (như bàn điều tra của Thám Tử) */}
      <div className="grid grid-cols-1 gap-3 lg:h-[clamp(500px,calc(100dvh-300px),720px)] lg:grid-cols-12 lg:gap-4">
        <section aria-label="Biểu đồ trận đấu" className="relative flex animate-game-rise flex-col overflow-hidden rounded-xl border border-line bg-linear-to-b from-surface to-sunken lg:col-span-8 lg:min-h-0">
          <header className="flex items-center gap-3 border-b border-line px-3 py-2.5 sm:px-4">
            <span className="hidden size-9 shrink-0 place-items-center rounded-lg border border-game-accent/40 bg-game-accent/10 text-game-accent sm:grid">
              <Zap className="size-4.5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="m-0 font-mono text-xs font-semibold tracking-wider text-game-accent">{scenario.source === "real" ? "MÃ ẨN DANH" : "MÃ MÔ PHỎNG"}</p>
              <p className="m-0 text-sm font-bold text-fg">Nến ngày · Phiên 1–{cur + 1}</p>
            </div>
            <span className="hidden items-center gap-3 text-xs text-muted md:flex">
              <span className="inline-flex items-center gap-1"><span aria-hidden className="text-pos">▲</span>Bạn</span>
              <span className="inline-flex items-center gap-1"><span aria-hidden className="text-game-accent">▲</span>Đối thủ</span>
              <span className="inline-flex items-center gap-1.5"><span aria-hidden className="w-4 border-t border-dashed border-medal-gold" />Giá vốn</span>
            </span>
          </header>
          <div className="relative h-[clamp(240px,calc(100dvh-480px),560px)] px-1 pt-1 lg:h-auto lg:min-h-0 lg:flex-1">
            <div className={cx("h-full", paused && "pointer-events-none blur-md select-none")} aria-hidden={paused}>{chart}</div>
            {toast && (
              <div key={toast.key} role="status" className="pointer-events-none absolute top-3 left-1/2 z-10 inline-flex -translate-x-1/2 animate-game-pop items-center gap-1.5 rounded-full border border-game-accent/50 bg-bg/90 px-3 py-1.5 text-sm font-semibold whitespace-nowrap text-game-accent shadow-lg">
                <Zap className="size-4 fill-current" aria-hidden /> {toast.text}
              </div>
            )}
            {phase === "countdown" && !paused && (
              <div className="absolute inset-0 z-10 grid place-items-center bg-bg/45 backdrop-blur-[1px]">
                <div className="flex flex-col items-center gap-2 px-4 text-center">
                  <span key={count} className="grid size-24 animate-game-pop place-items-center rounded-full border-2 border-game-accent bg-bg/80 font-mono text-5xl font-black text-game-accent">{count}</span>
                  <span className="rounded-full bg-bg/80 px-3 py-1 text-sm text-fg-2">Đọc 20 nến đầu, nến mới chạy sau đếm ngược</span>
                </div>
              </div>
            )}
            {paused && (
              <div className="absolute inset-0 z-20 grid place-items-center bg-bg/60">
                <div className="flex animate-game-pop flex-col items-center gap-3 px-4 text-center">
                  <p className="m-0 text-lg font-bold text-fg">Đã tạm dừng</p>
                  <p className="m-0 text-sm text-muted">Biểu đồ được che lại. Còn {secondsLeft} giây.</p>
                  <button type="button" onClick={togglePause} autoFocus className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-pos px-5 text-sm font-semibold text-on-pos hover:bg-pos-hover">
                    <Play className="size-4" aria-hidden /> Tiếp tục (P)
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        <div className="contents lg:col-span-4 lg:flex lg:min-h-0 lg:flex-col lg:gap-3">
          <DuelControls
            rules={rules} entry={entry} holdPct={holdPct} cash={book.cash} buys={book.buys} sells={book.sells}
            canBuy={canTrade && book.qty === 0 && book.buys < rules.maxBuys}
            canSell={canTrade && book.qty > 0 && book.sells < rules.maxSells}
            onBuy={buy} onSell={sell}
          />
          <DuelLog foeName={foe.name} mine={book.fills} foe={foeBook.fills} lead={lead} />
        </div>
      </div>
      {/* Điện thoại: thanh trạng thái trôi mất khi cuộn; đồng hồ nhỏ nổi ở góc trái trên thanh lệnh */}
      <div aria-hidden className={cx(
        "fixed bottom-[148px] left-4 z-30 inline-flex items-center gap-1.5 rounded-full border bg-raised/95 px-3 py-1.5 font-mono text-sm font-bold tabular-nums shadow-lg backdrop-blur sm:hidden",
        paused ? "border-line text-faint" : secondsLeft <= 10 ? "border-neg text-neg" : "border-game-accent/50 text-game-accent",
      )}>
        <Clock3 className="size-4" />{secondsLeft}s
      </div>
      <p className="m-0 text-center text-xs leading-relaxed text-muted">
        Dữ liệu lịch sử để luyện phản xạ, không phải khuyến nghị mua bán. Hạt Mầm chỉ lưu trên trình duyệt này.
      </p>
    </div>
  );
}
