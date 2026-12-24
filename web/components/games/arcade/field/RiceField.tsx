"use client";

// Khung cảnh ruộng bậc thang (docs/games.md#ruộng-bậc-thang): nạp three.js bằng import() khi khung hiện ra, đặt nhãn 5 mốc (HTML, chữ nét
// và theo token) theo tọa độ cảnh báo về mỗi khung hình. Máy không chạy được WebGL thì hiện ảnh ruộng chụp sẵn và hàng huy hiệu.
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import type { SeedWallet } from "@/lib/games/arcade";
import { useTheme } from "@/lib/useTheme";
import { DECOR_IDS, type DecorId } from "../giftInfo";
import { LevelEmblem } from "../LevelEmblem";
import type { Field } from "./scene";

/** `rainKey` tăng một lần là một trận mưa (bấm Tưới ruộng); `shown` là các món đang bày, `look` là món đang xem gần (nhãn cấp bậc tạm ẩn) */
export function RiceField({ wallet, rainKey, shown, look, onFailed }: {
  wallet: SeedWallet; rainKey: number; shown: readonly DecorId[]; look: DecorId | null; onFailed: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const marks = useRef<(HTMLElement | null)[]>([]);
  const [field, setField] = useState<Field | null>(null);
  const [failed, setFailed] = useState(false);
  const theme = useTheme();
  const floors = wallet.levels.map((l) => l.floor).join(",");
  const start = useRef({ theme, total: wallet.total });
  const fail = useRef(onFailed);
  useEffect(() => { fail.current = onFailed; }, [onFailed]);
  useEffect(() => { start.current = { theme, total: wallet.total }; }, [theme, wallet.total]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let live = true, made: Field | null = null;
    const lost = () => { setFailed(true); fail.current(); };
    import("./scene").then(({ createField }) => {
      if (!live) return;
      made = createField(el, {
        floors: floors.split(",").map(Number), theme: start.current.theme,
        reduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        onLost: lost,
        onFrame: (posts) => {
          const say = el.parentElement?.querySelector<HTMLElement>("[data-field-say]");
          const sayRight = say ? say.offsetLeft + say.offsetWidth * 0.8 : 0, sayBottom = say ? say.offsetTop + say.offsetHeight : 0;
          posts.forEach(([x, y], i) => {
            const m = marks.current[i];
            if (!m) return;
            // Nhãn đứng bên trái cây, không ra ngoài khung. Đè lên khối chữ, nút Tưới ruộng thì dời xuống dưới khối chữ; phải dời xa quá
            // (nhãn không còn cạnh cây) hoặc cây nằm dưới mép khung thì ẩn nhãn
            const w = m.offsetWidth, left = Math.min(el.clientWidth - w - 12, Math.max(12, x - w - 6)), at = y - m.offsetHeight / 2;
            const top = left < sayRight ? Math.max(at, sayBottom + 6) : at;
            m.style.visibility = y > el.clientHeight - 24 || top - at > m.offsetHeight ? "hidden" : "visible";
            m.style.transform = `translate(${left.toFixed(1)}px,${top.toFixed(1)}px)`;
          });
        },
      });
      made.plant(start.current.total, true);
      setField(made);
    }).catch(() => { if (live) lost(); });
    return () => { live = false; made?.dispose(); setField(null); };
  }, [floors]);

  useEffect(() => { field?.setTheme(theme); }, [field, theme]);
  useEffect(() => { field?.plant(wallet.total); }, [field, wallet.total]);
  const on = shown.join(",");
  useEffect(() => {
    if (field) for (const id of DECOR_IDS) field.show(id, id === look || on.split(",").includes(id));
  }, [field, on, look]);
  useEffect(() => { field?.focus(look); }, [field, look]);
  useEffect(() => { if (rainKey) field?.rain(); }, [field, rainKey]);

  const max = wallet.levels[wallet.levels.length - 1].floor;
  return (
    <>
      <div ref={host} role="img" aria-busy={!field && !failed}
        aria-label={`Ruộng bậc thang có ${fmtInt(Math.min(wallet.total, max))} trên ${fmtInt(max)} cây, đang ở cấp ${wallet.level}, ${wallet.title}`}
        className={cx("absolute inset-0 transition-opacity duration-700", field && !failed ? "opacity-100" : "opacity-0")} />
      {failed && <div aria-hidden className="field-still absolute inset-0 bg-cover bg-center" />}
      <ol aria-label="Năm cấp bậc" className={cx("pointer-events-none m-0 list-none p-0 transition-opacity duration-300 motion-reduce:transition-none", look && "invisible opacity-0",
        failed ? "absolute inset-x-4 bottom-5 z-2 flex flex-wrap justify-end gap-x-4 gap-y-2 sm:inset-x-6" : "absolute inset-0 z-2", !field && !failed && "invisible")}>
        {wallet.levels.map((lv, i) => {
          const now = lv.level === wallet.level, next = lv.level === wallet.level + 1;
          return (
            <li key={lv.level} ref={(el) => { marks.current[i] = el; }} aria-current={now ? "step" : undefined}
              // Màn hẹp: mốc xa chỉ còn huy hiệu, điện thoại chỉ hiện mốc hiện tại và mốc kế tiếp
              className={cx("flex w-max items-center text-[13px] leading-[1.3] whitespace-nowrap", !failed && "absolute top-0 left-0", !now && !next && "max-sm:hidden")}>
              <LevelEmblem level={lv.level} className={cx("relative z-1 shrink-0 [filter:drop-shadow(var(--shadow-field-emblem))]", now ? "h-[82px] w-20" : "h-[62px] w-15")} />
              <span className={cx("rounded-r-[9px] tabular-nums shadow-(--shadow-field-mark)",
                now ? "-ml-7 bg-pos py-[9px] pr-4 pl-9 text-on-pos" : "-ml-[22px] bg-surface py-1.5 pr-3.5 pl-[29px] text-fg-2", !now && (next ? "sm:max-lg:sr-only" : "max-lg:sr-only"))}>
                <b className={cx("block font-semibold", now ? "text-[15px]" : "text-sm text-fg")}>{lv.title}</b>
                {now ? `Bạn đang ở cấp ${lv.level}` : lv.level < wallet.level ? "Đã qua" : next ? `Còn ${fmtInt(wallet.missing)} cây` : `${fmtInt(lv.floor)} cây`}
              </span>
            </li>
          );
        })}
      </ol>
    </>
  );
}
