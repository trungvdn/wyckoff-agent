"use client";

// Popup xem trước và tải ảnh thẻ chia sẻ (#86 bước 6): chọn tỷ lệ Vuông (1:1) hoặc Story dọc (9:16), tải PNG chụp đúng
// tấm thẻ đang xem (html-to-image, rộng 1080 px), sao chép link công khai. Thẻ chỉ có số liệu đã chụp lúc tạo (biệt danh,
// giải, phiên tính, hạng, ROI, số phiên), không mã, lệnh hay tổng tài sản. Màu thẻ cố định theo bản tối (`SHARE_COLORS`,
// như ảnh next/og) để ảnh tải về giống nhau ở mọi giao diện.
import { Check, Copy, Download, Medal, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtInt, fmtPct } from "@/lib/format";
import { shareHref } from "@/lib/market";
import { SHARE_COLORS, SHARE_DISCLAIMER, shareContest, shareLook, shareStanding } from "@/lib/share";
import type { ShareCard } from "@/lib/types";

export type ShareRatio = "1-1" | "9-16";

/** Bề rộng ảnh tải về (px); cao 1080 với 1:1, 1920 với 9:16 */
const EXPORT_WIDTH = 1080;

const RATIOS: { id: ShareRatio; label: string; hint: string; frame: string }[] = [
  { id: "1-1", label: "Vuông (1:1)", hint: "Phù hợp đăng bài Facebook, Zalo", frame: "h-6 w-6" },
  { id: "9-16", label: "Story dọc (9:16)", hint: "Phù hợp Story, TikTok, Reels", frame: "h-7 w-4" },
];

/** Nút sao chép link công khai của thẻ: đổi chữ trong 2 giây sau khi chép. */
export function CopyButton({ href, className, labels = ["Sao chép link", "Đã chép"] }: {
  href: string; className?: string; labels?: [string, string];
}) {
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
      <span aria-live="polite">{copied ? labels[1] : labels[0]}</span>
    </button>
  );
}

/** Nến chìm ở hậu cảnh: chuỗi cố định (không phải giá thật), chỉ để trang trí. */
const CANDLES: [number, number, number, number][] = [
  // [mở, đóng, cao, thấp] trên thang 0-100 (100 ở trên)
  [62, 55, 50, 68], [55, 58, 52, 64], [58, 48, 44, 61], [48, 52, 42, 57], [52, 40, 36, 55], [40, 44, 34, 49],
  [44, 33, 28, 47], [33, 38, 27, 43], [38, 27, 22, 41], [27, 31, 20, 36], [31, 21, 15, 34], [21, 24, 14, 30],
  [24, 14, 9, 27], [14, 18, 8, 23],
];

function CandleWatermark() {
  const w = 200 / CANDLES.length;
  return (
    <svg viewBox="0 0 200 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true"
      style={{ position: "absolute", right: 0, top: "9%", width: "58%", height: "34%", opacity: 0.13 }}>
      {CANDLES.map(([o, c, h, l], i) => {
        const x = i * w + w / 2;
        const up = c < o;   // thang ngược: số nhỏ ở trên
        const color = up ? SHARE_COLORS.pos : SHARE_COLORS.neg;
        return (
          <g key={i}>
            <line x1={x} x2={x} y1={h} y2={l} stroke={color} strokeWidth={0.8} />
            <rect x={x - w * 0.3} width={w * 0.6} y={Math.min(o, c)} height={Math.max(1.2, Math.abs(o - c))} fill={color} rx={0.6} />
          </g>
        );
      })}
    </svg>
  );
}

/** Tấm thẻ thành tích: cỡ chữ, khoảng cách theo `cqw` (phần trăm bề rộng thẻ) nên thẻ to nhỏ hay vuông dọc đều cân đối,
 *  ảnh tải về chỉ là thẻ này phóng tới 1080 px. */
function ShareArt({ c, ratio, flat, nodeRef }: { c: ShareCard; ratio: ShareRatio; flat: boolean; nodeRef: React.Ref<HTMLDivElement> }) {
  const C = shareLook(c);
  const roiColor = c.roi_pct > 0 ? C.pos : c.roi_pct < 0 ? C.neg : C.fg;
  const story = ratio === "9-16";
  const k = story ? 1.3 : 1;   // thẻ dọc cao gấp 1,78 lần: chữ thân thẻ lớn hơn cho cân
  const u = (n: number) => `${n * k}cqw`;
  return (
    // Khung ngoài là container (đơn vị cqw của lớp trong tính theo bề rộng khung) và là phần được chụp
    <div ref={nodeRef} style={{ containerType: "inline-size" }}
      className={cx("relative shrink-0 transition-[width,max-width,aspect-ratio] duration-300 ease-out",
        story ? "aspect-[9/16] w-[62%] max-w-[270px]" : "aspect-square w-full max-w-[440px]")}>
    <div className="absolute inset-0 flex flex-col overflow-hidden"
      style={{
        // Lúc xuất ảnh: góc vuông, không bóng ngoài (`flat`)
        borderRadius: flat ? 0 : "3.5cqw",
        border: `1px solid ${C.border}`,
        color: C.fg,
        fontFamily: "var(--font-sans)",
        background: `radial-gradient(120% 70% at 100% 0%, ${C.glow}, transparent 60%), linear-gradient(165deg, ${C.surface} 0%, ${C.bg} 70%)`,
        boxShadow: flat ? `inset 0 0 8cqw ${C.glow}` : `inset 0 0 8cqw ${C.glow}, 0 0 40px -12px ${C.border}`,
        padding: "7cqw",
      }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- ảnh thường để html-to-image chụp được */}
      {C.art ? <img src={C.art} alt="" style={{ position: "absolute", top: "1cqw", right: "1cqw", width: story ? "46cqw" : "33cqw", height: "auto" }} /> : <CandleWatermark />}
      {/* Đầu thẻ: logo */}
      <div className="relative flex items-center" style={{ gap: "2cqw" }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- ảnh thường để html-to-image chụp được */}
        <img src="/images/logo-paper2pro-mark.png" alt="" style={{ width: "9cqw", height: "auto" }} />
        <span style={{ fontFamily: "var(--font-brand)", fontWeight: 800, fontSize: "6.2cqw", letterSpacing: "-0.02em" }}>
          <span style={{ color: C.pos }}>Paper</span>2Pro
        </span>
      </div>
      {/* Thân thẻ: giải, biệt danh, hạng, ROI */}
      <div className="relative flex flex-1 flex-col justify-center" style={{ gap: story ? "7cqw" : "2.2cqw" }}>
        <div className="flex flex-col" style={{ gap: u(0.8) }}>
          <span style={{ fontSize: u(4.2), color: C.muted }}>{shareContest(c)}</span>
          <span className="truncate" style={{ fontSize: u(6), fontWeight: 700 }}>{c.nickname}</span>
        </div>
        <span className="inline-flex w-fit items-center"
          style={{ gap: u(1.4), fontSize: u(3.8), fontWeight: 700, color: C.gold, padding: `${u(1.2)} ${u(3)}`,
            borderRadius: "999px", border: "1px solid rgba(245, 192, 74, 0.45)", background: "rgba(245, 192, 74, 0.12)" }}>
          <Medal style={{ width: u(4.4), height: u(4.4) }} strokeWidth={2} aria-hidden="true" />
          {shareStanding(c)}
        </span>
        <div className="flex flex-col">
          <span style={{ fontSize: u(3.6), color: C.muted }}>ROI</span>
          <span style={{ fontSize: u(16), lineHeight: 1.05, fontWeight: 700, fontVariantNumeric: "tabular-nums", letterSpacing: "-0.02em",
            color: roiColor, textShadow: `0 0 6cqw ${roiColor}40` }}>{fmtPct(c.roi_pct)}</span>
          <span style={{ fontSize: u(3.6), color: C.muted, marginTop: u(1) }}>
            sau {fmtInt(c.sessions)} phiên · Tính tới {fmtDate(c.day)}
          </span>
        </div>
      </div>
      {/* Chân thẻ: khẩu hiệu và miễn trừ */}
      <div className="relative flex flex-col" style={{ gap: "0.8cqw", borderTop: `1px solid ${C.line}`, paddingTop: "3cqw" }}>
        <span style={{ fontSize: "3.4cqw", fontWeight: 600, color: C.fg }}>Luyện tập đầu tư chứng khoán không rủi ro</span>
        <span style={{ fontSize: "2.6cqw", color: C.muted }}>{SHARE_DISCLAIMER}</span>
      </div>
    </div>
    </div>
  );
}

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

export function SharePreviewModal({ card, onClose }: { card: ShareCard; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const artRef = useRef<HTMLDivElement>(null);
  const [ratio, setRatio] = useState<ShareRatio>("1-1");
  const [busy, setBusy] = useState(false);
  const [flat, setFlat] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const d = dialogRef.current;
    if (d && !d.open) d.showModal();
  }, []);

  async function download() {
    const node = artRef.current;
    if (!node) return;
    setBusy(true);
    setError(null);
    try {
      const { toPng } = await import("html-to-image");
      await document.fonts.ready;
      setFlat(true);
      await nextFrame();
      const opts = { pixelRatio: EXPORT_WIDTH / node.offsetWidth };
      await toPng(node, opts);           // lần đầu nạp font và ảnh vào bản chụp, lần sau mới đủ
      const url = await toPng(node, opts);
      const a = document.createElement("a");
      a.href = url;
      a.download = `thanh-tich-giai-dau-${ratio}.png`;
      a.click();
    } catch {
      setError("Không tạo được ảnh. Thử lại, hoặc mở link chia sẻ để lưu ảnh.");
    } finally {
      setFlat(false);
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialogRef} aria-labelledby="share-preview-h" onClose={onClose}
      onClick={(e) => { if (e.target === dialogRef.current) dialogRef.current?.close(); }}
      className="m-auto w-[960px] max-w-[calc(100vw-32px)] overflow-hidden rounded-2xl border border-line bg-surface p-0 text-sm text-fg backdrop:bg-black/70">
      <div className="flex max-h-[calc(100dvh-32px)] flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <h2 id="share-preview-h" className="m-0 text-base font-semibold">Chia sẻ thành tích giải đấu</h2>
          <button type="button" aria-label="Đóng" onClick={() => dialogRef.current?.close()}
            className="inline-flex size-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-fg">
            <X className="size-5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
        <div className="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-[minmax(0,1fr)_320px]">
          {/* Khu xem trước: nền lưới mờ, thẻ ở giữa; cao cố định trên màn rộng để đổi tỷ lệ không làm nhảy popup */}
          <div className="relative flex items-center justify-center bg-sunken px-5 py-8 md:h-[560px]"
            style={{
              backgroundImage: "linear-gradient(var(--color-line) 1px, transparent 1px), linear-gradient(90deg, var(--color-line) 1px, transparent 1px)",
              backgroundSize: "24px 24px", backgroundPosition: "center",
            }}>
            <ShareArt c={card} ratio={ratio} flat={flat} nodeRef={artRef} />
          </div>
          <div className="flex flex-col gap-5 border-line p-5 max-md:border-t md:border-l">
            <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
              <legend className="mb-2 p-0 text-xs font-semibold tracking-[0.08em] text-muted uppercase">Tỷ lệ ảnh</legend>
              {RATIOS.map((r) => {
                const on = r.id === ratio;
                return (
                  <label key={r.id}
                    className={cx("flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-3 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-pos",
                      on ? "border-pos/60 bg-pos/10" : "border-line hover:border-line-strong")}>
                    <input type="radio" name="share-ratio" value={r.id} checked={on} onChange={() => setRatio(r.id)} className="sr-only" />
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-sunken" aria-hidden="true">
                      <span className={cx("rounded-[3px] border-2", r.frame, on ? "border-pos" : "border-muted")} />
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className={cx("font-semibold", on && "text-pos")}>{r.label}</span>
                      <span className="text-xs text-muted">{r.hint}</span>
                    </span>
                  </label>
                );
              })}
            </fieldset>
            <div className="mt-auto flex flex-col gap-2">
              <button type="button" onClick={download} disabled={busy}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-pos px-4 text-[15px] font-semibold text-on-pos transition-colors hover:bg-pos-hover disabled:opacity-60">
                <Download className="size-5" strokeWidth={2} aria-hidden="true" />
                {busy ? "Đang tạo ảnh…" : "Tải ảnh PNG"}
              </button>
              <CopyButton href={shareHref(card.token)} labels={["Sao chép liên kết chia sẻ", "✓ Đã sao chép"]}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-line-strong px-4 font-medium text-fg transition-colors hover:border-muted" />
              <p role={error ? "alert" : undefined} className={cx("m-0 min-h-5 text-xs", error ? "text-neg" : "text-muted")}>
                {error ?? `Ảnh PNG rộng ${fmtInt(EXPORT_WIDTH)} px, chỉ có số liệu trên thẻ.`}
              </p>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}
