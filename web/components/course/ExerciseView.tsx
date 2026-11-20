"use client";

import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { LessonHint, LessonLink } from "@/components/course/LessonLink";
import { SetStatus } from "@/components/layout/StatusContext";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, Eyebrow, cx } from "@/components/ui/Card";
import { ApiError, submitExercise } from "@/lib/api";
import { fmtDate, fmtDateShort, fmtPrice, fmtVolume } from "@/lib/format";
import { useTheme } from "@/lib/useTheme";
import { COURSE_HREF, courseHref, exercisesHref, symbolHref } from "@/lib/market";
import type { Exercise, ExerciseAnswer, ExerciseKind, ExerciseMark, ExerciseResult, RevisionChange } from "@/lib/types";

const KIND_HINT: Record<ExerciseKind, string> = {
  SC: "Cao trào bán: phiên giảm mạnh, khối lượng rất lớn, thường dừng nhịp giảm",
  Spring: "Giá thủng hỗ trợ của vùng đi ngang rồi nhanh chóng quay lại trong vùng",
  SOS: "Phiên tăng mạnh với khối lượng lớn, thường vượt kháng cự của vùng",
  BC: "Cao trào mua: phiên tăng mạnh, khối lượng rất lớn sau nhịp tăng dài, thường dừng nhịp tăng",
  UTAD: "Giá vượt kháng cự của vùng đi ngang rồi nhanh chóng quay lại trong vùng; engine gọi là UT hoặc UTAD đều tính",
  SOW: "Phiên giảm mạnh với khối lượng lớn, thường thủng hỗ trợ của vùng",
};
const STATUS_LABEL: Record<RevisionChange["status"], string> = { potential: "Tiềm năng", developing: "Đang hình thành", confirmed: "Xác nhận", rejected: "Bác bỏ" };
const STATUS_STYLE: Record<RevisionChange["status"], string> = { potential: "text-event", developing: "text-event", confirmed: "text-pos", rejected: "text-neg" };
const DAY = 86400;

// Thời gian giả cho thư viện biểu đồ: mỗi phiên một ngày, không lộ ngày thật trước khi nộp
const timeOf = (i: number) => ((i + 1) * DAY) as UTCTimestamp;
const indexOf = (t: Time) => (typeof t === "number" ? t / DAY - 1 : 0);
const below = (kind: ExerciseKind) => kind === "SC" || kind === "Spring" || kind === "SOW"; // SC, Spring, SOW ở đáy nến; SOS, BC, UTAD ở đỉnh

/** /khoa-hoc/<khóa>/bai-tap/<mã đề>: đánh dấu SC, Spring, SOS (#45) hoặc BC, UTAD, SOW (#55) trên biểu đồ rồi so với engine. */
export function ExerciseView({ courseId, exercise: x }: { courseId: string; exercise: Exercise }) {
  const n = x.bars.length;
  const [kind, setKind] = useState<ExerciseKind>(x.kinds[0]);
  const [marks, setMarks] = useState<ExerciseMark[]>([]);
  const [cursor, setCursor] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const theme = useTheme();   // đổi giao diện (#73): dựng lại biểu đồ với màu mới
  const [result, setResult] = useState<ExerciseResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const boxRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candlesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const markersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const colorRef = useRef<(name: string) => string>(() => "");
  const dates = result?.reveal.dates ?? null;
  const datesRef = useRef<string[] | null>(null);
  const labelRef = useRef<{ full: (t: Time) => string; tick: (t: Time) => string }>({ full: () => "", tick: () => "" });
  const toggleRef = useRef<(i: number) => void>(() => {});

  const barLabel = (i: number) => (dates ? fmtDate(dates[i]) : `Phiên ${i + 1}`);

  const toggle = (i: number) => {
    if (result || i < 0 || i >= n) return;
    setMarks((cur) => {
      const has = cur.some((m) => m.i === i && m.kind === kind);
      const next = has ? cur.filter((m) => !(m.i === i && m.kind === kind)) : [...cur, { i, kind }];
      return next.sort((a, b) => a.i - b.i || x.kinds.indexOf(a.kind) - x.kinds.indexOf(b.kind));
    });
  };
  useEffect(() => {
    toggleRef.current = toggle;
  });

  // Biểu đồ: dựng một lần cho mỗi đề
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const css = getComputedStyle(document.documentElement);
    const color = (name: string) => css.getPropertyValue(`--color-${name}`).trim();
    colorRef.current = color;
    // Nhãn con trỏ: ngày đầy đủ; nhãn mốc trên trục: ngày ngắn (dd/mm/yy) để không chồng nhau
    const label = (t: Time) => {
      const i = Math.round(indexOf(t));
      return datesRef.current ? fmtDate(datesRef.current[i]) : `Phiên ${i + 1}`;
    };
    const tick = (t: Time) => {
      const i = Math.round(indexOf(t));
      return datesRef.current ? fmtDateShort(datesRef.current[i], "1W") : `Phiên ${i + 1}`;
    };
    labelRef.current = { full: label, tick };
    const chart = createChart(box, {
      width: box.clientWidth,
      height: box.clientHeight,
      layout: { background: { type: ColorType.Solid, color: color("surface") }, textColor: color("muted"), fontFamily: getComputedStyle(box).fontFamily, fontSize: 11,
        panes: { separatorColor: color("line-strong"), separatorHoverColor: color("line") } },
      grid: { vertLines: { visible: false }, horzLines: { color: color("grid") } },
      crosshair: { mode: CrosshairMode.Normal, vertLine: { color: color("fg-2"), labelBackgroundColor: color("raised") }, horzLine: { color: color("fg-2"), labelBackgroundColor: color("raised") } },
      rightPriceScale: { borderColor: color("line-strong"), scaleMargins: { top: 0.12, bottom: 0.12 } },
      timeScale: { borderColor: color("line-strong"), fixLeftEdge: true, fixRightEdge: true, tickMarkFormatter: tick },
      localization: { locale: "vi-VN", timeFormatter: label },
      handleScroll: { vertTouchDrag: false },
    });
    const candles = chart.addSeries(CandlestickSeries, {
      upColor: color("pos"), downColor: color("neg"), wickUpColor: color("pos"), wickDownColor: color("neg"),
      borderVisible: false, priceLineVisible: false, lastValueVisible: false,
      priceFormat: { type: "custom", formatter: fmtPrice, minMove: 0.01 },
    });
    candles.setData(x.bars.map((b, i) => ({ time: timeOf(i), open: b.o, high: b.h, low: b.l, close: b.c })));
    const volume = chart.addSeries(HistogramSeries, { priceFormat: { type: "custom", formatter: fmtVolume, minMove: 1 }, priceLineVisible: false, lastValueVisible: false }, 1);
    volume.setData(x.bars.map((b, i) => ({ time: timeOf(i), value: b.v, color: color("vol") })));
    const [pricePane, volumePane] = chart.panes();
    pricePane.setStretchFactor(0.75);
    volumePane.setStretchFactor(0.25);
    chart.timeScale().fitContent();
    chart.subscribeClick((p) => {
      if (p.logical !== undefined) toggleRef.current(Math.round(p.logical));
    });
    chart.subscribeCrosshairMove((p) => {
      const i = p.point && p.logical !== undefined ? Math.round(p.logical) : null;
      setHover(i !== null && i >= 0 && i < x.bars.length ? i : null);
    });
    const resize = new ResizeObserver(() => chart.applyOptions({ width: box.clientWidth, height: box.clientHeight }));
    resize.observe(box);
    chartRef.current = chart;
    candlesRef.current = candles;
    markersRef.current = createSeriesMarkers(candles, []);
    return () => {
      resize.disconnect();
      chart.remove();
      chartRef.current = candlesRef.current = markersRef.current = null;
    };
  }, [x.bars, theme]);

  // Sau khi nộp: trục thời gian hiện ngày thật
  useEffect(() => {
    datesRef.current = dates;
    // Hàm mới để thư viện vẽ lại nhãn trục và nhãn con trỏ
    const label = (t: Time) => labelRef.current.full(t);
    const tick = (t: Time) => labelRef.current.tick(t);
    chartRef.current?.applyOptions({ localization: { locale: "vi-VN", timeFormatter: label }, timeScale: { tickMarkFormatter: tick } });
  }, [dates]);

  // Dấu của người học; sau khi nộp thêm sự kiện của engine
  useEffect(() => {
    const color = colorRef.current;
    const plugin = markersRef.current;
    if (!plugin) return;
    const items: (SeriesMarker<Time> & { order: number })[] = [];
    const matchedMarks = new Set(result?.matched.map((m) => `${m.mark_i}-${m.kind}`) ?? []);
    for (const m of result?.marks ?? marks) {
      const ok = matchedMarks.has(`${m.i}-${m.kind}`);
      items.push({
        time: timeOf(m.i), order: m.i, position: below(m.kind) ? "belowBar" : "aboveBar", shape: "circle",
        color: !result ? color("fg") : ok ? color("pos") : color("neg"), text: m.kind, size: 1,
      });
    }
    if (result) {
      for (const a of [...result.matched, ...result.missed]) {
        items.push({
          time: timeOf(a.i), order: a.i, position: below(a.kind) ? "aboveBar" : "belowBar", shape: below(a.kind) ? "arrowDown" : "arrowUp",
          color: color("event"), text: `${a.label} (engine)`, size: 1,
        });
      }
    }
    if (cursor !== null && !result) {
      items.push({ time: timeOf(cursor), order: cursor, position: "belowBar", shape: "square", color: color("fg-2"), size: 0.6 });
    }
    plugin.setMarkers(
      items
        .sort((a, b) => a.order - b.order)
        .map((it) => {
          const { order, ...m } = it;
          void order;
          return m;
        }),
    );
  }, [marks, result, cursor, theme]);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, PageUp: -20, PageDown: 20 }[e.key];
    if (step !== undefined || e.key === "Home" || e.key === "End") {
      e.preventDefault();
      const base = cursor ?? n - 1;
      const next = e.key === "Home" ? 0 : e.key === "End" ? n - 1 : Math.min(Math.max(base + (step ?? 0), 0), n - 1);
      setCursor(next);
      chartRef.current?.setCrosshairPosition(x.bars[next].c, timeOf(next), candlesRef.current!);
    } else if ((e.key === "Enter" || e.key === " ") && cursor !== null) {
      e.preventDefault();
      toggle(cursor);
    } else if (e.key === "Escape") {
      setCursor(null);
      chartRef.current?.clearCrosshairPosition();
    }
  };

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      setResult(await submitExercise(courseId, x.id, marks));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không nộp được bài. Thử lại sau.");
    } finally {
      setBusy(false);
    }
  };

  const restart = () => {
    setResult(null);
    setMarks([]);
  };

  const shown = cursor ?? hover;
  const bar = shown !== null ? x.bars[shown] : null;

  return (
    <>
      <SetStatus kind="ok" text={x.title} />
      <main className="flex flex-col gap-4 sm:gap-5">
        <Card className="gap-2">
          <nav aria-label="Vị trí" className="text-[13px] text-muted">
            <Link href={COURSE_HREF} className="hover:text-fg">Khóa học</Link>
            {" / "}
            <Link href={courseHref(courseId)} className="hover:text-fg">{x.course.title}</Link>
            {" / "}
            <Link href={exercisesHref(courseId)} className="hover:text-fg">Bài tập</Link>
          </nav>
          <h1 className="m-0 text-2xl font-semibold text-fg">{x.title}</h1>
          <p className="m-0 leading-relaxed text-fg-2">
            Chọn loại sự kiện rồi bấm vào nến để đánh dấu (bấm lại để bỏ). Bàn phím: ←, → chọn phiên, Enter đánh dấu. Dấu lệch tối đa {x.tolerance} phiên so với
            sự kiện của engine vẫn tính là khớp.
          </p>
          {x.attempt && !result && (
            <p className="m-0 text-[13px] text-muted">
              Lần nộp gần nhất: khớp {x.attempt.matched}/{x.attempt.matched + x.attempt.missed} sự kiện của engine · {x.attempt.count} lần nộp
            </p>
          )}
        </Card>

        <div className="grid grid-cols-1 gap-4 sm:gap-5 wide:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Card labelledBy="ex-chart-h">
            <CardHeader>
              <Eyebrow id="ex-chart-h">Biểu đồ ngày{result ? ` · ${result.reveal.symbol}` : " · đã ẩn mã và ngày"}</Eyebrow>
            </CardHeader>
            <p className="m-0 min-h-5 font-mono text-xs text-muted" aria-live="polite">
              {bar && shown !== null
                ? `${barLabel(shown)} · O ${fmtPrice(bar.o)} H ${fmtPrice(bar.h)} L ${fmtPrice(bar.l)} C ${fmtPrice(bar.c)} · KL ${fmtVolume(bar.v)}`
                : `${n} phiên`}
            </p>
            <div
              ref={boxRef}
              tabIndex={0}
              role="application"
              aria-label={`Biểu đồ ${n} phiên. Mũi tên trái phải chọn phiên, Enter đánh dấu ${kind}.`}
              onKeyDown={onKey}
              className="h-[360px] w-full cursor-crosshair rounded-md outline-offset-2 sm:h-[460px]"
            />
          </Card>

          <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
            {!result ? (
              <Card labelledBy="ex-tools-h">
                <Eyebrow id="ex-tools-h">Đánh dấu</Eyebrow>
                <div role="group" aria-label="Loại sự kiện" className="flex gap-2">
                  {x.kinds.map((k) => (
                    <button
                      key={k}
                      type="button"
                      aria-pressed={kind === k}
                      onClick={() => setKind(k)}
                      className={cx(
                        "h-11 flex-1 cursor-pointer rounded-lg border font-mono text-sm font-semibold transition-colors",
                        kind === k ? "border-event bg-event-soft text-event" : "border-line-strong text-fg-2 hover:border-muted",
                      )}
                    >
                      {k}
                    </button>
                  ))}
                </div>
                <p className="m-0 text-[13px] leading-relaxed text-fg-2">{KIND_HINT[kind]}.</p>
                <LessonHint group="events" label={kind} />
                <div className="border-t border-line pt-3">
                  <p className="m-0 mb-2 text-[13px] text-muted">{marks.length ? `${marks.length} dấu` : "Chưa có dấu nào."}</p>
                  <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
                    {marks.map((m) => (
                      <li key={`${m.i}-${m.kind}`}>
                        <button
                          type="button"
                          onClick={() => setMarks((cur) => cur.filter((y) => y !== m))}
                          aria-label={`Bỏ dấu ${m.kind} ở phiên ${m.i + 1}`}
                          className="flex min-h-8 cursor-pointer items-center gap-1.5 rounded-md border border-line-strong px-2 font-mono text-xs text-fg hover:border-muted"
                        >
                          {m.kind} · phiên {m.i + 1} <span aria-hidden="true" className="text-muted">×</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
                {error && <p role="alert" className="m-0 text-[13px] text-neg">{error}</p>}
                <Button onClick={submit} disabled={busy}>{busy ? "Đang chấm…" : "Nộp bài"}</Button>
              </Card>
            ) : (
              <ResultCard courseId={courseId} result={result} barLabel={barLabel} onRestart={restart} />
            )}
          </div>
        </div>
      </main>
    </>
  );
}

function StatusTag({ status }: { status: RevisionChange["status"] }) {
  return <span className={cx("font-mono text-xs whitespace-nowrap", STATUS_STYLE[status])}>{STATUS_LABEL[status]}</span>;
}

/** `at`: phiên hiển thị; mặc định phiên đại diện của sự kiện (khi khớp: phiên của engine gần dấu nhất). */
function AnswerRow({ a, barLabel, note, at = a.i }: { a: ExerciseAnswer; barLabel: (i: number) => string; note?: string; at?: number }) {
  return (
    <li className="grid grid-cols-[88px_minmax(0,1fr)] gap-2 border-t border-line py-2">
      <span className="font-mono text-[13px] font-semibold text-event">
        <LessonLink group="events" label={a.label}>{a.label}</LessonLink>
      </span>
      <span className="flex flex-wrap items-baseline justify-between gap-x-2 text-[13px] text-fg-2">
        <span>{barLabel(at)}{note ? ` · ${note}` : ""}</span>
        <StatusTag status={a.status} />
      </span>
    </li>
  );
}

function ResultCard({ courseId, result: r, barLabel, onRestart }: { courseId: string; result: ExerciseResult; barLabel: (i: number) => string; onRestart: () => void }) {
  const { reveal } = r;
  return (
    <Card labelledBy="ex-result-h">
      <Eyebrow id="ex-result-h">Kết quả</Eyebrow>
      <p className="m-0 text-lg font-semibold text-fg">
        Khớp {r.counts.matched}/{r.counts.engine} sự kiện của engine
      </p>
      <p className="m-0 text-[13px] leading-relaxed text-fg-2">
        Đoạn biểu đồ của{" "}
        <Link href={symbolHref(reveal.symbol)} className="font-mono text-fg underline decoration-dotted underline-offset-[3px] hover:decoration-solid">
          {reveal.symbol}
        </Link>
        , {fmtDate(reveal.start)} – {fmtDate(reveal.end)}. Trạng thái bên phải là kết luận của lớp đánh giá lại theo dữ liệu về sau.
      </p>

      <section aria-labelledby="ex-matched-h">
        <h2 id="ex-matched-h" className="m-0 mb-1 text-[13px] font-semibold text-pos">Khớp ({r.matched.length})</h2>
        {r.matched.length === 0 ? <p className="m-0 text-[13px] text-muted">Chưa có dấu nào khớp.</p> : (
          <ul className="m-0 list-none p-0">
            {r.matched.map((a) => (
              <AnswerRow key={`m-${a.i}-${a.kind}`} a={a} barLabel={barLabel} at={a.mark_i - a.offset} note={a.offset === 0 ? "đúng phiên" : `dấu của bạn lệch ${Math.abs(a.offset)} phiên`} />
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="ex-missed-h">
        <h2 id="ex-missed-h" className="m-0 mb-1 text-[13px] font-semibold text-event">Engine có, bạn chưa đánh dấu ({r.missed.length})</h2>
        {r.missed.length === 0 ? <p className="m-0 text-[13px] text-muted">Không có.</p> : (
          <ul className="m-0 list-none p-0">
            {r.missed.map((a) => <AnswerRow key={`x-${a.i}-${a.kind}`} a={a} barLabel={barLabel} />)}
          </ul>
        )}
      </section>
      <section aria-labelledby="ex-extra-h">
        <h2 id="ex-extra-h" className="m-0 mb-1 text-[13px] font-semibold text-neg">Bạn đánh dấu, engine không ghi nhận ({r.extra.length})</h2>
        {r.extra.length === 0 ? <p className="m-0 text-[13px] text-muted">Không có.</p> : (
          <ul className="m-0 list-none p-0">
            {r.extra.map((m) => (
              <li key={`e-${m.i}-${m.kind}`} className="grid grid-cols-[88px_minmax(0,1fr)] gap-2 border-t border-line py-2 text-[13px]">
                <span className="font-mono font-semibold text-fg">{m.kind}</span>
                <span className="text-fg-2">{barLabel(m.i)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="m-0 text-[13px] text-muted">
        Đây là mức khớp với engine, không phải đáp án đúng hay sai: engine cũng nhận diện nhầm, và chưa vượt được kiểm định placebo ở phần trading range.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={onRestart}>Làm lại</Button>
        <Link href={exercisesHref(courseId)} className="flex h-11 items-center rounded-lg border border-line-strong px-[18px] text-sm font-semibold text-fg hover:border-muted">
          Bài tập khác
        </Link>
      </div>
    </Card>
  );
}
