"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { buildQueue, type QueueItem } from "@/lib/admin";
import { fmtDateTime, fmtInt, fmtSignedPctInt, fmtUsd, fmtVnd } from "@/lib/format";
import { ADMIN_AGENT_HREF, ADMIN_CONTESTS_HREF, ADMIN_FEEDBACK_HREF, ADMIN_LOG_HREF, ADMIN_REVENUE_HREF, ADMIN_USERS_HREF } from "@/lib/market";
import { useAdmin } from "./AdminShell";
import { costChart, planEndChart, revenueChart, signupChart } from "./charts";
import { feedbackLabel, logText } from "./labels";
import { useDecideInvite } from "./useDecideInvite";
import { BarChart, Btn, Dot, Empty, LINK, Panel, PickStrip } from "./ui";

type Metric = "accounts" | "plans" | "revenue" | "cost";
const QUEUE_SHOWN = 5;
const LOG_SHOWN = 5;

function QueueRow({ q }: { q: QueueItem }) {
  const { data, now, setFeedbackId } = useAdmin();
  const router = useRouter();
  const decide = useDecideInvite();
  const row = q.kind === "feedback"
    ? { title: q.item.message, status: feedbackLabel(q.item, data.feedback.sla_hours, now), meta: `${q.item.category_label} #${q.item.id}`,
        action: "Xem góp ý", name: `Xem góp ý #${q.item.id}`, run: () => { setFeedbackId(q.item.id); router.push(ADMIN_FEEDBACK_HREF); } }
    : q.kind === "contest"
      ? { title: `${q.item.name} đã kết thúc`, status: { label: "Chờ duyệt", tone: "wait" as const },
          meta: q.item.closed ? `${fmtInt(q.item.winners - q.item.granted)} người thắng chưa nhận gói` : "Chưa ghi người thắng",
          action: "Duyệt giải", name: `Duyệt ${q.item.name}`, run: () => router.push(ADMIN_CONTESTS_HREF) }
      : { title: q.item.email, status: { label: "Xin mã mời", tone: "wait" as const }, meta: `Lúc ${fmtDateTime(q.item.requested)}`,
          action: "Duyệt", name: `Duyệt mã mời cho ${q.item.email}`, run: () => decide(q.item, true) };
  return (
    <li className="flex items-center gap-3.5 border-t border-line px-5 py-3 max-[820px]:px-4">
      <div className="min-w-0 flex-1">
        <p className="m-0 truncate font-medium" title={row.title}>{row.title}</p>
        <p className="m-0 flex flex-wrap gap-x-2 text-[13px] text-muted"><Dot tone={row.status.tone}>{row.status.label}</Dot>{row.meta}</p>
      </div>
      <Btn kind={q.kind === "invite" ? "primary" : "ghost"} aria-label={row.name} onClick={row.run}>{row.action}</Btn>
    </li>
  );
}

export function OverviewPage() {
  const { data, contests, setFilter } = useAdmin();
  const [metric, setMetric] = useState<Metric>("accounts");
  const o = data.overview;
  const queue = buildQueue(data.feedback.items, contests ?? [], data.invite_requests);
  const change = o.revenue_last_month > 0 ? (o.revenue_month / o.revenue_last_month - 1) * 100 : null;
  const charts = {
    accounts: { title: "Tài khoản mới theo ngày", note: "30 ngày gần nhất", href: ADMIN_USERS_HREF, build: signupChart },
    plans: { title: "Gói sẽ hết hạn theo ngày", note: "30 ngày tới", href: ADMIN_USERS_HREF, build: planEndChart },
    revenue: { title: "Doanh thu 12 tháng", note: "Đơn đã thanh toán", href: ADMIN_REVENUE_HREF, build: revenueChart },
    cost: { title: "Chi phí Agent theo ngày", note: "30 ngày gần nhất", href: ADMIN_AGENT_HREF, build: costChart },
  };
  const c = charts[metric];

  return (
    <>
      <section aria-label="Chỉ số chính" className="overflow-hidden rounded-xl border border-line bg-surface">
        <PickStrip
          value={metric} onChange={setMetric}
          items={[
            { id: "accounts", label: "Tài khoản", value: fmtInt(o.accounts), sub: `${fmtInt(o.active)} đang dùng, ${fmtInt(o.locked)} bị khóa` },
            { id: "plans", label: "Gói còn hạn", value: fmtInt(o.with_plan), sub: `${fmtInt(o.expiring)} sắp hết hạn (còn ≤ ${fmtInt(o.expiring_days)} ngày)` },
            { id: "revenue", label: "Doanh thu tháng này", value: fmtVnd(o.revenue_month),
              sub: data.gateway === "sandbox" ? `Thử ${fmtVnd(o.sandbox_month)}` : change == null ? `Tháng trước ${fmtVnd(o.revenue_last_month)}` : `${fmtSignedPctInt(change)} so với tháng trước` },
            { id: "cost", label: "Chi phí Agent tháng này", value: fmtUsd(o.llm_cost_month_usd), sub: `Hôm nay ${fmtUsd(o.llm_cost_today_usd)}` },
          ]}
        />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-5 pt-4 pb-3 max-[820px]:px-4">
          <h2 className="m-0 mr-auto text-[15px] font-semibold">{c.title}</h2>
          <span className="text-[13px] text-muted">{c.note}</span>
          <Link href={c.href} className={LINK} onClick={() => { if (metric === "plans") setFilter("expiring"); }}>Xem chi tiết</Link>
        </div>
        <BarChart {...c.build(data)} />
      </section>

      <div className="grid grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] items-start gap-4 max-[1100px]:grid-cols-1">
        <Panel title="Cần xử lý" note={queue.length > QUEUE_SHOWN ? `${fmtInt(QUEUE_SHOWN)} trong ${fmtInt(queue.length)} việc, gấp nhất trước` : `${fmtInt(queue.length)} việc`}>
          {contests === null && <p role="alert" className="m-0 border-t border-line px-5 py-3 text-[13px] text-muted">Không tải được danh sách giải đấu, có thể thiếu việc chờ duyệt giải.</p>}
          {queue.length === 0 ? <Empty>Không còn việc nào chờ xử lý. Yêu cầu mã mời và góp ý mới sẽ hiện ở đây.</Empty> : (
            <ul className="m-0 list-none p-0">
              {queue.slice(0, QUEUE_SHOWN).map((q) => <QueueRow key={`${q.kind}-${q.kind === "contest" ? q.item.code : q.item.id}`} q={q} />)}
            </ul>
          )}
        </Panel>
        <Panel title="Thao tác gần đây" action={<Link href={ADMIN_LOG_HREF} className={LINK}>Xem nhật ký</Link>}>
          {data.log.length === 0 ? <Empty>Chưa có thao tác nào.</Empty> : (
            <ul className="m-0 list-none p-0">
              {data.log.slice(0, LOG_SHOWN).map((e) => (
                <li key={e.id} className="border-t border-line px-5 py-2.5 max-[820px]:px-4">
                  <p className="m-0 wrap-anywhere">{logText(e)}</p>
                  <p className="m-0 text-xs text-muted">{e.actor}, {fmtDateTime(e.created)}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
