"use client";

// Popup Thông tin mã trên biểu đồ Đặt lệnh, theo mockup duyệt ngày 27/12/2026 (docs/paper-trading.md#tab-thông-tin): giá, giao
// dịch trong phiên, thang 52 tuần, hiệu suất, khối ngoại, thông tin cơ bản, cách đọc. Mọi con số do API tính
// (`/api/stocks/{mã}/summary`, bước giá đang hiện), giao diện chỉ định dạng; vị trí trên thang và độ dài thanh là phép chia để vẽ.
import { Activity, ChevronDown, ChevronUp, Globe, Info, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { Skeleton } from "@/components/ui/Skeleton";
import { getStockSummary } from "@/lib/api";
import { fmtBoardPrice, fmtDate, fmtDec2, fmtHourMinute, fmtInt, fmtPct2, fmtRate, fmtWeight, sharesParts, vndParts } from "@/lib/format";
import type { RealtimeDepth, StockSummary } from "@/lib/types";
import { LoadError } from "../LoadError";
import { SYNTHETIC, tone, useDepth } from "../PaperDepth";

/** Kết quả đã tải theo mã: chuyển qua lại không hỏi lại API trong 5 phút; quá hạn thì hỏi lại, vẫn hiện số cũ trong lúc chờ. */
const cache = new Map<string, { at: number; s: StockSummary }>();
const TTL_MS = 5 * 60_000;
const isFresh = (symbol: string) => Date.now() - (cache.get(symbol)?.at ?? 0) < TTL_MS;
/** Trạng thái thu gọn, giữ giữa các lần mở popup */
let lastFolded = false;

const upDown = (x: number | null | undefined) => (x == null || x === 0 ? "text-fg" : x > 0 ? "text-pos" : "text-neg");
const listVi = new Intl.ListFormat("vi", { type: "conjunction" });

const H2 = "m-0 flex items-center gap-1.5 text-sm font-semibold text-fg [&>svg]:size-[17px] [&>svg]:text-muted";
const RULE = "border-t border-line-strong";
const iconBtn = "grid size-[30px] cursor-pointer place-items-center rounded-[7px] text-muted transition-colors hover:bg-raised hover:text-fg focus-visible:outline-2 focus-visible:outline-pos max-sm:size-11";

function Term({ term, children, label, quiet }: { term: string; children: ReactNode; label?: ReactNode; quiet?: boolean }) {
  return <HelpTip term={term} label={label ?? term} quiet={quiet} float className="text-xs text-muted">{children}</HelpTip>;
}

function Num({ parts, className }: { parts: [string, string]; className?: string }) {
  return <span className={cx("whitespace-nowrap", parts[0] === "—" && "text-muted", className)}>{parts[0]}{parts[1] && <span className="text-xs font-medium text-muted"> {parts[1]}</span>}</span>;
}

/** Ba ô ngang cách nhau bằng vạch mảnh. */
function Trio({ label, cols, items }: { label: string; cols: string; items: { term: string; help: string; value: ReactNode }[] }) {
  return (
    <dl aria-label={label} className={cx("m-0 mt-3 grid gap-x-1 max-sm:mt-2 pop-dense:mt-1", cols)}>
      {items.map((x) => (
        <div key={x.term} className="min-w-0 border-l border-line-strong pl-4 first:border-0 first:pl-0 max-sm:pl-2">
          <dt><Term term={x.term} quiet>{x.help}</Term></dt>
          <dd className="m-0 mt-0.5 text-[17px] leading-snug font-semibold text-fg max-sm:text-[15px] pop-dense:mt-0 pop-dense:text-[15px]">{x.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Row({ term, children }: { term: ReactNode; children: ReactNode }) {
  return (
    <div className="mt-2 flex min-h-[22px] items-center justify-between gap-2 text-[13px] max-sm:mt-1.5 pop-dense:mt-0.5 pop-dense:min-h-5">
      <dt className="text-xs text-muted">{term}</dt>
      <dd className="m-0 font-semibold whitespace-nowrap text-fg">{children}</dd>
    </div>
  );
}

function Range52({ s }: { s: StockSummary }) {
  const span = s.high_52w - s.low_52w;
  const at = `${span > 0 ? Math.min(100, Math.max(0, ((s.price - s.low_52w) / span) * 100)) : 50}%`;
  return (
    <section aria-label="Biên độ giá 52 tuần" className="mb-4 rounded-[11px] bg-bg px-[15px] py-3 max-sm:px-3 pop-dense:mb-1.5 pop-dense:py-1">
      <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs text-muted">
        <HelpTip term="Biên độ 52 tuần" label="Biên độ 52 tuần" float className="text-[13px] font-semibold text-fg">
          Đáy và đỉnh trong phiên của 365 ngày gần nhất (giá đã điều chỉnh). Chấm trắng là giá đóng cửa phiên {fmtDate(s.as_of)}, không nhất thiết trùng với giá khớp.
        </HelpTip>
        <span>Đóng cửa <b className={cx("text-[13px] font-semibold", closeTone(s))}>{fmtBoardPrice(s.price)}</b></span>
      </div>
      <div role="img" aria-label={`Đóng cửa ${fmtBoardPrice(s.price)}, thấp nhất ${fmtBoardPrice(s.low_52w)}, cao nhất ${fmtBoardPrice(s.high_52w)}`}
        className="relative my-3.5 h-1.5 rounded-full bg-line-strong pop-dense:my-2">
        <div className="h-full rounded-full bg-pos" style={{ width: at }} />
        {/* Vạch chia mười phần bằng màu nền khung */}
        <div aria-hidden="true" className="absolute inset-0 grid grid-cols-10 divide-x divide-bg">{Array.from({ length: 10 }, (_, i) => <span key={i} />)}</div>
        <span className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-bg bg-fg ring-1 ring-pos" style={{ left: at }} />
      </div>
      <div className="flex justify-between text-xs text-muted">
        <span>Thấp <b className="ml-0.5 text-[13px] font-semibold text-fg">{fmtBoardPrice(s.low_52w)}</b></span>
        <span>Cao <b className="ml-0.5 text-[13px] font-semibold text-fg">{fmtBoardPrice(s.high_52w)}</b></span>
      </div>
    </section>
  );
}

/** Màu giá đóng cửa so với phiên trước. */
const closeTone = (s: StockSummary) => (s.prev_close == null || s.price === s.prev_close ? "text-ref" : s.price > s.prev_close ? "text-pos" : "text-neg");

function Foreign({ s, d }: { s: StockSummary; d: RealtimeDepth | null }) {
  const f = d?.foreign ?? null;
  const buy = f?.buy ?? null, sell = f?.sell ?? null;
  const room = f?.room ?? s.foreign_room;
  const none = buy == null && sell == null && room == null;
  const day = d?.status === "closed" ? d.session_day : null;
  return (
    <section aria-labelledby="qi-foreign" className="border-line-strong pl-[18px] sm:border-l max-sm:border-t max-sm:pt-3 max-sm:pl-0">
      <h2 id="qi-foreign" className={H2}><Globe aria-hidden="true" strokeWidth={1.6} />Khối ngoại{day && !none && <span className="ml-auto text-xs font-normal text-muted">Phiên {fmtDate(day)}</span>}</h2>
      <dl className="m-0">
        <Row term={<Term term="Mua" label={<><i aria-hidden="true" className="size-[7px] rounded-xs bg-pos" />Mua</>}>Khối lượng nhà đầu tư nước ngoài mua trong phiên. Thanh màu bên dưới so sánh khối lượng mua và bán.</Term>}><Num parts={sharesParts(buy)} /></Row>
        <Row term={<Term term="Bán" label={<><i aria-hidden="true" className="size-[7px] rounded-xs bg-neg" />Bán</>}>Khối lượng nhà đầu tư nước ngoài bán trong phiên. Độ dài hai màu là tương quan mua và bán, không phải tỷ lệ sở hữu.</Term>}><Num parts={sharesParts(sell)} /></Row>
        <div aria-hidden="true" className="my-2.5 flex h-[5px] gap-[3px] pop-dense:my-1.5">
          {(buy ?? 0) + (sell ?? 0) > 0
            ? <>{!!buy && <i className="rounded-full bg-pos" style={{ flex: buy }} />}{!!sell && <i className="rounded-full bg-neg" style={{ flex: sell }} />}</>
            : <i className="flex-1 rounded-full bg-line-strong" />}
        </div>
        <Row term={<Term term="Room còn lại">Số cổ phiếu khối ngoại còn được phép mua thêm và tỷ lệ trên tổng cổ phiếu lưu hành. Không phải tỷ lệ nước ngoài đang sở hữu.</Term>}>
          {s.foreign_room_pct == null ? <span className="text-muted">—</span> : fmtWeight(s.foreign_room_pct)}
        </Row>
      </dl>
      <p className="m-0 text-right text-xs text-muted">{none ? "Chưa có dữ liệu khối ngoại" : room == null ? "Chưa có dữ liệu room" : sharesParts(room).join(" ")}</p>
    </section>
  );
}

/** Dòng cuối Thông tin cơ bản: ngành, kỳ EPS; phần thiếu nói rõ là thiếu gì. */
function basicsNote(s: StockSummary): string {
  const missing = [s.industry ? null : "ngành", ...(s.eps_ttm == null ? ["P/E", "EPS"] : [])].filter((x) => x != null);
  return [
    s.industry && `Ngành: ${s.industry}`,
    s.eps_ttm != null && s.eps_period && `EPS 4 quý đến ${s.eps_period}`,
    s.eps_ttm != null && s.pe == null && "EPS không dương nên không tính P/E",
    missing.length > 0 && `Chưa có dữ liệu ${listVi.format(missing)}`,
  ].filter(Boolean).join(" · ") + ".";
}

function Content({ s, d, folded }: { s: StockSummary; d: RealtimeDepth | null; folded: boolean }) {
  // Có lệnh khớp đã lưu của phiên thì hiện giá khớp; không thì số cuối phiên từ nến ngày, ghi rõ là phiên nào
  const t = d?.trade?.price != null ? d.trade : null;
  const from = d?.coverage?.[0]?.from ?? null;
  const past = d?.status === "closed" && d.session_day ? ` ngày ${fmtDate(d.session_day)}` : "";
  const since = from ? `, tính từ ${fmtHourMinute(from)}` : "";
  const name = s.name ?? s.symbol;
  return (
    <>
      <div className="flex items-center justify-between gap-3 py-4 max-sm:py-3.5 pop-dense:py-1">
        <div className="flex min-w-0 items-center gap-3 max-sm:gap-2.5">
          <span aria-hidden="true" className="grid size-[46px] flex-none place-items-center rounded-xl bg-raised text-xl font-bold text-fg-2 max-sm:size-[39px] pop-dense:size-[38px]">{s.symbol.charAt(0)}</span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[23px] leading-tight font-bold tracking-wide text-fg max-sm:text-[21px] pop-dense:text-xl">{s.symbol}</span>
              {s.exchange && <span className="rounded-[5px] bg-raised px-1.5 py-0.5 text-xs font-semibold text-muted">{s.exchange}</span>}
            </div>
            <p title={name} className="m-0 mt-1 line-clamp-2 text-[13px] leading-snug text-muted max-sm:text-xs sm:line-clamp-1 pop-dense:mt-0">{name}</p>
          </div>
        </div>
        <div className="flex-none text-right">
          {t ? <Term term="Giá khớp" quiet>Giá của lệnh khớp gần nhất đã lưu, màu theo so sánh với giá tham chiếu, trần, sàn. Giá bảng điện {fmtBoardPrice(t.price)} là nghìn đồng mỗi cổ phiếu.</Term>
            : <Term term="Giá đóng cửa" quiet>Giá đóng cửa phiên {fmtDate(s.as_of)} (nến ngày đã điều chỉnh), màu theo so với phiên trước. Không phải giá trực tiếp.</Term>}
          <div className={cx("text-3xl leading-tight font-bold tracking-tight max-sm:text-[26px] pop-dense:text-2xl", t ? tone(t.price, d) : closeTone(s))}>{fmtBoardPrice(t ? t.price : s.price)}</div>
        </div>
      </div>

      <section aria-labelledby="qi-session" className={cx(RULE, "pt-3.5 pb-4 pop-dense:pt-1.5 pop-dense:pb-2")}>
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <h2 id="qi-session" className={H2}>{t ? "Giao dịch trong phiên" : "Giao dịch phiên gần nhất"}</h2>
          <span className="text-xs text-muted">{t ? (from ? `Lệnh khớp từ ${fmtHourMinute(from)}${past}` : past.replace(" ngày", "Phiên")) : `Phiên ${fmtDate(s.as_of)}`}</span>
        </div>
        <Trio label={`Giao dịch ${s.symbol}`} cols="grid-cols-3" items={[
          { term: "Khối lượng", help: t ? `Tổng số cổ phiếu đã khớp trong phiên${since}. Máy chủ bắt đầu lưu giữa phiên thì thấp hơn khối lượng cả phiên.` : `Khối lượng khớp cả phiên ${fmtDate(s.as_of)}.`, value: <Num parts={sharesParts(t ? t.volume : s.last_volume)} /> },
          { term: "Giá trị", help: t ? `Tổng giá trị các lệnh đã khớp trong phiên${since}.` : `Giá trị khớp ước tính phiên ${fmtDate(s.as_of)}: khối lượng nhân giá đóng cửa.`, value: <Num parts={vndParts(t ? t.value : s.last_value)} /> },
          { term: "KLTB 20 phiên", help: "Số cổ phiếu khớp trung bình mỗi phiên trong 20 phiên gần nhất. Khối lượng của phiên đang diễn ra có thể chưa đủ cả ngày.", value: <Num parts={sharesParts(s.avg_vol_20d)} /> },
        ]} />
      </section>

      <Range52 s={s} />

      {!folded && (
        <>
          <div className="mb-4 grid gap-[18px] max-sm:gap-3.5 sm:grid-cols-[1fr_1.12fr] pop-dense:mb-2">
            <section aria-labelledby="qi-perf">
              <h2 id="qi-perf" className={H2}><Activity aria-hidden="true" strokeWidth={1.8} />Hiệu suất & biến động</h2>
              <dl className="m-0">
                <Row term={<Term term="1 tháng">Thay đổi giá đóng cửa so với 21 phiên trước.</Term>}><span className={upDown(s.perf_1m)}>{fmtPct2(s.perf_1m)}</span></Row>
                <Row term={<Term term="3 tháng">Thay đổi giá đóng cửa so với 63 phiên trước.</Term>}><span className={upDown(s.perf_3m)}>{fmtPct2(s.perf_3m)}</span></Row>
                <Row term={<Term term="ATR 14 phiên">Biên độ thực trung bình của 14 phiên, theo tỷ lệ so với giá và theo nghìn đồng. Chỉ số này không cho biết hướng đi của giá.</Term>}>{fmtWeight(s.atr_pct)}</Row>
                <Row term="Biên độ bình quân">{s.atr == null ? "—" : <Num parts={[`±${fmtBoardPrice(s.atr)}`, "/ phiên"]} />}</Row>
              </dl>
            </section>
            <Foreign s={s} d={d} />
          </div>
          <section aria-labelledby="qi-basics" className={cx(RULE, "pt-3 pb-4 pop-dense:pt-1.5 pop-dense:pb-1.5")}>
            <div className="flex flex-wrap items-center justify-between gap-x-2">
              <h2 id="qi-basics" className={H2}>Thông tin cơ bản</h2>
              <Term term="Margin" label={<>Margin <b className="font-semibold text-fg">{s.margin_ratio_pct > 0 ? fmtRate(s.margin_ratio_pct) : "Không hỗ trợ"}</b></>}>
                Tỷ lệ giá trị lệnh mua được vay trong tài khoản Tập luyện khi chọn Margin, chỉ với rổ VN30. Tài khoản giải đấu không dùng Margin.
              </Term>
            </div>
            <Trio label={`Chỉ số cơ bản ${s.symbol}`} cols="grid-cols-[1.35fr_0.75fr_0.9fr]" items={[
              { term: "Vốn hóa", help: "Giá đóng cửa gần nhất nhân với số cổ phiếu đang lưu hành.", value: <Num parts={vndParts(s.market_cap)} /> },
              { term: "P/E", help: "Giá cổ phiếu chia cho EPS 4 quý gần nhất. Không hiển thị khi thiếu dữ liệu hoặc EPS không dương.", value: <Num parts={[fmtDec2(s.pe), ""]} /> },
              { term: "EPS", help: "Lợi nhuận sau thuế 4 quý gần nhất trên mỗi cổ phiếu, tính bằng đồng.", value: <Num parts={[fmtInt(s.eps_ttm), s.eps_ttm == null ? "" : "đ"]} /> },
            ]} />
            <p className="m-0 mt-2 text-xs text-muted pop-dense:mt-1">{basicsNote(s)}</p>
          </section>
        </>
      )}
    </>
  );
}

/** Cùng khung với bản đủ số nên số về không làm popup đổi chiều cao. */
function Waiting({ symbol, folded }: { symbol: string; folded: boolean }) {
  return (
    <div role="status" className={cx("flex flex-col gap-4 py-4 pop-dense:gap-2.5 pop-dense:py-2", folded ? "h-[318px] pop-dense:h-[232px]" : "h-[612px] max-sm:h-[760px] pop-dense:h-[415px]")}>
      <span className="sr-only">Đang tải thông tin {symbol}…</span>
      <Skeleton className="h-12 flex-none" />
      <Skeleton className="min-h-0 flex-1" />
      <Skeleton className="min-h-0 flex-1" />
      {!folded && <><Skeleton className="min-h-0 flex-[1.6]" /><Skeleton className="min-h-0 flex-1" /></>}
    </div>
  );
}

export function QuickInfo({ symbol, live, onClose }: { symbol: string; /** Tài khoản có luồng bước giá trực tiếp */ live: boolean; onClose: () => void }) {
  const depth = useDepth();
  const [state, setState] = useState<{ symbol: string; s: StockSummary | null; error: string | null }>(() => ({ symbol, s: cache.get(symbol)?.s ?? null, error: null }));
  const [attempt, setAttempt] = useState(0);
  const [folded, setFolded] = useState(lastFolded);
  const [guide, setGuide] = useState(false);
  const guideRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const hit = cache.get(symbol);
    const ctl = new AbortController();
    const load = hit && isFresh(symbol) ? Promise.resolve(hit.s) : getStockSummary(symbol, ctl.signal).then((s) => { cache.set(symbol, { at: Date.now(), s }); return s; });
    load.then((s) => { if (!ctl.signal.aborted) setState({ symbol, s, error: null }); })
      .catch((e: unknown) => { if (!ctl.signal.aborted) setState({ symbol, s: null, error: e instanceof Error ? e.message : "Không tải được thông tin mã." }); });
    return () => ctl.abort();
  }, [symbol, attempt]);
  useEffect(() => { if (guide) guideRef.current?.scrollIntoView({ block: "end" }); }, [guide]);

  // Đổi mã: giữ nguyên số của mã cũ (làm mờ) tới khi cả thông tin và bước giá của mã mới về, rồi đổi một lần
  const s = state.symbol === symbol ? state.s : cache.get(symbol)?.s ?? null;
  const error = state.symbol === symbol ? state.error : null;
  const d = depth.sym === symbol ? depth.d : null;
  const waitDepth = live && symbol !== SYNTHETIC && depth.sym !== symbol && !depth.error;
  const [held, setHeld] = useState<{ s: StockSummary; d: RealtimeDepth | null } | null>(null);
  const ready = s != null && !waitDepth;
  if (ready && (held?.s !== s || held.d !== d)) setHeld({ s, d });
  const shown = ready ? { s, d } : held ?? (s ? { s, d } : null);
  const dim = shown != null && (!ready || depth.offline);

  return (
    <div className="tabular-nums">
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line-strong bg-surface py-2.5 pr-3.5 pl-5 max-sm:py-1 max-sm:pr-1.5 max-sm:pl-3.5 pop-dense:py-1">
        <h1 className="m-0 flex items-center gap-2 text-sm font-semibold text-fg"><Info aria-hidden="true" className="size-[18px] text-pos" strokeWidth={1.8} />Thông tin mã</h1>
        <div className="flex items-center gap-2 max-sm:gap-0">
          <button type="button" aria-pressed={folded} aria-label={folded ? "Mở đầy đủ" : "Thu gọn"} title={folded ? "Mở đầy đủ" : "Thu gọn"}
            onClick={() => { lastFolded = !folded; setFolded(!folded); }} className={cx(iconBtn, folded && "text-pos")}>
            {folded ? <ChevronDown aria-hidden="true" className="size-[17px]" /> : <ChevronUp aria-hidden="true" className="size-[17px]" />}
          </button>
          <button type="button" aria-label="Đóng" title="Đóng (Esc)" onClick={onClose} className={iconBtn}><X aria-hidden="true" className="size-[18px]" /></button>
        </div>
      </div>
      <div aria-busy={!ready && !error} className={cx("px-5 transition-opacity duration-150 max-sm:px-3.5", dim && !error && "opacity-60")}>
        {error && !s ? <div className="py-6"><LoadError message={error} onRetry={() => { setState({ symbol, s: null, error: null }); setAttempt((n) => n + 1); }} /></div>
          : shown ? <Content s={shown.s} d={shown.d} folded={folded} /> : <Waiting symbol={symbol} folded={folded} />}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-strong bg-sunken px-5 py-2.5 text-xs text-muted max-sm:px-3.5 pop-dense:py-1">
        <span role={depth.offline ? "status" : undefined}>{depth.offline ? "Mất kết nối giá, đang thử lại" : "Giá tính bằng nghìn đồng"}</span>
        <button type="button" aria-expanded={guide} aria-controls="qi-guide" onClick={() => setGuide(!guide)}
          className="relative inline-flex cursor-pointer items-center gap-1 rounded font-semibold text-pos before:absolute before:-inset-x-2 before:-inset-y-2.5 pop-dense:before:-inset-y-1 before:content-[''] focus-visible:outline-2 focus-visible:outline-pos">
          {guide ? "Ẩn hướng dẫn" : "Cách đọc số liệu"}
          {guide ? <ChevronUp aria-hidden="true" className="size-3.5" /> : <ChevronDown aria-hidden="true" className="size-3.5" />}
        </button>
      </div>
      <div id="qi-guide" ref={guideRef} hidden={!guide} className="border-t border-line-strong px-5 py-3.5 text-[13px] leading-relaxed text-muted max-sm:px-3.5">
        <p className="m-0"><b className="font-semibold text-fg">Giá khớp</b> là giá của lệnh khớp gần nhất. Thang 52 tuần dùng giá đóng cửa của phiên đã hoàn tất. Hai mức này có thể khác nhau.</p>
        <p className="m-0 mt-2"><b className="font-semibold text-fg">Đơn vị:</b> giá theo bảng điện, khối lượng tính bằng cổ phiếu, giá trị và vốn hóa tính bằng đồng. Dấu — là chưa có dữ liệu.</p>
        <p className="m-0 mt-2">Chọn tên chỉ số để xem giải thích.</p>
      </div>
    </div>
  );
}
