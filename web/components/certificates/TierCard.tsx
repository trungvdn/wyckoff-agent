// Thẻ một cấp chứng nhận (#104): nhóm tiêu chí có thanh tiến độ và link luyện tập, ô bài thi tổng hợp, nút theo trạng thái.
// Đã cấp: viền sáng xanh ngọc (Cấp 1, 2) hoặc vàng kim (Cấp 3), con dấu "Đã cấp chứng nhận" đóng xuống góc thẻ.
import { ArrowRight, ClipboardCheck, Lock } from "lucide-react";
import Link from "next/link";
import { cx } from "@/components/ui/Card";
import { fmtDateTime } from "@/lib/format";
import { certExamHref } from "@/lib/market";
import type { CertTier } from "@/lib/types";
import { CertStamp, Sprout, tone } from "./parts";

export function TierCard({ tier, preview, onOpen }: { tier: CertTier; preview: boolean; onOpen: () => void }) {
  const t = tone(tier.level);
  const cert = tier.certificate;
  const ready = tier.ready && !cert;
  const accent = cert || ready ? t.text : "text-muted";
  const exam = tier.exam;
  const examStatus = cert ? `Đạt ${cert.exam_score}/100`
    : !tier.ready ? "Mở khi đủ tiêu chí"
      : exam.open ? "Đang làm dở"
        : exam.retry_at ? `Thi lại từ ${fmtDateTime(exam.retry_at)}`
          : exam.attempts_left <= 0 ? "Hết lượt trong 7 ngày" : "Sẵn sàng thi";
  const pill = cert ? "Đã cấp chứng nhận" : ready ? "Chờ bài thi" : "Đang luyện tập";
  const examHref = `${certExamHref(tier.level)}${preview ? "?xem-truoc=1" : ""}`;

  return (
    <article id={`cap-${tier.level}`} aria-labelledby={`cap-${tier.level}-h`}
      className={cx("relative flex flex-col gap-5 overflow-x-clip rounded-2xl border p-5 sm:p-6", tier.level === 3 && "lg:col-span-2",
        cert ? cx(t.border, t.glow, "bg-gradient-to-b from-surface to-sunken") : "border-line bg-surface")}>
      <div className="flex items-center justify-between gap-2">
        <span className={cx("text-xs font-semibold tracking-[0.08em]", accent)}>CẤP {tier.level}</span>
        <span className={cx("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold",
          cert ? cx(t.soft, t.text) : ready ? "bg-event-soft text-event" : "bg-raised text-muted")}>
          {!cert && !ready && tier.level === 3 && <Lock aria-hidden="true" className="size-3" />}{pill}
        </span>
      </div>
      {/* Con dấu nằm trong hàng tiêu đề (không chồng lên tên cấp); card hẹp thì xuống dòng dưới tên */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="flex min-w-0 flex-1 basis-56 items-center gap-3.5">
          <span className={cx("flex size-13 shrink-0 items-center justify-center rounded-full border-2 bg-sunken", cert || ready ? t.border : "border-line-strong", accent)}>
            <Sprout className="size-6" />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 id={`cap-${tier.level}-h`} className="m-0 font-cert-serif text-xl leading-tight font-bold">{tier.name}</h2>
            <span className="text-sm text-muted italic">{tier.en}</span>
          </div>
        </div>
        {cert && <CertStamp level={tier.level} code={cert.code} className="my-1 shrink-0" />}
      </div>

      <div className="grid gap-x-7 gap-y-5 sm:grid-cols-[repeat(auto-fit,minmax(280px,1fr))]">
        {tier.groups.map((g) => (
          <section key={g.title} className="flex flex-col gap-3">
            <h3 className="m-0 border-b border-line pb-1.5 text-xs font-semibold tracking-[0.06em] text-muted uppercase">{g.title}</h3>
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {g.criteria.map((c) => (
                <li key={c.id} className="flex flex-col gap-1.5">
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="leading-snug text-fg-2">{c.label}</span>
                    <span className={cx("font-semibold whitespace-nowrap tabular-nums", c.done ? "text-pos" : "text-fg")}>{c.value}</span>
                  </div>
                  <span role="progressbar" aria-label={c.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(c.pct)}
                    className="block h-1.5 overflow-hidden rounded-full bg-line">
                    <span className={cx("block h-full rounded-full transition-[width] duration-500", c.done ? "bg-pos" : "bg-journey-gold")} style={{ width: `${c.pct}%` }} />
                  </span>
                  {!c.done && (
                    <Link href={c.path} className="inline-flex w-fit items-center gap-1 text-xs font-semibold text-cta hover:text-cta-hover">
                      Đi luyện tập ngay <ArrowRight aria-hidden="true" className="size-3.5" />
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <div className={cx("flex items-center justify-between gap-3 rounded-xl bg-sunken px-4 py-3.5",
        ready ? "border border-event-dim" : "border border-dashed border-line-strong")}>
        <div className="flex min-w-0 items-center gap-3">
          <ClipboardCheck aria-hidden="true" className={cx("size-5 shrink-0", cert ? "text-pos" : ready ? "text-event" : "text-faint")} />
          <div className="flex min-w-0 flex-col gap-0.5">
            <strong className="text-sm">Bài thi tổng hợp Cấp {tier.level}</strong>
            <span className="text-xs text-muted">{exam.rule}</span>
          </div>
        </div>
        <span className={cx("text-right text-sm font-bold tabular-nums", cert ? "text-pos" : ready ? "text-event" : "text-faint")}>{examStatus}</span>
      </div>

      <div className="mt-auto">
        {cert ? (
          <button type="button" onClick={onOpen}
            className={cx("flex h-11 w-full cursor-pointer items-center justify-center rounded-lg font-bold text-cert-deep transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2", t.bg)}>
            Xem &amp; Tải Chứng Nhận
          </button>
        ) : ready && exam.can_start ? (
          <Link href={examHref}
            className={cx("flex h-11 w-full items-center justify-center gap-1.5 rounded-lg border font-bold transition hover:bg-raised", t.border, t.text)}>
            {exam.open ? "Tiếp tục bài thi" : `Vào thi Cấp ${tier.level}`}<ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        ) : (
          <div className="flex h-11 items-center justify-center rounded-lg border border-line-strong px-3 text-center text-sm text-muted">
            {tier.ready ? examStatus : `Còn ${tier.remaining} tiêu chí trước khi được thi`}
          </div>
        )}
      </div>
    </article>
  );
}
