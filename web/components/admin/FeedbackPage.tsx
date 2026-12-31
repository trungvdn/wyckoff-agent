"use client";

import { useState } from "react";
import { cx } from "@/components/ui/Card";
import { openFeedback } from "@/lib/admin";
import { setFeedbackStatus } from "@/lib/api";
import { fmtDateTime, fmtInt } from "@/lib/format";
import type { AdminFeedback, FeedbackStatus } from "@/lib/types";
import { useAdmin } from "./AdminShell";
import { feedbackLabel } from "./labels";
import { Btn, Chips, Dot, Empty, errText, KeyValue, Panel } from "./ui";

const ACTIONS: { status: FeedbackStatus; label: string }[] = [
  { status: "ack", label: "Đã nhận" },
  { status: "fixed", label: "Đã sửa" },
  { status: "wontfix", label: "Không sửa" },
  { status: "new", label: "Mở lại" },
];

function Detail({ f }: { f: AdminFeedback }) {
  const { data, now, say, refresh } = useAdmin();
  const [busy, setBusy] = useState(false);
  const st = feedbackLabel(f, data.feedback.sla_hours, now);

  async function change(status: FeedbackStatus, label: string) {
    setBusy(true);
    try {
      await setFeedbackStatus(f.id, status);
      say(`Góp ý #${f.id}: ${label}.`);
      refresh();
    } catch (err) {
      say(errText(err), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <article id="gop-y-chi-tiet" aria-label={`Góp ý #${f.id}`} className="flex min-w-0 flex-col gap-[18px] border-t border-line px-7 py-6 max-[820px]:px-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="m-0 text-[17px] font-semibold">{f.category_label} #{f.id}</h2>
        <Dot tone={st.tone}>{st.label}</Dot>
      </div>
      <p className="m-0 max-w-[62ch] text-base leading-[1.65] whitespace-pre-wrap wrap-anywhere">{f.message}</p>
      <dl className="m-0 max-w-[560px]">
        <KeyValue k="Gửi lúc">{fmtDateTime(f.created_at)}</KeyValue>
        <KeyValue k="Người gửi">{f.trial ? "Chơi thử" : f.user ?? "—"}</KeyValue>
        <KeyValue k="Trang">{f.page ?? "—"}</KeyValue>
        <KeyValue k="Điểm">{f.rating != null ? `${fmtInt(f.rating)}/5` : "Không chấm"}</KeyValue>
        <KeyValue k="Liên hệ">{f.contact ?? "Không để lại"}</KeyValue>
        {f.answered_at && <KeyValue k="Phản hồi lúc">{fmtDateTime(f.answered_at)}</KeyValue>}
      </dl>
      <div className="flex flex-wrap gap-2">
        {ACTIONS.filter((a) => a.status !== f.status && (a.status !== "ack" || f.status === "new")).map((a) => (
          <Btn key={a.status} kind={a.status === "ack" ? "primary" : "ghost"} disabled={busy} onClick={() => void change(a.status, a.label)}>{a.label}</Btn>
        ))}
      </div>
    </article>
  );
}

export function FeedbackPage() {
  const { data, now, feedbackId, setFeedbackId } = useAdmin();
  const [filter, setFilter] = useState<"open" | "all">("open");
  const { items, waiting, sla_hours } = data.feedback;
  const shown = filter === "open" ? openFeedback(items) : items;
  const current = shown.find((f) => f.id === feedbackId) ?? shown[0];

  function pick(id: number) {
    setFeedbackId(id);
    // Màn hẹp: nội dung nằm dưới danh sách nên đưa vào tầm nhìn
    if (matchMedia("(max-width: 820px)").matches) requestAnimationFrame(() => document.getElementById("gop-y-chi-tiet")?.scrollIntoView({ block: "start" }));
  }

  return (
    <Panel label="Góp ý">
      <div className="flex flex-wrap items-center gap-3 px-5 pt-4 pb-3 max-[820px]:px-4">
        <Chips
          label="Lọc góp ý" value={filter} onChange={setFilter}
          options={[{ id: "open", label: "Chưa phản hồi", count: fmtInt(waiting) }, { id: "all", label: "Tất cả gần đây", count: fmtInt(items.length) }]}
        />
        <span className="ml-auto text-[13px] text-muted">Hạn phản hồi {fmtInt(sla_hours)} giờ</span>
      </div>
      {!current ? (
        <Empty>{items.length === 0 ? "Chưa có góp ý nào. Người dùng gửi từ nút robot Pip ở góc dưới bên phải của ứng dụng." : "Không còn góp ý nào chờ phản hồi."}</Empty>
      ) : (
        <div className="grid min-h-[560px] grid-cols-[minmax(280px,400px)_minmax(0,1fr)] max-[820px]:min-h-0 max-[820px]:grid-cols-1">
          <ul className="m-0 max-h-[760px] list-none overflow-y-auto border-r border-line p-0 max-[820px]:max-h-[420px] max-[820px]:border-r-0">
            {shown.map((f) => {
              const st = feedbackLabel(f, sla_hours, now);
              const on = f.id === current.id;
              return (
                <li key={f.id}>
                  <button
                    type="button" aria-pressed={on} onClick={() => pick(f.id)}
                    className={cx("block w-full cursor-pointer border-t border-line px-5 py-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-attn max-[820px]:px-4", on ? "bg-attn-soft" : "hover:bg-grid")}
                  >
                    <span className="flex justify-between gap-2"><Dot tone={st.tone}>{st.label}</Dot><span className="text-xs text-muted">#{f.id}</span></span>
                    <span className="my-1 line-clamp-2 wrap-anywhere">{f.message}</span>
                    <span className="text-xs text-muted">{f.category_label}, {fmtDateTime(f.created_at)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <Detail key={current.id} f={current} />
        </div>
      )}
    </Panel>
  );
}
