"use client";

// Đầu trang Sảnh chơi (#103): số cây trên ruộng (mỗi Hạt Mầm một cây), còn bao nhiêu cây thì lên cấp và nút Tưới ruộng, trên nền cảnh
// ruộng bậc thang 3D (field/RiceField.tsx). Tưới gọi `POST /api/games/water` (một lần mỗi ngày giờ Việt Nam, +`water_seeds` Hạt Mầm do server
// cộng): mưa rơi ngay khi bấm, cây mới mọc lúc mưa vừa xuống tới ruộng. Mọi con số do server tính.
import { useState, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { waterTree } from "@/lib/api";
import { fmtInt } from "@/lib/format";
import { setSeedWallet, type SeedWallet } from "@/lib/games/arcade";
import { useCountTo } from "@/lib/games/useCountUp";
import { RiceField } from "./field/RiceField";
import type { DecorId } from "./giftInfo";

/** Mưa rơi tới ruộng rồi cây mới mọc */
const RAIN_MS = 1100;

/** `look` là món trang trí đang xem gần: khối chữ và nhãn cấp bậc nhường chỗ cho `near` (tên món, nút bày hoặc đổi) */
export function FieldHero({ wallet, failed, shown, look, near, onFailed }: {
  wallet: SeedWallet | null; failed: boolean; shown: readonly DecorId[]; look: DecorId | null; near: ReactNode; onFailed: () => void;
}) {
  return (
    <section id="arcade-hero" aria-labelledby="arcade-field" className="field-sky relative scroll-mt-16 xl:scroll-mt-40 isolate h-[640px] overflow-hidden sm:h-[clamp(520px,68vh,680px)]">
      {wallet && <RiceFieldWithWater wallet={wallet} shown={shown} look={look} onFailed={onFailed} />}
      {look && near}
      {!wallet && failed && <Say><p className="m-0 mt-3.5 max-w-[34ch] text-base">Chưa tải được ruộng của bạn. Bấm Thử lại ở đầu trang; số Hạt Mầm vẫn được giữ.</p></Say>}
      {!wallet && !failed && (
        <Say>
          <div aria-busy="true" aria-label="Đang tải ruộng của bạn">
            <Skeleton className="mt-3.5 h-16 w-52 sm:h-20" />
            <Skeleton className="mt-3 h-7 w-64" />
            <Skeleton className="mt-4 h-16 w-full max-w-88" />
          </div>
        </Say>
      )}
    </section>
  );
}

/** Khối chữ bên trái, có quầng nền để đọc rõ trên cảnh (màn hẹp: quầng ở trên) */
function Say({ children, hidden = false }: { children: ReactNode; hidden?: boolean }) {
  return (
    <div data-field-say className={cx("field-say absolute top-6 left-4 z-1 w-[calc(100%-32px)] max-w-110 text-field-ink sm:top-10 sm:left-[max(24px,calc(50%-696px))]", hidden && "invisible")}>
      <h1 id="arcade-field" className="m-0 text-[19px] leading-[1.3] font-semibold">Sảnh Gieo Hạt</h1>
      {children}
    </div>
  );
}

function RiceFieldWithWater({ wallet, shown, look, onFailed }: { wallet: SeedWallet; shown: readonly DecorId[]; look: DecorId | null; onFailed: () => void }) {
  const [rainKey, setRainKey] = useState(0);
  const [watering, setWatering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Báo lên cấp khi cấp đổi trong lúc đang mở trang (nhận thưởng hoặc tưới)
  const [seen, setSeen] = useState(wallet.level);
  const [raised, setRaised] = useState(false);
  if (seen !== wallet.level) {
    setSeen(wallet.level);
    setRaised(wallet.level > seen);
  }
  const max = wallet.levels[wallet.levels.length - 1].floor;
  const plants = useCountTo(Math.min(wallet.total, max), 900);
  const extra = wallet.total - max;

  const water = async () => {
    if (watering || wallet.watered_today) return;
    setWatering(true);
    setError(null);
    setRainKey((k) => k + 1);
    try {
      const [r] = await Promise.all([waterTree(), new Promise((done) => window.setTimeout(done, RAIN_MS))]);
      setSeedWallet(r.wallet);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa tưới được, thử lại sau.");
    } finally {
      setWatering(false);
    }
  };

  const note = error ?? (watering ? "Đang tưới" : [raised && `Lên cấp ${wallet.level}: ${wallet.title}.`, wallet.watered_today && "Đã tưới hôm nay. Mai quay lại tưới tiếp."].filter(Boolean).join(" "));
  return (
    <>
      <RiceField wallet={wallet} rainKey={rainKey} shown={shown} look={look} onFailed={onFailed} />
      <Say hidden={look != null}>
        <p className="m-0 mt-3.5 text-[68px] leading-[0.95] font-bold tracking-[-0.035em] tabular-nums sm:text-[88px]">
          {fmtInt(Math.round(plants))}
          <span className="mt-2 block text-[21px] leading-[1.2] font-semibold tracking-[-0.01em] sm:text-[26px]">cây trên ruộng của bạn</span>
        </p>
        <p className="m-0 mt-3.5 max-w-[38ch] text-[15px] leading-normal text-pretty tabular-nums sm:text-base">
          {wallet.next_title
            ? `Mỗi Hạt Mầm bạn kiếm được mọc thành một cây. Thêm ${fmtInt(wallet.missing)} cây nữa là kín bậc này và lên ${wallet.next_title}.`
            : `Ruộng đã kín và chín vàng.${extra > 0 ? ` Bạn có thêm ${fmtInt(extra)} Hạt Mầm ngoài ruộng.` : ""} Hạt Mầm từ trò chơi và nhiệm vụ vẫn tính vào Bảng Vàng tuần.`}
        </p>
        <div className="mt-5.5 flex min-h-12 flex-wrap items-center gap-x-3.5 gap-y-2">
          {!wallet.watered_today && (
            <button type="button" onClick={water} disabled={watering}
              className="h-12 shrink-0 cursor-pointer rounded-lg bg-pos px-5.5 text-base font-semibold whitespace-nowrap text-on-pos tabular-nums transition-colors hover:bg-pos-hover disabled:cursor-progress disabled:opacity-70">
              Tưới ruộng, +{fmtInt(wallet.water_seeds)} cây
            </button>
          )}
          <span role="status" className={cx("text-sm max-lg:w-full", error && "w-fit! rounded-md bg-surface px-2.5 py-1 font-medium text-neg")}>{note}</span>
        </div>
      </Say>
    </>
  );
}
