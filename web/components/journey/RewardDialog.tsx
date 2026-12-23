"use client";

// Hộp mừng sau khi nhận thưởng: chỗ duy nhất linh vật xuất hiện trên trang Hành trình. <dialog> có sẵn khóa focus và Esc.
import { useEffect, useRef } from "react";
import { MamMascot } from "@/components/common/MamMascot";
import { primaryBtn } from "@/components/course/parts";
import { Reward } from "./NextStep";

export interface Celebration { title: string; note: string; xp: number; gems: number }

export function RewardDialog({ reward, onClose }: { reward: Celebration; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);
  return (
    <dialog ref={dialog} aria-labelledby="thuong-h" onClose={onClose}
      className="m-auto w-[min(27.5rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-line-strong bg-surface p-0 text-fg shadow-xl backdrop:bg-black/60 open:motion-safe:animate-dialog-in">
      <div className="grid place-items-center bg-pos-soft pt-6"><MamMascot size="lg" /></div>
      <div className="flex flex-col gap-3.5 p-6">
        <h2 id="thuong-h" className="m-0 text-2xl leading-tight font-semibold">{reward.title}</h2>
        <Reward xp={reward.xp} gems={reward.gems} className="text-[22px]" />
        <p className="m-0 text-[15px] leading-relaxed text-fg-2">{reward.note}</p>
        <button type="button" autoFocus onClick={() => dialog.current?.close()} className={primaryBtn}>Đi tiếp</button>
      </div>
    </dialog>
  );
}
