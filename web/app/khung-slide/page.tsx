import type { Metadata } from "next";
import { SlideFrame } from "@/components/course/SlideFrame";

export const metadata: Metadata = { title: "Khung slide", robots: { index: false } };

/** Khung một slide 16:9 để scripts/build_video.py chụp ảnh (#37). Không gọi API: script đẩy slide vào bằng JavaScript. */
export default function SlideFramePage() {
  return <SlideFrame />;
}
