"use client";

// Hai khung kế hoạch của Hồ sơ Wyckoff: của hệ thống (quy tắc cố định) và của bạn (khối lượng theo mức lỗ chịu được, máy
// chủ tính, không lưu vốn). Kế hoạch lưu theo tài khoản và được kiểm lại sau phiên (SavedPlan.tsx).
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { UpgradeLink } from "@/components/billing/UpgradeLink";
import { parsePrice } from "@/components/portfolio/orderFormBits";
import { cx } from "@/components/ui/Card";
import { ApiError, postPositionSize } from "@/lib/api";
import { fmtBoardPrice, fmtInt, fmtPct, fmtPrice, fmtMoney, fmtRate, fmtWeight } from "@/lib/format";
import { PAPER_HREF } from "@/lib/market";
import type { MyReadingPlan, PositionSize, SystemPlan, WyckoffReading } from "@/lib/reading";
import { Mark, SECONDARY_BTN } from "./bits";
import { SavedPlan } from "./SavedPlan";

const STATUS: Record<SystemPlan["status"], string> = { in: "Giá đang trong vùng", above: "Giá đã cao hơn vùng", below: "Giá thấp hơn vùng", wait: "Chưa mở, đang chờ phiên SOS" };
/** Giá điền vào ô nhập: không dấu chấm nghìn để `parsePrice` đọc lại được */
const priceInput = (v: number) => fmtPrice(v).replace(/\./g, "");
const card = "rounded-[10px] border border-line bg-surface p-4 wide:p-5";

export interface Draft { entry: string; stop: string }

function Gate({ title, children }: { title: string; children: ReactNode }) {
  return <section className={card}><h2 className="m-0 text-[17px] font-semibold">{title}</h2><p className="mt-1.5 mb-3.5 max-w-[60ch] text-[13.5px] text-fg-2">{children}</p><UpgradeLink variant="button">Xem các gói</UpgradeLink></section>;
}

export function Plans({ data, planIndex, onPlanIndex }: { data: WyckoffReading; planIndex: number; onPlanIndex: (i: number) => void }) {
  const items = data.plans?.items ?? [];
  const plan = items[planIndex] ?? items[0] ?? null;
  const [draft, setDraft] = useState<Draft>(data.my_plan ? { entry: priceInput(data.my_plan.entry), stop: priceInput(data.my_plan.stop) }
    : { entry: priceInput(data.bars[data.bars.length - 1].c), stop: plan ? priceInput(plan.stop) : "" });
  if (data.locked) {
    return (
      <div className={cx("grid gap-4", data.plans_open && "wide:grid-cols-2")}>
        {data.plans_open && <Gate title="Kế hoạch của hệ thống">Xem vùng mua, mức cắt lỗ của từng kiểu vào lệnh Wyckoff, vì sao mức đó được chọn, điều kiện nào đã đạt và kết quả kiểm chứng trên dữ liệu cũ.</Gate>}
        <Gate title="Kế hoạch của bạn">Tính số cổ phiếu theo mức lỗ bạn chịu được, xem trước rủi ro kẹt hàng T+2, lưu kế hoạch và nhận tin sau phiên khi lý do ban đầu không còn đúng.</Gate>
      </div>
    );
  }
  return (
    <div className="grid items-start gap-4 wide:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
      <section aria-labelledby="sys-h" className={card}>
        <h2 id="sys-h" className="m-0 text-[17px] font-semibold">Kế hoạch của hệ thống</h2>
        <p className="mt-1 mb-3.5 max-w-[74ch] text-[13.5px] text-fg-2">Các mức giá tính bằng quy tắc cố định từ cấu trúc nền, giống nhau cho mọi người dùng. Hệ thống không biết vốn hay hoàn cảnh của bạn.</p>
        {plan ? (
          <SystemPlanCard items={items} plan={plan} onPick={onPlanIndex} onCopy={() => { setDraft({ entry: priceInput(plan.to), stop: priceInput(plan.stop) }); document.getElementById("plan-entry")?.focus(); }} />
        ) : (
          <div className="rounded-lg bg-sunken px-3.5 py-3 text-[13.5px] text-fg-2">
            <b className="block font-semibold text-fg">{data.plans ? "Hiện không có vùng mua" : "Phần này chưa mở"}</b>
            {data.plans?.reason ?? "Vùng mua và cắt lỗ của hệ thống sẽ mở sau khi rà soát quy định xong. Bạn vẫn lập được kế hoạch của mình ở khung bên cạnh."}
          </div>
        )}
      </section>
      <MyPlan data={data} plan={plan} draft={draft} setDraft={setDraft} />
    </div>
  );
}

function SystemPlanCard({ items, plan, onPick, onCopy }: { items: SystemPlan[]; plan: SystemPlan; onPick: (i: number) => void; onCopy: () => void }) {
  const met = plan.conditions.filter((c) => c.met).length;
  const row = "border-b border-grid py-3 sm:grid sm:grid-cols-[150px_1fr] sm:gap-3";
  return (
    <>
      <div role="group" aria-label="Kiểu vào lệnh" className="grid gap-2 sm:grid-cols-2">
        {items.map((p, i) => {
          const m = p.conditions.filter((c) => c.met).length;
          return (
            <button key={p.id} type="button" aria-pressed={p === plan} onClick={() => onPick(i)}
              className={cx("cursor-pointer rounded-lg border px-3.5 py-2.5 text-left transition-colors", p === plan ? "border-attn bg-attn-soft" : "border-line-strong hover:bg-sunken")}>
              <b className="block text-sm font-semibold">{p.name}</b><span className="block text-[12.5px] text-muted">{p.when}</span>
              <span className={cx("block text-[12.5px] tabular-nums", p.status === "in" ? "text-event" : "text-muted")}>{STATUS[p.status]}, đạt {fmtInt(m)} trên {fmtInt(p.conditions.length)} điều kiện</span>
            </button>
          );
        })}
      </div>
      <dl className="mt-3.5 mb-0 border-t border-line text-[13.5px] tabular-nums">
        <div className={row}><dt className="text-[13px] text-muted">Vùng mua<b className="block text-[19px] leading-snug font-semibold whitespace-nowrap text-fg">{fmtPrice(plan.from)}–{fmtPrice(plan.to)}</b></dt><dd className="m-0 max-w-[62ch] text-fg-2 max-sm:mt-1.5">{plan.zone_text}</dd></div>
        <div className={row}><dt className="text-[13px] text-muted">Cắt lỗ<b className="block text-[19px] leading-snug font-semibold text-neg">{fmtPrice(plan.stop)}</b>{fmtPct(plan.stop_pct)} tính từ {fmtPrice(plan.to)}</dt><dd className="m-0 max-w-[62ch] text-fg-2 max-sm:mt-1.5">{plan.stop_text}</dd></div>
        <div className={row}>
          <dt className="text-[13px] text-muted">Điều kiện<b className="block text-[19px] leading-snug font-semibold text-fg">{fmtInt(met)} trên {fmtInt(plan.conditions.length)}</b></dt>
          <dd className="m-0 max-sm:mt-1.5"><ul className="m-0 grid list-none gap-1.5 p-0">{plan.conditions.map((c) => <li key={c.text} className="grid grid-cols-[18px_1fr] gap-1.5"><Mark on={c.met} />{c.text}</li>)}</ul></dd>
        </div>
      </dl>
      <p className="my-3.5 rounded-lg bg-event-soft px-3.5 py-3 text-[13.5px] text-fg-2 tabular-nums">{plan.proof}</p>
      <button type="button" onClick={onCopy} className={SECONDARY_BTN}>Chép giá sang kế hoạch của bạn</button>
    </>
  );
}

const parseVnd = (raw: string) => { const digits = raw.replace(/\D/g, ""); return digits ? Number(digits) : null; };
/** Bản nhớ ở trình duyệt của phiên bản trước: chỉ đọc để điền sẵn ô nhập khi tài khoản chưa có kế hoạch */
const storeKey = (symbol: string) => `wyckoff-plan:${symbol}`;

function MyPlan({ data, plan, draft, setDraft }: { data: WyckoffReading; plan: SystemPlan | null; draft: Draft; setDraft: (d: Draft) => void }) {
  const [capital, setCapital] = useState("100.000.000");
  const [risk, setRisk] = useState(data.my_plan ? priceInput(data.my_plan.risk_pct).replace(/,?0+$/, "") : "1");
  const [result, setResult] = useState<{ key: string; data: PositionSize } | null>(null);
  const [failed, setFailed] = useState<{ key: string; text: string } | null>(null);
  const [retry, setRetry] = useState(0);
  const [saved, setSaved] = useState<MyReadingPlan | null>(data.my_plan);
  const entry = parsePrice(draft.entry), stop = parsePrice(draft.stop), money = parseVnd(capital), pct = parsePrice(risk);
  const planProblem = entry == null ? "Nhập giá vào." : entry < 0.01 || entry > 100_000 ? "Giá vào chưa hợp lệ. Giá tính bằng nghìn đồng, ví dụ 13,80." : stop == null ? "Nhập mức cắt lỗ để tính số cổ phiếu." : stop < 0.01 ? "Mức cắt lỗ chưa hợp lệ." : stop >= entry ? "Mức cắt lỗ phải thấp hơn giá vào."
    : pct == null || pct <= 0 || pct > 100 ? "Mức lỗ tối đa là một số từ trên 0 tới 100." : null;
  const problem = planProblem ?? (money == null || money <= 0 ? "Nhập số vốn lớn hơn 0." : null);   // vốn chỉ để tính, không cản việc lưu
  // Kết quả chỉ hiện khi đúng với số đang nhập, không để số tiền cũ đi kèm mức giá mới
  const key = `${data.symbol}|${entry}|${stop}|${money}|${pct}`;

  // Bản nhớ cũ ở trình duyệt: đọc sau khi dựng xong để không lệch HTML của máy chủ
  useEffect(() => {
    if (data.my_plan) return;
    const t = setTimeout(() => {
      try {
        const v = JSON.parse(localStorage.getItem(storeKey(data.symbol)) ?? "null") as { entry?: string; stop?: string; risk?: string } | null;
        if (v?.entry && v.stop) { setDraft({ entry: v.entry, stop: v.stop }); if (v.risk) setRisk(v.risk); }
      } catch { /* trình duyệt chặn lưu trữ: bỏ qua */ }
    }, 0);
    return () => clearTimeout(t);
  }, [data.symbol, data.my_plan, setDraft]);

  useEffect(() => {
    if (problem || entry == null || stop == null || money == null || pct == null) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      postPositionSize(data.symbol, { entry, stop, capital_vnd: money, risk_pct: pct }, ctrl.signal)
        .then((r) => { setResult({ key, data: r }); setFailed(null); })
        .catch((e: unknown) => {
          // Gói hoặc phiên hết hạn: câu của máy chủ nói rõ lý do; lỗi khác (kể cả 422 tiếng Anh) dùng câu chung
          const known = e instanceof ApiError && (e.status === 401 || e.status === 403);
          if (!ctrl.signal.aborted) setFailed({ key, text: known ? e.message : "Không tính được số cổ phiếu. Kiểm tra kết nối rồi thử lại." });
        });
    }, 250);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [data.symbol, entry, stop, money, pct, problem, key, retry]);

  const edit = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });
  const error = failed?.key === key ? failed.text : null;
  const live = !problem && !error && result?.key === key ? result.data : null;
  const field = (id: string, label: string, unit: string, value: string, onChange: (v: string) => void, mode: "decimal" | "numeric" = "decimal") => (
    <div className="grid grid-cols-[1fr_148px] items-center gap-2.5">
      <label htmlFor={id} className="text-[13px] text-fg-2">{label}<small className="block text-xs text-muted">{unit}</small></label>
      <input id={id} inputMode={mode} autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full rounded-md border border-line-strong bg-sunken px-2.5 text-right font-semibold tabular-nums outline-none focus:border-attn" />
    </div>
  );
  const line = (label: string, value: string, cls = "") => <div className="flex justify-between gap-3 text-[13px]"><dt className="text-muted">{label}</dt><dd className={cx("m-0 text-right font-semibold", cls)}>{value}</dd></div>;
  return (
    <section aria-labelledby="my-h" className={cx(card, "flex flex-col gap-3")}>
      <h2 id="my-h" className="m-0 text-[17px] font-semibold">Kế hoạch của bạn</h2>
      {field("plan-entry", "Giá vào", "nghìn đồng", draft.entry, (v) => edit({ entry: v }))}
      {field("plan-stop", "Cắt lỗ", "nghìn đồng", draft.stop, (v) => edit({ stop: v }))}
      {field("plan-capital", "Vốn", "đồng, chỉ dùng để tính, không lưu", capital, (v) => { const n = parseVnd(v); setCapital(n == null ? "" : fmtInt(Math.min(n, 1e13))); }, "numeric")}
      {field("plan-risk", "Chịu lỗ tối đa", "% vốn", risk, setRisk)}
      <div aria-live="polite" className="min-h-[176px] border-t border-line pt-3">
        {problem ? <p className="m-0 text-[13.5px] text-muted">{problem}</p> : error ? (
          <div className="text-[13.5px]"><p className="mt-0 mb-2.5 text-neg">{error}</p><button type="button" onClick={() => { setFailed(null); setRetry((n) => n + 1); }} className={SECONDARY_BTN}>Thử lại</button></div>
        ) : (
          <dl className="m-0 grid gap-1.5 tabular-nums">
            <div className="flex items-center justify-between gap-3"><dt className="text-[13px]">Mua tối đa</dt><dd className={cx("m-0 leading-6 font-semibold", live ? "text-xl" : "text-sm text-muted")}>{live ? `${fmtInt(live.quantity)} cổ phiếu` : "Đang tính"}</dd></div>
            {line("Giá trị lệnh", live ? `${fmtMoney(live.value_vnd)} (${fmtWeight(live.value_pct)} vốn)` : "—")}
            {line(`Lỗ nếu cắt ở ${fmtPrice(stop)}`, live ? fmtMoney(-live.loss_vnd) : "—", live?.loss_vnd ? "text-neg" : "")}
            {line("Lỗ nếu giảm sàn 2 phiên trước khi hàng về (T+2)", live ? `${fmtMoney(-live.floor_loss_vnd)} (${fmtPct(-(live.floor_loss_pct ?? 0))} vốn)` : "—", live?.floor_loss_vnd ? "text-neg" : "")}
            <p className="m-0 text-xs text-muted">{live?.quantity === 0 ? "Mức lỗ này chưa đủ cho một lô 100 cổ phiếu." : live ? `Đã gồm phí ${fmtRate(live.fee_pct)} mỗi chiều, thuế bán ${fmtRate(live.sell_tax_pct)}.` : " "}</p>
          </dl>
        )}
      </div>
      {plan && !problem && entry != null && stop != null && <Compare plan={plan} entry={entry} stop={stop} />}
      {data.can_plan && <SavedPlan data={data} entry={entry} stop={stop} risk={pct} invalid={planProblem != null} saved={saved}
        onSaved={(p) => { setSaved(p); try { localStorage.removeItem(storeKey(data.symbol)); } catch { /* trình duyệt chặn lưu trữ */ } }} />}
      <Link href={`${PAPER_HREF}?ma=${data.symbol}${entry != null && !problem ? `&gia=${fmtBoardPrice(entry).replace(/,/g, "")}` : ""}`} className={cx(SECONDARY_BTN, "min-h-11")}>Thử bằng vốn ảo</Link>
    </section>
  );
}

function Compare({ plan, entry, stop }: { plan: SystemPlan; entry: number; stop: number }) {
  const where = entry < plan.from ? "thấp hơn vùng mua của hệ thống" : entry > plan.to ? "cao hơn vùng mua của hệ thống" : "nằm trong vùng mua của hệ thống";
  const cut = Math.abs(stop - plan.stop) < 0.001 ? "trùng mức của hệ thống"
    : stop > plan.stop ? `chặt hơn hệ thống (${fmtPrice(plan.stop)}), dễ bị chạm bởi dao động thường ngày` : `rộng hơn hệ thống (${fmtPrice(plan.stop)}), lỗ mỗi cổ phiếu lớn hơn`;
  return <p className="m-0 min-h-[60px] border-t border-line pt-2.5 text-[13px] text-fg-2 tabular-nums"><b className="block font-semibold text-fg">So với {plan.name.toLowerCase().replace("spring", "Spring").replace("lps", "LPS")}</b>Giá vào {where}. Cắt lỗ {cut}.</p>;
}
