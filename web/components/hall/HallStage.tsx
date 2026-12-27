"use client";

// Cảnh 3D của hội trường lễ trao giải (#86 bước 7d, docs/contests.md#hội-trường). Đọc trạng thái qua `state` (ref do
// CeremonyHall cập nhật) ở mỗi khung hình: đồng hồ kịch bản, các đoạn, người đang ngồi, lần vỗ tay và icon cảm xúc của
// mình. Mỗi giải: công bố (không nhạc), người thắng đi lên, người trao giải mang huy chương (Hạng 1 thêm cúp) ra đeo cho
// người thắng; 3 hạng đầu có phần phát biểu, lời hiện trên màn LED. three.js nạp bằng import() khi component hiện. Người
// dùng chọn giảm chuyển động: camera đứng yên, không pháo giấy, người thắng và huy chương hiện ngay ở giữa sân khấu.
import { useEffect, useRef, useState } from "react";
import { defaultAvatar, type Avatar } from "@/lib/avatar";
import { REACTION_ICONS } from "@/lib/ceremony";
import type { CeremonyReaction, HallSeat, MedalKind, ShowSegment } from "@/lib/types";
import type { AvatarRig } from "@/components/avatar/buildAvatar";
import type { Confetti, HallScene, LedModel, Palette } from "./buildHall";
import { fmtPct2 } from "@/lib/format";

type Three = typeof import("three");
type V3 = InstanceType<Three["Vector3"]>;
type Obj = InstanceType<Three["Object3D"]>;
type Sprite = InstanceType<Three["Sprite"]>;

export interface StageState {
  /** Giây kịch bản hiện tại */
  elapsed: () => number;
  timeline: ShowSegment[];
  seats: HallSeat[];
  /** performance.now() lúc nhận `seats` (để tính vỗ tay, icon còn hiện bao lâu) */
  seatsAt: number;
  /** performance.now() lần mình bấm Vỗ tay gần nhất */
  myClapAt: number;
  /** Icon mình vừa gửi: hiện ngay, không chờ server */
  myReaction: { kind: CeremonyReaction; at: number } | null;
  /** Ghi đè tên ở màn LED đoạn mở màn */
  contestName: string;
  /** Gọi khi người thắng nhận huy chương (vỗ tay lớn), một lần mỗi đoạn */
  onCue: (big: boolean) => void;
}

type PrizeSeg = Extract<ShowSegment, { kind: "prize" }>;
type SpeechSeg = Extract<ShowSegment, { kind: "speech" }>;
type GroupSeg = Extract<ShowSegment, { kind: "group" }>;
interface Person { seat: string; nickname: string; avatar: Avatar | null; medal: MedalKind; cup: boolean }

const HOST_AVATAR: Avatar = { skin: 1, hair: 0, cloth: 7, style: "short", outfit: "vest", acc: "none" };
const PRESENTER_AVATAR: Avatar = { skin: 0, hair: 3, cloth: 2, style: "bun", outfit: "aodai", acc: "none" };
const AUD_SCALE = 0.55;
const REVEAL_S = 3;        // giây trong đoạn giải: màn LED hiện tên người thắng
const SPEED = 2.4;         // đơn vị mỗi giây
const MAX_WALK_S = 6;      // đường dài thì đi nhanh hơn để kịp 20 giây
const PRESENTER_S = 3;     // người trao giải đi từ cánh gà ra
const HANDOVER_S = 1.4;    // huy chương chuyển từ tay người trao sang ngực người thắng
const CLAP_S = 2.5;
const REACT_S = 3;
const ICONS = new Map(REACTION_ICONS.map((r) => [r.id, r.icon]));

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
    if (t < REVEAL_S) return { top: seg.data.label, big: ".".repeat(1 + (Math.floor(t * 2) % 3)) };
    return { top: seg.data.label, big: seg.data.nickname, mid: seg.data.roi_pct == null ? undefined : `ROI ${fmtPct2(seg.data.roi_pct)}`, small: seg.data.prize };
  }
  if (seg.kind === "speech") {
    return seg.data.text
      ? { top: `${seg.data.label} · Cảm nhận`, big: seg.data.nickname, quote: seg.data.text }
      : { top: `${seg.data.label} · Cảm nhận`, big: seg.data.nickname, mid: "Gửi lời cảm ơn tới mọi người đã cổ vũ" };
  }
  if (seg.kind === "group") return { top: `VINH DANH · ${seg.data.rows.length} GIẢI`, list: seg.data.rows.map((r) => ({ label: r.label, name: r.nickname })) };
  if (seg.kind === "board") return { top: `BẢNG XẾP HẠNG CHUNG CUỘC · ${seg.data.entrants} NGƯỜI`, rows: seg.data.rows };
  return { top: name, big: "CẢM ƠN!", mid: "Hẹn gặp lại ở giải tháng sau" };
}

/** Người đã nhận giải trước giây `e` (theo thứ tự trao): đứng hàng sau sân khấu, đeo huy chương */
function awarded(timeline: ShowSegment[], e: number, before: number): Person[] {
  const out: Person[] = [];
  for (const s of timeline) {
    if (s.at > e || s.i >= before || !s.data) continue;
    if (s.kind === "prize") out.push({ seat: s.data.seat, nickname: s.data.nickname, avatar: s.data.avatar, medal: s.data.medal, cup: s.data.top });
    if (s.kind === "group") for (const r of s.data.rows) out.push({ seat: r.seat, nickname: r.nickname, avatar: r.avatar, medal: r.medal, cup: false });
  }
  return out;
}

interface Walker { rig: AvatarRig; path: V3[]; len: number; seat: string; medal: MedalKind | null }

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

      // Người trao giải: từ cánh gà ra đứng cạnh người thắng, cầm huy chương (cúp cho Hạng 1)
      const presenter = B.buildAvatar(PRESENTER_AVATAR, "Người trao giải");
      presenter.group.visible = false;
      scene.add(presenter.group);
      const PRESENT_POS = H.CENTER.clone().add(new T.Vector3(1.35, 0, 0.35));
      const items = new Map<number, Obj>();   // huy chương, cúp của từng đoạn giải

      // Khán giả: mỗi mã ghế một nhân vật, dựng lại khi danh sách đổi
      const audience = new Map<string, { rig: AvatarRig; key: string }>();
      // Người thắng: dựng khi đoạn của họ có nội dung, dùng lại cho phần phát biểu và hàng sau sân khấu
      const winners = new Map<string, Walker>();
      // Icon cảm xúc trên ghế
      const bubbles = new Map<string, { sprite: Sprite; kind: string }>();
      let cueSeg = -1;
      let burstSeg = -1;
      let ledKey = "";

      function avatarKey(s: HallSeat) {
        return `${s.nickname}|${s.gown ? 1 : 0}|${JSON.stringify(s.avatar)}`;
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
            const rig = B.buildAvatar(s.avatar ?? defaultAvatar(s.nickname), s.you ? `${s.nickname} (bạn)` : s.nickname, { win: s.you, gown: s.gown, low: true });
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

      function walkerFor(d: { seat: string; nickname: string; avatar: Avatar | null; gown?: boolean }, seats: HallSeat[]): Walker {
        let w = winners.get(d.seat);
        if (w) return w;
        const rig = B.buildAvatar(d.avatar ?? defaultAvatar(d.nickname), d.nickname, { win: true, gown: d.gown });
        scene.add(rig.group);
        const idx = seats.findIndex((s) => s.id === d.seat);
        const path: V3[] = [];
        if (idx >= 0 && hall.seats[idx]) {   // đang ngồi trong hội trường: đứng dậy đi lên bậc cầu vồng
          const s = hall.seats[idx];
          path.push(new T.Vector3(s.x, s.y, s.z), new T.Vector3(s.x, 0, 5.2), new T.Vector3(0, 0, 5.0),
            new T.Vector3(0, H.STAGE_Y, 2.5), H.CENTER.clone());
        } else {                              // vắng mặt: nhân vật đi ra từ cánh gà
          path.push(H.WING.clone().add(new T.Vector3(0, 0, 1.2)), H.CENTER.clone());
        }
        let len = 0;
        for (let i = 1; i < path.length; i++) len += path[i].distanceTo(path[i - 1]);
        w = { rig, path, len, seat: d.seat, medal: d.avatar?.medal_kind ?? null };
        winners.set(d.seat, w);
        return w;
      }

      function giveMedal(w: Walker, kind: MedalKind) {
        if (w.medal === kind) return;
        B.wearMedal(w.rig, kind);
        w.medal = kind;
      }

      function itemFor(seg: PrizeSeg): Obj {
        let it = items.get(seg.i);
        if (!it) {
          it = seg.data!.top ? B.buildTrophy() : B.buildMedal(seg.data!.medal);
          it.scale.setScalar(seg.data!.top ? 1.5 : 1.6);
          scene.add(it);
          items.set(seg.i, it);
        }
        return it;
      }

      function along(path: V3[], dist: number): { p: V3; dir: V3 | null } {
        let left = dist;
        for (let i = 1; i < path.length; i++) {
          const a = path[i - 1], b = path[i];
          const seg = a.distanceTo(b);
          if (left <= seg) return { p: a.clone().lerp(b, seg ? left / seg : 1), dir: b.clone().sub(a) };
          left -= seg;
        }
        return { p: path[path.length - 1].clone(), dir: null };
      }

      function walkPose(rig: AvatarRig, walkT: number, dir: V3) {
        rig.group.rotation.y = Math.atan2(dir.x, dir.z);
        B.applyPose(rig, "idle", 0);
        rig.arms[0].rotation.x = Math.sin(walkT * 9) * 0.6;
        rig.arms[1].rotation.x = -Math.sin(walkT * 9) * 0.6;
        rig.group.position.y += Math.abs(Math.sin(walkT * 9)) * 0.06;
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
      const UP = new T.Vector3(0, 1, 0);
      const HAND = new T.Vector3(0.42, 0.85, 0.34);
      const CHEST = new T.Vector3(0, 0.6, 0.3);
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

          const onStage = new Set<string>();
          const outro = seg?.kind === "outro";
          // Người đã nhận giải: hàng sau sân khấu (cuối lễ thì ra hàng trước vẫy tay), đeo huy chương, Hạng 1 cầm cúp
          const speechSeat = seg?.kind === "speech" && seg.data ? seg.data.seat : null;
          const past = awarded(st.timeline, e, seg?.i ?? 0).filter((p) => p.seat !== speechSeat);
          past.forEach((p, j) => {
            const w = walkerFor(p, st.seats);
            onStage.add(w.seat);
            giveMedal(w, p.medal);
            const n = past.length;
            const width = Math.min(7.6, 0.95 * (n - 1));
            const x = n === 1 ? 0 : -width / 2 + (width * j) / (n - 1);
            w.rig.group.position.set(x, H.STAGE_Y, outro ? -0.6 + Math.abs(x) * 0.1 : -3.9 + Math.abs(x) * 0.12);
            w.rig.group.rotation.y = 0;
            w.rig.group.scale.setScalar(outro ? 0.9 : 0.8);
            B.applyPose(w.rig, outro ? "wave" : p.cup ? "cup" : "idle", outro ? t + j * 0.3 : 9 + j);
          });

          let spot: V3 = H.CENTER.clone();
          let cheerFrom = -1;     // giây kể từ lúc khán giả bắt đầu cổ vũ (-1: chưa)
          let presenterOn = false;
          for (const [i, it] of items) if (!(seg?.kind === "prize" && seg.i === i)) it.visible = false;

          if (seg?.kind === "prize" && seg.data) {
            const d = seg.data;
            const A = d.announce_s;
            const w = walkerFor(d, st.seats);
            w.rig.group.scale.setScalar(1);
            const item = itemFor(seg as PrizeSeg);
            if (t < A) {
              w.rig.group.visible = false;
              item.visible = false;
            } else {
              onStage.add(w.seat);
              const walkT = t - A;
              const need = reduce ? 0 : Math.min(w.len / SPEED, MAX_WALK_S);
              const { p, dir } = along(w.path, reduce ? w.len : need ? (walkT / need) * w.len : w.len);
              w.rig.group.position.copy(p);
              const arrived = walkT - need;
              if (dir && arrived < 0) {
                walkPose(w.rig, walkT, dir);
              } else {
                w.rig.group.rotation.y = 0;
                const got = reduce || arrived >= HANDOVER_S;
                const after = arrived - HANDOVER_S;
                if (got) giveMedal(w, d.medal);
                B.applyPose(w.rig, !got ? "idle" : d.top ? "cup" : "wave", d.top ? Math.max(0, after) : Math.max(0, after) * 0.6);
                if (got && !d.top && after > 2.5) B.applyPose(w.rig, "idle", 0);
              }
              spot = w.rig.group.position.clone();

              // Người trao giải: ra trong lúc người thắng đi, trao rồi lui về cánh gà
              const pt = walkT;
              const back = Math.max(0, arrived - HANDOVER_S - 1);
              if (!reduce && back < PRESENTER_S) {
                presenterOn = true;
                const outK = Math.min(1, pt / PRESENTER_S);
                const backK = Math.min(1, back / PRESENTER_S);
                const from = back > 0 ? PRESENT_POS : H.WING;
                const to = back > 0 ? H.WING : PRESENT_POS;
                const k = back > 0 ? backK : outK;
                presenter.group.position.copy(from).lerp(to, k);
                const moving = back > 0 || outK < 1;
                if (moving) walkPose(presenter, time, to.clone().sub(from));
                else {
                  presenter.group.rotation.y = -Math.PI / 2 + 0.35;
                  B.applyPose(presenter, "idle", 0);
                }
                if (arrived < HANDOVER_S) presenter.arms[1].rotation.x = -1.1;   // tay phải đưa huy chương ra
              }

              // Huy chương: trong tay người trao, rồi bay sang ngực (cúp: lên tay) người thắng
              if (reduce || arrived >= HANDOVER_S) {
                item.visible = false;
              } else {
                item.visible = true;
                const hand = HAND.clone().applyAxisAngle(UP, presenter.group.rotation.y).add(presenter.group.position);
                const chest = (d.top ? new T.Vector3(0, 0.8, 0.4) : CHEST.clone()).add(w.rig.group.position);
                const k = arrived < 0 ? 0 : arrived / HANDOVER_S;
                item.position.copy(hand).lerp(chest, k * k * (3 - 2 * k));
                item.position.y += Math.sin(Math.PI * k) * 0.35;
                item.rotation.y = d.top ? 0 : time * 2;
              }
              if ((reduce || arrived >= HANDOVER_S) && cueSeg !== seg.i) {
                cueSeg = seg.i;
                st.onCue(d.top);
              }
              if (reduce || arrived >= HANDOVER_S) cheerFrom = reduce ? walkT : arrived - HANDOVER_S;
              if (arrived >= HANDOVER_S && burstSeg !== seg.i && !reduce) {
                burstSeg = seg.i;
                confetti.burst(d.top);
              }
            }
          } else if (seg?.kind === "speech" && seg.data) {
            const d = (seg as SpeechSeg).data!;
            const w = walkerFor(d, st.seats);
            onStage.add(w.seat);
            giveMedal(w, d.medal);
            w.rig.group.scale.setScalar(1);
            w.rig.group.position.copy(H.CENTER);
            w.rig.group.rotation.y = 0;
            B.applyPose(w.rig, t < 2.5 ? "wave" : "idle", t);
            w.rig.head.rotation.y = Math.sin(time * 0.9) * 0.18;
            w.rig.head.rotation.x = Math.sin(time * 3.1) * 0.04;
            spot = H.CENTER.clone();
          } else if (seg?.kind === "group" && seg.data) {
            const d = (seg as GroupSeg).data!;
            const A = d.announce_s;
            const n = d.rows.length;
            d.rows.forEach((r, j) => {
              const w = walkerFor(r, st.seats);
              const show = t >= A + j * 0.5;
              w.rig.group.visible = show;
              if (!show) return;
              onStage.add(w.seat);
              giveMedal(w, r.medal);
              const width = Math.min(8, 1.1 * (n - 1));
              const x = n === 1 ? 0 : -width / 2 + (width * j) / (n - 1);
              const k = reduce ? 1 : Math.min(1, (t - A - j * 0.5) / 1.2);
              w.rig.group.position.set(H.WING.x + (x - H.WING.x) * k, H.STAGE_Y, -1.0 + Math.abs(x) * 0.08);
              w.rig.group.rotation.y = 0;
              w.rig.group.scale.setScalar(0.9);
              B.applyPose(w.rig, "wave", t + j * 0.4);
            });
            if (t >= A) {
              cheerFrom = t - A;
              if (cueSeg !== seg.i) {
                cueSeg = seg.i;
                st.onCue(false);
              }
              if (burstSeg !== seg.i && !reduce) {
                burstSeg = seg.i;
                confetti.burst(false);
              }
            }
          }
          presenter.group.visible = presenterOn;
          for (const [id, w] of winners) {
            const hiddenPrize = seg?.kind === "prize" && seg.data?.seat === id && t < seg.data.announce_s;
            w.rig.group.visible = onStage.has(id) && !hiddenPrize;
          }

          // Khán giả: người thắng đang trên sân khấu thì ghế trống
          syncAudience(st.seats, onStage);
          const cheer = cheerFrom >= 0 && cheerFrom < 6;
          st.seats.forEach((s, i) => {
            const a = audience.get(s.id);
            if (!a) return;
            const since = s.you && now - st.myClapAt < CLAP_S * 1000 ? (now - st.myClapAt) / 1000
              : s.clap_ms != null ? (now - st.seatsAt + s.clap_ms) / 1000 : 99;
            B.applyPose(a.rig, cheer || since < CLAP_S ? "clap" : "idle", cheer ? cheerFrom + i * 0.07 : since);
            if (!reduce) a.rig.group.position.y = (hall.seats[i]?.y ?? 0) + Math.abs(Math.sin(time * 1.6 + i)) * 0.03;
          });

          // Icon cảm xúc: bay lên trên đầu người gửi rồi mờ dần
          const live = new Set<string>();
          st.seats.forEach((s, i) => {
            const mine = s.you && st.myReaction && now - st.myReaction.at < REACT_S * 1000 ? st.myReaction : null;
            const kind = mine?.kind ?? s.reaction;
            const age = mine ? (now - mine.at) / 1000 : s.reaction_ms != null ? (now - st.seatsAt + s.reaction_ms) / 1000 : 99;
            const icon = kind ? ICONS.get(kind) : undefined;
            if (!icon || age >= REACT_S) return;
            live.add(s.id);
            let b = bubbles.get(s.id);
            if (!b || b.kind !== kind) {
              if (b) {
                scene.remove(b.sprite);
                b.sprite.material.map?.dispose();
                b.sprite.material.dispose();
              }
              b = { sprite: H.emojiSprite(icon), kind: kind! };
              scene.add(b.sprite);
              bubbles.set(s.id, b);
            }
            const p = hall.seats[i] ?? hall.seats[hall.seats.length - 1];
            const rise = reduce ? 0.4 : age * 0.45;
            b.sprite.position.set(p.x, p.y + 1.45 + rise, p.z);
            b.sprite.material.opacity = age < REACT_S - 0.8 ? 1 : Math.max(0, (REACT_S - age) / 0.8);
          });
          for (const [id, b] of bubbles) {
            if (live.has(id)) continue;
            scene.remove(b.sprite);
            b.sprite.material.map?.dispose();
            b.sprite.material.dispose();
            bubbles.delete(id);
          }

          // Người dẫn
          const hostWave = (seg?.kind === "intro" && t < 8) || ((seg?.kind === "prize" || seg?.kind === "group") && t < (seg.data?.announce_s ?? 7))
            || (seg?.kind === "speech" && t < 3) || outro;
          B.applyPose(host, hostWave ? "wave" : "idle", t);

          // Đèn rọi theo người thắng, đèn viền màn LED chạy
          hall.follow.target.position.lerp(spot, reduce ? 1 : 1 - Math.exp(-dt * 4));
          H.aimCone(hall.followCone, hall.follow.position, hall.follow.target.position);
          hall.followCone.visible = !!(seg && ((seg.kind === "prize" && t >= (seg.data?.announce_s ?? 7)) || seg.kind === "speech"));
          const step = reduce ? -1 : Math.floor(time * 8);
          hall.bulbs.forEach((b, i) => { b.material = step < 0 || (i + step) % 4 === 0 ? hall.bulbOn : hall.bulbOff; });

          // Camera theo đoạn
          if (reduce || !seg || seg.kind === "intro" || seg.kind === "outro") {
            wantPos.set(0, 6, 19);
            wantLook.set(0, 2.6, -2);
          } else if (seg.kind === "prize") {
            const A = seg.data?.announce_s ?? 7;
            if (t < A) { wantPos.set(0, 5, 12); wantLook.copy(H.LED_POS).setY(3.8); }
            else if (cheerFrom < 0 && !presenterOn) { wantPos.set(7, 4.5, 11); wantLook.copy(spot).setY(spot.y + 1); }
            else if (cheerFrom < 0) { wantPos.set(3.2, 3.2, 7.4); wantLook.copy(spot).setX(spot.x + 0.6).setY(spot.y + 1.2); }
            else { wantPos.set(0, 2.9, 6.2); wantLook.set(0, 2.0, -1.6); }
          } else if (seg.kind === "speech") {
            wantPos.set(0.6, 3.3, 6.6);
            wantLook.set(0, 2.9, -2.4);
          } else if (seg.kind === "group") {
            if (t < (seg.data?.announce_s ?? 7)) { wantPos.set(0, 5, 12); wantLook.copy(H.LED_POS).setY(3.8); }
            else { wantPos.set(0, 4, 10); wantLook.set(0, 2.2, -1.5); }
          } else {
            wantPos.set(0, 4.6, 7.5);
            wantLook.copy(H.LED_POS);
          }
          tmp.copy(wantPos).sub(pivot).applyAxisAngle(UP, yaw).add(pivot);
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
        for (const b of bubbles.values()) {
          b.sprite.material.map?.dispose();
          b.sprite.material.dispose();
        }
        for (const it of items.values()) {
          it.traverse((o) => {
            if (o instanceof T.Mesh) {
              o.geometry.dispose();
              (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
            }
          });
        }
        host.dispose();
        presenter.dispose();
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
