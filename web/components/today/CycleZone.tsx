// Toàn cảnh Wyckoff rút gọn: số mã đủ thanh khoản theo giai đoạn và các mã vừa đổi giai đoạn (wyckoff/today.py::cycle_brief).
import Link from "next/link";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtDateShort, fmtInt, fmtShare1 } from "@/lib/format";
import { OVERVIEW_HREF, symbolHref } from "@/lib/market";
import type { TodayCycle, TodayData } from "@/lib/today";
import { MoreLink, PartError, Zone } from "./parts";

// Đậm nhạt cùng một màu theo phía của chu kỳ: phía tích lũy xanh, phía phân phối đỏ, chưa rõ xám
const FILL: Record<string, string> = {
  acc: "bg-pos/45", markup: "bg-pos", reacc: "bg-pos/70", dist: "bg-neg/45", markdown: "bg-neg", redist: "bg-neg/70", unclear: "bg-faint/60",
};

function Body({ c }: { c: TodayCycle }) {
  if (!c.groups.length) return <p className="m-0 border-t border-line pt-4 text-sm text-fg-2">Chưa có lượt quét nào. Số liệu hiện sau lượt quét cuối phiên.</p>;
  return (
    <div className="grid grid-cols-1 items-start gap-8 border-t border-line pt-5 wide:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] wide:gap-14">
      <div className="flex min-w-0 flex-col gap-4">
        <div role="img" aria-label={c.groups.map((g) => `${g.name} ${g.count} mã`).join(", ")} className="flex h-9 gap-0.5 overflow-hidden rounded-md">
          {c.groups.map((g) => <span key={g.id} title={`${g.name}: ${fmtInt(g.count)} mã (${fmtShare1(g.pct)})`} className={cx("h-full min-w-1", FILL[g.id])} style={{ flexGrow: g.count, flexBasis: 0 }} />)}
        </div>
        <ul className="m-0 grid list-none grid-cols-1 gap-x-10 p-0 text-sm tabular-nums min-[440px]:grid-cols-2">
          {c.groups.map((g) => (
            <li key={g.id} className="flex h-8 items-center gap-2.5">
              <span aria-hidden="true" className={cx("size-2.5 shrink-0 rounded-[2px]", FILL[g.id])} />
              <span className="min-w-0 flex-1 truncate text-fg-2">{g.name}</span>
              <span className="font-semibold text-fg">{fmtInt(g.count)}</span>
              <span className="w-12 text-right text-[13px] text-muted">{fmtShare1(g.pct)}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <h3 className="m-0 text-[15px] font-semibold text-fg tabular-nums">{c.changes.length ? `${c.change_count} mã đổi giai đoạn từ ${fmtDateShort(c.since)}` : "Mã vừa đổi giai đoạn"}</h3>
        {c.changes.length ? (
          <ul className="m-0 flex list-none flex-col p-0">
            {c.changes.map((x) => (
              <li key={x.symbol}>
                <Link href={symbolHref(x.symbol)} className="grid min-h-11 grid-cols-[56px_minmax(0,1fr)] items-center gap-x-3 rounded-sm py-1.5 text-sm hover:bg-sunken">
                  <span className="font-mono text-[15px] font-semibold text-fg">{x.symbol}</span>
                  <span className="min-w-0 text-pretty text-fg-2"><span className="text-muted">{x.from}</span> <span aria-label="sang">→</span> {x.to}{x.mine && <span className="text-muted"> (mã của bạn)</span>}</span>
                </Link>
              </li>
            ))}
            {c.change_count > c.changes.length && <li className="pt-1 text-[13px] text-muted tabular-nums">Còn {c.change_count - c.changes.length} mã khác, xem ở Toàn cảnh.</li>}
          </ul>
        ) : (
          <p className="m-0 text-sm leading-relaxed text-pretty text-fg-2 tabular-nums">
            {c.locked ? "Danh sách mã đổi giai đoạn cần gói không giới hạn số mã phân tích." : c.reason ?? `Không có mã nào đổi giai đoạn so với phiên ${fmtDate(c.since)}.`}
          </p>
        )}
      </div>
    </div>
  );
}

export function CycleZone({ cycle, onRetry }: { cycle: TodayData["cycle"]; onRetry: () => void }) {
  const c = cycle.ok ? cycle.data : null;
  return (
    <Zone id="toan-canh" title="Toàn cảnh Wyckoff"
      lead={c?.lead ? `${c.lead} Quét phiên ${fmtDate(c.as_of)}, tính mã giao dịch từ ${fmtInt(c.liquid_bn)} tỷ đồng một phiên.` : undefined}
      aside={c ? <MoreLink href={OVERVIEW_HREF}>Xem toàn cảnh</MoreLink> : undefined}>
      {c ? <Body c={c} /> : !cycle.ok && <PartError {...cycle} onRetry={onRetry} />}
    </Zone>
  );
}
