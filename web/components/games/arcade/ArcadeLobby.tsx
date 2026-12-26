"use client";

// Sảnh Gieo Hạt (Paper2Pro Arcade, #103). Trang tràn ngang màn hình (isWideFramePage), nội dung nằm trong khung 1440px.
// Chia 5 tab (`GameSubNav`: vạch chân trượt bằng layoutId, ví, badge quà chưa nhận; ghi `?muc=`):
// - Sảnh chơi: ruộng bậc thang (`FieldHero`), Việc hôm nay, 11 trò chơi, Bảng Vàng tuần, Sắp ra mắt.
// - Bảng xếp hạng: danh sách loại bảng, bấm vào thì hiện một bảng (`BoardsTab`). Thi đấu: thẻ giải đấu (`contest`).
//   Đổi quà: quà bằng Giọt Sương, mục tiêu, sổ giọt (`GiftStore`). Túi đồ: món đã đổi, kích hoạt, trang bị (`InventoryTab`), badge số món đang có.
// Mọi tab giữ trong DOM (ẩn bằng `hidden`) nên đổi tab không tải lại hay mất trạng thái xác nhận đổi quà; tab vừa hiện
// trượt vào nhẹ (`animate-game-tab-in`). Dữ liệu từ `/api/games/lobby`; ví đặt vào kho dùng chung để các trò chơi đọc
// cùng số dư (lib/games/arcade.ts). docs/games.md#sảnh-gieo-hạt.
import { MotionConfig } from "framer-motion";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { getArcadeLobby, getPulseSummary } from "@/lib/api";
import { setSeedWallet, useSeedWallet, type ArcadeLobby as Lobby, type InventoryItem } from "@/lib/games/arcade";
import type { PulseSummary } from "@/lib/games/pulse";
import { BoardsTab } from "./BoardsTab";
import { FieldArea } from "./FieldArea";
import { GameSubNav } from "./GameSubNav";
import { GameShowcase } from "./GameShowcase";
import type { DecorId } from "./giftInfo";
import { GiftStore } from "./GiftStore";
import { InventoryTab } from "./InventoryTab";
import { LockedDeck } from "./LockedDeck";
import { LOBBY_TABS, lobbyTabOf, type LobbyTab } from "./tabs";
import { QuestsCard } from "./QuestsCard";
import { WeeklyTop } from "./WeeklyTop";

/** Lobby của API cũ chưa có `inventory`: mảng cố định để Túi đồ không dựng lại liên tục */
const NO_ITEMS: InventoryItem[] = [];

/** Khung chờ của tab Đổi quà, Túi đồ: đầu mục rồi bốn món */
function TabSkeleton() {
  return (
    <div className="flex flex-col gap-6 pt-3">
      <Skeleton className="h-24 w-full max-w-[640px]" />
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[300px] rounded-[14px]" />)}</div>
    </div>
  );
}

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
  const [look, setLook] = useState<DecorId | null>(null);   // món trang trí đang xem gần trên ruộng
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
    if (t !== "sanh") setLook(null);
    const q = new URLSearchParams(window.location.search);
    if (t === "sanh") q.delete("muc"); else q.set("muc", t);
    window.history.replaceState(window.history.state, "", q.size ? `${window.location.pathname}?${q}` : window.location.pathname);
  }

  const pane = (t: LobbyTab) => ({
    id: `arcade-panel-${t}`, role: "tabpanel" as const, "aria-labelledby": `arcade-tab-${t}`,
    className: cx("min-w-0 flex-col motion-safe:animate-game-tab-in", t !== "sanh" && "mx-auto w-full max-w-[1392px] gap-5 pt-5", tab === t ? "flex" : "hidden"),
  });

  // Badge trên tab Sảnh chơi: nhiệm vụ đã làm xong chưa nhận thưởng
  const gifts = (data?.quests.filter((q) => q.done && !q.claimed).length ?? 0) + (data?.chest.ready ? 1 : 0);
  // Badge trên tab Túi đồ: tổng số món đang có (ví dùng chung cập nhật ngay sau khi đổi quà)
  const owned = Object.values(wallet?.items ?? {}).reduce((n, q) => n + Math.max(0, q), 0);

  // Tải lỗi mà chưa có dữ liệu: các khối thay khung chờ bằng câu báo
  const failed = error != null && data == null;
  return (
    <MotionConfig reducedMotion="user">
    <div className="flex flex-col">
      <GameSubNav
        label="Mục Sảnh Gieo Hạt" idPrefix="arcade" active={tab} onChange={choose} wallet={wallet} failed={failed}
        tabs={LOBBY_TABS.map((t) => ({ key: t.key, label: t.label, badge: t.key === "sanh" ? gifts : t.key === "tui-do" ? owned : 0,
          badgeTone: t.key === "tui-do" ? "count" : "gift", badgeLabel: t.key === "tui-do" ? `${owned} vật phẩm trong túi` : undefined }))}
      />
      {error && (
        <p role="alert" className="m-0 -mx-4 flex flex-wrap items-center gap-2 bg-neg-soft px-4 py-2 text-sm text-neg sm:-mx-6 sm:px-6">
          {error}
          <button type="button" onClick={() => void load()} className="min-h-11 cursor-pointer rounded-md sm:min-h-9 border border-neg/50 px-3 text-sm font-semibold hover:bg-neg/10">Thử lại</button>
        </p>
      )}
      {tab !== "sanh" && <h1 className="sr-only">Sảnh Gieo Hạt: {LOBBY_TABS.find((t) => t.key === tab)?.label}</h1>}

      <div {...pane("sanh")}>
        <FieldArea data={data} wallet={wallet} failed={failed} look={look} onLook={setLook} onChanged={() => load()}
          onEarn={() => { setLook(null); choose("doi-qua"); setTimeout(() => { const h = document.getElementById("dew-earn"); h?.scrollIntoView({ block: "start" }); h?.focus({ preventScroll: true }); }); }} />
        <div className="mx-auto flex w-full max-w-[1392px] flex-col gap-10 pt-7 sm:gap-13">
          <QuestsCard quests={data?.quests ?? null} chest={data?.chest ?? null} failed={failed} onChanged={() => void load()} />
          <GameShowcase stats={data?.stats ?? null} pulse={pulse} failed={failed} />
          <div className="grid gap-x-10 gap-y-10 lg:grid-cols-[1.15fr_1fr] xl:gap-x-16">
            <WeeklyTop rows={data?.board.rows ?? null} failed={failed} onMore={() => { choose("bang-xep-hang"); window.scrollTo({ top: 0 }); }} />
            <LockedDeck reminders={reminders} failed={failed} onChanged={setReminders} />
          </div>
          <p className="m-0 border-t border-line pt-4.5 text-sm text-muted">Chơi bằng điểm trong trò chơi, không dùng tiền thật, không khuyến nghị mua bán.</p>
        </div>
      </div>

      <div {...pane("bang-xep-hang")}>
        {data ? <BoardsTab rows={data.board.rows} from={data.board.from} games={data.game_boards} /> : <Skeleton className="h-[260px] rounded-2xl" />}
      </div>

      <div {...pane("thi-dau")}>{contest}</div>

      <div {...pane("doi-qua")}>
        {data && wallet ? <GiftStore data={data} wallet={wallet} onChanged={() => void load()} onGoalChanged={(goal) => setData((d) => d && { ...d, goal })}
          onField={(id) => { choose("sanh"); setLook(id); }}
          onBag={() => { choose("tui-do"); window.scrollTo({ top: 0 }); setTimeout(() => document.getElementById("arcade-bag")?.focus({ preventScroll: true })); }} />
          : failed ? <p className="m-0 py-8 text-fg-2">Chưa tải được quà. Bấm Thử lại ở trên.</p> : <TabSkeleton />}
      </div>

      <div {...pane("tui-do")}>
        {data ? <InventoryTab items={data.inventory ?? NO_ITEMS} onChanged={() => void load()} onShop={() => { choose("doi-qua"); window.scrollTo({ top: 0 }); }} />
          : failed ? <p className="m-0 py-8 text-fg-2">Chưa tải được túi đồ. Bấm Thử lại ở trên.</p> : <TabSkeleton />}
      </div>
    </div>
    </MotionConfig>
  );
}
