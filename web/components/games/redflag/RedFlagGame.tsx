"use client";

// Thám Tử Báo Cáo Tài Chính (#103): sảnh -> 5 vụ (ghim hai dòng, xem chúng đối chất, đóng dấu một trong năm kết luận) ->
// tổng kết. Luật, hồ sơ ở lib/games/redflagCases.ts; chạy hết ở trình duyệt, chỉ gửi kết quả lượt lên ví chung
// (docs/games.md#thám-tử-báo-cáo-tài-chính).
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { consumeMagnifier } from "@/lib/api";
import { newPlayRef, refreshSeedWallet, reportPlay, useSeedWallet } from "@/lib/games/arcade";
import { RULES, markSeen, readBest, readSeen, saveBest, type CaseResult } from "@/lib/games/redflag";
import { CASE_SECONDS, KINDS, ROUNDS, isProof, pickRun, pointsFor, type CaseKind, type RedFlagCase, type RowKey } from "@/lib/games/redflagCases";
import { CoinFlight, type Flight } from "../arcade/CoinFlight";
import type { Receipt } from "../arcade/SeedReceipt";
import { CaseFile } from "./CaseFile";
import { CaseVerdict } from "./CaseVerdict";
import { ContrastBoard } from "./ContrastBoard";
import { RedFlagHud, SCORE_TARGET_ID } from "./RedFlagHud";
import { RedFlagLobby } from "./RedFlagLobby";
import { RedFlagSummary } from "./RedFlagSummary";
import { VerdictPanel } from "./VerdictPanel";

type Phase = "lobby" | "deciding" | "result" | "summary";
/** none: chưa dùng · paid: trừ điểm · free: lấy từ kho đã đổi ở Sảnh */
type Lens = "none" | "paid" | "free";

const TICK_MS = 200;
const FULL_MS = CASE_SECONDS * 1000;
const noSubscribe = () => () => {};

export function RedFlagGame() {
  const [phase, setPhase] = useState<Phase>("lobby");
  const [run, setRun] = useState<RedFlagCase[]>([]);
  const [index, setIndex] = useState(0);
  const [pins, setPins] = useState<RowKey[]>([]);
  const [lens, setLens] = useState<Lens>("none");
  const [results, setResults] = useState<CaseResult[]>([]);
  const [remainingMs, setRemainingMs] = useState(FULL_MS);
  const [paused, setPaused] = useState(false);
  const [saved, setSaved] = useState<{ best: number; newRecord: boolean } | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [flight, setFlight] = useState<Flight | null>(null);
  const clearFlight = useCallback(() => setFlight(null), []);
  const stored = useSyncExternalStore(noSubscribe, readBest, () => 0);
  const lensStock = useSeedWallet()?.items.magnifier ?? 0;
  const remainingRef = useRef(FULL_MS);
  const playRef = useRef("");
  const fileRef = useRef<HTMLDivElement>(null);

  const c = run[index] as RedFlagCase | undefined;
  const score = results.reduce((a, r) => a + r.points, 0);
  const result = phase === "result" ? results[index] ?? null : null;

  const openCase = (at: number) => {
    remainingRef.current = FULL_MS;
    setRemainingMs(FULL_MS);
    setIndex(at);
    setPins([]);
    setLens("none");
    setPaused(false);
    setPhase("deciding");
  };

  const begin = () => {
    const list = pickRun(readSeen());
    markSeen(list.map((x) => x.id));
    playRef.current = newPlayRef();
    setRun(list);
    setResults([]);
    setSaved(null);
    setReceipt(null);
    openCase(0);
    window.scrollTo(0, 0);
  };

  const togglePin = (row: RowKey) => {
    if (paused) return;
    setPins((p) => (p.includes(row) ? p.filter((x) => x !== row) : p.length < 2 ? [...p, row] : [p[1], row]));
  };

  const decide = (choice: CaseKind | null) => {
    if (phase !== "deciding" || !c || (choice && (paused || pins.length < 2))) return;
    const correct = choice === c.kind;
    const proof = correct && isProof(c, pins);
    setResults((rs) => [...rs, { c, choice, pins, correct, proof, points: pointsFor(correct, proof, lens === "paid") }]);
    setPhase("result");
  };

  const takeLens = () => {
    if (phase !== "deciding" || paused || lens !== "none") return;
    if (lensStock > 0) {
      setLens("free");
      // Kho không trừ được (vừa hết ở tab khác, lỗi mạng) thì tính như kính trừ điểm
      consumeMagnifier().then(() => refreshSeedWallet(), () => setLens((l) => (l === "free" ? "paid" : l)));
    } else setLens("paid");
  };

  const next = () => {
    if (index + 1 < ROUNDS) {
      openCase(index + 1);
      window.scrollTo(0, 0);
      return;
    }
    const before = readBest();
    setSaved({ best: saveBest(score), newRecord: score > before });
    const solved = results.filter((r) => r.correct).length;
    setReceipt("pending");
    void reportPlay({ game: "redflag", ref: playRef.current, score, won: solved >= 1, seeds: score, detail: { rules: RULES, solved, proofs: results.filter((r) => r.proof).length } })
      .then((r) => setReceipt(r ?? "error"));
    setPhase("summary");
    window.scrollTo(0, 0);
  };

  // Hành động mới nhất cho đồng hồ và phím tắt, để hiệu ứng không phải nối lại mỗi lần vẽ
  const actions = useRef({ decide, takeLens });
  useEffect(() => {
    actions.current = { decide, takeLens };
  });

  useEffect(() => {
    if (phase !== "deciding" || paused) return;
    const deadline = Date.now() + remainingRef.current;
    const id = window.setInterval(() => {
      const left = Math.max(0, deadline - Date.now());
      remainingRef.current = left;
      setRemainingMs(left);
      if (left > 0) return;
      window.clearInterval(id);
      actions.current.decide(null);
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [phase, index, paused]);

  useEffect(() => {
    if (phase !== "deciding") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      const key = e.key.toLowerCase();
      const kind = KINDS[Number(key) - 1];
      if (kind) actions.current.decide(kind);
      else if (key === "k") actions.current.takeLens();
      else if (key === "p") setPaused((p) => !p);
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") setPaused(true);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [phase]);

  // Con dấu đập xuống rồi Hạt Mầm mới bay lên ô điểm
  const won = result != null && result.points > 0;
  useEffect(() => {
    if (!won) return;
    const id = window.setTimeout(() => {
      const stamp = fileRef.current?.querySelector("[data-stamp]");
      if (stamp) setFlight({ key: Date.now(), from: stamp.getBoundingClientRect() });
    }, 420);
    return () => window.clearTimeout(id);
  }, [won, index]);

  if (phase === "lobby") return <RedFlagLobby best={stored} onStart={begin} />;
  if (phase === "summary") {
    return <RedFlagSummary results={results} score={score} best={saved?.best ?? stored} newRecord={saved?.newRecord ?? false} receipt={receipt} onNewRun={begin} />;
  }
  if (!c) return null;

  const pair = c.proofs[0];
  return (
    <div className="@container">
      {/* Đồng hồ luôn trong tầm mắt; từ xl thì nằm dưới thanh menu dính (Sidebar.tsx) */}
      <div className="sticky top-0 z-20 bg-bg xl:top-26">
        <RedFlagHud score={score} index={index} results={results} remainingMs={remainingMs} running={phase === "deciding" && !paused} />
      </div>
      <div className="flex flex-col gap-3 @4xl:grid @4xl:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)] @4xl:grid-rows-[1fr_auto] @4xl:gap-x-5">
        {/* Khung hẹp: bảng đối chất dính ngay dưới đồng hồ để vừa ghim vừa thấy hai đường */}
        <div className="sticky top-12 z-10 -mb-3 bg-bg pb-1 @4xl:static @4xl:col-start-2 @4xl:row-start-1 @4xl:mt-7 @4xl:mb-0 @4xl:flex @4xl:pb-0">
          <ContrastBoard c={c} pins={pins} compact={result != null} />
        </div>
        <div ref={fileRef} className="flex min-w-0 @4xl:col-start-1 @4xl:row-span-2 @4xl:row-start-1">
          <CaseFile key={c.id} c={c} pins={pins} lens={lens === "none" ? null : pair[0]} result={result} paused={paused} onPin={togglePin} onResume={() => setPaused(false)} />
        </div>
        <div className="min-w-0 @4xl:col-start-2 @4xl:row-start-2">
          {result
            ? <CaseVerdict key={c.id} result={result} pairShown={pair.every((k) => pins.includes(k))} isLast={index + 1 >= ROUNDS} onShowPair={() => setPins([...pair])} onNext={next} />
            : <VerdictPanel ready={pins.length === 2} paused={paused} lensUsed={lens !== "none"} lensStock={lensStock} onChoose={decide} onLens={takeLens} onPause={() => setPaused((p) => !p)} />}
        </div>
      </div>
      <CoinFlight flight={flight} onDone={clearFlight} targetId={SCORE_TARGET_ID} />
    </div>
  );
}
