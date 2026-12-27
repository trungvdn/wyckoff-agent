"use client";

// Trang Giải tháng của Đấu trí bảng điện (#86, docs/contests.md#giao-diện): hàng mục, giải đang diễn ra hoặc sắp mở
// (ContestHero), các mùa đã qua trong hộp Lịch sử giải. Chỉ để xem và tham gia; đặt lệnh ở Đầu tư giả lập với tài khoản
// của giải. Mọi con số do server tính.
import { ChevronRight, Crown, History, UserRound } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Modal } from "@/components/paper/portfolio/parts";
import { cx } from "@/components/ui/Card";
import { fmtInt, fmtPct2 } from "@/lib/format";
import { AVATAR_HREF, MONTH_FRAME, contestHref } from "@/lib/market";
import type { ContestOverviewItem, ContestRace, ContestsOverview } from "@/lib/types";
import { CeremonyBanner } from "./CeremonyBanner";
import { CeremonyReplayIcon } from "./CeremonyReplay";
import { ContestBar, barLink } from "./ContestBar";
import { ContestHero } from "./ContestHero";
import { monthPanel, roiTone } from "./contestUi";

function PastRow({ c }: { c: ContestOverviewItem }) {
  const mine = c.me && (c.me.rank == null || c.me.rank_frozen ? "Bạn chờ công bố hạng" : `Bạn hạng ${fmtInt(c.me.rank)}`);
  return (
    <li className="flex items-center gap-1 border-t border-line first:border-t-0">
      <Link href={contestHref(c.code)} className="group flex min-w-0 flex-1 items-center gap-3 rounded-lg py-3 focus-visible:outline-2 focus-visible:outline-pos">
        <span className="min-w-0 flex-1">
          <span className="block font-semibold group-hover:text-pos">{c.name}</span>
          <span className="flex items-center gap-1.5 text-[13px] text-muted">
            {c.champion?.nickname
              ? <><Crown className="size-3.5 flex-none text-medal-gold" strokeWidth={2} aria-hidden="true" /><span className="truncate">Quán quân {c.champion.nickname}</span></>
              : c.champion ? "Chưa có người nhận giải Hạng 1" : c.status_label}
          </span>
        </span>
        <span className="flex-none text-right text-[13px] text-muted tabular-nums">
          {c.me ? <><span className="block">{mine}</span><span className={cx("block text-sm font-semibold", roiTone(c.me.roi_pct))}>{fmtPct2(c.me.roi_pct)}</span></> : "Không tham gia"}
        </span>
        <ChevronRight className="size-4 flex-none text-muted" aria-hidden="true" />
      </Link>
      {c.ceremony_replay && <CeremonyReplayIcon code={c.code} name={c.name} />}
    </li>
  );
}

/** `races`: Đường đua theo mã giải Đang diễn ra; null là tải lỗi */
export function ContestsView({ data, races }: { data: ContestsOverview; races: Record<string, ContestRace | null> }) {
  const [history, setHistory] = useState(false);
  const active = data.contests
    .filter((c) => c.status === "running" || c.status === "upcoming")
    .sort((a, b) => (a.status === b.status ? a.start_day.localeCompare(b.start_day) : a.status === "running" ? -1 : 1));
  const past = data.contests.filter((c) => c.status === "review" || c.status === "awarded");
  return (
    <main className={cx("flex flex-col gap-3 sm:gap-4", MONTH_FRAME)}>
      <ContestBar active="month">
        <Link href={AVATAR_HREF} className={barLink} aria-label={data.avatar ? "Nhân vật" : "Tạo nhân vật"}>
          <UserRound className="size-[17px]" strokeWidth={1.8} aria-hidden="true" /><span className="max-sm:hidden">{data.avatar ? "Nhân vật" : "Tạo nhân vật"}</span>
        </Link>
        <button type="button" aria-haspopup="dialog" onClick={() => setHistory(true)} className={barLink}>
          <History className="size-[17px]" strokeWidth={1.8} aria-hidden="true" />Lịch sử giải
        </button>
      </ContestBar>
      {data.ceremonies.map((cer) => <CeremonyBanner key={cer.code} c={cer} />)}
      {active.length === 0 && (
        <p className={cx(monthPanel, "m-0 px-4 py-10 text-center text-sm text-muted")}>Chưa có giải nào đang mở. Giải tháng sau mở đăng ký 7 ngày trước phiên đầu.</p>
      )}
      {active.map((c) => <ContestHero key={c.code} c={c} data={data} race={races[c.code] ?? null} />)}
      <p className="m-0 py-1.5 text-xs text-muted">Tiền ảo, không phải lợi nhuận thực và không phải khuyến nghị mua bán.</p>
      {history && (
        <Modal title="Lịch sử giải" onClose={() => setHistory(false)}>
          {past.length > 0
            ? <ul className="m-0 list-none p-0">{past.map((c) => <PastRow key={c.code} c={c} />)}</ul>
            : <p className="m-0 text-muted">Chưa có mùa giải nào kết thúc. Kết quả sẽ hiện ở đây sau phiên cuối của giải đầu tiên.</p>}
        </Modal>
      )}
    </main>
  );
}
