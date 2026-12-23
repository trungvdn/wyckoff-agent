// Bản tin của quý (#103): trước khi chốt là một tiêu đề, ba vạch mức và manh mối; sau khi chốt là kết luận của quý, mức hơn
// kém Chia đều, tác động của cú sốc, bảng chi tiết bấm mới mở.
import { ChevronDown, Lightbulb } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { fmtDec1, fmtInt, fmtPct, fmtPnl } from "@/lib/format";
import { ASSET_IDS, ASSET_META, toneOf, type CycleNews, type CycleQuarter } from "@/lib/games/cycle";

const LEVEL = ["thấp", "vừa", "cao"];
// Cao tối thiểu bằng nhau ở hai trạng thái để vòng quay không nhảy khi hiện kết quả
const FRAME = "game-card flex min-h-[236px] flex-col gap-3 rounded-2xl px-4 py-4 sm:min-h-[204px] sm:px-5 lg:min-h-[190px]";

export function NewsPanel({ news }: { news: CycleNews }) {
  return (
    <section aria-labelledby="cycle-news" className={FRAME}>
      <h2 id="cycle-news" className="m-0 text-xl leading-tight font-bold text-balance text-fg sm:text-2xl">{news.title}</h2>
      <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-2 p-0 text-sm text-fg-2">
        <Level label="Lãi suất" value={news.rate} />
        <Level label="Giá cả" value={news.price} />
        <Level label="Hưng phấn" value={news.mood} />
      </ul>
      <p className="m-0 mt-auto flex items-center gap-2.5 rounded-lg bg-medal-gold/10 px-3 py-2">
        <Lightbulb className="size-5 shrink-0 text-medal-gold" aria-hidden />
        <span className="text-[15px] leading-snug text-fg">{news.tip}
          <span className="block text-xs text-muted">Manh mối đúng khoảng 8 trên 10 lần</span>
        </span>
      </p>
    </section>
  );
}

function Level({ label, value }: { label: string; value: number }) {
  return (
    <li className="inline-flex items-center gap-2" aria-label={`${label}: ${LEVEL[value - 1]}`}>
      {label}
      <span aria-hidden className="inline-flex items-end gap-[3px]">
        {[1, 2, 3].map((v) => (
          <span key={v} className={cx("w-[7px] rounded-[2px]", v <= value ? "bg-game-cycle" : "bg-line-strong")} style={{ height: 3 + v * 5 }} />
        ))}
      </span>
    </li>
  );
}

export function ResultPanel({ q }: { q: CycleQuarter }) {
  const edge = q.edge_pct;
  return (
    <section aria-labelledby="cycle-result" className={FRAME}>
      <h2 id="cycle-result" className="m-0 text-xl leading-tight font-bold text-balance text-fg sm:text-2xl">
        {q.reversed ? "Thị trường đi ngược kịch bản!" : `Thị trường đi đúng nhịp ${q.phase_label}`}
      </h2>
      <p className={cx("m-0 text-[17px] font-semibold", toneOf(edge))}>
        {edge === 0 ? "Ngang Chia đều" : <>{edge > 0 ? "Hơn" : "Kém"} Chia đều <span className="tabular-nums">{fmtDec1(Math.abs(edge))}</span> điểm %</>}
      </p>
      {q.shock && (
        <p className="m-0 text-sm text-fg-2">
          {q.shock.real ? "Cú sốc có thật, Tăng trưởng mất thêm " : "Cú sốc chỉ là tin đồn, Tăng trưởng bật lại "}
          <span className="tabular-nums">{fmtInt(Math.abs(q.shock.growth_pct))}</span> điểm %.
        </p>
      )}
      <details className="group mt-auto text-sm">
        <summary className="flex min-h-11 cursor-pointer items-center gap-1 font-semibold text-fg-2 hover:text-fg">Vì sao? Xem chi tiết<ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden /></summary>
        <p className="m-0 mb-2 text-fg-2">{q.note}</p>
        <table className="w-full border-collapse text-[13px]">
          <caption className="sr-only">Lợi suất và lãi lỗ từng lớp tài sản trong quý</caption>
          <thead>
            <tr className="text-right text-xs text-muted">
              <th scope="col" className="py-1.5 text-left font-medium">Lớp</th>
              <th scope="col" className="py-1.5 font-medium">Tỷ trọng</th>
              <th scope="col" className="py-1.5 pl-2 font-medium">Lợi suất</th>
              <th scope="col" className="py-1.5 pl-2 font-medium">Lãi / lỗ</th>
            </tr>
          </thead>
          <tbody className="text-right font-mono tabular-nums">
            {ASSET_IDS.map((k) => (
              <tr key={k} className="border-t border-line">
                <th scope="row" className="py-1.5 text-left font-sans font-normal text-fg">{ASSET_META[k].short}</th>
                <td className="py-1.5 text-fg-2">{fmtInt(q.weights[k])}%</td>
                <td className={cx("py-1.5 pl-2", toneOf(q.returns[k]))}>{fmtPct(q.returns[k])}</td>
                <td className={cx("py-1.5 pl-2 whitespace-nowrap", q.weights[k] ? toneOf(q.pnl[k]) : "text-muted")}>{q.weights[k] ? fmtPnl(q.pnl[k]) : "—"}</td>
              </tr>
            ))}
            <tr className="border-t border-line">
              <th scope="row" colSpan={3} className="py-1.5 text-left font-sans font-normal text-fg">Phí đổi tỷ trọng</th>
              <td className="py-1.5 pl-2 whitespace-nowrap text-fg-2">{fmtPnl(-q.fee || 0)}</td>
            </tr>
          </tbody>
        </table>
      </details>
    </section>
  );
}
