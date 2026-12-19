// Phần đầu trang giới thiệu (quy tắc 5 giây): Paper2Pro là gì, giúp gì, nút chính. Server Component; ảnh ghép bên phải là client.
import Link from "next/link";
import { ArrowRight, Award, BellRing, Database } from "lucide-react";
import { HeroPreview } from "./HeroPreview";
import type { LandingCtas } from "./landingData";
import { FOCUS, BTN_MAIN, WRAP } from "./parts";

const TRUST: [typeof Database, string][] = [
  [Database, "Dữ liệu khớp theo thị trường thật"],
  [BellRing, "Tích hợp cảnh báo Telegram"],
  [Award, "Lộ trình 3 cấp độ"],
];

/** Lưới mờ nền phần đầu, tắt dần ra mép. */
const GRID_BG = "bg-[linear-gradient(to_right,var(--color-grid)_1px,transparent_1px),linear-gradient(to_bottom,var(--color-grid)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_at_60%_20%,black,transparent_70%)]";

export function HeroSection({ cta, capital }: { cta: LandingCtas; capital: number | null }) {
  const benefits = (
    <ul className="mt-8 flex flex-wrap gap-x-5 gap-y-3 border-t border-line pt-6 text-sm font-medium text-fg-2">
      {TRUST.map(([Icon, label]) => (
        <li key={label} className="flex items-center gap-2"><Icon className="size-4 text-path-4" aria-hidden="true" />{label}</li>
      ))}
    </ul>
  );
  return (
    <section aria-labelledby="hero-title" className="p2p-hero relative overflow-x-clip bg-bg pt-12 pb-20 lg:pt-14 lg:pb-16">
      <div aria-hidden="true" className={`pointer-events-none absolute inset-0 ${GRID_BG}`} />
      <div className={`${WRAP} relative grid items-center gap-12 lg:grid-cols-[1.05fr_1fr] lg:gap-10 xl:gap-16`}>
        <div className="p2p-copy">
          <p className="p2p-tag inline-flex items-center gap-3 py-1.5 text-[13px] font-semibold text-fg-2">
            <span className="size-2 rounded-full bg-brand" aria-hidden="true" />
            Nền tảng thực hành chứng khoán Việt Nam · Dữ liệu thị trường thực
          </p>
          <h1 id="hero-title" className="mt-6 text-[clamp(34px,4.8vw,58px)] leading-[1.1] font-bold tracking-[-0.025em] text-balance">
            Từ F0 đến <br />nhà đầu tư <span className="text-brand sm:block">bản lĩnh</span><span className="sr-only"> — </span>
            <span className="p2p-sub block">Học thật, luyện vốn ảo, làm chủ danh mục.</span>
          </h1>
          <div className="p2p-actions mt-7 flex flex-col gap-3 sm:flex-row sm:items-start">
            <div className="flex flex-col">
              <Link href={cta.main.href} className={BTN_MAIN}>{cta.main.label}<ArrowRight className="size-4.5" aria-hidden="true" /></Link>
              <span className="mt-2 text-center text-[13px] text-muted sm:text-left">{cta.micro}</span>
            </div>
            <a href="#lo-trinh" className={`inline-flex min-h-12 items-center justify-center text-fg-2 hover:text-path-4 ${FOCUS}`}>Xem lộ trình từ A–Z</a>
          </div>
          <div className="hidden sm:block">{benefits}</div>
          <details className="p2p-about mt-5 text-sm leading-relaxed text-muted">
            <summary className={`cursor-pointer font-medium text-fg-2 hover:text-path-4 ${FOCUS}`}>Paper2Pro hoạt động thế nào?</summary>
            <p className="mt-2 max-w-[54ch]">
            Hệ sinh thái khép kín giúp bạn nắm vững nền tảng, thực chiến giao dịch theo bảng giá HOSE, HNX, UPCOM bằng vốn ảo
            không rủi ro, và quản trị danh mục bài bản trước khi xuống tiền thật.
            </p>
            <div className="sm:hidden">{benefits}</div>
          </details>
        </div>
        <HeroPreview capital={capital} />
      </div>
    </section>
  );
}
