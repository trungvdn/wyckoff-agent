"use client";

// Sân khấu của Studio nhân vật (#86, mockup 27/12/2026): nền lưới và quầng sáng vẽ bằng SVG, nhân vật 3D trên bục, kéo
// ngang hoặc phím mũi tên để xoay, thu phóng, mở lớn. Chỉ vẽ lại khi có thay đổi hoặc đang diễn động tác.
import { Box, Maximize, Minimize, Minus, MoveHorizontal, Plus, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import type { Avatar } from "@/lib/avatar";
import type { AvatarRig, Pose } from "./buildAvatar";

type Three = typeof import("three");
type Kit = typeof import("./studioScene");
type Builder = typeof import("./buildAvatar");

interface Engine {
  kit: Kit;
  B: Builder;
  scene: InstanceType<Three["Scene"]>;
  cam: InstanceType<Three["OrthographicCamera"]>;
  renderer: InstanceType<Three["WebGLRenderer"]>;
  rig: AvatarRig | null;
}

const START_ANGLE = -0.16, ZOOM_MIN = 0.8, ZOOM_MAX = 1.6;
const tool = "grid place-items-center text-stage-fg transition-colors hover:text-pos focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pos disabled:cursor-not-allowed disabled:opacity-40";

function Backdrop() {
  return (
    <svg viewBox="0 0 580 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="absolute inset-0 size-full">
      <g fill="none" className="stroke-pos">
        {Array.from({ length: 30 }, (_, i) => <path key={i} d={`M290 278L${i * 66 - 680} 505`} opacity=".12" />)}
        {Array.from({ length: 12 }, (_, i) => <path key={i} d={`M0 ${302 + i * i * 1.74}H580`} opacity=".1" />)}
        <circle cx="290" cy="226" r="170" opacity=".2" />
        <circle cx="290" cy="226" r="185" opacity=".3" strokeDasharray="2 9" />
      </g>
      <g className="fill-stage-fg-2" opacity=".35">
        {Array.from({ length: 90 }, (_, i) => <circle key={i} cx={(i * 257) % 580} cy={15 + ((i * 181) % 366)} r={0.5 + (i % 4) * 0.3} />)}
      </g>
    </svg>
  );
}

export function StudioStage({ avatar, gown, name, pose, onPoseEnd }: {
  avatar: Avatar;
  /** Mặc Áo Dài Trao Giải thay trang phục đã chọn */
  gown: boolean;
  name: string;
  /** Động tác đang diễn; hết giờ thì gọi `onPoseEnd` */
  pose: Pose | null;
  onPoseEnd: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<Engine | null>(null);
  const angle = useRef(START_ANGLE);
  const zoomRef = useRef(1);
  const drag = useRef<number | null>(null);
  const [zoom, setZoom] = useState(1);
  const [big, setBig] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");

  const draw = useCallback(() => {
    const e = engine.current;
    if (!e) return;
    if (e.rig) e.rig.group.rotation.y = angle.current;
    e.renderer.render(e.scene, e.cam);
  }, []);

  const fit = useCallback(() => {
    const e = engine.current, c = canvas.current;
    if (!e || !c || !c.clientWidth || !c.clientHeight) return;
    const w = c.clientWidth, h = c.clientHeight, z = zoomRef.current;
    e.renderer.setSize(w, h, false);
    const height = Math.max(6.06, (3.85 * h) / w) / z;
    e.cam.top = height / 2;
    e.cam.bottom = -height / 2;
    e.cam.right = (height * w) / h / 2;
    e.cam.left = -e.cam.right;
    e.cam.position.set(0, 4.24, 12);
    e.cam.lookAt(0, 2.14 + Math.max(0, z - 1) * 1.22, 0);
    e.cam.updateProjectionMatrix();
    draw();
  }, [draw]);

  // Dựng cảnh một lần
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    let stop = false;
    let ro: ResizeObserver | null = null;
    (async () => {
      try {
        const [T, kit, B] = await Promise.all([import("three"), import("./studioScene"), import("./buildAvatar")]);
        if (stop) return;
        const renderer = new T.WebGLRenderer({ canvas: c, antialias: true, alpha: true });   // máy không có WebGL thì ném lỗi
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
        const scene = new T.Scene();
        kit.addStudioLights(scene);
        scene.add(kit.buildStand());
        engine.current = { kit, B, scene, renderer, rig: null, cam: new T.OrthographicCamera(-3, 3, 2.7, -2.7, 0.1, 70) };
        ro = new ResizeObserver(fit);
        ro.observe(c);
        setState("ready");
      } catch {
        if (!stop) setState("failed");
      }
    })();
    return () => {
      stop = true;
      ro?.disconnect();
      const e = engine.current;
      engine.current = null;
      if (!e) return;
      e.rig?.dispose();
      e.kit.disposeScene(e.scene);
      e.renderer.dispose();
    };
  }, [fit]);

  // Dựng lại nhân vật khi đổi lựa chọn
  useEffect(() => {
    const e = engine.current;
    if (state !== "ready" || !e) return;
    if (e.rig) {
      e.scene.remove(e.rig.group);
      e.rig.dispose();
    }
    e.rig = e.kit.studioAvatar(avatar, gown);
    e.scene.add(e.rig.group);
    fit();
  }, [avatar, gown, state, fit]);

  // Diễn động tác một lần rồi về đứng yên
  useEffect(() => {
    if (!pose || state !== "ready") return;
    const start = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const e = engine.current;
      if (!e?.rig) return;
      const t = Math.max(0, now - start) / 1000;
      if (t >= e.B.POSE_S) {
        onPoseEnd();
        return;
      }
      e.B.applyPose(e.rig, pose, t, (e.B.POSE_S - t) * 4);
      draw();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      const e = engine.current;
      if (e?.rig) e.B.applyPose(e.rig, "idle", 0);
      draw();
    };
  }, [pose, state, draw, onPoseEnd]);

  useEffect(() => {
    if (!big) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setBig(false); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [big]);

  function zoomTo(z: number) {
    zoomRef.current = Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z)) * 10) / 10;
    setZoom(zoomRef.current);
    fit();
  }

  return (
    <div className="relative h-[37dvh] max-h-[385px] min-h-[300px] flex-none sm:h-auto sm:max-h-none sm:min-h-[380px] sm:flex-1 lg:min-h-[425px] xl:min-h-[475px]">
      <div className={cx("av-stage isolate overflow-hidden", big ? "fixed inset-x-[3vw] inset-y-[4vh] z-50 rounded-[14px] lg:inset-x-[7vw]" : "absolute inset-0")}>
        <Backdrop />
        <canvas ref={canvas} tabIndex={0} role="img" aria-label={`Nhân vật 3D của ${name}. Kéo ngang hoặc bấm phím mũi tên để xoay.`}
          className="absolute inset-0 size-full cursor-grab touch-pan-y focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pos active:cursor-grabbing"
          onPointerDown={(e) => { drag.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerMove={(e) => {
            if (drag.current === null) return;
            angle.current += (e.clientX - drag.current) * 0.013;
            drag.current = e.clientX;
            draw();
          }}
          onLostPointerCapture={() => { drag.current = null; }}
          onKeyDown={(e) => {
            if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
            e.preventDefault();
            angle.current += e.key === "ArrowRight" ? 0.25 : -0.25;
            draw();
          }} />
        {state === "loading" && <p role="status" className="absolute inset-0 m-0 grid place-items-center text-sm text-stage-fg-2">Đang dựng nhân vật…</p>}
        {state === "failed" && (
          <p className="absolute inset-0 m-0 grid place-items-center px-8 text-center text-sm text-stage-fg-2">
            Trình duyệt này không hiện được 3D. Lựa chọn vẫn lưu được và dùng ở lễ trao giải.
          </p>
        )}
        {zoom <= 1 && (
          <p data-stage-name className="pointer-events-none absolute top-[2%] left-1/2 m-0 max-w-[57%] -translate-x-1/2 truncate rounded-full border border-pos/40 bg-stage-3/80 px-2.5 py-1 text-xs font-semibold text-stage-fg sm:top-[3%] sm:px-[15px] sm:text-[15px]">{name}</p>
        )}
        <div className="pointer-events-none absolute inset-x-2.5 top-2.5 flex items-start justify-between sm:inset-x-4 sm:top-[15px]">
          <span className="av-chip flex items-center gap-2 px-2 py-1.5 text-xs text-stage-fg sm:px-2.5"><Box className="size-4 text-pos" strokeWidth={1.8} aria-hidden="true" /><span className="max-[385px]:sr-only">3D</span></span>
          <button type="button" onClick={() => setBig((v) => !v)} aria-label={big ? "Thu gọn sân khấu" : "Phóng to sân khấu"} title={big ? "Thu gọn" : "Phóng to sân khấu"} className={cx(tool, "av-chip pointer-events-auto size-[34px]")}>
            {big ? <Minimize className="size-[18px]" strokeWidth={1.8} aria-hidden="true" /> : <Maximize className="size-[18px]" strokeWidth={1.8} aria-hidden="true" />}
          </button>
        </div>
        <p className="pointer-events-none absolute bottom-[18px] left-2.5 m-0 flex items-center gap-2 text-[11px] text-stage-fg-2 sm:bottom-[21px] sm:left-[18px] sm:text-xs">
          <MoveHorizontal className="size-[18px] max-[385px]:hidden" strokeWidth={1.8} aria-hidden="true" />Kéo để xoay
        </p>
        <div role="group" aria-label="Góc nhìn" className="av-chip absolute right-2 bottom-2 flex divide-x divide-stage-fg/15 sm:right-4 sm:bottom-4">
          <button type="button" aria-label="Thu nhỏ" title="Thu nhỏ" disabled={zoom <= ZOOM_MIN} onClick={() => zoomTo(zoom - 0.2)} className={cx(tool, "size-[34px]")}><Minus className="size-[18px]" strokeWidth={1.8} aria-hidden="true" /></button>
          <button type="button" aria-label="Nhìn thẳng" title="Nhìn thẳng" onClick={() => { angle.current = 0; zoomTo(1); }} className={cx(tool, "size-[34px]")}><RotateCcw className="size-[18px]" strokeWidth={1.8} aria-hidden="true" /></button>
          <button type="button" aria-label="Phóng to" title="Phóng to" disabled={zoom >= ZOOM_MAX} onClick={() => zoomTo(zoom + 0.2)} className={cx(tool, "size-[34px]")}><Plus className="size-[18px]" strokeWidth={1.8} aria-hidden="true" /></button>
        </div>
      </div>
    </div>
  );
}
