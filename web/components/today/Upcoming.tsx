// Sắp tới: tiền, cổ phiếu về tài khoản, lịch công bố vĩ mô, hạn giải đấu, ngày nghỉ giao dịch (wyckoff/today.py::upcoming).
import Link from "next/link";
import { fmtDateShort } from "@/lib/format";
import type { TodayData, TodayEvent } from "@/lib/today";

const when = (days: number) => (days === 0 ? "hôm nay" : days === 1 ? "ngày mai" : `${days} ngày nữa`);

function Item({ e, first }: { e: TodayEvent; first: boolean }) {
  const note = [e.time && `lúc ${e.time}`, when(e.days), e.estimated && "dự kiến"].filter(Boolean).join(", ");
  const body = (
    <>
      <span className="pt-px text-sm font-semibold text-fg-2">{first ? fmtDateShort(e.date) : <span className="sr-only">{fmtDateShort(e.date)}</span>}</span>
      <span className="flex min-w-0 flex-col">
        <span className="text-[15px] leading-snug text-pretty text-fg underline-offset-4 group-hover:underline">{e.title}</span>
        <span className="text-[13px] leading-relaxed text-pretty text-muted">{note.replace(/^./, (c) => c.toUpperCase())}{(e.kind === "settle" || e.kind === "holiday") && e.detail && `. ${e.detail}`}</span>
      </span>
    </>
  );
  const cls = "grid min-h-11 grid-cols-[52px_minmax(0,1fr)] items-start gap-x-3 rounded-sm py-2";
  return e.href ? <Link href={e.href} title={e.detail ?? undefined} className={`group ${cls}`}>{body}</Link> : <span className={cls}>{body}</span>;
}

export function Upcoming({ upcoming, most }: { upcoming: TodayData["upcoming"]; most: number }) {
  const rows = upcoming.rows.slice(0, most);
  return (
    <section aria-labelledby="sap-toi" className="flex min-w-0 flex-col gap-1 px-5">
      <h2 id="sap-toi" className="m-0 text-lg font-semibold tracking-tight text-fg">Sắp tới</h2>
      {rows.length ? (
        <ol className="m-0 flex list-none flex-col p-0 tabular-nums">
          {rows.map((e, i) => <li key={`${e.kind}-${e.date}-${e.title}`}><Item e={e} first={i === 0 || rows[i - 1].date !== e.date} /></li>)}
        </ol>
      ) : !upcoming.partial && <p className="m-0 text-sm text-fg-2">Không có lịch nào trong 45 ngày tới.</p>}
      {upcoming.partial && <p className="m-0 text-[13px] text-muted">{rows.length ? "Một phần lịch chưa tải được, danh sách có thể thiếu." : "Chưa tải được lịch, trang sẽ tự thử lại."}</p>}
    </section>
  );
}
