"use client";

// Tab Tổng quan của Vĩ mô Thế giới (docs/macro.md#vĩ-mô-20): kết luận và vị trí của từng chỉ số trong 5 năm, bảng chỉ số
// chính, khoảng cách lãi suất Việt Nam - Mỹ, lợi suất Mỹ theo kỳ hạn, kênh tác động tới Việt Nam, lịch. Các khối dùng chung
// với trang Việt Nam ở story/; ở đây chỉ chọn số và chữ đưa vào. "Phân tích 6 nhóm", nguồn dữ liệu mở
// trong ngăn bên; kênh tác động và sự kiện mở ở tab Tác động, tab Lịch. Mọi trạng thái, câu và số do server tính (wyckoff/macro_world.py, wyckoff/macro_story.py).
import { ArrowRight, Info, Settings2, X } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDate } from "@/lib/format";
import { FAV_KEY, STATE_TONE, useStoredList, worldPeriod, worldValue, worldGroup, type WorldPick } from "@/lib/macroWorld";
import type { MacroCalendarEntry, MacroIndicator, MacroOverview } from "@/lib/types";
import { CalendarRail, ImpactLines, type RailItem } from "../story/Brief";
import { CurveChart, GapChart } from "../story/Charts";
import { Hero, PercentileMap } from "../story/Hero";
import { IndicatorTable } from "../story/IndicatorTable";
import { LINK } from "../story/kit";
import type { MacroTab } from "../story/MacroHeader";
import { worldRow } from "../story/rows";
import { Drawer, DrawerSection } from "./Drawer";
import { actualValue, dayOf, daysLeft, eventStatus, previousValue } from "./worldEvents";

type Pick = WorldPick;

/** Nút và ngăn "Phân tích 6 nhóm": mỗi nhóm một nhận định kèm số làm căn cứ và cách tính. */
function GroupsDrawer({ d, byKey, onPick }: { d: MacroOverview; byKey: Map<string, MacroIndicator>; onPick: Pick }) {
  const { pulse } = d.world!;
  const groups = pulse.groups;
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  if (!groups.length) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cx(LINK, "w-fit")}>
        Xem phân tích {groups.length} nhóm <ArrowRight aria-hidden="true" className="size-4" />
      </button>
      <Drawer open={open} onClose={close} title={`Phân tích ${groups.length} nhóm`} subtitle="Bức tranh vĩ mô toàn cầu · mỗi nhóm một nhận định từ số liệu thật">
        {groups.map((g) => (
          <section key={g.key} className="flex flex-col gap-2 border-b border-line pb-4 last:border-b-0">
            <div className="flex items-center justify-between gap-2">
              <h3 className="m-0 text-sm font-semibold text-fg">{g.label}</h3>
              <span className={cx("inline-flex h-6 items-center gap-1.5 rounded-full px-2 text-xs font-semibold", STATE_TONE[g.state].bg, STATE_TONE[g.state].text)}>
                <span aria-hidden="true" className={cx("size-1.5 rounded-full", STATE_TONE[g.state].dot)} />{g.state_label}
              </span>
            </div>
            <p className="m-0 font-medium text-fg">{g.headline}</p>
            <p className="m-0 text-[13px]">{g.text}</p>
            {g.stale && <p className="m-0 text-xs text-notice-warn">Số liệu chậm cập nhật, không tính vào trạng thái chung.</p>}
            <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
              {g.drivers.map((k) => {
                const c = byKey.get(k);
                if (!c?.latest) return null;
                return (
                  <li key={k}>
                    <button type="button" onClick={() => { close(); onPick(k); }}
                      className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-md border border-line px-2 text-xs transition-colors duration-150 hover:border-macro/50 hover:bg-raised focus-visible:outline-2 focus-visible:outline-macro">
                      <span className="text-fg-2">{c.name}</span>
                      <span className="font-mono font-semibold text-fg tabular-nums">{worldValue(c.latest.value, c.unit, c.key)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <details className="text-xs text-muted">
              <summary className="cursor-pointer text-fg-2 hover:text-fg">Phương pháp</summary>
              <p className="m-0 mt-1">{g.basis}</p>
            </details>
          </section>
        ))}
        <DrawerSection title="Cách nêu trạng thái chung">{pulse.basis}</DrawerSection>
      </Drawer>
    </>
  );
}

export function railItem(e: MacroCalendarEntry, ahead: boolean): RailItem {
  const actual = actualValue(e), prev = previousValue(e), id = `${e.item}-${e.date}`;
  const note = ahead ? [e.local_time && `${e.local_time} giờ Việt Nam`, prev && `kỳ trước ${prev}`, e.estimated && "lịch tạm tính"].filter(Boolean).join(", ")
    : actual ? actual : eventStatus(e) === "Chưa có số" ? "Nguồn chưa có số của kỳ này" : e.item === "fomc" ? "Quyết định lãi suất" : "Trang chưa lưu số";
  return {
    key: id, day: dayOf(e), when: ahead ? (daysLeft(e) ?? "").toLowerCase() : (eventStatus(e) ?? "Đã qua").toLowerCase(),
    name: e.period && e.freq !== "E" ? `${e.name} ${worldPeriod(e.period, e.freq)}` : e.name, note: note || e.source, open: id,
  };
}

// ---------------------------------------------------------------- Chân trang: nguồn và phương pháp

function Footer({ d }: { d: MacroOverview }) {
  const [open, setOpen] = useState(false);
  const src = d.world!.sources;
  return (
    <footer className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-line pt-4 text-xs text-muted">
      <button type="button" onClick={() => setOpen(true)} className={cx(LINK, "text-fg-2")}>
        Nguồn dữ liệu và phương pháp <Info aria-hidden="true" className="size-3.5" />
      </button>
      <span className="tabular-nums">Cập nhật {d.updated ? fmtDate(d.updated) : "—"}</span>
      <span className="w-full">Trang mô tả diễn biến và kênh tác động thường gặp, không phải khuyến nghị đầu tư.</span>
      <Drawer open={open} onClose={() => setOpen(false)} title="Nguồn dữ liệu và phương pháp" subtitle="Bộ Tài chính Mỹ, Fed, BLS, FRED · chỉ số đã công bố tới hôm nay">
        <DrawerSection title="Phương pháp">
          <ul className="m-0 flex flex-col gap-1.5 pl-4">
            <li>Chuỗi ngày (lãi suất, lợi suất, tỷ giá, giá dầu) dùng quan sát từng phiên; xem theo tháng là bình quân tháng, tháng đang chạy là tạm tính.</li>
            <li>Lãi suất, lợi suất đổi bằng bps (1 điểm % = 100 bps); giá tài sản đổi bằng %. Thiếu số thì để “—”, không điền 0.</li>
            <li>Chỉ số USD là Broad Dollar Index của Fed, không phải DXY. Chênh lệch lợi suất chỉ tính ngày cả hai kỳ hạn cùng có số.</li>
            <li>Ngày lưu số là ngày hệ thống đồng bộ, có thể muộn hơn giờ công bố gốc.</li>
          </ul>
        </DrawerSection>
        <DrawerSection title="Chuỗi dữ liệu">
          <table className="w-full border-collapse text-left text-xs tabular-nums">
            <thead className="text-muted"><tr><th className="py-1 pr-3 font-medium">Chỉ số</th><th className="py-1 pr-3 font-medium">Nguồn</th><th className="py-1 pr-3 font-medium">Mã ở nguồn</th><th className="py-1 font-medium">Tần suất</th></tr></thead>
            <tbody>
              {src.map((s) => (
                <tr key={s.key} className="border-t border-line"><td className="py-1.5 pr-3 text-fg">{s.name}</td><td className="py-1.5 pr-3">{s.source}</td><td className="py-1.5 pr-3 font-mono">{s.series}</td><td className="py-1.5">{{ D: "Ngày", M: "Tháng", Q: "Quý" }[s.freq]}</td></tr>
              ))}
            </tbody>
          </table>
        </DrawerSection>
      </Drawer>
    </footer>
  );
}

// ---------------------------------------------------------------- Thay đổi từ lần xem trước

function ChangesStrip({ changes, at, onPick }: { changes: MacroIndicator[]; at: string; onPick: Pick }) {
  const [hide, setHide] = useState(false);
  const monthly = changes.filter((c) => c.freq !== "D");
  if (hide || !monthly.length) return null;
  return (
    <div role="status" className="flex items-center gap-3 rounded-lg bg-macro/10 px-4 py-2 text-[13px] text-fg-2">
      <span className="min-w-0 flex-1 truncate">
        <span className="font-medium text-fg">Số mới từ {fmtDate(at)}:</span>{" "}
        {monthly.map((c, i) => (
          <button key={c.key} type="button" onClick={() => onPick(c.key)} className="cursor-pointer hover:text-macro hover:underline focus-visible:outline-2 focus-visible:outline-macro">
            {c.name}{i < monthly.length - 1 ? ", " : ""}
          </button>
        ))}
      </span>
      <button type="button" aria-label="Ẩn thông báo" onClick={() => setHide(true)} className="grid size-7 shrink-0 cursor-pointer place-items-center rounded text-muted hover:bg-raised hover:text-fg focus-visible:outline-2 focus-visible:outline-macro">
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}

export function WorldOverview({ d, byKey, onPick, onTab, onImpact, onAgenda, changes, visitAt, rid, onCustomize }: {
  d: MacroOverview; byKey: Map<string, MacroIndicator>; onPick: Pick; onTab: (t: MacroTab) => void;
  onImpact: (factor: string) => void; onAgenda: (event: string) => void;
  changes: MacroIndicator[]; visitAt: string | null; rid: string; onCustomize: () => void;
}) {
  // chỉ số đã ghim (danh sách tab Chỉ số, bản đồ nhiệt) lên trước, rồi bố cục đã lưu theo tài khoản
  const [fav] = useStoredList(FAV_KEY, 12);
  const rows = useMemo(() => [...new Set([...fav, ...d.indicators.map((c) => c.key)])]
    .map((k) => byKey.get(k)).filter((c): c is MacroIndicator => !!c?.latest).map(worldRow), [fav, d.indicators, byKey]);
  const places = useMemo(() => [...byKey.values()].filter((c) => c.latest && c.world)
    .map((c) => ({ key: c.key, name: c.name, unit: c.unit, freq: c.freq, value: c.latest!.value, date: c.latest!.period, group: worldGroup(c.key), pct5y: c.world!.pct5y })), [byKey]);
  if (!d.world) return null;
  const { story, world, calendar } = d;
  return (
    <>
      {visitAt && <ChangesStrip changes={changes} at={visitAt} onPick={onPick} />}
      <div className="mt-4 flex min-w-0 flex-col gap-14 max-sm:mt-1 max-sm:gap-12">
        {story && <Hero story={story} rid={rid} extra={<GroupsDrawer d={d} byKey={byKey} onPick={onPick} />} chart={<PercentileMap rows={places} onPick={onPick} />} />}
        <IndicatorTable rows={rows} rid={rid} onOpen={onPick} positionLabel="Vị trí trong 5 năm"
          positionHint="Phần trăm số quan sát trong 5 năm thấp hơn số mới nhất"
          action={<button type="button" onClick={onCustomize} className={LINK} title="Thêm, bỏ, sắp xếp chỉ số ở tab Chỉ số; lưu theo tài khoản"><Settings2 aria-hidden="true" className="size-4" />Tùy chỉnh</button>} />
        {(story?.gap || story?.curve) && (
          <div className="grid min-w-0 grid-cols-1 gap-x-12 gap-y-14 wide:grid-cols-2">
            {story.gap && <GapChart g={story.gap} rid={rid} />}
            {story.curve && <CurveChart c={story.curve} rid={rid} />}
          </div>
        )}
        <ImpactLines title="Từ thế giới tới Việt Nam" rid={rid} onAll={() => onTab("tac-dong")} onLine={onImpact}
          lines={world.impact.slice(0, 4).map((r) => ({
            key: r.key, title: r.factor, note: r.move, text: r.flow.join(" → "), sectors: r.sector_list, warn: r.stale ? "Số liệu chậm cập nhật" : null,
          }))} />
        {calendar && <CalendarRail rid={rid} onAll={() => onTab("lich")}
          onItem={onAgenda}
          past={calendar.recent.slice(0, 3).reverse().map((e) => railItem(e, false))}
          next={calendar.upcoming.slice(0, 3).map((e) => railItem(e, true))} />}
        <Footer d={d} />
      </div>
    </>
  );
}
