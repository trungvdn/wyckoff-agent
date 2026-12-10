"use client";

// Sảnh Gieo Hạt (Paper2Pro Arcade, #103), phần tương tác dưới tiêu đề (tiêu đề tĩnh do GamesHub, server component, vẽ).
// Chia 5 tab (`GameSubNav`: nền tab trượt bằng layoutId, badge quà chưa nhận; ghi `?muc=`):
// - Sảnh chơi: Hồ sơ người chơi (7 cột) và Nhiệm vụ hằng ngày (5 cột), Game Mode Cards của 6 trò chơi, thẻ úp Sắp ra mắt.
// - Bảng xếp hạng: danh sách loại bảng, bấm vào thì hiện một bảng (`BoardsTab`). Thi đấu: thẻ giải đấu (`contest`).
//   Đổi quà: cửa hàng Giọt Sương. Túi đồ: món đã đổi, kích hoạt, trang bị (`InventoryTab`), badge số món đang có.
// Mọi tab giữ trong DOM (ẩn bằng `hidden`) nên đổi tab không tải lại hay mất trạng thái xác nhận đổi quà; tab vừa hiện
// trượt vào nhẹ (`animate-game-tab-in`). Dữ liệu từ `/api/games/lobby`; ví đặt vào kho dùng chung để các trò chơi đọc
// cùng số dư (lib/games/arcade.ts). docs/games.md#sảnh-gieo-hạt.
import { MotionConfig } from "framer-motion";
import { Backpack, Gamepad2, Gift, Swords, Trophy, type LucideIcon } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { getArcadeLobby, getPulseSummary } from "@/lib/api";
import { setSeedWallet, useSeedWallet, type ArcadeLobby as Lobby, type InventoryItem } from "@/lib/games/arcade";
import type { PulseSummary } from "@/lib/games/pulse";
import { BoardsTab } from "./BoardsTab";
import { GameSubNav } from "./GameSubNav";
import { GameShowcase } from "./GameShowcase";
import { InventoryTab } from "./InventoryTab";
import { LockedDeck } from "./LockedDeck";
import { LOBBY_TABS, lobbyTabOf, type LobbyTab } from "./tabs";
import { ProfileCard } from "./ProfileCard";
import { QuestsCard } from "./QuestsCard";
import { SeedStore } from "./SeedStore";

/** Lobby của API cũ chưa có `inventory`: mảng cố định để Túi đồ không dựng lại liên tục */
const NO_ITEMS: InventoryItem[] = [];
const TAB_ICON: Record<LobbyTab, LucideIcon> = { sanh: Gamepad2, "bang-xep-hang": Trophy, "thi-dau": Swords, "doi-qua": Gift, "tui-do": Backpack };

export function ArcadeLobby({ initialTab = "sanh", contest }: { initialTab?: LobbyTab; contest: ReactNode }) {
  const [tab, setTab] = useState<LobbyTab>(initialTab);
  // Link từ thanh trên cùng (ví Hạt Mầm về Sảnh chơi, Giọt Sương tới Đổi quà) đổi `?muc=` khi trang đang mở: theo URL, vì
  // `initialTab` của server chỉ đúng lúc vào trang (đổi tab bằng nút chỉ ghi URL, không tải lại trang)
  const urlTab = lobbyTabOf(useSearchParams().get("muc") ?? undefined);
  const [seenUrlTab, setSeenUrlTab] = useState<LobbyTab>(urlTab);
  if (urlTab !== seenUrlTab) {
    setSeenUrlTab(urlTab);
    setTab(urlTab);
  }
  const [data, setData] = useState<Lobby | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pulse, setPulse] = useState<PulseSummary | null>(null);
  const [reminders, setReminders] = useState<string[] | null>(null);
  const shared = useSeedWallet();
  const wallet = shared ?? data?.wallet ?? null;

  const load = (signal?: AbortSignal) =>
    getArcadeLobby(signal).then((d) => {
      setData(d);
      setReminders(d.reminders ?? []);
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

  const pane = (t: LobbyTab) => ({
    id: `arcade-panel-${t}`, role: "tabpanel" as const, "aria-labelledby": `arcade-tab-${t}`,
    className: cx("min-w-0 flex-col gap-5 motion-safe:animate-game-tab-in", tab === t ? "flex" : "hidden"),
  });

  // Badge trên tab Sảnh chơi: nhiệm vụ đã làm xong chưa nhận thưởng
  const gifts = (data?.quests.filter((q) => q.done && !q.claimed).length ?? 0) + (data?.chest.ready ? 1 : 0);
  // Badge trên tab Túi đồ: tổng số món đang có (ví dùng chung cập nhật ngay sau khi đổi quà)
  const owned = Object.values(wallet?.items ?? {}).reduce((n, q) => n + Math.max(0, q), 0);

  return (
    <MotionConfig reducedMotion="user">
    <div className="flex flex-col gap-5">
      {error && (
        <p role="alert" className="m-0 flex flex-wrap items-center gap-2 rounded-lg border border-neg/40 bg-neg-soft px-3 py-2 text-sm text-neg">
          {error}
          <button type="button" onClick={() => void load()} className="cursor-pointer rounded-md border border-neg/50 px-2 py-0.5 text-xs font-semibold hover:bg-neg/10">Thử lại</button>
        </p>
      )}

      <GameSubNav
        label="Mục Sảnh Gieo Hạt" idPrefix="arcade" active={tab} onChange={choose}
        tabs={LOBBY_TABS.map((t) => ({ key: t.key, label: t.label, icon: TAB_ICON[t.key], badge: t.key === "sanh" ? gifts : t.key === "tui-do" ? owned : 0,
          badgeTone: t.key === "tui-do" ? "count" : "gift", badgeLabel: t.key === "tui-do" ? `${owned} vật phẩm trong túi` : undefined }))}
      />

      <div {...pane("sanh")}>
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-7">{wallet ? <ProfileCard wallet={wallet} /> : <Skeleton className="h-[372px] rounded-2xl" />}</div>
          <div className="lg:col-span-5">{data ? <QuestsCard quests={data.quests} chest={data.chest} onChanged={() => void load()} /> : <Skeleton className="h-[372px] rounded-2xl" />}</div>
        </div>
        <GameShowcase stats={data?.stats ?? null} pulse={pulse} />
        <LockedDeck reminders={reminders} onChanged={setReminders} />
      </div>

      <div {...pane("bang-xep-hang")}>
        {data ? <BoardsTab rows={data.board.rows} from={data.board.from} games={data.game_boards} /> : <Skeleton className="h-[260px] rounded-2xl" />}
      </div>

      <div {...pane("thi-dau")}>{contest}</div>

      <div {...pane("doi-qua")}>
        <div className="w-full">
          {data && wallet ? <SeedStore items={data.store} dew={wallet.dew} dewTotal={wallet.dew_total} onChanged={() => void load()} /> : <Skeleton className="h-[360px] rounded-2xl" />}
        </div>
      </div>

      <div {...pane("tui-do")}>
        {data ? <InventoryTab items={data.inventory ?? NO_ITEMS} onChanged={() => void load()} onShop={() => choose("doi-qua")} /> : <Skeleton className="h-[360px] rounded-2xl" />}
      </div>
    </div>
    </MotionConfig>
  );
}
