"use client";

// Hai hộp nhỏ: Ghi chú của phiên và bảng thuật ngữ. Ghi chú chỉ lưu trong trình duyệt này (lib/wyckoffPro.ts), không gửi lên
// server; hộp nói rõ điều đó.
import { useId, useState } from "react";
import { LessonLink } from "@/components/course/LessonLink";
import { cx } from "@/components/ui/Card";
import { fmtDate } from "@/lib/format";
import { ProDialog } from "./ProDialog";
import css from "./Pro.module.css";

export const SAVE_ERROR = "Trình duyệt không cho lưu. Hãy bật bộ nhớ của trang rồi thử lại.";

export function NoteDialog({ symbol, day, initial, onSave, onClose }: { symbol: string; day: string; initial: string; onSave: (text: string) => boolean; onClose: () => void }) {
  const id = useId();
  const [text, setText] = useState(initial);
  const [error, setError] = useState(false);
  return (
    <ProDialog title={`Ghi chú ${symbol} · ${fmtDate(day)}`} onClose={onClose} foot={<button type="submit" form={id} className={css.primary}>Lưu trên máy</button>}>
      <form id={id} onSubmit={(e) => { e.preventDefault(); if (onSave(text.trim())) onClose(); else setError(true); }}>
        <textarea data-autofocus value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} aria-label={`Ghi chú ${symbol}`} placeholder="Ghi lại nhận định của bạn cho phiên này" />
        <p className={cx(css.small, "mt-3 mb-0!")}>Ghi chú chỉ lưu trên trình duyệt này. Để trống rồi lưu là xóa.</p>
        {error && <p role="alert" className="mt-2 mb-0 text-[13px] text-neg">{SAVE_ERROR}</p>}
      </form>
    </ProDialog>
  );
}

const TERMS: [string, string][] = [
  ["SC · Selling Climax", "Cao trào bán: nến giảm mạnh, khối lượng rất lớn sau một nhịp giảm dài."],
  ["AR · Automatic Rally", "Nhịp hồi tự động sau cao trào bán, thường tạo biên trên của vùng giá."],
  ["ST · Secondary Test", "Giá quay lại kiểm tra vùng cao trào, thường với khối lượng nhỏ hơn."],
  ["Spring", "Giá thủng biên dưới rồi nhanh chóng quay lại vào vùng."],
  ["Test", "Lần kiểm tra lại sau Spring, khối lượng cạn cho biết phía bán yếu đi."],
  ["SOS · Sign of Strength", "Giá vượt biên trên với khối lượng lớn. LPS là nhịp lùi về ngay sau đó."],
  ["UT, UTAD · Upthrust", "Giá vượt biên trên rồi rơi trở lại vùng: phía mua không giữ được."],
  ["SOW · Sign of Weakness", "Giá phá biên dưới với khối lượng lớn. LPSY là nhịp hồi yếu ngay sau đó."],
  ["Pha A–E", "A dừng xu hướng cũ, B xây nền, C thử lần cuối, D rời khỏi vùng, E chạy xu hướng mới."],
  ["Dấu hỏi, ví dụ SC?", "Tín hiệu còn chờ xác nhận, có thể bị bác bỏ khi có thêm phiên mới."],
];

export function GlossaryDialog({ onClose }: { onClose: () => void }) {
  return (
    <ProDialog title="Đọc ký hiệu trên biểu đồ" onClose={onClose}>
      <dl className="m-0">
        {TERMS.map(([term, text]) => <div key={term} className="py-2"><dt className="font-semibold text-fg"><LessonLink group="events" label={term.split(/[ ,]/)[0]}>{term}</LessonLink></dt><dd className="m-0">{text}</dd></div>)}
      </dl>
    </ProDialog>
  );
}
