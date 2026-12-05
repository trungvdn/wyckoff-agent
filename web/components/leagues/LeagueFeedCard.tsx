"use client";

// Bảng tin giải nhóm (#102 bước 4, docs/private-league.md#bảng-tin): tin do server sinh từ sự kiện (vào giải, khớp lệnh,
// lên hạng, huy hiệu, thách đấu 1v1 Đấu Trường Nến Mù), không có mã, giá hay khối lượng, không có ô nhập chữ. Thành viên thả cảm xúc và chọn một câu
// có sẵn cho mỗi tin. Tải lại mỗi 30 giây khi tab đang mở.
import Link from "next/link";
import { Award, ArrowLeftRight, MessageSquarePlus, Swords, TrendingUp, UserPlus, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { errMessage } from "@/components/portfolio/OrderTicket";
import { Card, CardHeader, Eyebrow, cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { getLeagueFeed, reactLeagueFeed } from "@/lib/api";
import { fmtClockOrDate, fmtInt } from "@/lib/format";
import type { LeagueFeed, LeagueFeedItem } from "@/lib/types";

const REFRESH_MS = 30_000;
const EMOJI: Record<string, string> = { clap: "👏", fire: "🔥", laugh: "😂", wow: "😮" };
const KIND_ICON: Record<LeagueFeedItem["kind"], { icon: LucideIcon; cls: string }> = {
  join: { icon: UserPlus, cls: "bg-raised text-fg-2" },
  fill: { icon: ArrowLeftRight, cls: "bg-pos/12 text-pos" },
  rank: { icon: TrendingUp, cls: "bg-medal-gold/12 text-medal-gold" },
  badge: { icon: Award, cls: "bg-medal-gold/12 text-medal-gold" },
  duel: { icon: Swords, cls: "bg-game-accent/12 text-game-accent" },
};

function FeedRow({ item, feed, onReact, busy }: {
  item: LeagueFeedItem; feed: LeagueFeed; onReact: (key: string, kind: string) => void; busy: boolean;
}) {
  const [phrasesOpen, setPhrasesOpen] = useState(false);
  const look = KIND_ICON[item.kind];
  const Icon = look.icon;
  const myPhrase = item.replies.find((r) => r.you)?.kind;
  return (
    <li className="flex gap-3 border-t border-line py-3 first:border-t-0">
      <span aria-hidden="true" className={cx("grid size-8 flex-none place-items-center rounded-full", look.cls)}>
        <Icon className="size-4" strokeWidth={2} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="m-0 text-sm text-fg">
          <span className={item.you ? "font-semibold" : undefined}>{item.text}</span>
          {item.link && (
            <Link href={item.link} className="ml-2 text-xs font-semibold text-game-accent no-underline hover:underline">
              {item.you ? "Xem phòng" : "Vào đấu"}
            </Link>
          )}
          <span className="ml-2 font-mono text-xs text-muted tabular-nums">{fmtClockOrDate(item.at)}</span>
        </p>
        {item.replies.length > 0 && (
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-[13px]">
            {item.replies.map((r) => (
              <li key={r.nickname + r.kind} className="text-fg-2">
                <span className={cx("font-medium", r.you ? "text-fg" : "text-fg-2")}>{r.nickname}:</span> {r.text}
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-1">
          {Object.entries(feed.reactions).map(([kind, label]) => {
            const r = item.reactions[kind] ?? { count: 0, mine: false };
            return (
              <button key={kind} type="button" disabled={busy} onClick={() => onReact(item.key, kind)}
                aria-pressed={r.mine} aria-label={`${label}${r.count ? `, ${fmtInt(r.count)} người` : ""}`}
                className={cx("inline-flex h-11 min-w-11 cursor-pointer items-center justify-center gap-1 rounded-full border px-2.5 text-sm transition-colors disabled:cursor-progress",
                  r.mine ? "border-pos/50 bg-pos-soft text-fg" : "border-line bg-transparent text-fg-2 hover:border-muted")}>
                <span aria-hidden="true">{EMOJI[kind] ?? kind}</span>
                {r.count > 0 && <span className="font-mono text-xs tabular-nums">{fmtInt(r.count)}</span>}
              </button>
            );
          })}
          <button type="button" onClick={() => setPhrasesOpen((x) => !x)} aria-expanded={phrasesOpen}
            className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full bg-transparent px-2.5 text-[13px] text-muted hover:text-fg">
            <MessageSquarePlus className="size-4" aria-hidden="true" />Câu chọn sẵn
          </button>
        </div>
        {phrasesOpen && (
          <div role="group" aria-label="Câu chọn sẵn" className="flex flex-wrap gap-1.5">
            {feed.phrases.map((p) => (
              <button key={p.kind} type="button" disabled={busy} aria-pressed={myPhrase === p.kind}
                onClick={() => { onReact(item.key, p.kind); setPhrasesOpen(false); }}
                className={cx("inline-flex min-h-11 cursor-pointer items-center rounded-full border px-3 text-[13px] transition-colors disabled:cursor-progress",
                  myPhrase === p.kind ? "border-pos/50 bg-pos-soft text-fg" : "border-line-strong bg-transparent text-fg-2 hover:border-muted")}>
                {p.text}
              </button>
            ))}
          </div>
        )}
      </div>
    </li>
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
      setError(errMessage(err, "Chưa thả được cảm xúc.").message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card labelledBy="league-feed-h" className={className}>
      <CardHeader>
        <span className="flex items-center gap-1">
          <Eyebrow id="league-feed-h">Bảng tin</Eyebrow>
          <HelpTip term="Bảng tin">
            Tin tự sinh khi có người vào giải, khớp lệnh, lên hạng hoặc nhận huy hiệu. Không hiện mã, giá hay khối lượng của ai. Lệnh khớp sau phiên hiện sau 15:10.
          </HelpTip>
        </span>
        <span role={error ? "alert" : undefined} className={cx("text-[13px] text-neg", !error && "invisible")}>{error ?? "—"}</span>
      </CardHeader>
      {!feed || feed.items.length === 0 ? (
        <p className="m-0 text-sm text-muted">Chưa có tin nào.</p>
      ) : (
        <ul className="m-0 max-h-[720px] list-none overflow-y-auto p-0 pr-1">
          {feed.items.map((x) => <FeedRow key={x.key} item={x} feed={feed} busy={busy === x.key} onReact={react} />)}
        </ul>
      )}
    </Card>
  );
}
