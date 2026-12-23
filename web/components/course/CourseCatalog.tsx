"use client";

import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { LockIcon } from "@/components/billing/PlanRequired";
import { SetStatus } from "@/components/layout/StatusContext";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { retryProgress, useCoursesProgress, useProgressStatus, type ProgressStatus } from "@/lib/course";
import { fmtDuration, fmtInt } from "@/lib/format";
import { CERT_HREF, PAPER_BOARD_HREF, STOCKS_HREF, chapterHref, courseHref, exercisesHref, lessonHref } from "@/lib/market";
import type { CertificatesView, CourseSummary, CourseSummaryLesson } from "@/lib/types";
import { courseState, lessonShort, type CourseState } from "./courseState";
import { LessonFinder } from "./LessonFinder";
import { LessonStrip } from "./LessonStrip";
import { ghostBtn, ProgressBar, ProgressError } from "./parts";
import { ResumeHero, ResumeHeroSkeleton } from "./ResumeHero";
import { UpcomingCourses } from "./UpcomingCourses";

type State = CourseState<CourseSummaryLesson>;

const textLink = "inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-pos-hover underline-offset-4 hover:underline";

/** Hình bìa (khung hình lấy từ video của khóa) và chỗ dùng kiến thức vừa học trong app; khóa chưa khai báo thì không hiện. */
const COURSE_EXTRA: Record<string, { image: string; alt: string; use: { text: string; href: string; label: string }; exam: string }> = {
  "nhap-mon": {
    image: "/images/courses/nhap-mon.jpg",
    alt: "Khung hình trong video bài 3.3: thân nến và bóng nến",
    use: { text: "Đặt lệnh bằng vốn ảo", href: PAPER_BOARD_HREF, label: "Đầu tư giả lập" },
    exam: "Có trong đề thi Cấp 3",
  },
  "co-ban": {
    image: "/images/courses/co-ban.jpg",
    alt: "Khung hình trong video bài 2.3: tính lợi nhuận thuần của một công ty giả định",
    use: { text: "Đọc báo cáo tài chính của từng mã", href: STOCKS_HREF, label: "Phân tích cơ bản" },
    exam: "Dẫn tới bài thi Cấp 1",
  },
  wyckoff: {
    image: "/images/courses/wyckoff.jpg",
    alt: "Khung hình trong video bài 1.4: giá đi ngang và khối lượng, số liệu minh họa",
    use: { text: "Đánh dấu SC, Spring, SOS, UTAD trên biểu đồ", href: exercisesHref("wyckoff"), label: "Bài tập trên biểu đồ" },
    exam: "Dẫn tới bài thi Cấp 2",
  },
};

function CourseRow({ course, state, status }: { course: CourseSummary; state: State; status: ProgressStatus }) {
  const ready = status === "ready";
  const extra = COURSE_EXTRA[course.id];
  const videos = course.lessons.filter((x) => x.video).length;
  const questions = course.lessons.reduce((n, x) => n + x.quiz, 0) + course.chapter_list.reduce((n, c) => n + c.quiz, 0);
  const facts = [
    { value: fmtInt(course.total_lessons), unit: "bài" },
    { value: fmtDuration(course.minutes), unit: "" },
    ...(videos ? [{ value: fmtInt(videos), unit: "video" }] : []),
    ...(questions ? [{ value: fmtInt(questions), unit: "câu quiz" }] : []),
  ];
  const cta = !ready ? "Vào học" : state.finished ? "Ôn lại" : state.started && state.next ? `Học tiếp ${lessonShort(state.next)}` : "Bắt đầu học";
  return (
    <article className="grid gap-6 border-t border-line py-7 wide:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] wide:gap-12 wide:py-10">
      <div className="min-w-0 self-start wide:sticky wide:top-28">
        {extra && (
          <Link href={courseHref(course.id)} tabIndex={-1} className="group mb-5 block overflow-hidden rounded-xl border border-line bg-sunken">
            <Image src={extra.image} alt={extra.alt} width={1280} height={475} sizes="(max-width: 1080px) 100vw, 560px"
              className="block h-auto w-full transition-transform duration-500 motion-safe:group-hover:scale-[1.02]" />
          </Link>
        )}
        <h3 className="m-0 text-2xl leading-tight font-semibold tracking-tight text-fg">
          <Link href={courseHref(course.id)} className="inline-flex min-h-11 items-center hover:text-pos-hover">{course.title}</Link>
        </h3>
        <p className="m-0 mt-2.5 max-w-[62ch] text-[15px] leading-relaxed text-fg-2">{course.description}</p>
        <ul className="m-0 mt-3 mb-4 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-sm text-muted">
          {facts.map((f) => <li key={f.unit}><b className="font-semibold text-fg">{f.value}</b> {f.unit}</li>)}
        </ul>
        {status === "loading" ? <Skeleton className="h-11 w-52 rounded-lg" /> : state.next && (
          <Link href={lessonHref(course.id, state.next.id)} className={ghostBtn}>{cta}<ArrowRight size={16} aria-hidden="true" /></Link>
        )}
      </div>
      <div className="min-w-0">
        <ol className="m-0 list-none p-0">
          {course.chapter_list.map((ch) => {
            const n = course.lessons.filter((x) => x.chapter === ch.number && state.done.has(x.id)).length;
            return (
              <li key={ch.number} className="border-line not-first:border-t">
                <Link href={chapterHref(course.id, ch.number)}
                  className="-mx-2.5 grid min-h-12 grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-x-3.5 gap-y-1.5 rounded-lg px-2.5 py-2 transition-colors hover:bg-raised sm:grid-cols-[1.25rem_minmax(0,1fr)_minmax(70px,26%)_4.5rem]">
                  <span className="text-sm text-muted">{fmtInt(ch.number)}</span>
                  <span className="flex min-w-0 items-center gap-2 text-[15px] leading-snug text-fg">
                    <span className="min-w-0">{ch.title}</span>
                    {ch.locked && <><LockIcon size={14} className="flex-none" /><span className="sr-only">Cần gói dịch vụ</span></>}
                  </span>
                  <span className="max-sm:col-span-2 max-sm:col-start-2 max-sm:row-start-2"><ProgressBar value={ready ? n : 0} total={ch.lessons} /></span>
                  <span className="text-right text-sm whitespace-nowrap text-muted">{ready ? `${fmtInt(n)}/` : ""}{fmtInt(ch.lessons)} bài</span>
                </Link>
              </li>
            );
          })}
        </ol>
        {extra && (
          <dl className="m-0 mt-4 grid gap-x-7 gap-y-4 border-t border-line pt-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-[13px] text-muted">Dùng ngay</dt>
              <dd className="m-0 text-fg">{extra.use.text}</dd>
              <dd className="m-0"><Link href={extra.use.href} className={textLink}>{extra.use.label}<ArrowRight size={14} aria-hidden="true" /></Link></dd>
            </div>
            <div>
              <dt className="text-[13px] text-muted">Đích đến</dt>
              <dd className="m-0 text-fg">{extra.exam}</dd>
              <dd className="m-0"><Link href={CERT_HREF} className={textLink}>Chứng nhận năng lực<ArrowRight size={14} aria-hidden="true" /></Link></dd>
            </div>
          </dl>
        )}
      </div>
    </article>
  );
}

/** Ba cấp chứng nhận (#104): nội dung bài thi, thời gian và điểm đạt lấy từ API, không chép tay. */
function Certificates({ view }: { view: CertificatesView | null }) {
  return (
    <section aria-labelledby="chung-nhan" className="min-w-0">
      <h2 id="chung-nhan" className="m-0 text-xl font-semibold tracking-tight text-fg sm:text-2xl">Thi lấy chứng nhận</h2>
      {view ? (
        <ul className="m-0 mt-3 list-none p-0">
          {view.tiers.map((t) => (
            <li key={t.level} className="grid min-h-20 gap-x-6 gap-y-1 border-line py-3.5 not-first:border-t sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
              <div className="min-w-0">
                <h3 className="m-0 text-[15px] font-semibold text-fg">Cấp {fmtInt(t.level)}</h3>
                <p className="m-0 text-sm text-fg-2">{t.exam.content}</p>
              </div>
              <p className="m-0 text-sm text-muted sm:text-right">
                {t.certificate ? <span className="font-semibold text-pos-hover">Đã có chứng nhận</span> : <>{fmtInt(t.exam.minutes)} phút, đạt từ {fmtInt(t.exam.pass_score)} điểm</>}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 mt-3 text-sm text-fg-2">Chưa tải được thông tin bài thi. Mở trang Chứng nhận năng lực để xem.</p>
      )}
      <p className="m-0 mt-1 text-[13px] text-muted">Mỗi cấp có điều kiện học và thực hành cần đạt trước khi vào thi.</p>
      <Link href={CERT_HREF} className={cx(textLink, "mt-1")}>Xem điều kiện từng cấp<ArrowRight size={14} aria-hidden="true" /></Link>
    </section>
  );
}

/** /khoa-hoc: bài đang học dở, dải toàn bộ bài, từng khóa theo lộ trình với tiến độ chương, chứng nhận và khóa đang soạn. */
export function CourseCatalog({ courses, certificates }: { courses: CourseSummary[]; certificates: CertificatesView | null }) {
  const ids = courses.map((c) => c.id);
  const progress = useCoursesProgress(ids);
  const status = useProgressStatus(ids);
  const ready = status === "ready";
  const states = courses.map((c, i) => courseState(c.lessons, progress[i]));
  // API không trả thời điểm mở bài, nên lấy khóa đầu tiên theo lộ trình đang học dở; chưa học gì thì khóa đầu lộ trình
  const underway = states.findIndex((s) => s.started && !s.finished);
  const pick = underway >= 0 ? underway : Math.max(0, states.findIndex((s) => !s.finished));
  const next = states[pick].next;
  const lessons = courses.reduce((n, c) => n + c.total_lessons, 0);
  const minutes = courses.reduce((n, c) => n + c.minutes, 0);
  return (
    <>
      <SetStatus kind="ok" text={`${courses.length} khóa học`} />
      <main className="flex w-full flex-col gap-10 tabular-nums sm:gap-14">
        <div className="flex flex-col gap-6">
          {/* Tên trang đã ở tiêu đề chung (PageTitle): h1 chỉ cho trình đọc màn hình */}
          <h1 className="sr-only">Khóa học</h1>
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <p className="m-0 text-fg-2">Từ cổ phiếu đầu tiên tới đọc cung cầu trên biểu đồ.</p>
            <LessonFinder courses={courses} />
          </div>
          {status === "error" && <ProgressError onRetry={() => retryProgress(ids)} />}
          {status === "loading" ? <ResumeHeroSkeleton /> : <ResumeHero course={courses[pick]} state={states[pick]} fresh={states.every((s) => !s.started)} ready={ready} />}
        </div>
        <section aria-labelledby="dai-bai">
          <LessonStrip
            courses={courses.map((c, i) => ({ id: c.id, title: c.title, done: states[i].done, lessons: c.lessons.map((x) => ({ ...x, video: x.video !== null })) }))}
            nextKey={next ? `${courses[pick].id}/${next.id}` : null}
            ready={ready}
            heading={<h2 id="dai-bai" className="m-0 text-xl font-semibold tracking-tight text-balance text-fg sm:text-2xl">Toàn bộ lộ trình: {fmtInt(lessons)} bài, {fmtDuration(minutes)}</h2>}
          />
        </section>
        <section aria-labelledby="lo-trinh">
          <h2 id="lo-trinh" className="m-0 mb-5 text-xl font-semibold tracking-tight text-fg sm:text-2xl">Các khóa, học theo thứ tự này</h2>
          {courses.map((c, i) => <CourseRow key={c.id} course={c} state={states[i]} status={status} />)}
        </section>
        <div className="grid gap-10 border-t border-line pt-8 wide:grid-cols-2 wide:gap-16">
          <Certificates view={certificates} />
          <UpcomingCourses />
        </div>
      </main>
    </>
  );
}
