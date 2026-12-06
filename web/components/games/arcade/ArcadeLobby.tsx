"use client";

// Sảnh Gieo Hạt (Mamola Arcade, #103), chia 5 tab (UnderlineTabs kiểu nút, ghi `?muc=`):
// - Sảnh gieo hạt: hồ sơ nông trại (7 cột) và nhiệm vụ hôm nay (5 cột).
// - Trò chơi: lưới 5 trò chơi và các trò sắp ra mắt (`soon`, GamesHub truyền vào).
// - Bảng xếp hạng: Bảng Vàng tuần. Thi đấu: thẻ giải đấu (`contest`). Đổi quà: cửa hàng Hạt Mầm.
// Mọi tab giữ trong DOM (ẩn bằng `hidden`) nên đổi tab không tải lại hay mất trạng thái xác nhận đổi quà. Dữ liệu từ
// `/api/games/lobby`; ví đặt vào kho dùng chung để các trò chơi đọc cùng số dư (lib/games/arcade.ts). docs/games.md#sảnh-gieo-hạt.
import { useEffect, useState, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { UnderlineTabs } from "@/components/ui/UnderlineTabs";
import { getArcadeLobby, getPulseSummary } from "@/lib/api";
import { setSeedWallet, useSeedWallet, type ArcadeLobby as Lobby } from "@/lib/games/arcade";
import type { PulseSummary } from "@/lib/games/pulse";
import { BoardStanding } from "./BoardStanding";
import { GameShowcase } from "./GameShowcase";
import { LOBBY_TABS, type LobbyTab } from "./tabs";
import { ProfileCard } from "./ProfileCard";
import { QuestsCard } from "./QuestsCard";
import { SeedStore } from "./SeedStore";
import { WeeklyBoard } from "./WeeklyBoard";

export function ArcadeLobby({ initialTab = "sanh", contest, soon }: { initialTab?: LobbyTab; contest: ReactNode; soon: ReactNode }) {
  const [tab, setTab] = useState<LobbyTab>(initialTab);
  const [data, setData] = useState<Lobby | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pulse, setPulse] = useState<PulseSummary | null>(null);
  const shared = useSeedWallet();
  const wallet = shared ?? data?.wallet ?? null;

  const load = (signal?: AbortSignal) =>
    getArcadeLobby(signal).then((d) => {
      setData(d);
      setSeedWallet(d.wallet);
      setError(null);
    }, (e) => {
      if (!signal?.aborted) setError(e instanceof Error ? e.message : "Không tải được Sảnh Gieo Hạt.");
    });

  useEffect(() => {
    const ctl = new AbortController();
    void load(ctl.signal);
    getPulseSummary(ctl.signal).then(setPulse, () => {});
    return () => ctl.abort();
  }, []);

  /** Đổi tab, ghi `?muc=` (Sảnh thì bỏ) để tải lại hay chia sẻ link vẫn mở đúng tab. */
  function choose(t: LobbyTab) {
    setTab(t);
    const q = new URLSearchParams(window.location.search);
    if (t === "sanh") q.delete("muc"); else q.set("muc", t);
    window.history.replaceState(window.history.state, "", q.size ? `${window.location.pathname}?${q}` : window.location.pathname);
  }

  /** Chuyển tab từ nút nằm trong panel (panel đó sẽ ẩn): đưa focus về nút tab mới để bàn phím, trình đọc màn hình không mất chỗ. */
  function go(t: LobbyTab) {
    choose(t);
    requestAnimationFrame(() => document.getElementById(`arcade-tab-${t}`)?.focus());
  }

  const pane = (t: LobbyTab) => ({
    id: `arcade-panel-${t}`, role: "tabpanel" as const, "aria-labelledby": `arcade-tab-${t}`,
    className: cx("min-w-0 flex-col gap-4", tab === t ? "flex" : "hidden"),
  });

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-1">
        <p className="m-0 text-xs font-semibold tracking-widest text-pos uppercase">Mamola Arcade</p>
        <h1 className="m-0 text-[26px] leading-tight font-bold text-fg sm:text-[30px]">Sảnh Gieo Hạt</h1>
        <p className="m-0 max-w-[720px] text-sm text-fg-2">
          Luyện đọc thị trường bằng trò chơi ngắn, gom Hạt Mầm vào một ví chung để thăng hạng và đổi vật phẩm trong trò chơi.
          Không dùng tiền thật, không khuyến nghị mua bán.
        </p>
      </header>
      {error && <p role="alert" className="m-0 rounded-lg border border-neg/40 bg-neg-soft px-3 py-2 text-sm text-neg">{error}</p>}

      <UnderlineTabs
        label="Mục Sảnh Gieo Hạt"
        tabsClassName="gap-5 overflow-x-auto [scrollbar-width:none] sm:gap-6"
        tabs={LOBBY_TABS.map((t) => ({
          key: t.key, label: t.label, active: tab === t.key, id: `arcade-tab-${t.key}`, controls: `arcade-panel-${t.key}`,
          onClick: () => choose(t.key),
        }))}
      />

      <div {...pane("sanh")}>
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-7">{wallet ? <ProfileCard wallet={wallet} /> : <Skeleton className="h-[330px] rounded-2xl" />}</div>
          <div className="lg:col-span-5">{data ? <QuestsCard quests={data.quests} onChanged={() => void load()} /> : <Skeleton className="h-[330px] rounded-2xl" />}</div>
        </div>
      </div>

      <div {...pane("tro-choi")}>
        <GameShowcase stats={data?.stats ?? null} pulse={pulse} />
        {soon}
      </div>

      <div {...pane("bang-xep-hang")}>
        {/* Màn rộng: Bảng Vàng 7 cột, thẻ Vị trí của bạn 5 cột; màn hẹp chỉ có Bảng Vàng */}
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-7">
            {data ? <WeeklyBoard rows={data.board.rows} from={data.board.from} /> : <Skeleton className="h-[360px] rounded-2xl" />}
          </div>
          {data && wallet ? (
            <BoardStanding rows={data.board.rows} from={data.board.from} wallet={wallet} quests={data.quests}
              onPlay={() => go("tro-choi")} onLobby={() => go("sanh")} className="hidden lg:col-span-5 lg:flex" />
          ) : <Skeleton className="hidden h-[360px] rounded-2xl lg:col-span-5 lg:block" />}
        </div>
      </div>

      <div {...pane("thi-dau")}>{contest}</div>

      <div {...pane("doi-qua")}>
        <div className="w-full">
          {data && wallet ? <SeedStore items={data.store} balance={wallet.balance} onChanged={() => void load()} /> : <Skeleton className="h-[360px] rounded-2xl" />}
        </div>
      </div>
    </div>
  );
}
