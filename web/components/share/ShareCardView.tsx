// Trang công khai của thẻ chia sẻ (#86 bước 6): thẻ thành tích, nút "Tham gia giải tháng sau" tới trang đăng ký.
// Chỉ có số liệu đã chụp lúc tạo thẻ: biệt danh, giải, ngày tính, ROI, hạng hoặc phân vị, số phiên; thêm huy chương
// nhận ở giải (tính lúc xem).
import { Paper2ProLogo } from "@/components/common/Paper2ProLogo";
import Link from "next/link";
import { Card, cx } from "@/components/ui/Card";
import { MEDAL_STYLE } from "@/lib/ceremony";
import { fmtPct } from "@/lib/format";
import { LOGIN_HREF, SHARE_SIGNUP_PARAM, SIGNUP_HREF } from "@/lib/market";
import { SHARE_DISCLAIMER, shareAsOf, shareContest, shareLook, shareStanding } from "@/lib/share";
import type { ShareCard } from "@/lib/types";
import { ShareOpened } from "./ShareOpened";

function Logo() {
  return (
    <Paper2ProLogo />
  );
}

export function ShareCardView({ card: c }: { card: ShareCard }) {
  const look = shareLook(c);
  const dressed = look.art != null;   // chủ thẻ trang bị nền thẻ: khối số liệu theo màu nền đó
  const roiTone = c.roi_pct > 0 ? "text-pos" : c.roi_pct < 0 ? "text-neg" : "text-fg";
  const cell = cx("rounded-lg px-4 py-3", dressed ? "bg-black/20" : "bg-sunken"), cellLabel = cx("m-0 text-xs", dressed ? "opacity-85" : "text-muted");
  const signup = `${SIGNUP_HREF}?${SHARE_SIGNUP_PARAM}=${encodeURIComponent(c.token)}`;
  return (
    <main className="flex flex-1 flex-col items-center justify-center py-10 sm:py-16">
      <ShareOpened token={c.token} />
      <Card labelledBy="share-title" className="w-full max-w-[520px] gap-6 sm:p-8">
        <Logo />
        <div className={cx("relative flex flex-col gap-6", dressed && "overflow-hidden rounded-xl p-4 pt-24 sm:p-5 sm:pt-28")}
          style={dressed ? { background: `linear-gradient(165deg, ${look.surface}, ${look.bg} 75%)`, color: look.fg } : undefined}>
        {/* eslint-disable-next-line @next/next/no-img-element -- hình SVG nhúng sẵn, không cần tối ưu */}
        {look.art && <img src={look.art} alt="" className="absolute top-1 right-1 w-36 sm:w-44" />}
        <div className="relative flex flex-col gap-1">
          <p className={cx("m-0 text-sm", dressed ? "opacity-85" : "text-muted")}>{shareContest(c)}</p>
          <h1 id="share-title" className="m-0 text-2xl font-semibold break-all">{c.nickname}</h1>
          {c.medal && <p className={cx("m-0 text-sm font-medium", !dressed && "text-event")}><span aria-hidden>🏅 </span>{MEDAL_STYLE[c.medal].label}</p>}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className={cell}>
            <p className={cellLabel}>ROI</p>
            <p className={cx("m-0 font-mono text-3xl font-semibold tabular-nums", !dressed && roiTone)} style={dressed ? { color: c.roi_pct > 0 ? look.pos : c.roi_pct < 0 ? look.neg : look.fg } : undefined}>{fmtPct(c.roi_pct)}</p>
          </div>
          <div className={cell}>
            <p className={cellLabel}>Xếp hạng</p>
            <p className="m-0 font-mono text-3xl font-semibold tabular-nums">{shareStanding(c)}</p>
          </div>
        </div>
        <p className={cx("m-0 text-sm", dressed ? "opacity-85" : "text-muted")}>{shareAsOf(c)} · sau {c.sessions} phiên của giải</p>
        </div>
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
