"use client";

// Vị trí của mình ở phiên đang xem trên Đường đua: hạng và số bậc đổi, ROI, so với VN-Index, khoảng cách với người đứng
// trên, điều kiện nhận giải. Số do server tính cho từng phiên (`RaceMine`).
import { memo } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDateShort, fmtDec2, fmtInt, fmtPct2, fmtSignedDec2 } from "@/lib/format";
import { latestAt } from "@/lib/race";
import type { ContestRace } from "@/lib/types";
import { AvatarBadge } from "../AvatarBadge";
import { roiTone } from "../contestUi";

/** Nhãn "Tính tới phiên …" cho các khối dừng ở phiên công khai cuối khi thanh phiên đã vào khoảng đóng băng */
export function AsOf({ race, session }: { race: ContestRace; session: number }) {
  if (session <= race.public_to || race.public_to === 0) return null;
  return <span className="text-[13px] whitespace-nowrap text-event tabular-nums">Tính tới phiên {fmtDateShort(race.sessions[race.public_to - 1])}</span>;
}

/** Số bậc tăng, giảm so với phiên trước */
export function Moved({ places }: { places: number | null }) {
  if (!places) return <span className="text-sm font-medium text-muted" role="img" aria-label={places === 0 ? "giữ hạng" : "chưa có hạng phiên trước"}>–</span>;
  return (
    <span role="img" className={cx("font-mono text-[13px] font-semibold whitespace-nowrap tabular-nums", places > 0 ? "text-pos" : "text-neg")}
      aria-label={`${places > 0 ? "tăng" : "giảm"} ${fmtInt(Math.abs(places))} bậc`}>
      {places > 0 ? "▲" : "▼"}{fmtInt(Math.abs(places))}
    </span>
  );
}

export function RaceCell({ label, children, note, className }: { label: string; children: React.ReactNode; note?: React.ReactNode; className?: string }) {
  return (
    <div className={cx("min-w-0 border-t border-line px-4 py-3 sm:px-5 sm:py-3.5 wide:border-t-0 wide:border-l", className)}>
      <p className="m-0 truncate text-[13px] text-muted">{label}</p>
      <div className="font-mono text-[21px] leading-snug font-semibold whitespace-nowrap tabular-nums sm:text-[25px]">{children}</div>
      <p className="m-0 min-h-5 text-[13px] max-sm:min-h-10 text-muted tabular-nums">{note}</p>
    </div>
  );
}

export const RaceUnit = ({ children }: { children: React.ReactNode }) => <span className="ml-1 font-sans text-[13px] font-medium text-muted">{children}</span>;

export const RaceMe = memo(function RaceMe({ race, session, joined }: { race: ContestRace; session: number; joined: boolean }) {
  const m = latestAt(race.mine, session);
  const frame = latestAt(race.frames, session);
  const you = race.runners.find((r) => r.you);
  if (!m) {
    return (
      <section aria-label="Vị trí của bạn" className="game-card rounded-2xl px-4 py-3.5 text-sm text-muted sm:px-5">
        {joined ? "Hạng và ROI của bạn có sau phiên xếp hạng kế tiếp." : "Bạn chưa tham gia giải này. Đường đua, bảng xếp hạng bên dưới là của người đang chơi."}
      </section>
    );
  }
  const hidden = m.rank == null;
  const need = race.min_active_sessions;
  // Vị trí giữa người dưới và người trên: 100% là bắt kịp
  const span = m.above && m.below ? m.above.gap_pct + m.below.gap_pct : 0;
  const fill = !m.above ? 100 : span > 0 && m.below ? (100 * m.below.gap_pct) / span : 0;
  // Đóng băng: hạng giữ của phiên công khai cuối
  const kept = hidden ? [...race.mine].reverse().find((x) => x.rank != null && x.s <= m.s)?.rank ?? null : m.rank;
  return (
    <section aria-label="Vị trí của bạn" className="game-card grid min-w-0 grid-cols-2 overflow-hidden rounded-2xl wide:grid-cols-[auto_1fr_1fr_1.35fr_1.1fr]">
      <div className="col-span-2 flex items-center gap-3.5 bg-pos-soft px-4 py-3 sm:px-5 wide:col-span-1 wide:pr-8">
        <AvatarBadge avatar={you?.avatar} seed={you?.nickname ?? "Bạn"} size={54} />
        <div className="min-w-0">
          <p className="m-0 text-[13px] whitespace-nowrap text-muted">{hidden ? "Hạng trước đóng băng" : "Hạng của bạn"}</p>
          <p className="m-0 flex items-baseline gap-2 font-mono text-[25px] leading-snug font-semibold tabular-nums">
            <span>{kept == null ? "—" : fmtInt(kept)}{frame && <span className="text-sm text-muted">/{fmtInt(frame.entrants)}</span>}</span>
            {!hidden && <Moved places={m.moved} />}
          </p>
        </div>
      </div>
      <RaceCell label="ROI tạm tính" note={`sụt giảm lớn nhất ${fmtDec2(m.max_drawdown_pct)}%`}>
        <span className={roiTone(m.roi_pct)}>{fmtPct2(m.roi_pct)}</span>
      </RaceCell>
      <RaceCell label="So với VN-Index" className="border-l" note={m.vs_index_pct == null ? "Chưa có giá VN-Index" : m.vs_index_pct >= 0 ? "đang hơn thị trường" : "đang kém thị trường"}>
        {m.vs_index_pct == null ? "—" : <><span className={roiTone(m.vs_index_pct)}>{fmtSignedDec2(m.vs_index_pct)}</span><RaceUnit>điểm %</RaceUnit></>}
      </RaceCell>
      <RaceCell label={hidden ? "Cách người đứng trên" : m.above ? `Cách hạng ${fmtInt(m.above.rank)}, ${m.above.nickname}` : "Vị trí"}
        note={hidden ? "công bố ở lễ trao giải" : m.below ? `trên hạng ${fmtInt(m.below.rank)}: ${fmtDec2(m.below.gap_pct)} điểm %` : null}>
        {hidden ? <span className="font-sans text-lg sm:text-xl">Chờ công bố</span> : m.above ? <>{fmtDec2(m.above.gap_pct)}<RaceUnit>điểm %</RaceUnit></> : <span className="font-sans text-lg sm:text-xl">Đang dẫn đầu</span>}
        <span className={cx("my-1 block h-1.5 overflow-hidden rounded-full bg-line", hidden && "invisible")} aria-hidden="true">
          <span className="block h-full rounded-full bg-pos transition-[width] duration-300" style={{ width: `${Math.max(3, fill)}%` }} />
        </span>
      </RaceCell>
      <RaceCell label="Điều kiện nhận giải" className="border-l" note={m.active >= need ? "Đã đủ số phiên" : `Còn thiếu ${fmtInt(need - m.active)} phiên`}>
        {fmtInt(Math.min(m.active, need))}/{fmtInt(need)}<RaceUnit>phiên có lệnh</RaceUnit>
        <span className="my-1 block h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
          <span className="block h-full rounded-full bg-pos" style={{ width: `${Math.min(100, (100 * m.active) / Math.max(1, need))}%` }} />
        </span>
      </RaceCell>
    </section>
  );
});
