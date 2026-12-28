"use client";

// Tab Danh mục của Đầu tư giả lập (#85, docs/paper-trading.md#danh-mục): Tổng quan (tổng tài sản, bốn số, phân bổ), bảng Vị thế có chi tiết
// mở ngay dưới dòng. Cân tỷ trọng, Thử kịch bản mở từ chân khung, thay chỗ bảng Vị thế; tải số riêng khi mở lần đầu và giữ sống để không
// mất tỷ trọng đang chỉnh. Mọi con số do /api/paper/portfolio tính (wyckoff/paper/holdings.py). Tên tab, tài khoản, nút Ẩn số tiền và
// Thu gọn ở hàng tiêu đề chung (PaperTabs, portfolio/HeaderTools.tsx).
// Tab giữ sống (PaperTabShell): quay lại tab hoặc đổi tài khoản thì tải lại, giữ số cũ (làm mờ) tới khi số mới về; trong
// phiên thì tự tải lại theo giá trực tiếp.
import { ChartNoAxesCombined, Info, SlidersHorizontal } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { cx } from "@/components/ui/Card";
import { getPaperPortfolio, withPaperAccount } from "@/lib/api";
import { fmtDate, fmtDateTime, fmtHourMinute, fmtMoney, fmtRate } from "@/lib/format";
import { PAPER_HREF } from "@/lib/market";
import { rememberPaperTab } from "@/lib/paperTabCache";
import type { PaperPortfolio, RuleItem } from "@/lib/types";
import { partCls } from "./assets/colors";
import { LoadError } from "./LoadError";
import { usePaperAccount } from "./PaperAccount";
import { PaperRuleDialog } from "./PaperRuleDialog";
import { onPaperTabClick, usePaperTabActivated, usePaperTabActive, useSendToOrder } from "./PaperTabShell";
import { setShownAt, useMasked } from "./portfolio/chrome";
import { BOX, LINK_BTN, Modal } from "./portfolio/parts";
import css from "./portfolio/Portfolio.module.css";
import { holdingName, Positions } from "./portfolio/Positions";
import { RebalanceCard } from "./portfolio/RebalanceCard";
import { ScenarioCard } from "./portfolio/ScenarioCard";
import { Summary } from "./portfolio/Summary";
import { EmptyState } from "./ui/EmptyState";

const LIVE_MS = 5000;
type Part = "positions" | "rebalance" | "scenario";

/** `latest`: số mới do PaperTabShell tải sau khi đã hiện bản cache. */
export function PaperPortfolioView({ initial, latest = null }: { initial: PaperPortfolio; latest?: PaperPortfolio | null }) {
  const account = usePaperAccount();
  const sendToOrder = useSendToOrder();
  const active = usePaperTabActive("portfolio");
  const [view, setView] = useState({ d: initial, account });
  const [error, setError] = useState(false);
  const [tick, setTick] = useState(0);
  const [opened, setOpened] = useState<string | null | undefined>(undefined);      // undefined: chưa bấm dòng nào, mở sẵn mã tỷ trọng lớn nhất
  const [help, setHelp] = useState(false);
  const masked = useMasked();
  const [rule, setRule] = useState<{ symbol: string; rule: RuleItem | null } | null>(null);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  const [part, setPart] = useState<Part>("positions");
  const [seen, setSeen] = useState<ReadonlySet<Part>>(new Set());
  const [visit, setVisit] = useState(0);      // quay lại tab: Cân tỷ trọng, Thử kịch bản tính lại (không theo nhịp giá 5 giây)
  usePaperTabActivated("portfolio", useCallback(() => { reload(); setVisit((n) => n + 1); }, [reload]));
  const openPart = (p: Part) => {
    setPart(p);
    setSeen((s) => new Set(s).add(p));
    requestAnimationFrame(() => {      // nút mở nằm dưới bảng: đưa đầu khung mới vào màn hình nếu đã cuộn qua
      const el = document.getElementById("danh-muc-phan");
      if (el && el.getBoundingClientRect().top < 112) el.scrollIntoView({ block: "start" });
    });
  };
  const [prevAccount, setPrevAccount] = useState(account);
  if (account !== prevAccount) {    // lỗi, mã đang chọn của tài khoản trước không áp cho tài khoản đang tải
    setPrevAccount(account);
    setError(false);
    setOpened(undefined);
    setRule(null);
  }
  const [prevLatest, setPrevLatest] = useState(latest);
  if (latest !== prevLatest) {
    setPrevLatest(latest);
    if (latest && view.account === account) setView({ d: latest, account });
  }
  useEffect(() => {
    if (tick === 0 && view.account === account) return;
    const ctl = new AbortController();
    getPaperPortfolio(account, ctl.signal)
      .then((d) => { setView({ d, account }); setError(false); })
      .catch(() => { if (!ctl.signal.aborted) setError(true); });
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, account]);
  useEffect(() => { if (view.account === account) rememberPaperTab("portfolio", account, view.d); }, [view, account]);
  const d = view.d;
  const live = active && d.live_prices && d.positions.length > 0;
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => { if (!document.hidden) reload(); }, LIVE_MS);
    return () => clearInterval(timer);
  }, [live, reload]);

  const dim = view.account !== account;
  // Giá của phiên hôm nay thì ghi giờ; ngày nghỉ, trước phiên thì ghi phiên của giá
  const asOf = d.positions.length === 0 ? null : d.day_session && d.day_session !== d.as_of.slice(0, 10) ? d.day_session : d.as_of;
  useEffect(() => { setShownAt(asOf); return () => setShownAt(null); }, [asOf]);
  const color = useMemo(() => new Map(d.by_symbol.map((s, i) => [s.key, partCls(s.key, i).bg])), [d.by_symbol]);
  const names = useMemo(() => new Map(d.positions.map((p) => [p.symbol, holdingName(p)])), [d.positions]);
  const open = opened === undefined ? d.by_symbol.find((s) => d.positions.some((p) => p.symbol === s.key))?.key ?? null : opened;
  const show = (symbol: string | null) => {
    setPart("positions");
    if (symbol) setOpened(symbol);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    requestAnimationFrame(() => document.getElementById(symbol ? `vi-the-${symbol}` : "paper-holdings-h")?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" }));
  };
  const shown = d.closed && part === "rebalance" ? "positions" : part;
  const panel = (p: Part) => (shown === p ? undefined : "hidden");
  const held = rule && !dim ? d.positions.find((p) => p.symbol === rule.symbol) : null;
  return (
    <main className={css.frame} aria-busy={(dim && !error) || undefined}>
      {error && <LoadError className="m-3 sm:mx-[26px]" onRetry={() => { setError(false); reload(); }}
        message={dim ? "Không tải được danh mục của tài khoản này. Bên dưới vẫn là số của tài khoản trước." : `Chưa cập nhật được danh mục. Đang hiện số lúc ${fmtDateTime(d.as_of)}.`} />}
      <div inert={dim} className={cx("transition-opacity", dim && "opacity-60")}>
        {d.positions.length === 0 ? <NoHoldings d={d} account={account} /> : (
          <>
            <div className={css.field}>
              <div id="danh-muc-tong-quan" className="pf-overview"><Summary d={d} onPick={show} /></div>
              <div id="danh-muc-phan" className="scroll-mt-28">
                <div className={panel("positions")}>
                  <Positions d={d} color={color} open={open} onOpen={setOpened} onOrder={(symbol, side) => sendToOrder(symbol, side)} onRule={(symbol, r) => setRule({ symbol, rule: r })} />
                  <p className={css.note}>Giá theo nghìn đồng · Giá trị và lãi/lỗ theo đồng</p>
                </div>
                {!d.closed && <div className={panel("rebalance")}>{seen.has("rebalance") && <RebalanceCard key={account ?? ""} account={account} visit={visit} color={color} names={names} onBack={() => openPart("positions")} onOrder={(s, side, price, qty) => sendToOrder(s, side, price, qty)} />}</div>}
                <div className={panel("scenario")}>{seen.has("scenario") && <ScenarioCard key={account ?? ""} account={account} visit={visit} names={names} onBack={() => openPart("positions")} />}</div>
              </div>
            </div>
            <footer className={css.foot}>
              <div className="-ml-2 flex flex-wrap">
                {!d.closed && <button type="button" aria-pressed={shown === "rebalance"} onClick={() => openPart("rebalance")} className={cx(LINK_BTN, "aria-pressed:text-fg")}><SlidersHorizontal aria-hidden="true" className="size-3.5" />Cân tỷ trọng</button>}
                <button type="button" aria-pressed={shown === "scenario"} onClick={() => openPart("scenario")} className={cx(LINK_BTN, "aria-pressed:text-fg")}><ChartNoAxesCombined aria-hidden="true" className="size-3.5" />Thử kịch bản</button>
                <button type="button" aria-haspopup="dialog" onClick={() => setHelp(true)} className={LINK_BTN}><Info aria-hidden="true" className="size-3.5" />Cách tính</button>
              </div>
              <span className="max-sm:pb-2">Đầu tư giả lập · {fmtHourMinute(d.as_of)} · {fmtDate(d.as_of)}</span>
            </footer>
          </>
        )}
      </div>
      {rule && held && (
        <PaperRuleDialog symbol={rule.symbol} rule={rule.rule} removable quantity={masked ? null : held.quantity} onClose={() => setRule(null)} onSaved={() => { setRule(null); setOpened(rule.symbol); reload(); }} />
      )}
      {help && <Help d={d} onClose={() => setHelp(false)} />}
    </main>
  );
}

function Help({ d, onClose }: { d: PaperPortfolio; onClose: () => void }) {
  return (
    <Modal title="Cách tính và giả định" onClose={onClose}>
      <p className={cx(BOX, "m-0")}>Tiền và cổ phiếu trong tài khoản là giả lập, giá lấy từ thị trường thật. Tổng tài sản ròng bằng tiền cộng cổ phiếu, trừ dư nợ Margin.</p>
      <p className="m-0">Lãi/lỗ hôm nay so với giá tham chiếu của phiên. Lãi/lỗ tạm tính so với giá vốn của cổ phiếu còn giữ, chưa trừ phí và thuế bán. Tỷ lệ từ khi bắt đầu so với vốn ban đầu {fmtMoney(d.capital)}.</p>
      <p className="m-0">Quy tắc bán chấm theo giá đóng cửa và không tự bán. Gần đạt khi cách mức kích hoạt không quá {fmtRate(d.near_pct)}. Mỗi mã thuộc một nhóm, ưu tiên Đã đạt, Gần đạt, Theo dõi rồi Chưa đặt.</p>
      <p className="m-0">Cân tỷ trọng tính phí {fmtRate(d.fee_pct)} mỗi chiều và thuế bán {fmtRate(d.sell_tax_pct)}, lệnh đang chờ tính như đã khớp. Trang này không tự gửi lệnh.</p>
      <p className="m-0">Beta và tương quan tính từ 120 phiên gần nhất, mô tả quá khứ, không phải dự báo.</p>
    </Modal>
  );
}

function NoHoldings({ d, account }: { d: PaperPortfolio; account: string | null }) {
  const waiting = d.locked > 0;
  return (
    <div className={css.field}>
      <EmptyState title={waiting ? "Lệnh mua của bạn đang chờ khớp" : "Bạn chưa giữ mã nào"}
        text={waiting ? `Đang phong tỏa ${fmtMoney(d.locked)}. Khi lệnh khớp, mã đó hiện ở đây.` : d.closed ? "Tài khoản giải đã đóng và không còn cổ phiếu nào."
          : "Khi lệnh mua khớp, trang này hiện từng mã, trạng thái quy tắc bán bạn đặt và tỷ trọng trong tài khoản."}
        action={!d.closed && (
          <a href={withPaperAccount(PAPER_HREF, account)} onClick={(e) => onPaperTabClick(e, PAPER_HREF)}
            className="mt-2 inline-flex h-11 items-center rounded-lg bg-pos px-[18px] text-sm font-semibold text-on-pos no-underline transition-colors hover:bg-pos-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos">
            {waiting ? "Xem ở Đặt lệnh" : "Đặt lệnh mua"}
          </a>
        )} />
    </div>
  );
}
