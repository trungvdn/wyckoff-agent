"use client";

// Một trận Đấu Trường Nến Mù (#103): 10 hiệp, mỗi hiệp chọn một thẻ, hai bên cùng lật, rồi 6 nến chạy. Tiền và lưới tính từ danh
// sách lựa chọn bằng `runNet` (chỉ đọc các nến đã hiện). Phím 1, 2, 3 chọn thẻ. Xong 10 hiệp thì gọi `onDone` với 10 lựa chọn.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { pnlTone } from "@/components/paper/labels";
import { fmtPct2 } from "@/lib/format";
import { round2, type DuelBar } from "@/lib/games/duel";
import { feats, netLevels, netRoi, roundStart, runNet, type NetBook, type NetRules, type Pick } from "@/lib/games/duelNet";
import { NetChart, type Scale } from "./NetChart";
import { Fighter, FighterIcon, Net, PickPicture } from "./pictures";
import { PICK_WORDS } from "./words";

/** picks: 10 lựa chọn của đối thủ; null khi phòng chưa có ai để đấu cùng */
export type NetFoe = { name: string; picks: string | null };
type Phase = "pick" | "reveal" | "run";
const REVEAL_MS = 1500, HOLDING_MS = 430, EMPTY_MS = 260, FALL_MS = 800, REST_MS = 350, CALM_MS = 120;
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function NetMatch({ bars, rules, foe, room = false, onDone, onQuit }: {
  bars: DuelBar[]; rules: NetRules; foe: NetFoe;
  /** Lượt đấu phòng: rời trang giữa trận thì hỏi trước vì lượt chưa được ghi */
  room?: boolean;
  onDone: (picks: string) => void;
  onQuit: () => void;
}) {
  const [picks, setPicks] = useState("");
  const [phase, setPhase] = useState<Phase>("pick");
  const [cur, setCur] = useState(rules.leadBars - 1);
  const top = useRef<HTMLDivElement>(null);
  const done = useRef(false);

  const round = Math.min(rules.rounds - 1, phase === "pick" ? picks.length : picks.length - 1);
  const me = useMemo(() => runNet(bars, rules, picks, cur), [bars, rules, picks, cur]);
  const them = useMemo(() => (foe.picks ? runNet(bars, rules, foe.picks.slice(0, picks.length), cur) : null), [bars, rules, foe.picks, picks, cur]);
  const now = useMemo(() => feats(bars, cur), [bars, cur]);
  const levels = netLevels(me, now, rules);
  const fallAt = (k: NetBook | null) => (phase === "run" ? k?.log.at(-1)?.fall?.i : undefined);
  const meFell = fallAt(me) != null, foeFell = fallAt(them) != null;
  const justFell = fallAt(me) === cur || fallAt(them) === cur;
  const holding = me.qty > 0 || (them?.qty ?? 0) > 0;
  const cards: Pick[] = phase !== "pick" ? cardsOf(me) : me.qty ? ["H", "U", "X"] : ["O", "N", "F"];

  const choose = useCallback((p: Pick) => {
    if (phase !== "pick" || picks.length >= rules.rounds || (p === "U" && levels.pull == null)) return;
    setPicks(picks + p);
    setPhase("reveal");
  }, [phase, picks, rules.rounds, levels.pull]);

  useEffect(() => {
    if (phase === "pick") return;
    const pace = (ms: number) => (calm() ? Math.min(ms, CALM_MS) : ms);
    const end = roundStart(rules, picks.length);
    const wait = phase === "reveal" ? (calm() ? 700 : REVEAL_MS) : (justFell ? FALL_MS : 0) + pace(cur >= end ? REST_MS : holding ? HOLDING_MS : EMPTY_MS);
    const id = window.setTimeout(() => {
      if (phase === "reveal") setPhase("run");
      else if (cur < end) setCur(cur + 1);
      else if (picks.length < rules.rounds) setPhase("pick");
      else if (!done.current) {
        done.current = true;
        onDone(picks);
      }
    }, wait);
    return () => window.clearTimeout(id);
  }, [phase, cur, picks, rules, justFell, holding, onDone]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = ["1", "2", "3"].indexOf(e.key);
      if (k < 0 || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      choose(cards[k]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    top.current?.scrollIntoView({ block: "start" });
  }, []);

  useEffect(() => {
    if (!room) return;
    const onLeave = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [room]);

  const mine = netRoi(me, bars, cur, rules);
  const theirs = them ? netRoi(them, bars, cur, rules) : null;
  const options: [number, string][] = phase !== "pick" ? [] : me.qty ? (levels.pull != null ? [[levels.pull, "kéo tới đây"]] : []) : [[levels.near, "gần"], [levels.far, "xa"]];
  const nets = [me, them].flatMap((k) => (k && (k.qty || (phase === "run" && k.log.at(-1)?.fall)) ? [k.net] : []));

  const drawSide = (s: Scale, k: NetBook, side: 0 | 1, fell: boolean) => {
    const w = s.small ? 34 : 46, scale = (k.qty && k.near ? 1 : 0.76) * (s.small ? 1 : 1.3);
    const gx = s.x(cur) + 6 + side * (w + 2), price = Math.min(s.y(now.close), s.ground - 6);
    const gy = k.qty ? price - 40 * scale : fell ? s.y(k.net) - 40 * scale + 3 : s.ground - 40 * scale + 8;
    return (
      <g key={side} className={side ? "text-game-duel" : "text-duel-me"}>
        {(k.qty > 0 || fell) && (
          <>
            <path d={`M${Math.max(8, s.x(roundStart(rules, k.since)))} ${s.y(k.net)}H${gx}`} className="stroke-current" strokeWidth={1.5} strokeDasharray="3 4" opacity={0.8} />
            <Net x={gx} y={s.y(k.net)} w={w - 2} />
          </>
        )}
        <g transform={`translate(${gx + (w - 34 * scale) / 2} ${gy}) scale(${scale})`}><Fighter up={k.qty > 0 || fell} /></g>
      </g>
    );
  };

  return (
    <div ref={top} className="mx-auto flex w-full max-w-[1240px] scroll-mt-28 flex-col gap-2 lg:gap-3">
      <section aria-label="Tỷ số trận đấu" className="game-card grid grid-cols-[1fr_minmax(110px,1fr)_1fr] items-center gap-2.5 rounded-2xl px-3 py-2 sm:grid-cols-[1fr_minmax(200px,360px)_1fr] sm:gap-5 sm:px-5 sm:py-2.5">
        <Side name="Bạn" pct={mine} tone="text-duel-me" />
        <div className="grid justify-items-center gap-1.5 text-[13px] font-semibold text-fg sm:text-[15px]">
          <span className="tabular-nums">Hiệp {round + 1}/{rules.rounds}</span>
          <div className="relative h-3 w-full overflow-hidden rounded-full bg-game-duel" role="img" aria-label={theirs == null ? "Đối thủ chưa đấu" : mine >= theirs ? "Bạn đang không kém đối thủ" : "Đối thủ đang dẫn"}>
            <i className="absolute inset-y-0 left-0 border-r-[3px] border-surface bg-duel-me transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${theirs == null ? 50 : Math.max(8, Math.min(92, 50 + (mine - theirs) * 6))}%` }} />
          </div>
        </div>
        <Side name={foe.name} pct={theirs} tone="text-game-duel" right />
      </section>

      <section aria-label="Biểu đồ trận đấu" className={cx("game-card relative overflow-hidden rounded-2xl", meFell && fallAt(me) === cur && "animate-game-shake")}>
        <NetChart
          bars={bars} rules={rules} cur={cur} levels={[...nets, ...options.map((o) => o[0])]}
          label={`Biểu đồ nến ẩn danh, đã hiện ${cur + 1} trên ${bars.length} nến`}
          className="h-[clamp(280px,calc(100dvh-440px),430px)] lg:h-[clamp(320px,calc(100dvh-350px),560px)]"
          draw={(s) => {
            const w = s.small ? 34 : 46;
            return (
              <>
                {options.map(([p, text]) => (
                  <g key={text} className="text-duel-me">
                    <path d={`M${s.x(cur) + 4} ${s.y(p)}h${w * 2 + 4}`} className="stroke-current" strokeWidth={2.5} strokeDasharray="6 5" />
                    <text x={s.x(cur) + w * 2 + 6} y={s.y(p) - 6} textAnchor="end" fontSize={15} fontWeight={700} strokeWidth={5} paintOrder="stroke" className="fill-current stroke-surface">{text}</text>
                  </g>
                ))}
                {drawSide(s, me, 0, meFell)}
                {them && drawSide(s, them, 1, foeFell)}
              </>
            );
          }}
        />
        {phase === "reveal" && (
          <div role="status" className="absolute inset-0 flex items-center justify-center gap-4 bg-bg/60 px-3">
            <Flip who="Bạn" pick={picks.at(-1) as Pick} tone="border-duel-me text-duel-me" />
            {foe.picks && <Flip who={foe.name} pick={foe.picks[picks.length - 1] as Pick} tone="border-game-duel text-game-duel" late />}
          </div>
        )}
        <p role="status" className={cx("absolute top-3 left-3.5 m-0 rounded-lg border border-line bg-raised px-3 py-1 text-[17px] font-bold", !meFell && !foeFell && "invisible")}>
          {meFell && foeFell ? "Cả hai cùng ngã!" : meFell ? <span className="text-duel-me">Bạn rơi vào lưới!</span> : foeFell ? <span className="text-game-duel">{foe.name} rơi vào lưới!</span> : null}
        </p>
      </section>

      <div role="group" aria-label={`Chọn cho hiệp ${round + 1}`} className="grid grid-cols-3 gap-2 lg:gap-3">
        {cards.map((p, k) => {
          const stuck = p === "U" && phase === "pick" && levels.pull == null;
          const off = phase !== "pick" || stuck;
          return (
            <button
              key={k} type="button" aria-disabled={off} aria-keyshortcuts={String(k + 1)} onClick={() => choose(p)}
              className={cx(
                "game-card flex min-h-[132px] flex-col items-center justify-start gap-1 rounded-2xl border-2 px-1.5 pt-2.5 pb-3 text-center text-duel-me transition-[transform,opacity] sm:min-h-24 sm:flex-row sm:justify-center sm:gap-3.5 sm:px-4 sm:text-left",
                "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-duel-me",
                off ? "cursor-default opacity-50" : "cursor-pointer hover:-translate-y-0.5 active:translate-y-0.5",
              )}
            >
              <PickPicture pick={p} className="h-[50px] w-[70px] sm:h-16 sm:w-[88px]" />
              <span className="min-w-0">
                <b className="block text-[15px] leading-tight text-fg sm:text-[19px]">{PICK_WORDS[p].name}</b>
                <span className="mt-0.5 block text-[13px] leading-snug text-fg-2 sm:text-[15px]">{stuck ? "Lưới đang cao hơn rồi" : PICK_WORDS[p].hint}</span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="m-0 flex flex-wrap items-center justify-center gap-x-3 text-center text-xs text-muted">
        <span>Biểu đồ quá khứ, giấu mã. Trò chơi luyện kỷ luật, không phải khuyến nghị mua bán.</span>
        <button type="button" onClick={onQuit} className="min-h-11 cursor-pointer px-2 font-semibold text-fg-2 underline decoration-dotted underline-offset-4 hover:text-fg">Bỏ trận</button>
      </p>
    </div>
  );
}

/** Thẻ đang khóa giữa hiệp giữ nguyên bộ vừa chọn để bố cục không đổi khi nến chạy */
const cardsOf = (k: NetBook): Pick[] => ("ONF".includes(k.log.at(-1)?.pick ?? "O") ? ["O", "N", "F"] : ["H", "U", "X"]);

function Side({ name, pct, tone, right = false }: { name: string; pct: number | null; tone: string; right?: boolean }) {
  const p = pct == null ? null : round2(pct);
  return (
    <div className={cx("flex min-w-0 items-center gap-2.5", right && "flex-row-reverse text-right")}>
      <FighterIcon className={cx("hidden h-10 w-[34px] sm:block", tone)} />
      <div className="min-w-0">
        <span className={cx("block truncate text-[13px] leading-tight font-semibold sm:text-sm", tone)}>{name}</span>
        <b className={cx("block text-[19px] leading-tight tabular-nums sm:text-2xl", p == null ? "text-muted" : pnlTone(p))}>{p == null ? "Chưa đấu" : fmtPct2(p)}</b>
      </div>
    </div>
  );
}

function Flip({ who, pick, tone, late = false }: { who: string; pick: Pick; tone: string; late?: boolean }) {
  return (
    <div className={cx("w-[142px] animate-duel-flip rounded-2xl border-3 bg-raised px-2.5 py-4 text-center sm:w-[168px]", tone)} style={late ? { animationDelay: "350ms" } : undefined}>
      <span className="mb-1.5 block truncate text-sm font-semibold">{who}</span>
      <PickPicture pick={pick} className="mx-auto mb-2 block h-[62px] w-[84px]" />
      <b className="block text-[15px] leading-tight text-fg sm:text-[17px]">{PICK_WORDS[pick].name}</b>
    </div>
  );
}
