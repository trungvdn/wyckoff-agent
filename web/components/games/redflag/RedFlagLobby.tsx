// Sảnh của Thám Tử Báo Cáo Tài Chính (#103): một câu luật, nút mở hồ sơ, cách tính điểm, tranh tập hồ sơ.
import { fmtInt } from "@/lib/format";
import { CASE_SECONDS, PROOF_POINTS, ROUNDS, VERDICT_POINTS } from "@/lib/games/redflagCases";
import { DossierArt } from "./art";
import { PRIMARY } from "./styles";

const FACTS = [
  { value: `${ROUNDS} vụ`, note: `${CASE_SECONDS} giây mỗi vụ` },
  { value: `+${VERDICT_POINTS}`, note: "kết luận đúng" },
  { value: `+${PROOF_POINTS}`, note: "ghim đúng bằng chứng" },
];

export function RedFlagLobby({ best, onStart }: { best: number; onStart: () => void }) {
  return (
    <section aria-labelledby="redflag-title" className="game-card grid w-full animate-game-rise items-center gap-5 overflow-hidden rounded-2xl p-4 sm:p-7 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] md:gap-10">
      <div className="flex min-w-0 flex-col items-start gap-5">
        <h1 id="redflag-title" className="m-0 text-[32px] leading-[1.06] font-bold tracking-tight text-fg sm:text-[44px]">Thám Tử<br />Báo Cáo Tài Chính</h1>
        <p className="m-0 max-w-[36ch] text-[17px] leading-relaxed text-fg-2">Một báo cáo đẹp vẫn có thể có hai dòng không khớp nhau. Ghim đúng hai dòng đó, rồi đóng dấu kết luận.</p>
        <button type="button" autoFocus onClick={onStart} className={PRIMARY}>Mở hồ sơ</button>
        <dl className="m-0 flex gap-5 sm:gap-7">
          {FACTS.map((f) => (
            <div key={f.note} className="flex flex-col-reverse justify-end">
              <dt className="text-sm leading-snug text-muted tabular-nums">{f.note}</dt>
              <dd className="m-0 text-[26px] leading-tight font-bold text-fg tabular-nums">{f.value}</dd>
            </div>
          ))}
        </dl>
        <p className="m-0 text-sm text-muted">
          {best > 0 && <>Kỷ lục của bạn: <b className="font-mono text-fg tabular-nums">{fmtInt(best)}</b> Hạt Mầm. </>}
          Công ty hư cấu. Trò chơi để luyện đọc báo cáo, không phải khuyến nghị mua bán.
        </p>
      </div>
      <DossierArt className="order-first h-auto w-full md:order-none" />
    </section>
  );
}
