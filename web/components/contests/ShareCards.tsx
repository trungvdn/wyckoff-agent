"use client";

// Thẻ chia sẻ của mình ở trang chi tiết giải (#86 bước 6): tạo (link công khai nên cần xác nhận), sao chép link, mở,
// tải ảnh dọc, thu hồi. Lượt mở và lượt đăng ký từ link chỉ chính người tạo thấy.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Modal, errMessage } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, Eyebrow } from "@/components/ui/Card";
import { createShareCard, revokeShareCard } from "@/lib/api";
import { fmtDate, fmtInt } from "@/lib/format";
import { shareHref } from "@/lib/market";
import { shareHeadline } from "@/lib/share";
import type { ShareCardOwn } from "@/lib/types";

const smallBtn = "inline-flex h-9 items-center rounded-lg border border-line-strong px-3 text-[13px] font-medium text-fg hover:border-muted";

function CardRow({ s, onRevoke }: { s: ShareCardOwn; onRevoke: (s: ShareCardOwn) => void }) {
  const [copied, setCopied] = useState(false);
  const href = shareHref(s.token);
  async function copy() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${href}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }
  return (
    <li className="flex flex-col gap-2 border-t border-line pt-3 first:border-t-0 first:pt-0">
      <p className="m-0 text-sm font-medium">{shareHeadline(s)}</p>
      <p className="m-0 text-xs text-muted">
        Tính tới phiên {fmtDate(s.day)} · {fmtInt(s.views)} lượt mở · {fmtInt(s.signups)} lượt đăng ký từ link
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={smallBtn} onClick={copy}>{copied ? "Đã sao chép" : "Sao chép link"}</button>
        <a href={href} target="_blank" rel="noopener" className={smallBtn}>Mở</a>
        <a href={`${href}/anh-doc`} download className={smallBtn}>Tải ảnh dọc</a>
        <button type="button" className="inline-flex h-9 items-center px-2 text-[13px] text-muted underline-offset-2 hover:text-fg hover:underline" onClick={() => onRevoke(s)}>
          Thu hồi
        </button>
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

  return (
    <Card labelledBy="contest-share-h">
      <CardHeader>
        <Eyebrow id="contest-share-h">Thẻ chia sẻ</Eyebrow>
        <Button variant="ghost" onClick={() => setCreating(true)}>Tạo thẻ chia sẻ</Button>
      </CardHeader>
      {cards.length === 0 ? (
        <p className="m-0 text-sm text-muted">Thẻ có biệt danh, hạng, ROI của bạn ở một phiên, không có mã hay lệnh. Ai có link đều xem được, thu hồi lúc nào cũng được.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {cards.map((s) => <CardRow key={s.token} s={s} onRevoke={setRevoking} />)}
        </ul>
      )}
      {error && <p role="alert" className="m-0 text-sm text-neg">{error}</p>}
      {creating && (
        <Modal label="Tạo thẻ chia sẻ" onClose={() => setCreating(false)}>
          <p className="m-0">
            Tạo link công khai với biệt danh, hạng, ROI của bạn tính tới phiên {fmtDate(asOf)}. Thẻ giữ số liệu lúc tạo, không đổi theo hạng về sau,
            không có mã, lệnh hay tổng tài sản. Ai có link đều xem được cho tới khi bạn thu hồi.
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
