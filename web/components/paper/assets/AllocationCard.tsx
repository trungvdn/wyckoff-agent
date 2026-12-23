"use client";

// Danh mục tài sản: biểu đồ tròn theo từng mã (6 mã lớn nhất, mã khác, tiền mặt) hoặc theo loại tài sản. Rê chuột, chạm
// một phần hay một dòng chú giải thì phần đó nổi lên và giữa vòng tròn ghi tên, tỷ lệ, số tiền.
import { useState } from "react";
import { Card, CardHeader, cx } from "@/components/ui/Card";
import { fmtCompactVnd, fmtHourMinute, fmtInt, fmtMoney, fmtWeekdayDate, fmtWeight } from "@/lib/format";
import { withPaperAccount } from "@/lib/api";
import { PAPER_PORTFOLIO_HREF } from "@/lib/market";
import type { PaperAssets } from "@/lib/types";
import { usePaperAccount } from "../PaperAccount";
import { onPaperTabClick } from "../PaperTabShell";
import { partCls } from "./colors";
import { Segmented, Title } from "./parts";

/** Viết đủ tên lớp để Tailwind sinh tiện ích. */
const TYPE_CLS: Record<string, { stroke: string; bg: string }> = {
  stock: { stroke: "stroke-alloc-stock", bg: "bg-alloc-stock" },
  cash: { stroke: "stroke-alloc-cash", bg: "bg-alloc-cash" },
  pending: { stroke: "stroke-alloc-pending", bg: "bg-alloc-pending" },
  locked: { stroke: "stroke-alloc-locked", bg: "bg-alloc-locked" },
};

const R = 82;
const C = 2 * Math.PI * R;
const MAX_INCOMING = 3;

export function AllocationCard({ d, dim }: { d: PaperAssets; dim: boolean }) {
  const a = d.allocation;
  const account = usePaperAccount();
  const [by, setBy] = useState<"symbol" | "type">("symbol");
  const [active, setActive] = useState<string | null>(null);
  const all = by === "symbol"
    ? a.by_symbol.map((s, i) => ({ ...s, cls: partCls(s.key, i) }))
    : a.slices.map((s) => ({ ...s, cls: TYPE_CLS[s.key] }));
  const slices = all.filter((s) => s.value > 0);
  const hit = slices.find((s) => s.key === active);
  // Độ dài cung tính từ số tiền để các cung khép kín, không từ % đã làm tròn
  const total = slices.reduce((n, s) => n + s.value, 0);
  const starts = slices.map((_, i) => slices.slice(0, i).reduce((n, s) => n + s.value, 0));
  const gap = slices.length > 1 ? 2 : 0;
  const more = d.incoming.length - MAX_INCOMING;
  return (
    <Card labelledBy="paper-assets-alloc-h" className="gap-4 wide:col-span-4">
      <CardHeader>
        <Title id="paper-assets-alloc-h" help="Tỷ trọng tính trên tổng tài sản trước nợ: cổ phiếu theo giá mới nhất cộng các khoản tiền. Dư nợ Margin trừ riêng để ra tài sản ròng.">
          Danh mục tài sản
        </Title>
        <Segmented label="Cách chia danh mục" value={by} onChange={(v) => { setBy(v); setActive(null); }}
          options={[{ id: "symbol", label: "Từng mã" }, { id: "type", label: "Loại tài sản" }]} />
      </CardHeader>
      <div className={cx("flex flex-col gap-4 transition-opacity md:max-wide:grid md:max-wide:grid-cols-2 md:max-wide:gap-x-8", dim && "opacity-60")} onMouseLeave={() => setActive(null)}>
        <div className="relative mx-auto size-[196px] flex-none">
          <svg viewBox="0 0 196 196" className="size-full -rotate-90 overflow-visible" role="img"
            aria-label={`Danh mục tài sản: ${slices.map((s) => `${s.label} ${fmtWeight(s.pct)}`).join(", ")}`}>
            {total === 0 && <circle cx="98" cy="98" r={R} fill="none" strokeWidth="24" className="stroke-raised" />}
            {slices.map((s, i) => {
              const len = Math.max(1, (s.value / total) * C - gap);
              return (
                <circle key={s.key} cx="98" cy="98" r={R} fill="none" strokeWidth={active === s.key ? 30 : 24}
                  strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-(starts[i] / total) * C}
                  className={cx(s.cls.stroke, "cursor-pointer transition-[stroke-width,opacity] duration-150", hit && hit !== s && "opacity-35")}
                  onMouseEnter={() => setActive(s.key)} onClick={() => setActive(s.key)} />
              );
            })}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center text-[13px] text-muted">
            <span className="max-w-32">{hit ? hit.label : "Tài sản ròng"}</span>
            <span className="text-xl leading-snug font-semibold text-fg tabular-nums">{hit ? fmtWeight(hit.pct) : fmtCompactVnd(a.nav)}</span>
            <span className="tabular-nums">{hit ? fmtMoney(hit.value) : a.holdings.length ? `${fmtInt(a.holdings.length)} mã đang giữ` : "Toàn bộ là tiền"}</span>
          </div>
        </div>
        {/* Chiều cao giữ nguyên khi đổi cách chia để thẻ không co giãn */}
        <ul className="m-0 flex list-none flex-col justify-around p-0 text-sm sm:min-h-[212px]">
          {slices.map((s) => (
            <li key={s.key} onMouseEnter={() => setActive(s.key)} onClick={() => setActive(s.key)}
              className={cx("-mx-1.5 grid grid-cols-[10px_minmax(0,1fr)_auto_3.5rem] items-center gap-2.5 rounded px-1.5 py-1 transition-[background-color,opacity] duration-150",
                active === s.key && "bg-raised", hit && hit !== s && "opacity-50")}>
              <span aria-hidden="true" className={cx("size-2.5 rounded-sm", s.cls.bg)} />
              <span className="text-fg-2">{s.label}</span>
              <span className="font-mono text-fg tabular-nums">{fmtMoney(s.value)}</span>
              <span className="text-right font-mono text-xs text-muted tabular-nums">{fmtWeight(s.pct)}</span>
            </li>
          ))}
        </ul>
        <dl className="m-0 flex flex-col gap-1.5 border-t border-line pt-3 text-sm">
          <Row label="Ba mã lớn nhất chiếm" value={fmtWeight(a.top3_pct)} />
          <Row label="Dư nợ Margin" value={fmtMoney(a.debt ? -a.debt : 0)} tone={a.debt > 0 ? "text-neg" : "text-muted"} />
        </dl>
        {a.holdings.length > 0 && (
          <a href={withPaperAccount(PAPER_PORTFOLIO_HREF, account)} onClick={(e) => onPaperTabClick(e, PAPER_PORTFOLIO_HREF)}
            className="inline-flex min-h-10 items-center justify-center rounded-lg border border-line-strong px-3 text-[13px] font-semibold text-fg no-underline transition-colors hover:border-muted focus-visible:outline-2 focus-visible:outline-pos">
            Xem từng mã ở Danh mục
          </a>
        )}
        <div className="flex flex-col gap-2 border-t border-line pt-3 text-sm">
          <h3 className="m-0 text-sm font-semibold text-fg">Sắp về tài khoản</h3>
          {d.incoming.length === 0 ? (
            <p className="m-0 text-[13px] text-muted">Không có tiền hay cổ phiếu nào đang chờ về.</p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {d.incoming.slice(0, MAX_INCOMING).map((r) => (
                <li key={r.at + r.symbol + r.side} className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block text-fg-2 tabular-nums">{fmtWeekdayDate(r.at.slice(0, 10))}, {fmtHourMinute(r.at)}</span>
                    <span className="block text-[13px] text-muted tabular-nums">{r.side === "sell" ? `Tiền bán ${fmtInt(r.quantity)} ${r.symbol}` : `Cổ phiếu mua ${r.symbol}`}</span>
                  </span>
                  <span className="flex-none font-mono text-fg tabular-nums">{r.cash != null ? fmtMoney(r.cash, true) : `+${fmtInt(r.quantity)} CP`}</span>
                </li>
              ))}
              {more > 0 && <li className="text-[13px] text-muted tabular-nums">và {fmtInt(more)} khoản khác, xem ở tab Lịch sử</li>}
            </ul>
          )}
        </div>
      </div>
    </Card>
  );
}

function Row({ label, value, tone = "text-fg" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className={cx("m-0 font-mono tabular-nums", tone)}>{value}</dd>
    </div>
  );
}
