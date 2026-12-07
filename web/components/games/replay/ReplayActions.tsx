"use client";

// Buồng lái giao dịch của Bắt Nhịp Sóng Wyckoff (#103): ba phím bấm vật lý có nắp phím tắt 1, 2, 3. Trạng thái: mặc
// định (thân phím dày theo màu hành động), rê chuột (nhô lên, viền sáng), nhấn (lún xuống), đã chọn (viền và nền đậm, nhãn Đã chọn, vòng quay khi đang tua), các nút còn lại mờ và khóa. Bấm một lần
// là khóa: trò chơi bỏ qua lần bấm thứ hai. Dòng phụ của mỗi nút là luật chấm của nút đó (`ACTION_RULE`), để người
// chơi biết đúng sai tính thế nào ngay lúc chọn.
import { Check, Eye, LoaderCircle, ShieldAlert, TrendingUp, type LucideIcon } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { ACTION_RULE, type ReplayAction } from "@/lib/games/replay";

type Spec = { action: ReplayAction; title: string; key: string; icon: LucideIcon; tone: string; tile: string; selected: string; edge: string };

const ACTIONS: Spec[] = [
  {
    action: "BUY", title: "Mua vào", key: "1", icon: TrendingUp,
    tone: "hover:enabled:border-pos",
    tile: "bg-pos text-on-pos",
    edge: "[--edge:var(--color-pos-dim)]",
    selected: "border-pos bg-pos-soft shadow-[0_0_0_1px_var(--color-pos),0_10px_30px_-14px_var(--color-pos)]",
  },
  {
    action: "HOLD", title: "Đứng ngoài", key: "2", icon: Eye,
    tone: "hover:enabled:border-ref",
    tile: "bg-ref/90 text-bg",
    edge: "[--edge:color-mix(in_srgb,var(--color-ref)_55%,var(--color-sunken))]",
    selected: "border-ref bg-ref/10 shadow-[0_0_0_1px_var(--color-ref),0_10px_30px_-14px_var(--color-ref)]",
  },
  {
    action: "SELL", title: "Bán / Tránh rủi ro", key: "3", icon: ShieldAlert,
    tone: "hover:enabled:border-neg",
    tile: "bg-neg text-on-neg",
    edge: "[--edge:var(--color-neg-dim)]",
    selected: "border-neg bg-neg-soft shadow-[0_0_0_1px_var(--color-neg),0_10px_30px_-14px_var(--color-neg)]",
  },
];

/** "Đúng khi giá tăng từ 5%" -> "Tăng từ 5%": gọn cho nút hẹp trên điện thoại */
const shortRule = (a: ReplayAction) => {
  const t = ACTION_RULE[a].replace("Đúng khi giá ", "").replace("đi trong", "trong");
  return t.charAt(0).toUpperCase() + t.slice(1);
};

export const ACTION_KEYS = Object.fromEntries(ACTIONS.map((a) => [a.key, a.action])) as Record<string, ReplayAction>;

export function ReplayActions({ choice, locked, replaying, onChoose }: {
  /** Lựa chọn của ván này; null khi chưa chọn hoặc hết giờ */
  choice: ReplayAction | null;
  locked: boolean;
  replaying: boolean;
  onChoose: (a: ReplayAction) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
    <p className="m-0 text-center text-[13px] text-fg-2">
      Đáp án theo giá <span className="font-semibold text-fg">15 phiên sau</span> so với phiên 35
    </p>
    <div role="group" aria-label="Chọn hành động (phím 1, 2, 3)" className="grid grid-cols-3 gap-2 sm:gap-3 lg:grid-cols-1 lg:gap-2">
      {ACTIONS.map((a) => {
        const picked = choice === a.action;
        const Icon = a.icon;
        return (
          <button
            key={a.action}
            type="button"
            disabled={locked}
            onClick={() => onChoose(a.action)}
            aria-keyshortcuts={a.key}
            aria-pressed={picked}
            aria-label={`${a.title}: ${ACTION_RULE[a.action].toLowerCase()}`}
            className={cx(
              // Phím bấm vật lý: mặt phím sáng ở mép trên, thân phím dày 5px màu của hành động (--edge); rê thì nhô thêm,
              // nhấn thì lún xuống còn 1px; đã chọn thì giữ ở trạng thái lún
              "group relative mb-[5px] flex min-h-[76px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-linear-to-b from-game-elev-3 to-raised px-2 py-3 text-center",
              "shadow-[inset_0_1px_0_var(--color-game-rim-hi),0_5px_0_var(--edge),0_10px_18px_-8px_var(--color-game-shadow)]",
              "transition-[transform,box-shadow,border-color,background-color,opacity] duration-100 ease-out",
              "sm:min-h-[84px] lg:min-h-[68px] sm:flex-row sm:justify-start sm:gap-3 sm:px-4 sm:text-left",
              "hover:enabled:-translate-y-px hover:enabled:shadow-[inset_0_1px_0_var(--color-game-rim-hi),0_6px_0_var(--edge),0_14px_22px_-10px_var(--color-game-shadow)]",
              "active:enabled:translate-y-[4px] active:enabled:shadow-[inset_0_1px_0_var(--color-game-rim-hi),0_1px_0_var(--edge)] disabled:cursor-default",
              a.edge,
              !locked && a.tone,
              picked && cx(a.selected, "translate-y-[4px] animate-game-lock"),
              locked && !picked && "opacity-35 saturate-50",
            )}
          >
            <span className={cx("grid size-9 shrink-0 place-items-center rounded-lg sm:size-11", a.tile)}>
              {picked && replaying ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <Icon className="size-5" aria-hidden />}
            </span>
            <span className="flex min-w-0 flex-col leading-tight">
              <span className="text-sm font-bold text-fg sm:text-[15px]">
                {/* Điện thoại: nút hẹp, "Bán / Tránh rủi ro" rút còn "Bán" để không xuống ba dòng */}
                {a.action === "SELL" ? <><span className="sm:hidden">Bán</span><span className="hidden sm:inline">{a.title}</span></> : a.title}
              </span>
              <span className={cx("mt-0.5 text-xs sm:text-[13px]", picked ? "font-semibold text-fg" : "text-fg-2")}>
                {picked ? (replaying ? "Đang tua nến..." : "Đã chọn") : shortRule(a.action)}
              </span>
            </span>
            {/* Nắp phím tắt: luôn giữ chỗ (đổi trạng thái không nhảy layout), ẩn khi đã khóa */}
            <kbd className={cx("absolute top-2 right-2 hidden min-w-6 rounded-md border border-line-strong bg-sunken px-1.5 text-center font-mono text-xs font-bold text-fg-2 shadow-[0_2px_0_var(--color-line-strong)] sm:block",
              locked && "invisible")}>{a.key}</kbd>
            {picked && (
              <span className="absolute -top-2 -right-2 grid size-6 animate-game-pop place-items-center rounded-full bg-fg text-bg shadow">
                <Check className="size-3.5" aria-hidden />
              </span>
            )}
          </button>
        );
      })}
    </div>
    </div>
  );
}
