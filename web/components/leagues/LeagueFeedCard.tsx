"use client";

// Bản tin giải nhóm (#102 bước 4, docs/private-league.md#bảng-tin): tin do server sinh từ sự kiện (vào giải, khớp lệnh,
// lên hạng, huy hiệu, thách đấu 1v1 Đấu Trường Nến Mù), không có mã, giá hay khối lượng. Không có ô gõ chữ tự do (riêng
// tư, chống quấy rối): thành viên thả cảm xúc và chọn câu có sẵn cho từng tin; thanh phản hồi nhanh ở đáy gửi câu chọn sẵn
// vào tin mới nhất. Tin thách đấu có nút Nhận kèo 1v1. Tải lại mỗi 30 giây khi tab đang mở.
import { AnimatePresence, motion } from "framer-motion";
import { Award, ArrowLeftRight, MessageSquareReply, Swords, TrendingUp, UserPlus, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AvatarBadge } from "@/components/contests/AvatarBadge";
import { errMessage } from "@/components/portfolio/OrderTicket";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { getLeagueFeed, reactLeagueFeed } from "@/lib/api";
import { fmtClockOrDate, fmtInt } from "@/lib/format";
import type { LeagueFeed, LeagueFeedItem } from "@/lib/types";

const REFRESH_MS = 30_000;
const EMOJI: Record<string, string> = { clap: "👏", fire: "🔥", laugh: "😂", wow: "😮" };
const KIND_LOOK: Record<LeagueFeedItem["kind"], { icon: LucideIcon; cls: string; label: string }> = {
  join: { icon: UserPlus, cls: "bg-game-elev-3 text-fg-2", label: "Vào giải" },
  fill: { icon: ArrowLeftRight, cls: "bg-pos text-on-pos", label: "Khớp lệnh" },
  rank: { icon: TrendingUp, cls: "bg-medal-gold text-on-pos", label: "Lên hạng" },
  badge: { icon: Award, cls: "bg-medal-gold text-on-pos", label: "Huy hiệu" },
  duel: { icon: Swords, cls: "bg-game-duel text-on-pos", label: "Thách đấu" },
};

function FeedRow({ item, feed, onReact, busy }: {
  item: LeagueFeedItem; feed: LeagueFeed; onReact: (key: string, kind: string) => void; busy: boolean;
}) {
  const [phrasesOpen, setPhrasesOpen] = useState(false);
  const look = KIND_LOOK[item.kind];
  const Icon = look.icon;
  const myPhrase = item.replies.find((r) => r.you)?.kind;
  const duel = item.kind === "duel";
  return (
    <motion.li layout="position" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}
      className={cx("flex gap-3 rounded-xl border p-3", duel ? "border-game-duel/40 bg-linear-to-br from-game-duel/12 to-transparent" : item.you ? "border-pos/25 bg-pos/5" : "border-fg/8 bg-game-elev-2/60")}>
      {/* Nhân vật của người trong tin, kèm chấm loại tin */}
      <span className="relative h-fit shrink-0">
        <AvatarBadge avatar={null} seed={item.nickname} size={36} />
        <span aria-hidden className={cx("absolute -right-1 -bottom-1 grid size-[18px] place-items-center rounded-full ring-2 ring-game-elev-1", look.cls)}>
          <Icon className="size-2.5" strokeWidth={2.6} />
        </span>
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex min-w-0 items-baseline justify-between gap-2">
          <p className="m-0 min-w-0 text-sm leading-snug text-fg">
            <span className="sr-only">{look.label}: </span>
            <span className={item.you ? "font-semibold" : undefined}>{item.text}</span>
          </p>
          <time dateTime={item.at} className="shrink-0 font-mono text-[11px] text-muted tabular-nums">{fmtClockOrDate(item.at)}</time>
        </div>
        {duel && item.link && (
          <Link href={item.link}
            className={cx("inline-flex h-10 w-fit items-center gap-2 rounded-lg px-4 text-sm font-bold no-underline transition-[background-color,box-shadow] focus-visible:outline-2 focus-visible:outline-pos",
              item.you ? "border border-game-duel/50 text-game-duel hover:bg-game-duel/10" : "bg-game-duel text-on-pos shadow-[0_8px_22px_-10px_var(--color-game-duel)] hover:shadow-[0_8px_26px_-6px_var(--color-game-duel)]")}>
            <Swords className="size-4" aria-hidden />{item.you ? "Xem phòng của bạn" : "Nhận kèo 1v1"}
          </Link>
        )}
        {item.replies.length > 0 && (
          <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13px]">
            {item.replies.map((r) => (
              <li key={r.nickname + r.kind} className="flex items-start gap-1.5 rounded-lg bg-game-elev-3/70 px-2.5 py-1.5 text-fg-2">
                <span className={cx("shrink-0 font-semibold", r.you ? "text-pos" : "text-fg")}>{r.nickname}</span>{r.text}
              </li>
            ))}
          </ul>
        )}
        {/* Thanh cảm xúc: luôn nằm trong luồng của thẻ, không phủ lên chữ */}
        <div className="flex flex-wrap items-center gap-1">
          {Object.entries(feed.reactions).map(([kind, label]) => {
            const r = item.reactions[kind] ?? { count: 0, mine: false };
            return (
              <motion.button key={kind} type="button" disabled={busy} onClick={() => onReact(item.key, kind)} whileTap={{ scale: 0.88 }}
                aria-pressed={r.mine} aria-label={`${label}${r.count ? `, ${fmtInt(r.count)} người` : ""}`}
                className={cx("inline-flex h-9 min-w-10 cursor-pointer items-center justify-center gap-1 rounded-full border px-2.5 text-sm transition-colors disabled:cursor-progress",
                  r.mine ? "border-pos/50 bg-pos/15 text-fg" : "border-fg/10 bg-transparent text-fg-2 hover:border-fg/30 hover:bg-game-elev-3")}>
                <span aria-hidden="true">{EMOJI[kind] ?? kind}</span>
                {r.count > 0 && <span className="font-mono text-xs tabular-nums">{fmtInt(r.count)}</span>}
              </motion.button>
            );
          })}
          <button type="button" onClick={() => setPhrasesOpen((x) => !x)} aria-expanded={phrasesOpen}
            className={cx("ml-auto inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-[13px] transition-colors",
              phrasesOpen ? "bg-game-elev-3 text-fg" : "bg-transparent text-muted hover:text-fg")}>
            <MessageSquareReply className="size-4" aria-hidden="true" />Trả lời
          </button>
        </div>
        <AnimatePresence initial={false}>
          {phrasesOpen && (
            <motion.div key="phrases" role="group" aria-label="Câu chọn sẵn" className="flex flex-wrap gap-1.5 overflow-hidden"
              initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.18 }}>
              {feed.phrases.map((p) => (
                <button key={p.kind} type="button" disabled={busy} aria-pressed={myPhrase === p.kind}
                  onClick={() => { onReact(item.key, p.kind); setPhrasesOpen(false); }}
                  className={cx("inline-flex min-h-9 cursor-pointer items-center rounded-full border px-3 text-[13px] transition-colors disabled:cursor-progress",
                    myPhrase === p.kind ? "border-pos/50 bg-pos/15 text-fg" : "border-fg/15 bg-transparent text-fg-2 hover:border-fg/35")}>
                  {p.text}
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.li>
  );
}

/** Thanh phản hồi nhanh ở đáy bản tin: chọn một câu có sẵn để trả lời tin mới nhất */
function QuickReply({ feed, busy, onReact }: { feed: LeagueFeed; busy: boolean; onReact: (key: string, kind: string) => void }) {
  const latest = feed.items[0];
  if (!latest || feed.phrases.length === 0) return null;
  const mine = latest.replies.find((r) => r.you)?.kind;
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-fg/10 bg-sunken/70 p-2.5">
      <p className="m-0 flex min-w-0 items-center gap-1.5 text-xs text-muted">
        <MessageSquareReply className="size-3.5 shrink-0" aria-hidden />
        <span className="truncate">Trả lời tin mới nhất: <span className="text-fg-2">{latest.text}</span></span>
      </p>
      <div role="group" aria-label="Câu trả lời nhanh" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5">
        {feed.phrases.map((p) => (
          <button key={p.kind} type="button" disabled={busy} aria-pressed={mine === p.kind} onClick={() => onReact(latest.key, p.kind)}
            className={cx("inline-flex h-9 shrink-0 cursor-pointer items-center rounded-full border px-3 text-[13px] whitespace-nowrap transition-colors disabled:cursor-progress",
              mine === p.kind ? "border-pos bg-pos/15 text-fg" : "border-fg/12 bg-game-elev-2 text-fg-2 hover:border-pos/50 hover:text-fg")}>
            {p.text}
          </button>
        ))}
      </div>
    </div>
  );
}

export function LeagueFeedCard({ code, initial, className }: { code: string; initial: LeagueFeed | null; className?: string }) {
  const [feed, setFeed] = useState<LeagueFeed | null>(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let ctrl: AbortController | null = null;
    const load = () => {
      if (document.visibilityState !== "visible") return;
      ctrl?.abort();
      ctrl = new AbortController();
      getLeagueFeed(code, ctrl.signal).then(setFeed).catch(() => {});
    };
    const t = window.setInterval(load, REFRESH_MS);
    document.addEventListener("visibilitychange", load);
    return () => { window.clearInterval(t); document.removeEventListener("visibilitychange", load); ctrl?.abort(); };
  }, [code]);

  async function react(key: string, kind: string) {
    setBusy(key);
    setError(null);
    try {
      const item = await reactLeagueFeed(code, key, kind);
      setFeed((f) => f && { ...f, items: f.items.map((x) => (x.key === key ? item : x)) });
    } catch (err) {
      setError(errMessage(err, "Chưa gửi được phản hồi, thử lại sau ít giây.").message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-labelledby="league-feed-h" className={cx("game-card relative flex min-w-0 flex-col gap-3 rounded-2xl p-4 sm:p-5", className)}>
      <div className="flex min-h-6 items-center justify-between gap-3">
        <h2 id="league-feed-h" className="m-0 flex items-center gap-2 text-base font-bold text-fg">
          <span className="relative flex size-2" aria-hidden="true">
            <span className="absolute inline-flex size-full rounded-full bg-pos opacity-70 motion-safe:animate-ping" />
            <span className="relative inline-flex size-2 rounded-full bg-pos" />
          </span>
          Bản tin nhóm
          <HelpTip term="Bản tin">
            Tin tự sinh khi có người vào giải, khớp lệnh, lên hạng, nhận huy hiệu hoặc mở phòng thách đấu. Không hiện mã, giá hay khối lượng của ai. Lệnh khớp sau phiên hiện sau 15:10.
          </HelpTip>
        </h2>
        <span className="text-[11px] text-muted">Tự cập nhật 30 giây</span>
      </div>
      <p role={error ? "alert" : undefined} className={cx("m-0 -mt-1 min-h-4 text-[13px] text-neg", !error && "hidden")}>{error}</p>
      {!feed ? (
        <p className="m-0 rounded-xl border border-dashed border-fg/12 px-4 py-6 text-center text-sm text-muted">Chưa tải được bản tin. Bản tin tự thử lại sau 30 giây.</p>
      ) : feed.items.length === 0 ? (
        <p className="m-0 rounded-xl border border-dashed border-fg/12 px-4 py-6 text-center text-sm text-muted">Chưa có tin nào. Tin đầu tiên hiện khi có người vào giải hoặc khớp lệnh.</p>
      ) : (
        <>
          <ul className="relative m-0 flex max-h-[680px] list-none flex-col gap-2 overflow-y-auto overscroll-contain p-0 pr-1">
            {feed.items.map((x) => <FeedRow key={x.key} item={x} feed={feed} busy={busy === x.key} onReact={react} />)}
          </ul>
          <QuickReply feed={feed} busy={busy === feed.items[0]?.key} onReact={react} />
        </>
      )}
    </section>
  );
}
