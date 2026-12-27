// Dựng nhân vật 3D từ lựa chọn đã lưu (#86 bước 7b; dáng mới theo mockup Studio nhân vật 27/12/2026): khối cơ bản của
// three.js, đầu to, tóc từng lọn, trang phục có ve áo, nút, dây mũ. Dùng chung cho Studio, trang lễ và hội trường (7d).
// Module này nhập three trực tiếp: chỉ nạp bằng `import()` trong component client để không vào bundle của trang khác.
import * as THREE from "three";
import { AVATAR_PALETTE, type Avatar } from "@/lib/avatar";
import { MEDAL_STYLE } from "@/lib/ceremony";
import type { MedalKind } from "@/lib/types";
import { addAoDai } from "./aoDai";

export type Pose = "idle" | "wave" | "clap" | "cup";

/** Kích thước dựng (cao chừng 4,2) nhân với số này ra kích thước ở hội trường (cao chừng 1,8) */
export const AVATAR_SCALE = 0.43;

export interface AvatarRig {
  group: THREE.Group;
  /** Cả thân người, không gồm bảng tên: nhún khi nâng cúp */
  body: THREE.Group;
  /** Hai tay khép thêm bao nhiêu radian để hai bàn tay chạm nhau (Áo Dài Trao Giải vai rộng hơn) */
  reach: number;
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
    band.rotation.z = -s * 0.45;   // hai dải chụm ở mặt huy chương, xòe lên cổ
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

type P3 = [number, number, number];

const GOLD = "#efb642", BLACK = "#101321", WHITE = "#f6f7f3", TEAL = "#14beac";

export function buildAvatar(a: Avatar, name?: string, { win, gown = false, low = false }: {
  win?: boolean;
  /** Mặc Áo Dài Trao Giải: thay trang phục, khăn đóng thay mũ và nơ */
  gown?: boolean;
  /** Ít mặt lưới hơn: hàng ghế khán giả, đứng xa và nhiều người */
  low?: boolean;
} = {}): AvatarRig {
  const g = new THREE.Group();
  const skin = AVATAR_PALETTE.skin[a.skin] ?? AVATAR_PALETTE.skin[0];
  const hair = AVATAR_PALETTE.hair[a.hair] ?? AVATAR_PALETTE.hair[0];
  const cloth = AVATAR_PALETTE.cloth[a.cloth] ?? AVATAR_PALETTE.cloth[0];
  const dark = `#${new THREE.Color(cloth).multiplyScalar(0.42).getHexString()}`;

  // Cùng màu, cùng độ kim loại thì dùng chung một vật liệu
  const mats = new Map<string, THREE.Material>();
  const mat = (color: string, metal: number) => {
    const k = `${color}|${metal}`;
    let m = mats.get(k);
    if (!m) mats.set(k, m = std(color, { roughness: metal ? 0.31 : 0.57, metalness: metal, side: THREE.DoubleSide }));
    return m;
  };
  const seg = (n: number) => (low ? Math.max(8, Math.round(n / 2.6)) : n);
  const group = (parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const o = new THREE.Group();
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  };
  const mesh = (p: THREE.Object3D, geo: THREE.BufferGeometry, c: string, x: number, y: number, z: number, metal = 0) => {
    const o = new THREE.Mesh(geo, mat(c, metal));
    o.position.set(x, y, z);
    p.add(o);
    return o;
  };
  const orb = (p: THREE.Object3D, c: string, x: number, y: number, z: number, rx: number, ry = rx, rz = rx, metal = 0) => {
    const o = mesh(p, new THREE.SphereGeometry(1, seg(32), seg(24)), c, x, y, z, metal);
    o.scale.set(rx, ry, rz);
    return o;
  };
  const cyl = (p: THREE.Object3D, c: string, x: number, y: number, z: number, top: number, bottom: number, h: number, metal = 0) =>
    mesh(p, new THREE.CylinderGeometry(top, bottom, h, seg(48)), c, x, y, z, metal);
  const ring = (p: THREE.Object3D, c: string, x: number, y: number, z: number, r: number, tube: number, metal = 0) =>
    mesh(p, new THREE.TorusGeometry(r, tube, low ? 6 : 10, seg(56)), c, x, y, z, metal);
  const line = (p: THREE.Object3D, c: string, pts: P3[], w: number) =>
    mesh(p, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((v) => new THREE.Vector3(...v))), seg(20), w, low ? 5 : 9, false), c, 0, 0, 0);
  const tri = (p: THREE.Object3D, c: string, ...pts: [P3, P3, P3]) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pts.flat(), 3));
    geo.computeVertexNormals();
    return mesh(p, geo, c, 0, 0, 0);
  };

  const body = group(g);
  body.scale.setScalar(AVATAR_SCALE);
  const sides = [-1, 1];
  const vest = a.outfit === "vest";

  // Chân, thân, trang phục
  if (!gown) {
    for (const s of sides) {
      const leg = group(body, s * 0.255);
      leg.rotation.z = s * 0.055;
      cyl(leg, BLACK, 0, 0.53, 0, 0.213, 0.185, 0.67);
      orb(leg, "#111827", 0, 0.204, 0.068, 0.23, 0.175, 0.32, 0.14);
      orb(leg, "#10141c", 0, 0.102, 0.067, 0.237, 0.075, 0.33);
      line(leg, "#4a5362", [[-0.109, 0.28, 0.283], [0, 0.306, 0.291], [0.109, 0.28, 0.283]], 0.015);
    }
    const profile = [[0, 0.71], [0.37, 0.72], [0.5, 0.76], [0.568, 0.88], [0.555, 1.15], [0.52, 1.57], [0.47, 1.74], [0.31, 1.84], [0, 1.86]];
    mesh(body, new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), seg(56)), cloth, 0, 0, 0).scale.z = 0.78;
    cyl(body, skin, 0, 1.91, 0, 0.24, 0.22, 0.36);
    if (vest) {
      tri(body, WHITE, [-0.33, 1.84, 0.3], [0, 1.12, 0.462], [0.33, 1.84, 0.3]);
      for (const s of sides) {
        tri(body, dark, [s * 0.29, 1.86, 0.33], [s * 0.427, 1.55, 0.336], [0, 1.075, 0.476]);
        tri(body, dark, [s * 0.34, 1.66, 0.34], [s * 0.382, 1.42, 0.37], [0, 1.075, 0.476]);
        tri(body, WHITE, [s * 0.245, 1.85, 0.36], [s * 0.137, 1.613, 0.44], [0, 1.78, 0.448]);
      }
      orb(body, TEAL, 0, 1.694, 0.439, 0.072, 0.08, 0.04);
      tri(body, TEAL, [-0.054, 1.655, 0.455], [0, 1.263, 0.476], [0.054, 1.655, 0.455]);
      for (const y of [0.88, 1.065]) orb(body, GOLD, 0, y, 0.447, 0.035, 0.035, 0.024, 0.42);
      line(body, dark, [[0.21, 1.32, 0.42], [0.37, 1.34, 0.346]], 0.023);
      tri(body, WHITE, [0.23, 1.34, 0.413], [0.3, 1.431, 0.396], [0.35, 1.36, 0.35]);
    } else if (a.outfit === "aodai") {
      cyl(body, cloth, 0, 0.796, 0, 0.54, 0.65, 0.66).scale.z = 0.77;
      line(body, GOLD, [[0, 1.8, 0.375], [0.36, 1.55, 0.34], [0.46, 1.2, 0.27], [0.58, 0.476, 0.224]], 0.019);
      for (const y of [0.82, 1, 1.18]) orb(body, GOLD, -0.21, y, 0.417, 0.035);
    } else if (a.outfit === "hoodie") {
      orb(body, dark, 0, 1.76, -0.165, 0.695, 0.398, 0.53);
      orb(body, dark, 0, 1, 0.397, 0.34, 0.17, 0.066);
      for (const s of sides) line(body, WHITE, [[s * 0.13, 1.76, 0.35], [s * 0.15, 1.52, 0.431], [s * 0.14, 1.34, 0.45]], 0.019);
    } else {
      ring(body, dark, 0, 1.812, 0, 0.28, 0.06).rotation.x = Math.PI / 2;
      line(body, WHITE, [[-0.18, 1.34, 0.433], [-0.05, 1.49, 0.447], [0.047, 1.403, 0.445], [0.203, 1.57, 0.396]], 0.034);
    }
  }

  // Đầu, mặt
  const head = group(body, 0, 2.95);
  orb(head, skin, 0, 0, 0, 1.015, 0.956, 0.918);
  for (const s of sides) {
    orb(head, skin, s * 0.974, -0.09, 0, 0.148, 0.22, 0.156);
    orb(head, "#db8766", s * 1.023, -0.094, 0.119, 0.068, 0.116, 0.037);
    const eye = group(head, s * 0.37, -0.065, 0.852);
    eye.rotation.y = s * 0.34;
    orb(eye, "#251713", 0, 0, 0, 0.098, 0.132, 0.047, 0.04);
    orb(eye, "#ffffff", -0.023, 0.046, 0.045, 0.028, 0.032, 0.013);
    orb(eye, "#865335", 0.016, -0.072, 0.039, 0.04, 0.019, 0.008);
    line(eye, hair, [[-0.13, 0.225, -0.02], [0, 0.257, -0.005], [0.117, 0.233, -0.022]], 0.029);
    orb(head, "#ed927b", s * 0.585, -0.241, 0.709, 0.126, 0.049, 0.016).rotation.set(0.22, s * 0.58, 0);
  }
  line(head, "#733724", [[-0.146, -0.326, 0.853], [0, -0.384, 0.849], [0.146, -0.326, 0.853]], 0.023);
  orb(head, skin, 0, -0.191, 0.905, 0.078, 0.061, 0.053);

  // Tóc
  const covered = gown || a.acc === "hat" || a.acc === "crown";   // đội mũ, vương miện, khăn đóng: bỏ búi và ngọn tóc dựng
  orb(head, hair, 0, 0.35, -0.17, 1.062, 0.808, 0.877);
  orb(head, hair, 0, 0.015, -0.38, 0.995, 0.903, 0.68);
  for (const s of sides) orb(head, hair, s * 0.903, 0.261, 0.239, 0.162, 0.425, 0.245).rotation.z = s * 0.12;
  orb(head, hair, -0.31, 0.68, 0.652, 0.727, 0.312, 0.311).rotation.z = 0.354;
  orb(head, hair, 0.603, 0.6, 0.575, 0.485, 0.253, 0.312).rotation.z = -0.59;
  orb(head, hair, -0.06, 0.875, 0.377, 0.838, 0.334, 0.477).rotation.z = 0.164;
  if (a.style === "bun" && !covered) {
    orb(head, hair, 0, 1.099, -0.36, 0.478, 0.43, 0.443);
    ring(head, GOLD, 0, 1, -0.36, 0.397, 0.04).rotation.x = Math.PI / 2;
  } else if (a.style === "long") {
    orb(head, hair, 0, -0.316, -0.561, 1.048, 1.148, 0.539);
    for (const s of sides) orb(head, hair, s * 0.881, -0.39, 0.007, 0.199, 0.926, 0.283);
  } else if (a.style === "pony") {
    orb(head, hair, 0, 0.197, -1.052, 0.46, 0.76, 0.5).rotation.x = 0.56;
    orb(head, hair, 0, -0.414, -1.352, 0.35, 0.56, 0.37);
    orb(head, GOLD, 0, 0.572, -0.861, 0.357, 0.145, 0.354);
  } else if (a.style === "spiky" && !covered) {
    for (let i = -3; i <= 3; i++) cyl(head, hair, i * 0.224, 1.026 - i * i * 0.034, 0.22, 0.009, 0.257, 0.806).rotation.z = -i * 0.245 - 0.27;
  }

  // Phụ kiện; khăn đóng đã che đầu thì không đội thêm mũ, vương miện, nơ
  if (a.acc === "glasses") {
    for (const s of sides) {
      const f = group(head, s * 0.386, -0.058, 0.914);
      f.rotation.y = s * 0.28;
      ring(f, "#18232d", 0, 0, 0, 0.296, 0.03, 0.23);
      orb(f, GOLD, s * 0.312, 0, 0, 0.043, 0.034, 0.035, 0.4);
      line(head, "#222934", [[s * 0.675, -0.051, 0.819], [s * 0.921, 0.004, 0.498], [s * 1.008, 0.056, 0.036]], 0.026);
    }
    line(head, "#18232d", [[-0.105, 0, 0.991], [0, 0.043, 1], [0.105, 0, 0.991]], 0.025);
  } else if (a.acc === "bow" && !gown) {
    const b = group(head, -0.62, 0.868, 0.891);
    b.rotation.z = 0.42;
    for (const s of sides) orb(b, a.cloth === 7 ? "#d05264" : cloth, s * 0.18, 0, 0, 0.185, 0.155, 0.108).rotation.z = s * 0.23;
    orb(b, GOLD, 0, 0, 0.075, 0.094);
  } else if (a.acc === "hat" && !gown) {
    const h = group(head, 0, 0.932);
    h.rotation.z = -0.08;
    orb(h, "#172332", 0, 0, 0, 1.24, 0.082, 1.04);
    cyl(h, "#233040", 0, 0.242, 0, 0.772, 0.96, 0.478);
    cyl(h, GOLD, 0, 0.085, 0, 0.923, 0.965, 0.104, 0.4);
  } else if (a.acc === "crown" && !gown) {
    const c = group(head, 0, 1.186, 0.338);
    c.rotation.z = -0.13;
    cyl(c, GOLD, 0, 0, 0, 0.445, 0.383, 0.225, 0.43);
    for (let i = 0; i < 8; i++) {
      const x = 0.39 * Math.sin((i * Math.PI) / 4), z = 0.39 * Math.cos((i * Math.PI) / 4);
      cyl(c, GOLD, x, 0.172, z, 0.019, 0.161, 0.325, 0.48);
      orb(c, GOLD, x, 0.34, z, 0.047);
    }
    orb(c, TEAL, 0, 0.016, 0.428, 0.08, 0.1, 0.048, 0.24);
  }

  // Tay: xoay quanh vai để vẫy, vỗ tay, nâng cúp. Áo Dài Trao Giải (aoDai.ts) dựng theo kích thước hội trường
  const robe = group(body);
  robe.scale.setScalar(1 / AVATAR_SCALE);
  const arms = sides.map((s) => {
    if (gown) return group(robe, s * 0.38, 0.78);
    const arm = group(body, s * 0.456, 1.626);
    orb(arm, cloth, 0, -0.29, 0, 0.19, 0.436, 0.2);
    cyl(arm, vest ? WHITE : dark, 0, -0.644, 0, 0.166, 0.16, 0.094);
    orb(arm, skin, 0, -0.799, 0, 0.178, 0.194, 0.18);
    orb(arm, skin, -s * 0.116, -0.775, 0.107, 0.085, 0.09, 0.091);
    return arm;
  }) as [THREE.Group, THREE.Group];
  if (gown) {
    const turban = group(head);
    turban.scale.setScalar(1 / AVATAR_SCALE);
    addAoDai(robe, arms, turban, mat(skin, 0));
  }

  const cup = group(body);
  cyl(cup, GOLD, 0, 0, 0, 0.306, 0.14, 0.391, 0.49);
  cyl(cup, GOLD, 0, -0.228, 0, 0.066, 0.084, 0.21, 0.38);
  cyl(cup, GOLD, 0, -0.35, 0, 0.169, 0.2, 0.07, 0.46);
  ring(cup, "#ffe589", 0, 0.195, 0, 0.313, 0.021).rotation.x = Math.PI / 2;
  for (const s of sides) ring(cup, GOLD, s * 0.275, 0.048, 0, 0.122, 0.027, 0.3);
  cup.visible = false;

  const medal = group(robe, 0, gown ? 0.66 : 0.58, gown ? 0.37 : 0.235);
  medal.rotation.x = gown ? -0.25 : -0.12;
  medal.scale.setScalar(gown ? 1.4 : 0.95);

  if (name) {
    const tag = nameTag(name, win);
    tag.position.y = 2.12;
    g.add(tag);
  }

  const rig: AvatarRig = {
    group: g,
    body,
    reach: gown ? 0.5 : 0,
    head,
    arms,
    cup,
    medal,
    dispose() {
      disposeTree(g);
    },
  };
  applyPose(rig, "idle", 0);
  if (a.medal_kind) wearMedal(rig, a.medal_kind);
  return rig;
}

/** Thời gian một lần diễn thử động tác (giây) */
export const POSE_S = 2.9;

/** Đặt tư thế theo thời gian `t` (giây từ lúc bắt đầu động tác); `idle` là đứng yên, tay thả. `fade` 1 -> 0 hạ dần về đứng yên. */
export function applyPose(rig: AvatarRig, pose: Pose, t: number, fade = 1): void {
  const f = Math.max(0, Math.min(1, t * 4, fade));
  const both = (x: number, z: number) => rig.arms.forEach((arm, i) => arm.rotation.set(x, 0, (i ? 1 : -1) * z));
  both(-0.1, 0.28);
  rig.head.rotation.set(0, 0, 0);
  rig.body.position.y = 0;
  rig.cup.visible = false;
  if (pose === "wave") {
    rig.arms[1].rotation.set(-0.34 * f, 0, 0.28 + f * (1.79 + 0.33 * Math.sin(t * 10)));
    rig.head.rotation.z = -0.096 * f;
  } else if (pose === "clap") {
    both(-1.61 * f, 0.28 - f * (0.46 + rig.reach + 0.206 * Math.cos(t * 13)));
  } else if (pose === "cup") {
    const lift = f * (0.85 + 0.09 * Math.sin(t * 6));
    both(-1.86 * lift, 0.28 - (0.5 + rig.reach) * lift);
    rig.cup.visible = f > 0.4;
    rig.cup.position.set(0, 1.005 + lift * 0.93, 0.872);
    rig.body.position.y = Math.max(0, Math.sin(t * 6)) * f * 0.14 * AVATAR_SCALE;
    rig.head.rotation.x = -0.13 * f;
  }
}
