// Trang công khai của thẻ chia sẻ (#86 bước 6): thẻ thành tích, nút "Tham gia giải tháng sau" tới trang đăng ký.
// Chỉ có số liệu đã chụp lúc tạo thẻ: biệt danh, giải, ngày tính, ROI, hạng hoặc phân vị, số phiên; thêm huy chương
// nhận ở giải (tính lúc xem).
import { MamolaLogo } from "@/components/common/MamolaLogo";
import Link from "next/link";
import { Card, cx } from "@/components/ui/Card";
import { MEDAL_STYLE } from "@/lib/ceremony";
import { fmtPct } from "@/lib/format";
import { LOGIN_HREF, SHARE_SIGNUP_PARAM, SIGNUP_HREF } from "@/lib/market";
import { SHARE_DISCLAIMER, shareAsOf, shareContest, shareStanding } from "@/lib/share";
import type { ShareCard } from "@/lib/types";
import { ShareOpened } from "./ShareOpened";

function Logo() {
  return (
    <MamolaLogo size="sm" />
  );
}

export function ShareCardView({ card: c }: { card: ShareCard }) {
  const roiTone = c.roi_pct > 0 ? "text-pos" : c.roi_pct < 0 ? "text-neg" : "text-fg";
  const signup = `${SIGNUP_HREF}?${SHARE_SIGNUP_PARAM}=${encodeURIComponent(c.token)}`;
  return (
    <main className="flex flex-1 flex-col items-center justify-center py-10 sm:py-16">
      <ShareOpened token={c.token} />
      <Card labelledBy="share-title" className="w-full max-w-[520px] gap-6 sm:p-8">
        <Logo />
        <div className="flex flex-col gap-1">
          <p className="m-0 text-sm text-muted">{shareContest(c)}</p>
          <h1 id="share-title" className="m-0 text-2xl font-semibold break-all">{c.nickname}</h1>
          {c.medal && <p className="m-0 text-sm font-medium text-event"><span aria-hidden>🏅 </span>{MEDAL_STYLE[c.medal].label}</p>}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-lg bg-sunken px-4 py-3">
            <p className="m-0 text-xs text-muted">ROI</p>
            <p className={cx("m-0 font-mono text-3xl font-semibold tabular-nums", roiTone)}>{fmtPct(c.roi_pct)}</p>
          </div>
          <div className="rounded-lg bg-sunken px-4 py-3">
            <p className="m-0 text-xs text-muted">Xếp hạng</p>
            <p className="m-0 font-mono text-3xl font-semibold tabular-nums">{shareStanding(c)}</p>
          </div>
        </div>
        <p className="m-0 text-sm text-muted">{shareAsOf(c)} · sau {c.sessions} phiên của giải</p>
        <p role="note" className="m-0 rounded-lg border border-dashed border-event-dim bg-event-soft px-3.5 py-2.5 text-[13px] text-event">
          {SHARE_DISCLAIMER} Giải đấu dùng tài khoản tiền ảo trên Đầu tư giả lập, bảng xếp hạng không hiện mã hay lệnh của ai.
        </p>
        <div className="flex flex-col gap-3">
          <Link href={signup} className="flex h-11 items-center justify-center rounded-lg bg-pos px-[18px] font-semibold text-on-pos hover:bg-pos-hover">
            {c.kind === "league" ? "Đăng ký để mở giải nhóm của bạn" : "Tham gia giải tháng sau"}
          </Link>
          <p className="m-0 text-center text-[13px] text-muted">
            Đã có tài khoản? <Link href={LOGIN_HREF} className="text-pos underline-offset-2 hover:text-pos-hover hover:underline">Đăng nhập</Link>
          </p>
        </div>
      </Card>
    </main>
  );
}
