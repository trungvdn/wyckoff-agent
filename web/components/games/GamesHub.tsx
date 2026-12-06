// Trang Trò chơi (#103): Sảnh Gieo Hạt chia 5 tab (`arcade/ArcadeLobby.tsx`). Trang này dựng thẻ Đấu trí bảng điện (giải
// đấu #86, #102 ở /giai-dau) cho tab Thi đấu, kèm khung lối vào khu Giải đấu ở màn rộng, và các trò sắp ra mắt cho tab
// Trò chơi (docs/games.md).
import { ArrowUpRight, CalendarDays, Clock, Gauge, LifeBuoy, PlusCircle, ScrollText, Search, Trophy, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { cx } from "@/components/ui/Card";
import { CONTESTS_HREF, LEAGUE_NEW_HREF, LEAGUES_HREF } from "@/lib/market";
import { ArcadeLobby } from "./arcade/ArcadeLobby";
import type { LobbyTab } from "./arcade/tabs";
import { GamePreview, type PreviewKind } from "./GamePreviews";

// Khung hình xem trước dùng chung cho thẻ đang mở và thẻ sắp ra mắt: thấp ở màn rộng để thông tin, nút chơi lên cao.
const PREVIEW_BOX = "relative aspect-[32/15] w-full overflow-hidden border-b border-line lg:aspect-[73/15]";

type Game = {
  name: string; tagline: string; body: string; icon: LucideIcon; href?: string; tone: string;
  preview: PreviewKind; cta: string; meta: { icon: LucideIcon; text: string }[]; skill: string;
};

const GAMES: Game[] = [
  {
    name: "Đấu trí bảng điện",
    tagline: "Giải tháng và giải nhóm",
    body: "Đặt lệnh giả lập trên giá thật, xếp hạng sau mỗi phiên theo lợi nhuận hoặc Mamola Score cùng bạn bè.",
    icon: Trophy,
    href: CONTESTS_HREF,
    tone: "bg-event-soft text-event",
    preview: "contest",
    cta: "Xem các giải",
    meta: [{ icon: Clock, text: "Theo tháng" }, { icon: Users, text: "Thi đấu cùng bạn bè" }],
    skill: "Quản trị danh mục",
  },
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
  const more = GAMES.filter((g) => g.href);
  const soon = GAMES.filter((g) => !g.href);
  const contest = (
    <div className="grid gap-4 lg:grid-cols-12">
      <section aria-labelledby="games-more" className="flex flex-col gap-3 lg:col-span-5">
        <SectionTitle id="games-more" label="Thi đấu" count={more.length} tone="text-pos" />
        <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 md:grid-cols-2 lg:grid-cols-1">
          {more.map((g) => <OpenCard key={g.name} game={g} />)}
        </ul>
      </section>
      <ContestGateway />
    </div>
  );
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

// Lối vào khu Giải đấu (chỉ màn rộng): nói rõ tab Thi đấu dẫn sang trang /giai-dau, không chơi ngay trong Sảnh.
const CONTEST_LINKS: { href: string; icon: LucideIcon; title: string; body: string }[] = [
  { href: CONTESTS_HREF, icon: CalendarDays, title: "Giải tháng", body: "Đăng ký, xem bảng xếp hạng sau mỗi phiên và lịch lễ trao giải." },
  { href: LEAGUES_HREF, icon: Users, title: "Giải nhóm của bạn", body: "Các giải nhóm đang tham gia, bảng tin và tổng kết sau khi giải đóng." },
  { href: LEAGUE_NEW_HREF, icon: PlusCircle, title: "Tạo giải nhóm", body: "Tự đặt luật, gửi mã mời MML-… cho bạn bè." },
  { href: `${CONTESTS_HREF}/the-le`, icon: ScrollText, title: "Thể lệ", body: "Cách tính hạng, điều kiện nhận giải." },
];

function ContestGateway() {
  return (
    <section aria-labelledby="games-gateway" className="hidden flex-col gap-4 rounded-2xl border border-line bg-surface p-5 lg:col-span-7 lg:flex">
      <header className="flex flex-col gap-1">
        <h2 id="games-gateway" className="m-0 inline-flex items-center gap-2 text-base font-bold text-fg">
          <Trophy className="size-4 text-event" aria-hidden />Khu Giải đấu ở trang riêng
        </h2>
        <p className="m-0 text-sm text-fg-2">
          Thi đấu không chơi trong Sảnh Gieo Hạt: các liên kết dưới đây mở trang <span className="font-mono text-fg">Giải đấu</span>.
          Giải đấu dùng tài khoản Đầu tư giả lập riêng của từng giải, không dùng Hạt Mầm.
        </p>
      </header>
      <ul className="m-0 grid list-none grid-cols-2 gap-2 p-0">
        {CONTEST_LINKS.map((l) => {
          const Icon = l.icon;
          return (
            <li key={l.href}>
              <Link href={l.href} className="group flex h-full items-start gap-3 rounded-xl border border-line bg-raised px-3.5 py-3 transition-colors hover:border-pos-dim focus-visible:outline-2 focus-visible:outline-pos">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-event-soft text-event"><Icon className="size-4" aria-hidden /></span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2 text-[13px] font-semibold text-fg">
                    {l.title}<ArrowUpRight className="size-4 shrink-0 text-muted transition-colors group-hover:text-pos" aria-hidden />
                  </span>
                  <span className="mt-0.5 block text-xs leading-snug text-muted">{l.body}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <Link href={CONTESTS_HREF} className="mt-auto inline-flex h-10 w-fit items-center gap-1.5 rounded-lg bg-pos px-4 text-sm font-semibold text-on-pos transition-colors hover:bg-pos-hover focus-visible:outline-2 focus-visible:outline-pos">
        Đi tới khu Giải đấu<ArrowUpRight className="size-4" aria-hidden />
      </Link>
    </section>
  );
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

function OpenCard({ game: g }: { game: Game }) {
  const Icon = g.icon;
  return (
    <li>
      <Link
        href={g.href!}
        className="group flex h-full flex-col overflow-hidden rounded-xl border border-line bg-surface transition-colors hover:border-pos-dim focus-visible:outline-2 focus-visible:outline-pos"
      >
        <div className={PREVIEW_BOX}>
          <GamePreview kind={g.preview} />
          <span className="absolute left-2.5 top-2.5 rounded-full bg-pos-soft px-2 py-0.5 text-[11px] font-semibold text-pos">Đang mở</span>
        </div>
        <div className="flex flex-1 flex-col gap-2 px-3.5 py-3 sm:px-4">
          <div className="flex items-center gap-3">
            <span className={cx("grid size-9 shrink-0 place-items-center rounded-lg", g.tone)}><Icon className="size-4.5" aria-hidden /></span>
            <div className="min-w-0">
              <h3 className="m-0 text-base font-bold text-fg">{g.name}</h3>
              <p className="m-0 text-xs font-medium text-muted">{g.tagline}</p>
            </div>
          </div>
          <p className="m-0 text-sm leading-relaxed text-fg-2">{g.body}</p>
          <ul className="m-0 flex list-none flex-wrap gap-x-3.5 gap-y-1 p-0 text-xs text-muted">
            {g.meta.map((m) => {
              const MI = m.icon;
              return <li key={m.text} className="inline-flex items-center gap-1.5"><MI className="size-3.5" aria-hidden />{m.text}</li>;
            })}
          </ul>
          <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-2">
            <span className="text-xs text-faint">Rèn: <span className="text-fg-2">{g.skill}</span></span>
            <span className="shrink-0 rounded-lg bg-pos px-3 py-1.5 text-sm font-semibold text-on-pos transition-colors group-hover:bg-pos-hover">{g.cta} →</span>
          </div>
        </div>
      </Link>
    </li>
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
