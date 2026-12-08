"use client";

// Hồ sơ định giá doanh nghiệp của Cân Định Giá (#103), cột trái 58%: đầu hồ sơ (mã ẩn danh, loại hình, ngành, câu trích
// đặc trưng), khối "Bối cảnh doanh nghiệp" (dấu hiệu định tính từ báo cáo, hiện trung tính để người chơi tự cân) và 4 thẻ
// chỉ số so với ngành. Tạm dừng thì che số liệu. Chiếc cân nằm ở cột phải (LiveScale).
import { Banknote, Building2, Landmark, ScanSearch, TrendingDown, Waves, type LucideIcon } from "lucide-react";
import { cx } from "@/components/ui/Card";
import type { ValuationCase } from "@/lib/games/valuationCases";
import { MetricsBoard } from "./MetricsBoard";

/** Icon theo từ khóa của dấu hiệu: nợ vay, dòng tiền, cổ tức, doanh thu, lợi nhuận... */
function signalIcon(text: string): LucideIcon {
  const t = text.toLowerCase();
  if (/nợ|vay/.test(t)) return Landmark;
  if (/dòng tiền|tiền mặt/.test(t)) return Waves;
  if (/cổ tức|biên|lãi|lợi thế/.test(t)) return Banknote;
  if (/giảm|sụt|thua|lỗ/.test(t)) return TrendingDown;
  return ScanSearch;
}

export function CompanyCard({ c, hidden }: { c: ValuationCase; hidden: boolean }) {
  // "Mã ẩn #A17 · Cỗ máy thép cũ": tách mã và loại hình để mã nổi bật
  const [code, kind] = c.companyAlias.split(" · ");
  return (
    <article aria-label={`Doanh nghiệp ${c.companyAlias}`} className="game-card flex animate-game-rise flex-col overflow-hidden rounded-xl">
      <header className="relative flex items-start gap-3 border-b border-line px-3 py-3 sm:px-4">
        <span aria-hidden className="pointer-events-none absolute -top-10 -left-6 size-32 rounded-full bg-verdict-fair/10 blur-2xl" />
        <span className="relative grid size-11 shrink-0 place-items-center rounded-xl border border-verdict-fair/40 bg-verdict-fair/10 text-verdict-fair">
          <Building2 className="size-5" aria-hidden />
        </span>
        <div className="relative min-w-0 flex-1">
          <p className="m-0 font-mono text-xs font-bold tracking-wide text-verdict-fair uppercase">{code}</p>
          <p className="m-0 text-lg leading-tight font-bold text-fg">{kind ?? c.companyAlias}</p>
          <p className="m-0 mt-0.5 text-xs text-muted">Ngành: <span className="text-fg-2">{c.industry}</span></p>
        </div>
      </header>

      <div className={cx("flex flex-col gap-3 px-3 py-3 sm:px-4", hidden && "invisible")}>
        <blockquote className="m-0 border-l-2 border-medal-gold/60 pl-3 text-[13px] leading-snug text-fg-2 italic">“{c.teaser}”</blockquote>

        <section aria-label="Bối cảnh doanh nghiệp" className="rounded-xl border border-game-accent/25 bg-game-accent/5 px-3 py-2.5">
          <p className="m-0 mb-1.5 flex items-center gap-1.5 text-xs font-bold tracking-wide text-game-accent uppercase">
            <ScanSearch className="size-3.5" aria-hidden /> Bối cảnh doanh nghiệp
          </p>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {c.signals.map((s) => {
              const Icon = signalIcon(s);
              return (
                <li key={s} className="flex items-start gap-2 text-[13px] leading-snug text-fg">
                  <span className="mt-px grid size-5 shrink-0 place-items-center rounded-md bg-raised text-fg-2"><Icon className="size-3" aria-hidden /></span>
                  {s}
                </li>
              );
            })}
          </ul>
        </section>

        <MetricsBoard c={c} />
      </div>
    </article>
  );
}
