import Link from "next/link";
import { SetStatus } from "@/components/layout/StatusContext";
import { Card, Eyebrow } from "@/components/ui/Card";
import { COURSE_HREF, courseHref, exerciseHref } from "@/lib/market";
import type { ExerciseListItem, ExerciseSet } from "@/lib/types";

function AttemptLine({ x }: { x: ExerciseListItem }) {
  const a = x.attempt;
  if (!a) return <p className="m-0 text-[13px] text-muted">Chưa làm · {x.bars} phiên</p>;
  const engine = a.matched + a.missed;
  return (
    <p className="m-0 text-[13px] text-muted">
      Lần gần nhất: khớp <span className="text-pos">{a.matched}</span>/{engine} sự kiện của engine
      {a.extra > 0 ? ` · ${a.extra} dấu engine không ghi nhận` : ""} · {a.count} lần nộp
    </p>
  );
}

const SET_NOTE: Record<ExerciseSet["id"], string> = {
  "tich-luy": "Đánh dấu Selling Climax (SC), Spring và Sign of Strength (SOS) của vùng tích lũy.",
  "phan-phoi": "Đánh dấu Buying Climax (BC), Upthrust After Distribution (UTAD) và Sign of Weakness (SOW) của vùng phân phối. Dấu UTAD được so với cả UT và UTAD của engine.",
};

/** /khoa-hoc/<khóa>/bai-tap: danh sách đề đánh dấu sự kiện, chia bộ tích lũy (#45) và phân phối (#55). */
export function ExerciseList({ courseId, courseTitle, sets, items }: { courseId: string; courseTitle: string; sets: ExerciseSet[]; items: ExerciseListItem[] }) {
  return (
    <>
      <SetStatus kind="ok" text={`${items.length} bài tập`} />
      <main className="flex flex-col gap-4 sm:gap-5">
        <Card className="gap-2">
          <nav aria-label="Vị trí" className="text-[13px] text-muted">
            <Link href={COURSE_HREF} className="hover:text-fg">Khóa học</Link>
            {" / "}
            <Link href={courseHref(courseId)} className="hover:text-fg">{courseTitle}</Link>
            {" / "}Bài tập
          </nav>
          <h1 className="m-0 text-2xl font-semibold text-fg">Bài tập đánh dấu sự kiện</h1>
          <p className="m-0 max-w-2xl leading-relaxed text-fg-2">
            Mỗi bài là một đoạn biểu đồ ngày của một cổ phiếu, đã ẩn mã và ngày. Đánh dấu các sự kiện Wyckoff rồi nộp để so với các sự kiện engine
            ghi nhận và kết luận của lớp đánh giá lại.
          </p>
          <p className="m-0 text-[13px] text-muted">
            Kết quả là mức khớp với engine, không phải đáp án đúng hay sai: engine cũng có thể nhận diện nhầm.
          </p>
        </Card>
        {sets.map((s) => {
          const own = items.filter((x) => x.set === s.id);
          if (!own.length) return null;
          return (
            <section key={s.id} aria-labelledby={`ex-set-${s.id}`} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <h2 id={`ex-set-${s.id}`} className="m-0 text-lg font-semibold text-fg">
                  {s.title} <span className="font-mono text-sm font-normal text-muted">· {s.kinds.join(", ")} · {own.length} bài</span>
                </h2>
                <p className="m-0 max-w-2xl text-[13px] leading-relaxed text-fg-2">{SET_NOTE[s.id]}</p>
              </div>
              <ol className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 sm:gap-5 wide:grid-cols-3">
                {own.map((x) => (
                  <li key={x.id}>
                    <Link href={exerciseHref(courseId, x.id)} className="block h-full rounded-xl outline-offset-2">
                      <Card className="h-full gap-2 transition-colors hover:border-muted">
                        <Eyebrow>{x.attempt ? "Đã làm" : "Chưa làm"}</Eyebrow>
                        <p className="m-0 text-base font-semibold text-fg">{x.title}</p>
                        <AttemptLine x={x} />
                      </Card>
                    </Link>
                  </li>
                ))}
              </ol>
            </section>
          );
        })}
      </main>
    </>
  );
}
