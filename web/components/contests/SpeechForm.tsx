"use client";

// Lời phát biểu ở lễ trao giải (#86, docs/contests.md#phát-biểu): 3 hạng đầu viết trước giờ lễ, tối đa 200 ký tự, không
// có đường link. Admin duyệt rồi người dẫn mới đọc và màn LED mới hiện; sửa lại thì chờ duyệt lại.
import { useState } from "react";
import { errMessage } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { Card, Eyebrow, cx } from "@/components/ui/Card";
import { setCeremonySpeech } from "@/lib/api";
import { fmtDateTime, fmtInt } from "@/lib/format";
import type { CeremonySpeech } from "@/lib/types";

const STATUS: Record<string, { text: string; cls: string }> = {
  pending: { text: "Chờ người vận hành duyệt", cls: "text-event" },
  approved: { text: "Đã duyệt: người dẫn sẽ đọc trong lễ", cls: "text-pos" },
  hidden: { text: "Không được duyệt: người dẫn nói lời cảm ơn mặc định", cls: "text-neg" },
};

export function SpeechForm({ code, initial }: { code: string; initial: CeremonySpeech }) {
  const [speech, setSpeech] = useState(initial);
  const [text, setText] = useState(initial.text);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const changed = text.trim() !== speech.text;

  async function save(value: string) {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const r = await setCeremonySpeech(code, value);
      const next = r.speech ?? { ...speech, text: "", status: null, updated: null };
      setSpeech(next);
      setText(next.text);
      setSaved(true);
    } catch (err) {
      setError(errMessage(err, "Không lưu được lời phát biểu.").message);
    } finally {
      setBusy(false);
    }
  }

  const st = speech.status ? STATUS[speech.status] : null;
  return (
    <Card labelledBy="speech-h" className="gap-3">
      <Eyebrow id="speech-h">Lời phát biểu của bạn ({speech.label})</Eyebrow>
      <p className="m-0 text-sm text-muted">
        Sau khi nhận giải, bạn có phần chia sẻ cảm nhận. Viết trước giờ lễ, tối đa {fmtInt(speech.max)} ký tự, không có đường
        link; người vận hành duyệt rồi người dẫn đọc thay bạn và màn LED hiện lời của bạn.
      </p>
      <label className="flex flex-col gap-1">
        <span className="sr-only">Lời phát biểu</span>
        <textarea value={text} maxLength={speech.max} rows={3} onChange={(e) => { setText(e.target.value); setSaved(false); }}
          className="rounded-lg border border-line-strong bg-sunken px-3 py-2 text-sm outline-none focus:border-pos" />
      </label>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={cx("text-xs", st?.cls ?? "text-muted")}>
          {st ? `${st.text}${speech.updated ? ` · sửa ${fmtDateTime(speech.updated)}` : ""}` : "Chưa có lời phát biểu"}
          {" · "}{fmtInt(text.length)}/{fmtInt(speech.max)}
        </span>
        <span className="flex gap-2">
          {speech.text && <Button variant="ghost" disabled={busy} onClick={() => void save("")}>Xóa</Button>}
          <Button disabled={busy || !changed || !text.trim()} onClick={() => void save(text.trim())}>{busy ? "Đang lưu…" : "Lưu"}</Button>
        </span>
      </div>
      {saved && <p role="status" className="m-0 text-sm text-pos">Đã lưu.</p>}
      {error && <p role="alert" className="m-0 text-sm text-neg">{error}</p>}
    </Card>
  );
}
