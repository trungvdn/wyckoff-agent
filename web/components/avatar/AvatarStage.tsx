"use client";

// Xem trước nhân vật 3D (#86 bước 7b): bục tròn, kéo để xoay, tự xoay chậm (tắt khi người dùng chọn giảm chuyển động),
// thử động tác. three.js nạp bằng import() khi component hiện, không vào bundle chung.
import { useEffect, useRef, useState } from "react";
import type { Avatar } from "@/lib/avatar";
import type { AvatarRig, Pose } from "./buildAvatar";

type Three = typeof import("three");
type Builder = typeof import("./buildAvatar");

interface Engine {
  T: Three;
  B: Builder;
  scene: InstanceType<Three["Scene"]>;
  rig: AvatarRig | null;
}

export function AvatarStage({ avatar, name, pose, height = 380 }: {
  avatar: Avatar;
  name: string;
  /** Động tác thử; `at` đổi mỗi lần bấm để chạy lại */
  pose: { kind: Pose; at: number } | null;
  height?: number;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine | null>(null);
  const poseRef = useRef(pose);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    poseRef.current = pose;
  }, [pose]);

  // Dựng cảnh một lần
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    let stop = false;
    let raf = 0;
    let cleanup = () => {};
    (async () => {
      let T: Three, B: Builder;
      try {
        [T, B] = await Promise.all([import("three"), import("./buildAvatar")]);
      } catch {
        setFailed(true);
        return;
      }
      if (stop) return;
      let renderer: InstanceType<Three["WebGLRenderer"]>;
      try {
        renderer = new T.WebGLRenderer({ antialias: true, alpha: true }); // nền trong suốt: gradient của khung
      } catch {
        setFailed(true); // máy không có WebGL
        return;
      }
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
      renderer.setSize(el.clientWidth, height);
      renderer.domElement.style.display = "block";
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.touchAction = "none";
      renderer.domElement.style.cursor = "grab";
      el.appendChild(renderer.domElement);

      const scene = new T.Scene();
      const cam = new T.PerspectiveCamera(36, el.clientWidth / height, 0.1, 50);
      cam.position.set(0, 1.5, 5.2);
      cam.lookAt(0, 1.05, 0);
      scene.add(new T.HemisphereLight(0xfff3e0, 0x0d191e, 2.2));
      const key = new T.DirectionalLight(0xffffff, 1.8);
      key.position.set(3, 5, 4);
      scene.add(key);
      const rim = new T.PointLight(0x5eead4, 6, 10);
      rim.position.set(-2, 2, -2);
      scene.add(rim);
      const disc = new T.Mesh(new T.CylinderGeometry(1.3, 1.4, 0.18, 48),
        new T.MeshStandardMaterial({ color: 0x134e4a, emissive: 0x10b981, emissiveIntensity: 0.15 }));
      disc.position.y = -0.09;
      scene.add(disc);
      const ring = new T.Mesh(new T.TorusGeometry(1.35, 0.03, 8, 64), new T.MeshBasicMaterial({ color: 0xffc43d }));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.01;
      scene.add(ring);
      engine.current = { T, B, scene, rig: null };
      setReady(true);

      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let rot = 0;
      let drag: number | null = null;
      const canvas = renderer.domElement;
      const down = (e: PointerEvent) => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); };
      const move = (e: PointerEvent) => { if (drag !== null) { rot += (e.clientX - drag) * 0.01; drag = e.clientX; } };
      const up = () => { drag = null; };
      canvas.addEventListener("pointerdown", down);
      canvas.addEventListener("pointermove", move);
      canvas.addEventListener("pointerup", up);
      canvas.addEventListener("pointercancel", up);
      const ro = new ResizeObserver(() => {
        renderer.setSize(el.clientWidth, height);
        cam.aspect = el.clientWidth / height;
        cam.updateProjectionMatrix();
      });
      ro.observe(el);

      const clock = new T.Clock();
      let t = 0;
      const loop = () => {
        const dt = Math.min(0.05, clock.getDelta());
        t += dt;
        const rig = engine.current?.rig;
        if (rig) {
          if (drag === null && !reduce) rot += dt * 0.25;
          rig.group.rotation.y = rot;
          const p = poseRef.current;
          const since = p ? (performance.now() - p.at) / 1000 : 99;
          B.applyPose(rig, p && since < 3 ? p.kind : "idle", since);
          rig.group.position.y = reduce ? 0 : Math.abs(Math.sin(t * 2)) * 0.03;
          rig.head.rotation.z = reduce ? 0 : Math.sin(t * 1.2) * 0.05;
        }
        renderer.render(scene, cam);
        raf = requestAnimationFrame(loop);
      };
      loop();

      cleanup = () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        canvas.removeEventListener("pointerdown", down);
        canvas.removeEventListener("pointermove", move);
        canvas.removeEventListener("pointerup", up);
        canvas.removeEventListener("pointercancel", up);
        engine.current?.rig?.dispose();
        scene.traverse((o) => {
          if (o instanceof T.Mesh) {
            o.geometry.dispose();
            (o.material as InstanceType<Three["Material"]>).dispose();
          }
        });
        renderer.dispose();
        canvas.remove();
        engine.current = null;
      };
    })();
    return () => {
      stop = true;
      cleanup();
    };
  }, [height]);

  // Dựng lại nhân vật khi đổi lựa chọn hay biệt danh
  useEffect(() => {
    const e = engine.current;
    if (!ready || !e) return;
    const rot = e.rig?.group.rotation.y ?? 0;
    if (e.rig) {
      e.scene.remove(e.rig.group);
      e.rig.dispose();
    }
    e.rig = e.B.buildAvatar(avatar, name);
    e.rig.group.rotation.y = rot;
    e.scene.add(e.rig.group);
  }, [avatar, name, ready]);

  return (
    <div
      ref={wrap}
      role="img"
      aria-label={`Xem trước nhân vật của ${name}. Kéo để xoay.`}
      className="relative w-full overflow-hidden rounded-xl bg-linear-to-b from-stage-top via-stage-mid to-stage-bottom"
      style={{ height }}
    >
      {!ready && !failed && <p className="absolute inset-0 m-0 grid place-items-center text-sm text-muted">Đang dựng nhân vật…</p>}
      {failed && (
        <p className="absolute inset-0 m-0 grid place-items-center px-6 text-center text-sm text-muted">
          Trình duyệt này không hiện được 3D. Lựa chọn vẫn lưu được và dùng ở lễ trao giải.
        </p>
      )}
    </div>
  );
}
