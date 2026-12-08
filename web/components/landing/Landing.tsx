// Trang giới thiệu Paper2Pro (/gioi-thieu): "học trước, luyện kỹ, rồi mới đầu tư thật". Ít chữ, kể bằng hình: phần đầu
// có ảnh ghép giao diện, dải số liệu, lộ trình dạng lưới thẻ, bậc thang chứng nhận. Server Component; chỉ nút chuyển nền
// là client. Không khuyến nghị mua bán, không số liệu người dùng chưa kiểm chứng.
import Link from "next/link";
import type { ReactNode } from "react";
import { Paper2ProLogo } from "@/components/common/Paper2ProLogo";
import { LandingThemeToggle } from "./LandingThemeToggle";
import { FoundationVisual, GamesVisual, HeroVisual, PracticeVisual, WyckoffVisual } from "./LandingVisuals";
import { Paper2ProMark } from "./Paper2ProMark";
import { fmtInt, fmtMoney } from "@/lib/format";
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
/** Lưới mờ nền phần đầu trang, tắt dần ra mép. */
const GRID_BG = "bg-[linear-gradient(to_right,var(--color-grid)_1px,transparent_1px),linear-gradient(to_bottom,var(--color-grid)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_at_50%_30%,black,transparent_70%)]";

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

const ICONS: Record<string, ReactNode> = {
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
  1: { text: "text-path-1", dot: "bg-path-1", glow: "from-path-1-soft" },
  2: { text: "text-path-2", dot: "bg-path-2", glow: "from-path-2-soft" },
  3: { text: "text-path-3", dot: "bg-path-3", glow: "from-path-3-soft" },
  4: { text: "text-path-4", dot: "bg-path-4", glow: "from-path-4-soft" },
} as const;
type Step = keyof typeof PATH;

function SectionHead({ kicker, title, accent }: { kicker: string; title: string; accent: string }) {
  return (
    <div className="mx-auto mb-10 max-w-[680px] text-center">
      <span className="mb-2.5 inline-block text-xs font-bold tracking-[0.08em] text-path-4 uppercase">{kicker}</span>
      <h2 className="text-[clamp(28px,3.4vw,40px)] leading-tight font-bold tracking-[-0.015em] text-balance text-fg">
        {title} <span className={GRAD}>{accent}</span>
      </h2>
    </div>
  );
}

const STATS: [string, string][] = [
  [fmtInt(3), "khóa học từ cơ bản tới Wyckoff"],
  [fmtInt(8), "trò chơi rèn tư duy"],
  [fmtInt(3), "cấp chứng nhận năng lực"],
  [fmtMoney(0), "tiền thật phải bỏ ra"],
];

/** Bốn chặng ở lưới thẻ: ô lớn nhỏ xen kẽ, mỗi thẻ một tên, một dòng, một hình. */
const STEPS: { step: Step; title: string; note: string; link: { href: string; label: string }; span: string; visual: ReactNode }[] = [
  { step: 1, title: "Học nền tảng", note: "Bài vài phút, có video và quiz", link: { href: courseHref("nhap-mon"), label: "Khóa Nhập môn" }, span: "md:col-span-2", visual: <FoundationVisual /> },
  { step: 2, title: "Phương pháp Wyckoff", note: "Đọc cung cầu qua giá và khối lượng", link: { href: courseHref("wyckoff"), label: "Khóa Wyckoff" }, span: "md:col-span-3", visual: <WyckoffVisual /> },
  { step: 3, title: "Rèn tư duy qua trò chơi", note: "Phản xạ, kỷ luật, vĩ mô, định giá", link: { href: GAMES_HREF, label: "Sảnh Gieo Hạt" }, span: "md:col-span-3", visual: <GamesVisual /> },
  { step: 4, title: "Thực hành vốn ảo", note: "Giá thật, đủ phí, thuế, T+2", link: { href: PAPER_BOARD_HREF, label: "Đầu tư giả lập" }, span: "md:col-span-2", visual: <PracticeVisual /> },
];

const CERTS = [
  { level: 1, name: "Nền Tảng Tài Chính Vững Vàng", chip: "Sau chặng 1", tone: "bg-path-1-soft text-path-1", lift: "md:min-h-[230px]" },
  { level: 2, name: "Thực Hành Sóng Wyckoff", chip: "Sau chặng 2, 3", tone: "bg-path-2-soft text-path-2", lift: "md:min-h-[270px]" },
  { level: 3, name: "Nhà Đầu Tư Sẵn Sàng Thực Chiến", chip: "Sau chặng 4", tone: "bg-event-soft text-event", lift: "md:min-h-[310px]" },
];

const PRINCIPLES = [
  ["shield", "Không khuyến nghị mua bán"],
  ["tick", "Thưởng kỷ luật, không thưởng may mắn"],
  ["lock", "Danh mục là của riêng bạn"],
] as const;

const FAQ: [string, ReactNode][] = [
  ["Tôi chưa biết gì về chứng khoán, bắt đầu từ đâu?", "Từ chặng 1: khóa Nhập môn, mỗi bài vài phút. Hành trình đầu tư gợi ý việc tiếp theo sau mỗi bài."],
  ["Có bắt buộc đi đủ bốn chặng không?", "Không. Bạn có thể vào Đầu tư giả lập ngay. Lộ trình chỉ là thứ tự chúng tôi thấy hiệu quả nhất."],
  ["Đầu tư giả lập có dùng tiền thật không?", "Không. Bạn dùng vốn ảo; lệnh khớp theo nến phút thật sau phiên, có phí, thuế và T+2."],
  ["Trước khi bỏ vốn thật cần kiểm tra gì?", (
    <ol key="truoc-khi-dau-tu" className="grid list-decimal gap-1 pl-5">
      <li>Chỉ dùng tiền nhàn rỗi, không vay để đầu tư.</li>
      <li>Chia nhỏ vốn, không dồn hết vào một mã.</li>
      <li>Đặt quy tắc cắt lỗ trước khi mua.</li>
      <li>Chọn công ty chứng khoán là thành viên VSDC.</li>
    </ol>
  )],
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
            {[["#lo-trinh", "Lộ trình"], ["#san-sang", "Chứng nhận"], ["#hoi-dap", "Hỏi đáp"]].map(([href, label]) => (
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
        {/* Phần đầu: tiêu đề ngắn bên trái, ảnh ghép giao diện bên phải */}
        <section className="relative overflow-hidden bg-gradient-to-b from-bg to-surface pt-14 pb-16 lg:pt-20 lg:pb-24">
          <div aria-hidden="true" className={`pointer-events-none absolute inset-0 ${GRID_BG}`} />
          <div aria-hidden="true" className="pointer-events-none absolute -top-48 left-1/2 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-pos/10 blur-3xl" />
          <div className={`${WRAP} relative grid items-center gap-12 lg:grid-cols-[1.05fr_1fr]`}>
            <div className="text-center lg:text-left">
              <span className="inline-flex rounded-full bg-pos-soft px-3.5 py-1.5 text-[13.5px] font-bold text-path-4">Học trước · Luyện kỹ · Rồi mới đầu tư thật</span>
              <h1 className="mx-auto mt-5 mb-5 max-w-[15ch] text-[clamp(36px,5vw,60px)] leading-[1.12] font-bold tracking-[-0.02em] text-balance lg:mx-0">
                Đừng bỏ vốn thật trước khi <span className={GRAD}>có kiến thức</span>
              </h1>
              <p className="mx-auto max-w-[44ch] text-lg text-muted lg:mx-0">Học, chơi và đầu tư với vốn ảo trước khi bỏ tiền thật.</p>
              <div className="mt-8 flex flex-wrap justify-center gap-3 lg:justify-start">
                <Link href={cta.main.href} className={BTN_MAIN}>{cta.main.label} <span aria-hidden="true">→</span></Link>
                <Link href={cta.alt.href} className={BTN_LINE}>{cta.alt.label}</Link>
              </div>
              {!session?.authenticated && (
                <p className="mt-2 text-sm text-muted">Đã có tài khoản?{" "}
                  <Link href={LOGIN_HREF} className="inline-flex min-h-11 items-center font-semibold text-path-4 hover:underline">Đăng nhập</Link>
                </p>
              )}
              <ul className="mt-3 flex flex-wrap justify-center gap-x-5 gap-y-2 text-[13.5px] font-medium text-muted lg:justify-start">
                {["Miễn phí để bắt đầu", "Không cần tiền thật", "Không khuyến nghị mua bán"].map((t) => (
                  <li key={t} className="flex items-center gap-1.5"><Check className="size-4 text-path-4" />{t}</li>
                ))}
              </ul>
            </div>
            <HeroVisual />
          </div>
        </section>

        {/* Dải số liệu */}
        <section aria-label="Paper2Pro trong vài con số" className="border-y border-line bg-bg">
          <dl className={`${WRAP} grid grid-cols-2 md:grid-cols-4`}>
            {STATS.map(([value, label], i) => (
              <div key={label} className={`flex flex-col-reverse px-2 py-7 text-center ${i % 2 ? "border-l border-line" : ""} ${i >= 2 ? "max-md:border-t max-md:border-line" : ""} ${i === 2 ? "md:border-l md:border-line" : ""}`}>
                <dt className="mt-1 text-sm text-muted">{label}</dt>
                <dd className={`font-mono text-[clamp(28px,3.2vw,40px)] font-bold tabular-nums ${GRAD}`}>{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Lộ trình: lưới thẻ bốn chặng và đích đến */}
        <section id="lo-trinh" className="scroll-mt-20 py-24">
          <div className={WRAP}>
            <SectionHead kicker="Lộ trình" title="Bốn chặng tới" accent="đầu tư thật" />
            <ol aria-label="Lộ trình Paper2Pro" className="grid gap-5 md:grid-cols-5">
              {STEPS.map((s) => (
                <li key={s.step}
                  className={`group flex flex-col rounded-3xl border border-line bg-gradient-to-b ${PATH[s.step].glow} to-surface to-45% p-6 transition-[transform,border-color] duration-200 hover:border-line-strong motion-safe:hover:-translate-y-0.5 ${s.span}`}>
                  <div className="flex items-center gap-3">
                    <span className={`grid size-9 flex-none place-items-center rounded-xl font-mono text-sm font-bold text-on-path ${PATH[s.step].dot}`}>{s.step}</span>
                    <h3 className="text-xl leading-tight font-bold">{s.title}</h3>
                  </div>
                  <p className="mt-2 mb-5 text-[15px] text-muted">{s.note}</p>
                  <div className="flex-1">{s.visual}</div>
                  <Link href={s.link.href} className={`mt-4 inline-flex min-h-11 items-center gap-1.5 self-start text-[15px] font-bold hover:underline ${PATH[s.step].text}`}>
                    {s.link.label} <span aria-hidden="true" className="transition-transform motion-safe:group-hover:translate-x-0.5">→</span>
                  </Link>
                </li>
              ))}
              <li className="flex flex-col items-center gap-5 rounded-3xl border-2 border-dashed border-line-strong p-6 text-center sm:flex-row sm:text-left md:col-span-5">
                <span className="grid size-16 flex-none place-items-center rounded-2xl bg-pos-soft"><Paper2ProMark className="size-9" /></span>
                <div className="flex-1">
                  <small className="font-mono text-xs font-bold text-muted">Đích đến</small>
                  <h3 className="text-xl font-bold">Đầu tư thật</h3>
                  <p className="text-[15px] text-muted">Khi bạn đã sẵn sàng, với kỷ luật đã luyện.</p>
                </div>
                <Link href={CONTESTS_HREF} className={BTN_LINE}>Thử sức ở giải đấu</Link>
              </li>
            </ol>
          </div>
        </section>

        {/* Chứng nhận: bậc thang ba cấp */}
        <section id="san-sang" className="scroll-mt-20 bg-bg py-24">
          <div className={WRAP}>
            <SectionHead kicker="Chứng nhận" title="Biết rõ khi nào bạn" accent="sẵn sàng" />
            <ol aria-label="Ba cấp chứng nhận" className="mx-auto grid max-w-[960px] items-end gap-4 md:grid-cols-3">
              {CERTS.map((c) => (
                <li key={c.level}
                  className={`flex flex-col items-center justify-center rounded-3xl border bg-surface p-6 text-center ${c.level === 3 ? "border-event shadow-2xl shadow-black/25" : "border-line"} ${c.lift}`}>
                  <span className={`grid size-16 place-items-center rounded-2xl ${c.tone}`}><Icon name="medal" className="size-8" /></span>
                  <span className="mt-4 block font-mono text-xs font-bold text-muted">Cấp {fmtInt(c.level)}</span>
                  <b className="mt-1 block text-lg leading-snug text-balance">{c.name}</b>
                  <span className="mt-3 inline-block rounded-full bg-sunken px-3 py-1 text-xs font-semibold text-fg-2">{c.chip}</span>
                </li>
              ))}
            </ol>
            <div className="mt-8 text-center">
              <Link href={CERT_HREF} className={BTN_LINE}>Xem tiêu chí chứng nhận</Link>
            </div>
            <ul className="mx-auto mt-14 flex max-w-[960px] flex-wrap justify-center gap-3">
              {PRINCIPLES.map(([icon, title]) => (
                <li key={title} className="flex items-center gap-2.5 rounded-full border border-line bg-surface py-2 pr-4 pl-2 text-sm font-semibold text-fg-2">
                  <span className="grid size-8 place-items-center rounded-full bg-pos-soft text-path-4"><Icon name={icon} className="size-4" /></span>
                  {title}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="hoi-dap" className="scroll-mt-20 py-24">
          <div className={WRAP}>
            <SectionHead kicker="Hỏi đáp" title="Câu hỏi" accent="thường gặp" />
            <div className="mx-auto max-w-[820px]">
              {FAQ.map(([q, a]) => (
                <details key={q} className="group border-b border-line">
                  <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 rounded-md text-[17px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-pos [&::-webkit-details-marker]:hidden">
                    {q}
                    <span aria-hidden="true" className="font-mono text-2xl text-pos transition-transform duration-200 group-open:rotate-45">+</span>
                  </summary>
                  <div className="max-w-[70ch] pb-4.5 text-muted">{a}</div>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="pb-24">
          <div className={WRAP}>
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-pos to-pos-hover px-6 py-16 text-center text-on-pos">
              <Paper2ProMark className="pointer-events-none absolute -right-16 -bottom-20 size-[280px] opacity-15 brightness-[4]" />
              <h2 className="relative text-[clamp(28px,3.4vw,40px)] font-bold tracking-[-0.015em]">Đi từ Paper tới Pro, đúng thứ tự</h2>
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
            <p className="mt-3.5 max-w-[34ch] text-sm text-muted">Học trước, luyện kỹ, rồi mới đầu tư thật.</p>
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
