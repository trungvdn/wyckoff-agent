"use client";

// Hộp Kế hoạch của bạn (docs/wyckoff-reading.md#kế-hoạch-của-bạn): giá vào, cắt lỗ, mức lỗ chịu được; máy chủ tính số cổ phiếu và lưu theo
// tài khoản, kiểm lại sau mỗi phiên. Vốn chỉ dùng để tính, không lưu. Không có mức giá nào do hệ thống đề xuất.
import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { UpgradeLink } from "@/components/billing/UpgradeLink";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { Toggle } from "@/components/ui/Toggle";
import { ApiError, deleteReadingPlan, getReadingPlan, postPositionSize, saveReadingPlan } from "@/lib/api";
import { fmtBoardPrice, fmtDate, fmtInt, fmtMoney, fmtPct2, fmtPrice, fmtRate, fmtWeight } from "@/lib/format";
import { PAPER_HREF } from "@/lib/market";
import type { MyReadingPlan, PlanNotify, PlanView, PositionSize } from "@/lib/readingPlan";
import { parsePrice } from "@/lib/wyckoffPro";
import { DialogBody, ProDialog } from "./ProDialog";
import css from "./Pro.module.css";

type OpenPlan = Extract<PlanView, { status: "open" }>;
const ALL_ON: PlanNotify = { confirm: true, stop: true, change: true };
const TONE: Record<MyReadingPlan["status"], string> = { open: "text-fg-2", confirm: "text-pos", stop: "text-neg" };
const MAX_PRICE = 100_000, MAX_CAPITAL = 1e13;
/** Giá điền vào ô nhập: không dấu chấm nghìn để `parsePrice` đọc lại được */
const priceInput = (v: number) => fmtPrice(v).replace(/\./g, "");
/** Khoản lỗ hiện dấu trừ; bằng 0 thì để nguyên, không thành "-0 đ" */
const loss = (v: number | null) => (v ? -v : 0);
const parseVnd = (raw: string) => { const digits = raw.replace(/\D/g, ""); return digits ? Number(digits) : null; };

/** Bản nhớ ở trình duyệt của phiên bản trước khi kế hoạch lưu theo tài khoản: chỉ đọc để điền sẵn, lưu xong thì xóa */
const legacyKey = (symbol: string) => `wyckoff-plan:${symbol}`;
function legacy(symbol: string): { entry: string; stop: string; risk?: string } | null {
  try {
    const v: unknown = JSON.parse(window.localStorage.getItem(legacyKey(symbol)) ?? "null");
    const p = v as { entry?: unknown; stop?: unknown; risk?: unknown } | null;
    return typeof p?.entry === "string" && typeof p.stop === "string" ? { entry: p.entry, stop: p.stop, risk: typeof p.risk === "string" ? p.risk : undefined } : null;
  } catch {
    return null;
  }
}

export function PlanDialog({ symbol, onClose }: { symbol: string; onClose: () => void }) {
  const [nonce, setNonce] = useState(0);
  const [result, setResult] = useState<{ nonce: number; data?: PlanView; error?: { text: string; code?: string } } | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    getReadingPlan(symbol, ctrl.signal).then((data) => setResult({ nonce, data })).catch((e: unknown) => {
      if (!ctrl.signal.aborted) setResult({ nonce, error: e instanceof ApiError ? { text: e.message, code: e.code } : { text: "Chưa tải được kế hoạch. Kiểm tra kết nối rồi thử lại." } });
    });
    return () => ctrl.abort();
  }, [symbol, nonce]);
  const { data, error } = result?.nonce === nonce ? result : {};
  return (
    <ProDialog raw short={!!error || (!!data && data.status !== "open")} variant="narrow" icon="flag" title="Kế hoạch của bạn" onClose={onClose}
      sub={[symbol, "Khung ngày", data?.status === "open" && `Phiên ${fmtDate(data.as_of)}`].filter(Boolean).join(" · ")}>
      {data?.status === "open" ? <PlanForm data={data} /> : <DialogBody>{error ? (
        <div role="alert">
          <p className="mt-0 mb-3 text-neg">{error.text}</p>
          {error.code === "view_limit" ? <UpgradeLink variant="button">Xem các gói</UpgradeLink>
            : <button type="button" onClick={() => setNonce((n) => n + 1)} className={css.outline}>Thử lại</button>}
        </div>
      ) : !data ? (
        <div role="status" aria-label="Đang tải kế hoạch">
          <div className={css.planFields}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[76px]" />)}</div>
          <Skeleton className="mt-4 h-[172px]" />
          <Skeleton className="mt-4 h-[150px]" />
        </div>
      ) : data.status === "index" ? (
        <p className="m-0">{symbol} là chỉ số, không mua bán trực tiếp được nên không lập kế hoạch. Chọn một mã cổ phiếu trong Watchlist.</p>
      ) : (
        <>
          <p className="mt-0 mb-4">Tính số cổ phiếu theo mức lỗ bạn chịu được, xem trước rủi ro kẹt hàng T+2, lưu kế hoạch và nhận tin sau phiên khi lý do ban đầu không còn đúng.</p>
          <UpgradeLink variant="button">Xem các gói</UpgradeLink>
        </>
      )}</DialogBody>}
    </ProDialog>
  );
}

function PlanForm({ data }: { data: OpenPlan }) {
  const { symbol } = data, id = useId(), form = `${id}-form`;
  const [saved, setSaved] = useState(data.my_plan);
  const [draft, setDraft] = useState(() => {
    const p = data.my_plan, old = p ? null : legacy(symbol);
    return {
      entry: p ? priceInput(p.entry) : old?.entry ?? priceInput(data.close), stop: p ? priceInput(p.stop) : old?.stop ?? "",
      risk: p ? priceInput(p.risk_pct).replace(/,?0+$/, "") : old?.risk ?? "1", capital: "100.000.000",
    };
  });
  const [notify, setNotify] = useState<PlanNotify>(saved?.notify ?? ALL_ON);
  const [size, setSize] = useState<{ key: string; data?: PositionSize; error?: string } | null>(null);
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const statusRef = useRef<HTMLParagraphElement>(null), removeRef = useRef<HTMLButtonElement>(null);

  const entry = parsePrice(draft.entry), stop = parsePrice(draft.stop), risk = parsePrice(draft.risk), money = parseVnd(draft.capital);
  const invalid = entry === null ? "Nhập giá vào bằng nghìn đồng, ví dụ 13,80." : entry > MAX_PRICE ? "Giá vào quá lớn. Giá tính bằng nghìn đồng, ví dụ 13,80."
    : stop === null ? "Nhập mức cắt lỗ để tính số cổ phiếu." : stop >= entry ? "Mức cắt lỗ phải thấp hơn giá vào."
      : risk === null || risk > 100 ? "Mức lỗ tối đa là một số từ trên 0 tới 100." : null;
  const wrong = entry === null || entry > MAX_PRICE ? "entry" : stop === null || stop >= entry ? "stop" : risk === null || risk > 100 ? "risk" : money === null || money <= 0 ? "capital" : null;
  const problem = invalid ?? (money === null || money <= 0 ? "Nhập số vốn lớn hơn 0." : null);      // vốn chỉ để tính, không cản việc lưu

  // Kết quả chỉ hiện khi đúng với số đang nhập, không để số tiền cũ đi kèm mức giá mới
  const key = `${entry}|${stop}|${money}|${risk}|${retry}`;
  useEffect(() => {
    if (problem || entry === null || stop === null || money === null || risk === null) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      postPositionSize(symbol, { entry, stop, capital_vnd: money, risk_pct: risk }, ctrl.signal).then((r) => setSize({ key, data: r })).catch((e: unknown) => {
        const known = e instanceof ApiError && (e.status === 401 || e.status === 403);
        if (!ctrl.signal.aborted) setSize({ key, error: known ? e.message : "Chưa tính được số cổ phiếu. Kiểm tra kết nối rồi thử lại." });
      });
    }, 250);
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, [symbol, entry, stop, money, risk, problem, key]);
  const now = !problem && size?.key === key ? size : null, live = now?.data ?? null;

  // Đã lưu thì theo mốc lúc lưu. Cấu trúc có thể đã dời mốc: báo và cho lưu lại
  const confirm = saved ? saved.confirm : data.confirm;
  const moved = saved !== null && data.confirm !== null && fmtPrice(data.confirm) !== fmtPrice(saved.confirm);
  const noConfirm = confirm === null && data.confirm === null;
  const same = saved !== null && !moved && saved.entry === entry && saved.stop === stop && saved.risk_pct === risk
    && (Object.keys(notify) as (keyof PlanNotify)[]).every((k) => notify[k] === saved.notify[k]);
  const canSave = !invalid && !same && !busy;

  const edit = (patch: Partial<typeof draft>) => { setDraft({ ...draft, ...patch }); setMessage(null); };
  const flip = (k: keyof PlanNotify) => (v: boolean) => { setNotify({ ...notify, [k]: v }); setMessage(null); };
  /** `gone`: nút vừa bấm biến mất khi xong, chuyển chỗ đứng của bàn phím sang câu báo; còn nút thì giữ nguyên */
  async function run(action: () => Promise<string>, gone = false) {
    setBusy(true);
    setMessage(null);
    try {
      setMessage({ text: await action() });
    } catch (e: unknown) {
      const known = e instanceof ApiError && [401, 403, 409].includes(e.status);
      setMessage({ bad: true, text: known ? e.message : "Chưa thực hiện được. Kiểm tra kết nối rồi bấm lại." });
    } finally {
      setBusy(false);
      setAsking(false);
      if (gone) statusRef.current?.focus();
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!canSave || entry === null || stop === null || risk === null) return;
    void run(async () => {
      setSaved(await saveReadingPlan(symbol, { entry, stop, risk_pct: risk, notify_confirm: notify.confirm, notify_stop: notify.stop, notify_change: notify.change }));
      try { window.localStorage.removeItem(legacyKey(symbol)); } catch { /* trình duyệt chặn lưu trữ */ }
      return "Đã lưu kế hoạch";
    });
  }
  const remove = () => run(async () => {
    try { await deleteReadingPlan(symbol); }
    catch (e: unknown) { if (!(e instanceof ApiError && e.status === 404)) throw e; }      // đã xóa ở tab khác
    setSaved(null);
    return "Đã xóa kế hoạch";
  }, true);

  const field = (name: "entry" | "stop" | "risk" | "capital", label: string, unit: string, onChange: (v: string) => void) => (
    <div>
      <div className={css.planLabel}><label htmlFor={`${id}-${name}`} className={css.fieldLabel}>{label}</label><small id={`${id}-${name}-unit`}>{unit}</small></div>
      <div className={css.priceField}>
        <input id={`${id}-${name}`} value={draft[name]} onChange={(e) => onChange(e.target.value)} inputMode={name === "capital" ? "numeric" : "decimal"} maxLength={name === "capital" ? 18 : 10}
          aria-invalid={(wrong === name && draft[name] !== "") || undefined} aria-describedby={`${id}-${name}-unit${wrong === name ? ` ${id}-result` : ""}`} />
      </div>
    </div>
  );
  const line = (label: string, value: string, tone = "") => <div className={css.between}><dt>{label}</dt><dd className={cx("m-0 text-right font-semibold", tone || "text-fg")}>{value}</dd></div>;

  // Mở hộp đã có kế hoạch thì tóm tắt nằm trên cùng. Vừa lưu lần đầu thì nằm dưới kết quả, để các ô đang xem đứng yên
  const summary = saved && (
    <div className={cx(css.evidence, "flex-col gap-0.5!")}>
      <b className="text-fg">Đã lưu ngày {fmtDate(saved.saved)}: vào {fmtPrice(saved.entry)}, cắt lỗ {fmtPrice(saved.stop)}</b>
      <span className={TONE[saved.status]}>{saved.note}</span>
    </div>
  );

  return (
    <DialogBody foot={(
      <>
        {saved && (asking ? (
          <>
            <button type="button" disabled={busy} onClick={() => void remove()} className={cx(css.outline, "text-neg")}>Xóa kế hoạch này</button>
            <button type="button" autoFocus disabled={busy} onClick={() => { setAsking(false); setTimeout(() => removeRef.current?.focus(), 0); }} className={css.outline}>Giữ lại</button>
          </>
        ) : <button ref={removeRef} type="button" disabled={busy} onClick={() => { setAsking(true); setMessage(null); }} className={css.outline}>Xóa</button>)}
        <p ref={statusRef} role={message?.bad ? "alert" : "status"} tabIndex={-1} className={cx(css.footNote, message?.bad ? "text-neg" : "text-pos")}>{message?.text}</p>
        {/* aria-disabled thay disabled: lưu xong nút vẫn giữ focus */}
        <button type="submit" form={form} aria-disabled={!canSave} className={cx(css.primary, css.planSave)}>{busy ? "Đang xử lý" : same ? "Đã lưu" : saved ? "Lưu thay đổi" : "Lưu kế hoạch"}</button>
      </>
    )}>
      {data.my_plan && <div className="mb-4">{summary ?? <div className={css.evidence}>Đã xóa kế hoạch. Các số dưới đây chưa lưu.</div>}</div>}
      <form id={form} onSubmit={submit} autoComplete="off" className={css.planFields}>
        {field("entry", "Giá vào", "nghìn đồng", (v) => edit({ entry: v }))}
        {field("stop", "Cắt lỗ", "nghìn đồng", (v) => edit({ stop: v }))}
        {field("capital", "Vốn", "đồng, không lưu", (v) => { const n = parseVnd(v); edit({ capital: n === null ? "" : fmtInt(Math.min(n, MAX_CAPITAL)) }); })}
        {field("risk", "Chịu lỗ tối đa", "% vốn", (v) => edit({ risk: v }))}
      </form>
      <div id={`${id}-result`} aria-live="polite" className={css.planResult}>
        {problem ? <p className="m-0">{problem}</p> : now?.error ? (
          <p className="m-0"><span className="text-neg">{now.error}</span> <button type="button" onClick={() => setRetry((n) => n + 1)} className={css.link}>Thử lại</button></p>
        ) : (
          <dl className="m-0 grid gap-1.5" aria-busy={!live || undefined}>
            <div className={css.between}><dt className="font-semibold text-fg">Mua tối đa</dt><dd className={cx("m-0 leading-7 font-semibold", live ? "text-xl text-fg" : "text-muted")}>{live ? `${fmtInt(live.quantity)} cổ phiếu` : "Đang tính"}</dd></div>
            {line("Giá trị lệnh", live ? `${fmtMoney(live.value_vnd)} (${fmtWeight(live.value_pct)} vốn)` : "—")}
            {line(`Lỗ nếu cắt ở ${fmtPrice(stop)}`, live ? fmtMoney(loss(live.loss_vnd)) : "—", live?.loss_vnd ? "text-neg" : "")}
            {line("Lỗ nếu giảm sàn 2 phiên trước khi hàng về (T+2)", live ? `${fmtMoney(loss(live.floor_loss_vnd))} (${fmtPct2(loss(live.floor_loss_pct))} vốn)` : "—", live?.floor_loss_vnd ? "text-neg" : "")}
            <p className={cx(css.small, "m-0")}>{live?.quantity === 0 ? "Mức lỗ này chưa đủ cho một lô 100 cổ phiếu." : live ? `Đã gồm phí ${fmtRate(live.fee_pct)} mỗi chiều, thuế bán ${fmtRate(live.sell_tax_pct)}.` : "\u00a0"}</p>
          </dl>
        )}
      </div>
      <Link href={`${PAPER_HREF}?ma=${symbol}${entry !== null && !invalid ? `&gia=${fmtBoardPrice(entry).replace(/,/g, "")}` : ""}`} className={cx(css.link, "mt-2")}>Thử bằng vốn ảo ở Đầu tư giả lập</Link>
      {!data.my_plan && summary && <div className="mt-3">{summary}</div>}
      <section aria-labelledby={`${id}-notify`} className={css.savedRules}>
        <b id={`${id}-notify`} className="text-fg">Báo tôi sau phiên khi</b>
        <Toggle label={confirm !== null ? `Đóng cửa trên ${fmtPrice(confirm)}` : "Đóng cửa trên mốc xác nhận"}
          note={noConfirm ? "Cấu trúc hiện chưa có mốc xác nhận phía trên" : moved ? `Cấu trúc nay có mốc ${fmtPrice(data.confirm)}, bấm Lưu thay đổi để theo mốc mới` : "Mốc xác nhận của cấu trúc lúc lưu"}
          checked={notify.confirm && !noConfirm} disabled={noConfirm} onChange={flip("confirm")} />
        <Toggle label="Đóng cửa dưới mức cắt lỗ" checked={notify.stop} onChange={flip("stop")} />
        <Toggle label="Giai đoạn hoặc pha thay đổi" checked={notify.change} onChange={flip("change")} />
        <p className={cx(css.small, "mt-2 mb-0!")}>
          {symbol === "DEMO" ? "Mã mẫu có dữ liệu cố định nên không phát sinh tin. Với mã thật, tin hiện" : "Tin hiện"} ở chuông thông báo, và gửi qua Telegram hoặc email nếu bạn đã{" "}
          <Link href="/tai-khoan/thong-bao" className="underline underline-offset-2">bật kênh nhận</Link>. Trang không tự đặt lệnh.
        </p>
      </section>
    </DialogBody>
  );
}
