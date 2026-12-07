"use client";

// Sắp ra mắt (#103, Sảnh chơi): 3 trò chơi đang làm, dạng thẻ úp bí ẩn (Locked Deck): minh họa mờ sau lớp kính, ổ khóa
// lắc khi rê chuột, tên và kỹ năng rèn luyện. Nút "Nhắc tôi" ghi vào danh sách chờ của server (`game_waitlist`); khi trò ra
// mắt, `scripts/game_waitlist.py launch` gửi một tin chuông. Bấm lần nữa để bỏ nhắc. Mã trò khớp SOON_GAMES ở wyckoff/arcade.py.
import { Bell, BellRing, Gauge, LifeBuoy, Loader2, Lock, Search, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { remindSoonGame } from "@/lib/api";
import { GamePreview, type PreviewKind } from "../GamePreviews";

type Soon = { id: string; name: string; tagline: string; body: string; icon: LucideIcon; preview: PreviewKind; skill: string };

const SOON: Soon[] = [
  { id: "composite-man", name: "Thám tử Composite Man", tagline: "Truy dấu dòng tiền lớn", icon: Search, preview: "detective", skill: "Nhận diện sự kiện",
    body: "Đánh dấu SC, AR, ST, Spring theo đúng thứ tự trên biểu đồ trước khi hết giờ, đối chiếu với engine Wyckoff." },
  { id: "doc-vi-dong-tien", name: "Đọc vị dòng tiền", tagline: "Chỉ có khối lượng", icon: Gauge, preview: "volume", skill: "Cung và cầu",
    body: "Giá bị che, chỉ thấy khối lượng và biên độ nến: đoán phiên tiếp theo cung hay cầu thắng thế." },
  { id: "giu-vung-tay-cheo", name: "Giữ vững tay chèo", tagline: "Thử thách kỷ luật", icon: LifeBuoy, preview: "discipline", skill: "Kỷ luật giao dịch",
    body: "Đặt điểm cắt lỗ và chốt lãi trước khi tua nến, xem quy tắc tự đặt có giữ được tài khoản qua cơn sóng." },
];

export function LockedDeck({ reminders, onChanged }: {
  /** null khi sảnh chưa tải: nút Nhắc tôi giữ chỗ */
  reminders: string[] | null;
  onChanged: (reminders: string[]) => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toggle = async (id: string, on: boolean) => {
    setBusy(id);
    setError(null);
    try {
      onChanged((await remindSoonGame(id, on)).reminders);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa lưu được, thử lại sau.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <section aria-labelledby="games-soon" className="flex flex-col gap-3 border-t border-dashed border-line pt-5">
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
        <h2 id="games-soon" className="m-0 flex items-center gap-2 text-base font-bold text-fg">
          <Lock className="size-4 text-game-locked" aria-hidden />Sắp ra mắt
          <span className="rounded-full bg-raised px-2 py-0.5 font-mono text-[11px] font-medium text-muted tabular-nums">{SOON.length}</span>
        </h2>
        <p role="status" className={cx("m-0 min-h-4 text-xs", error ? "text-neg" : "text-muted")}>
          {error ?? "Bấm Nhắc tôi, chuông thông báo sẽ báo khi trò mở."}
        </p>
      </div>
      <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-3">
        {SOON.map((g, i) => {
          const on = reminders?.includes(g.id) ?? false;
          const Icon = g.icon;
          return (
            <li key={g.id}>
              <div className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-dashed border-game-locked/40 bg-linear-to-b from-game-locked/8 to-sunken transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-game-locked/70">
                {/* Mặt úp: minh họa mờ sau lớp kính, mã thẻ và ổ khóa ở giữa */}
                <div className="relative aspect-[32/11] w-full overflow-hidden border-b border-dashed border-game-locked/30">
                  <div className="absolute inset-0 scale-110 opacity-50 blur-[3px] saturate-50"><GamePreview kind={g.preview} /></div>
                  <div aria-hidden className="absolute inset-0 bg-[repeating-linear-gradient(135deg,transparent_0_10px,color-mix(in_srgb,var(--color-game-locked)_8%,transparent)_10px_11px)]" />
                  <span className="absolute top-2.5 left-2.5 rounded-full border border-game-locked/40 bg-surface/85 px-2 py-0.5 font-mono text-[11px] font-bold text-game-locked tabular-nums backdrop-blur-sm">
                    THẺ #{String(i + 1).padStart(2, "0")}
                  </span>
                  {/* Lớp kính mờ (glassmorphism): nền trong mờ, viền sáng mảnh, ổ khóa ở giữa */}
                  <span className="absolute inset-3 grid place-items-center rounded-xl border border-game-rim-hi bg-surface/25 shadow-[inset_0_1px_0_var(--color-game-rim-hi)] backdrop-blur-md">
                    <span className="grid size-12 place-items-center rounded-2xl border border-game-locked/50 bg-surface/80 text-game-locked shadow-[0_8px_24px_-10px_var(--color-game-locked)] group-hover:motion-safe:animate-lock-wiggle">
                      <Lock className="size-5" aria-hidden />
                    </span>
                  </span>
                </div>
                <div className="flex flex-1 flex-col gap-2 px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-raised text-muted"><Icon className="size-4" aria-hidden /></span>
                    <div className="min-w-0">
                      <h3 className="m-0 text-sm font-bold text-fg">{g.name}</h3>
                      <p className="m-0 text-xs text-muted">{g.tagline} · Rèn: {g.skill}</p>
                    </div>
                  </div>
                  <p className="m-0 text-xs leading-relaxed text-muted">{g.body}</p>
                  <div className="mt-auto pt-1">
                    {reminders == null ? (
                      <Skeleton className="h-9 w-full rounded-lg" />
                    ) : (
                      <motion.button type="button" onClick={() => toggle(g.id, !on)} disabled={busy !== null} aria-pressed={on}
                        whileTap={{ scale: 0.97 }}
                        className={cx("relative inline-flex h-9 w-full cursor-pointer items-center justify-between gap-2 overflow-hidden rounded-lg border px-3 text-[13px] font-semibold transition-[background-color,border-color,color] disabled:cursor-wait",
                          on ? "border-game-locked/60 bg-game-locked/15 text-game-locked" : "border-line-strong bg-raised text-fg-2 hover:border-game-locked/60 hover:text-fg")}>
                        <span className="inline-flex items-center gap-1.5">
                          <AnimatePresence mode="wait" initial={false}>
                            <motion.span key={busy === g.id ? "busy" : on ? "on" : "off"} className="inline-flex"
                              initial={{ rotate: -30, scale: 0.5, opacity: 0 }} animate={{ rotate: 0, scale: 1, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }}
                              transition={{ type: "spring", stiffness: 500, damping: 16 }}>
                              {busy === g.id ? <Loader2 className="size-4 animate-spin" aria-hidden /> : on ? <BellRing className="size-4" aria-hidden /> : <Bell className="size-4" aria-hidden />}
                            </motion.span>
                          </AnimatePresence>
                          {on ? "Đã bật nhắc" : "Nhắc tôi"}
                        </span>
                        {/* Công tắc bật / tắt: núm trượt bằng layout của framer-motion */}
                        <span aria-hidden className={cx("flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors", on ? "justify-end bg-game-locked" : "justify-start bg-line-strong")}>
                          <motion.span layout transition={{ type: "spring", stiffness: 700, damping: 32 }} className="size-4 rounded-full bg-fg shadow" />
                        </span>
                      </motion.button>
                    )}
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
