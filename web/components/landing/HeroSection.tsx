// Phần đầu trang giới thiệu (quy tắc 5 giây): Paper2Pro là gì, giúp gì, nút chính. Server Component; ảnh ghép bên phải là client.
import Link from "next/link";
import { ArrowRight, Award, BellRing, Database } from "lucide-react";
import { HeroPreview } from "./HeroPreview";
import type { LandingCtas } from "./landingData";
import { BTN_LINE, BTN_MAIN, WRAP } from "./parts";

const TRUST: [typeof Database, string][] = [
  [Database, "Dữ liệu khớp theo thị trường thật"],
  [BellRing, "Tích hợp cảnh báo Telegram"],
  [Award, "Lộ trình 3 cấp độ"],
];

/** Lưới mờ nền phần đầu, tắt dần ra mép. */
const GRID_BG = "bg-[linear-gradient(to_right,var(--color-grid)_1px,transparent_1px),linear-gradient(to_bottom,var(--color-grid)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_at_60%_20%,black,transparent_70%)]";

export function HeroSection({ cta, capital }: { cta: LandingCtas; capital: number | null }) {
  return (
    <section aria-labelledby="hero-title" className="relative overflow-x-clip bg-bg pt-12 pb-20 lg:pt-14 lg:pb-16">
      <div aria-hidden="true" className={`pointer-events-none absolute inset-0 ${GRID_BG}`} />
      <div className={`${WRAP} relative grid items-center gap-12 lg:grid-cols-[1.02fr_1fr] lg:gap-16`}>
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1.5 text-[13px] font-semibold text-fg-2">
            <span className="size-2 rounded-full bg-pos" aria-hidden="true" />
            Nền tảng thực hành chứng khoán Việt Nam · Dữ liệu thị trường thực
          </p>
          <h1 id="hero-title" className="mt-6 text-[clamp(34px,4.8vw,58px)] leading-[1.1] font-bold tracking-[-0.025em] text-balance">
            Từ F0 đến nhà đầu tư bản lĩnh — <span className="text-path-4">Học thật, luyện vốn ảo, làm chủ danh mục.</span>
          </h1>
          <p className="mt-6 max-w-[58ch] text-lg leading-relaxed text-pretty text-muted">
            Hệ sinh thái khép kín giúp bạn nắm vững nền tảng, thực chiến giao dịch theo bảng giá HOSE, HNX, UPCOM bằng vốn ảo
            không rủi ro, và quản trị danh mục bài bản trước khi xuống tiền thật.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-start">
            <div className="flex flex-col">
              <Link href={cta.main.href} className={BTN_MAIN}>{cta.main.label}<ArrowRight className="size-4.5" aria-hidden="true" /></Link>
              <span className="mt-2 text-center text-[13px] text-muted sm:text-left">{cta.micro}</span>
            </div>
            <a href="#lo-trinh" className={BTN_LINE}>Xem lộ trình từ A–Z</a>
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-3 border-t border-line pt-6 text-sm font-medium text-fg-2">
            {TRUST.map(([Icon, label]) => (
              <li key={label} className="flex items-center gap-2"><Icon className="size-4 text-path-4" aria-hidden="true" />{label}</li>
            ))}
          </ul>
        </div>
        <HeroPreview capital={capital} />
      </div>
    </section>
  );
}
