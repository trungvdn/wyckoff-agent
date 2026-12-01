// Ảnh thẻ chia sẻ (#86 bước 6) cho next/og: ảnh xem trước 1200 × 630 (Facebook, Threads, Zalo) và ảnh dọc 1080 × 1920
// (TikTok, story). Chỉ dùng phía server. Satori chỉ hỗ trợ flexbox và style nội dòng, không có lớp Tailwind.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { ApiError, getShareCard } from "@/lib/api";
import { SHARE_COLORS as C, SHARE_DISCLAIMER, shareAsOf, shareStanding } from "@/lib/share";
import { fmtPct } from "@/lib/format";
import type { ShareCard } from "@/lib/types";

const FONT_DIR = join(process.cwd(), "public", "fonts", "ibm-plex-sans");

/** IBM Plex Sans (OFL, public/fonts/ibm-plex-sans): bộ latin và bộ tiếng Việt, satori tìm chữ lần lượt qua từng file. */
async function fonts() {
  const file = (name: string) => readFile(join(FONT_DIR, `ibm-plex-sans-${name}-normal.woff`));
  const [l4, v4, l7, v7] = await Promise.all([file("latin-400"), file("vietnamese-400"), file("latin-700"), file("vietnamese-700")]);
  return [
    { name: "Plex", data: l4, weight: 400 as const, style: "normal" as const },
    { name: "Plex", data: v4, weight: 400 as const, style: "normal" as const },
    { name: "Plex", data: l7, weight: 700 as const, style: "normal" as const },
    { name: "Plex", data: v7, weight: 700 as const, style: "normal" as const },
  ];
}

function Card({ c, vertical }: { c: ShareCard; vertical: boolean }) {
  const s = vertical ? 1.5 : 1;   // ảnh dọc rộng 1080: chữ lớn hơn
  const roiColor = c.roi_pct > 0 ? C.pos : c.roi_pct < 0 ? C.neg : C.fg;
  return (
    <div style={{
      width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between",
      background: C.bg, color: C.fg, fontFamily: "Plex", padding: vertical ? "160px 90px" : "64px 72px",
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 16 * s, fontSize: 30 * s, fontWeight: 700 }}>
        {/* Mầm cây hai lá của logo Mamola (components/common/MamolaLogo.tsx), một màu vì satori không vẽ gradient theo id */}
        <svg width={40 * s} height={40 * s} viewBox="0 0 48 48">
          <path d="M24 44 C24 36 22.5 30 24 23" fill="none" stroke={C.pos} strokeWidth="3" strokeLinecap="round" />
          <path d="M23 24 C14 25 6 19 5 8 C15 8 23 13 23 24 Z" fill={C.pos} />
          <path d="M25 23 C25 11 32 4 44 4 C44 16 36 23 25 23 Z" fill={C.pos} />
        </svg>
        Mamola
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 18 * s }}>
        <div style={{ display: "flex", fontSize: 34 * s, color: C.muted }}>{c.contest}</div>
        <div style={{ display: "flex", fontSize: 56 * s, fontWeight: 700, wordBreak: "break-all" }}>{c.nickname}</div>
        <div style={{ display: "flex", flexDirection: vertical ? "column" : "row", gap: vertical ? 24 : 64, marginTop: 12 * s }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 26 * s, color: C.muted }}>ROI</div>
            <div style={{ display: "flex", fontSize: 88 * s, fontWeight: 700, color: roiColor }}>{fmtPct(c.roi_pct)}</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 26 * s, color: C.muted }}>Xếp hạng</div>
            <div style={{ display: "flex", fontSize: 88 * s, fontWeight: 700 }}>{shareStanding(c)}</div>
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 26 * s, color: C.muted }}>{`${shareAsOf(c)} · sau ${c.sessions} phiên`}</div>
      </div>
      <div style={{ display: "flex", borderTop: `2px solid ${C.line}`, paddingTop: 22 * s, fontSize: 24 * s, color: C.event }}>
        {SHARE_DISCLAIMER}
      </div>
    </div>
  );
}

function Missing() {
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: C.bg, color: C.muted, fontFamily: "Plex", fontSize: 40 }}>
      Thẻ không còn hoặc đã bị thu hồi
    </div>
  );
}

/** Ảnh của thẻ; thẻ đã thu hồi thì ảnh báo không còn (vẫn 200 để mạng xã hội không giữ ảnh cũ). */
export async function shareImage(token: string, size: { width: number; height: number }, headers?: Record<string, string>) {
  const card = await getShareCard(token).catch((err: unknown) => {
    if (err instanceof ApiError) return null;
    throw err;
  });
  return new ImageResponse(card ? <Card c={card} vertical={size.height > size.width} /> : <Missing />, {
    ...size,
    fonts: await fonts(),
    headers: { "Cache-Control": "public, max-age=300", ...headers },
  });
}
