"use client";

// Lịch lễ trao giải và công bố bảng xếp hạng ở hộp thoại giải đấu của trang quản trị (#86 bước 7c,
// docs/contests.md#lịch-lễ). Đặt, đổi, hủy lịch và công bố bảng đều cần bấm xác nhận rồi gửi `{confirm: true}`.
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { ApiError, cancelCeremony, revealContestBoard, scheduleCeremony } from "@/lib/api";
import { fmtDate, fmtDateTime, fmtInt, fmtWhen } from "@/lib/format";
import type { AdminContestReview, CeremonyPalette } from "@/lib/types";

const errText = (err: unknown) => (err instanceof ApiError ? err.message : "Có lỗi, thử lại sau.");
const input = "h-11 rounded-lg border border-line-strong bg-sunken px-3 outline-none focus:border-pos";

type Pending = "schedule" | "cancel" | "reveal";

export function CeremonyAdmin({ data, onData }: { data: AdminContestReview; onData: (d: AdminContestReview) => void }) {
  const cer = data.ceremony;
  const editable = cer == null || cer.status === "scheduled" || cer.status === "canceled";
  const [startsAt, setStartsAt] = useState(cer && cer.status !== "canceled" ? cer.starts_at.slice(0, 16) : "");
  const [palette, setPalette] = useState<CeremonyPalette>(cer?.palette ?? "tim-hong");
  const [title, setTitle] = useState(cer?.title ?? "ĐÊM VINH DANH");
  const [subtitle, setSubtitle] = useState(cer?.subtitle ?? data.name);
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const ended = data.status === "review" || data.status === "awarded";

  async function run() {
    if (!pending) return;
    setBusy(true);
    setError(null);
    try {
      if (pending === "schedule") {
        onData(await scheduleCeremony(data.code, { starts_at: startsAt, palette, title, subtitle }));
        setNotice("Đã lưu lịch lễ.");
      } else if (pending === "cancel") {
        onData(await cancelCeremony(data.code));
        setNotice("Đã hủy lễ.");
      } else {
        onData(await revealContestBoard(data.code));
        setNotice("Đã công bố bảng xếp hạng.");
      }
      setPending(null);
    } catch (err) {
      setError(errText(err));
      setPending(null);
    } finally {
      setBusy(false);
    }
  }

  const confirmText = pending === "schedule"
    ? `${cer && cer.status === "scheduled" ? "Đổi" : "Đặt"} lễ lúc ${fmtWhen(`${startsAt}:00+07:00`)}. Người bấm Nhắc tôi và người thắng nhận lời nhắc qua email, Telegram 60 phút trước giờ lễ${cer?.status === "scheduled" ? " (đổi giờ thì nhắc lại theo giờ mới)" : ""}.`
    : pending === "cancel"
      ? "Hủy lễ. Lời nhắc không gửi nữa; bảng xếp hạng vẫn đóng băng tới khi công bố."
      : pending === "reveal"
        ? `Công bố bảng xếp hạng chung cuộc cho mọi người${cer && (cer.status === "scheduled" || cer.status === "live") ? " ngay bây giờ, trước khi lễ diễn ra" : ""}. Không đóng băng lại được.`
        : null;

  return (
    <section aria-labelledby={`cer-${data.code}`} className="flex flex-col gap-3 border-t border-line pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`cer-${data.code}`} className="m-0 text-base font-semibold">Lễ trao giải</h3>
        {cer && <span className="text-xs text-muted">{cer.status_label} · {fmtWhen(cer.starts_at)} · sẽ nhắc {fmtInt(cer.rsvp_count)} người, đã nhắc {fmtInt(cer.reminded)}</span>}
      </div>
      <p className="m-0 text-muted">
        {data.board_revealed_at
          ? `Bảng xếp hạng đã công bố lúc ${fmtDateTime(data.board_revealed_at)}.`
          : data.frozen
            ? `Bảng xếp hạng đang đóng băng từ phiên ${fmtDate(data.frozen.from_day)}${data.frozen.as_of ? `, công khai dừng ở phiên ${fmtDate(data.frozen.as_of)}` : ""}. Hết lễ thì tự công bố; không tổ chức lễ thì bấm Công bố bảng.`
            : "Bảng xếp hạng chưa vào khoảng đóng băng."}
      </p>
      {!ended ? (
        <p className="m-0 text-muted">Đặt lịch lễ sau khi giải kết thúc.</p>
      ) : editable ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Giờ lễ (giờ Việt Nam, lễ dài 60 phút)</span>
            <input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className={input} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Bảng màu hội trường</span>
            <select value={palette} onChange={(e) => setPalette(e.target.value as CeremonyPalette)} className={input}>
              {data.palettes.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Chữ chính trên màn LED</span>
            <input value={title} maxLength={30} onChange={(e) => setTitle(e.target.value)} className={input} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Dòng phụ</span>
            <input value={subtitle} maxLength={80} onChange={(e) => setSubtitle(e.target.value)} className={input} />
          </label>
        </div>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        {cer?.status === "scheduled" && <Button variant="ghost" disabled={busy} onClick={() => setPending("cancel")}>Hủy lễ</Button>}
        {ended && !data.board_revealed_at && <Button variant="ghost" disabled={busy} onClick={() => setPending("reveal")}>Công bố bảng</Button>}
        {ended && editable && (
          <Button disabled={busy || startsAt.length < 16 || !title.trim()} onClick={() => { setNotice(null); setError(null); setPending("schedule"); }}>
            {cer && cer.status === "scheduled" ? "Lưu lịch mới" : "Đặt lịch lễ"}
          </Button>
        )}
      </div>
      {confirmText && (
        <div role="alertdialog" aria-label="Xác nhận lịch lễ" className="flex flex-col gap-2.5 rounded-lg border border-event-dim bg-event-soft p-3">
          <p className="m-0">{confirmText}</p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" disabled={busy} onClick={() => setPending(null)}>Quay lại</Button>
            <Button disabled={busy} onClick={() => void run()}>{busy ? "Đang lưu…" : "Xác nhận"}</Button>
          </div>
        </div>
      )}
      {notice && <p role="status" className={cx("m-0 font-semibold text-pos")}>{notice}</p>}
      {error && <p role="alert" className="m-0 text-neg">{error}</p>}
    </section>
  );
}
