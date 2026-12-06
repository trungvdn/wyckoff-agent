// Vùng Học tập và trò chơi của trang Hôm nay (ít nhấn nhất): giải đấu đang tham gia hoặc sắp mở, tiến độ khóa đầu lộ
// trình với nút Học tiếp và danh sách khóa học.
import Link from "next/link";
import type { ReactNode } from "react";
import { GraduationCap, Trophy } from "lucide-react";
import { signColor } from "@/components/market/trend";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtInt, fmtPct2 } from "@/lib/format";
import { CONTESTS_HREF, COURSE_HREF, contestHref, courseHref, lessonHref } from "@/lib/market";
import { daysBetween, vnToday } from "@/lib/today";
import type { ContestOverviewItem, ContestsOverview, CourseSummary } from "@/lib/types";
import { BUTTON_LINK, Empty, Failed, MoreLink, Rows, SubHead, Tag, TodayCard, type Section, type TodayData } from "./parts";

const ICON = "size-4";

/** Giải nên hiện: đang tham gia và đang diễn ra, rồi sắp mở, rồi đang diễn ra mà chưa tham gia. */
function pickContest(cs: ContestOverviewItem[]): ContestOverviewItem | null {
  return cs.find((c) => c.joined && !c.left && c.status === "running")
    ?? cs.find((c) => c.status === "upcoming")
    ?? cs.find((c) => c.status === "running")
    ?? null;
}

function Stat({ label, children, tone }: { label: string; children: ReactNode; tone?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={cx("m-0 font-mono text-[15px] font-semibold tabular-nums", tone)}>{children}</dd>
    </div>
  );
}

export function ContestCard({ s }: { s: Section<ContestsOverview> }) {
  const title = "Giải đấu";
  const icon = <Trophy className={ICON} />;
  if (!s.ok) return <TodayCard id="today-contest" title={title} icon={icon} tone="quiet"><Failed message={s.error} code={s.code} /></TodayCard>;
  const c = pickContest(s.data.contests);
  let body: ReactNode;
  if (!c) {
    body = <Empty>Chưa có giải đang diễn ra hoặc sắp mở.</Empty>;
  } else if (c.status === "upcoming") {
    const days = daysBetween(vnToday(), c.start_day);
    body = (
      <>
        <p className="m-0 text-[15px] font-semibold">{c.name}</p>
        <p className="m-0 text-[13px] text-fg-2">
          {days > 0 ? <>Bắt đầu sau <span className="font-mono font-semibold text-fg">{fmtInt(days)}</span> ngày ({fmtDate(c.start_day)})</> : <>Bắt đầu {fmtDate(c.start_day)}</>}
          {" · "}{fmtInt(c.entrants)} người đã ghi danh{c.registration_open ? " · đang mở đăng ký" : ""}
        </p>
      </>
    );
  } else {
    const me = c.joined && !c.left ? c.me : null;
    body = (
      <>
        <p className="m-0 text-[15px] font-semibold">{c.name}</p>
        {me ? (
          <dl className="m-0 grid grid-cols-3 gap-x-4">
            <Stat label={me.rank_frozen ? "Thứ hạng (đóng băng)" : "Thứ hạng"}>{me.rank != null ? `${fmtInt(me.rank)}/${fmtInt(me.entrants)}` : "—"}</Stat>
            <Stat label="ROI" tone={signColor(me.roi_pct)}>{fmtPct2(me.roi_pct)}</Stat>
            <Stat label="Phiên">{fmtInt(c.sessions_done)}/{fmtInt(c.sessions)}</Stat>
          </dl>
        ) : (
          <p className="m-0 text-[13px] text-fg-2">Đang diễn ra · {fmtInt(c.entrants)} người · phiên {fmtInt(c.sessions_done)}/{fmtInt(c.sessions)}, kết thúc {fmtDate(c.end_day)}</p>
        )}
        {c.warning && !c.warning.reachable && (
          <p className="m-0 text-[13px] text-event">Chưa đủ {fmtInt(c.warning.required)} phiên có lệnh khớp để nhận giải.</p>
        )}
      </>
    );
  }
  return (
    <TodayCard id="today-contest" title={title} icon={icon} tone="quiet">
      <div className="flex flex-col gap-1.5">{body}</div>
      <div>
        <Link href={c ? contestHref(c.code) : CONTESTS_HREF} className={BUTTON_LINK.ghost}>Vào giải đấu</Link>
      </div>
    </TodayCard>
  );
}

/** Các khóa theo lộ trình (cơ bản trước), mỗi khóa một dòng có số bài. */
function CourseList({ courses }: { courses: CourseSummary[] }) {
  if (!courses.length) return <Empty>Chưa có khóa học nào.</Empty>;
  return (
    <Rows label="Các khóa học">
      {courses.map((c) => (
        <li key={c.id}>
          <Link href={courseHref(c.id)} className="-mx-2 flex min-h-11 items-center justify-between gap-3 rounded-md px-2 hover:bg-raised">
            <span className="flex min-w-0 items-center gap-2">
              <span className="min-w-0 truncate text-[13px] font-medium">{c.title}</span>
              <Tag>{c.level === "basic" ? "Cơ bản" : "Chuyên sâu"}</Tag>
            </span>
            <span className="shrink-0 text-xs text-muted"><span className="font-mono">{fmtInt(c.total_lessons)}</span> bài</span>
          </Link>
        </li>
      ))}
    </Rows>
  );
}

export function CourseCard({ s }: { s: TodayData["course"] }) {
  const title = "Khóa học";
  const icon = <GraduationCap className={ICON} />;
  const link = <MoreLink href={COURSE_HREF}>Tất cả khóa học</MoreLink>;
  if (s.ok && !s.data) return null;
  if (!s.ok) return <TodayCard id="today-course" title={title} icon={icon} aside={link} tone="quiet"><Failed message={s.error} code={s.code} /></TodayCard>;
  const { outline, progress, courses } = s.data!;
  const lessons = outline.chapters.flatMap((ch) => ch.parts.flatMap((p) => p.lessons.map((l) => ({ ...l, chapter: ch.number, locked: ch.locked }))));
  const done = new Set(progress.done);
  const total = outline.total_lessons || lessons.length;
  const doneCount = lessons.filter((l) => done.has(l.id)).length;
  // Bài dang dở: bài mở gần nhất nếu chưa xong; xong rồi thì bài chưa xong kế tiếp
  const lastIdx = progress.last ? lessons.findIndex((l) => l.id === progress.last!.id) : -1;
  const resume = lastIdx >= 0 && !done.has(lessons[lastIdx].id)
    ? { lesson: lessons[lastIdx], slide: progress.last!.slide }
    : (() => {
      const next = lessons.slice(Math.max(lastIdx, 0)).find((l) => !done.has(l.id) && !l.locked);
      return next ? { lesson: next, slide: 0 } : null;
    })();
  const pct = total ? Math.round((doneCount / total) * 100) : 0;
  return (
    <TodayCard id="today-course" title={title} icon={icon} aside={link} tone="quiet">
      <section aria-labelledby="today-course-resume" className="flex flex-col gap-2.5">
        <SubHead id="today-course-resume" aside={<span className="tabular-nums">{fmtInt(doneCount)}/{fmtInt(total)} bài · {fmtInt(pct)}%</span>}>{outline.title}</SubHead>
        {/* Tiến độ cả khóa, như trang Danh sách khóa học */}
        <div role="progressbar" aria-label={`Tiến độ ${outline.title}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}
          className="h-1.5 min-w-0 overflow-hidden rounded-full bg-raised">
          <div className="h-full rounded-full bg-pos" style={{ width: `${pct}%` }} />
        </div>
        {resume ? (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <p className="m-0 min-w-0 flex-1 basis-48 truncate text-[13px] text-fg-2" title={resume.lesson.title}>
              {resume.lesson.number && <span className="font-mono text-muted">{resume.lesson.number} · </span>}
              {resume.lesson.title}
            </p>
            <Link href={lessonHref(outline.id, resume.lesson.id)} className={BUTTON_LINK.ghost}>{progress.last ? "Học tiếp" : "Bắt đầu học"}</Link>
          </div>
        ) : (
          <Empty>{doneCount >= total && total > 0 ? "Đã học hết các bài mở với gói hiện tại." : "Chưa có bài nào để học tiếp."}</Empty>
        )}
      </section>
      {courses.length > 1 && (
        <section aria-labelledby="today-course-list" className="flex flex-col gap-1 border-t border-line pt-3">
          <SubHead id="today-course-list">Lộ trình</SubHead>
          <CourseList courses={courses} />
        </section>
      )}
    </TodayCard>
  );
}

/** Thẻ Giải đấu chỉ hiện khi menu giải đấu bật (hoặc API lỗi, để báo lỗi). */
export const showContest = (s: Section<ContestsOverview>) => !s.ok || s.data.menu;
