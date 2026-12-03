"use client";

// Thẻ chia sẻ của mình ở trang chi tiết giải (#86 bước 6): tạo (link công khai nên cần xác nhận), xem trước thẻ mới nhất,
// tải ảnh dọc, sao chép link, mở, thu hồi. Lượt mở và lượt đăng ký từ link chỉ chính người tạo thấy. Thẻ cũ hơn (nếu có)
// hiện gọn bên dưới. Mọi con số là số liệu chụp lúc tạo thẻ do server trả.
import { Check, Copy, Download, ExternalLink, Medal, Plus, RefreshCw, Trophy } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MamolaLogo } from "@/components/common/MamolaLogo";
import { Modal, errMessage } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, Eyebrow, cx } from "@/components/ui/Card";
import { createShareCard, revokeShareCard } from "@/lib/api";
import { fmtDate, fmtInt, fmtPct } from "@/lib/format";
import { shareHref } from "@/lib/market";
import { shareHeadline, shareStanding } from "@/lib/share";
import type { ShareCardOwn } from "@/lib/types";

const btn = "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-[13px] font-medium whitespace-nowrap transition-colors";
const ghostBtn = cx(btn, "border border-line-strong text-fg hover:border-muted");
const revokeBtn = "text-xs text-neg/80 underline-offset-2 hover:text-neg hover:underline";

/** Nút sao chép link: đổi thành "Đã chép" trong 2 giây; chữ hai trạng thái cùng bề rộng nên nút không đổi cỡ. */
function CopyButton({ href, className, compact }: { href: string; className?: string; compact?: boolean }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${href}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }
  const Icon = copied ? Check : Copy;
  return (
    <button type="button" className={cx(className, copied && "text-pos")} onClick={copy}>
      <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span aria-live="polite">{copied ? "Đã chép" : compact ? "Chép link" : "Sao chép link"}</span>
    </button>
  );
}

/** Tấm thẻ thành tích thu nhỏ: giống ảnh sẽ chia sẻ (giải, phiên tính, hạng, ROI, logo); chỉ để xem, không bấm được. */
function MiniCard({ s }: { s: ShareCardOwn }) {
  const tone = s.roi_pct > 0 ? "text-pos" : s.roi_pct < 0 ? "text-neg" : "text-fg";
  return (
    <figure aria-label={`Xem trước thẻ: ${shareHeadline(s)}`}
      className="relative m-0 flex flex-col gap-3 overflow-hidden rounded-xl border border-pos/30 bg-linear-to-br from-pos/15 via-surface to-bg p-4 shadow-[0_0_24px_-12px_var(--color-pos)]">
      {/* Họa tiết chìm ở góc */}
      <Trophy className="pointer-events-none absolute -right-5 -bottom-5 size-28 text-pos opacity-[0.07]" strokeWidth={1.25} aria-hidden="true" />
      <div className="relative flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="m-0 truncate text-sm font-semibold">{s.contest}</p>
          <p className="m-0 text-xs text-muted">Tính tới phiên {fmtDate(s.day)}</p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-medal-gold/40 bg-medal-gold/10 px-2 py-0.5 text-xs font-semibold text-medal-gold">
          <Medal className="size-3.5" strokeWidth={2} aria-hidden="true" />
          {shareStanding(s)}
        </span>
      </div>
      <div className="relative">
        <p className="m-0 text-xs text-muted">ROI</p>
        <p className={cx("m-0 font-mono text-3xl leading-tight font-bold tabular-nums", tone)}>{fmtPct(s.roi_pct)}</p>
        <p className="m-0 text-xs text-muted">sau {fmtInt(s.sessions)} phiên · {s.nickname}</p>
      </div>
      <div className="relative flex items-center justify-between gap-2">
        <MamolaLogo size="sm" className="origin-left scale-[0.8]" />
        <span className="text-[11px] text-faint">Tiền ảo</span>
      </div>
    </figure>
  );
}

/** Thẻ mới nhất: xem trước, nút Tải ảnh (chính), Sao chép link, Xem; chân thẻ: lượt mở, lượt đăng ký, Thu hồi. */
function LatestCard({ s, onRevoke }: { s: ShareCardOwn; onRevoke: (s: ShareCardOwn) => void }) {
  const href = shareHref(s.token);
  return (
    <div className="flex flex-col gap-3">
      <MiniCard s={s} />
      <div className="flex flex-col gap-2">
        <a href={`${href}/anh-doc`} download className={cx(btn, "h-10 bg-pos font-semibold text-on-pos hover:bg-pos-hover")}>
          <Download className="size-4 shrink-0" strokeWidth={2} aria-hidden="true" />Tải ảnh
        </a>
        <div className="grid grid-cols-2 gap-2">
          <CopyButton href={href} className={ghostBtn} />
          <a href={href} target="_blank" rel="noopener" className={ghostBtn}>
            <ExternalLink className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />Xem
          </a>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
        <p className="m-0 text-xs text-muted">{fmtInt(s.views)} lượt mở · {fmtInt(s.signups)} lượt đăng ký</p>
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
          <CopyButton href={href} compact className="inline-flex items-center gap-1 text-xs text-muted hover:text-fg" />
          <a href={href} target="_blank" rel="noopener" className="text-xs text-muted hover:text-fg">Xem</a>
          <button type="button" className={revokeBtn} onClick={() => onRevoke(s)}>Thu hồi</button>
        </span>
      </div>
    </li>
  );
}

export function ShareCards({ code, asOf, cards }: { code: string; asOf: string; cards: ShareCardOwn[] }) {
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
    <Card labelledBy="contest-share-h">
      <CardHeader>
        <Eyebrow id="contest-share-h">Thẻ chia sẻ</Eyebrow>
        <button type="button" onClick={() => setCreating(true)} aria-haspopup="dialog"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-pos transition-colors hover:bg-pos/10">
          <NewIcon className="size-3.5" strokeWidth={2} aria-hidden="true" />
          {latest ? "Tạo mới" : "Tạo thẻ"}
        </button>
      </CardHeader>
      {latest ? (
        <LatestCard s={latest} onRevoke={setRevoking} />
      ) : (
        <p className="m-0 text-sm text-muted">Thẻ có biệt danh, hạng, ROI của bạn ở một phiên, không có mã hay lệnh. Ai có link đều xem được, thu hồi lúc nào cũng được.</p>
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
            <Button disabled={busy} onClick={() => run(() => createShareCard(code), "Không tạo được thẻ.")}>Tạo link</Button>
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
    </Card>
  );
}
