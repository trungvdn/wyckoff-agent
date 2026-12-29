"use client";

// Toàn cảnh Wyckoff `/toan-canh-wyckoff` (docs/wyckoff-overview.md): bản đồ chu kỳ, danh sách mã của vùng đang chọn, các mã
// đổi trạng thái giữa hai lượt quét. Số liệu từ `/api/wyckoff/overview`, trang chỉ lọc theo vùng và phạm vi thanh khoản. Cuối trang
// là tỷ lệ mã theo xu hướng qua 250 phiên và giai đoạn theo ngành (`/api/wyckoff/breadth`), tải và báo lỗi riêng.
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { UpgradeLink } from "@/components/billing/UpgradeLink";
import { SetStatus } from "@/components/layout/StatusContext";
import { shortName } from "@/components/paper/board/boardModel";
import { Seg, SECONDARY_BTN } from "@/components/ui/Seg";
import { cx } from "@/components/ui/Card";
import { getWyckoffBreadth } from "@/lib/api";
import { fmtDate, fmtInt, fmtPct, fmtPct2, fmtPrice, fmtRate } from "@/lib/format";
import { DEMO_SYMBOL, planHref, symbolHref } from "@/lib/market";
import type { CycleZone, OverviewRow, Scope, WyckoffOverview } from "@/lib/overview";
import type { WyckoffBreadth } from "@/lib/stageBreadth";
import { WORKSPACE_FONT_CLASS } from "@/lib/workspaceFont";
import { CycleMap } from "./CycleMap";
import { SectorStages } from "./SectorStages";
import { StageHistory } from "./StageHistory";

const PAGE = 15;
const tone = (v: number | null) => (v == null ? "text-muted" : v > 0 ? "text-pos" : v < 0 ? "text-neg" : "text-ref");
/** "pha B" không bị tách xuống dòng */
const keepPhase = (text: string) => text.replace(/pha (\w)$/, "pha\u00a0$1");
const zoneTitle = (z: CycleZone) => `${z.name.startsWith("Pha") ? `Accumulation, ${z.name.replace("Pha", "pha")}` : z.name}: ${z.hint.toLowerCase()}`;

export function OverviewView({ data, breadth }: { data: WyckoffOverview; breadth: WyckoffBreadth | null }) {
  const [scope, setScope] = useState<Scope>("liquid");
  const [zone, setZone] = useState("acc_c");
  const lists = useRef<HTMLDivElement>(null);
  // Màn hẹp: danh sách mã nằm dưới mười hai vùng, chọn vùng thì đưa danh sách vào tầm nhìn
  function pick(id: string) {
    setZone(id);
    if (matchMedia("(max-width: 1023px)").matches) lists.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
  if (!data.as_of || !data.totals) {
    return (
      <Frame>
        <SetStatus kind="ok" text="Chưa có lượt quét" />
        <h1 className="m-0 text-[22px] leading-snug font-semibold tracking-tight">Chưa có lượt quét nào để vẽ bản đồ.</h1>
        <p className="m-0 max-w-[68ch] text-fg-2">Bản đồ đọc kết quả quét toàn thị trường, chạy tự động sau mỗi phiên. Quay lại sau 16:30 ngày giao dịch, hoặc đọc một mã ngay bây giờ.</p>
        <Link href={symbolHref(DEMO_SYMBOL)} className={cx(SECONDARY_BTN, "self-start")}>Đọc thử mã DEMO</Link>
        <div className="max-w-[68ch]"><MyPlans plans={data.plans} /></div>
      </Frame>
    );
  }
  const t = data.totals, ix = data.index;
  const inScope = scope === "all" ? data.rows : data.rows.filter((r) => r.value20 >= data.liquid_bn);
  const current = data.zones.find((z) => z.id === zone) ?? data.zones[0];
  return (
    <Frame>
      <SetStatus kind="ok" text={`Lượt quét ${fmtDate(data.as_of)}`} />
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div className="min-w-0">
          <h1 className="m-0 text-[22px] leading-snug font-semibold tracking-tight text-pretty tabular-nums sm:text-[26px]">
            {fmtInt(t.down[scope])} trong {fmtInt(t.scanned[scope])} mã đang ở phía giảm giá. {fmtInt(t.basing[scope])} mã đang xây nền.
          </h1>
          <p className="mt-1.5 mb-0 max-w-[72ch] text-sm text-fg-2 tabular-nums">
            {ix && <>VN-Index đóng cửa {fmtPrice(ix.close)}, {ix.sma_pct < 0 ? "thấp" : "cao"} hơn trung bình 200 phiên {fmtRate(Math.abs(ix.sma_pct))} và {ix.ret_pct < 0 ? "giảm" : "tăng"} {fmtRate(Math.abs(ix.ret_pct))} sau 60 phiên. </>}
            Wyckoff bắt đầu từ xu hướng chung rồi mới tới từng mã.
          </p>
        </div>
        <Seg label="Phạm vi mã" value={scope} onChange={setScope} options={[{ id: "liquid", label: `Từ ${fmtInt(data.liquid_bn)} tỷ/phiên` }, { id: "all", label: `Tất cả ${fmtInt(t.scanned.all)} mã` }]} />
      </header>

      <section aria-label="Bản đồ chu kỳ">
        <CycleMap zones={data.zones} rows={inScope} scope={scope} locked={data.locked} selected={current.id} onSelect={pick} />
        <p className="mt-2.5 mb-0 text-xs text-muted tabular-nums">
          {data.locked || scope === "all" ? "Mỗi chấm" : "Mỗi ô"} là một mã, đặt theo giai đoạn và pha hệ thống ghi nhận. <span className="max-lg:hidden">Đường cong chỉ minh họa chu kỳ. </span>Thứ tự trong một vùng theo thanh khoản, không phải thứ hạng. Lượt quét phiên {fmtDate(data.as_of)}.
        </p>
      </section>

      <div ref={lists} className="grid scroll-mt-16 items-start gap-x-10 gap-y-8 border-t border-line pt-5 wide:grid-cols-[minmax(0,1fr)_minmax(0,400px)]">
        <ZoneList key={`${current.id}-${scope}`} zone={current} scope={scope} rows={inScope.filter((r) => r.zone === current.id)} locked={data.locked} />
        <div className="flex min-w-0 flex-col gap-8">
          <Changes data={data} scope={scope} />
          <MyPlans plans={data.plans} />
        </div>
      </div>
      <Breadth initial={breadth} scope={scope} />
      <p className="m-0 text-xs text-muted">Mô tả trạng thái theo phương pháp Wyckoff, không phải khuyến nghị mua bán. Giá tính bằng nghìn đồng, đã điều chỉnh.</p>
    </Frame>
  );
}

function Breadth({ initial, scope }: { initial: WyckoffBreadth | null; scope: Scope }) {
  const [data, setData] = useState(initial);
  const [busy, setBusy] = useState(false);
  // Mở thẳng link có #nganh: nội dung đến sau khung chờ nên trình duyệt không tự cuộn tới neo
  useEffect(() => { if (window.location.hash === "#nganh") document.getElementById("nganh")?.scrollIntoView(); }, []);
  async function retry() {
    if (busy) return;
    setBusy(true);
    setData(await getWyckoffBreadth().catch(() => null));
    setBusy(false);
  }
  if (!data) {
    return (
      <section id="nganh" aria-labelledby="breadth-h" className="scroll-mt-20 border-t xl:scroll-mt-32 border-line pt-5">
        <h2 id="breadth-h" className="m-0 text-[17px] font-semibold">Tỷ lệ mã theo xu hướng và theo ngành</h2>
        <p role="alert" className="mt-2 mb-3 max-w-[68ch] text-[13.5px] text-fg-2">Chưa tải được phần này. Bản đồ và danh sách phía trên vẫn đúng với lượt quét gần nhất.</p>
        <button type="button" aria-disabled={busy} onClick={retry} className={cx(SECONDARY_BTN, "aria-disabled:opacity-60")}>{busy ? "Đang tải lại" : "Thử lại"}</button>
      </section>
    );
  }
  return (
    <>
      <div className="border-t border-line pt-5"><StageHistory days={data.history} scope={scope} compare={data.compare_sessions} liquidBn={data.liquid_bn} asOf={data.as_of} /></div>
      <div className="border-t border-line pt-5"><SectorStages data={data} scope={scope} /></div>
    </>
  );
}

function Frame({ children }: { children: ReactNode }) {
  return <div className={cx("wy-terminal flex flex-col gap-5 pb-16", WORKSPACE_FONT_CLASS)}>{children}</div>;
}

function ZoneList({ zone, scope, rows, locked }: { zone: CycleZone; scope: Scope; rows: OverviewRow[]; locked: boolean }) {
  const [shown, setShown] = useState(PAGE);
  const thBase = "border-b border-line py-1.5 text-xs font-medium text-muted", tdBase = "h-11 border-b border-grid whitespace-nowrap";
  const th = `${thBase} pl-3 text-right`, td = `${tdBase} pl-3 text-right`;
  return (
    <section aria-labelledby="zone-h" className="min-w-0">
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 id="zone-h" aria-live="polite" className="m-0 text-[17px] font-semibold">{zoneTitle(zone)}</h2>
        <span className="text-[13px] text-muted tabular-nums">{fmtInt(zone.count[scope])} mã, xếp theo thanh khoản</span>
      </div>
      {locked && zone.count[scope] > rows.length && (
        <p className="mt-0 mb-2 rounded-lg bg-sunken px-3.5 py-3 text-[13.5px] text-fg-2">
          {rows.length ? "Danh sách chỉ có các mã bạn đã xem hôm nay." : "Bạn chưa xem mã nào của vùng này hôm nay."} Gói đầy đủ hiện tên mọi mã trong vùng. <UpgradeLink variant="link">Xem các gói</UpgradeLink>
        </p>
      )}
      {rows.length > 0 ? (
        <table className="w-full border-collapse text-sm tabular-nums">
          <thead>
            <tr>
              <th scope="col" className={cx(thBase, "text-left")}>Mã</th><th scope="col" className={th}>Giá</th><th scope="col" className={th}>Trong ngày</th>
              <th scope="col" className={cx(th, "max-sm:hidden")}>So VN-Index 60 phiên</th><th scope="col" className={th}>Tới mốc xác nhận</th><th scope="col" className={cx(th, "max-sm:hidden")}>Tới mốc vô hiệu</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, shown).map((r) => (
              <tr key={r.symbol} className="relative transition-colors hover:bg-sunken">
                <td className={cx(tdBase, "max-w-0 text-left sm:w-[36%]")}>
                  <span className="flex items-baseline gap-2.5">
                    <Link href={symbolHref(r.symbol)} className="font-semibold after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-attn">{r.symbol}</Link>
                    <span className="truncate text-xs text-muted max-sm:hidden">{r.stale ? `Phiên cuối ${fmtDate(r.as_of)}` : shortName(r.name)}</span>
                  </span>
                </td>
                <td className={td}>{fmtPrice(r.close)}</td>
                <td className={cx(td, tone(r.day_pct))}>{fmtPct2(r.day_pct)}</td>
                <td className={cx(td, "max-sm:hidden")}>{fmtPct(r.rs60)}</td>
                <td className={td}>{fmtPct(r.confirm_pct)}</td>
                <td className={cx(td, "max-sm:hidden")}>{fmtPct(r.invalidate_pct)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (!locked || zone.count[scope] === 0) && <p className="m-0 border-t border-line pt-3 text-sm text-fg-2">Chưa có mã nào ở vùng này trong phạm vi đang xem.{scope === "liquid" && " Chọn Tất cả để mở rộng."}</p>}
      {rows.length > 0 && <p className="mt-2 mb-0 text-xs text-muted">Mốc xác nhận là mức giá phía trên mà cấu trúc đang chờ để sang bước kế tiếp; mốc vô hiệu là mức làm cấu trúc không còn đúng. Dấu — là chưa có mốc. Bấm một mã để mở trang Phương pháp Wyckoff.</p>}
      {rows.length > shown && <button type="button" onClick={() => setShown(rows.length)} className={cx(SECONDARY_BTN, "mt-3")}>Xem thêm {fmtInt(rows.length - shown)} mã</button>}
    </section>
  );
}

const PLAN_TONE = { open: "text-fg-2", confirm: "text-pos", stop: "text-neg" } as const;

/** Kế hoạch đã lưu ở trang Phương pháp Wyckoff và kết quả lần kiểm sau phiên gần nhất */
function MyPlans({ plans }: { plans: WyckoffOverview["plans"] }) {
  const [open, setOpen] = useState(false);
  const list = open ? plans.rows : plans.rows.slice(0, 5);
  return (
    <section aria-labelledby="plans-h" className="min-w-0">
      <h2 id="plans-h" className="m-0 text-[17px] font-semibold">Kế hoạch của bạn</h2>
      {plans.locked ? (
        <p className="mt-2 mb-0 rounded-lg bg-sunken px-3.5 py-3 text-[13.5px] text-fg-2 tabular-nums">
          {plans.count > 0 ? `${fmtInt(plans.count)} kế hoạch của bạn vẫn được giữ, đang tạm dừng kiểm. Gói đầy đủ kiểm lại sau mỗi phiên. ` : "Lập kế hoạch cho từng mã và nhận tin khi lý do ban đầu không còn đúng. "}
          <UpgradeLink variant="link">Xem các gói</UpgradeLink>
        </p>
      ) : !plans.rows.length ? (
        <p className="mt-2 mb-0 text-[13.5px] text-fg-2">Chưa có kế hoạch nào. Mở một mã, bấm Kế hoạch của bạn rồi Lưu kế hoạch.</p>
      ) : (
        <>
          <p className="mt-1 mb-0 text-[13px] text-muted">Kiểm lại sau mỗi phiên theo mức và trạng thái lúc bạn lập.</p>
          <ul className="mt-2 mb-0 list-none border-t border-line p-0">
            {list.map((p) => (
              <li key={p.symbol} className="relative border-b border-grid py-2.5 text-[13px] tabular-nums transition-colors hover:bg-sunken">
                <span className="flex flex-wrap items-baseline gap-x-2.5">
                  <Link href={planHref(p.symbol)} className="text-sm font-semibold after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-attn">{p.symbol}</Link>
                  <span>vào {fmtPrice(p.entry)}, cắt lỗ {fmtPrice(p.stop)}</span>
                </span>
                <span className={cx("mt-0.5 block", PLAN_TONE[p.status])}>{p.note}</span>
              </li>
            ))}
          </ul>
          {plans.rows.length > list.length && <button type="button" onClick={() => setOpen(true)} className={cx(SECONDARY_BTN, "mt-3")}>Xem đủ {fmtInt(plans.rows.length)} kế hoạch</button>}
        </>
      )}
    </section>
  );
}

function Changes({ data, scope }: { data: WyckoffOverview; scope: Scope }) {
  const [open, setOpen] = useState(false);
  const c = data.changes;
  if (!c) return null;
  const rows = scope === "all" ? c.rows : c.rows.filter((r) => r.value20 >= data.liquid_bn), list = open ? rows : rows.slice(0, 10);
  return (
    <section aria-labelledby="change-h" className="min-w-0">
      <h2 id="change-h" className="m-0 text-[17px] font-semibold">Đổi trạng thái{c.since && !c.reason ? ` từ ${fmtDate(c.since)}` : ""}</h2>
      {c.reason ? <p className="mt-2 mb-0 text-[13.5px] text-fg-2">{c.reason}</p>
        : data.locked ? (
          <p className="mt-2 mb-0 rounded-lg bg-sunken px-3.5 py-3 text-[13.5px] text-fg-2 tabular-nums">
            {c.count[scope] > 0
              ? <>{fmtInt(c.count[scope])} mã vừa đổi giai đoạn hoặc pha. Gói đầy đủ cho biết đó là mã nào và đổi ra sao. <UpgradeLink variant="link">Xem các gói</UpgradeLink></>
              : "Không có mã nào trong phạm vi đang xem đổi giai đoạn hay pha."}
          </p>
        ) : !rows.length ? <p className="mt-2 mb-0 text-[13.5px] text-fg-2">Không có mã nào trong phạm vi đang xem đổi giai đoạn hay pha.</p> : (
          <>
            <ul className="mt-1.5 mb-0 list-none border-t border-line p-0">
              {list.map((r) => (
                <li key={r.symbol} className="relative grid grid-cols-[52px_minmax(0,1fr)_auto] gap-x-2.5 border-b border-grid py-2 text-[13px] transition-colors hover:bg-sunken">
                  <Link href={symbolHref(r.symbol)} className="text-sm font-semibold after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-attn">{r.symbol}</Link>
                  <span className="min-w-0"><span className="block text-muted"><span className="sr-only">Trước là </span><s>{keepPhase(r.from)}</s></span><span className="block"><span className="sr-only">nay là </span>{keepPhase(r.to)}</span></span>
                  <span className={cx("tabular-nums", tone(r.day_pct))}>{fmtPct2(r.day_pct)}</span>
                </li>
              ))}
            </ul>
            {rows.length > list.length && <button type="button" onClick={() => setOpen(true)} className={cx(SECONDARY_BTN, "mt-3")}>Xem đủ {fmtInt(rows.length)} mã</button>}
          </>
        )}
    </section>
  );
}
