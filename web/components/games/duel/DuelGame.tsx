"use client";

// Đấu Trường Nến Mù (#103, docs/games.md#đấu-trường-nến-mù): sảnh -> 10 hiệp (NetMatch) -> tổng kết (NetSummary). Kịch bản, lựa
// chọn của bot và lời giải của hệ thống lấy từ `POST /api/games/duel/round` (tải sẵn khi mở sảnh). Trình duyệt chỉ gửi 10 lựa chọn,
// server chấm lại thắng thua, Hạt Mầm, Giọt Sương.
// Thách đấu bạn bè: `?phong=` mở sảnh phòng, đối thủ là các lựa chọn của người đã đấu; xong trận thì gửi lượt đấu (lỗi mạng thì Gửi
// lại). Sau trận với bot có thẻ tạo phòng; `?giai=` gửi lời thách đấu tới thành viên giải. Phòng tạo trước 23/12/2026 đấu theo luật
// cũ (`classic/`).
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { errMessage } from "@/components/portfolio/OrderTicket";
import { ApiError, getDuelRoom, getDuelRound, getLeague, playDuelRoom } from "@/lib/api";
import { newPlayRef, reportPlay } from "@/lib/games/arcade";
import { BOTS, isNetRules, markSeen, readSeen, type BotId, type DuelRoom, type DuelRoomScenario, type DuelScenario } from "@/lib/games/duel";
import type { DuelOrder } from "@/lib/games/duelClassic";
import { NET_RULES, beltsOf, enteredNet, netOutcome, netRoi, netSeeds, runNet, type NetRules } from "@/lib/games/duelNet";
import { DUEL_GAME_HREF } from "@/lib/market";
import { SeedReceipt, type Receipt } from "../arcade/SeedReceipt";
import { ClassicMatch } from "./classic/ClassicMatch";
import { DuelLobby } from "./DuelLobby";
import { ChallengeCreate, RoomLobby, RoomResult } from "./DuelRoom";
import { NetMatch, type NetFoe } from "./NetMatch";
import { NetSummary } from "./NetSummary";

/** Trận đang chơi hoặc vừa xong. `round`: trận với bot; `room`: mã phòng; `key` đổi thì dựng lại bàn đấu */
type Match = { key: number; scenario: DuelRoomScenario; rules: NetRules; foe: NetFoe; bot: BotId | null; round: DuelScenario | null; room: string | null };
type Moves = { picks: string } | { orders: DuelOrder[] };
type Submit = { state: "sending" | "done" } | { state: "error"; message: string; retry: boolean };

export function DuelGame({ roomCode = null, leagueCode = null }: {
  /** Mã phòng thách đấu từ `?phong=` */
  roomCode?: string | null;
  /** Mã giải nhóm từ `?giai=`: lời thách đấu tạo sau trận gửi tới thành viên giải */
  leagueCode?: string | null;
}) {
  const router = useRouter();
  const [phase, setPhase] = useState<"lobby" | "match" | "classic" | "summary">("lobby");
  const [bot, setBot] = useState<BotId>("disciplined");
  const [match, setMatch] = useState<Match | null>(null);
  const [picks, setPicks] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [room, setRoom] = useState<DuelRoom | null>(null);
  const [roomLoading, setRoomLoading] = useState(false);
  const [roomError, setRoomError] = useState<{ message: string; missing: boolean } | null>(null);
  const [submit, setSubmit] = useState<Submit | null>(null);
  const [moves, setMoves] = useState<Moves | null>(null);
  const [league, setLeague] = useState<{ code: string; name: string } | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const prepared = useRef<DuelScenario | null>(null);
  const inflight = useRef<Promise<DuelScenario | null> | null>(null);
  const serial = useRef(0);

  /** Tải sẵn trận kế tiếp để bấm Vào trận là chơi ngay; gọi lúc đang tải thì chờ đúng lượt tải đó. */
  const prefetch = useCallback((): Promise<DuelScenario | null> => {
    inflight.current ??= getDuelRound(readSeen())
      .then((r) => (prepared.current = r.scenario))
      .catch(() => null)
      .finally(() => {
        inflight.current = null;
      });
    return inflight.current;
  }, []);
  useEffect(() => {
    if (!roomCode) void prefetch();
  }, [prefetch, roomCode]);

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

  const open = (m: Omit<Match, "key">, to: "match" | "summary", played = "") => {
    serial.current += 1;
    setMatch({ ...m, key: serial.current });
    setPicks(played);
    setReceipt(null);
    setSubmit(null);
    setPhase(to);
  };

  /** Trận mới với bot đang chọn, biểu đồ chưa chơi */
  const start = async () => {
    if (loading) return;
    setError(null);
    setLoading(true);
    const s = prepared.current ?? (await prefetch());
    setLoading(false);
    if (!s) return setError("Không tải được biểu đồ. Kiểm tra kết nối rồi bấm lại.");
    prepared.current = null;
    markSeen(s.id);
    open({ scenario: s, rules: s.rules, foe: { name: BOTS[bot].name, picks: s.bots[bot] }, bot, round: s, room: null }, "match");
    void prefetch();
  };

  const roomMatch = (r: DuelRoom): Omit<Match, "key"> | null =>
    isNetRules(r.rules) ? {
      scenario: r.scenario, rules: r.rules, bot: null, round: null, room: r.code,
      foe: { name: r.ghost?.nickname ?? (r.owner.you ? "Bạn bè" : r.owner.nickname), picks: r.ghost?.picks ?? null },
    } : null;

  const acceptRoom = () => {
    if (!room) return;
    const m = roomMatch(room);
    if (m) return open(m, "match");
    setSubmit(null);
    setPhase("classic");
  };
  const reviewRoom = () => {
    const m = room && roomMatch(room);
    if (m && room?.myPicks) open(m, "summary", room.myPicks);
  };

  const sendRoom = useCallback((code: string, body: Moves) => {
    setMoves(body);
    setSubmit({ state: "sending" });
    playDuelRoom(code, body)
      .then((r) => {
        setRoom(r);
        setSubmit({ state: "done" });
        const res = r.result;
        if (!("picks" in body) || !res?.outcome) return;
        setReceipt("pending");
        void reportPlay({ game: "duel", ref: newPlayRef(), score: res.roiPct, won: res.outcome === "win", seeds: res.seeds, detail: { rules: NET_RULES, outcome: res.outcome } })
          .then((x) => setReceipt(x ?? "error"));
      })
      .catch((e) => {
        // Đã đấu (tab khác) hoặc phòng hết hạn: không gửi lại được, tải bảng mới nhất để xem
        const final = e instanceof ApiError && (e.status === 409 || e.status === 404 || e.status === 422);
        setSubmit({ state: "error", retry: !final, message: errMessage(e, "Không gửi được kết quả: kiểm tra kết nối rồi bấm Gửi lại.").message });
        if (final) void loadRoom(code);
      });
  }, [loadRoom]);

  const finish = useCallback((played: string) => {
    if (!match) return;
    const { scenario, rules, foe } = match, last = scenario.bars.length - 1;
    setPicks(played);
    setPhase("summary");
    window.scrollTo({ top: 0 });
    if (match.room) return sendRoom(match.room, { picks: played });
    // Trận với bot: gửi 10 lựa chọn, server chấm lại; các số kèm theo chỉ là bản tính của trình duyệt
    const book = runNet(scenario.bars, rules, played, last, true), mine = netRoi(book, scenario.bars, last, rules);
    const outcome = netOutcome(mine, netRoi(runNet(scenario.bars, rules, foe.picks ?? "", last, true), scenario.bars, last, rules), enteredNet(played));
    setReceipt("pending");
    void reportPlay({
      game: "duel", ref: newPlayRef(), score: mine, won: outcome === "win", seeds: enteredNet(played) ? netSeeds(rules, outcome, beltsOf(book)) : 0,
      detail: { rules: NET_RULES, outcome, scenarioId: scenario.id, bot: match.bot, picks: played },
    }).then((r) => setReceipt(r ?? "error"));
  }, [match, sendRoom]);

  const toBots = () => {
    setPhase("lobby");
    if (roomCode) router.push(DUEL_GAME_HREF);
  };
  /** Về sảnh phòng (bảng mới nhất) sau lượt đấu */
  const toRoom = () => {
    setPhase("lobby");
    if (roomCode) void loadRoom(roomCode);
  };
  const roomResult = <RoomResult room={room} submit={submit} onRetry={() => room && moves && sendRoom(room.code, moves)} onRoom={toRoom} />;

  if (phase === "classic" && room && !isNetRules(room.rules)) {
    return <ClassicMatch room={room} rules={room.rules} onSubmit={(orders) => sendRoom(room.code, { orders })} onQuit={() => setPhase("lobby")} result={roomResult} />;
  }
  if (phase === "match" && match) {
    return <NetMatch key={match.key} bars={match.scenario.bars} rules={match.rules} foe={match.foe} room={!!match.room} onDone={finish} onQuit={() => setPhase("lobby")} />;
  }
  if (phase === "summary" && match) {
    const common = { scenario: match.scenario, rules: match.rules, picks, foe: match.foe, bot: !!match.bot };
    return match.round ? (
      <NetSummary
        key={match.key} {...common} system={match.round.system} receipt={<SeedReceipt receipt={receipt} challenge />}
        extra={<ChallengeCreate scenarioId={match.scenario.id} picks={picks} league={league} />}
        onAgain={() => void start()} againLabel="Trận mới" againLoading={loading} onBack={() => setPhase("lobby")} backLabel="Đổi đối thủ"
      />
    ) : (
      <NetSummary
        key={match.key} {...common} system={room?.system ?? null} receipt={<SeedReceipt receipt={receipt} />}
        extra={submit ? roomResult : undefined} onAgain={toRoom} againLabel="Về phòng" onBack={toBots} backLabel="Đấu với bot"
      />
    );
  }
  if (roomCode) {
    return (
      <RoomLobby
        code={roomCode} room={room} loading={roomLoading} error={roomError} onAccept={acceptRoom} onReview={reviewRoom} onBots={toBots}
        onReload={() => void loadRoom(roomCode)}
      />
    );
  }
  return <DuelLobby bot={bot} onBot={setBot} loading={loading} error={error} onStart={() => void start()} league={league} />;
}
