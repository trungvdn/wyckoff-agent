"use client";

// Thẻ mời giải nhóm tải PNG (#102 bước 5, docs/private-league.md#luồng): bản tối cố định (`SHARE_COLORS`, như thẻ chia
// sẻ #86), logo Paper2Pro, tên giải, mã mời, ngày bắt đầu, thể thức, dòng tiền ảo. Chụp bằng html-to-image rộng 1080 px.
// Thẻ không có thông tin thành viên hay tài khoản.
import { Download, ImageDown } from "lucide-react";
import { useRef, useState } from "react";
import { Modal } from "@/components/portfolio/OrderTicket";
import { CopyButton } from "@/components/contests/SharePreview";
import { Crest } from "@/components/contests/month/Crest";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtInt, fmtVnd } from "@/lib/format";
import { leagueInviteHref } from "@/lib/market";
import { SHARE_COLORS as C, SHARE_DISCLAIMER } from "@/lib/share";
import type { LeagueDetail } from "@/lib/types";
import { FORMAT_LABEL, LEAGUE_CRESTS } from "./leagueUi";

const EXPORT_WIDTH = 1080;
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

function InviteArt({ lg, nodeRef }: { lg: LeagueDetail; nodeRef: React.Ref<HTMLDivElement> }) {
  const crest = lg.crest == null ? undefined : LEAGUE_CRESTS[lg.crest];
  return (
    <div ref={nodeRef} style={{ containerType: "inline-size" }} className="relative aspect-square w-full max-w-[420px]">
      <div className="absolute inset-0 flex flex-col overflow-hidden"
        style={{
          color: C.fg, fontFamily: "var(--font-sans)", padding: "7cqw", lineHeight: 1.3,
          border: `1px solid ${C.posBorder}`,
          background: `radial-gradient(120% 70% at 100% 0%, ${C.posGlow}, transparent 60%), linear-gradient(165deg, ${C.surface} 0%, ${C.bg} 70%)`,
        }}>
        {crest && <Crest emblem={crest.emblem} tone={crest.tone} className="absolute top-[5cqw] right-[6cqw] size-[17cqw]" />}
        <div className="flex items-center" style={{ gap: "2cqw" }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- ảnh thường để html-to-image chụp được */}
          <img src="/images/logo-paper2pro-mark.png" alt="" style={{ width: "9cqw", height: "auto" }} />
          <span style={{ fontFamily: "var(--font-brand)", fontWeight: 800, fontSize: "6.2cqw", letterSpacing: "-0.02em" }}>
            <span style={{ color: C.pos }}>Paper</span>2Pro
          </span>
        </div>
        <div className="flex flex-1 flex-col justify-center" style={{ gap: "2.4cqw" }}>
          <span style={{ fontSize: "4cqw", color: C.muted }}>Mời bạn vào giải nhóm</span>
          <span style={{ fontSize: lg.name.length > 24 ? "6.2cqw" : "7.2cqw", fontWeight: 700, lineHeight: 1.15, overflowWrap: "anywhere" }}>{lg.name}</span>
          <span style={{ fontSize: "3.8cqw", color: C.muted }}>
            {FORMAT_LABEL[lg.format]} · {fmtInt(lg.sessions)} phiên · bắt đầu {fmtDate(lg.start_day)}
          </span>
          <span style={{ fontSize: "3.8cqw", color: C.muted }}>Vốn ảo {fmtVnd(lg.capital)} mỗi người</span>
          <div className="flex flex-col" style={{ marginTop: "2cqw", gap: "1cqw" }}>
            <span style={{ fontSize: "3.6cqw", color: C.muted }}>Mã mời</span>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: "11cqw", fontWeight: 700, letterSpacing: "0.06em", color: C.pos }}>
              {lg.invite_code}
            </span>
          </div>
        </div>
        <div className="flex flex-col" style={{ gap: "0.8cqw", borderTop: `1px solid ${C.line}`, paddingTop: "3cqw" }}>
          <span style={{ fontSize: "3.2cqw", fontWeight: 600 }}>Nhập mã ở Giải đấu → Giải nhóm</span>
          <span style={{ fontSize: "2.6cqw", color: C.muted }}>{SHARE_DISCLAIMER}</span>
        </div>
      </div>
    </div>
  );
}

/** Nút "Tải thẻ mời": mở popup xem thẻ, tải PNG, chép link mời. Chỉ chủ giải (người có mã mời) thấy. */
export function InviteCardButton({ lg }: { lg: LeagueDetail }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const artRef = useRef<HTMLDivElement>(null);
  if (!lg.invite_code) return null;

  async function download() {
    const node = artRef.current;
    if (!node) return;
    setBusy(true);
    setError(null);
    try {
      const { toPng } = await import("html-to-image");
      await document.fonts.ready;
      await nextFrame();
      const opts = { pixelRatio: EXPORT_WIDTH / node.offsetWidth };
      await toPng(node, opts);           // lần đầu nạp font và ảnh vào bản chụp, lần sau mới đủ
      const a = document.createElement("a");
      a.href = await toPng(node, opts);
      a.download = `moi-giai-nhom-${lg.invite_code}.png`;
      a.click();
    } catch {
      setError("Không tạo được ảnh. Thử lại, hoặc gửi mã mời.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog"
        className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 bg-transparent text-[13px] font-medium text-pos hover:underline">
        <ImageDown className="size-4" aria-hidden="true" />Tải thẻ mời
      </button>
      {open && (
        <Modal label="Thẻ mời giải nhóm" onClose={() => setOpen(false)}>
          <div className="flex justify-center rounded-lg bg-sunken p-4">
            <InviteArt lg={lg} nodeRef={artRef} />
          </div>
          <p role={error ? "alert" : undefined} className={cx("m-0 min-h-5 text-xs", error ? "text-neg" : "text-muted")}>
            {error ?? `Ảnh PNG ${fmtInt(EXPORT_WIDTH)} × ${fmtInt(EXPORT_WIDTH)} px, chỉ có tên giải, luật chính và mã mời.`}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>Đóng</Button>
            <CopyButton href={leagueInviteHref(lg.invite_code)} labels={["Chép link mời", "Đã chép"]}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-line-strong px-4 font-medium text-fg transition-colors hover:border-muted" />
            <Button onClick={download} disabled={busy} className="inline-flex items-center gap-1.5">
              <Download className="size-4" aria-hidden="true" />{busy ? "Đang tạo ảnh…" : "Tải ảnh PNG"}
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
