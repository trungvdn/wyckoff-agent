"use client";

// Lịch lễ trao giải và công bố bảng xếp hạng ở hộp thoại giải đấu của trang quản trị (#86 bước 7c,
// docs/contests.md#lịch-lễ). Đặt, đổi, hủy lịch, công bố bảng, duyệt lời phát biểu của 3 hạng đầu đều cần bấm xác nhận
// rồi gửi `{confirm: true}`. Nhạc nền, nhạc lên nhận giải chọn trong các file có ở thư mục nhạc của lễ trên server.
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { ApiError, cancelCeremony, revealContestBoard, reviewCeremonySpeech, scheduleCeremony } from "@/lib/api";
import { fmtDate, fmtDateTime, fmtInt, fmtMinSec, fmtWhen } from "@/lib/format";
import type { AdminContestReview, CeremonyPalette } from "@/lib/types";

const errText = (err: unknown) => (err instanceof ApiError ? err.message : "Có lỗi, thử lại sau.");
const input = "h-11 rounded-lg border border-line-strong bg-sunken px-3 outline-none focus:border-pos";

type Pending = "schedule" | "cancel" | "reveal" | { login: string; nickname: string; status: "approved" | "hidden" };

const SPEECH_STATUS: Record<string, string> = { pending: "Chờ duyệt", approved: "Đã duyệt", hidden: "Đã ẩn" };

export function CeremonyAdmin({ data, onData }: { data: AdminContestReview; onData: (d: AdminContestReview) => void }) {
  const cer = data.ceremony;
  const editable = cer == null || cer.status === "scheduled" || cer.status === "canceled";
  const [startsAt, setStartsAt] = useState(cer && cer.status !== "canceled" ? cer.starts_at.slice(0, 16) : "");
  const [palette, setPalette] = useState<CeremonyPalette>(cer?.palette ?? "tim-hong");
  const [title, setTitle] = useState(cer?.title ?? "ĐÊM VINH DANH");
  const [subtitle, setSubtitle] = useState(cer?.subtitle ?? data.name);
  const [musicBg, setMusicBg] = useState(cer?.music.bg ?? "");
  const [musicAward, setMusicAward] = useState(cer?.music.award ?? "");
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
        onData(await scheduleCeremony(data.code, { starts_at: startsAt, palette, title, subtitle, music_bg: musicBg, music_award: musicAward }));
        setNotice("Đã lưu lịch lễ.");
      } else if (typeof pending === "object") {
        onData(await reviewCeremonySpeech(data.code, pending.login, pending.status));
        setNotice(pending.status === "approved" ? "Đã duyệt lời phát biểu." : "Đã ẩn lời phát biểu.");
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
        : pending
          ? pending.status === "approved"
            ? `Duyệt lời phát biểu của ${pending.nickname}: người dẫn đọc và màn LED hiện ở phần cảm nhận trong lễ.`
            : `Ẩn lời phát biểu của ${pending.nickname}: người dẫn nói lời cảm ơn mặc định thay.`
          : null;
  const musicOptions = (current: string) => [...new Set([...(current ? [current] : []), ...data.music_files])];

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
            <span className="text-xs text-muted">Giờ lễ (giờ Việt Nam, kịch bản dài {cer ? fmtMinSec(cer.duration_s) : "tới 10 phút"}, tối đa 10 phút)</span>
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
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Nhạc nền buổi lễ</span>
            <select value={musicBg} onChange={(e) => setMusicBg(e.target.value)} className={input}>
              <option value="">Không có nhạc nền</option>
              {musicOptions(musicBg).map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Nhạc khi lên nhận giải</span>
            <select value={musicAward} onChange={(e) => setMusicAward(e.target.value)} className={input}>
              <option value="">Tiếng kèn có sẵn</option>
              {musicOptions(musicAward).map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </label>
          <p className="m-0 text-xs text-muted sm:col-span-2">
            {data.music_files.length
              ? "Chỉ dùng file nhạc có quyền sử dụng (tự sáng tác, mua bản quyền hoặc giấy phép miễn phí)."
              : "Chưa có file nhạc trên server: chép file .mp3 có quyền sử dụng vào thư mục nhạc của lễ (docs/contests.md#âm-thanh)."}
          </p>
        </div>
      ) : null}
      {ended && data.speeches.length > 0 && (
        <div className="flex flex-col gap-2">
          <h4 className="m-0 text-sm font-semibold">Lời phát biểu của 3 hạng đầu</h4>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {data.speeches.map((s) => (
              <li key={s.login} className="flex flex-col gap-1.5 rounded-lg border border-line p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                  <span><b className="font-semibold text-fg">{s.nickname ?? s.login}</b> · {s.label ?? "—"} · {s.login}</span>
                  <span className={cx(s.status === "approved" ? "text-pos" : s.status === "hidden" ? "text-neg" : "text-event")}>
                    {SPEECH_STATUS[s.status] ?? s.status} · sửa {fmtDateTime(s.updated)}
                  </span>
                </div>
                <p className="m-0 text-sm break-words">“{s.text}”</p>
                {editable && (
                  <div className="flex justify-end gap-2">
                    {s.status !== "hidden" && <Button variant="ghost" disabled={busy} onClick={() => setPending({ login: s.login, nickname: s.nickname ?? s.login, status: "hidden" })}>Ẩn</Button>}
                    {s.status !== "approved" && <Button disabled={busy} onClick={() => setPending({ login: s.login, nickname: s.nickname ?? s.login, status: "approved" })}>Duyệt</Button>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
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
