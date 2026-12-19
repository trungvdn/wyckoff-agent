"use client";

import { useState } from "react";
import { useSwipe } from "./useSwipe";
import { fmtInt } from "@/lib/format";
import Link from "next/link";
import { ArrowRight, Check, BookOpen, Briefcase, FlaskConical } from "lucide-react";
import { PAPER_BOARD_HREF, PORTFOLIO_HREF, courseHref } from "@/lib/market";
import { CARD, FOCUS, ModeBadge, SectionHead, WRAP } from "./parts";

const STEPS = [
  {
    n: 1, icon: BookOpen, group: "Kiến thức", title: "Học nền tảng", tone: "bg-path-1 text-on-path", text: "text-path-1",
    body: "Khóa học từ Nhập môn, Phân tích cơ bản đến Wyckoff kèm video, bài tập, quiz thực hành và chứng nhận năng lực theo từng cột mốc Hành trình đầu tư.",
    points: ["3 khóa học có video, quiz", "Bài tập trên biểu đồ thật", "3 cấp chứng nhận năng lực"],
    link: { href: courseHref("nhap-mon"), label: "Vào khóa Nhập môn" }, mode: null,
  },
  {
    n: 2, icon: FlaskConical, group: "Đầu tư giả lập & Thử thách", title: "Luyện bằng vốn ảo", tone: "bg-path-3 text-on-path", text: "text-path-3",
    body: "Thực chiến trên bảng giá thật với vốn ảo: sổ lệnh, quản lý tài sản, lịch sử khớp lệnh. Rèn tâm lý qua trò chơi kỹ năng ở Sảnh Gieo Hạt, giải đấu cá nhân và giải nhóm.",
    points: ["Phí, thuế, T+2 như thật", "Trò chơi luyện kỹ năng", "Giải đấu và giải nhóm"],
    link: { href: PAPER_BOARD_HREF, label: "Mở Bảng giá vốn ảo" }, mode: "paper" as const,
  },
  {
    n: 3, icon: Briefcase, group: "Phân tích & Danh mục", title: "Tự theo dõi & đầu tư thật", tone: "bg-path-4 text-on-path", text: "text-path-4",
    body: "Kết hợp bộ lọc cổ phiếu, BCTC, Wyckoff và AI Agent để tự ra quyết định; đặt quy tắc chốt lãi, cắt lỗ và nhận cảnh báo qua Telegram, email.",
    points: ["Lọc cổ phiếu, BCTC, Wyckoff", "Quy tắc chốt lãi / cắt lỗ", "Cảnh báo Telegram, email"],
    link: { href: PORTFOLIO_HREF, label: "Xem Danh mục" }, mode: "real" as const,
    note: "Đặt lệnh kết nối DNSE hiện đang thử nghiệm nội bộ, chỉ mở cho admin.",
  },
];

export function JourneySection() {
  const [stage, setStage] = useState(0);
  const [chosen, setChosen] = useState<string[]>([]);
  const swipe = useSwipe(stage, STEPS.length, setStage);
  const counts = STEPS.map(s => s.points.filter(point => chosen.includes(point)).length);

  return (
    <section id="lo-trinh" aria-labelledby="lo-trinh-title" className="scroll-mt-20 bg-surface py-20 lg:py-28">
      <div className={WRAP}>
        <SectionHead id="lo-trinh-title" kicker="Lộ trình Paper to Pro" title="Ba chặng, đúng thứ tự, trước khi xuống tiền thật"
          lead="Bạn có thể vào thẳng chặng nào cũng được. Lộ trình chỉ là thứ tự giúp bạn đi chắc nhất." />
        <div className="p2p-road mx-auto grid max-w-5xl gap-6">
          <ol aria-label="Lộ trình ba chặng" className="relative isolate grid grid-cols-3" style={{ "--stage": stage } as React.CSSProperties}>
            {STEPS.map((s, i) => (
              <li key={s.n}>
                <button type="button" aria-pressed={stage === i} aria-controls="stage-panel" onClick={() => setStage(i)}
                  className={`p2p-step flex w-full cursor-pointer flex-col items-center rounded-xl text-center ${FOCUS}`}>
                  <span className="p2p-node grid size-11 place-items-center rounded-full border border-line-strong bg-surface">
                    <s.icon size={20} />
                  </span>
                  <span className="mt-3 text-xs font-semibold">Chặng {fmtInt(s.n)}</span>
                  <span className="mt-1 text-xs font-semibold text-balance sm:text-lg">{s.title}</span>
                  <span className="mt-2 flex gap-1" aria-hidden="true">
                    {s.points.map(point => <span key={point} className={`h-1 w-4 rounded-full ${chosen.includes(point) ? "bg-brand" : "bg-line"}`} />)}
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <div {...swipe} id="stage-panel" className={`${CARD} p2p-stage grid p-6 lg:p-8`}>
            {STEPS.map((s, i) => (
              <div key={s.n} inert={stage !== i} className={`flex flex-col [grid-area:1/1] ${stage === i ? "p2p-enter" : "invisible"}`}>
                <div className="p2p-stage-copy">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className={`text-lg font-bold ${s.text}`}>{s.group}</h3>
                  {s.mode && <ModeBadge mode={s.mode} />}
                </div>
                <p className="mt-3 leading-relaxed text-fg-2">{s.body}</p>
                {s.note && <p className="mt-2 text-xs text-muted">{s.note}</p>}
                </div>
                <div className="p2p-interests">
                <div className="flex justify-between gap-2 text-sm font-semibold">
                  Chọn nội dung bạn quan tâm
                  <span className="font-mono text-path-4" aria-live="polite">{fmtInt(counts[i])}/{fmtInt(s.points.length)}</span>
                </div>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-line">
                  <div className="h-full bg-brand motion-safe:transition-[width]" style={{ width: `${100 * counts[i] / s.points.length}%` }} />
                </div>
                <ul className="mt-2">
                  {s.points.map(point => (
                    <li key={point}>
                      <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm hover:bg-sunken">
                        <input type="checkbox" className="peer sr-only" checked={chosen.includes(point)}
                          onChange={e => setChosen(e.target.checked ? [...chosen, point] : chosen.filter(p => p !== point))} />
                        <span className="grid size-5 shrink-0 place-items-center rounded-md border border-line-strong text-transparent peer-checked:border-brand peer-checked:bg-brand peer-checked:text-brand-on peer-focus-visible:outline-2 peer-focus-visible:outline-path-4"><Check size={14} /></span>
                        {point}
                      </label>
                    </li>
                  ))}
                </ul>
                </div>
                <Link href={s.link.href} className={`mt-auto inline-flex min-h-12 items-center gap-2 self-start pt-3 font-semibold ${s.text} ${FOCUS}`}>
                  {s.link.label}<ArrowRight size={17} />
                </Link>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
