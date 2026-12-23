"use client";

// Trang Giải đấu (#86, docs/contests.md#giao-diện): thẻ chính của giải đang diễn ra, sắp mở (kèm danh sách ghi danh hoặc
// bảng xếp hạng rút gọn), các mùa đã qua có quán quân. Chỉ để xem và tham gia; đặt lệnh ở Đầu tư giả lập với tài khoản
// của giải. Mọi con số do server tính.
import { Crown, History } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card, cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { fmtInt, fmtPct2 } from "@/lib/format";
import { AVATAR_HREF, contestHref, NARROW_FRAME } from "@/lib/market";
import type { ContestOverviewItem, ContestRace, ContestsOverview } from "@/lib/types";
import { arenaPanel } from "./arena";
import { AvatarBadge } from "./AvatarBadge";
import { CeremonyBanner } from "./CeremonyBanner";
import { CeremonyReplayIcon } from "./CeremonyReplay";
import { ContestHero } from "./ContestHero";
import { ContestTabs } from "./ContestTabs";
import { StatusPill, ghostLink, roiTone } from "./contestUi";

export { STATUS_PILL, StatusPill, ghostLink, linkBtn, prizeText, primaryLink, roiTone } from "./contestUi";

/** Nút Nhân vật ở góc trên: avatar 2D và biệt danh; chưa tạo nhân vật thì "Tạo nhân vật". */
function ProfileButton({ data }: { data: ContestsOverview }) {
  if (!data.avatar) return <Link href={AVATAR_HREF} className={cx(ghostLink, "h-10 rounded-full")}>Tạo nhân vật</Link>;
  const name = data.profile?.display ?? "Chưa đặt biệt danh";
  return (
    <Link href={AVATAR_HREF} aria-label={`Nhân vật của bạn: ${name}`}
      className="inline-flex h-10 max-w-[200px] items-center gap-2 rounded-full border border-line-strong py-1 pr-3.5 pl-1 transition-colors hover:border-pos/60 hover:shadow-[0_0_16px_-6px_var(--color-pos)]">
      <AvatarBadge avatar={data.avatar} seed={name} size={32} />
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="truncate text-sm font-semibold text-fg">{name}</span>
        <span className="text-xs text-muted">Nhân vật của bạn</span>
      </span>
    </Link>
  );
}

function PastSeasons({ past }: { past: ContestOverviewItem[] }) {
  const router = useRouter();
  return (
    <section aria-labelledby="contests-past-h" className={arenaPanel}>
      <span className="flex items-center gap-1">
        <h2 id="contests-past-h" className="m-0 flex items-center gap-2 text-base font-semibold">
          <History className="size-4.5 text-muted" strokeWidth={1.75} aria-hidden="true" />Các mùa giải đã qua
        </h2>
        <HelpTip term="Các mùa giải đã qua">
          Bấm vào một mùa để xem bảng xếp hạng phiên cuối; nút phát cạnh trạng thái mở bản xem lại lễ trao giải. Quán quân là người nhận giải Hạng 1, có thể khác người ROI cao nhất khi người đó chưa đủ điều kiện.
        </HelpTip>
      </span>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th className="py-2 pr-3 font-medium">Mùa giải</th>
              <th className="py-2 pr-3 font-medium">Quán quân</th>
              <th className="py-2 pr-3 text-right font-medium">ROI cao nhất</th>
              <th className="py-2 pr-3 text-right font-medium">Bạn</th>
              <th className="py-2 text-right font-medium">Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {past.map((c) => (
              <tr key={c.code} onClick={() => router.push(contestHref(c.code))}
                className="cursor-pointer border-t border-line transition-colors hover:bg-game-elev-2">
                <td className="py-2.5 pr-3">
                  <Link href={contestHref(c.code)} className="font-semibold text-fg hover:text-pos" onClick={(e) => e.stopPropagation()}>{c.name}</Link>
                  <span className="block text-xs text-muted">{fmtInt(c.entrants)} người</span>
                </td>
                <td className="py-2.5 pr-3">
                  {c.champion?.nickname
                    ? (
                      <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-medal-gold/45 bg-medal-gold/10 py-0.5 pr-2.5 pl-1.5 font-semibold text-fg shadow-[0_0_14px_-6px_var(--color-medal-gold)]">
                        <Crown className="size-4 shrink-0 text-medal-gold" strokeWidth={2} aria-label="Quán quân" />
                        <span className="truncate">{c.champion.nickname}</span>
                      </span>
                    )
                    : <span className="text-muted">{c.champion ? "Chưa có người nhận" : "Chờ công bố"}</span>}
                </td>
                <td className="py-2.5 pr-3 text-right">
                  {c.champion
                    ? <><span className={cx("font-mono font-semibold tabular-nums", roiTone(c.champion.top_roi_pct))}>{fmtPct2(c.champion.top_roi_pct)}</span>
                      {c.champion.top_nickname !== c.champion.nickname && <span className="block text-xs text-muted">{c.champion.top_nickname}</span>}</>
                    : <span className="text-muted">—</span>}
                </td>
                <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                  {c.me ? <>{c.me.rank == null || c.me.rank_frozen ? "Chờ công bố" : `Hạng ${fmtInt(c.me.rank)}`} · <span className={roiTone(c.me.roi_pct)}>{fmtPct2(c.me.roi_pct)}</span></> : <span className="font-sans text-muted">Không tham gia</span>}
                </td>
                <td className="py-2.5 text-right">
                  <span className="inline-flex items-center justify-end gap-1.5">
                    {c.ceremony_replay && <CeremonyReplayIcon code={c.code} name={c.name} />}
                    <StatusPill status={c.status} label={c.status_label} />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** `races`: Đường đua theo mã giải Đang diễn ra; null là tải lỗi */
export function ContestsView({ data, races }: { data: ContestsOverview; races: Record<string, ContestRace | null> }) {
  const active = data.contests
    .filter((c) => c.status === "running" || c.status === "upcoming")
    .sort((a, b) => (a.status === b.status ? a.start_day.localeCompare(b.start_day) : a.status === "running" ? -1 : 1));
  const past = data.contests.filter((c) => c.status === "review" || c.status === "awarded");
  return (
    // Vừa với nội dung: tối đa 1200px, căn giữa; tiêu đề và thông báo dùng cùng khung (pageFrameClass) nên thẳng hàng
    <main className={cx("flex flex-col gap-4 sm:gap-5", NARROW_FRAME)}>
      {/* Tên trang đã ở tiêu đề chung (PageTitle): h1 chỉ cho trình đọc màn hình */}
      <h1 className="sr-only">Giải đấu</h1>
      {/* Nhân vật và mô tả (?) ở góc trên bên phải, cùng hàng tab */}
      <ContestTabs trailing={
        <span className="flex items-center gap-1.5 pb-1.5">
          <HelpTip term="Giải đấu" icon>
            Giải tháng trên Đầu tư giả lập: tiền ảo, xếp hạng theo ROI sau mỗi phiên. Bảng xếp hạng không hiện mã, lệnh hay danh mục của ai.
          </HelpTip>
          <ProfileButton data={data} />
        </span>
      } />
      {data.ceremonies.map((cer) => <CeremonyBanner key={cer.code} c={cer} />)}
      {active.length === 0 && (
        <Card><p className="m-0 text-sm text-muted">Chưa có giải nào đang mở. Giải tháng sau mở đăng ký 7 ngày trước phiên đầu.</p></Card>
      )}
      {active.map((c) => <ContestHero key={c.code} c={c} data={data} race={races[c.code] ?? null} />)}
      {past.length > 0 && <PastSeasons past={past} />}
      <p className="m-0 text-xs text-muted">Tiền ảo, không phải lợi nhuận thực và không phải khuyến nghị mua bán.</p>
    </main>
  );
}
