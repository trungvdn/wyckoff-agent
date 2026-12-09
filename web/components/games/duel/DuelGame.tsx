"use client";

// Đấu Trường Nến Mù (#103, docs/games.md#đấu-trường-nến-mù): sảnh chờ -> đếm ngược 3 giây -> 60 nến chạy mỗi giây một
// nến -> hết giờ (tự tất toán, giữ 1,6 giây để người chơi thấy) -> tổng kết. Kịch bản và lệnh của bot lấy từ
// `POST /api/games/duel/round` (tải sẵn khi mở sảnh); lệnh của người chơi tính ở trình duyệt bằng cùng công thức với
// server (`lib/games/duel.ts`). Rời tab hoặc ẩn cửa sổ thì trận tự tạm dừng; tạm dừng thì biểu đồ bị che, có nút Bỏ trận.
// Đánh số nến từ 1 tới 80 ở mọi chỗ (trục biểu đồ, HUD, nhật ký, tổng kết). Hạt Mầm, thành tích, kịch bản đã chơi lưu
// localStorage; đấu lại đúng biểu đồ vừa chơi không cộng Hạt Mầm (đã biết trước diễn biến).
// Thách đấu bạn bè (giai đoạn 2): `?phong=` mở sảnh phòng, đối thủ là bóng ma chạy lại lệnh của đối thủ; hết nến thì
// gửi nhật ký lệnh để server chấm lại (`POST /api/games/duels/{mã}/play`, lỗi mạng thì Gửi lại). Sau trận với bot có
// thẻ tạo phòng; `?giai=` (nút Thách đấu 1v1 ở trang giải nhóm) gửi lời thách đấu tới thành viên giải.
import { Clock3, DoorOpen, Hourglass, Play, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { errMessage } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { ApiError, getDuelRound, getDuelRoom, getLeague, playDuelRoom } from "@/lib/api";
import { fmtBoardPrice, fmtInt, fmtMoney } from "@/lib/format";
import {
  BAR_MS, COUNTDOWN_SECONDS, EMPTY_DUEL_RECORD, botBookAt, botFoe, buyAll, entryOf, markSeen, navOf, newBook, ordersOf,
  SEEDS, outcomeOf, readRecord, readSeen, roiPct, roomArena, roomFoe, saveResult, sellAll, toVnd,
  type Book, type BotId, type DuelArena, type DuelFoe, type DuelOrder, type DuelRoom, type DuelScenario, type Outcome,
} from "@/lib/games/duel";
import { newPlayRef, reportPlay, useSeedWallet } from "@/lib/games/arcade";
import { DUEL_GAME_HREF } from "@/lib/market";
import { SeedReceipt, type Receipt } from "../arcade/SeedReceipt";
import { DuelChart } from "./DuelChart";
import { DuelControls, DuelLog, type DuelNotice } from "./DuelControls";
import { DuelHud, type HudState } from "./DuelHud";
import { DuelLobby } from "./DuelLobby";
import { ChallengeCreate, RoomResult, RoomLobby } from "./DuelRoom";
import { DuelSummary } from "./DuelSummary";

type Phase = "lobby" | "countdown" | "running" | "ending" | "summary";
/** `pending`: phòng chưa có ai để đấu cùng, kết quả có sau khi người kia đấu (không cộng Hạt Mầm) */
type Finish = { outcome: Outcome | "pending"; seeds: number; newBest: boolean; counted: boolean };
export type Submit = { state: "sending" | "done" } | { state: "error"; message: string; retry: boolean };

const noSubscribe = () => () => {};
const TOAST_MS = 2500;
/** Giữ màn Hết giờ trước khi sang tổng kết */
const ENDING_MS = 1600;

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
  /** Trận đang chơi là một lượt đấu của phòng này */
  const [playing, setPlaying] = useState<string | null>(null);
  /** Đấu lại đúng biểu đồ vừa chơi: không cộng Hạt Mầm, không tính thành tích */
  const [replay, setReplay] = useState(false);
  const [room, setRoom] = useState<DuelRoom | null>(null);
  const [roomLoading, setRoomLoading] = useState(false);
  const [roomError, setRoomError] = useState<{ message: string; missing: boolean } | null>(null);
  const [submit, setSubmit] = useState<Submit | null>(null);
  const [league, setLeague] = useState<{ code: string; name: string } | null>(null);
  const [cur, setCur] = useState(0);
  const [book, setBook] = useState<Book | null>(null);
  const [paused, setPaused] = useState(false);
  const [count, setCount] = useState(COUNTDOWN_SECONDS);
  const [toast, setToast] = useState<{ key: number; side: "BUY" | "SELL"; text: string; price: string } | null>(null);
  const [notice, setNotice] = useState<DuelNotice | null>(null);
  const [finish, setFinish] = useState<Finish | null>(null);
  const storedRecord = useSyncExternalStore(noSubscribe, readRecord, () => EMPTY_DUEL_RECORD);
  // Hạt Mầm ở ví chung của Sảnh Gieo Hạt (#103); thành tích thắng / hòa / thua vẫn ở trình duyệt
  const wallet = useSeedWallet();
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [after, setAfter] = useState<{ record: typeof storedRecord } | null>(null);
  const finishedRef = useRef(false);
  const inflight = useRef<Promise<DuelScenario | null> | null>(null);
  const noticeKey = useRef(0);

  const say = useCallback((text: string, tone: DuelNotice["tone"]) => {
    noticeKey.current += 1;
    setNotice({ key: noticeKey.current, text, tone });
  }, []);

  /** Tải sẵn trận kế tiếp để bấm Vào trận là chơi ngay; gọi lúc đang tải thì chờ đúng lượt tải đó. */
  const prefetch = useCallback((): Promise<DuelScenario | null> => {
    if (inflight.current) return inflight.current;
    setError(null);
    const p = getDuelRound(readSeen())
      .then((r) => {
        setPrepared(r.scenario);
        return r.scenario;
      })
      .catch(() => {
        setError("Không tải được biểu đồ. Kiểm tra kết nối rồi bấm Vào trận lần nữa.");
        return null;
      })
      .finally(() => {
        inflight.current = null;
      });
    inflight.current = p;
    return p;
  }, []);

  useEffect(() => {
    // Tải sẵn một lần khi mở sảnh; lỗi thì hiện thông báo, bấm Vào trận sẽ thử lại
    void prefetch();
  }, [prefetch]);

  const loadRoom = useCallback((code: string, signal?: AbortSignal) => {
    setRoomLoading(true);
    setRoomError(null);
    return getDuelRoom(code, signal)
      .then(setRoom)
      .catch((e) => {
        if (signal?.aborted) return;
        const missing = e instanceof ApiError && e.status === 404;
        setRoomError({
          missing,
          message: missing ? `Không tìm thấy phòng ${code.toUpperCase()}. Kiểm tra lại mã bạn bè gửi.`
            : errMessage(e, "Không mở được phòng thách đấu. Kiểm tra kết nối rồi thử lại.").message,
        });
      })
      .finally(() => {
        if (!signal?.aborted) setRoomLoading(false);
      });
  }, []);

  // Mở phòng thách đấu theo `?phong=`
  useEffect(() => {
    if (!roomCode) return;
    const ctl = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRoom(null);
    setPhase("lobby");
    void loadRoom(roomCode, ctl.signal);
    return () => ctl.abort();
  }, [roomCode, loadRoom]);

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

  const begin = (s: DuelArena, f: DuelFoe, code: string | null = null, again = false) => {
    finishedRef.current = false;
    setScenario(s);
    setFoe(f);
    setPlaying(code);
    setReplay(again);
    setSubmit(null);
    setCur(s.rules.leadBars - 1);
    setBook(newBook(s.rules));
    setPaused(false);
    setToast(null);
    setNotice(null);
    setFinish(null);
    setCount(COUNTDOWN_SECONDS);
    setPhase("countdown");
  };

  /** Trận mới với bot đang chọn (biểu đồ chưa chơi). */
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
    begin(roomArena(room), roomFoe(room), room.code);
  };

  /** Rời phòng thách đấu về sảnh đấu với bot */
  const toBots = () => {
    setPlaying(null);
    setPhase("lobby");
    if (roomCode) router.push(DUEL_GAME_HREF);
  };

  /** Về sảnh phòng (bảng mới nhất) sau lượt đấu */
  const toRoom = () => {
    setPhase("lobby");
    if (playing) void loadRoom(playing);
  };

  /** Bỏ trận đang chạy: không tính kết quả; lượt đấu phòng chưa được ghi nên vào lại đấu từ đầu được. */
  const quit = () => {
    finishedRef.current = true;
    setPaused(false);
    setToast(null);
    setPhase("lobby");
  };

  const sendRoom = useCallback((code: string, orders: DuelOrder[]) => {
    setSubmit({ state: "sending" });
    playDuelRoom(code, orders)
      .then((r) => {
        setRoom(r);
        setSubmit({ state: "done" });
      })
      .catch((e) => {
        // Đã đấu (tab khác) hoặc phòng hết hạn: không gửi lại được, tải bảng mới nhất để xem
        const final = e instanceof ApiError && (e.status === 409 || e.status === 404 || e.status === 422);
        setSubmit({ state: "error", retry: !final, message: errMessage(e, "Không gửi được kết quả: kiểm tra kết nối rồi bấm Gửi lại.").message });
        if (final) void loadRoom(code);
      });
  }, [loadRoom]);

  const last = scenario ? scenario.bars.length - 1 : 0;
  const lead = scenario?.rules.leadBars ?? 20;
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
    setToast({ key: cur, side: f.side === "BUY" ? "BUY" : "SELL", text: `${foe.name} vừa ${f.side === "BUY" ? "MUA" : "BÁN"}`, price: fmtBoardPrice(f.price) });
    const id = window.setTimeout(() => setToast((t) => (t?.key === cur ? null : t)), TOAST_MS);
    return () => window.clearTimeout(id);
  }, [phase, foe, cur]);

  // Hết nến: tất toán ở giá đóng cửa nến cuối, chấm trận, lưu Hạt Mầm, gửi lượt đấu phòng; giữ màn Hết giờ một nhịp
  useEffect(() => {
    if (phase !== "running" || !scenario || !foe || !book || cur < last || finishedRef.current) return;
    finishedRef.current = true;
    const settled = sellAll(book, scenario.rules, last, scenario.bars[last].c, true) ?? book;
    const mePct = roiPct(navOf(settled, scenario.bars, last), scenario.rules);
    const foePct = roiPct(foe.finalNavVnd, scenario.rules);
    const outcome = foe.pending ? "pending" : outcomeOf(mePct, foePct);
    const counted = outcome !== "pending" && !replay;
    const saved = counted ? saveResult(outcome, mePct) : { record: readRecord(), newBest: false };
    const gain = counted ? SEEDS[outcome] : 0;
    setReceipt(counted ? "pending" : null);
    if (counted) {
      // Đấu với bot: gửi kịch bản, bot, nhật ký lệnh để server chấm lại và cấp Giọt Sương theo bot thắng được
      const detail = foe.kind === "friend" ? { outcome } : { outcome, scenarioId: scenario.id, bot: foe.kind, orders: ordersOf(settled.fills) };
      void reportPlay({ game: "duel", ref: newPlayRef(), score: mePct, won: outcome === "win", seeds: gain, detail })
        .then((r) => setReceipt(r ?? "error"));
    }
    // Một lần khi hết nến (finishedRef chặn chạy lại): chốt kết quả rồi chuyển sang màn Hết giờ
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (playing) sendRoom(playing, ordersOf(settled.fills));
    setBook(settled);
    setAfter({ record: saved.record });
    setFinish({ outcome, seeds: gain, newBest: saved.newBest, counted });
    setToast(null);
    setNotice(null);
    setPhase("ending");
  }, [phase, scenario, foe, book, cur, last, playing, replay, sendRoom]);

  useEffect(() => {
    if (phase !== "ending") return;
    const id = window.setTimeout(() => setPhase("summary"), ENDING_MS);
    return () => window.clearTimeout(id);
  }, [phase]);

  const buy = useCallback(() => {
    if (!scenario || !book) return;
    if (!canTrade) {
      if (locked) say(locked, "muted");
      return;
    }
    const r = scenario.rules;
    if (book.qty > 0) return say("Đang giữ cổ phiếu: bán trước rồi mới mua lại", "neg");
    if (book.buys >= r.maxBuys) return say(`Đã dùng hết ${r.maxBuys} lượt Mua`, "neg");
    const nb = buyAll(book, r, cur, scenario.bars[cur].c);
    if (!nb) return say("Không đủ tiền cho một lô 100 cp", "neg");
    const f = nb.fills[nb.fills.length - 1];
    setBook(nb);
    navigator.vibrate?.(25);
    say(`Đã mua ${fmtInt(f.qty)} cp @ ${fmtBoardPrice(f.price)} · còn ${r.maxBuys - nb.buys} lượt Mua`, "pos");
  }, [canTrade, locked, scenario, book, cur, say]);

  const sell = useCallback(() => {
    if (!scenario || !book) return;
    if (!canTrade) {
      if (locked) say(locked, "muted");
      return;
    }
    const r = scenario.rules;
    if (book.qty <= 0) return say("Chưa có cổ phiếu để bán", "neg");
    if (book.sells >= r.maxSells) return say(`Hết ${r.maxSells} lượt Bán: vị thế tự tất toán khi hết giờ`, "neg");
    const nb = sellAll(book, r, cur, scenario.bars[cur].c);
    if (!nb) return;
    const f = nb.fills[nb.fills.length - 1];
    setBook(nb);
    navigator.vibrate?.(25);
    say(`Đã bán ${fmtInt(f.qty)} cp @ ${fmtBoardPrice(f.price)}, nhận ${fmtMoney(f.value - f.fee - f.tax)} · còn ${r.maxSells - nb.sells} lượt Bán`, "pos");
  }, [canTrade, locked, scenario, book, cur, say]);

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
    if (!inMatch || !playing) return;
    const onLeave = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [inMatch, playing]);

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

  if (phase === "lobby" || !scenario || !foe || !book) {
    if (roomCode) {
      return (
        <RoomLobby
          code={roomCode} room={room} loading={roomLoading} error={roomError} onAccept={acceptRoom} onBots={toBots}
          onReload={() => void loadRoom(roomCode)}
        />
      );
    }
    return (
      <DuelLobby
        rules={prepared?.rules ?? scenario?.rules ?? null} bot={bot} onBot={setBot}
        record={after?.record ?? storedRecord} seeds={wallet?.balance ?? 0}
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
  // Hậu quả nếu bấm ngay (cùng công thức với lệnh thật)
  const price = scenario.bars[cur].c;
  const buyFill = book.qty === 0 ? buyAll(book, rules, cur, price)?.fills.at(-1) : undefined;
  const sellFill = book.qty > 0 ? sellAll(book, rules, cur, price)?.fills.at(-1) : undefined;

  const chart = (
    <DuelChart bars={scenario.bars} cur={cur} mine={book.fills} foe={foeBook.fills} entry={entry ? entry.price : null} lead={lead} />
  );

  if (phase === "summary" && finish) {
    return (
      <DuelSummary
        scenario={scenario} foeName={foe.name} outcome={finish.outcome} me={me} foe={them} seeds={wallet?.balance ?? 0} newBest={finish.newBest}
        receipt={<SeedReceipt receipt={receipt} challenge className="mt-2" />}
        counted={finish.counted} replay={replay} chart={chart}
        challenge={playing ? (
          <RoomResult room={room} submit={submit} onRetry={() => sendRoom(playing, ordersOf(book.fills))} onRoom={toRoom} />
        ) : (
          <ChallengeCreate key={`${scenario.id}-${book.fills.length}-${finish.seeds}`} scenarioId={scenario.id} orders={ordersOf(book.fills)} league={league} />
        )}
        onNewMatch={playing ? undefined : () => void start()}
        onRematch={playing ? undefined : () => begin(scenario, foe, null, true)}
        onChangeBot={playing ? toBots : () => setPhase("lobby")}
        changeLabel={playing ? "Đấu với bot" : "Đấu đối thủ khác"}
        newLoading={loading}
      />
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
                    <Button variant="ghost" onClick={quit} className="inline-flex h-11 items-center gap-2">
                      <DoorOpen className="size-4" aria-hidden /> Bỏ trận
                    </Button>
                  </div>
                  <p className="m-0 max-w-xs text-xs text-muted">
                    {playing ? "Bỏ trận thì lượt đấu phòng chưa được ghi, vào lại phòng để đấu từ đầu." : "Bỏ trận không tính kết quả, không cộng Hạt Mầm."}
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
      {/* Điện thoại: thanh trạng thái trôi mất khi cuộn; đồng hồ nhỏ nổi ở góc trái trên bàn lệnh */}
      <div aria-hidden className={cx(
        "fixed bottom-[184px] left-4 z-30 inline-flex items-center gap-1.5 rounded-full border bg-raised/95 px-3 py-1.5 font-mono text-sm font-bold tabular-nums shadow-lg backdrop-blur sm:hidden",
        paused ? "border-line text-faint" : secondsLeft <= 10 ? "border-neg text-neg" : "border-game-accent/50 text-game-accent",
      )}>
        <Clock3 className="size-4" />{phase === "ending" ? "Hết giờ" : paused ? "Tạm dừng" : `${secondsLeft}s`}
      </div>
      <p className="m-0 text-center text-xs leading-relaxed text-muted">
        Dữ liệu lịch sử để luyện phản xạ, không phải khuyến nghị mua bán.{" "}
        {replay ? "Đấu lại biểu đồ đã chơi: không cộng Hạt Mầm." : "Hạt Mầm chỉ lưu trên trình duyệt này."}
      </p>
    </div>
  );
}
