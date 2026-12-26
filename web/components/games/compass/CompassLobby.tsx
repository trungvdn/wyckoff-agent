"use client";

// Màn mở đầu của La Bàn Dòng Tiền (#103): la bàn mẫu, luật trong hai câu, kỷ lục và lượt thưởng còn trong ngày; có ván dở thì cho chơi
// tiếp. Đang tải thì giữ chỗ, lỗi thì cho thử lại.
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtInt } from "@/lib/format";
import { CAP, NO_COINS, PHASES, type CompassHome } from "@/lib/games/compass";
import { Compass } from "./Compass";
import { LINK, PRIMARY, SECOND } from "./styles";

const DEMO = { ...NO_COINS, fin_sec: 3, materials: 2, retail: 4, cash_gold: 1 };
const FACTS = [["4 pha", "mỗi pha một tin nóng"], ["tối đa 100", "Hạt Mầm mỗi ván"], ["1–3", "Giọt Sương, từ 65 điểm"]];

export const Disclaimer = ({ className }: { className?: string }) => <p className={className ?? "m-0 text-[13px] text-muted"}>Số liệu mô phỏng, không phải khuyến nghị mua bán.</p>;

export function CompassLobby({ home, busy, error, onRetry, onStart, onResume }: {
  home: CompassHome | null; busy: boolean; error: string | null; onRetry: () => void; onStart: () => void; onResume: () => void;
}) {
  const active = home?.active;
  // Có ván dở: bấm Ván mới lần đầu chỉ hỏi lại, lần hai mới bỏ ván dở
  const [sure, setSure] = useState(false);
  return (
    <section aria-labelledby="compass-title" className="@container mx-auto w-full max-w-[1240px]">
      <div className="game-card grid animate-game-rise overflow-hidden rounded-2xl @min-[860px]:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="h-[380px] @min-[600px]:h-[400px] @min-[860px]:order-2 @min-[860px]:h-full @min-[860px]:min-h-[580px]">
          <div aria-hidden inert className="h-full"><Compass mode="demo" coins={DEMO} aim="fin_sec" result={null} className="h-full" /></div>
        </div>
        <div className="grid content-center justify-items-start gap-4 p-5 @min-[860px]:p-9">
          <h1 id="compass-title" className="m-0 text-[clamp(36px,5cqw,54px)] leading-[1.03] font-bold tracking-[-0.025em] text-balance text-fg">La Bàn Dòng Tiền</h1>
          <p className="m-0 max-w-[40ch] text-[17px] leading-relaxed text-pretty text-fg-2">
            Qua mỗi pha của nền kinh tế, tiền rời nhóm này để tìm sang nhóm khác. Đọc tin, đặt 10 đồng xu lên la bàn, rồi chuyển đi trước khi dòng tiền đổi hướng.
          </p>
          {error && (
            <p role="alert" className="m-0 flex flex-wrap items-center gap-x-4 text-[15px] text-neg">{error}
              {!home && <button type="button" onClick={onRetry} className={LINK}>Thử lại</button>}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2.5">
            {active ? (
              <>
                <button type="button" onClick={onResume} disabled={busy} className={PRIMARY}>Chơi tiếp pha {PHASES[active.round]}</button>
                <button type="button" onClick={() => (sure ? onStart() : setSure(true))} disabled={busy} className={SECOND}>{sure ? "Bỏ ván dở, chơi ván mới" : "Ván mới"}</button>
              </>
            ) : <button type="button" onClick={onStart} disabled={busy || !home} className={PRIMARY}>{busy ? "Đang bày la bàn…" : "Xoay la bàn"}</button>}
          </div>
          <dl className="m-0 grid grid-cols-[repeat(3,auto)] gap-x-[clamp(14px,3cqw,28px)]">
            {FACTS.map(([value, label]) => (
              <div key={label} className="flex flex-col-reverse justify-end">
                <dt className="text-sm leading-snug text-muted">{label}</dt>
                <dd className="m-0 text-[22px] leading-tight font-bold text-fg tabular-nums @min-[600px]:text-[25px]">{value}</dd>
              </div>
            ))}
          </dl>
          {home ? (
            <p className="m-0 min-h-6 text-[15px] text-fg-2">
              {home.best != null && <>Kỷ lục của bạn: <b className="font-semibold text-fg tabular-nums">{fmtInt(home.best)}</b> điểm. </>}
              {home.rewards_left > 0
                ? <>Hôm nay còn <b className="font-semibold text-fg tabular-nums">{fmtInt(home.rewards_left)}</b> ván có thưởng.</>
                : "Hôm nay đã đủ ván có thưởng, vẫn chơi được để luyện."}
            </p>
          ) : !error && <Skeleton className="h-6 w-72 max-w-full" />}
          <details className="group w-full text-[15px] text-fg-2">
            <summary className="flex min-h-11 cursor-pointer items-center gap-1 font-semibold hover:text-fg">Cách chấm điểm<ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden /></summary>
            <p className="m-0 max-w-[56ch] leading-normal">
              Mỗi nhóm nhận tối đa {fmtInt(CAP)} xu. Mỗi pha tối đa 100 điểm: 50 điểm khi quỹ hơn chỉ số chung, 30 điểm cho xu nằm ở hai nhóm mạnh nhất, 20 điểm khi không giữ nhóm giảm từ 10% trở lên. Điểm ván là trung bình bốn pha.
            </p>
            <ul className="m-0 mt-2 grid list-none gap-1 p-0 tabular-nums">
              {(home?.titles ?? []).filter((t) => t.dew > 0).map((t) => (
                <li key={t.id} className="flex flex-wrap justify-between gap-x-4"><span><b className="font-semibold text-fg">{t.label}</b>, từ {fmtInt(t.score)} điểm</span><span className="text-dew">{fmtInt(t.dew)} Giọt Sương</span></li>
              ))}
            </ul>
          </details>
          <Disclaimer />
        </div>
      </div>
    </section>
  );
}
