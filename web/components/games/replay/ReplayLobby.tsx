// Sảnh của Bắt Nhịp Sóng Wyckoff (#103): một câu hỏi, ba con số của luật, tranh, sổ sóng.
import { fmtInt } from "@/lib/format";
import { DEFAULT_RULES as R, ROUNDS } from "@/lib/games/replay";
import { LobbyArt } from "./art";
import { CARD, PRIMARY, WaveBook, meters } from "./parts";

export function ReplayLobby({ best, book, loading, error, onStart }: { best: number | null; book: string; loading: boolean; error: string | null; onStart: () => void }) {
  return (
    <div className="flex flex-col gap-3">
      <section aria-labelledby="replay-title" className={`${CARD} grid overflow-hidden lg:grid-cols-[1fr_1.15fr]`}>
        <div className="grid content-center justify-items-start gap-4 p-5 sm:p-8 lg:gap-5">
          <h1 id="replay-title" className="m-0 text-[32px] leading-[1.08] font-bold tracking-tight text-fg lg:text-[44px]">Bắt Nhịp Sóng Wyckoff</h1>
          <p className="m-0 text-[17px] leading-snug text-fg-2 lg:text-xl">Giá vừa tràn khỏi bờ. Sóng này đi tiếp hay quay lại?</p>
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0 text-[15px] font-semibold text-fg tabular-nums">
            {[`Gọi ngay: ${meters(R.points[0], true)}`, `Mỗi nến chờ: ${meters(R.points[1] - R.points[0])}`, `Gọi sai: ${meters(-R.penalty)}`].map((t) => (
              <li key={t} className="rounded-[10px] bg-game-elev-3 px-3.5 py-1.5">{t}</li>
            ))}
          </ul>
          <button type="button" onClick={onStart} disabled={loading} className={`${PRIMARY} w-full sm:w-auto`}>{loading ? "Đang tìm sóng…" : error ? "Thử lại" : "Ra khơi"}</button>
          <p role={error ? "alert" : undefined} className={`m-0 text-[15px] tabular-nums ${error ? "text-neg" : "text-muted"}`}>
            {error ?? `${fmtInt(ROUNDS)} con sóng thật, giấu mã.${best != null ? ` Xa nhất của bạn: ${meters(best)}.` : ""}`}
          </p>
        </div>
        <LobbyArt className="order-first h-[220px] w-full lg:order-none lg:h-full lg:min-h-[380px]" />
      </section>
      <WaveBook book={book} />
      <p className="m-0 text-center text-[13px] text-muted">Biểu đồ quá khứ. Trò chơi luyện đọc sóng, không phải khuyến nghị mua bán.</p>
    </div>
  );
}
