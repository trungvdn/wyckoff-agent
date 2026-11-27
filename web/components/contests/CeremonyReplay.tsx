// Đường vào bản xem lại lễ trao giải (#86): lễ đã kết thúc thì trang lễ `/giai-dau/<mã>/le-trao-giai` chạy lại kịch bản
// theo đồng hồ trình duyệt (Phát, Dừng, nhảy đoạn; components/hall/). Thẻ ở trang chi tiết giải, nút icon ở bảng Các mùa
// giải đã qua. Lễ bị hủy hoặc chưa có lịch thì không có.
import { PlayCircle } from "lucide-react";
import Link from "next/link";
import { cx } from "@/components/ui/Card";
import { fmtDateTime, fmtMinSec } from "@/lib/format";
import { ceremonyHref } from "@/lib/market";
import type { Ceremony } from "@/lib/types";
import { linkBtn } from "./contestUi";

/** Thẻ "Lễ trao giải đã diễn ra" kèm nút Xem lại, thay chỗ banner lễ sau khi lễ kết thúc */
export function CeremonyReplayCard({ c }: { c: Ceremony }) {
  return (
    <section aria-label="Xem lại lễ trao giải"
      className="flex flex-col gap-3 rounded-xl border border-medal-gold/40 bg-linear-to-r from-medal-gold/10 to-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-3">
        <PlayCircle className="size-8 shrink-0 text-medal-gold" strokeWidth={1.5} aria-hidden="true" />
        <div className="min-w-0">
          <p className="m-0 text-sm font-semibold">Lễ trao giải đã diễn ra</p>
          <p className="m-0 text-[13px] text-muted">
            <span className="font-mono tabular-nums">{fmtDateTime(c.starts_at)}</span> · dài <span className="font-mono tabular-nums">{fmtMinSec(c.duration_s)}</span> · xem lại có nhạc, thuyết minh và nhảy tới từng giải
          </p>
        </div>
      </div>
      <Link href={ceremonyHref(c.code)}
        className={cx(linkBtn, "flex-none justify-center gap-2 border border-medal-gold/50 text-medal-gold hover:bg-medal-gold/10")}>
        <PlayCircle className="size-4" strokeWidth={2} aria-hidden="true" />
        Xem lại lễ trao giải
      </Link>
    </section>
  );
}

/** Nút icon "Xem lại lễ" trong một dòng bảng: dừng lan sự kiện để không mở trang chi tiết của dòng */
export function CeremonyReplayIcon({ code, name }: { code: string; name: string }) {
  return (
    <Link href={ceremonyHref(code)} title="Xem lại lễ trao giải" aria-label={`Xem lại lễ trao giải ${name}`}
      onClick={(e) => e.stopPropagation()}
      className="inline-grid size-8 place-items-center rounded-lg text-medal-gold transition-colors hover:bg-medal-gold/10">
      <PlayCircle className="size-[18px]" strokeWidth={2} aria-hidden="true" />
    </Link>
  );
}
