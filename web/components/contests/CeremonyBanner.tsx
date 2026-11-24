"use client";

// Băng rôn lễ trao giải (#86 bước 7c): giờ lễ, đếm ngược, nút Nhắc tôi, link vào trang lễ. Dùng ở trang Giải đấu và
// trang chi tiết giải. Đếm ngược chỉ chạy sau khi trang hiện ở trình duyệt (tránh lệch với bản dựng ở server).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { errMessage } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { setCeremonyRsvp } from "@/lib/api";
import { CEREMONY_COLORS } from "@/lib/ceremony";
import { fmtCountdown, fmtInt, fmtWhen } from "@/lib/format";
import { ceremonyHref } from "@/lib/market";
import type { Ceremony } from "@/lib/types";

/** Mili giây tới `iso`, cập nhật mỗi giây; null trước khi trang hiện ở trình duyệt. Hết giờ thì làm mới dữ liệu trang. */
export function useCountdown(iso: string): number | null {
  const router = useRouter();
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const target = Date.parse(iso);
    let fired = false;
    const tick = () => {
      const ms = target - Date.now();
      setLeft(ms);
      if (ms <= 0 && !fired) {
        fired = true;
        router.refresh();
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [iso, router]);
  return left;
}

/** Nút Nhắc tôi; người thắng luôn được nhắc nên không cần bấm. */
export function RsvpButton({ c, onChange }: { c: Ceremony; onChange?: (c: Ceremony) => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (c.status !== "scheduled") return null;
  if (c.winner) return <span className="text-sm text-muted">Bạn có tên nhận giải: sẽ được nhắc trước 60 phút.</span>;

  async function toggle() {
    setBusy(true);
    setError(null);
    try {
      const r = await setCeremonyRsvp(c.code, !c.rsvp);
      onChange?.(r.ceremony);
      router.refresh();
    } catch (err) {
      setError(errMessage(err, "Không lưu được.").message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button variant={c.rsvp ? "ghost" : undefined} aria-pressed={c.rsvp} disabled={busy} onClick={() => void toggle()}>
        {c.rsvp ? "Bỏ nhắc" : "Nhắc tôi"}
      </Button>
      {c.rsvp && <span className="text-sm text-muted">Sẽ nhắc qua email, Telegram 60 phút trước giờ lễ.</span>}
      {error && <span role="alert" className="text-sm text-neg">{error}</span>}
    </span>
  );
}

export function CeremonyBanner({ c, link = true }: { c: Ceremony; link?: boolean }) {
  const left = useCountdown(c.status === "scheduled" ? c.starts_at : c.ends_at);
  const col = CEREMONY_COLORS[c.palette] ?? CEREMONY_COLORS["tim-hong"];
  const live = c.status === "live";
  return (
    <section
      aria-label={`Lễ trao giải ${c.name}`}
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3.5 sm:px-5"
      style={{ background: `linear-gradient(110deg, ${col.from}, ${col.to})`, color: col.text, boxShadow: `inset 0 0 0 1px ${col.glow}55` }}
    >
      <div className="min-w-0">
        <p className="m-0 text-xs font-semibold tracking-[0.14em] uppercase opacity-80">{live ? "Đang diễn ra" : "Lễ trao giải"}</p>
        <p className="m-0 text-base font-semibold">{c.title} · {c.name}</p>
        <p className="m-0 text-sm opacity-85">
          {fmtWhen(c.starts_at)}
          {left != null && (live ? ` · kết thúc sau ${fmtCountdown(left)}` : ` · còn ${fmtCountdown(left)}`)}
          {` · ${fmtInt(c.rsvp_count)} người sẽ được nhắc`}
        </p>
      </div>
      <div className={cx("flex flex-wrap items-center gap-2 rounded-lg bg-surface/95 p-1.5 text-fg")}>
        <RsvpButton c={c} />
        {link && (
          <Link href={ceremonyHref(c.code)} className="inline-flex h-11 items-center rounded-lg px-[18px] text-sm font-semibold whitespace-nowrap text-pos hover:bg-raised">
            {live ? "Vào hội trường" : "Xem lễ"}
          </Link>
        )}
      </div>
    </section>
  );
}
