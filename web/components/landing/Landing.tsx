// Trang giới thiệu Paper2Pro (/gioi-thieu): kể theo lộ trình "học trước, luyện kỹ, rồi mới đầu tư thật" như mockup bản 5
// người dùng duyệt 08/12/2026. Server Component; chỉ nút chuyển nền là client. Không khuyến nghị mua bán, không số liệu
// người dùng chưa kiểm chứng.
import Link from "next/link";
import type { ReactNode } from "react";
import { Paper2ProLogo } from "@/components/common/Paper2ProLogo";
import { LandingThemeToggle } from "./LandingThemeToggle";
import { FoundationVisual, GamesVisual, PracticeVisual, WyckoffVisual } from "./LandingVisuals";
import { Paper2ProMark } from "./Paper2ProMark";
import { fmtMoney } from "@/lib/format";
import {
  CERT_HREF, CONTESTS_HREF, GAMES_HREF, JOURNEY_HREF, LOGIN_HREF, PAPER_BOARD_HREF, SIGNUP_HREF,
  TRIAL_START_HREF, courseHref,
} from "@/lib/market";
import type { SessionInfo } from "@/lib/types";

const WRAP = "mx-auto w-full max-w-[1160px] px-4 sm:px-6";
const BTN = "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-6 text-[15.5px] font-semibold transition-[background-color,border-color,transform] duration-200 focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-pos motion-safe:hover:-translate-y-px";
const BTN_MAIN = `${BTN} bg-pos text-on-pos shadow-[0_10px_24px_-12px_var(--color-pos)] hover:bg-pos-hover`;
const BTN_LINE = `${BTN} border border-line-strong bg-surface text-fg hover:border-muted`;
const GRAD = "bg-gradient-to-br from-pos to-path-4 bg-clip-text text-transparent";

/** Nút chính, phụ theo phiên: đã đăng nhập thì vào ứng dụng; khách thì đăng ký (hoặc đăng nhập khi tắt đăng ký), chơi thử khi bật. */
function ctas(session: SessionInfo | null) {
  if (session?.authenticated) {
    return { main: { href: JOURNEY_HREF, label: "Tiếp tục hành trình" }, alt: { href: PAPER_BOARD_HREF, label: "Vào Đầu tư giả lập" }, header: { href: JOURNEY_HREF, label: "Vào ứng dụng", short: "Vào" } };
  }
  const signupOpen = session != null && session.signup !== "off";
  const main = signupOpen ? { href: SIGNUP_HREF, label: "Bắt đầu học miễn phí" } : { href: LOGIN_HREF, label: "Đăng nhập để bắt đầu" };
  const alt = session?.trial_enabled ? { href: TRIAL_START_HREF, label: "Chơi thử vốn ảo" } : { href: "#lo-trinh", label: "Xem lộ trình" };
  return { main, alt, header: { href: main.href, label: signupOpen ? "Bắt đầu học" : "Đăng nhập", short: signupOpen ? "Bắt đầu" : "Đăng nhập" } };
}

function Check({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`size-5 flex-none ${className}`} aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="currentColor" opacity=".15" />
      <path d="m7.5 12.5 3 3 6-6.5" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Cross() {
  return (
    <svg viewBox="0 0 24 24" className="mt-0.5 size-[18px] flex-none" aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth={2} />
      <path d="m9 9 6 6M15 9l-6 6" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
    </svg>
  );
}

const ICONS: Record<string, ReactNode> = {
  book: <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5" />,
  wave: <><path d="M3 3v18h18" /><path d="M6 14c2-5 4 3 6-1s3-6 6-8" /></>,
  pad: <><rect x="2" y="7" width="20" height="12" rx="4" /><path d="M7 11v4M5 13h4M15 12h.01M18 14h.01" /></>,
  board: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M9 4v16" /></>,
  medal: <><circle cx="12" cy="9" r="6" /><path d="m8.5 14-1.5 7 5-3 5 3-1.5-7" /></>,
  shield: <path d="M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z" />,
  tick: <path d="M20 6 9 17l-5-5" />,
  lock: <><rect x="4" y="10" width="16" height="10" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
};

function Icon({ name, className = "size-6" }: { name: keyof typeof ICONS; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

/** Lớp màu của từng chặng: Tailwind cần tên lớp đầy đủ trong mã nguồn. */
const PATH = {
  1: { text: "text-path-1", soft: "bg-path-1-soft", dot: "bg-path-1" },
  2: { text: "text-path-2", soft: "bg-path-2-soft", dot: "bg-path-2" },
  3: { text: "text-path-3", soft: "bg-path-3-soft", dot: "bg-path-3" },
  4: { text: "text-path-4", soft: "bg-path-4-soft", dot: "bg-path-4" },
} as const;
type Step = keyof typeof PATH;

const ROAD: { step: Step; icon: keyof typeof ICONS; title: string; note: string }[] = [
  { step: 1, icon: "book", title: "Học nền tảng", note: "Cổ phiếu, sàn, đặt lệnh, đọc báo cáo tài chính" },
  { step: 2, icon: "wave", title: "Phương pháp Wyckoff", note: "Đọc cung cầu qua giá và khối lượng" },
  { step: 3, icon: "pad", title: "Rèn tư duy qua trò chơi", note: "Phản xạ, kỷ luật, vĩ mô, định giá" },
  { step: 4, icon: "board", title: "Thực hành vốn ảo", note: "Đặt lệnh đúng luật sàn, quản trị rủi ro" },
];

function Road() {
  return (
    <ol aria-label="Lộ trình Paper2Pro"
      className="relative mx-auto mt-14 grid max-w-[420px] gap-0 text-left md:max-w-[1080px] md:grid-cols-5 md:gap-3 md:text-center">
      {/* Đường nối các trạm: dọc trên màn hẹp, ngang từ md */}
      <span aria-hidden="true" className="absolute top-5 bottom-5 left-[34px] w-1 rounded bg-gradient-to-b from-path-1 via-path-3 to-line-strong md:inset-x-[10%] md:top-[34px] md:bottom-auto md:h-1 md:w-auto md:bg-gradient-to-r" />
      {ROAD.map((r) => (
        <li key={r.step} className="relative grid grid-cols-[72px_1fr] items-center gap-x-4 py-2.5 md:flex md:flex-col md:items-center md:gap-2.5 md:py-0">
          <span className={`row-span-3 grid size-[72px] place-items-center rounded-[20px] border-[3px] border-current bg-surface shadow-[0_12px_24px_-14px_currentColor] ${PATH[r.step].text}`}>
            <Icon name={r.icon} className="size-[30px]" />
          </span>
          <small className="font-mono text-xs font-bold text-muted">Chặng {r.step}</small>
          <b className="text-[15.5px] leading-tight font-bold text-fg">{r.title}</b>
          <span className="text-[13.5px] text-muted md:max-w-[22ch]">{r.note}</span>
        </li>
      ))}
      <li className="relative grid grid-cols-[72px_1fr] items-center gap-x-4 py-2.5 md:flex md:flex-col md:items-center md:gap-2.5 md:py-0">
        <span className="row-span-3 grid size-[72px] place-items-center rounded-[20px] border-[3px] border-dashed border-line-strong bg-surface">
          <Paper2ProMark className="size-[34px]" />
        </span>
        <small className="font-mono text-xs font-bold text-muted">Đích đến</small>
        <b className="text-[15.5px] leading-tight font-bold text-fg">Đầu tư thật</b>
        <span className="text-[13.5px] text-muted">Khi bạn đã sẵn sàng</span>
      </li>
    </ol>
  );
}

function SectionHead({ kicker, title, accent, lead }: { kicker: string; title: string; accent: string; lead?: string }) {
  return (
    <div className="mx-auto mb-12 max-w-[680px] text-center">
      <span className="mb-2.5 inline-block text-xs font-bold tracking-[0.08em] text-pos uppercase">{kicker}</span>
      <h2 className="text-[clamp(28px,3.4vw,40px)] leading-tight font-bold tracking-[-0.015em] text-balance text-fg">
        {title} <span className={GRAD}>{accent}</span>
      </h2>
      {lead && <p className="mt-3 text-[17px] text-muted">{lead}</p>}
    </div>
  );
}

const MISTAKES = [
  { bad: "Mua theo tin đồn, theo đám đông", why: "Không biết doanh nghiệp làm ăn ra sao, không biết giá đang ở giai đoạn nào.", good: "Đọc báo cáo tài chính và trạng thái Wyckoff trước khi quyết" },
  { bad: "Không có quy tắc cắt lỗ", why: "Giữ mã thua lỗ vì hy vọng, bán mã đang lãi vì sợ mất.", good: "Tự đặt quy tắc Chốt lỗ và tập giữ kỷ luật với vốn ảo" },
  { bad: "Không hiểu luật chơi", why: "Bất ngờ vì lô 100, bước giá, trần sàn, phí, thuế và tiền về T+2.", good: "Quen hết luật sàn trên bảng giá giả lập" },
];

const CHAPTERS: { step: Step; badge: string; title: string; text: string; learn: string[]; link: { href: string; label: string }; cert?: string; visual: ReactNode }[] = [
  {
    step: 1, badge: "Học nền tảng", title: "Hiểu thị trường trước khi bước vào",
    text: "Khóa Nhập môn và Phân tích cơ bản doanh nghiệp: bài ngắn vài phút, có video và quiz sau mỗi bài.",
    learn: ["Cổ phiếu là gì, sàn HOSE, HNX, UPCoM khác nhau ra sao", "Đọc bảng giá, các loại lệnh, phí, thuế, T+2", "Đọc báo cáo kết quả kinh doanh, ROE, dòng tiền, thực hành trên số liệu thật"],
    link: { href: courseHref("nhap-mon"), label: "Vào khóa Nhập môn" }, cert: "Chứng nhận Cấp 1 · Nền Tảng Tài Chính Vững Vàng", visual: <FoundationVisual />,
  },
  {
    step: 2, badge: "Phương pháp nâng cao", title: "Đọc dấu chân dòng tiền lớn theo Wyckoff",
    text: "Khóa Wyckoff dạy bạn nhận ra tích lũy, phân phối qua giá và khối lượng. Rồi mở bất kỳ mã nào để xem engine nhận diện sự kiện thế nào.",
    learn: ["Sự kiện SC, AR, ST, Spring, SOS, LPS, UTAD, SOW", "Pha A–E và giai đoạn của một vùng giá", "Bài tập đánh dấu sự kiện, chấm theo đáp án của engine", "Hỏi Agent bằng tiếng Việt khi chưa hiểu"],
    link: { href: courseHref("wyckoff"), label: "Xem khóa Wyckoff" }, cert: "Chứng nhận Cấp 2 · Thực Hành Sóng Wyckoff", visual: <WyckoffVisual />,
  },
  {
    step: 3, badge: "Rèn tư duy", title: "Luyện phản xạ và kỷ luật qua trò chơi",
    text: "Kiến thức chỉ thành kỹ năng khi được luyện nhiều lần. Sảnh Gieo Hạt biến những tình huống khó của thị trường thành ván chơi ngắn, có điểm và bảng xếp hạng tuần.",
    learn: ["Đoán diễn biến sau Spring, SOS trên biểu đồ thật đã ẩn mã", "Soi điểm mù trong báo cáo tài chính, định giá đắt hay rẻ", "Hiểu lãi suất, vĩ mô tác động tới ngành ra sao"],
    link: { href: GAMES_HREF, label: "Vào Sảnh Gieo Hạt" }, visual: <GamesVisual />,
  },
  {
    step: 4, badge: "Thực hành", title: "Đầu tư với vốn ảo như tiền thật",
    text: "Tài khoản giả lập dùng giá thật, khớp lệnh theo nến 1 phút sau phiên, có đủ phí, thuế, T+2. Sai ở đây chỉ mất vốn ảo, còn bài học thì giữ lại.",
    learn: ["Đặt lệnh, theo dõi sổ lệnh, tài sản, lãi lỗ", "Ghi lý do vào lệnh, tự đặt quy tắc Chốt lãi, Chốt lỗ", "Thi đấu giải tháng và giải nhóm với bạn bè"],
    link: { href: CONTESTS_HREF, label: "Xem giải đấu" }, cert: "Chứng nhận Cấp 3 · Nhà Đầu Tư Sẵn Sàng Thực Chiến", visual: <PracticeVisual />,
  },
];

const CERTS = [
  { level: 1, name: "Nền Tảng Tài Chính Vững Vàng", note: "Khóa Phân tích cơ bản, thực hành trên số liệu thật", after: "Sau chặng 1", tone: "bg-path-1-soft text-path-1" },
  { level: 2, name: "Thực Hành Sóng Wyckoff", note: "Khóa Wyckoff, bài tập đánh dấu, trò chơi Wyckoff", after: "Sau chặng 2, 3", tone: "bg-path-2-soft text-path-2" },
  { level: 3, name: "Nhà Đầu Tư Sẵn Sàng Thực Chiến", note: "40 phiên giả lập, sụt giảm dưới 10%, bán đúng quy tắc Chốt lỗ", after: "Sau chặng 4", tone: "border-2 border-event bg-event-soft text-event" },
];

const FAQ = [
  ["Tôi chưa biết gì về chứng khoán, bắt đầu từ đâu?", "Từ chặng 1: khóa Nhập môn, mỗi bài vài phút. Hành trình đầu tư sẽ gợi ý việc tiếp theo sau mỗi bài."],
  ["Có bắt buộc đi đủ bốn chặng không?", "Không. Bạn có thể vào Đầu tư giả lập ngay. Lộ trình chỉ là thứ tự chúng tôi thấy hiệu quả nhất."],
  ["Đầu tư giả lập có dùng tiền thật không?", "Không. Bạn dùng vốn ảo; lệnh khớp theo nến phút thật sau phiên, có phí, thuế và T+2."],
  ["Có chứng nhận Cấp 3 là chắc thắng khi đầu tư thật?", "Không. Chứng nhận cho biết bạn đã học và giữ được kỷ luật trên tài khoản giả lập. Thị trường thật luôn có rủi ro; quyết định và trách nhiệm là của bạn."],
];

export function Landing({ session }: { session: SessionInfo | null }) {
  const cta = ctas(session);
  const capital = session?.trial_capital ?? null;
  return (
    <div className="-mx-4 -mt-5 -mb-8 bg-surface text-fg sm:-mx-6 sm:-mt-6">
      <header className="sticky top-0 z-40 border-b border-line bg-surface/85 backdrop-blur-md">
        <div className={`${WRAP} flex h-[68px] items-center gap-3 sm:gap-6`}>
          <Link href="#" aria-label="Paper2Pro, về đầu trang" className="flex min-h-11 items-center rounded-md focus-visible:outline-2 focus-visible:outline-pos">
            <Paper2ProLogo />
          </Link>
          <nav aria-label="Mục trên trang" className="mx-auto hidden gap-8 text-[15px] font-medium text-muted lg:flex">
            {[["#vi-sao", "Vì sao học trước"], ["#lo-trinh", "Lộ trình"], ["#san-sang", "Khi nào sẵn sàng"], ["#hoi-dap", "Hỏi đáp"]].map(([href, label]) => (
              <a key={href} href={href} className="py-3 transition-colors hover:text-fg">{label}</a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1 sm:gap-1.5 lg:ml-0">
            <LandingThemeToggle authenticated={!!session?.authenticated} />
            {!session?.authenticated && (
              <Link href={LOGIN_HREF} className="hidden min-h-11 items-center px-3.5 text-[15px] font-semibold text-muted hover:text-fg sm:inline-flex">Đăng nhập</Link>
            )}
            <Link href={cta.header.href} className={`${BTN_MAIN} min-h-11 px-3 whitespace-nowrap sm:px-[18px]`}><span className="sm:hidden">{cta.header.short}</span><span className="hidden sm:inline">{cta.header.label}</span>
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden bg-gradient-to-b from-bg to-surface pt-16 pb-22 text-center">
          <div aria-hidden="true" className="pointer-events-none absolute -top-64 left-1/2 h-[540px] w-[960px] -translate-x-1/2 rounded-full bg-pos/10 blur-3xl" />
          <div className={`${WRAP} relative`}>
            <span className="inline-flex rounded-full bg-pos-soft px-3.5 py-1.5 text-[13.5px] font-bold text-path-4">Học trước · Luyện kỹ · Rồi mới đầu tư thật</span>
            <h1 className="mx-auto mt-5 mb-5 max-w-[17ch] text-[clamp(36px,5.2vw,62px)] leading-[1.15] font-bold tracking-[-0.015em] text-balance">
              Đừng bỏ vốn thật trước khi <span className={GRAD}>có kiến thức</span>
            </h1>
            <p className="mx-auto max-w-[60ch] text-lg text-muted">
              Paper2Pro đưa bạn đi từ những bài cơ bản nhất tới phương pháp Wyckoff, rèn tư duy qua trò chơi và thực hành với vốn ảo,
              để khi bước vào thị trường thật bạn đã biết mình đang làm gì.
            </p>
            <div className="mt-8 mb-3.5 flex flex-wrap justify-center gap-3">
              <Link href={cta.main.href} className={BTN_MAIN}>{cta.main.label} <span aria-hidden="true">→</span></Link>
              <Link href={cta.alt.href} className={BTN_LINE}>{cta.alt.label}</Link>
            </div>
            <p className="text-[13.5px] text-faint">Miễn phí để bắt đầu · Không cần tiền thật · Không khuyến nghị mua bán</p>
            <Road />
          </div>
        </section>

        <section id="vi-sao" className="scroll-mt-20 bg-bg py-24">
          <div className={WRAP}>
            <SectionHead kicker="Vì sao học trước" title="Người mới hay mất tiền vì" accent="thiếu chuẩn bị"
              lead="Ba sai lầm thường gặp, và cách Paper2Pro giúp bạn tránh chúng trước khi chúng tốn tiền thật." />
            <ul className="grid gap-6 md:grid-cols-3">
              {MISTAKES.map((m) => (
                <li key={m.bad} className="rounded-2xl border border-line bg-surface p-7">
                  <p className="mb-3.5 flex gap-2.5 rounded-xl bg-neg-soft px-3.5 py-3 text-[15px] font-semibold text-neg"><Cross />{m.bad}</p>
                  <p className="text-[15px] text-muted">{m.why}</p>
                  <p className="mt-3.5 flex gap-2.5 rounded-xl bg-pos-soft px-3.5 py-3 text-[15px] font-semibold text-path-4"><Check />{m.good}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="lo-trinh" className="scroll-mt-20 py-24">
          <div className={WRAP}>
            <SectionHead kicker="Lộ trình" title="Bốn chặng," accent="mỗi chặng một năng lực"
              lead="Đi theo thứ tự, hoặc nhảy tới chặng bạn cần. Hành trình đầu tư ghi lại tiến độ và mở rương thưởng khi xong chặng." />
            {CHAPTERS.map((c, i) => (
              <article key={c.step} className={`grid items-center gap-7 border-line py-14 md:grid-cols-[1fr_1.05fr] md:gap-14 ${i ? "border-t" : "pt-0"}`}>
                <div className={i % 2 ? "md:order-2" : ""}>
                  <span className={`inline-flex items-center gap-2.5 rounded-full py-1.5 pr-3 pl-1.5 text-[13px] font-bold ${PATH[c.step].soft} ${PATH[c.step].text}`}>
                    <i className={`grid size-[26px] place-items-center rounded-full font-mono text-[13px] font-bold not-italic text-on-path ${PATH[c.step].dot}`}>{c.step}</i>
                    {c.badge}
                  </span>
                  <h3 className="mt-4 mb-3 text-[clamp(24px,2.6vw,32px)] leading-tight font-bold tracking-[-0.015em] text-balance">{c.title}</h3>
                  <p className="text-[17px] text-muted">{c.text}</p>
                  <ul className="my-5 grid gap-2.5">
                    {c.learn.map((l) => <li key={l} className="flex gap-2.5 text-[15.5px] text-fg-2"><Check className={`mt-0.5 ${PATH[c.step].text}`} />{l}</li>)}
                  </ul>
                  <Link href={c.link.href} className={`inline-flex min-h-11 items-center gap-1.5 font-bold hover:underline ${PATH[c.step].text}`}>
                    {c.link.label} <span aria-hidden="true">→</span>
                  </Link>
                  {c.cert && (
                    <p className="mt-4 flex items-center gap-3 rounded-xl border border-dashed border-line-strong px-3.5 py-3 text-sm text-muted">
                      <Icon name="medal" className="size-7 flex-none text-event" />
                      <span>Mốc kiểm chứng: <b className="text-fg">{c.cert}</b></span>
                    </p>
                  )}
                </div>
                <div className={i % 2 ? "md:order-1" : ""}>{c.visual}</div>
              </article>
            ))}
          </div>
        </section>

        <section id="san-sang" className="scroll-mt-20 bg-bg py-24">
          <div className={WRAP}>
            <SectionHead kicker="Đích đến" title="Biết rõ khi nào bạn" accent="sẵn sàng đầu tư thật"
              lead="Không phải cảm giác &quot;chắc ổn rồi&quot;. Ba cấp chứng nhận đo bằng việc bạn đã học, đã luyện và đã giữ kỷ luật trên tài khoản giả lập." />
            <div className="grid items-center gap-12 lg:grid-cols-[1.1fr_1fr]">
              <div className="grid gap-3">
                {CERTS.map((c) => (
                  <div key={c.level} className="grid grid-cols-[auto_1fr] items-center gap-4 rounded-2xl border border-line bg-surface px-5 py-4 sm:grid-cols-[auto_1fr_auto]">
                    <span className={`grid size-12 place-items-center rounded-[14px] font-mono text-lg font-extrabold tabular-nums ${c.tone}`}>{c.level}</span>
                    <div>
                      <b className="block text-base font-bold">{c.name}</b>
                      <span className="text-[13.5px] text-muted">{c.note}</span>
                    </div>
                    <span className="col-start-2 text-[12.5px] text-faint sm:col-start-auto sm:text-right sm:whitespace-nowrap">{c.after}</span>
                  </div>
                ))}
                <p className="text-[13.5px] text-faint">Mỗi chứng nhận có bài thi và mã xác minh công khai, ai cũng kiểm tra được.</p>
              </div>
              <div className="rounded-2xl border border-line bg-surface p-7">
                <h3 className="mb-1.5 text-[22px] font-bold">Trước khi bỏ vốn thật</h3>
                <p className="mb-4 text-[15px] text-muted">Bốn việc Paper2Pro nhắc bạn kiểm tra khi đạt Cấp 3:</p>
                <ol className="grid gap-2.5">
                  {["Chỉ dùng tiền nhàn rỗi, không vay để đầu tư", "Chia nhỏ vốn, không dồn hết vào một mã", "Đặt quy tắc cắt lỗ trước khi mua", "Chọn công ty chứng khoán là thành viên VSDC"].map((t, i) => (
                    <li key={t} className="flex gap-3 text-[15px] text-fg-2">
                      <span className="grid size-[26px] flex-none place-items-center rounded-full bg-pos-soft font-mono text-[13px] font-bold text-path-4 tabular-nums">{i + 1}</span>{t}
                    </li>
                  ))}
                </ol>
                <Link href={CERT_HREF} className={`${BTN_LINE} mt-5`}>Xem tiêu chí chứng nhận</Link>
              </div>
            </div>
          </div>
        </section>

        <section className="py-18">
          <ul className={`${WRAP} grid gap-5 md:grid-cols-3`}>
            {([
              ["shield", "Không khuyến nghị mua bán", "Chúng tôi dạy cách đọc, không chọn mã hộ bạn."],
              ["tick", "Thưởng cho kỷ luật, không cho may mắn", "Hành trình và chứng nhận không tính điểm theo lãi lỗ."],
              ["lock", "Danh mục là của riêng bạn", "Số lượng, giá vốn không gửi cho AI, không có trong tin cảnh báo."],
            ] as const).map(([icon, title, text]) => (
              <li key={title} className="flex gap-3.5 rounded-2xl border border-line bg-surface p-6">
                <span className="grid size-11 flex-none place-items-center rounded-xl bg-pos-soft text-path-4"><Icon name={icon} className="size-[22px]" /></span>
                <div><h4 className="mb-1 text-[16.5px] font-bold">{title}</h4><p className="text-[14.5px] text-muted">{text}</p></div>
              </li>
            ))}
          </ul>
        </section>

        <section id="hoi-dap" className="scroll-mt-20 bg-bg py-24">
          <div className={WRAP}>
            <SectionHead kicker="Hỏi đáp" title="Câu hỏi" accent="thường gặp" />
            <div className="mx-auto max-w-[820px]">
              {FAQ.map(([q, a]) => (
                <details key={q} className="group border-b border-line">
                  <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 rounded-md text-[17px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-pos [&::-webkit-details-marker]:hidden">
                    {q}
                    <span aria-hidden="true" className="font-mono text-2xl text-pos transition-transform duration-200 group-open:rotate-45">+</span>
                  </summary>
                  <p className="max-w-[70ch] pb-4.5 text-muted">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="py-24">
          <div className={WRAP}>
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-pos to-pos-hover px-6 py-16 text-center text-on-pos">
              <Paper2ProMark className="pointer-events-none absolute -right-16 -bottom-20 size-[280px] opacity-15 brightness-[4]" />
              <h2 className="relative text-[clamp(28px,3.4vw,40px)] font-bold tracking-[-0.015em]">Đi từ Paper tới Pro, đúng thứ tự</h2>
              <p className="relative mt-3.5 flex flex-wrap justify-center gap-x-3 gap-y-2 text-[17px] font-bold">
                {["Học", "Rèn tư duy", "Thực hành", "Đầu tư thật"].map((s, i) => (
                  <span key={s}>{i > 0 && <span aria-hidden="true" className="mr-3 opacity-60">→</span>}{s}</span>
                ))}
              </p>
              <div className="relative mt-8 mb-3.5 flex flex-wrap justify-center gap-3">
                <Link href={cta.main.href} className={`${BTN} bg-surface text-pos hover:bg-surface/90`}>{cta.main.label}</Link>
                <Link href={cta.alt.href} className={`${BTN} border border-current/50 hover:border-current`}>{cta.alt.label}</Link>
              </div>
              <small className="relative text-[13.5px] opacity-90">
                Miễn phí để bắt đầu · Không cần thẻ thanh toán
                {capital != null && <> · Vốn ảo <span className="font-mono tabular-nums">{fmtMoney(capital)}</span></>}
              </small>
            </div>
          </div>
        </section>
      </main>

      {/* Văn bản pháp lý và lời miễn trừ nằm ở thanh chân trang chung (components/layout/Footer.tsx) ngay dưới */}
      <footer className="border-t border-line bg-bg pt-16 pb-10">
        <div className={`${WRAP} grid grid-cols-2 gap-8 md:grid-cols-[1.6fr_repeat(3,1fr)]`}>
          <div className="col-span-2 md:col-span-1">
            <Paper2ProLogo />
            <p className="mt-3.5 max-w-[34ch] text-sm text-faint">Học trước, luyện kỹ, rồi mới đầu tư thật.</p>
          </div>
          {([
            ["Học", [[courseHref("nhap-mon"), "Khóa Nhập môn"], [courseHref("co-ban"), "Phân tích cơ bản"], [courseHref("wyckoff"), "Khóa Wyckoff"]]],
            ["Luyện", [[GAMES_HREF, "Trò chơi"], [PAPER_BOARD_HREF, "Đầu tư giả lập"], [CONTESTS_HREF, "Giải đấu"]]],
            ["Kiểm chứng", [[JOURNEY_HREF, "Hành trình đầu tư"], [CERT_HREF, "Chứng nhận"]]],
          ] as [string, string[][]][]).map(([title, links]) => (
            <nav key={title} aria-label={title}>
              <h4 className="mb-3.5 text-sm font-bold">{title}</h4>
              <ul className="grid text-sm text-muted">
                {links.map(([href, label]) => <li key={href}><Link href={href} className="inline-flex min-h-11 items-center hover:text-fg">{label}</Link></li>)}
              </ul>
            </nav>
          ))}
        </div>
      </footer>
    </div>
  );
}
