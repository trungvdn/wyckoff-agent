"use client";

// Giải Sắp mở / Đang diễn ra ở trang Giải tháng (#86): banner có bục vinh danh; giải Đang diễn ra là dải số, Đường đua và bảng
// xếp hạng (month/), giải Sắp mở là vạch xuất phát với đếm ngược và người đã ghi danh; cuối là thưởng và lịch thi đấu. Bảng
// theo cùng quy tắc đóng băng với trang chi tiết.
import { MotionConfig } from "framer-motion";
import Link from "next/link";
import { useState } from "react";
import { Modal } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtInt, fmtMoney } from "@/lib/format";
import { CONTEST_RULES_HREF } from "@/lib/market";
import type { ContestOverviewItem, ContestRace, ContestRosterItem, ContestsOverview } from "@/lib/types";
import { AvatarBadge } from "./AvatarBadge";
import { useCountdown } from "./CeremonyBanner";
import { monthPanel, prizeText } from "./contestUi";
import { MonthBanner } from "./month/MonthBanner";
import { MonthFoot } from "./month/MonthFoot";
import { MonthRace } from "./month/MonthRace";

function RulesSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-1">
      <h3 className="m-0 text-xs font-semibold tracking-[0.08em] text-muted uppercase">{title}</h3>
      <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-fg-2">{children}</ul>
    </section>
  );
}

/** Tóm tắt thể lệ: cách tính ROI, lệnh hợp lệ, điều kiện nhận giải. Số lấy từ API (vốn, số phiên tối thiểu, giải
 *  thưởng); bản đầy đủ có hiệu lực là trang Thể lệ (config/legal/the-le-giai-dau.md). */
function RulesDialog({ c, data, onClose }: { c: ContestOverviewItem; data: ContestsOverview; onClose: () => void }) {
  const min = fmtInt(data.min_active_sessions), freeze = data.freeze_sessions;
  return (
    <Modal label={`Thể lệ tóm tắt · ${c.name}`} onClose={onClose}>
      <div className="flex max-h-[min(65vh,560px)] flex-col gap-4 overflow-y-auto pr-1">
        <RulesSection title="Cách tính ROI">
          <li>Mỗi người nhận {fmtMoney(c.capital)} tiền ảo, cấp một lần, không nạp thêm hay đặt lại.</li>
          <li>ROI = (tổng tài sản − vốn ban đầu) / vốn ban đầu. Tổng tài sản gồm tiền và cổ phiếu tính theo giá đóng cửa của phiên.</li>
          <li>Xếp hạng sau mỗi phiên. Bằng ROI thì người có mức sụt giảm lớn nhất thấp hơn đứng trên, vẫn bằng thì người vào giải trước.</li>
          {freeze > 0 && <li>Bảng công khai giữ nguyên trong {fmtInt(freeze)} phiên cuối; ROI của chính bạn vẫn cập nhật.</li>}
        </RulesSection>
        <RulesSection title="Lệnh hợp lệ">
          <li>Đặt lệnh ở Đầu tư giả lập với tài khoản của giải, cùng quy tắc lô 100, bước giá, trần sàn, phí, thuế và T+2.</li>
          <li>Lệnh khớp sau phiên theo giá thật từng phút, chỉ tính giá từ lúc đặt lệnh và trong giới hạn thanh khoản.</li>
          <li>Một phiên có lệnh là phiên có ít nhất một lệnh khớp; lệnh chỉ đặt rồi hủy không tính.</li>
        </RulesSection>
        <RulesSection title="Điều kiện nhận giải và Quán quân">
          <li>Có lệnh khớp trong ít nhất {min} phiên của giải, email đã xác minh, mỗi người một tài khoản, tài khoản không bị khóa.</li>
          <li>Quán quân là người đủ điều kiện có ROI cao nhất ở phiên cuối. Người chưa đủ vẫn có hạng (nhãn Chưa đủ ĐK) nhưng giải chuyển cho người kế tiếp.</li>
          <li>Người vận hành xem lịch sử lệnh trước khi trao; nghi dùng nhiều tài khoản hay lợi dụng lỗi khớp lệnh thì bị loại.</li>
        </RulesSection>
        <RulesSection title="Giải thưởng">
          {data.prizes.map((p) => <li key={p.label}>{p.label}: {prizeText(p)}</li>)}
          <li>Thời hạn dùng gói dịch vụ, không quy đổi ra tiền.</li>
        </RulesSection>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
        <Link href={CONTEST_RULES_HREF} className="text-sm font-medium text-pos hover:text-pos-hover">Đọc đủ thể lệ →</Link>
        <Button variant="ghost" onClick={onClose}>Đóng</Button>
      </div>
    </Modal>
  );
}

/** Bốn ô đếm ngược tới 09:00 phiên đầu (giờ VN); trước khi trang hiện ở trình duyệt thì "—". */
function Countdown({ startDay }: { startDay: string }) {
  const left = useCountdown(`${startDay}T09:00:00+07:00`);
  const s = left == null ? null : Math.max(0, Math.floor(left / 1000));
  const parts: [string, number | null][] = [
    ["ngày", s == null ? null : Math.floor(s / 86400)], ["giờ", s == null ? null : Math.floor((s % 86400) / 3600)],
    ["phút", s == null ? null : Math.floor((s % 3600) / 60)], ["giây", s == null ? null : s % 60],
  ];
  return (
    <div role="timer" className="grid max-w-[400px] grid-cols-4 gap-2.5">
      {parts.map(([unit, v]) => (
        <div key={unit} className="rounded-xl border border-line bg-sunken py-2.5 text-center">
          <p className="m-0 font-mono text-[26px] leading-tight font-semibold tabular-nums sm:text-[34px]">{v == null ? "—" : String(v).padStart(2, "0")}</p>
          <p className="m-0 text-[13px] text-muted">{unit}</p>
        </div>
      ))}
    </div>
  );
}

/** Số làn hiện trước khi bấm Xem tất cả */
const LANES = 6;

/** Vạch xuất phát: mỗi người đã ghi danh một làn; chưa tham gia thì còn một làn trống cho mình */
function StartLine({ c, roster, need }: { c: ContestOverviewItem; roster: ContestRosterItem[]; need: number }) {
  const [all, setAll] = useState(false);
  const shown = all ? roster : roster.slice(0, LANES);
  const listId = `lanes-${c.code}`;
  // Server gửi tối đa `ROSTER_MAX` người; phần còn lại chỉ đếm
  const more = all ? c.entrants - roster.length : 0;
  return (
    <section aria-labelledby={`start-${c.code}`} className={cx(monthPanel, "flex min-w-0 flex-col gap-3 p-4 sm:p-5 wide:grid wide:grid-cols-[1fr_1.15fr] wide:items-center wide:gap-8")}>
      <div className="flex min-w-0 flex-col gap-3.5">
        <h3 id={`start-${c.code}`} className="m-0 text-[17px] font-semibold">Xuất phát sau</h3>
        <Countdown startDay={c.start_day} />
        <p className="m-0 max-w-[52ch] text-sm text-muted">
          Mỗi người nhận {fmtMoney(c.capital)} tiền ảo và cùng đứng ở vạch 0%. Cần lệnh khớp trong ít nhất {fmtInt(need)} phiên để được xét giải.
          {c.joined ? ` Bạn đã có làn, lệnh trong giải nhận từ phiên ${fmtDate(c.start_day)}.` : ""}
        </p>
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <ol id={listId} aria-label="Người đã ghi danh" className="m-0 list-none overflow-hidden rounded-xl border border-line bg-sunken p-0">
          {shown.map((r, i) => (
            <li key={`${r.nickname}-${i}`} className={cx("flex h-[42px] min-w-0 items-center gap-2.5 border-t border-dashed border-line-strong px-3 text-sm font-semibold first:border-t-0", r.you && "bg-pos-soft")}>
              <AvatarBadge avatar={r.avatar} seed={r.nickname} size={28} />
              <span className="truncate">{r.you ? "Bạn" : r.nickname}</span>
              <span className="h-0 min-w-6 flex-1 border-t-2 border-dotted border-line-strong" aria-hidden="true" />
            </li>
          ))}
          {!c.joined && (c.registration_open || roster.length === 0) && (
            <li className="flex h-[42px] items-center gap-2.5 border-t border-dashed border-line-strong px-3 text-sm text-muted first:border-t-0">
              {roster.length > 0 ? "Làn trống cho bạn" : c.registration_open ? "Chưa ai ghi danh, làn đầu tiên đang chờ bạn" : "Chưa ai ghi danh"}
              <span className="h-0 min-w-6 flex-1 border-t-2 border-dotted border-line-strong" aria-hidden="true" />
            </li>
          )}
        </ol>
        {more > 0 && <p className="m-0 text-xs text-muted">và {fmtInt(more)} người khác.</p>}
        {roster.length > LANES && (
          <button type="button" aria-expanded={all} aria-controls={listId} onClick={() => setAll((x) => !x)}
            className="h-10 self-start text-sm font-medium text-pos hover:text-pos-hover">
            {all ? "Thu gọn" : `Xem tất cả (${fmtInt(c.entrants)} người)`}
          </button>
        )}
      </div>
    </section>
  );
}

export function ContestHero({ c, data, race }: { c: ContestOverviewItem; data: ContestsOverview; race: ContestRace | null }) {
  const [rules, setRules] = useState(false);
  const openRules = () => setRules(true);
  const freezeDay = race && data.freeze_sessions > 0 ? race.sessions[race.sessions.length - data.freeze_sessions] ?? null : null;
  return (
    <MotionConfig reducedMotion="user">
      <section aria-labelledby={`contest-${c.code}`} className="flex min-w-0 flex-col gap-3 sm:gap-4">
        {c.status === "upcoming"
          ? <><MonthBanner c={c} data={data} onRules={openRules} /><StartLine c={c} roster={c.roster ?? []} need={data.min_active_sessions} /></>
          : <MonthRace c={c} data={data} race={race} onRules={openRules} />}
        <MonthFoot c={c} prizes={data.prizes} freeze={data.freeze_sessions} freezeDay={freezeDay} onRules={openRules} />
        {rules && <RulesDialog c={c} data={data} onClose={() => setRules(false)} />}
      </section>
    </MotionConfig>
  );
}
