"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, Eyebrow, cx } from "@/components/ui/Card";
import { ApiError, setFeedbackStatus } from "@/lib/api";
import { fmtDateTime, fmtInt } from "@/lib/format";
import type { AdminFeedback, AdminFeedbackData, FeedbackStatus } from "@/lib/types";

const STATUS: Record<FeedbackStatus, { label: string; className: string }> = {
  new: { label: "Mới", className: "bg-event-soft text-event" },
  ack: { label: "Đã nhận", className: "bg-raised text-fg-2" },
  fixed: { label: "Đã sửa", className: "bg-pos-soft text-pos" },
  wontfix: { label: "Không sửa", className: "bg-raised text-muted" },
};

const CATEGORY_TONE: Record<AdminFeedback["category"], string> = {
  bug: "text-neg",
  idea: "text-fg-2",
  question: "text-fg-2",
};

type Filter = "open" | "all";

/** Thẻ Góp ý (beta kín): xem góp ý từ nút Cáo Mầm, đổi trạng thái; góp ý chưa phản hồi quá hạn được đánh dấu. */
export function FeedbackCard({ data, onChanged }: { data: AdminFeedbackData; onChanged: () => void }) {
  const [filter, setFilter] = useState<Filter>("open");
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const shown = filter === "open" ? data.items.filter((f) => f.status === "new") : data.items;

  async function change(item: AdminFeedback, status: FeedbackStatus) {
    setBusy(item.id);
    setError(null);
    try {
      await setFeedbackStatus(item.id, status);
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Có lỗi, thử lại sau.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card labelledBy="admin-feedback">
      <CardHeader>
        <Eyebrow id="admin-feedback">Góp ý</Eyebrow>
        <span className="text-xs text-muted">
          <span className="font-mono tabular-nums">{fmtInt(data.waiting)}</span> chưa phản hồi
          {data.overdue > 0 && (
            <>
              {" · "}
              <b className="font-semibold text-neg">
                <span className="font-mono tabular-nums">{fmtInt(data.overdue)}</span> quá {fmtInt(data.sla_hours)} giờ
              </b>
            </>
          )}
        </span>
      </CardHeader>
      <div className="flex gap-2" role="group" aria-label="Lọc góp ý">
        <Button variant={filter === "open" ? "primary" : "ghost"} aria-pressed={filter === "open"} onClick={() => setFilter("open")}>
          Chưa phản hồi
        </Button>
        <Button variant={filter === "all" ? "primary" : "ghost"} aria-pressed={filter === "all"} onClick={() => setFilter("all")}>
          Tất cả gần đây
        </Button>
      </div>
      {shown.length === 0 ? (
        <p className="m-0 py-2 text-muted">
          {data.items.length === 0 ? "Chưa có góp ý nào. Người thử gửi từ nút Cáo Mầm ở góc dưới bên phải." : "Không còn góp ý nào chờ phản hồi."}
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {shown.map((f) => (
            <li key={f.id} className={cx("rounded-lg border bg-sunken p-3", f.overdue ? "border-neg" : "border-line")}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                <span className="font-mono font-semibold tabular-nums text-fg">#{f.id}</span>
                <span className={cx("font-semibold", CATEGORY_TONE[f.category])}>{f.category_label}</span>
                {f.rating != null && <span className="font-mono tabular-nums">{f.rating}/5</span>}
                <span className="font-mono tabular-nums">{fmtDateTime(f.created_at)}</span>
                {f.overdue && <span className="font-semibold text-neg">Quá hạn</span>}
                <span className={cx("inline-flex rounded-full px-2 py-0.5 font-semibold", STATUS[f.status].className)}>
                  {STATUS[f.status].label}
                </span>
              </div>
              <p className="m-0 mt-1.5 whitespace-pre-wrap break-words">{f.message}</p>
              <p className="m-0 mt-1.5 break-words text-xs text-muted">
                {f.page ?? "—"} · {f.trial ? "Chơi thử" : f.user}
                {f.contact && <> · {f.contact}</>}
                {f.answered_at && <> · phản hồi {fmtDateTime(f.answered_at)}</>}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {f.status === "new" && (
                  <Button disabled={busy === f.id} onClick={() => void change(f, "ack")}>Đã nhận</Button>
                )}
                {f.status !== "fixed" && (
                  <Button variant="ghost" disabled={busy === f.id} onClick={() => void change(f, "fixed")}>Đã sửa</Button>
                )}
                {f.status !== "wontfix" && (
                  <Button variant="ghost" disabled={busy === f.id} onClick={() => void change(f, "wontfix")}>Không sửa</Button>
                )}
                {f.status !== "new" && (
                  <Button variant="ghost" disabled={busy === f.id} onClick={() => void change(f, "new")}>Mở lại</Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert" className="m-0 text-neg">{error}</p>}
    </Card>
  );
}
