// Sảnh của Thử Thách Bản Lĩnh Vào Lệnh (#103): một câu hỏi, tranh cầu thang giá, ba phiên của ván và mức thưởng.
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtInt } from "@/lib/format";
import { GOAL_TEXT, type OrderHome } from "@/lib/games/order";
import { DewIcon } from "../arcade/DewIcon";
import { CARD, LobbyArt, MissionIcon, PRIMARY, SECOND } from "./art";

export function OrderLobby({ home, busy, error, onStart, onResume, onRetry }: {
  home: OrderHome | null; busy: boolean; error: string | null; onStart: () => void; onResume: () => void; onRetry: () => void;
}) {
  const active = home?.active?.beat;
  return (
    <div className="flex flex-col gap-3">
      <section aria-labelledby="order-title" className={`${CARD} grid overflow-hidden lg:grid-cols-[1fr_1.15fr]`}>
        <div className="grid content-center justify-items-start gap-4 p-5 sm:p-8 lg:gap-5">
          <h1 id="order-title" className="m-0 text-[31px] leading-[1.08] font-bold tracking-tight text-fg lg:text-[42px]">Thử Thách Bản Lĩnh Vào Lệnh</h1>
          <p className="m-0 text-[17px] leading-snug text-fg-2 lg:text-xl">Mỗi bậc thang là một mức giá. Trả thêm để có hàng ngay, hay đứng chờ hàng tới?</p>
          <div className="flex w-full flex-wrap gap-2.5">
            {active && <button type="button" onClick={onResume} disabled={busy} className={`${PRIMARY} w-full sm:w-auto`}>Chơi tiếp {active.mission.name}</button>}
            <button type="button" onClick={onStart} disabled={busy} className={`${active ? SECOND : PRIMARY} w-full sm:w-auto`}>{busy ? "Đang mở chợ…" : active ? "Ván mới" : "Ra chợ"}</button>
          </div>
          {error
            ? <p role="alert" className="m-0 text-[15px] text-neg">{error} <button type="button" onClick={onRetry} className="min-h-11 cursor-pointer border-0 bg-transparent font-semibold text-fg underline">Tải lại</button></p>
            : <p className="m-0 flex items-center gap-2 text-[15px] text-fg-2 tabular-nums"><DewIcon className="size-5" />{home ? `Mỗi phiên đạt: +1 Giọt Sương, +${fmtInt(home.seeds_pass)} Hạt Mầm` : <Skeleton className="h-5 w-56" />}</p>}
        </div>
        <LobbyArt className="order-first h-[220px] w-full lg:order-none lg:h-full lg:min-h-[380px]" />
      </section>
      <ul className="m-0 grid list-none gap-2 p-0 md:grid-cols-3 md:gap-3">
        {([["dong", "Chợ đông"], ["vang", "Chợ vắng"], ["gap", "Chuông đòi nợ"]] as const).map(([id, name]) => (
          <li key={id} className={`${CARD} grid grid-cols-[56px_1fr] items-center gap-3.5 px-4 py-3`}>
            <MissionIcon id={id} className="size-14" />
            <span className="text-[15px] leading-snug text-fg-2"><b className="block text-lg text-fg">{name}</b>{GOAL_TEXT[id]}</span>
          </li>
        ))}
      </ul>
      <Disclaimer />
    </div>
  );
}

export const Disclaimer = () => <p className="m-0 text-center text-[13px] text-muted">Giá và hàng mô phỏng. Trò chơi luyện đặt lệnh, không phải khuyến nghị mua bán.</p>;
