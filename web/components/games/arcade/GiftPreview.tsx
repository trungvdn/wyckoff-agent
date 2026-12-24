// Khung xem thử trong hộp đổi quà (#103): món trông ra sao trên hồ sơ, bảng giải nhóm, bảng tin, thẻ chia sẻ; món tiện ích thì so trước và sau
// khi dùng. Tên, số trong khung là ví dụ minh họa.
import type { ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { AvatarFrame, HonorTag } from "./AvatarFrame";
import { cardArt, farmerFace } from "./art/gifts";
import { isDecor } from "./giftInfo";

const PANEL = "rounded-xl bg-surface px-4 py-3.5 text-fg";
const Face = () => <span aria-hidden className="block size-11.5 overflow-hidden rounded-full" dangerouslySetInnerHTML={{ __html: farmerFace }} />;

/** Ba dòng của một bảng xếp hạng: hàng của bạn nổi lên giữa hai người liền kề */
function Ranks({ frame, honor, values }: { frame?: string | null; honor?: string | null; values: string[] }) {
  const near = (rank: number, name: string, value: string, tone: string, edge: string) => (
    <li className={cx("mx-2.5 grid min-h-11.5 grid-cols-[20px_34px_1fr_auto] items-center gap-3 bg-art-grey-100/14 px-4.5 text-art-grey-100", edge)}>
      <span className="font-semibold">{rank}</span>
      <span aria-hidden className={cx("grid size-7 place-items-center rounded-full text-[13px] font-semibold", tone)}>{name[0]}</span>
      <span className="truncate">{name}</span><b>{value}</b>
    </li>
  );
  return (
    <ol className="m-0 list-none p-0 tabular-nums">
      {near(3, "Lúa Mùa Xuân", values[0], "bg-art-clay-35", "rounded-t-xl")}
      <li className="grid min-h-21 grid-cols-[20px_66px_1fr_auto] items-center gap-2.5 rounded-xl bg-surface px-4 text-base font-semibold text-fg shadow-[0_10px_26px_var(--color-game-shadow)]">
        <span>4</span>
        <AvatarFrame frame={frame} className="mx-auto"><Face /></AvatarFrame>
        <span className="flex min-w-0 flex-col gap-1"><span className="truncate">Bạn đọc nến</span>{honor && <span className="motion-safe:animate-game-pop"><HonorTag honor={honor} /></span>}</span>
        <b>{values[1]}</b>
      </li>
      {near(5, "Nến Xanh", values[2], "bg-art-blue-31", "rounded-b-xl")}
    </ol>
  );
}

function Days({ kept, label }: { kept: boolean; label: string }) {
  return (
    <div className="flex items-center gap-1.5">
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <span key={i} aria-hidden className={cx("h-6.5 max-w-8.5 flex-1 rounded-md", i !== 3 ? cx("bg-pos", !kept && i < 3 && "opacity-30") : kept ? "bg-art-wood-57" : "border-[1.5px] border-dashed border-line-strong")} />
      ))}
      <span className="ml-auto pl-1 font-semibold whitespace-nowrap">{label}</span>
    </div>
  );
}

const Rows = ({ rows }: { rows: [string, string, string][] }) => (
  <div className={cx(PANEL, "grid grid-cols-[1fr_auto_auto] gap-x-4.5 gap-y-1.5 tabular-nums")}>
    {rows.map(([t, before, after]) => <div key={t} className="contents"><span>{t}</span><span className="text-right text-muted">{before}</span><b className="text-right text-pos">{after}</b></div>)}
  </div>
);

const BASE_SAYS = ["Chúc mừng!", "Bình tĩnh nhé", "Phiên mai gỡ"];
const FARM_SAYS = ["Được mùa!", "Chắc tay cày", "Nước tới chân rồi", "Gieo gì gặt nấy", "Mưa thuận gió hòa", "Lúa trổ bông rồi"];

/** `slot` là nền thẻ thì xem thử chiếm trọn khung, không cần tranh */
export const isFullPreview = (slot: string | null) => slot === "card";
/** Món trang trí ruộng, áo dài: không có khung so sánh, hộp đổi hiện tranh lớn (món trên ruộng xem thử ngay ở Sảnh chơi) */
export const hasPreview = (id: string) => !isDecor(id) && id !== "ao_dai";

export function GiftPreview({ id, slot, on }: { id: string; slot: string | null; on: boolean }) {
  const titled = (title: string, body: ReactNode) => <><p className="m-0 mb-2 font-semibold text-art-grey-100">{title}</p>{body}</>;
  if (slot === "card") return <div aria-hidden className="absolute inset-x-0 top-6 bottom-20 [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: cardArt(on ? id : null) }} />;
  if (slot === "frame") return titled("Bảng Vàng tuần", <Ranks frame={on ? id : null} values={["310 hạt", "265 hạt", "240 hạt"]} />);
  if (slot === "title") return titled("Bảng xếp hạng giải nhóm", <Ranks honor={on ? id : null} values={["+2,14%", "+1,70%", "+1,25%"]} />);
  if (slot === "phrases") {
    return titled("Câu bạn thả được ở bảng tin giải nhóm", (
      <div className={cx(PANEL, "flex min-h-33 flex-wrap content-start gap-1.5")}>
        {BASE_SAYS.map((t) => <span key={t} className="h-7.5 rounded-lg bg-raised px-2.5 leading-7.5">{t}</span>)}
        {on ? FARM_SAYS.map((t) => <span key={t} className="h-7.5 rounded-lg bg-art-wood-57 px-2.5 leading-7.5 font-semibold text-art-jade-14">{t}</span>) : <span className="px-1 leading-7.5 text-muted">và 3 câu khác</span>}
      </div>
    ));
  }
  if (id === "magnifier") return titled("Mỗi lần soi kính lúp trong một vụ án", <Rows rows={[["Điểm vụ án", "trừ 3", "giữ nguyên"]]} />);
  if (id === "streak_freeze") return titled("Lỡ một ngày giữa tuần", <div className={cx(PANEL, "grid gap-3")}><Days kept={false} label="Không khiên: 3 ngày" /><Days kept label="Có khiên: 7 ngày" /></div>);
  if (id === "double_seeds") return titled("Trong 24 giờ, Hạt Mầm nhận được", <Rows rows={[["Bắt Nhịp Sóng, ván điểm tối đa", "50", "100"], ["Nhiệm vụ phá 1 vụ án", "15", "30"], ["Rương Quà", "20", "40"]]} />);
  return null;
}
