// Lộ trình 3 chặng "Paper to Pro": học nền tảng, luyện vốn ảo, tự theo dõi và đầu tư thật. Server Component.
import Link from "next/link";
import { ArrowRight, BookOpen, Briefcase, FlaskConical } from "lucide-react";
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
  return (
    <section id="lo-trinh" aria-labelledby="lo-trinh-title" className="scroll-mt-20 bg-surface py-20 lg:py-28">
      <div className={WRAP}>
        <SectionHead id="lo-trinh-title" kicker="Lộ trình Paper to Pro" title="Ba chặng, đúng thứ tự, trước khi xuống tiền thật"
          lead="Bạn có thể vào thẳng chặng nào cũng được. Lộ trình chỉ là thứ tự giúp bạn đi chắc nhất." />
        <ol aria-label="Lộ trình ba chặng" className="relative grid gap-6 lg:grid-cols-3 lg:gap-8">
          {/* Đường nối tiến trình: dọc ở màn hẹp, ngang ở màn rộng */}
          <span aria-hidden="true" className="absolute top-6 bottom-6 left-[23px] w-0.5 rounded-full bg-gradient-to-b from-path-1 via-path-3 to-path-4 lg:top-[23px] lg:right-[16.5%] lg:bottom-auto lg:left-[16.5%] lg:h-0.5 lg:w-auto lg:bg-gradient-to-r" />
          {STEPS.map((s) => (
            <li key={s.n} className="relative pl-16 lg:pl-0">
              <span className={`absolute top-0 left-0 grid size-12 place-items-center rounded-2xl font-mono text-lg font-bold tabular-nums shadow-lg ring-4 ring-surface lg:relative lg:mx-auto ${s.tone}`}>{s.n}</span>
              <div className={`${CARD} flex h-full flex-col p-6 lg:mt-6`}>
                <div className="flex items-center justify-between gap-2">
                  <span className={`flex items-center gap-2 text-sm font-bold ${s.text}`}><s.icon className="size-4.5" aria-hidden="true" />{s.group}</span>
                  {s.mode && <ModeBadge mode={s.mode} />}
                </div>
                <h3 className="mt-3 text-xl font-bold">Chặng {s.n} — {s.title}</h3>
                <p className="mt-2 leading-relaxed text-muted">{s.body}</p>
                <ul className="mt-4 grid gap-2 text-[15px] text-fg-2">
                  {s.points.map((p) => (
                    <li key={p} className="flex items-center gap-2"><span className={`size-1.5 rounded-full ${s.tone.split(" ")[0]}`} aria-hidden="true" />{p}</li>
                  ))}
                </ul>
                {s.note && <p className="mt-4 rounded-lg border border-line bg-sunken px-3 py-2 text-[13px] leading-snug text-muted">{s.note}</p>}
                <Link href={s.link.href} className={`group mt-auto inline-flex min-h-11 items-center gap-1.5 self-start pt-4 font-semibold ${s.text} hover:underline ${FOCUS} rounded-md`}>
                  {s.link.label}<ArrowRight className="size-4 transition-transform duration-150 motion-safe:group-hover:translate-x-0.5" aria-hidden="true" />
                </Link>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
