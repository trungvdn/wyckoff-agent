"use client";

// Bản tin giải nhóm (#102 bước 4, docs/private-league.md#bảng-tin): tin do server sinh từ sự kiện (vào giải, khớp lệnh,
// lên hạng, huy hiệu, thách đấu 1v1 Đấu Trường Nến Mù), không có mã, giá hay khối lượng. Không có ô gõ chữ tự do (riêng
// tư, chống quấy rối): thành viên thả cảm xúc, "Trả lời" mở câu có sẵn. Tải lại mỗi 30 giây khi tab đang mở.
import { Flame, Hand, Lock, MessagesSquare, Reply } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { monthHead, monthPanel, monthTitle } from "@/components/contests/contestUi";
import { Crest } from "@/components/contests/month/Crest";
import { errMessage } from "@/components/portfolio/OrderTicket";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { getLeagueFeed, reactLeagueFeed } from "@/lib/api";
import { fmtClockOrDate, fmtInt } from "@/lib/format";
import type { CrestFor } from "@/lib/leagueRace";
import type { LeagueFeed, LeagueFeedItem } from "@/lib/types";

const REFRESH_MS = 30_000;
/** Hai cảm xúc luôn hiện dưới tin; cảm xúc khác nằm cùng câu có sẵn, có người thả thì hiện kèm số */
const MAIN = { fire: { Icon: Flame, cls: "text-lane-3" }, clap: { Icon: Hand, cls: "text-medal-gold-fg" } } as const;
const pill = "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-pos disabled:cursor-progress sm:h-[30px]";
const pillTone = (on: boolean) => (on ? "border-pos bg-pos-soft text-pos" : "border-line-strong text-fg hover:border-muted");

/** Câu của server mở đầu bằng biệt danh, mà biệt danh đã ở dòng trên */
function body(x: LeagueFeedItem) {
  const t = x.text.startsWith(`${x.nickname} `) ? x.text.slice(x.nickname.length + 1) : x.text;
  return `${t[0]?.toUpperCase() ?? ""}${t.slice(1)}.`;
}

function FeedRow({ item, feed, crest, onReact, busy }: {
  item: LeagueFeedItem; feed: LeagueFeed; crest: CrestFor; onReact: (key: string, kind: string) => void; busy: boolean;
}) {
  const [open, setOpen] = useState(false);
  const mine = item.replies.find((r) => r.you)?.kind;
  const extra = Object.entries(feed.reactions).filter(([kind]) => !(kind in MAIN));
  const count = (kind: string) => item.reactions[kind] ?? { count: 0, mine: false };
  return (
    <li className="flex gap-2.5 border-b border-line py-4 last:border-b-0">
      <Crest {...crest(item.nickname, item.you)} className="size-9" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate text-sm font-semibold">{item.nickname}</span>
          <time dateTime={item.at} className="flex-none text-xs text-muted tabular-nums">{fmtClockOrDate(item.at)}</time>
        </div>
        <p className="mt-1 mb-2.5 text-[13px] leading-normal text-fg-2">{body(item)}</p>
        {item.replies.length > 0 && (
          <ul className="m-0 mb-2.5 flex list-none flex-col gap-1 p-0 text-xs">
            {item.replies.map((r) => <li key={r.nickname + r.kind} className="rounded-[5px] bg-raised px-2 py-1 text-fg-2"><b className={cx("mr-1.5 font-semibold", r.you ? "text-pos" : "text-fg")}>{r.nickname}</b>{r.text}</li>)}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-[7px]">
          {(["fire", "clap"] as const).filter((kind) => kind in feed.reactions).map((kind) => {
            const { Icon, cls } = MAIN[kind], r = count(kind);
            return (
              <button key={kind} type="button" disabled={busy} onClick={() => onReact(item.key, kind)} aria-pressed={r.mine} aria-label={`${feed.reactions[kind]}, ${fmtInt(r.count)} người`} className={cx(pill, pillTone(r.mine))}>
                <Icon className={cx("size-[15px]", cls)} strokeWidth={1.8} aria-hidden="true" /><span className="tabular-nums">{fmtInt(r.count)}</span>
              </button>
            );
          })}
          {extra.filter(([kind]) => count(kind).count > 0).map(([kind, label]) => (
            <button key={kind} type="button" disabled={busy} onClick={() => onReact(item.key, kind)} aria-pressed={count(kind).mine} className={cx(pill, pillTone(count(kind).mine))}>{label} <span className="tabular-nums">{fmtInt(count(kind).count)}</span></button>
          ))}
          <button type="button" onClick={() => setOpen((x) => !x)} aria-expanded={open} className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded px-1 text-xs text-muted transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-pos sm:h-[30px]">
            <Reply className="size-[15px]" strokeWidth={1.8} aria-hidden="true" />Trả lời
          </button>
          {item.link && <Link href={item.link} className="ml-auto inline-flex h-9 items-center text-xs font-semibold text-medal-gold-fg hover:underline sm:h-[30px]">{item.you ? "Xem phòng của bạn" : "Nhận kèo 1v1"}</Link>}
        </div>
        {open && (
          <div role="group" aria-label="Câu chọn sẵn" className="mt-2 flex flex-wrap gap-1.5">
            {[...feed.phrases.map((p) => ({ ...p, on: mine === p.kind })), ...extra.map(([kind, text]) => ({ kind, text, on: count(kind).mine }))].map((p) => (
              <button key={p.kind} type="button" disabled={busy} aria-pressed={p.on} onClick={() => { onReact(item.key, p.kind); setOpen(false); }}
                className={cx("inline-flex min-h-9 cursor-pointer items-center rounded-[5px] px-2 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-pos disabled:cursor-progress sm:min-h-[30px]", p.on ? "bg-pos-soft text-pos" : "bg-raised hover:bg-line-strong")}>
                {p.text}
              </button>
            ))}
          </div>
        )}
      </div>
    </li>
  );
}

export function LeagueFeedCard({ code, initial, crest }: { code: string; initial: LeagueFeed | null; crest: CrestFor }) {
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
    <section aria-labelledby="league-feed-h" className={cx(monthPanel, "min-w-0 overflow-hidden")}>
      <div className={cx(monthHead, "border-b border-line")}>
        <h2 id="league-feed-h" className={monthTitle}><MessagesSquare className="size-[17px] text-muted sm:size-[19px]" strokeWidth={1.8} aria-hidden="true" />Bản tin nhóm</h2>
        <span className="flex items-center gap-1 text-[13px] text-muted">
          <Lock className="size-[15px]" strokeWidth={1.8} aria-hidden="true" />Riêng tư
          <HelpTip term="Bản tin nhóm">
            Chỉ thành viên thấy. Tin tự sinh khi có người vào giải, khớp lệnh, lên hạng, nhận huy hiệu hoặc mở phòng thách đấu; không hiện mã, giá hay khối lượng của ai. Lệnh khớp sau phiên hiện sau 15:10.
          </HelpTip>
        </span>
      </div>
      {error && <p role="alert" className="m-0 border-b border-line px-5 py-2 text-[13px] text-neg">{error}</p>}
      {!feed || feed.items.length === 0 ? (
        <p className="m-0 px-5 py-8 text-center text-sm text-muted">{feed ? "Chưa có tin nào. Tin đầu tiên hiện khi có người vào giải hoặc khớp lệnh." : "Chưa tải được bản tin. Bản tin tự thử lại sau 30 giây."}</p>
      ) : (
        <ul tabIndex={0} aria-label="Các tin" className="m-0 max-h-[620px] list-none overflow-y-auto overscroll-contain px-3.5 py-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pos xl:px-[19px]">
          {feed.items.map((x) => <FeedRow key={x.key} item={x} feed={feed} crest={crest} busy={busy === x.key} onReact={react} />)}
        </ul>
      )}
    </section>
  );
}
