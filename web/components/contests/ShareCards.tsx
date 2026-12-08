"use client";

// Thẻ chia sẻ của mình ở trang chi tiết giải (#86 bước 6): tạo (link công khai nên cần xác nhận), xem trước thẻ mới nhất,
// tải ảnh dọc, sao chép link, mở, thu hồi. Lượt mở và lượt đăng ký từ link chỉ chính người tạo thấy. Thẻ cũ hơn (nếu có)
// hiện gọn bên dưới. Mọi con số là số liệu chụp lúc tạo thẻ do server trả.
import { ExternalLink, Medal, Plus, RefreshCw, Share2, Trophy } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MamolaLogo } from "@/components/common/MamolaLogo";
import { Modal, errMessage } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { CardHeader, cx } from "@/components/ui/Card";
import { createShareCard, revokeShareCard } from "@/lib/api";
import { fmtDate, fmtInt, fmtPct } from "@/lib/format";
import { shareHref } from "@/lib/market";
import { shareContest, shareHeadline, shareStanding } from "@/lib/share";
import type { Avatar } from "@/lib/avatar";
import type { ShareCardOwn } from "@/lib/types";
import { arenaPanel } from "./arena";
import { AvatarBadge } from "./AvatarBadge";
import { CopyButton, SharePreviewModal } from "./SharePreview";

const btn = "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-[13px] font-medium whitespace-nowrap transition-colors";
const ghostBtn = cx(btn, "border border-line-strong text-fg hover:border-muted");
const revokeBtn = "text-xs text-neg/80 underline-offset-2 hover:text-neg hover:underline";

type AvatarColors = Pick<Avatar, "skin" | "hair" | "cloth"> | null | undefined;

/** Thẻ sưu tầm (kiểu thẻ cầu thủ): viền ánh kim chuyển sắc, khung chân dung nhân vật trên nền đèn chiếu, hạng nổi ở góc,
 *  ROI lớn; bấm thì mở popup xem cỡ lớn và tải ảnh. Số liệu là bản chụp lúc tạo thẻ. */
function TradingCard({ s, avatar, onOpen }: { s: ShareCardOwn; avatar: AvatarColors; onOpen: () => void }) {
  const tone = s.roi_pct > 0 ? "text-pos" : s.roi_pct < 0 ? "text-neg" : "text-fg";
  return (
    <button type="button" onClick={onOpen} aria-haspopup="dialog" aria-label={`Xem trước cỡ lớn: ${shareHeadline(s)}`}
      className="group relative m-0 rounded-2xl bg-linear-to-br from-medal-gold via-pos/70 to-medal-bronze p-[1.5px] text-left shadow-[0_22px_44px_-26px_var(--color-medal-gold)] transition-transform duration-200 motion-safe:hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos">
      <span className="relative flex flex-col overflow-hidden rounded-[15px] bg-game-elev-1">
        {/* Chân dung: đèn chiếu từ trên, vân lưới sàn đấu, hạng ở góc */}
        <span className="relative flex h-36 items-end justify-center overflow-hidden bg-linear-to-b from-stage-top to-stage-bottom">
          <span className="pointer-events-none absolute -top-10 left-1/2 h-48 w-40 -translate-x-1/2 bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--color-medal-gold)_38%,transparent),transparent)]" aria-hidden="true" />
          <span className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-[radial-gradient(50%_60%_at_50%_100%,color-mix(in_srgb,var(--color-pos)_40%,transparent),transparent)]" aria-hidden="true" />
          <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full border border-medal-gold/50 bg-stage-bottom/70 px-2 py-0.5 text-xs font-semibold text-medal-gold backdrop-blur-sm">
            <Medal className="size-3.5" strokeWidth={2} aria-hidden="true" />
            <span className="tabular-nums">{shareStanding(s)}</span>
          </span>
          <AvatarBadge avatar={avatar} seed={s.nickname} size={104} className="relative mb-[-14px] border-2 border-medal-gold/60 transition-transform duration-300 motion-safe:group-hover:scale-105" />
        </span>
        <span className="relative flex flex-col gap-2 px-4 pt-5 pb-4">
          <span className="flex items-start justify-between gap-2">
            <span className="min-w-0">
              <span className="block truncate font-brand text-lg font-extrabold">{s.nickname}</span>
              <span className="block truncate text-xs text-muted">{shareContest(s)}, phiên {fmtDate(s.day)}</span>
            </span>
          </span>
          <span className="grid grid-cols-[1fr_auto] items-end gap-2 border-t border-fg/10 pt-2">
            <span>
              <span className="block text-xs text-muted">ROI</span>
              <span className={cx("block font-mono text-3xl leading-tight font-bold tabular-nums", tone)}>{fmtPct(s.roi_pct)}</span>
            </span>
            <span className="text-right text-xs text-muted tabular-nums">sau {fmtInt(s.sessions)} phiên</span>
          </span>
          <span className="flex items-center justify-between gap-2">
            <MamolaLogo size="sm" className="origin-left scale-[0.8]" />
            <span className="text-[11px] text-faint">Tiền ảo</span>
          </span>
        </span>
      </span>
    </button>
  );
}

/** Thẻ mới nhất: thẻ sưu tầm, nút chính Chia sẻ / Tải ảnh PNG (mở popup chọn tỷ lệ), Sao chép link, Xem; chân thẻ: lượt
 *  mở, lượt đăng ký, Thu hồi. */
function LatestCard({ s, avatar, onRevoke }: { s: ShareCardOwn; avatar: AvatarColors; onRevoke: (s: ShareCardOwn) => void }) {
  const href = shareHref(s.token);
  const [preview, setPreview] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <TradingCard s={s} avatar={avatar} onOpen={() => setPreview(true)} />
      {preview && <SharePreviewModal card={s} onClose={() => setPreview(false)} />}
      <div className="flex flex-col gap-2">
        <button type="button" aria-haspopup="dialog" onClick={() => setPreview(true)}
          className={cx(btn, "h-11 bg-pos text-sm font-semibold text-on-pos shadow-[0_10px_24px_-12px_var(--color-pos)] hover:bg-pos-hover")}>
          <Share2 className="size-4 shrink-0" strokeWidth={2} aria-hidden="true" />Chia sẻ / Tải ảnh PNG
        </button>
        <div className="grid grid-cols-2 gap-2">
          <CopyButton href={href} className={ghostBtn} />
          <a href={href} target="_blank" rel="noopener" className={ghostBtn}>
            <ExternalLink className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />Xem
          </a>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
        <p className="m-0 text-xs text-muted tabular-nums">{fmtInt(s.views)} lượt mở, {fmtInt(s.signups)} lượt đăng ký</p>
        <button type="button" className={revokeBtn} onClick={() => onRevoke(s)}>Thu hồi</button>
      </div>
    </div>
  );
}

/** Thẻ cũ hơn còn hiệu lực: một dòng gọn với phiên tính, lượt mở, chép link, xem, thu hồi. */
function OlderCard({ s, onRevoke }: { s: ShareCardOwn; onRevoke: (s: ShareCardOwn) => void }) {
  const href = shareHref(s.token);
  return (
    <li className="flex flex-col gap-1.5 border-t border-line pt-2.5 first:border-t-0 first:pt-0">
      <p className="m-0 text-[13px]">{shareStanding(s)} · ROI {fmtPct(s.roi_pct)} <span className="text-muted">· phiên {fmtDate(s.day)}</span></p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-muted">{fmtInt(s.views)} lượt mở · {fmtInt(s.signups)} lượt đăng ký</span>
        <span className="flex items-center gap-3">
          <CopyButton href={href} labels={["Chép link", "Đã chép"]} className="inline-flex items-center gap-1 text-xs text-muted hover:text-fg" />
          <a href={href} target="_blank" rel="noopener" className="text-xs text-muted hover:text-fg">Xem</a>
          <button type="button" className={revokeBtn} onClick={() => onRevoke(s)}>Thu hồi</button>
        </span>
      </div>
    </li>
  );
}

export function ShareCards({ code, asOf, cards, onCreate, avatar }: {
  code: string; asOf: string; cards: ShareCardOwn[];
  /** Màu nhân vật của mình, vẽ trên thẻ sưu tầm; null là nhân vật mặc định theo biệt danh */
  avatar?: AvatarColors;
  /** Tạo thẻ: mặc định thẻ giải tháng; giải nhóm truyền `createLeagueShareCard` */
  onCreate?: () => Promise<unknown>;
}) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [revoking, setRevoking] = useState<ShareCardOwn | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [latest, ...older] = cards;

  async function run(fn: () => Promise<unknown>, fallback: string) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      router.refresh();
    } catch (err) {
      setError(errMessage(err, fallback).message);
    } finally {
      setBusy(false);
      setCreating(false);
      setRevoking(null);
    }
  }

  const NewIcon = latest ? RefreshCw : Plus;
  return (
    <section aria-labelledby="contest-share-h" className={arenaPanel}>
      <CardHeader>
        <h2 id="contest-share-h" className="m-0 text-base font-semibold">Thẻ thành tích</h2>
        {latest && <button type="button" onClick={() => setCreating(true)} aria-haspopup="dialog"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-pos transition-colors hover:bg-pos/10">
          <NewIcon className="size-3.5" strokeWidth={2} aria-hidden="true" />
          Tạo mới
        </button>}
      </CardHeader>
      {latest ? (
        <LatestCard s={latest} avatar={avatar} onRevoke={setRevoking} />
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-medal-gold/40 bg-medal-gold/5 px-4 py-5 text-center">
          <Trophy className="size-8 text-medal-gold" strokeWidth={1.5} aria-hidden="true" />
          <p className="m-0 text-sm text-fg-2">Thẻ có biệt danh, hạng, ROI của bạn ở một phiên, không có mã hay lệnh. Ai có link đều xem được, thu hồi lúc nào cũng được.</p>
          <button type="button" onClick={() => setCreating(true)} aria-haspopup="dialog"
            className={cx(btn, "h-10 bg-pos px-4 text-sm font-semibold text-on-pos hover:bg-pos-hover")}>
            <Plus className="size-4" strokeWidth={2} aria-hidden="true" />Tạo thẻ thành tích
          </button>
        </div>
      )}
      {older.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="m-0 text-xs font-medium text-muted">Thẻ trước đó</p>
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
            {older.map((s) => <OlderCard key={s.token} s={s} onRevoke={setRevoking} />)}
          </ul>
        </div>
      )}
      {error && <p role="alert" className="m-0 text-sm text-neg">{error}</p>}
      {creating && (
        <Modal label="Tạo thẻ chia sẻ" onClose={() => setCreating(false)}>
          <p className="m-0">
            Tạo link công khai với biệt danh, hạng, ROI của bạn tính tới phiên {fmtDate(asOf)}. Thẻ giữ số liệu lúc tạo, không đổi theo hạng về sau,
            không có mã, lệnh hay tổng tài sản. Ai có link đều xem được cho tới khi bạn thu hồi.
            {latest && " Thẻ đang có vẫn giữ nguyên, muốn gỡ thì bấm Thu hồi."}
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setCreating(false)}>Quay lại</Button>
            <Button disabled={busy} onClick={() => run(onCreate ?? (() => createShareCard(code)), "Không tạo được thẻ.")}>Tạo link</Button>
          </div>
        </Modal>
      )}
      {revoking && (
        <Modal label="Thu hồi thẻ chia sẻ" onClose={() => setRevoking(null)}>
          <p className="m-0">Link và ảnh của thẻ ngừng hiện ngay. Ảnh đã được mạng xã hội lưu tạm có thể còn hiện một lúc.</p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setRevoking(null)}>Quay lại</Button>
            <Button disabled={busy} onClick={() => run(() => revokeShareCard(revoking.token), "Không thu hồi được thẻ.")}>Thu hồi</Button>
          </div>
        </Modal>
      )}
    </section>
  );
}
