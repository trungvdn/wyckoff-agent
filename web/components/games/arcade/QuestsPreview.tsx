"use client";

// Xem thử thẻ Nhiệm vụ hằng ngày không cần server: thanh công cụ chuyển từng nhiệm vụ giữa Chưa làm, Chờ nhận, Đã nhận;
// bấm "Nhận" trên thẻ để xem hiệu ứng nhận thưởng.
import { MotionConfig } from "framer-motion";
import { useState } from "react";
import { cx } from "@/components/ui/Card";
import type { Quest } from "@/lib/games/arcade";
import { QuestsCard } from "./QuestsCard";

type St = "todo" | "ready" | "claimed";
const BASE: Omit<Quest, "done" | "claimed">[] = [
  { id: "pulse", title: "Chốt phiếu Dự Đoán Phiên Mai", seeds: 10, game: "pulse", href: "/tro-choi/du-doan-phien-mai" },
  { id: "replay", title: "Hoàn thành 1 lượt Bắt Nhịp Sóng Wyckoff", seeds: 15, game: "replay", href: "/tro-choi/bat-nhip-song" },
  { id: "redflag", title: "Phá 1 vụ án Thám Tử Báo Cáo Tài Chính", seeds: 15, game: "redflag", href: "/tro-choi/tham-tu-bctc" },
];
const LABELS: Record<St, string> = { todo: "Chưa làm", ready: "Chờ nhận", claimed: "Đã nhận" };

export function QuestsPreview() {
  const [state, setState] = useState<Record<string, St>>({ pulse: "todo", replay: "ready", redflag: "todo" });
  const [chestOpen, setChestOpen] = useState(false);
  const quests: Quest[] = BASE.map((q) => ({ ...q, done: state[q.id] !== "todo", claimed: state[q.id] === "claimed" }));
  const chip = "cursor-pointer rounded-md border px-2 py-1 text-[11px] font-bold transition-colors focus-visible:ring-2 focus-visible:ring-pos focus-visible:outline-none";
  return (
    <MotionConfig reducedMotion="user">
      <div className="mx-auto flex max-w-md flex-col gap-4 p-4">
        <h1 className="m-0 text-lg font-bold text-fg">Xem thử Nhiệm vụ hằng ngày</h1>
        <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-3" role="group" aria-label="Trạng thái từng nhiệm vụ">
          {BASE.map((q) => (
            <div key={q.id} className="flex items-center justify-between gap-2">
              <span className="min-w-0 truncate text-xs text-fg-2">{q.title}</span>
              <span className="flex shrink-0 gap-1">
                {(["todo", "ready", "claimed"] as const).map((s) => (
                  <button key={s} type="button" aria-pressed={state[q.id] === s} onClick={() => setState((p) => ({ ...p, [q.id]: s }))}
                    className={cx(chip, state[q.id] === s ? "border-pos bg-pos-soft text-pos" : "border-line bg-sunken text-muted hover:text-fg")}>
                    {LABELS[s]}
                  </button>
                ))}
              </span>
            </div>
          ))}
          <div className="flex items-center justify-between gap-2 border-t border-line pt-2">
            <span className="text-xs text-fg-2">Rương Quà (mở khi nhận hết nhiệm vụ)</span>
            <button type="button" onClick={() => setChestOpen(false)} className={cx(chip, "border-line bg-sunken text-muted hover:text-fg")}>Đóng lại rương</button>
          </div>
        </div>
        <QuestsCard quests={quests} onChanged={() => {}}
          chest={{ seeds: 20, ready: quests.every((q) => q.claimed) && !chestOpen, claimed: chestOpen }}
          demo={{ onClaim: (id) => (id === "chest" ? setChestOpen(true) : setState((p) => ({ ...p, [id]: "claimed" }))) }} />
      </div>
    </MotionConfig>
  );
}
