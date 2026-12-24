// Áo Dài Trao Giải (món quà ở Sảnh Gieo Hạt, #103): gấm đỏ thêu vàng, thân ôm, hai tà xẻ, quần lụa trắng, khăn đóng. Thay `outfit` và mũ, nơ
// của nhân vật (buildAvatar.ts, `gown`). docs/contests.md#nhân-vật.
import * as THREE from "three";

const RED = "#B3202B", DEEP = "#8C1420", GOLD = "#F2C14E", SILK = "#FBF4E6";

/** Gấm đỏ thêu vàng: chữ thọ tròn, vân mây, gấu áo sóng nước */
const woven = new Map<boolean, THREE.CanvasTexture>();
function brocade(hem: boolean) {
  // Vẽ một lần cho mọi nhân vật trong hội trường; nhân vật rời đi có gọi dispose() thì three tự nạp lại lên GPU ở lần vẽ sau
  const ready = woven.get(hem);
  if (ready) return ready;
  const c = document.createElement("canvas"), g = c.getContext("2d")!;
  c.width = c.height = 1024;
  g.fillStyle = RED; g.fillRect(0, 0, 1024, 1024);
  g.strokeStyle = GOLD; g.fillStyle = GOLD; g.lineCap = "round";
  const tho = (x: number, y: number, r: number) => {
    g.save(); g.translate(x, y); g.lineWidth = r * 0.11;
    for (const q of [1, 0.8]) { g.beginPath(); g.arc(0, 0, r * q, 0, 7); g.stroke(); }
    g.beginPath();
    for (const y2 of [-0.42, -0.14, 0.14, 0.42]) { g.moveTo(-r * 0.4, r * y2); g.lineTo(r * 0.4, r * y2); }
    g.moveTo(0, -r * 0.6); g.lineTo(0, r * 0.6); g.moveTo(-r * 0.4, -r * 0.42); g.lineTo(-r * 0.4, -r * 0.14); g.moveTo(r * 0.4, r * 0.42); g.lineTo(r * 0.4, r * 0.14);
    g.stroke(); g.restore();
  };
  const cloud = (x: number, y: number, s: number) => {
    g.save(); g.translate(x, y); g.scale(s, s); g.lineWidth = 5; g.globalAlpha = 0.75; g.beginPath();
    g.moveTo(-60, 14); g.quadraticCurveTo(-20, 26, 10, 12); g.arc(18, -2, 15, 1.9, 6.6); g.moveTo(-14, 16); g.arc(-22, -4, 19, 1, 5.6); g.stroke(); g.restore();
  };
  if (hem) {
    tho(512, 330, 105);
    for (const [x, y] of [[230, 180], [800, 200], [250, 520], [790, 510], [512, 90]]) cloud(x, y, 1);
    for (let row = 0; row < 4; row++) for (let x = -40; x < 1100; x += 92) {
      const y = 760 + row * 62, X = x + (row % 2) * 46;
      g.fillStyle = row % 2 ? DEEP : RED; g.lineWidth = 7;
      for (const r of [50, 34, 17]) { g.beginPath(); g.arc(X, y + 42, r, Math.PI, 0); g.fill(); g.stroke(); }
    }
    g.fillStyle = GOLD; g.fillRect(0, 984, 1024, 40);
  } else {
    for (let y = 128; y < 1024; y += 256) for (let x = 128; x < 1024; x += 256) { if (((x + y) / 256) % 2 < 1) tho(x, y, 62); else cloud(x, y, 0.9); }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  woven.set(hem, t);
  return t;
}

export function addAoDai(group: THREE.Group, arms: THREE.Group[], head: THREE.Group, skin: THREE.Material): void {
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.5, side: THREE.DoubleSide, ...o });
  const put = (p: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); p.add(q); return q; };
  const cloth = std({ map: brocade(false), roughness: 0.42 }), panel = std({ map: brocade(true), roughness: 0.42 }), gold = std({ color: GOLD, metalness: 0.45, roughness: 0.3 }), silk = std({ color: SILK, roughness: 0.6 }), red = std({ color: DEEP });
  const v = (pts: number[][]) => new THREE.SplineCurve(pts.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(24);
  // Thân ôm: vai, ngực, eo
  const body = put(group, new THREE.LatheGeometry(v([[0.37, 0.44], [0.33, 0.56], [0.35, 0.7], [0.36, 0.82], [0.27, 0.95], [0.14, 1.0]]), 40), cloth);
  body.scale.z = 0.8;
  // Hai tà: trước và sau, xẻ hông để lộ quần lụa
  for (const back of [0, 1]) {
    const flap = put(group, new THREE.LatheGeometry(v([[0.6, -0.06], [0.5, 0.12], [0.41, 0.32], [0.37, 0.46]]), 30, back * Math.PI - 1.14, 2.28), panel);
    flap.scale.z = 0.86;
    for (const s of [-1, 1]) {
      const a = back * Math.PI + s * 1.14, pts = v([[0.605, -0.06], [0.505, 0.12], [0.415, 0.32], [0.375, 0.46]]).map((p) => new THREE.Vector3(Math.sin(a) * p.x, p.y, Math.cos(a) * p.x * 0.86));
      put(group, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.011, 6), gold);
    }
  }
  for (const s of [-1, 1]) {
    put(group, new THREE.CylinderGeometry(0.16, 0.2, 0.5, 20), silk, s * 0.17, 0.18, 0);
    const shoe = put(group, new THREE.SphereGeometry(0.13, 16, 10), red, s * 0.17, -0.04, 0.12);
    shoe.scale.set(0.85, 0.5, 1.4);
  }
  // Cổ đứng, đường tà áo từ cổ sang nách phải, nút vàng
  put(group, new THREE.CylinderGeometry(0.15, 0.17, 0.12, 24, 1, true), cloth, 0, 1.0, 0);
  put(group, new THREE.TorusGeometry(0.15, 0.012, 6, 28), gold, 0, 1.06, 0).rotation.x = Math.PI / 2;
  const seam = [[0, 0.97, 0.17], [-0.12, 0.92, 0.225], [-0.24, 0.84, 0.215], [-0.33, 0.7, 0.13]].map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const path = new THREE.CatmullRomCurve3(seam);
  put(group, new THREE.TubeGeometry(path, 24, 0.012, 6), gold);
  for (const u of [0.06, 0.36, 0.66, 0.95]) { const p = path.getPoint(u); put(group, new THREE.SphereGeometry(0.026, 12, 10), gold, p.x, p.y, p.z + 0.01); }
  // Tay áo dài loe nhẹ
  for (const arm of arms) {
    put(arm, new THREE.SphereGeometry(0.1, 16, 12), cloth, 0, 0, 0);
    put(arm, new THREE.CylinderGeometry(0.095, 0.125, 0.34, 18), cloth, 0, -0.16, 0);
    put(arm, new THREE.TorusGeometry(0.122, 0.014, 6, 24), gold, 0, -0.33, 0).rotation.x = Math.PI / 2;
    put(arm, new THREE.SphereGeometry(0.1, 14, 12), skin, 0, -0.38, 0);
  }
  // Khăn đóng: các vòng khăn xếp lớp, nhô ở trước trán
  const turban = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const ring = put(turban, new THREE.TorusGeometry(0.49 - i * 0.022, 0.05, 10, 44), i === 1 ? std({ color: GOLD, roughness: 0.4, metalness: 0.3 }) : std({ color: i % 2 ? DEEP : RED, roughness: 0.6 }), 0, 0.2 + i * 0.058, -0.01);
    ring.rotation.x = Math.PI / 2 - 0.1;
    ring.scale.set(1, 0.98, 0.9);
  }
  head.add(turban);
}
