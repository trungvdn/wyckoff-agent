// Nhịp học: chuỗi ngày học và lịch 16 tuần, mỗi ô một ngày. Số liệu do server đếm (`rhythm` của /api/journey).
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtInt } from "@/lib/format";
import type { JourneyRhythm } from "@/lib/types";

const DAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const DAY_MS = 86_400_000;
const tone = (n: number) => (n === 0 ? "bg-raised" : n === 1 ? "bg-journey-part" : "bg-pos-hover");

/** Ngày thứ i kể từ `start`, tính theo UTC để không lệch ngày theo múi giờ của máy. */
const dayAt = (start: string, i: number) => new Date(Date.parse(`${start}T00:00:00Z`) + i * DAY_MS).toISOString().slice(0, 10);

function Figure({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className="m-0 text-[26px] leading-tight font-semibold text-fg tabular-nums">{fmtInt(value)} ngày</dd>
    </div>
  );
}

export function StudyRhythm({ streak, rhythm }: { streak: number; rhythm: JourneyRhythm }) {
  const { start, counts } = rhythm;
  const weeks = Math.ceil(counts.length / 7);
  const months = Array.from({ length: weeks }, (_, w) => Number(dayAt(start, w * 7).slice(5, 7)));
  // Nhãn tháng ở tuần đầu của tháng; tuần đầu tiên của lịch chỉ có nhãn khi tháng đó còn tuần sau (tránh hai nhãn dính nhau)
  const showMonth = (w: number) => (w === 0 ? months[1] === months[0] : months[w] !== months[w - 1]);
  return (
    <section aria-labelledby="nhip-hoc" className="min-w-0">
      <h2 id="nhip-hoc" className="m-0 text-2xl leading-tight font-semibold tracking-tight text-fg">Nhịp học</h2>
      <p className="mt-1 mb-0 text-sm text-muted">Ngày bạn học xong bài, làm quiz hoặc thực hành trong {fmtInt(weeks)} tuần qua.</p>
      <dl className="mt-4 mb-0 flex flex-wrap gap-x-8 gap-y-3">
        <Figure value={streak} label="Chuỗi hiện tại" />
        <Figure value={rhythm.best_streak} label="Chuỗi dài nhất" />
        <Figure value={rhythm.active_days} label="Số ngày có học" />
      </dl>
      {rhythm.active_days === 0 ? (
        <p className="mt-5 mb-0 text-sm text-fg-2">Chưa có ngày học nào trong khoảng này. Học xong một bài hoặc làm một quiz là ô hôm nay sáng lên.</p>
      ) : null}
      <div aria-hidden="true" className="mt-5 grid gap-[3px] text-xs leading-none text-muted sm:gap-1" style={{ gridTemplateColumns: `24px repeat(${weeks}, minmax(0, 1fr))` }}>
        <span />
        {months.map((m, w) => <span key={w} className="h-4 whitespace-nowrap">{showMonth(w) ? `T${m}` : ""}</span>)}
        {DAYS.map((d, r) => (
          <div key={d} className="contents">
            <span className="self-center">{r % 2 === 0 ? d : ""}</span>
            {months.map((_, w) => {
              const i = w * 7 + r;
              const n = counts[i];
              if (n === undefined) return <span key={w} />;
              return (
                <span key={w} title={`${d} ${fmtDate(dayAt(start, i))}: ${n ? `${fmtInt(n)} hoạt động` : "không học"}`}
                  className={cx("aspect-square rounded-[3px]", tone(n), i === counts.length - 1 && "ring-2 ring-fg ring-offset-2 ring-offset-bg")} />
              );
            })}
          </div>
        ))}
      </div>
      <p aria-hidden="true" className="mt-3 mb-0 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted">
        Mỗi ngày
        {[["không học", 0], ["1 hoạt động", 1], ["từ 2 hoạt động", 2]].map(([text, n]) => (
          <span key={text} className="flex items-center gap-1.5"><span className={cx("size-3 rounded-[3px]", tone(Number(n)))} />{text}</span>
        ))}
      </p>
    </section>
  );
}
