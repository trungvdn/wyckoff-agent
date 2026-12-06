"use client";

// Bài thi tổng hợp một cấp (#104, /hanh-trinh/chung-nhan/thi/<cấp>): màn giới thiệu quy định, làm bài từng câu kèm danh sách
// câu và đồng hồ đếm ngược theo giờ máy chủ, nộp bài (hết giờ tự nộp), kết quả có con dấu khi đạt và giải thích từng câu.
// Đáp án chỉ ở máy chủ; câu đã chọn lưu tạm trong sessionStorage để tải lại trang không mất bài.
import { ArrowLeft, ArrowRight, Bookmark, Clock } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { ApiError, startCertExam, submitCertExam } from "@/lib/api";
import { fmtCountdown, fmtDateTime, fmtInt } from "@/lib/format";
import { CERT_HREF } from "@/lib/market";
import type { CertExam, CertExamResult, CertTier } from "@/lib/types";
import { CertStamp, tone } from "./parts";

type Saved = { answers: (number | null)[]; marked: number[] };
const storeKey = (id: number) => `cert-exam-${id}`;

function load(exam: CertExam): Saved {
  try {
    const raw = sessionStorage.getItem(storeKey(exam.id));
    const s = raw ? (JSON.parse(raw) as Saved) : null;
    if (s && Array.isArray(s.answers) && s.answers.length === exam.questions.length) return s;
  } catch { /* hỏng thì làm lại từ đầu */ }
  return { answers: exam.questions.map(() => null), marked: [] };
}

export function ExamView({ tier, preview }: { tier: CertTier; preview: boolean }) {
  const [exam, setExam] = useState<CertExam | null>(null);
  const [result, setResult] = useState<CertExamResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const t = tone(tier.level);
  const canStart = preview || tier.exam.can_start;

  async function start() {
    setBusy(true);
    setError(null);
    try {
      setExam(await startCertExam(tier.level, preview));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không bắt đầu được bài thi, thử lại sau.");
    } finally {
      setBusy(false);
    }
  }

  if (result) return <ResultView result={result} tier={tier} />;
  if (exam) return <Sheet exam={exam} tier={tier} onDone={setResult} />;

  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-5 px-4 py-8 sm:px-6">
      <Link href={CERT_HREF} className="inline-flex w-fit items-center gap-1.5 text-sm text-muted hover:text-fg">
        <ArrowLeft aria-hidden="true" className="size-4" />Về trang Chứng nhận
      </Link>
      <div className={cx("flex flex-col gap-4 rounded-2xl border bg-surface p-6", canStart ? t.border : "border-line")}>
        <span className={cx("text-xs font-semibold tracking-[0.08em]", t.text)}>BÀI THI TỔNG HỢP · CẤP {tier.level}</span>
        <h1 className="m-0 font-cert-serif text-[26px] leading-tight font-bold">{tier.name}</h1>
        <p className="m-0 text-fg-2">{tier.exam.content}.</p>
        <ul className="m-0 grid list-none gap-2 p-0 text-sm sm:grid-cols-3">
          <li className="rounded-lg bg-sunken px-3 py-2.5"><span className="block text-xs text-muted">Số câu</span><strong className="tabular-nums">{fmtInt(tier.exam.questions)}</strong></li>
          <li className="rounded-lg bg-sunken px-3 py-2.5"><span className="block text-xs text-muted">Thời gian</span><strong className="tabular-nums">{fmtInt(tier.exam.minutes)} phút</strong></li>
          <li className="rounded-lg bg-sunken px-3 py-2.5"><span className="block text-xs text-muted">Điểm đạt</span><strong className="tabular-nums">từ {fmtInt(tier.exam.pass_score)}/100</strong></li>
        </ul>
        <p className="m-0 text-sm leading-relaxed text-muted">
          Đồng hồ chạy ngay khi bắt đầu, kể cả khi bạn đóng trang; hết giờ bài tự nộp. Trượt thì thi lại sau 24 giờ, mỗi cấp tối đa 3 lần trong 7 ngày (còn {fmtInt(tier.exam.attempts_left)} lần).
          {preview && " Đây là lượt thi thử của chế độ xem trước: không cấp chứng nhận thật."}
        </p>
        {!canStart && (
          <p className="m-0 rounded-lg bg-sunken px-4 py-3 text-sm text-fg-2">
            {tier.certificate ? "Bạn đã có chứng nhận cấp này."
              : !tier.ready ? `Còn ${tier.remaining} tiêu chí luyện tập trước khi được thi.`
                : tier.exam.retry_at ? `Bạn có thể thi lại từ ${fmtDateTime(tier.exam.retry_at)}.`
                  : "Bạn đã dùng hết lượt thi của cấp này trong 7 ngày."}
          </p>
        )}
        {error && <p role="alert" className="m-0 text-sm text-neg">{error}</p>}
        <div>
          <button type="button" onClick={start} disabled={!canStart || busy}
            className={cx("h-12 cursor-pointer rounded-lg px-6 text-[15px] font-bold text-cert-deep transition hover:enabled:brightness-110 disabled:cursor-not-allowed disabled:opacity-50", t.bg)}>
            {busy ? "Đang tạo đề…" : tier.exam.open ? "Tiếp tục bài thi" : "Bắt đầu thi"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Sheet({ exam, tier, onDone }: { exam: CertExam; tier: CertTier; onDone: (r: CertExamResult) => void }) {
  // Sheet chỉ dựng ở trình duyệt sau khi bấm bắt đầu, nên đọc sessionStorage ngay lúc khởi tạo được
  const [state, setState] = useState<Saved>(() => load(exam));
  const [idx, setIdx] = useState(0);
  const [left, setLeft] = useState<number | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sent = useRef(false);
  const q = exam.questions[idx];
  const answered = state.answers.filter((a) => a != null).length;
  const total = exam.questions.length;

  useEffect(() => {
    try { sessionStorage.setItem(storeKey(exam.id), JSON.stringify(state)); } catch { /* bộ nhớ đầy: bỏ qua */ }
  }, [exam.id, state]);

  const submit = useCallback(async () => {
    if (sent.current) return;
    sent.current = true;
    setBusy(true);
    setError(null);
    try {
      const r = await submitCertExam(exam.id, state.answers);
      try { sessionStorage.removeItem(storeKey(exam.id)); } catch { /* bỏ qua */ }
      onDone(r);
    } catch (err) {
      sent.current = false;
      setError(err instanceof ApiError ? err.message : "Không nộp được bài, kiểm tra kết nối rồi thử lại.");
    } finally {
      setBusy(false);
    }
  }, [exam.id, state.answers, onDone]);

  const submitRef = useRef(submit);
  useEffect(() => { submitRef.current = submit; }, [submit]);

  // Đồng hồ theo giờ máy chủ: lệch giờ máy người dùng không đổi thời gian làm bài; hết giờ thì tự nộp
  useEffect(() => {
    const offset = new Date(exam.now).getTime() - Date.now();
    const deadline = new Date(exam.deadline).getTime();
    const tick = () => {
      const ms = deadline - (Date.now() + offset);
      setLeft(ms);
      if (ms <= 0) void submitRef.current();
    };
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 1000);
    return () => { window.clearTimeout(first); window.clearInterval(id); };
  }, [exam.now, exam.deadline]);

  const pick = (i: number) => setState((s) => ({ ...s, answers: s.answers.map((a, k) => (k === idx ? i : a)) }));
  const toggleMark = () => setState((s) => ({ ...s, marked: s.marked.includes(idx) ? s.marked.filter((x) => x !== idx) : [...s.marked, idx] }));
  const lowTime = left != null && left < 5 * 60 * 1000;

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-8">
        <div className="flex min-w-0 flex-col">
          <strong className="truncate text-[15px]">Bài thi tổng hợp · Cấp {tier.level} {tier.name}</strong>
          <span className="text-xs text-muted">Đạt từ {fmtInt(exam.pass_score)}/100{exam.preview ? " · lượt thi thử, không cấp chứng nhận" : ""}</span>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-sm text-muted tabular-nums">Câu {fmtInt(idx + 1)}/{fmtInt(total)}</span>
          <span role="timer" aria-label="Thời gian còn lại"
            className={cx("inline-flex min-w-[7.5rem] items-center justify-center gap-2 rounded-lg border bg-surface px-3 py-2 font-bold tabular-nums", lowTime ? "border-neg text-neg" : "border-line-strong")}>
            <Clock aria-hidden="true" className={cx("size-4", lowTime ? "text-neg" : "text-event")} />{fmtCountdown(left)}
          </span>
        </div>
      </header>

      <div className="flex flex-1 flex-col lg:flex-row">
        <main className="flex min-w-0 flex-1 flex-col gap-5 px-4 py-6 sm:px-8">
          <span className="text-xs font-semibold tracking-[0.06em] text-pos uppercase">{q.section}</span>
          <h1 id="cert-q" className="m-0 text-lg leading-relaxed font-semibold">{q.question}</h1>
          <div role="radiogroup" aria-labelledby="cert-q" className="grid gap-2.5 md:grid-cols-2">
            {q.options.map((o, i) => {
              const on = state.answers[idx] === i;
              return (
                <button key={i} type="button" role="radio" aria-checked={on} onClick={() => pick(i)}
                  className={cx("flex min-h-13 cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm transition focus-visible:outline-2 focus-visible:outline-pos",
                    on ? "border-pos bg-pos-soft" : "border-line-strong bg-surface hover:border-muted")}>
                  <span className={cx("flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold",
                    on ? "bg-pos text-on-pos" : "border border-line-strong text-muted")}>{String.fromCharCode(65 + i)}</span>
                  <span className="leading-snug">{o}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-auto flex flex-wrap justify-between gap-2.5 pt-2">
            <button type="button" onClick={() => setIdx((i) => Math.max(0, i - 1))} disabled={idx === 0}
              className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong px-4 text-sm text-fg-2 disabled:cursor-not-allowed disabled:opacity-40">
              <ArrowLeft aria-hidden="true" className="size-4" />Câu trước
            </button>
            <div className="flex gap-2.5">
              <button type="button" onClick={toggleMark} aria-pressed={state.marked.includes(idx)}
                className={cx("inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-lg border px-4 text-sm",
                  state.marked.includes(idx) ? "border-event bg-event-soft text-event" : "border-event-dim text-event")}>
                <Bookmark aria-hidden="true" className="size-4" />Đánh dấu xem lại
              </button>
              <button type="button" onClick={() => setIdx((i) => Math.min(total - 1, i + 1))} disabled={idx === total - 1}
                className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-lg bg-pos px-5 text-sm font-bold text-on-pos disabled:cursor-not-allowed disabled:opacity-40">
                Câu tiếp<ArrowRight aria-hidden="true" className="size-4" />
              </button>
            </div>
          </div>
        </main>

        <aside aria-label="Danh sách câu" className="flex flex-col gap-4 border-t border-line bg-sunken p-5 lg:w-[300px] lg:border-t-0 lg:border-l">
          <strong className="text-sm">Danh sách câu · đã trả lời {fmtInt(answered)}/{fmtInt(total)}</strong>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(2.5rem,1fr))] gap-1.5">
            {exam.questions.map((_, i) => {
              const mk = state.marked.includes(i);
              const ans = state.answers[i] != null;
              return (
                <button key={i} type="button" onClick={() => setIdx(i)} aria-label={`Câu ${i + 1}${ans ? ", đã trả lời" : ""}${mk ? ", đánh dấu xem lại" : ""}`}
                  aria-current={i === idx ? "step" : undefined}
                  className={cx("h-10 cursor-pointer rounded-md text-xs tabular-nums",
                    i === idx ? "border-2 border-fg text-fg" : mk ? "border border-event bg-event-soft text-event" : ans ? "border border-pos bg-pos-soft text-pos" : "border border-line-strong text-faint")}>
                  {i + 1}
                </button>
              );
            })}
          </div>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-xs text-muted">
            <li className="flex items-center gap-2"><span className="size-3 rounded-sm border border-pos bg-pos-soft" />Đã trả lời</li>
            <li className="flex items-center gap-2"><span className="size-3 rounded-sm border border-event bg-event-soft" />Đánh dấu xem lại</li>
            <li className="flex items-center gap-2"><span className="size-3 rounded-sm border border-line-strong" />Chưa trả lời</li>
          </ul>
          <div className="mt-auto flex flex-col gap-2.5">
            {/* Ô cảnh báo giữ chỗ cố định: bấm Nộp bài lần hai không bị đẩy nút đi chỗ khác */}
            <div role="alert" className="flex min-h-14 flex-col justify-end gap-1.5">
              {confirm && (
                <p className="m-0 rounded-lg border border-event-dim bg-event-soft px-3 py-2 text-xs text-fg">
                  Còn {fmtInt(total - answered)} câu chưa trả lời. Bấm Nộp bài lần nữa để nộp.
                </p>
              )}
              {error && <p className="m-0 text-xs text-neg">{error}</p>}
            </div>
            <button type="button" disabled={busy}
              onClick={() => (answered < total && !confirm ? setConfirm(true) : void submit())}
              className="h-12 cursor-pointer rounded-lg bg-cert-gold text-[15px] font-bold text-cert-deep hover:enabled:brightness-110 disabled:cursor-progress disabled:opacity-60">
              {busy ? "Đang chấm…" : "Nộp bài"}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}

function ResultView({ result, tier }: { result: CertExamResult; tier: CertTier }) {
  const t = tone(tier.level);
  const ok = result.passed;
  const deg = Math.round((result.score / 100) * 360);
  const title = ok ? `Bạn đã đạt bài thi Cấp ${tier.level}` : result.late ? "Hết giờ làm bài" : "Chưa đạt lần này";
  return (
    <div className="mx-auto flex w-full max-w-[820px] flex-col gap-6 px-4 py-8 sm:px-6">
      <div className={cx("relative flex flex-col items-center gap-4 rounded-2xl border bg-surface p-6 text-center sm:p-9", ok ? cx(t.border, t.glow) : "border-line")}>
        {ok && result.certificate && <CertStamp level={tier.level} code={result.certificate.code} className="sm:absolute sm:top-5 sm:right-8" />}
        <div className="flex size-36 items-center justify-center rounded-full"
          style={{ background: `conic-gradient(var(--color-${ok ? "pos" : "neg"}) 0deg ${deg}deg, var(--color-line) ${deg}deg 360deg)` }}>
          <div className="flex size-[118px] flex-col items-center justify-center rounded-full bg-surface">
            <span className="text-[34px] font-bold tabular-nums">{fmtInt(result.score)}</span>
            <span className="text-xs text-muted">/100 điểm</span>
          </div>
        </div>
        <h1 className={cx("m-0 font-cert-serif text-[28px] font-bold", ok ? t.text : "text-fg")}>{title}</h1>
        <p className="m-0 leading-relaxed text-fg-2">
          Đúng {fmtInt(result.correct)}/{fmtInt(result.total)} câu, điểm đạt từ {fmtInt(result.pass_score)}/100.{" "}
          {ok && result.certificate ? <>Chứng nhận <strong>{tier.name}</strong> đã được cấp với mã {result.certificate.code}.</>
            : ok ? "Đây là lượt thi thử nên không cấp chứng nhận."
              : result.preview ? "Đây là lượt thi thử nên không tính lượt thi. Xem lại các câu sai bên dưới kèm giải thích."
              : `Bạn có thể thi lại sau ${fmtInt(result.retry_hours)} giờ. Xem lại các câu sai bên dưới kèm giải thích.`}
        </p>
        <div className="flex flex-wrap justify-center gap-2.5">
          <Link href={CERT_HREF} className={cx("inline-flex h-11 items-center rounded-lg px-5 font-bold text-cert-deep hover:brightness-110", ok ? t.bg : "bg-pos")}>
            {ok && result.certificate ? "Xem & Tải Chứng Nhận" : "Về trang Chứng nhận"}
          </Link>
        </div>
      </div>

      <section aria-labelledby="cert-review-h" className="flex flex-col gap-3">
        <h2 id="cert-review-h" className="m-0 text-base font-semibold">Xem lại bài làm</h2>
        <ol className="m-0 flex list-none flex-col gap-2.5 p-0">
          {result.review.map((r) => (
            <li key={r.n} className={cx("rounded-xl border bg-surface p-4", r.correct ? "border-line" : "border-neg-dim")}>
              <p className="m-0 text-sm font-semibold">{r.n}. {r.question}</p>
              <p className="m-0 mt-1.5 text-sm">
                <span className={r.correct ? "text-pos" : "text-neg"}>{r.correct ? "Đúng" : r.chosen ? `Bạn chọn: ${r.chosen}` : "Bỏ trống"}</span>
                {!r.correct && <span className="text-fg-2"> · Đáp án: {r.answer}</span>}
              </p>
              {!r.correct && r.explain && <p className="m-0 mt-1.5 text-xs leading-relaxed text-muted">{r.explain}</p>}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
