"use client";

// Cột bên của La Bàn Dòng Tiền (#103): trước khi chốt là tin nóng, hai tin nền và chỗ xu đang nằm; chốt xong là điểm của pha, ba phần
// điểm và lời giải thích dòng tiền đi đâu. Số do server tính (wyckoff/compass_game.py), ở đây chỉ hiển thị.
import { cx } from "@/components/ui/Card";
import { fmtInt, fmtPct } from "@/lib/format";
import { COINS, groupName, joinNames, placedText, type CompassNews, type CompassRound } from "@/lib/games/compass";
import { HOT_ICON, PAPER_ICON } from "./art";
import { TILE, toneOf } from "./styles";

export function NewsCards({ news, before }: { news: CompassNews; /** Pha vừa xong, để nhắc xu đang nằm ở đâu */ before: CompassRound | null }) {
  return (
    <div className="grid content-start gap-2.5 @min-[860px]:gap-3">
      <div>
        <h1 className="m-0 text-[clamp(28px,3.4cqw,40px)] leading-[1.05] font-bold tracking-[-0.02em] text-fg @max-[859px]:sr-only">{news.name}</h1>
        <p className="m-0 text-[15px] leading-snug text-pretty text-fg-2 @min-[600px]:text-base @min-[860px]:mt-2">
          Pha này thường đẩy <b className="font-semibold text-fg">{joinNames(news.usual)}</b>.<span className="@max-[599px]:hidden"> Tin nóng có thể đổi điều đó.</span>
        </p>
      </div>
      <HotNews news={news} big />
      <ul aria-label="Tin nền" className="m-0 grid list-none grid-cols-2 gap-1.5 p-0 @min-[860px]:grid-cols-1 @min-[860px]:gap-2.5">
        {news.signs.map((s) => (
          <li key={s.title} className="rounded-xl bg-game-elev-1 px-2.5 py-[7px] shadow-[inset_0_0_0_1px_var(--color-line)] @min-[600px]:grid @min-[600px]:grid-cols-[36px_minmax(0,1fr)] @min-[600px]:items-center @min-[600px]:gap-3 @min-[600px]:px-3 @min-[600px]:py-2 @min-[860px]:grid-cols-[44px_minmax(0,1fr)] @min-[860px]:px-3.5 @min-[860px]:py-3.5">
            <svg viewBox="0 0 44 44" aria-hidden dangerouslySetInnerHTML={{ __html: PAPER_ICON }} className="hidden w-full @min-[600px]:block" />
            <span className="block min-w-0">
              <b className="block text-sm leading-tight font-semibold text-fg @min-[600px]:text-base @min-[860px]:text-[17px]">{s.title}</b>
              <span className="hidden text-[15px] leading-snug text-fg-2 @min-[600px]:block">{s.body}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="m-0 hidden rounded-xl bg-sunken px-3.5 py-3 text-[15px] leading-normal text-fg-2 @min-[860px]:block">
        {before
          ? <>Cuối pha {before.name}, xu của bạn nằm ở <b className="font-semibold text-fg tabular-nums">{placedText(before.coins)}</b>. Muốn đổi chỗ thì bấm − để lấy xu về rồi đặt lại.</>
          : `Chạm vào một nhóm trên la bàn để đặt xu. Đặt đủ ${fmtInt(COINS)} xu thì chốt được.`}
      </p>
    </div>
  );
}

function HotNews({ news, big = false }: { news: CompassNews; big?: boolean }) {
  return (
    <div className={cx("grid grid-cols-[36px_minmax(0,1fr)] items-center gap-3 rounded-xl bg-game-compass px-3 py-2.5 text-on-compass shadow-[0_12px_26px_-16px_var(--color-game-shadow)] @min-[860px]:px-[18px]",
      big ? "@min-[860px]:grid-cols-[56px_minmax(0,1fr)] @min-[860px]:gap-4 @min-[860px]:py-[22px]" : "@min-[860px]:grid-cols-[44px_minmax(0,1fr)] @min-[860px]:py-3.5")}>
      <svg viewBox="0 0 44 44" aria-hidden dangerouslySetInnerHTML={{ __html: HOT_ICON }} className="block w-full" />
      <p className="m-0 min-w-0 text-[15px] leading-snug @min-[860px]:text-base">
        <b className={cx("block text-lg leading-tight font-bold", big ? "@min-[860px]:mb-1 @min-[860px]:text-2xl" : "@min-[860px]:text-xl")}>{news.hot.title}</b>{news.hot.body}
      </p>
    </div>
  );
}

const PARTS: { key: "alpha" | "hit" | "keep"; label: string; max: number }[] = [
  { key: "alpha", label: "Hơn chỉ số chung", max: 50 }, { key: "hit", label: "Đúng nơi tiền tới", max: 30 }, { key: "keep", label: "Giữ vốn", max: 20 },
];

export function RoundResult({ r }: { r: CompassRound }) {
  const sunk = r.deep.filter((id) => r.coins[id]);
  return (
    <div className="grid content-start gap-3">
      <h1 className="m-0 flex items-baseline gap-2.5 font-normal">
        <b className="text-[54px] leading-[.95] font-bold tracking-[-0.03em] text-fg tabular-nums @min-[600px]:text-[64px]">{fmtInt(r.score)}</b>
        <span className="text-[17px] text-fg-2">điểm pha {r.name}</span>
      </h1>
      <dl className="m-0 grid grid-cols-2 gap-2">
        {([["Quỹ của bạn", r.fund_pct], ["Chỉ số chung", r.index_pct]] as const).map(([label, x]) => (
          <div key={label} className={TILE}><dt className="text-sm text-fg-2">{label}</dt><dd className={cx("m-0 text-[23px] leading-tight font-bold tabular-nums", toneOf(x))}>{fmtPct(x)}</dd></div>
        ))}
      </dl>
      <ul aria-label="Điểm từng phần" className="m-0 grid list-none gap-2.5 p-0">
        {PARTS.map((p) => (
          <li key={p.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2.5 gap-y-0.5 text-[15px] text-fg">
            <span className="font-semibold">{p.label}</span><span className="tabular-nums">{fmtInt(r[p.key])} / {fmtInt(p.max)}</span>
            <span aria-hidden className="col-span-2 h-2.5 overflow-hidden rounded-full bg-line-strong/60"><span className="block h-full rounded-full bg-game-compass" style={{ width: `${(r[p.key] / p.max) * 100}%` }} /></span>
          </li>
        ))}
      </ul>
      <HotNews news={r} />
      <p className="m-0 max-w-[60ch] text-base leading-normal text-pretty text-fg-2">
        <b className="font-semibold text-fg">Tiền chảy về {joinNames(r.top)}.</b> {r.lesson}{sunk.length > 0 && ` Mất điểm giữ vốn vì còn xu ở ${sunk.map(groupName).join(", ")}.`}
      </p>
    </div>
  );
}
