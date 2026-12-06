// Trang Trò chơi (#103): Sảnh Gieo Hạt chia 5 tab (`arcade/ArcadeLobby.tsx`). Trang này dựng danh sách giải nhóm và giải
// công khai (`ContestTab`, giải đấu #86, #102 ở /giai-dau) cho tab Thi đấu, và các trò sắp ra mắt cho tab Trò chơi (docs/games.md).
import { Gauge, LifeBuoy, Search, type LucideIcon } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { ArcadeLobby } from "./arcade/ArcadeLobby";
import type { LobbyTab } from "./arcade/tabs";
import { ContestTab } from "./ContestTab";
import { GamePreview, type PreviewKind } from "./GamePreviews";

// Khung hình xem trước dùng chung cho thẻ đang mở và thẻ sắp ra mắt: thấp ở màn rộng để thông tin, nút chơi lên cao.
const PREVIEW_BOX = "relative aspect-[32/15] w-full overflow-hidden border-b border-line lg:aspect-[73/15]";

type Game = {
  name: string; tagline: string; body: string; icon: LucideIcon; href?: string; tone: string;
  preview: PreviewKind; cta: string; meta: { icon: LucideIcon; text: string }[]; skill: string;
};

const GAMES: Game[] = [
  {
    name: "Thám tử Composite Man",
    tagline: "Truy dấu dòng tiền lớn",
    body: "Đánh dấu SC, AR, ST, Spring theo đúng thứ tự trên biểu đồ trước khi hết giờ, đối chiếu với engine Wyckoff.",
    icon: Search,
    tone: "bg-raised text-muted",
    preview: "detective",
    cta: "",
    meta: [],
    skill: "Nhận diện sự kiện",
  },
  {
    name: "Đọc vị dòng tiền",
    tagline: "Chỉ có khối lượng",
    body: "Giá bị che, chỉ thấy khối lượng và biên độ nến: đoán phiên tiếp theo cung hay cầu thắng thế.",
    icon: Gauge,
    tone: "bg-raised text-muted",
    preview: "volume",
    cta: "",
    meta: [],
    skill: "Cung và cầu",
  },
  {
    name: "Giữ vững tay chèo",
    tagline: "Thử thách kỷ luật",
    body: "Đặt điểm cắt lỗ và chốt lãi trước khi tua nến, xem quy tắc tự đặt có giữ được tài khoản qua cơn sóng.",
    icon: LifeBuoy,
    tone: "bg-raised text-muted",
    preview: "discipline",
    cta: "",
    meta: [],
    skill: "Kỷ luật giao dịch",
  },
];

export function GamesHub({ tab }: { tab: LobbyTab }) {
  const soon = GAMES;
  const contest = <ContestTab />;
  const upcoming = (
    <section aria-labelledby="games-soon" className="mt-4 flex flex-col gap-3 lg:mt-6 lg:border-t lg:border-dashed lg:border-line lg:pt-5">
      <SectionTitle id="games-soon" label="Sắp ra mắt" count={soon.length} tone="text-soon" />
      <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 md:grid-cols-3">
        {soon.map((g) => <SoonCard key={g.name} game={g} />)}
      </ul>
    </section>
  );
  return <ArcadeLobby initialTab={tab} contest={contest} soon={upcoming} />;
}

function SectionTitle({ id, label, count, tone }: { id: string; label: string; count: number; tone: string }) {
  return (
    <h2 id={id} className="m-0 flex items-center gap-2 text-sm font-semibold text-fg">
      <span className={cx("size-2 rounded-full bg-current", tone)} aria-hidden />
      {label}
      <span className="rounded-full bg-raised px-2 py-0.5 text-[11px] font-medium text-muted">{count}</span>
    </h2>
  );
}

function SoonCard({ game: g }: { game: Game }) {
  const Icon = g.icon;
  return (
    <li>
      <div className="flex h-full flex-col overflow-hidden rounded-xl border border-dashed border-line bg-surface/60" aria-disabled="true">
        <div className={cx(PREVIEW_BOX, "border-dashed opacity-60 saturate-50")}>
          <GamePreview kind={g.preview} />
          <span className="absolute left-2.5 top-2.5 rounded-full bg-raised px-2 py-0.5 text-[11px] font-semibold text-soon">Sắp ra mắt</span>
        </div>
        <div className="flex flex-1 flex-col gap-1.5 px-3.5 py-3 sm:px-4">
          <div className="flex items-center gap-2.5">
            <span className={cx("grid size-8 shrink-0 place-items-center rounded-lg", g.tone)}><Icon className="size-4" aria-hidden /></span>
            <div className="min-w-0">
              <h3 className="m-0 text-sm font-bold text-fg-2">{g.name}</h3>
              <p className="m-0 text-xs text-muted">{g.tagline}</p>
            </div>
          </div>
          <p className="m-0 text-xs leading-relaxed text-muted">{g.body}</p>
          <p className="m-0 mt-auto pt-1 text-xs text-faint">Rèn: <span className="text-fg-2">{g.skill}</span></p>
        </div>
      </div>
    </li>
  );
}
