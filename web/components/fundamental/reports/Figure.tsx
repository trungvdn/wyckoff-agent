"use client";

// Hình chính của mỗi tab: 3D kể từng bước (mặc định) hoặc Phẳng. Bản 3D có nút Dừng / Chạy tiếp / Xem lại, thanh bước bấm được và lời
// từng bước do API soạn (`captions`); kéo để xoay. Máy không chạy được WebGL hoặc tải thư viện lỗi thì tự chuyển sang hình phẳng.
import { Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { useTheme } from "@/lib/useTheme";
import type { ReportCaption } from "@/lib/types";
import { FigureHead, Seg, glue } from "./shared";
import { createPlayer, loadLib, type PlayState, type Player, type Scene } from "./three/stage";

const BUTTON: Record<PlayState, { text: string; Icon: typeof Play }> = {
  play: { text: "Dừng", Icon: Pause }, pause: { text: "Chạy tiếp", Icon: Play }, end: { text: "Xem lại", Icon: RotateCcw },
};

export function Figure<D>({ id, title, scene, data, captions, steps, note, flat, extra }: {
  id: string; title: string; scene: Scene<D>; data: D; captions: ReportCaption[];
  /** Tên ngắn từng bước cho nhãn nút của thanh bước */
  steps: string[];
  note: Record<"3d" | "2d", string>; flat: React.ReactNode; extra?: React.ReactNode;
}) {
  const [mode, setMode] = useState<"3d" | "2d">("3d");
  const [failed, setFailed] = useState(false);
  const shown = failed ? "2d" : mode;
  return (
    <>
      <FigureHead id={id} title={title}
        extra={<>{extra}{!failed && <Seg label="Kiểu hình" value={mode} items={[["3d", "3D"], ["2d", "Phẳng"]]} onChange={setMode} />}</>}>
        {note[shown]}
      </FigureHead>
      {shown === "2d" ? flat : <Film scene={scene} data={data} captions={captions} steps={steps} onFail={() => setFailed(true)} />}
    </>
  );
}

function Film<D>({ scene, data, captions, steps, onFail }: { scene: Scene<D>; data: D; captions: ReportCaption[]; steps: string[]; onFail: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const bars = useRef<(HTMLElement | null)[]>([]);
  const [player, setPlayer] = useState<Player<D> | null>(null);
  const [now, setNow] = useState<{ step: number; state: PlayState }>({ step: 0, state: "play" });
  const theme = useTheme();
  const fail = useRef(onFail);
  useEffect(() => { fail.current = onFail; }, [onFail]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let live = true;
    let made: Player<D> | null = null;
    loadLib().then((lib) => {
      if (!live) return;
      made = createPlayer({
        host: el, lib, scene,
        onFrame: (t, edges, step, state) => {
          bars.current.forEach((b, i) => { if (b && edges[i + 1] != null) b.style.transform = `scaleX(${Math.max(0, Math.min(1, (t - edges[i]) / (edges[i + 1] - edges[i])))})`; });
          setNow((o) => (o.step === step && o.state === state ? o : { step, state }));
        },
      });
      setPlayer(made);
    }).catch(() => { if (live) fail.current(); });
    return () => { live = false; made?.dispose(); setPlayer(null); };
  }, [scene]);

  const count = captions.length;
  // `theme`: vật liệu đọc màu token một lần lúc dựng nên đổi Sáng, Tối thì dựng lại
  useEffect(() => { player?.set(data, count); }, [player, data, count, theme]);

  const cap = captions[Math.min(now.step, count - 1)];
  const { text, Icon } = BUTTON[now.state];
  return (
    <div>
      <div className="relative mt-2">
        <div ref={host} className="relative h-[400px] w-full cursor-grab touch-pan-y overflow-hidden select-none active:cursor-grabbing sm:h-[440px]" />
        {!player && <div aria-busy="true" aria-label="Đang tải hình 3D" className="absolute inset-0"><Skeleton className="h-full rounded-lg" /></div>}
      </div>
      {/* Chừa sẵn chỗ cho lời dài nhất để nút bên dưới không nhảy khi sang bước */}
      <div className="mt-1.5 grid min-h-36 grid-cols-[28px_minmax(0,1fr)] items-baseline gap-2.5 min-[480px]:min-h-28 sm:min-h-22">
        <span className="text-[13px] text-muted tabular-nums">{now.step + 1}/{count}</span>
        <div aria-live="polite">
          <h3 className="m-0 text-[17px] leading-snug font-semibold text-fg tabular-nums">{glue(cap?.title ?? "")}</h3>
          <p className="m-0 mt-0.5 max-w-[74ch] text-sm text-fg-2 tabular-nums">{glue(cap?.text ?? "")}</p>
        </div>
      </div>
      <div className="mt-2.5 flex items-center gap-3.5">
        <button type="button" onClick={() => player?.toggle()} disabled={!player}
          className="inline-flex h-11 w-30 flex-none cursor-pointer items-center justify-center gap-2 rounded-lg border border-line-strong text-sm font-medium text-fg hover:border-muted focus-visible:outline-2 focus-visible:outline-pos disabled:cursor-default disabled:opacity-60 sm:h-9">
          <Icon aria-hidden="true" className="size-4" />{text}
        </button>
        <div className="flex min-w-0 flex-1 gap-1.5">
          {captions.map((c, i) => (
            <button key={i} type="button" onClick={() => player?.seek(i)} disabled={!player} aria-label={`Bước ${i + 1}: ${steps[i] ?? c.title}`} aria-current={i === now.step ? "step" : undefined}
              className="group h-11 min-w-0 flex-1 cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-pos sm:h-9">
              <span className={"block h-1 overflow-hidden rounded-full bg-line-strong transition-colors group-hover:bg-muted"}>
                <i ref={(el) => { bars.current[i] = el; }} className="block h-full origin-left bg-pos" style={{ transform: "scaleX(0)" }} />
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
