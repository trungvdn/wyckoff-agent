"use client";

// Tập hồ sơ của một vụ (#103): bảng 10 dòng, 4 quý. Bấm một dòng để ghim; đủ hai ghim thì chỉ đỏ nối hai dòng. Kết luận
// xong thì con dấu đóng lên hồ sơ và cặp bằng chứng nên ghim có vòng xanh.
import { useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { GROUPS, QUARTERS, ROWS, type CaseResult } from "@/lib/games/redflag";
import type { RedFlagCase, RowKey } from "@/lib/games/redflagCases";
import { Spark } from "./art";
import { PRIMARY } from "./styles";

const MID = "hidden @lg:table-cell";     // hai quý giữa ẩn ở khung hẹp, đường nhỏ vẫn cho thấy hình dạng

export function CaseFile({ c, pins, lens, result, paused, onPin, onResume }: {
  c: RedFlagCase;
  pins: RowKey[];
  /** Dòng kính lúp soi ra */
  lens: RowKey | null;
  result: CaseResult | null;
  /** Tạm dừng: không vẽ số liệu */
  paused: boolean;
  onPin: (row: RowKey) => void;
  onResume: () => void;
}) {
  const boxRef = useRef<HTMLElement>(null);
  const [thread, setThread] = useState("");
  const proof = result ? c.proofs[0] : null;
  const pinKey = pins.join(",");

  // Chỉ đỏ: đo vị trí hai ghim, đo lại khi hồ sơ đổi cỡ
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const measure = () => {
      const o = box.getBoundingClientRect();
      const at = [...box.querySelectorAll("[data-pinned]")].map((e) => {
        const r = e.getBoundingClientRect();
        return [r.left + r.width / 2 - o.left, r.top + r.height / 2 - o.top];
      });
      if (at.length < 2) return setThread("");
      const [[x1, y1], [x2, y2]] = at;
      setThread(`M${x1} ${y1}C${x1 - 24} ${y1 + 18} ${x2 - 24} ${y2 - 18} ${x2} ${y2}`);
    };
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  }, [pinKey, c.id, paused]);

  return (
    <section ref={boxRef} aria-label={`Hồ sơ số ${c.no}: ${c.name}`}
      className="@container relative mt-7 min-w-0 flex-1 rounded-xl rounded-tl-none border border-game-redflag/30 bg-game-paper pt-4 pb-3 shadow-[0_18px_40px_-24px_var(--color-game-shadow)]">
      <span className="absolute -top-7 -left-px h-7 rounded-t-lg border border-b-0 border-game-redflag/30 bg-game-paper px-4 pt-1 text-sm font-bold text-game-redflag tabular-nums">Hồ sơ số {c.no}</span>
      <header className="min-h-[58px] pr-32 pl-10 @lg:pr-40 @lg:pl-11">
        <h2 className="m-0 text-xl leading-tight font-bold text-fg @lg:text-2xl">{c.name}</h2>
        <p className="m-0 text-[15px] text-muted">{c.field}</p>
      </header>
      {result && <Stamp result={result} />}
      {paused ? (
        <div className="grid h-[430px] place-content-center justify-items-center gap-3 px-4 text-center">
          <p className="m-0 text-lg font-bold text-fg">Đã tạm dừng, hồ sơ được che lại</p>
          <button type="button" onClick={onResume} className={PRIMARY}><Play className="size-4" aria-hidden />Tiếp tục điều tra</button>
        </div>
      ) : (
        <table className="mt-1.5 w-full border-collapse tabular-nums">
          <caption className="sr-only">Số liệu bốn quý của {c.name}, tỷ đồng. Chọn hai dòng để đối chất.</caption>
          <thead>
            <tr className="text-[13px] text-muted">
              <th scope="col" className="py-0.5 pl-10 text-left font-medium @lg:pl-11">Tỷ đồng</th>
              <td />
              {QUARTERS.map((q, i) => <th key={q} scope="col" className={cx("px-1.5 py-0.5 text-right font-medium last:pr-3 @lg:last:pr-4", (i === 1 || i === 2) && MID)}>{q}</th>)}
            </tr>
          </thead>
          {GROUPS.map((g) => (
            <tbody key={g.title}>
              <tr><th scope="rowgroup" colSpan={6} className="pt-2 pb-0.5 pl-10 text-left text-[13px] font-bold text-game-redflag @lg:pl-11">{g.title}</th></tr>
              {g.rows.map((k) => {
                const at = pins.indexOf(k);
                return (
                  <tr key={k} onClick={() => onPin(k)} className={cx("group cursor-pointer [&>*]:border-t [&>*]:border-game-redflag/15",
                    at === 0 ? "[&>*]:bg-redflag-a/15" : at === 1 ? "[&>*]:bg-redflag-b/15" : "hover:[&>*]:bg-game-redflag/10")}>
                    <th scope="row" className={cx("p-0 text-left", lens === k && "shadow-[inset_0_0_0_2px_var(--color-game-redflag)]")}>
                      <button type="button" data-row={k} aria-pressed={at >= 0} title={`Trên báo cáo: ${ROWS[k].formal}`}
                        onClick={(e) => { e.stopPropagation(); onPin(k); }}
                        className={cx("flex min-h-11 w-full cursor-pointer items-center border-0 bg-transparent p-0 pr-1 text-left text-[15px] leading-tight focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-game-redflag @lg:min-h-[37px]",
                          at === 0 ? "font-bold text-redflag-a" : at === 1 ? "font-bold text-redflag-b" : "font-medium text-fg")}>
                        <span className="grid w-10 shrink-0 place-items-center @lg:w-11">
                          <span data-pinned={at >= 0 || undefined} className={cx("rounded-full", at < 0 ? "size-3.5 border-2 border-line-strong group-hover:border-game-redflag" : cx("size-[17px]", at === 0 ? "bg-redflag-a" : "bg-redflag-b"),
                            proof?.includes(k) && "ring-2 ring-game-solved ring-offset-2 ring-offset-game-paper")} />
                        </span>
                        {ROWS[k].label}
                      </button>
                    </th>
                    <td className="w-16 px-1 text-fg-2"><Spark values={c.data[k]} floor={c.data.ni[3] * 0.4} /></td>
                    {c.data[k].map((v, i) => (
                      <td key={QUARTERS[i]} className={cx("px-1.5 text-right font-mono text-[15px] whitespace-nowrap last:pr-3 @lg:last:pr-4", (i === 1 || i === 2) && MID, v < 0 ? "text-neg" : "text-fg")}>{fmtInt(v)}</td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      )}
      {thread && !paused && (
        <svg aria-hidden width={1} height={1} className="pointer-events-none absolute top-0 left-0 overflow-visible">
          <path d={thread} fill="none" className="stroke-redflag-thread" strokeWidth={2.5} strokeLinecap="round" />
        </svg>
      )}
    </section>
  );
}

function Stamp({ result }: { result: CaseResult }) {
  return (
    <div data-stamp aria-hidden className={cx("pointer-events-none absolute top-3 right-3 z-10 animate-game-stamp rounded-md border-[3px] border-double bg-game-paper/80 px-2.5 py-1 text-center text-[15px] leading-tight font-bold tabular-nums @lg:right-4 @lg:text-lg",
      result.correct ? "border-game-solved text-game-solved" : "border-game-missed text-game-missed")}>
      {result.correct ? "PHÁ ÁN" : result.choice ? "BỎ LỌT" : "HẾT GIỜ"}<br />+{fmtInt(result.points)}
    </div>
  );
}
