"use client";

// Bộ khối "Đấu trường bảng điện" dùng chung cho trang Giải tháng và trang chi tiết giải (#86): bục vinh quang Top 3 có
// chiều cao thật, khối hiệu suất của mình, huy hiệu điều kiện nhận giải, tiến độ mùa giải, bảng cơ cấu giải thưởng.
// Màu lấy từ token (`medal-*`, `pos`, `neg`, `game-*`); màu nhân vật là nội dung (lib/avatar.ts). Mọi con số do server tính.
import { motion } from "framer-motion";
import { Crown, ShieldCheck } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { fmtInt, fmtPct2 } from "@/lib/format";
import type { ContestPrize, ContestRow, MedalKind } from "@/lib/types";
import { AvatarBadge } from "./AvatarBadge";
import { MEDAL_TONE, MedalIcon, prizeText, roiTone } from "./contestUi";

/** Bề mặt nổi của đấu trường: tầng game-card, viền gradient sáng mép trên */
export const arenaPanel = "game-card relative flex min-w-0 flex-col gap-3 rounded-2xl p-4 sm:p-5";

const PODIUM_MEDAL: MedalKind[] = ["cup", "silver", "bronze"];

/** Chiều cao bục theo hạng (điện thoại thấp hơn), thứ tự bày trên sân khấu: 2 - 1 - 3 */
const PLINTH = ["h-28 sm:h-36", "h-20 sm:h-24", "h-14 sm:h-16"];
const STAGE_ORDER = [1, 0, 2];

/** Sắc kim loại theo hạng: mép trên của bục, quầng sáng sau avatar, chữ số hạng */
const METAL = [
  { edge: "bg-medal-gold", plinth: "from-medal-gold/30 via-medal-gold/10", halo: "bg-medal-gold/35", ring: "ring-medal-gold", text: "text-medal-gold" },
  { edge: "bg-medal-silver", plinth: "from-medal-silver/25 via-medal-silver/8", halo: "bg-medal-silver/25", ring: "ring-medal-silver", text: "text-medal-silver" },
  { edge: "bg-medal-bronze", plinth: "from-medal-bronze/25 via-medal-bronze/8", halo: "bg-medal-bronze/25", ring: "ring-medal-bronze", text: "text-medal-bronze" },
];

/** Nhãn dưới ROI trên bục: chưa đủ điều kiện, tên giải (Quán quân, Á quân...) hoặc Đạt điều kiện */
function podiumBadge(r: ContestRow): { text: string; cls: string } {
  if (!r.eligible_sessions) return { text: "Chưa đủ ĐK", cls: "border-event/30 bg-event-soft text-event" };
  const p = r.prize;
  if (!p) return { text: "Đạt điều kiện", cls: "border-pos/30 bg-pos/10 text-pos" };
  const cls = cx("bg-bg/60", MEDAL_TONE[p.medal].border, MEDAL_TONE[p.medal].text);
  if (p.medal === "cup") return { text: p.projected ? "Dẫn đầu" : "Quán quân", cls };
  const name = p.medal === "silver" ? "Á quân" : p.medal === "bronze" ? "Hạng ba" : p.label;
  return { text: `${name}${p.projected ? " · dự kiến" : ""}`, cls };
}

/** Bục vinh quang Top 3: Hạng 1 ở giữa trên bục cao nhất có hào quang vàng, Hạng 2 bên trái, Hạng 3 bên phải. Bục mọc
 *  lên một lần khi trang hiện (tắt khi người dùng chọn giảm chuyển động). Giữ 3 cột cả trên điện thoại. */
export function ArenaPodium({ rows, id }: { rows: ContestRow[]; id?: string }) {
  const top = rows.slice(0, 3);
  if (top.length === 0) return null;
  return (
    <ol id={id} aria-label="Top 3" className="m-0 grid list-none grid-cols-3 items-end gap-2 p-0 pt-6 sm:gap-4">
      {STAGE_ORDER.map((i) => {
        const r = top[i];
        // Giữ chỗ khi chưa đủ 3 người để Hạng 1 luôn ở giữa
        if (!r) return <li key={`empty-${i}`} aria-hidden="true" />;
        const m = METAL[i];
        const badge = podiumBadge(r);
        const first = i === 0;
        return (
          <li key={r.rank} className="flex min-w-0 flex-col items-center text-center">
            {/* Người đứng trên bục: quầng sáng kim loại sau avatar, vương miện cho Hạng 1 */}
            <div className="relative flex w-full min-w-0 flex-col items-center gap-1 pb-2">
              <span className={cx("pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 rounded-full blur-2xl", m.halo,
                first ? "size-24 sm:size-32" : "size-16 sm:size-20")} aria-hidden="true" />
              {first && <Crown className="relative -mb-1 size-6 text-medal-gold drop-shadow-[0_0_8px_var(--color-medal-gold)] sm:size-7" strokeWidth={1.75} aria-hidden="true" />}
              <span className={cx("relative rounded-full ring-2 ring-offset-2 ring-offset-game-elev-1", m.ring)}>
                <AvatarBadge avatar={r.avatar} seed={r.nickname} size={first ? 72 : 52} className="max-sm:size-12" />
              </span>
              <p className="relative m-0 mt-1 w-full truncate text-[13px] font-semibold sm:text-sm">{r.nickname}</p>
              <p className={cx("relative m-0 font-mono leading-none font-bold tabular-nums", first ? "text-lg sm:text-3xl" : "text-base sm:text-2xl", roiTone(r.roi_pct))}>
                {fmtPct2(r.roi_pct)}
              </p>
              <span className={cx("relative mt-1 max-w-full truncate rounded-full border px-2 py-0.5 text-[11px] font-medium sm:text-xs", badge.cls)}>{badge.text}</span>
            </div>
            {/* Bục: mọc từ đáy, mép trên sáng màu kim loại, chữ số hạng lớn chìm */}
            <motion.div
              initial={{ scaleY: 0, opacity: 0 }}
              animate={{ scaleY: 1, opacity: 1 }}
              transition={{ duration: 0.55, delay: [0.35, 0.15, 0.5][i], ease: [0.2, 0.9, 0.3, 1] }}
              style={{ transformOrigin: "bottom" }}
              className={cx("relative w-full overflow-hidden rounded-t-xl border-x border-t border-fg/10 bg-linear-to-b to-game-elev-2", m.plinth, PLINTH[i])}>
              <span className={cx("absolute inset-x-0 top-0 h-[3px]", m.edge)} aria-hidden="true" />
              <span className={cx("absolute inset-x-0 top-1 text-center font-brand leading-none font-extrabold tabular-nums opacity-80", m.text,
                first ? "text-5xl sm:text-6xl" : "text-4xl sm:text-5xl")}>
                {fmtInt(r.rank)}
              </span>
              <span className="absolute inset-x-0 bottom-1.5 text-[11px] text-muted tabular-nums">
                {fmtInt(r.active_sessions)} phiên có lệnh
              </span>
            </motion.div>
          </li>
        );
      })}
    </ol>
  );
}

/** Huy hiệu điều kiện nhận giải: mỗi phiên có lệnh khớp là một khiên sáng lên; quá 6 phiên thì thanh tiến độ. */
export function ConditionBadges({ done, required }: { done: number; required: number }) {
  const ok = done >= required;
  const label = `${fmtInt(Math.min(done, required))}/${fmtInt(required)} phiên có lệnh`;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <p className="m-0 text-xs text-muted">Điều kiện nhận giải</p>
      <div className="flex flex-wrap items-center gap-2" role="img" aria-label={`${label}${ok ? ", đã đủ điều kiện" : ""}`}>
        {required <= 6 ? (
          <span className="flex items-center gap-1.5" aria-hidden="true">
            {Array.from({ length: required }, (_, i) => {
              const lit = i < done;
              return (
                <motion.span key={i}
                  initial={lit ? { scale: 0.6, opacity: 0 } : false}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.15 + i * 0.12, type: "spring", stiffness: 380, damping: 18 }}
                  className={cx("grid size-8 place-items-center rounded-lg border",
                    lit ? "border-pos/60 bg-pos/15 text-pos shadow-[0_0_14px_-4px_var(--color-pos)]" : "border-line-strong bg-sunken text-faint")}>
                  <ShieldCheck className="size-4" strokeWidth={2} />
                </motion.span>
              );
            })}
          </span>
        ) : (
          <span className="h-2 w-28 overflow-hidden rounded-full bg-sunken" aria-hidden="true">
            <span className="block h-full rounded-full bg-pos" style={{ width: `${Math.min(100, (done / Math.max(1, required)) * 100)}%` }} />
          </span>
        )}
        <span className={cx("font-mono text-sm font-semibold tabular-nums", ok ? "text-pos" : "text-fg")} aria-hidden="true">{label}</span>
      </div>
    </div>
  );
}

/** Thanh tiến độ mùa giải: số phiên đã qua trên tổng số phiên */
export function SeasonProgress({ done, total }: { done: number; total: number }) {
  const pct = Math.min(100, (done / Math.max(1, total)) * 100);
  return (
    <span role="progressbar" aria-label="Tiến độ mùa giải" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}
      className="mt-1.5 block h-1.5 w-full overflow-hidden rounded-full bg-fg/10">
      <motion.span className="block h-full rounded-full bg-linear-to-r from-pos to-medal-gold"
        initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.8, delay: 0.2, ease: "easeOut" }} />
    </span>
  );
}

/** Đĩa huy chương: nền kim loại chuyển sắc, icon ở giữa */
function MedalDisc({ medal, stable, big }: { medal: MedalKind; stable?: boolean; big?: boolean }) {
  const bg: Record<MedalKind, string> = {
    cup: "from-medal-gold/45 to-medal-gold/10 border-medal-gold/60",
    silver: "from-medal-silver/40 to-medal-silver/10 border-medal-silver/60",
    bronze: "from-medal-bronze/40 to-medal-bronze/10 border-medal-bronze/60",
    honor: "from-pos/35 to-pos/5 border-pos/50",
  };
  return (
    <span className={cx("grid shrink-0 place-items-center rounded-full border bg-linear-to-br", bg[medal], big ? "size-12" : "size-10")} aria-hidden="true">
      <MedalIcon medal={medal} stable={stable} className={big ? "size-6" : "size-5"} />
    </span>
  );
}

/** Bảng cơ cấu giải thưởng: Hạng 1 nổi bật nhất, rồi bạc, đồng; Giải Ổn định màu xanh ngọc */
export function PrizeShowcase({ prizes }: { prizes: ContestPrize[] }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {prizes.map((p, i) => {
        const stable = p.label === "Giải Ổn định";
        const medal: MedalKind = stable ? "honor" : PODIUM_MEDAL[i] ?? "honor";
        const first = medal === "cup";
        return (
          <li key={p.label} className={cx("flex items-center gap-3 rounded-xl border px-3 py-2.5",
            first ? "border-medal-gold/40 bg-linear-to-r from-medal-gold/12 to-transparent shadow-[0_10px_28px_-18px_var(--color-medal-gold)]" : "border-fg/10 bg-game-elev-2")}>
            <MedalDisc medal={medal} stable={stable} big={first} />
            <span className={cx("min-w-0 flex-1 text-sm font-semibold", first && "text-medal-gold-fg")}>{p.label}</span>
            <span className={cx("text-right text-sm font-semibold whitespace-nowrap", first ? "text-fg" : "text-fg-2")}>{prizeText(p)}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Ô số lớn của khối hiệu suất: nhãn nhỏ, số lớn `tabular-nums`, phần phụ mờ */
export function BigStat({ label, value, sub, tone }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: string }) {
  return (
    <div className="min-w-0">
      <p className="m-0 text-xs text-muted">{label}</p>
      <p className={cx("m-0 font-mono text-3xl leading-tight font-bold tabular-nums sm:text-4xl", tone)}>
        {value}
        {sub != null && <span className="ml-0.5 text-base font-medium text-muted sm:text-lg">{sub}</span>}
      </p>
    </div>
  );
}
