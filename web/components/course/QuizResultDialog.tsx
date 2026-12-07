"use client";

// Hộp kết quả sau khi nộp quiz: linh vật Cáo Mầm, số câu đúng, pháo giấy nhẹ, xem lại đáp án hoặc đi tiếp. Dùng <dialog>
// của trình duyệt để có sẵn khóa focus và phím Esc; pháo giấy vẽ trên canvas nằm trong hộp thoại (lớp trên cùng).
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { MamMascot } from "@/components/common/MamMascot";
import { fmtInt } from "@/lib/format";
import { ghostBtn, primaryBtn } from "./parts";

const CONFETTI_TOKENS = ["--color-confetti-gold", "--color-confetti-amber", "--color-confetti-teal", "--color-confetti-silver"];

export interface Onward {
  href: string;
  label: string;
}

export function QuizResultDialog({ score, total, onward, onReview }: { score: number; total: number; onward: Onward; onReview: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const perfect = score === total;

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);

  useEffect(() => {
    let stopped = false;
    let reset: (() => void) | undefined;
    void import("canvas-confetti").then(({ default: confetti }) => {
      if (stopped || !canvas.current) return;
      const css = getComputedStyle(document.documentElement);
      const colors = CONFETTI_TOKENS.map((t) => css.getPropertyValue(t).trim()).filter(Boolean);
      const fire = confetti.create(canvas.current, { resize: true });
      reset = () => fire.reset();
      void fire({ particleCount: perfect ? 90 : 45, spread: 75, startVelocity: 32, origin: { y: 0.45 }, colors, disableForReducedMotion: true });
    });
    return () => {
      stopped = true;
      reset?.();
    };
  }, [perfect]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="quiz-result-h"
      onCancel={(e) => {
        e.preventDefault();
        onReview();
      }}
      className="m-auto h-dvh max-h-none w-screen max-w-none border-0 bg-transparent p-4 backdrop:bg-black/65 open:grid open:place-items-center"
    >
      <canvas ref={canvas} aria-hidden="true" className="pointer-events-none fixed inset-0 z-10 size-full" />
      <div className="learn-spot flex w-full max-w-sm animate-dialog-in flex-col items-center gap-3 rounded-2xl p-6 text-center tabular-nums">
        <MamMascot size="lg" animate />
        <h2 id="quiz-result-h" className="m-0 text-xl font-bold text-fg">{perfect ? "Xuất sắc!" : "Hoàn thành bài quiz!"}</h2>
        <p className="m-0 font-mono text-4xl font-semibold text-pos">
          {fmtInt(score)}/{fmtInt(total)} <span className="font-sans text-base font-medium text-fg-2">câu đúng</span>
        </p>
        <p className="m-0 text-sm leading-relaxed text-fg-2">
          {perfect ? "Bạn trả lời đúng mọi câu." : "Xem lại giải thích từng câu để nắm chắc hơn nhé."}
        </p>
        <div className="mt-2 flex w-full flex-col gap-2">
          <Link href={onward.href} className={primaryBtn} autoFocus>
            {onward.label}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <button type="button" onClick={onReview} className={ghostBtn}>Xem lại đáp án</button>
        </div>
      </div>
    </dialog>
  );
}
