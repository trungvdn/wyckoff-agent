// Dựng nhân vật 3D từ lựa chọn đã lưu (#86 bước 7b): khối cơ bản của three.js, phong cách hoạt hình tươi sáng (đầu to,
// mắt có tròng và đốm sáng, má hồng, miệng cười). Dùng chung cho trang tạo nhân vật và hội trường lễ trao giải (7d).
// Module này nhập three trực tiếp: chỉ nạp bằng `import()` trong component client để không vào bundle của trang khác.
import * as THREE from "three";
import { AVATAR_PALETTE, type Avatar } from "@/lib/avatar";
import { MEDAL_STYLE } from "@/lib/ceremony";
import type { MedalKind } from "@/lib/types";
import { addAoDai } from "./aoDai";

export type Pose = "idle" | "wave" | "clap" | "cup";

export interface AvatarRig {
  group: THREE.Group;
  head: THREE.Group;
  arms: [THREE.Group, THREE.Group];
  cup: THREE.Group;
  /** Chỗ đeo huy chương trên ngực; `wearMedal` thay nội dung */
  medal: THREE.Group;
  dispose: () => void;
}

const std = (color: THREE.ColorRepresentation, o: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...o });

/** Bảng tên trên đầu: biệt danh trên nền tối bo góc; `win` là nền vàng cho người thắng. */
export function nameTag(text: string, win = false): THREE.Sprite {
  const c = document.createElement("canvas");
  c.width = 320;
  c.height = 72;
  const g = c.getContext("2d")!;
  g.fillStyle = win ? "rgba(255,196,61,0.95)" : "rgba(20,12,40,0.8)";
  g.beginPath();
  g.roundRect(4, 4, 312, 64, 16);
  g.fill();
  g.fillStyle = win ? "#4a2a00" : "#ffffff";
  g.font = "bold 30px 'IBM Plex Sans', sans-serif";
  g.textAlign = "center";
  g.fillText(text.length > 18 ? `${text.slice(0, 17)}…` : text, 160, 47);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  s.scale.set(1.3, 0.3, 1);
  s.renderOrder = 9;
  return s;
}

/** Huy chương: dải đeo hình chữ V và mặt tròn có ngôi sao; `cup` là huy chương vàng lớn hơn (người đứng đầu còn cầm cúp). */
export function buildMedal(kind: MedalKind): THREE.Group {
  const st = MEDAL_STYLE[kind];
  const g = new THREE.Group();
  const ribbon = std(st.ribbon, { roughness: 0.7 });
  for (const s of [-1, 1]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.3, 0.015), ribbon);
    band.position.set(s * 0.07, 0.14, 0);
    band.rotation.z = s * 0.45;
    g.add(band);
  }
  const metal = std(st.metal, { metalness: 0.55, roughness: 0.3, emissive: st.metal, emissiveIntensity: 0.12 });
  const r = kind === "cup" ? 0.11 : 0.09;
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.025, 24), metal);
  disc.rotation.x = Math.PI / 2;
  g.add(disc);
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? r * 0.28 : r * 0.62;
    if (i) star.lineTo(Math.cos(a) * rr, -Math.sin(a) * rr);
    else star.moveTo(Math.cos(a) * rr, -Math.sin(a) * rr);
  }
  const face = new THREE.Mesh(new THREE.ShapeGeometry(star), std(0xffffff, { metalness: 0.3, roughness: 0.4, emissive: st.metal, emissiveIntensity: 0.3 }));
  face.position.z = 0.014;
  g.add(face);
  return g;
}

function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    if (o instanceof THREE.Mesh || o instanceof THREE.Sprite) {
      o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        (m as THREE.SpriteMaterial).map?.dispose();
        m.dispose();
      }
    }
  });
}

/** Đeo (hoặc tháo khi `kind` null) huy chương lên nhân vật */
export function wearMedal(rig: AvatarRig, kind: MedalKind | null | undefined): void {
  for (const c of [...rig.medal.children]) {
    rig.medal.remove(c);
    disposeTree(c);
  }
  if (kind) rig.medal.add(buildMedal(kind));
}

export function buildTrophy(): THREE.Group {
  return trophy();
}

function trophy(): THREE.Group {
  const g = new THREE.Group();
  const m = std(0xffc43d, { metalness: 0.4, roughness: 0.3, emissive: 0xffc43d, emissiveIntensity: 0.15 });
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.07, 0.24, 20), m);
  bowl.position.y = 0.2;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 8), m);
  stem.position.y = 0.04;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.05, 16), m);
  g.add(bowl, stem, base);
  return g;
}

export function buildAvatar(a: Avatar, name?: string, { win, gown = false }: { win?: boolean; /** Mặc Áo Dài Trao Giải: thay trang phục, khăn đóng thay mũ và nơ */ gown?: boolean } = {}): AvatarRig {
  const g = new THREE.Group();
  const skin = std(AVATAR_PALETTE.skin[a.skin] ?? AVATAR_PALETTE.skin[0], { roughness: 0.6 });
  const hair = std(AVATAR_PALETTE.hair[a.hair] ?? AVATAR_PALETTE.hair[0], { roughness: 0.45 });
  const cloth = std(AVATAR_PALETTE.cloth[a.cloth] ?? AVATAR_PALETTE.cloth[0]);
  const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };

  // Thân, chân, trang phục
  if (!gown) {
    const torso = add(g, new THREE.SphereGeometry(0.5, 28, 20), cloth, 0, 0.52, 0);
    torso.scale.set(0.82, a.outfit === "aodai" ? 1.15 : 0.95, 0.72);
    const legMat = std(0x3a2a40);
    for (const s of [-1, 1]) add(g, new THREE.CapsuleGeometry(0.11, 0.2, 6, 10), legMat, s * 0.16, 0.1, 0);
    if (a.outfit === "aodai") {
      add(g, new THREE.ConeGeometry(0.5, 0.62, 28), cloth, 0, 0.26, 0);
      add(g, new THREE.CylinderGeometry(0.13, 0.15, 0.1, 16), cloth, 0, 0.98, 0);
    } else if (a.outfit === "vest") {
      const shirt = add(g, new THREE.SphereGeometry(0.2, 12, 10), std(0xffffff), 0, 0.64, 0.29);
      shirt.scale.set(0.8, 1.3, 0.5);
      add(g, new THREE.BoxGeometry(0.07, 0.28, 0.05), std(0xd32f2f), 0, 0.6, 0.37);
    } else if (a.outfit === "hoodie") {
      const hood = add(g, new THREE.TorusGeometry(0.3, 0.08, 10, 24), cloth, 0, 0.95, 0);
      hood.rotation.x = Math.PI / 2;
      add(g, new THREE.BoxGeometry(0.4, 0.14, 0.05), std(AVATAR_PALETTE.cloth[a.cloth] ?? 0x888888, { roughness: 0.85 }), 0, 0.38, 0.36);
    }
  }

  // Đầu, mặt
  const head = new THREE.Group();
  head.position.y = 1.25;
  g.add(head);
  add(head, new THREE.SphereGeometry(0.5, 36, 28), skin).scale.set(1, 0.95, 0.95);
  const white = std(0xffffff, { roughness: 0.2 });
  const pupil = std(0x2b1a10, { roughness: 0.2 });
  const shine = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const cheek = std(0xff8a9a);
  for (const s of [-1, 1]) {
    add(head, new THREE.SphereGeometry(0.1, 12, 10), skin, s * 0.49, 0, 0);
    add(head, new THREE.SphereGeometry(0.12, 18, 14), white, s * 0.17, 0.04, 0.4).scale.set(0.85, 1.1, 0.6);
    add(head, new THREE.SphereGeometry(0.075, 16, 12), pupil, s * 0.17, 0.06, 0.47);
    add(head, new THREE.SphereGeometry(0.022, 8, 6), shine, s * 0.17 + 0.025, 0.1, 0.53);
    add(head, new THREE.BoxGeometry(0.13, 0.025, 0.02), hair, s * 0.17, 0.2, 0.46).rotation.z = s * -0.15;
    add(head, new THREE.SphereGeometry(0.07, 10, 8), cheek, s * 0.28, -0.12, 0.38).scale.set(1, 0.6, 0.4);
  }
  add(head, new THREE.TorusGeometry(0.08, 0.018, 6, 16, Math.PI), std(0x7a2e2e), 0, -0.15, 0.45).rotation.z = Math.PI;

  // Tóc
  const cap = add(head, new THREE.SphereGeometry(0.53, 36, 28, 0, Math.PI * 2, 0, Math.PI * 0.5), hair, 0, 0.03, 0);
  cap.rotation.x = -0.35;
  if (a.style === "bun" && !gown) add(head, new THREE.SphereGeometry(0.2, 16, 12), hair, 0, 0.5, -0.18);
  if (a.style === "long") add(head, new THREE.SphereGeometry(0.48, 20, 14), hair, 0, -0.25, -0.25).scale.set(1, 1.1, 0.55);
  if (a.style === "pony") add(head, new THREE.ConeGeometry(0.14, 0.55, 14), hair, 0, 0, -0.55).rotation.x = -2.6;
  if (a.style === "spiky" && !gown) {
    for (let i = 0; i < 6; i++) {
      const ang = -0.9 + i * 0.36;
      add(head, new THREE.ConeGeometry(0.09, 0.26, 8), hair, Math.sin(ang) * 0.3, 0.48, Math.cos(ang) * 0.1 - 0.05).rotation.z = -ang * 0.6;
    }
  }

  // Phụ kiện
  if (a.acc === "glasses") {
    const frame = std(0x222222);
    for (const s of [-1, 1]) add(head, new THREE.TorusGeometry(0.13, 0.02, 6, 18), frame, s * 0.17, 0.05, 0.5);
  } else if (gown) {
    // khăn đóng đã che đầu: không đội thêm mũ, vương miện, nơ
  } else if (a.acc === "bow") {
    const bow = std(0xff4f8b);
    for (const s of [-1, 1]) add(head, new THREE.ConeGeometry(0.1, 0.18, 10), bow, 0.3 + s * 0.09, 0.4, 0.15).rotation.z = (s * Math.PI) / 2;
  } else if (a.acc === "hat") {
    const felt = std(0x3b2a50);
    add(head, new THREE.CylinderGeometry(0.62, 0.62, 0.04, 32), felt, 0, 0.38, 0);
    add(head, new THREE.CylinderGeometry(0.34, 0.38, 0.32, 28), felt, 0, 0.55, 0);
    add(head, new THREE.CylinderGeometry(0.385, 0.385, 0.07, 28), std(0xffc43d), 0, 0.43, 0);
  } else if (a.acc === "crown") {
    const gold = std(0xffc43d, { metalness: 0.4, roughness: 0.3, emissive: 0xffc43d, emissiveIntensity: 0.15 });
    add(head, new THREE.CylinderGeometry(0.2, 0.22, 0.12, 10, 1, true), gold, 0, 0.56, 0);
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      add(head, new THREE.ConeGeometry(0.04, 0.1, 6), gold, Math.cos(ang) * 0.2, 0.66, Math.sin(ang) * 0.2);
    }
  }

  // Tay: xoay quanh vai để vẫy, vỗ tay, nâng cúp
  const arms = [-1, 1].map((s) => {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.38, 0.78, 0);
    if (!gown) {
      add(pivot, new THREE.CylinderGeometry(0.07, 0.07, 0.32, 10), cloth, 0, -0.16, 0);
      add(pivot, new THREE.SphereGeometry(0.11, 12, 10), skin, 0, -0.34, 0);
    }
    pivot.rotation.z = s * 0.35;
    g.add(pivot);
    return pivot;
  }) as [THREE.Group, THREE.Group];

  if (gown) addAoDai(g, arms, head, skin);

  const cup = trophy();
  cup.visible = false;
  g.add(cup);

  const medal = new THREE.Group();
  medal.position.set(0, 0.66, 0.37);
  medal.rotation.x = -0.25;
  medal.scale.setScalar(1.4);
  g.add(medal);

  if (name) {
    const tag = nameTag(name, win);
    tag.position.y = 2.05;
    g.add(tag);
  }

  const rig: AvatarRig = {
    group: g,
    head,
    arms,
    cup,
    medal,
    dispose() {
      disposeTree(g);
    },
  };
  if (a.medal_kind) wearMedal(rig, a.medal_kind);
  return rig;
}

/** Đặt tư thế theo thời gian `t` (giây từ lúc bắt đầu động tác); `idle` là đứng yên, tay thả. */
export function applyPose(rig: AvatarRig, pose: Pose, t: number): void {
  const [L, R] = rig.arms;
  L.rotation.set(0, 0, -0.35);
  R.rotation.set(0, 0, 0.35);
  rig.cup.visible = false;
  if (pose === "wave") {
    R.rotation.z = 2.5 + Math.sin(t * 10) * 0.35;
  } else if (pose === "clap") {
    const c = Math.abs(Math.sin(t * 14));
    L.rotation.set(-1.3, 0, -0.2 - c * 0.4);
    R.rotation.set(-1.3, 0, 0.2 + c * 0.4);
  } else if (pose === "cup") {
    const up = Math.min(1, t * 2);
    L.rotation.z = -0.35 - up * 2.4;
    R.rotation.z = 0.35 + up * 2.4;
    rig.cup.visible = true;
    rig.cup.position.set(0, 0.78 + up * 0.95, 0.05);
  }
}
