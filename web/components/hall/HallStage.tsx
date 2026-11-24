"use client";

// Cảnh 3D của hội trường lễ trao giải (#86 bước 7d, docs/contests.md#hội-trường). Đọc trạng thái qua `state` (ref do
// CeremonyHall cập nhật) ở mỗi khung hình: đồng hồ kịch bản, các đoạn, người đang ngồi, lần vỗ tay của mình. three.js
// nạp bằng import() khi component hiện. Người dùng chọn giảm chuyển động: camera đứng yên, không pháo giấy, người
// thắng hiện ngay ở giữa sân khấu thay vì đi lên.
import { useEffect, useRef, useState } from "react";
import { defaultAvatar, type Avatar } from "@/lib/avatar";
import type { HallSeat, ShowSegment } from "@/lib/types";
import type { AvatarRig } from "@/components/avatar/buildAvatar";
import type { Confetti, HallScene, LedModel, Palette } from "./buildHall";
import { fmtPct2 } from "@/lib/format";

type Three = typeof import("three");
type V3 = InstanceType<Three["Vector3"]>;

export interface StageState {
  /** Giây kịch bản hiện tại */
  elapsed: () => number;
  timeline: ShowSegment[];
  seats: HallSeat[];
  /** performance.now() lúc nhận `seats` (để tính vỗ tay còn hiện bao lâu) */
  seatsAt: number;
  /** performance.now() lần mình bấm Vỗ tay gần nhất */
  myClapAt: number;
  /** Ghi đè tên ở màn LED đoạn mở màn */
  contestName: string;
  /** Gọi khi người thắng tới giữa sân khấu (kèn), một lần mỗi đoạn */
  onCue: (big: boolean) => void;
}

const HOST_AVATAR: Avatar = { skin: 1, hair: 0, cloth: 7, style: "short", outfit: "vest", acc: "none" };
const AUD_SCALE = 0.55;
const WALK_START = 4;      // giây trong đoạn giải: người thắng bắt đầu đi
const SPEED = 1.9;         // đơn vị mỗi giây
const CLAP_S = 2.5;

/** Đoạn đang chạy ở giây `e` */
export function segmentAt(timeline: ShowSegment[], e: number): ShowSegment | null {
  let cur: ShowSegment | null = null;
  for (const s of timeline) if (s.at <= e) cur = s;
  return cur;
}

export function ledModel(seg: ShowSegment | null, t: number, name: string): LedModel {
  if (!seg || !seg.data) return { top: name, big: "…" };
  if (seg.kind === "intro") return { top: name, big: seg.data.title, mid: seg.data.subtitle, small: "Lễ trao giải giải đấu đầu tư giả lập" };
  if (seg.kind === "prize") {
    if (t < WALK_START) return { top: seg.data.label, big: ".".repeat(1 + (Math.floor(t * 2) % 3)) };
    return { top: seg.data.label, big: seg.data.nickname, mid: seg.data.roi_pct == null ? undefined : `ROI ${fmtPct2(seg.data.roi_pct)}`, small: seg.data.prize };
  }
  if (seg.kind === "board") return { top: `BẢNG XẾP HẠNG CHUNG CUỘC · ${seg.data.entrants} NGƯỜI`, rows: seg.data.rows };
  return { top: name, big: "CẢM ƠN!", mid: "Hẹn gặp lại ở giải tháng sau" };
}

interface Walker { rig: AvatarRig; path: V3[]; len: number; seat: string }

export function HallStage({ palette, state, height = 520 }: {
  palette: Palette;
  state: React.RefObject<StageState>;
  height?: number;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    let stop = false;
    let raf = 0;
    let cleanup = () => {};
    (async () => {
      let T: Three, B: typeof import("@/components/avatar/buildAvatar"), H: typeof import("./buildHall");
      try {
        [T, B, H] = await Promise.all([import("three"), import("@/components/avatar/buildAvatar"), import("./buildHall")]);
      } catch {
        setFailed(true);
        return;
      }
      if (stop) return;
      let renderer: InstanceType<Three["WebGLRenderer"]>;
      try {
        renderer = new T.WebGLRenderer({ antialias: true });
      } catch {
        setFailed(true);
        return;
      }
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio));
      renderer.setSize(el.clientWidth, height);
      const canvas = renderer.domElement;
      canvas.style.display = "block";
      canvas.style.width = "100%";
      canvas.style.touchAction = "none";
      canvas.style.cursor = "grab";
      el.appendChild(canvas);

      const scene = new T.Scene();
      scene.background = new T.Color(palette.from);
      scene.fog = new T.Fog(new T.Color(palette.from), 26, 48);
      const cam = new T.PerspectiveCamera(48, el.clientWidth / height, 0.1, 80);
      const hall: HallScene = H.buildHall(palette);
      scene.add(hall.group);
      const confetti: Confetti = H.makeConfetti(palette);
      scene.add(confetti.points);

      const host = B.buildAvatar(HOST_AVATAR, "Người dẫn");
      host.group.position.copy(H.HOST_POS);
      host.group.rotation.y = 0.45;
      scene.add(host.group);

      // Khán giả: mỗi mã ghế một nhân vật, dựng lại khi danh sách đổi
      const audience = new Map<string, { rig: AvatarRig; key: string }>();
      // Người thắng: dựng khi đoạn của họ có nội dung
      const winners = new Map<string, Walker>();
      let cueSeg = -1;
      let burstSeg = -1;
      let ledKey = "";

      function avatarKey(s: HallSeat) {
        return `${s.nickname}|${JSON.stringify(s.avatar)}`;
      }

      function syncAudience(seats: HallSeat[], hidden: Set<string>) {
        const want = new Set(seats.map((s) => s.id));
        for (const [id, a] of audience) {
          if (!want.has(id)) {
            scene.remove(a.rig.group);
            a.rig.dispose();
            audience.delete(id);
          }
        }
        seats.forEach((s, i) => {
          let a = audience.get(s.id);
          const key = avatarKey(s);
          if (!a || a.key !== key) {
            if (a) {
              scene.remove(a.rig.group);
              a.rig.dispose();
            }
            const rig = B.buildAvatar(s.avatar ?? defaultAvatar(s.nickname), s.you ? `${s.nickname} (bạn)` : s.nickname, { win: s.you });
            rig.group.scale.setScalar(AUD_SCALE);
            rig.group.rotation.y = Math.PI;
            scene.add(rig.group);
            a = { rig, key };
            audience.set(s.id, a);
          }
          const p = hall.seats[i] ?? hall.seats[hall.seats.length - 1];
          a.rig.group.position.set(p.x, p.y, p.z);
          a.rig.group.visible = !hidden.has(s.id);
        });
      }

      function walkerFor(seg: Extract<ShowSegment, { kind: "prize" }>, seats: HallSeat[]): Walker | null {
        const d = seg.data;
        if (!d) return null;
        let w = winners.get(d.seat);
        if (w) return w;
        const rig = B.buildAvatar(d.avatar ?? defaultAvatar(d.nickname), d.nickname, { win: true });
        scene.add(rig.group);
        const idx = seats.findIndex((s) => s.id === d.seat);
        const path: V3[] = [];
        if (idx >= 0 && hall.seats[idx]) {   // đang ngồi trong hội trường: đứng dậy đi lên bậc cầu vồng
          const s = hall.seats[idx];
          path.push(new T.Vector3(s.x, s.y, s.z), new T.Vector3(s.x, 0, 5.2), new T.Vector3(0, 0, 5.0),
            new T.Vector3(0, H.STAGE_Y, 2.5), H.CENTER.clone());
        } else {                              // vắng mặt: nhân vật đi ra từ cánh gà
          path.push(H.WING.clone(), H.CENTER.clone());
        }
        let len = 0;
        for (let i = 1; i < path.length; i++) len += path[i].distanceTo(path[i - 1]);
        w = { rig, path, len, seat: d.seat };
        winners.set(d.seat, w);
        return w;
      }

      function along(w: Walker, dist: number): { p: V3; dir: V3 | null } {
        let left = dist;
        for (let i = 1; i < w.path.length; i++) {
          const a = w.path[i - 1], b = w.path[i];
          const seg = a.distanceTo(b);
          if (left <= seg) return { p: a.clone().lerp(b, seg ? left / seg : 1), dir: b.clone().sub(a) };
          left -= seg;
        }
        return { p: w.path[w.path.length - 1].clone(), dir: null };
      }

      // Camera: vị trí theo đoạn, kéo để xoay quanh sân khấu
      let yaw = 0;
      let drag: number | null = null;
      const down = (e: PointerEvent) => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = "grabbing"; };
      const move = (e: PointerEvent) => {
        if (drag !== null) {
          yaw = Math.max(-1.1, Math.min(1.1, yaw - (e.clientX - drag) * 0.005));
          drag = e.clientX;
        }
      };
      const up = () => { drag = null; canvas.style.cursor = "grab"; };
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

      const camPos = new T.Vector3(0, 6, 19);
      const camLook = new T.Vector3(0, 2.4, -2);
      cam.position.copy(camPos);
      const pivot = new T.Vector3(0, 1.5, -1);
      const wantPos = new T.Vector3();
      const wantLook = new T.Vector3();
      const tmp = new T.Vector3();
      const clock = new T.Clock();
      let time = 0;
      setReady(true);

      const loop = () => {
        const dt = Math.min(0.05, clock.getDelta());
        time += dt;
        const st = state.current;
        const now = performance.now();
        if (st) {
          const e = st.elapsed();
          const seg = segmentAt(st.timeline, e);
          const t = seg ? e - seg.at : 0;

          // Màn LED: chỉ vẽ lại khi nội dung đổi
          const model = ledModel(seg, t, st.contestName);
          const key = JSON.stringify(model);
          if (key !== ledKey) {
            hall.drawLed(model);
            ledKey = key;
          }

          // Người thắng: đoạn đã qua đứng hàng sau sân khấu cầm cúp; đoạn hiện tại đi lên nhận cúp
          const prizes = st.timeline.filter((s): s is Extract<ShowSegment, { kind: "prize" }> => s.kind === "prize" && !!s.data && s.at <= e);
          const onStage = new Set<string>();
          const past = prizes.filter((s) => seg && s.i < seg.i);
          past.forEach((s, j) => {
            const w = walkerFor(s, st.seats);
            if (!w) return;
            onStage.add(w.seat);
            const n = past.length;
            const x = n === 1 ? 0 : -3.4 + (6.8 * j) / (n - 1);
            w.rig.group.position.set(x, H.STAGE_Y, -3.9 + Math.abs(x) * 0.12);
            w.rig.group.rotation.y = 0;
            w.rig.group.scale.setScalar(0.85);
            B.applyPose(w.rig, "cup", 9 + j);
          });
          let spot: V3 = H.CENTER.clone();
          let arrived = -1;
          if (seg && seg.kind === "prize" && seg.data) {
            const w = walkerFor(seg, st.seats)!;
            onStage.add(w.seat);
            w.rig.group.scale.setScalar(1);
            const walkT = Math.max(0, t - WALK_START);
            const need = reduce ? 0 : w.len / SPEED;
            if (t < WALK_START) {
              w.rig.group.visible = false;
              onStage.delete(w.seat);
            } else {
              w.rig.group.visible = true;
              const { p, dir } = along(w, reduce ? w.len : walkT * SPEED);
              w.rig.group.position.copy(p);
              if (dir && walkT < need) {
                w.rig.group.rotation.y = Math.atan2(dir.x, dir.z);
                B.applyPose(w.rig, "idle", 0);
                w.rig.arms[0].rotation.x = Math.sin(walkT * 9) * 0.6;
                w.rig.arms[1].rotation.x = -Math.sin(walkT * 9) * 0.6;
                w.rig.group.position.y += Math.abs(Math.sin(walkT * 9)) * 0.06;
              } else {
                arrived = walkT - need;
                w.rig.group.rotation.y = 0;
                B.applyPose(w.rig, arrived < 3 ? "wave" : "cup", arrived < 3 ? arrived : arrived - 3);
              }
              spot = w.rig.group.position.clone();
            }
            if (arrived >= 0 && cueSeg !== seg.i) {
              cueSeg = seg.i;
              st.onCue(seg.data.top);
            }
            if (arrived >= 3 && burstSeg !== seg.i && !reduce) {
              burstSeg = seg.i;
              confetti.burst(seg.data.top);
            }
          }
          for (const [id, w] of winners) {
            if (!onStage.has(id)) w.rig.group.visible = false;
            else if (!(seg && seg.kind === "prize" && seg.data?.seat === id && t < WALK_START)) w.rig.group.visible = true;
          }

          // Khán giả: người thắng đang trên sân khấu thì ghế trống
          syncAudience(st.seats, onStage);
          const cheer = arrived >= 0 && arrived < 6;
          st.seats.forEach((s, i) => {
            const a = audience.get(s.id);
            if (!a) return;
            const since = s.you && now - st.myClapAt < CLAP_S * 1000 ? (now - st.myClapAt) / 1000
              : s.clap_ms != null ? (now - st.seatsAt + s.clap_ms) / 1000 : 99;
            B.applyPose(a.rig, cheer || since < CLAP_S ? "clap" : "idle", cheer ? arrived + i * 0.07 : since);
            if (!reduce) a.rig.group.position.y = (hall.seats[i]?.y ?? 0) + Math.abs(Math.sin(time * 1.6 + i)) * 0.03;
          });

          // Người dẫn
          const hostWave = (seg?.kind === "intro" && t < 8) || (seg?.kind === "prize" && t < WALK_START) || seg?.kind === "mingle";
          B.applyPose(host, hostWave ? "wave" : "idle", t);

          // Đèn rọi theo người thắng, đèn viền màn LED chạy
          hall.follow.target.position.lerp(spot, reduce ? 1 : 1 - Math.exp(-dt * 4));
          H.aimCone(hall.followCone, hall.follow.position, hall.follow.target.position);
          hall.followCone.visible = !!(seg && seg.kind === "prize" && t >= WALK_START);
          const step = reduce ? -1 : Math.floor(time * 8);
          hall.bulbs.forEach((b, i) => { b.material = step < 0 || (i + step) % 4 === 0 ? hall.bulbOn : hall.bulbOff; });

          // Camera theo đoạn
          if (reduce || !seg || seg.kind === "intro" || seg.kind === "mingle") {
            wantPos.set(0, 6, 19);
            wantLook.set(0, 2.6, -2);
          } else if (seg.kind === "prize") {
            if (t < WALK_START) { wantPos.set(0, 5, 12); wantLook.copy(H.LED_POS).setY(3.8); }
            else if (arrived < 0) { wantPos.set(7, 4.5, 11); wantLook.copy(spot).setY(spot.y + 1); }
            else { wantPos.set(0, 2.9, 6.2); wantLook.set(0, 2.0, -1.6); }
          } else {
            wantPos.set(0, 4.6, 7.5);
            wantLook.copy(H.LED_POS);
          }
          tmp.copy(wantPos).sub(pivot).applyAxisAngle(new T.Vector3(0, 1, 0), yaw).add(pivot);
          const k = reduce ? 1 : 1 - Math.exp(-dt * 1.6);
          camPos.lerp(tmp, k);
          camLook.lerp(wantLook, k);
          cam.position.copy(camPos);
          cam.lookAt(camLook);
          confetti.update(dt);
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
        for (const a of audience.values()) a.rig.dispose();
        for (const w of winners.values()) w.rig.dispose();
        host.dispose();
        confetti.dispose();
        hall.dispose();
        renderer.dispose();
        canvas.remove();
      };
    })();
    return () => {
      stop = true;
      cleanup();
    };
  }, [palette, state, height]);

  return (
    <div
      ref={wrap}
      role="img"
      aria-label="Hội trường lễ trao giải 3D. Kéo ngang để nhìn quanh. Diễn biến được đọc ở phần chữ bên dưới."
      className="relative w-full overflow-hidden rounded-xl bg-sunken"
      style={{ height }}
    >
      {!ready && !failed && <p className="absolute inset-0 m-0 grid place-items-center text-sm text-muted">Đang dựng hội trường…</p>}
      {failed && (
        <p className="absolute inset-0 m-0 grid place-items-center px-6 text-center text-sm text-muted">
          Trình duyệt này không hiện được 3D. Diễn biến buổi lễ vẫn có ở phần chữ bên dưới.
        </p>
      )}
    </div>
  );
}
