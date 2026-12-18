// Trang giới thiệu Paper2Pro (/gioi-thieu), bản fintech 7 phần (12/12/2026): thanh điều hướng, phần đầu có ảnh ghép giao
// diện bấm được, lộ trình 3 chặng, lưới bento 6 phân hệ, khu trải nghiệm 3 tab, minh bạch và cam kết, dải kêu gọi và chân
// trang. Server Component; chỉ ảnh ghép, khu trải nghiệm và nút chuyển nền là client. Số liệu minh họa, không khuyến nghị.
import "./landing.css";
import { FeaturesBento } from "./FeaturesBento";
import { FinalCta, LandingFooter } from "./FinalCtaFooter";
import { HeroSection } from "./HeroSection";
import { InteractivePreview } from "./InteractivePreview";
import { JourneySection } from "./JourneySection";
import { LandingNav } from "./LandingNav";
import { TrustSection } from "./TrustSection";
import { landingCtas } from "./landingData";
import { TRIAL_START_HREF } from "@/lib/market";
import type { SessionInfo } from "@/lib/types";

export function Landing({ session }: { session: SessionInfo | null }) {
  const cta = landingCtas(session);
  const capital = session?.trial_capital ?? null;
  const finalCta = cta.main.href === TRIAL_START_HREF ? { href: TRIAL_START_HREF, label: "Bắt đầu chơi thử vốn ảo" } : cta.main;
  return (
    // Bỏ lề của khung nội dung ứng dụng (app/layout.tsx) để các dải màu tràn hết bề ngang
    <div className="p2p -mx-4 -mt-5 -mb-8 bg-surface text-base text-fg sm:-mx-6 sm:-mt-6">
      <LandingNav cta={cta} />
      <main>
        <HeroSection cta={cta} capital={capital} />
        <JourneySection />
        <FeaturesBento />
        <InteractivePreview capital={capital} />
        <TrustSection />
        <FinalCta cta={finalCta} micro={cta.micro} />
      </main>
      <LandingFooter />
    </div>
  );
}
