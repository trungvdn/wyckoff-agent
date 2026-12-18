// Dải kêu gọi cuối trang (nền tối ở cả hai bộ màu) và chân trang đủ 6 nhóm tính năng, văn bản pháp lý, miễn trừ. Server Component.
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Paper2ProLogo } from "@/components/common/Paper2ProLogo";
import { LEGAL_PAGES, courseHref } from "@/lib/market";
import { FOOTER_GROUPS, type Cta } from "./landingData";
import { FOCUS, WRAP } from "./parts";

const BTN = "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-6 text-base font-semibold transition-[background-color,border-color,color] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-landing-ink-fg";

export function FinalCta({ cta, micro }: { cta: Cta; micro: string }) {
  return (
    <section aria-labelledby="cta-title" className="bg-surface py-20 lg:py-24">
      <div className={WRAP}>
        <div className="relative overflow-hidden rounded-3xl border border-line bg-landing-ink px-6 py-14 text-center text-landing-ink-fg sm:px-12 lg:py-20">
          <div aria-hidden="true" className="pointer-events-none absolute -top-32 left-1/2 h-64 w-[640px] -translate-x-1/2 rounded-full bg-brand/25 blur-3xl" />
          <h2 id="cta-title" className="relative mx-auto max-w-[24ch] text-[clamp(26px,3.6vw,42px)] leading-[1.15] font-bold tracking-[-0.02em] text-balance">
            Sẵn sàng thực hiện giao dịch đầu tiên mà không tốn một đồng học phí thị trường?
          </h2>
          <div className="relative mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link href={cta.href} className={`${BTN} bg-brand text-brand-on hover:bg-brand-light`}>{cta.label}<ArrowRight className="size-4.5" aria-hidden="true" /></Link>
            <Link href={courseHref("nhap-mon")} className={`${BTN} border border-landing-ink-muted/50 text-landing-ink-fg hover:border-landing-ink-fg hover:bg-landing-ink-fg/10`}>Khám phá khóa học nhập môn</Link>
          </div>
          <p className="relative mt-4 text-sm text-landing-ink-muted">{micro}</p>
        </div>
      </div>
    </section>
  );
}

export function LandingFooter() {
  const navigation = (
    <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 sm:gap-y-8">
      {FOOTER_GROUPS.map(g => (
        <nav key={g.title} aria-label={g.title}>
          <h3 className="mb-2 text-sm font-bold text-fg">{g.title}</h3>
          <ul className="grid">
            {g.links.map(([href, label]) => (
              <li key={href}><Link href={href} className={`inline-flex min-h-11 items-center rounded text-[15px] text-muted transition-colors duration-150 hover:text-fg sm:min-h-9 ${FOCUS}`}>{label}</Link></li>
            ))}
          </ul>
        </nav>
      ))}
    </div>
  );
  return (
    <footer className="border-t border-line bg-bg pt-16 pb-10">
      <div className={`${WRAP} grid gap-10 lg:grid-cols-[1.3fr_3fr]`}>
        <div>
          <Paper2ProLogo />
          <p className="mt-4 max-w-[36ch] text-[15px] leading-relaxed text-muted">Đồng hành cùng nhà đầu tư cổ phiếu Việt Nam: học nền tảng, luyện vốn ảo, tự theo dõi và đầu tư thật.</p>
        </div>
        <div className="hidden sm:block">{navigation}</div>
        <details className="sm:hidden">
          <summary className="cursor-pointer py-3 text-sm font-semibold text-path-4">Khám phá Paper2Pro</summary>
          {navigation}
        </details>
      </div>
      <div className={`${WRAP} mt-12 border-t border-line pt-8`}>
        <p className="max-w-[110ch] text-[13px] leading-relaxed text-muted">
          <b className="text-fg-2">Miễn trừ trách nhiệm đầu tư.</b> Paper2Pro là công cụ giáo dục và hỗ trợ phân tích, không phải công ty chứng khoán và
          không cung cấp dịch vụ tư vấn đầu tư. Nội dung, số liệu và diễn giải trên nền tảng không phải lời khuyên mua, bán hay nắm giữ bất kỳ
          chứng khoán nào. Kết quả trên tài khoản vốn ảo không bảo đảm kết quả khi đầu tư thật; đầu tư chứng khoán luôn có rủi ro mất vốn và mọi
          quyết định, trách nhiệm thuộc về nhà đầu tư.
        </p>
        <div className="mt-6 flex flex-col gap-3 text-[13px] text-muted sm:flex-row sm:items-center sm:justify-between">
          <span>© 2026 Paper2Pro. Bảo lưu mọi quyền.</span>
          <nav aria-label="Văn bản pháp lý" className="flex flex-wrap gap-x-5">
            {LEGAL_PAGES.map((p) => (
              <Link key={p.slug} href={p.href} className={`inline-flex min-h-11 items-center rounded hover:text-fg hover:underline ${FOCUS}`}>{p.label}</Link>
            ))}
          </nav>
        </div>
      </div>
    </footer>
  );
}
