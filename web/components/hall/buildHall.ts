// Dựng nhà hát lễ trao giải (#86 bước 7d, docs/contests.md#hội-trường) bằng khối cơ bản của three.js: sân khấu tròn,
// bậc cầu vồng, màn nhung, ban công, cúp lớn, màn LED có viền đèn chạy, đèn rọi, ghế khán giả. Màu theo bảng màu admin
// chọn (lib/ceremony.ts). Module nhập three trực tiếp: chỉ nạp bằng `import()` trong component client.
import * as THREE from "three";
import { fmtInt, fmtPct2 } from "@/lib/format";

export interface Palette { from: string; to: string; glow: string; text: string }

/** Nội dung màn LED: dòng nhỏ trên, chữ lớn, dòng giữa, dòng nhỏ dưới; hoặc bảng xếp hạng (`rows`), danh sách nhận giải
 * gộp (`list`), lời phát biểu (`quote`, xuống dòng tự động) */
export interface LedModel {
  top?: string;
  big?: string;
  mid?: string;
  small?: string;
  rows?: { rank: number; nickname: string; roi_pct: number }[];
  list?: { label: string; name: string }[];
  quote?: string;
}

export const STAGE_Y = 0.8;
export const SEAT_COUNT = 48;
/** Vị trí đứng nhận giải và chỗ người dẫn */
export const CENTER = new THREE.Vector3(0, STAGE_Y, -1.2);
export const HOST_POS = new THREE.Vector3(-3.3, STAGE_Y, -0.6);
export const WING = new THREE.Vector3(6.6, STAGE_Y, -2.2);
export const LED_POS = new THREE.Vector3(0, 4.6, -6.3);

const RAINBOW = [0xff5a5f, 0xffa53d, 0xffd93d, 0x6bd968, 0x4fb8ff, 0xa77bff];
const LED_W = 1024;
const LED_H = 420;
const FOOTER = "Tiền ảo · Không phải khuyến nghị mua bán";

export interface HallScene {
  group: THREE.Group;
  seats: THREE.Vector3[];
  bulbs: THREE.Mesh[];
  bulbOn: THREE.MeshBasicMaterial;
  bulbOff: THREE.MeshBasicMaterial;
  follow: THREE.SpotLight;
  followCone: THREE.Mesh;
  drawLed: (m: LedModel) => void;
  dispose: () => void;
}

const mat = (color: THREE.ColorRepresentation, o: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });

/** Vị trí ghế: 6 hàng × 8 ghế, hàng sau cao dần (khán phòng dốc), hơi cong về phía sân khấu. */
export function seatPositions(): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (let r = 0; r < 6; r++) {
    for (let k = 0; k < 8; k++) {
      const x = (k - 3.5) * 1.15;
      out.push(new THREE.Vector3(x, r * 0.32, 6.2 + r * 1.45 + Math.abs(x) * 0.08));
    }
  }
  return out;
}

function lightCone(color: THREE.ColorRepresentation, height: number, radius: number): THREE.Mesh {
  const geo = new THREE.ConeGeometry(radius, height, 24, 1, true);
  geo.translate(0, -height / 2, 0);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    color, transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  }));
  return m;
}

/** Đặt hình nón ánh sáng từ `from` hướng xuống `to`. */
export function aimCone(cone: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3): void {
  cone.position.copy(from);
  const dir = new THREE.Vector3().subVectors(to, from).normalize();
  cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
}

function bigCup(gold: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const pts = [[0, 0], [0.9, 0], [0.9, 0.15], [0.35, 0.3], [0.22, 0.9], [0.3, 1.0], [1.0, 1.45], [1.15, 2.6], [1.05, 2.65],
    [0.9, 1.6], [0.3, 1.15], [0, 1.15]].map(([x, y]) => new THREE.Vector2(x, y));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 40), gold));
  for (const s of [-1, 1]) {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.08, 10, 24, Math.PI * 1.2), gold);
    handle.position.set(s * 1.2, 2.0, 0);
    handle.rotation.z = s > 0 ? -Math.PI * 0.6 : Math.PI * 0.4;
    g.add(handle);
  }
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.28), gold);
  star.position.y = 3.0;
  g.add(star);
  return g;
}

export function buildHall(p: Palette): HallScene {
  const g = new THREE.Group();
  const base = new THREE.Color(p.from);
  const accent = new THREE.Color(p.to);
  const glow = new THREE.Color(p.glow);
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    g.add(mesh);
    return mesh;
  };

  // Sàn, tường, trần
  const floor = add(new THREE.PlaneGeometry(40, 40), mat(base.clone().multiplyScalar(0.55)));
  floor.rotation.x = -Math.PI / 2;
  const wallMat = mat(base.clone().multiplyScalar(0.8), { side: THREE.BackSide });
  add(new THREE.BoxGeometry(26, 14, 34), wallMat, 0, 7, 4);

  // Sân khấu tròn, viền vàng
  const gold = mat(0xffc43d, { metalness: 0.5, roughness: 0.3, emissive: 0xffc43d, emissiveIntensity: 0.12 });
  add(new THREE.CylinderGeometry(5, 5.2, STAGE_Y, 64), mat(accent, { roughness: 0.5 }), 0, STAGE_Y / 2, -2.5);
  const rim = add(new THREE.TorusGeometry(5.05, 0.06, 8, 96), gold, 0, STAGE_Y, -2.5);
  rim.rotation.x = Math.PI / 2;
  add(new THREE.CylinderGeometry(1.6, 1.6, 0.04, 48), mat(glow, { emissive: glow, emissiveIntensity: 0.35 }), CENTER.x, STAGE_Y + 0.02, CENTER.z);

  // Bậc cầu vồng trước sân khấu
  RAINBOW.slice(0, 4).forEach((c, i) => {
    const h = STAGE_Y * (1 - i / 4);
    add(new THREE.BoxGeometry(2.6, h, 0.5), mat(c, { emissive: c, emissiveIntensity: 0.15 }), 0, h / 2, 2.75 + i * 0.5);
  });

  // Màn nhung hai bên và diềm trên
  const velvet = mat(accent.clone().lerp(new THREE.Color(0x8b0f2e), 0.5), { roughness: 0.95 });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      add(new THREE.CylinderGeometry(0.26, 0.3, 10, 10), velvet, s * (6.2 + i * 0.42), 5, -5.6 + Math.sin(i) * 0.15);
    }
  }
  for (let i = 0; i < 26; i++) {
    const v = add(new THREE.SphereGeometry(0.55, 12, 8), velvet, -10 + i * 0.8, 9.3, -5.4);
    v.scale.set(1, 1.3, 0.5);
  }

  // Màn LED và viền đèn chạy
  const canvas = document.createElement("canvas");
  canvas.width = LED_W;
  canvas.height = LED_H;
  const ctx = canvas.getContext("2d")!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const ledW = 9.6, ledH = ledW * (LED_H / LED_W);
  add(new THREE.BoxGeometry(ledW + 0.5, ledH + 0.5, 0.2), mat(0x15101f), LED_POS.x, LED_POS.y, LED_POS.z - 0.12);
  add(new THREE.PlaneGeometry(ledW, ledH), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), LED_POS.x, LED_POS.y, LED_POS.z);
  const bulbOn = new THREE.MeshBasicMaterial({ color: 0xfff1b0 });
  const bulbOff = new THREE.MeshBasicMaterial({ color: glow.clone().multiplyScalar(0.45) });
  const bulbs: THREE.Mesh[] = [];
  const bulbGeo = new THREE.SphereGeometry(0.07, 8, 6);
  const perim: [number, number][] = [];
  const hw = ledW / 2 + 0.38, hh = ledH / 2 + 0.38;
  for (let i = 0; i <= 24; i++) perim.push([-hw + (2 * hw * i) / 24, hh]);
  for (let i = 1; i <= 9; i++) perim.push([hw, hh - (2 * hh * i) / 10]);
  for (let i = 24; i >= 0; i--) perim.push([-hw + (2 * hw * i) / 24, -hh]);
  for (let i = 9; i >= 1; i--) perim.push([-hw, hh - (2 * hh * i) / 10]);
  for (const [x, y] of perim) {
    const b = new THREE.Mesh(bulbGeo, bulbOff);
    b.position.set(LED_POS.x + x, LED_POS.y + y, LED_POS.z + 0.05);
    g.add(b);
    bulbs.push(b);
  }

  // Cúp lớn bên trái sân khấu, bục hoa bên phải
  const cup = bigCup(gold);
  cup.position.set(-4.1, STAGE_Y, -4.2);
  cup.scale.setScalar(0.75);
  g.add(cup);
  RAINBOW.forEach((c, i) => {
    add(new THREE.SphereGeometry(0.28, 12, 10), mat(c), 3.6 + (i % 3) * 0.45, STAGE_Y + 0.3 + Math.floor(i / 3) * 0.4, -4.3);
  });

  // Ban công phía sau khán phòng
  const balcony = new THREE.Mesh(new THREE.TorusGeometry(13, 0.5, 10, 48, Math.PI * 0.5), mat(accent.clone().multiplyScalar(0.7)));
  balcony.rotation.set(Math.PI / 2, 0, Math.PI * 0.25);
  balcony.position.set(0, 4.4, 5.5);
  g.add(balcony);
  for (let i = 0; i < 14; i++) {
    const a = Math.PI * 0.25 + (i / 13) * Math.PI * 0.5;
    const lamp = new THREE.Mesh(bulbGeo, bulbOn);
    lamp.position.set(Math.cos(a) * 13, 4.85, 5.5 + Math.sin(a) * 13);
    g.add(lamp);
  }

  // Ghế khán giả (một InstancedMesh)
  const seats = seatPositions();
  const seatMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.85, 0.45, 0.7), mat(accent, { roughness: 0.8 }), seats.length);
  const m4 = new THREE.Matrix4();
  seats.forEach((s, i) => {
    m4.makeTranslation(s.x, s.y + 0.22, s.z + 0.35);
    seatMesh.setMatrixAt(i, m4);
  });
  g.add(seatMesh);
  seats.forEach((s, r) => {
    if (r % 8 === 0) add(new THREE.BoxGeometry(10, 0.32, 1.45), mat(base.clone().multiplyScalar(0.7)), 0, s.y - 0.16, s.z);
  });

  // Đèn: ánh sáng chung, hai đèn rọi cố định, một đèn rọi theo người thắng
  g.add(new THREE.HemisphereLight(0xfff3e0, base, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 1.1);
  key.position.set(2, 10, 12);
  g.add(key);
  const ledGlow = new THREE.PointLight(glow, 8, 14);
  ledGlow.position.set(0, 4.5, -4.5);
  g.add(ledGlow);
  for (const s of [-1, 1]) {
    const from = new THREE.Vector3(s * 7, 9, 3);
    const spot = new THREE.SpotLight(0xffffff, 60, 22, 0.35, 0.5);
    spot.position.copy(from);
    spot.target.position.set(s * 1.5, STAGE_Y, -2);
    g.add(spot, spot.target);
    const cone = lightCone(0xffffff, from.distanceTo(spot.target.position), 2.2);
    aimCone(cone, from, spot.target.position);
    g.add(cone);
  }
  const follow = new THREE.SpotLight(0xfff0c0, 90, 24, 0.2, 0.4);
  follow.position.set(0, 10, 6);
  follow.target.position.copy(CENTER);
  g.add(follow, follow.target);
  const followCone = lightCone(0xfff0c0, 10, 1.4);
  g.add(followCone);

  function drawLed(m: LedModel) {
    const grad = ctx.createLinearGradient(0, 0, LED_W, LED_H);
    grad.addColorStop(0, p.from);
    grad.addColorStop(1, p.to);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LED_W, LED_H);
    ctx.fillStyle = "rgba(255,255,255,0.06)";   // vân điểm ảnh của màn LED
    for (let y = 0; y < LED_H; y += 6) ctx.fillRect(0, y, LED_W, 2);
    ctx.textAlign = "center";
    ctx.fillStyle = p.text;
    ctx.shadowColor = p.glow;
    ctx.shadowBlur = 18;
    const font = (px: number, w = 700) => `${w} ${px}px 'IBM Plex Sans', 'Segoe UI', sans-serif`;
    const fit = (text: string, px: number, maxW: number, w = 700) => {
      let s = px;
      ctx.font = font(s, w);
      while (s > 18 && ctx.measureText(text).width > maxW) ctx.font = font((s -= 4), w);
    };
    const wrap = (text: string, maxW: number): string[] => {
      const out: string[] = [];
      let line = "";
      for (const w of text.split(/\s+/)) {
        const t = line ? `${line} ${w}` : w;
        if (line && ctx.measureText(t).width > maxW) {
          out.push(line);
          line = w;
        } else line = t;
      }
      if (line) out.push(line);
      return out;
    };
    if (m.quote) {
      ctx.font = font(30, 600);
      ctx.fillText((m.top ?? "").toUpperCase(), LED_W / 2, 64);
      if (m.big) {
        fit(m.big, 52, LED_W - 120);
        ctx.fillText(m.big, LED_W / 2, 124);
      }
      ctx.shadowBlur = 6;
      ctx.font = font(32, 500);
      let lines = wrap(`“${m.quote}”`, LED_W - 120);
      if (lines.length > 5) lines = [...lines.slice(0, 4), `${lines[4]}…`];
      lines.forEach((ln, i) => ctx.fillText(ln, LED_W / 2, 180 + i * 42));
    } else if (m.list) {
      ctx.font = font(34);
      ctx.fillText(m.top ?? "", LED_W / 2, 52);
      ctx.shadowBlur = 0;
      const half = Math.ceil(Math.min(m.list.length, 10) / 2);
      m.list.slice(0, 10).forEach((r, i) => {
        const col = i < half ? 0 : 1;
        const y = 104 + (i % half) * 54;
        const x0 = 70 + col * 470;
        ctx.textAlign = "left";
        fit(r.label, 24, 150, 600);
        ctx.fillText(r.label, x0, y);
        fit(r.name, 30, 260, 700);
        ctx.fillText(r.name, x0 + 160, y);
      });
      ctx.textAlign = "center";
    } else if (m.rows) {
      ctx.font = font(34);
      ctx.fillText(m.top ?? "BẢNG XẾP HẠNG CHUNG CUỘC", LED_W / 2, 52);
      ctx.shadowBlur = 0;
      const rows = m.rows.slice(0, 10);
      rows.forEach((r, i) => {
        const col = i < 5 ? 0 : 1;
        const y = 104 + (i % 5) * 54;
        const x0 = 70 + col * 470;
        ctx.textAlign = "left";
        ctx.font = font(30);
        ctx.fillText(`${fmtInt(r.rank)}.`, x0, y);
        fit(r.nickname, 30, 250, 600);
        ctx.fillText(r.nickname, x0 + 56, y);
        ctx.textAlign = "right";
        ctx.font = font(30);
        ctx.fillText(fmtPct2(r.roi_pct), x0 + 420, y);
      });
      ctx.textAlign = "center";
    } else {
      if (m.top) {
        ctx.font = font(30, 600);
        ctx.fillText(m.top.toUpperCase(), LED_W / 2, 78);
      }
      if (m.big) {
        fit(m.big, 96, LED_W - 80);
        ctx.fillText(m.big, LED_W / 2, 196);
      }
      if (m.mid) {
        fit(m.mid, 44, LED_W - 100, 600);
        ctx.fillText(m.mid, LED_W / 2, 270);
      }
      if (m.small) {
        fit(m.small, 30, LED_W - 120, 500);
        ctx.fillText(m.small, LED_W / 2, 324);
      }
    }
    ctx.shadowBlur = 0;
    ctx.font = font(20, 500);
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.fillText(FOOTER, LED_W / 2, LED_H - 22);
    tex.needsUpdate = true;
  }

  return {
    group: g, seats, bulbs, bulbOn, bulbOff, follow, followCone, drawLed,
    dispose() {
      g.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const x of mats) x.dispose();
        }
      });
      tex.dispose();
      bulbOn.dispose();
      bulbOff.dispose();
    },
  };
}

/** Icon cảm xúc bay lên trên ghế: sprite vẽ emoji bằng phông của hệ điều hành; dùng chung theo loại icon. */
export function emojiSprite(icon: string): THREE.Sprite {
  const c = document.createElement("canvas");
  c.width = c.height = 96;
  const g = c.getContext("2d")!;
  g.font = "72px 'Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji', sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(icon, 48, 54);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  s.scale.set(0.55, 0.55, 1);
  s.renderOrder = 10;
  return s;
}

/** Pháo giấy (và pháo hoa cho giải cao nhất): hạt rơi có trọng lực, chạy lại bằng `burst`. */
export interface Confetti { points: THREE.Points; burst: (fireworks: boolean) => void; update: (dt: number) => void; dispose: () => void }

export function makeConfetti(p: Palette, count = 500): Confetti {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const vel = new Float32Array(count * 3);
  const colors = [new THREE.Color(p.glow), new THREE.Color(0xffd93d), new THREE.Color(0x4fb8ff), new THREE.Color(0xff5a8a),
    new THREE.Color(0x6bd968), new THREE.Color(0xffffff)];
  for (let i = 0; i < count; i++) {
    const c = colors[i % colors.length];
    col.set([c.r, c.g, c.b], i * 3);
    pos.set([0, -50, 0], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const material = new THREE.PointsMaterial({ size: 0.12, vertexColors: true, transparent: true, opacity: 1, depthWrite: false });
  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;
  let life = 0;
  return {
    points,
    burst(fireworks) {
      life = 7;
      for (let i = 0; i < count; i++) {
        const fw = fireworks && i % 3 === 0;
        if (fw) {   // pháo hoa: nổ tỏa tròn ở ba điểm trên cao
          const c = [[-4, 8, -3], [0, 9, -4], [4, 8, -3]][i % 3 === 0 ? (i / 3) % 3 | 0 : 0];
          const dir = new THREE.Vector3().randomDirection().multiplyScalar(2.5 + Math.random() * 1.5);
          pos.set(c, i * 3);
          vel.set([dir.x, dir.y, dir.z], i * 3);
        } else {
          pos.set([(Math.random() - 0.5) * 9, 9 + Math.random() * 3, -2 + (Math.random() - 0.5) * 6], i * 3);
          vel.set([(Math.random() - 0.5) * 0.6, -0.6 - Math.random() * 0.8, (Math.random() - 0.5) * 0.6], i * 3);
        }
      }
      geo.attributes.position.needsUpdate = true;
      material.opacity = 1;
    },
    update(dt) {
      if (life <= 0) return;
      life -= dt;
      for (let i = 0; i < count; i++) {
        vel[i * 3 + 1] -= dt * 0.9;
        vel[i * 3] *= 0.99;
        vel[i * 3 + 2] *= 0.99;
        pos[i * 3] += vel[i * 3] * dt + Math.sin(life * 3 + i) * 0.004;
        pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
        pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      }
      material.opacity = Math.min(1, life / 2);
      geo.attributes.position.needsUpdate = true;
    },
    dispose() {
      geo.dispose();
      material.dispose();
    },
  };
}
