// Món quà bày trên ruộng (docs/games.md#trang-trí-ruộng): cây nêu, dây đèn lồng, đàn cò, cầu tre, trâu. Món nào bày hoặc xem thử lần đầu
// mới dựng, nên ruộng chưa có món thì không tốn thêm gì. Khối đứng yên cùng chất liệu được gộp lại (`bake`) để máy yếu vẽ ít lượt.
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Color } from "./flora";
import type { DecorId } from "../giftInfo";
import { edge, topOf } from "./terrain";

type P3 = [number, number, number];
/** Điểm nhìn và khoảng cách máy quay khi xem gần */
type Prop = { group: T.Group; look: T.Vector3; far: number; tick: (t: number) => void };
type Made = { g: T.Group; tick: (t: number) => void };

const V = (p: P3) => new T.Vector3(...p);
/** Đánh dấu nút tự chuyển động: `bake` không gộp nó vào khối cha */
const moving = <O extends T.Object3D>(o: O) => { o.userData.moves = true; return o; };

/** Gộp các lưới đứng yên cùng chất liệu dưới `root` thành một; mỗi nút chuyển động được gộp riêng bên trong nó */
function bake(root: T.Object3D) {
  const parts = new Map<T.Material, T.BufferGeometry[]>(), toRoot = new T.Matrix4(), at = new T.Matrix4();
  root.updateMatrixWorld(true);
  toRoot.copy(root.matrixWorld).invert();
  const walk = (o: T.Object3D) => {
    for (const c of [...o.children]) {
      if (c.userData.moves) { bake(c); continue; }
      walk(c);
      if (!(c instanceof T.Mesh)) continue;
      const src = c.geometry as T.BufferGeometry, flat = src.index ? src.toNonIndexed() : src.clone(), mat = c.material as T.Material;
      for (const name of Object.keys(flat.attributes)) if (name !== "position" && name !== "normal") flat.deleteAttribute(name);
      flat.applyMatrix4(at.multiplyMatrices(toRoot, c.matrixWorld));
      parts.set(mat, [...(parts.get(mat) ?? []), flat]);
      c.removeFromParent();
    }
  };
  walk(root);
  for (const [mat, geos] of parts) {
    const m = new T.Mesh(mergeGeometries(geos), mat);
    m.castShadow = true;
    root.add(m);
  }
}

export function createProps(color: Color, scene: T.Scene, mound: T.Material, narrow: () => boolean) {
  const mats = new Map<string, T.MeshLambertMaterial>();
  const lamb = (name: string, glow = 0) => {
    const k = `${name}/${glow}`, m = mats.get(k) ?? new T.MeshLambertMaterial({ color: color(name), side: T.DoubleSide, emissive: glow ? color(name) : 0, emissiveIntensity: glow });
    mats.set(k, m);
    return m;
  };
  const mesh = (geo: T.BufferGeometry, mat: T.Material, at: P3 = [0, 0, 0], size: P3 = [1, 1, 1], rot: P3 = [0, 0, 0]) => {
    const m = new T.Mesh(geo, mat);
    m.position.set(...at);
    m.scale.set(...size);
    m.rotation.set(...rot);
    m.castShadow = true;
    return m;
  };
  const ball = (at: P3, size: P3, mat: T.Material, rot?: P3) => mesh(new T.SphereGeometry(1, 20, 14), mat, at, size, rot);
  /** Ống uốn theo đường cong, bán kính đổi từ `r0` tới `r1` */
  const tube = (pts: P3[], r0: number, r1: number, mat: T.Material, seg = 20, sides = 8) => {
    const curve = new T.CatmullRomCurve3(pts.map(V)), geo = new T.TubeGeometry(curve, seg, 1, sides), pos = geo.attributes.position, c = new T.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const u = Math.floor(i / (sides + 1)) / seg, r = r0 + (r1 - r0) * u;
      curve.getPointAt(u, c);
      pos.setXYZ(i, c.x + (pos.getX(i) - c.x) * r, c.y + (pos.getY(i) - c.y) * r, c.z + (pos.getZ(i) - c.z) * r);
    }
    geo.computeVertexNormals();
    return mesh(geo, mat);
  };
  /** Cây tre: thân thuôn và các đốt */
  const bamboo = (pts: P3[], r0: number, r1: number, knots: number, mat: T.Material, knot: T.Material) => {
    const g = new T.Group(), curve = new T.CatmullRomCurve3(pts.map(V)), up = new T.Vector3(0, 0, 1);
    g.add(tube(pts, r0, r1, mat, 28));
    for (let i = 1; i < knots; i++) {
      const u = i / knots, r = (r0 + (r1 - r0) * u) * 1.12;
      const ring = mesh(new T.TorusGeometry(r, r * 0.24, 5, 12), knot);
      ring.position.copy(curve.getPointAt(u));
      ring.quaternion.setFromUnitVectors(up, curve.getTangentAt(u));
      g.add(ring);
    }
    return g;
  };

  const cane = lamb("bamboo"), knot = lamb("bamboo-knot"), gold = lamb("trim", 0.25), rope = lamb("rope");
  let night = false;
  const glowMap = (() => {
    const c = document.createElement("canvas"), g = c.getContext("2d");
    c.width = c.height = 64;
    if (g) {
      const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, "rgb(255 255 255 / 0.85)");
      r.addColorStop(0.35, "rgb(255 255 255 / 0.28)");
      r.addColorStop(1, "rgb(255 255 255 / 0)");
      g.fillStyle = r;
      g.fillRect(0, 0, 64, 64);
    }
    return new T.CanvasTexture(c);
  })();
  const silk = new Map<string, { body: T.MeshLambertMaterial; halo: T.SpriteMaterial }>();
  const glow = () => silk.forEach(({ body, halo }) => { body.emissiveIntensity = night ? 0.95 : 0.28; halo.opacity = night ? 0.75 : 0.12; });

  /** Đèn lồng Hội An: thân bầu có nan, hai đế vàng, tua */
  function lantern(name: string, size = 1) {
    const g = new T.Group(), prof: T.Vector2[] = [];
    for (let i = 0; i <= 14; i++) { const u = i / 14; prof.push(new T.Vector2(0.1 + 0.25 * Math.sin(Math.PI * u) ** 0.75, -0.27 + 0.54 * u)); }
    const geo = new T.LatheGeometry(prof, 24), pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {   // lụa hõm giữa hai nan
      const a = Math.atan2(pos.getZ(i), pos.getX(i)), k = 1 - 0.07 * Math.abs(Math.sin(a * 6));
      pos.setX(i, pos.getX(i) * k);
      pos.setZ(i, pos.getZ(i) * k);
    }
    geo.computeVertexNormals();
    const cloth = silk.get(name) ?? {
      body: new T.MeshLambertMaterial({ color: color(name), side: T.DoubleSide, emissive: color(name) }),
      halo: new T.SpriteMaterial({ map: glowMap, color: color(name), transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }),
    };
    silk.set(name, cloth);
    const mat = cloth.body, h = new T.Sprite(cloth.halo);
    h.scale.setScalar(1.9);
    g.add(mesh(geo, mat, [0, -0.5, 0]), mesh(new T.CylinderGeometry(0.12, 0.14, 0.07, 14), gold, [0, -0.21, 0]), mesh(new T.CylinderGeometry(0.14, 0.11, 0.07, 14), gold, [0, -0.79, 0]),
      mesh(new T.CylinderGeometry(0.012, 0.012, 0.2, 5), gold, [0, -0.1, 0]), ball([0, -0.86, 0], [0.045, 0.045, 0.045], gold), mesh(new T.ConeGeometry(0.06, 0.34, 10), mat, [0, -1.04, 0]), h);
    h.position.set(0, -0.5, 0.1);
    g.scale.setScalar(size);
    return g;
  }

  // ---- Cây nêu: thân tre cong ngọn, chùm lá, vòng treo khánh đất và cá chép, cờ phướn đỏ, đèn ở ngọn
  function neu() {
    const g = new T.Group(), red = lamb("silk-red", 0.14), hang = moving(new T.Group());
    g.add(bamboo([[0, -0.2, 0], [0.03, 1.8, 0], [-0.04, 3.6, 0], [0.12, 5, 0], [0.62, 5.75, 0], [1.25, 5.72, 0]], 0.095, 0.022, 13, cane, knot));
    const leafGeo = new T.BufferGeometry();
    leafGeo.setAttribute("position", new T.Float32BufferAttribute([0, 0, 0, 0.35, 0.06, 0.02, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0.35, -0.06, 0.02], 3));
    leafGeo.computeVertexNormals();
    const leaf = lamb("bamboo-leaf", 0.12);
    const sprig = (x: number, y: number, n: number, s: number) => {
      for (let i = 0; i < n; i++) g.add(mesh(leafGeo, leaf, [x, y, 0], [s * (0.8 + 0.4 * ((i * 7) % 5) / 5), s * 1.7, s], [((i * 5) % 7) * 0.5, ((i * 11) % 9) * 0.7, -0.9 + (i / n) * 3.4]));
    };
    sprig(0.05, 4.7, 7, 0.42); sprig(0.25, 5.25, 9, 0.5); sprig(0.65, 5.75, 9, 0.5); sprig(1.2, 5.72, 6, 0.4);
    // Vòng tre treo khánh, cá chép
    hang.position.set(0.02, 4.25, 0);
    const hoop = mesh(new T.TorusGeometry(0.62, 0.028, 8, 36), cane, [0, 0, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
    hang.add(hoop);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283 + 0.4; hang.add(tube([[Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62], [Math.cos(a) * 0.3, 0.2, Math.sin(a) * 0.3], [0, 0.36, 0]], 0.012, 0.012, rope, 6, 5)); }
    const chime = new T.Shape();   // khánh: hình cánh dơi
    chime.moveTo(0, 0.13); chime.quadraticCurveTo(0.2, 0.17, 0.25, 0); chime.quadraticCurveTo(0.16, -0.02, 0.13, -0.09); chime.quadraticCurveTo(0, -0.02, -0.13, -0.09); chime.quadraticCurveTo(-0.16, -0.02, -0.25, 0); chime.quadraticCurveTo(-0.2, 0.17, 0, 0.13);
    const chimeGeo = new T.ExtrudeGeometry(chime, { depth: 0.035, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 1 });
    const carp = (mat: T.Material) => {
      const f = new T.Group();
      f.add(ball([0, 0, 0], [0.12, 0.24, 0.06], mat), mesh(new T.ConeGeometry(0.13, 0.2, 4), mat, [0, -0.3, 0], [1, 1, 0.25]), ball([0.05, 0.13, 0.05], [0.022, 0.022, 0.022], lamb("ink-3d")), mesh(new T.ConeGeometry(0.08, 0.16, 4), gold, [0.12, 0.02, 0], [1, 1, 0.25], [0, 0, -1.4]));
      return f;
    };
    const swing: T.Object3D[] = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.283, p = moving(new T.Group()), d = 0.3 + 0.16 * (i % 2);
      p.position.set(Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62);
      p.add(mesh(new T.CylinderGeometry(0.008, 0.008, d, 4), rope, [0, -d / 2, 0]));
      const it = i % 2 ? carp(i % 4 === 1 ? red : gold) : mesh(chimeGeo, lamb("clay-3d", 0.08));
      it.position.y = -d - (i % 2 ? 0.2 : 0.13);
      p.add(it);
      hang.add(p);
      swing.push(p);
    }
    // Cờ phướn: dải lụa dài, đuôi xẻ, viền vàng; lượn theo gió
    const flags = [[red, 0.36, 0], [gold, 0.44, -0.015]].map(([mat, w, z]) => {
      const geo = new T.PlaneGeometry(w as number, 2.5, 2, 22);
      geo.translate(0, -1.25, 0);
      return { geo, mat: mat as T.Material, z: z as number, rest: Float32Array.from(geo.attributes.position.array) };
    });
    flags.forEach((f) => g.add(moving(mesh(f.geo, f.mat, [1.22, 5.55, f.z]))));
    g.add(mesh(new T.CylinderGeometry(0.03, 0.03, 0.62, 8), cane, [1.22, 5.56, 0], [1, 1, 1], [0, 0, Math.PI / 2]));
    const diamonds = [0.45, 0.95, 1.45].map((y) => { const m = moving(mesh(new T.OctahedronGeometry(0.1), gold, [1.22, 5.55 - y, 0.03], [1, 1.2, 0.2])); g.add(m); return { m, y }; });
    // Gốc: ụ đất và chum gạo
    g.add(hang, mesh(new T.SphereGeometry(0.62, 20, 8, 0, 6.283, 0, 1.57), mound, [0, -0.02, 0], [1, 0.3, 1]));
    const wave = (y: number, t: number) => ({ x: Math.sin(t * 1.3 + y * 1.9) * 0.1 * y, z: Math.sin(t * 1.7 + y * 2.4) * 0.12 * y });
    return { g, tick: (t: number) => {
      hang.rotation.y = Math.sin(t * 0.35) * 0.5;
      swing.forEach((p, i) => { p.rotation.z = Math.sin(t * 1.8 + i) * 0.12; p.rotation.x = Math.cos(t * 1.5 + i * 2) * 0.1; });
      for (const f of flags) {
        const pos = f.geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const x = f.rest[i * 3], y = -f.rest[i * 3 + 1], w = wave(y, t), tail = y > 2.45 && Math.abs(x) < 0.01 ? -0.3 : 0;
          pos.setXYZ(i, x + w.x, -y - tail, w.z);
        }
        pos.needsUpdate = true;
        f.geo.computeVertexNormals();
      }
      diamonds.forEach(({ m, y }) => { const w = wave(y, t); m.position.set(1.22 + w.x, 5.55 - y, w.z + 0.03); });
    } };
  }

  // ---- Dây đèn lồng: ba cọc tre, hai nhịp dây võng, đèn bốn màu
  function lanterns(posts: P3[]) {
    const g = new T.Group(), lamps: T.Object3D[] = [], names = ["silk-red", "silk-gold", "silk-jade", "silk-violet"];
    const tops = posts.map(([x, y, z], i) => {
      g.add(bamboo([[x, y - 0.2, z], [x + 0.03, y + 1.3, z], [x + (i - 1) * 0.12, y + 2.85, z]], 0.065, 0.045, 6, cane, knot));
      return V([x + (i - 1) * 0.12, y + 2.78, z]);
    });
    let n = 0;
    for (let k = 0; k < tops.length - 1; k++) {
      const a = tops[k], b = tops[k + 1], at = (u: number): P3 => [a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u - 0.75 * 4 * u * (1 - u), a.z + (b.z - a.z) * u];
      g.add(tube(Array.from({ length: 13 }, (_, i) => at(i / 12)), 0.018, 0.018, rope, 40, 5));
      for (let i = 0; i < 5; i++) {
        const l = moving(lantern(names[n++ % 4], 0.98));
        l.position.set(...at((i + 0.7) / 5.4));
        g.add(l);
        lamps.push(l);
      }
    }
    return { g, tick: (t: number) => lamps.forEach((l, i) => { l.rotation.z = Math.sin(t * 1.4 + i * 0.9) * 0.09; l.rotation.x = Math.sin(t * 1.1 + i * 1.7) * 0.06; }) };
  }

  // ---- Đàn cò trắng: ba con, cánh hai khớp, bay vòng trên ruộng
  function storks(center: P3) {
    const g = new T.Group(), white = lamb("feather", 0.45), beak = lamb("beak", 0.1), leg = lamb("ink-3d");
    const wingPart = (pts: number[][]) => {
      const s = new T.Shape();
      pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
      return new T.ShapeGeometry(s).rotateX(-Math.PI / 2);
    };
    const inner = wingPart([[0, 0.2], [0.62, 0.27], [0.62, -0.26], [0.3, -0.31], [0, -0.24]]);
    const outer = wingPart([[0, 0.27], [0.36, 0.2], [0.78, -0.08], [0.62, -0.12], [0.6, -0.2], [0.44, -0.19], [0.4, -0.27], [0.22, -0.23], [0, -0.26]]);
    const birds = [0, 1, 2].map((i) => {
      const b = moving(new T.Group());   // đầu hướng -z
      b.add(ball([0, 0, 0], [0.13, 0.13, 0.36], white), tube([[0, 0.03, -0.28], [0, 0.17, -0.42], [0, 0.1, -0.55], [0, 0.13, -0.68]], 0.07, 0.045, white, 12), ball([0, 0.14, -0.72], [0.062, 0.058, 0.1], white),
        mesh(new T.ConeGeometry(0.026, 0.27, 8), beak, [0, 0.125, -0.92], [1, 1, 1], [-Math.PI / 2, 0, 0]), mesh(new T.ConeGeometry(0.13, 0.32, 8), white, [0, 0, 0.42], [1, 1, 0.3], [Math.PI / 2, 0, 0]));
      for (const s of [-1, 1]) b.add(ball([s * 0.05, 0.15, -0.77], [0.014, 0.014, 0.014], leg), mesh(new T.CylinderGeometry(0.014, 0.012, 0.62, 5), leg, [s * 0.045, -0.04, 0.72], [1, 1, 1], [Math.PI / 2 + 0.05, 0, 0]));
      const wings = [-1, 1].map((s) => {
        const w = moving(new T.Group()), tip = moving(new T.Group());
        w.position.set(s * 0.08, 0.06, 0);
        w.scale.x = s;
        tip.position.x = 0.62;
        w.add(mesh(inner, white), tip);
        tip.add(mesh(outer, white));
        b.add(w);
        return { w, tip, s };
      });
      b.scale.setScalar(1.25 - i * 0.1);
      g.add(b);
      return { b, wings };
    });
    const ahead = new T.Vector3();
    const at = (p: number, i: number, out: T.Vector3) => out.set(center[0] + Math.cos(p) * (7.2 - i * 0.55), center[1] + Math.sin(p * 2 + i) * 0.45 + i * 0.35, center[2] - Math.sin(p) * (3.6 + i * 0.6));
    const mid = new T.Vector3();
    return { g, mid, tick: (t: number) => birds.forEach(({ b, wings }, i) => {
      const p = -t * 0.2 + 0.75 + i * 0.21, f = t * 5.2 - i * 1.1, glide = 0.35 + 0.65 * Math.max(0, Math.sin(t * 0.5 + i));
      at(p, i, b.position);
      b.lookAt(at(p + 0.05, i, ahead).add(scene.position));
      b.rotateZ(-0.22);
      b.position.y += Math.sin(f) * -0.05;
      if (i === 1) mid.copy(b.position);
      for (const { w, tip, s } of wings) { w.rotation.z = s * (0.16 + Math.sin(f) * 0.55 * glide); tip.rotation.z = -0.12 + Math.sin(f - 0.9) * 0.5 * glide; }
    }) };
  }

  // ---- Cầu tre: vòm từ bờ này sang bờ kia, sàn phên, tay vịn, chân chéo
  function bridge(a: P3, b: P3) {
    const g = new T.Group(), A = V(a), B = V(b), len = A.distanceTo(B), dir = B.clone().sub(A).setY(0).normalize(), side = new T.Vector3(-dir.z, 0, dir.x), yaw = Math.atan2(-dir.z, dir.x);
    const deck = (u: number, off = 0, up = 0): P3 => {
      const p = A.clone().lerp(B, u).addScaledVector(side, off);
      return [p.x, p.y + 0.95 * 4 * u * (1 - u) + up, p.z];
    };
    const line = (off: number, up: number) => Array.from({ length: 13 }, (_, i) => deck(i / 12, off, up));
    const slats = Math.round(len / 0.13);
    for (let i = 0; i <= slats; i++) {
      const u = i / slats, m = mesh(new T.CylinderGeometry(0.05, 0.05, 0.86, 7), i % 3 ? cane : knot, deck(u));
      m.rotation.set(Math.PI / 2, 0, 0);
      m.rotation.order = "YXZ";
      m.rotation.y = yaw;
      g.add(m);
    }
    for (const s of [-1, 1]) {
      g.add(tube(line(s * 0.4, -0.08), 0.06, 0.06, cane, 40), tube(line(s * 0.42, 0.62), 0.045, 0.045, cane, 40), tube(line(s * 0.42, 0.34), 0.03, 0.03, cane, 40));
      for (let i = 0; i <= 8; i++) g.add(tube([deck(i / 8, s * 0.42, -0.1), deck(i / 8, s * 0.43, 0.7)], 0.042, 0.038, i % 8 ? cane : knot, 3));
    }
    for (const u of [0.25, 0.5, 0.75]) for (const s of [-1, 1]) {   // chân cầu bắt chéo
      const top = deck(u, s * 0.34, 0), foot: P3 = [top[0] - side.x * s * 0.72, Math.min(A.y, B.y) - 0.35, top[2] - side.z * s * 0.72];
      g.add(tube([top, foot], 0.05, 0.055, knot, 4));
    }
    return { g, tick: () => {} };
  }

  // ---- Trâu: thân bầu, u vai, sừng lưỡi liềm; gặm lúa, vẫy tai và đuôi
  function buffalo() {
    const g = new T.Group(), hide = lamb("hide"), pale = lamb("hide-pale"), horn = lamb("horn"), dark = lamb("ink-3d");
    const prof = [[0, -1.12], [0.3, -1.08], [0.47, -0.9], [0.54, -0.55], [0.56, -0.1], [0.58, 0.3], [0.54, 0.65], [0.4, 0.92], [0.2, 1.05], [0, 1.08]].map(([r, y]) => new T.Vector2(r, y));
    const body = mesh(new T.LatheGeometry(new T.SplineCurve(prof).getPoints(36), 26), hide, [0, 1.12, 0], [0.98, 1, 1.02], [0, 0, -Math.PI / 2]);   // đầu hướng +x
    g.add(body, ball([0.55, 1.42, 0], [0.5, 0.3, 0.3], hide), ball([-0.72, 1.25, 0], [0.42, 0.42, 0.47], hide), ball([0.1, 0.86, 0], [0.72, 0.4, 0.46], pale));
    for (const [x, z, back] of [[0.62, 0.27, 0], [0.55, -0.27, 0], [-0.75, 0.29, 1], [-0.68, -0.29, 1]]) {
      g.add(tube(back ? [[x, 1.1, z], [x - 0.08, 0.68, z], [x + 0.05, 0.4, z], [x, 0.05, z]] : [[x, 1.05, z], [x + 0.03, 0.55, z], [x, 0.05, z]], 0.2, 0.095, hide, 14, 10),
        mesh(new T.CylinderGeometry(0.1, 0.125, 0.12, 10), dark, [x + 0.01, 0.04, z]));
    }
    const neck = moving(new T.Group()), head = moving(new T.Group()), ears: T.Object3D[] = [];
    neck.position.set(0.86, 1.28, 0);
    neck.add(tube([[-0.25, 0.02, 0], [0.18, 0.06, 0], [0.5, 0.1, 0]], 0.42, 0.25, hide, 12, 14), head);
    head.position.set(0.56, 0.14, 0);
    head.add(ball([0.06, 0.02, 0], [0.27, 0.25, 0.23], hide), tube([[0.1, 0, 0], [0.38, -0.16, 0], [0.6, -0.3, 0]], 0.215, 0.15, hide, 10, 12), ball([0.64, -0.32, 0], [0.13, 0.135, 0.165], pale));
    for (const s of [-1, 1]) {
      head.add(tube([[0.02, 0.17, s * 0.13], [-0.1, 0.24, s * 0.45], [-0.3, 0.42, s * 0.68], [-0.5, 0.68, s * 0.55]], 0.085, 0.016, horn, 20, 9), ball([0.24, 0.05, s * 0.185], [0.036, 0.042, 0.026], dark), ball([0.265, 0.066, s * 0.205], [0.011, 0.011, 0.011], lamb("feather", 0.6)),
        ball([0.74, -0.31, s * 0.07], [0.024, 0.032, 0.026], dark));
      const ear = moving(new T.Group());
      ear.position.set(-0.02, 0.05, s * 0.2);
      ear.add(ball([0, -0.02, s * 0.17], [0.07, 0.045, 0.19], hide), ball([0.03, -0.02, s * 0.17], [0.045, 0.03, 0.14], pale));
      head.add(ear);
      ears.push(ear);
    }
    const tail = moving(new T.Group());
    tail.position.set(-1.1, 1.36, 0);
    tail.add(tube([[0, 0, 0], [-0.1, -0.25, 0], [-0.08, -0.78, 0]], 0.045, 0.025, hide, 12), ball([-0.08, -0.88, 0], [0.055, 0.15, 0.055], dark));
    g.add(neck, tail, tube([[0.95, 1.62, 0.2], [0.95, 1.2, 0.47], [1, 0.86, 0.1], [0.95, 1.2, -0.4]], 0.022, 0.022, lamb("silk-red"), 20, 6), ball([1.02, 0.8, 0.08], [0.085, 0.1, 0.085], gold));
    return { g, tick: (t: number) => {
      const eat = 0.5 - 0.5 * Math.cos(Math.min(1, Math.max(0, Math.sin(t * 0.32) * 1.6)) * Math.PI);
      neck.rotation.z = -0.12 - eat * 0.62;
      head.rotation.z = 0.1 - eat * 0.28 + Math.sin(t * 5) * 0.03 * eat;
      head.rotation.y = Math.sin(t * 0.45) * 0.22 * (1 - eat);
      ears.forEach((e, i) => { e.rotation.x = (i ? 1 : -1) * (0.15 + Math.max(0, Math.sin(t * 2.1 + i * 2)) ** 6 * 0.5); });
      tail.rotation.x = Math.sin(t * 1.5) * 0.45;
      tail.rotation.z = -0.1 + Math.sin(t * 0.8) * 0.1;
    } };
  }

  const on = (step: number, x: number, back: number): P3 => { const a = edge(step, x), b = edge(step + 1, x); return [x, topOf(step), a + (b - a) * back]; };
  const bund = (k: number, x: number): P3 => [x, topOf(k) + 0.12, edge(k, x) - 0.1];
  const place = (m: Made, at: P3) => { m.g.position.set(...at); return m; };
  /** Dựng một món: khối, điểm nhìn, khoảng cách máy quay. Màn hẹp có khối chữ phía trên nên món đứng thấp hoặc lệch phải */
  const recipes: Record<DecorId, (n: boolean) => { made: Made; look: T.Vector3; far: number }> = {
    neu: (n) => {
      const p = on(7, n ? 12 : 14, 0.5), made = place(neu(), p);
      made.g.scale.setScalar(1.05);
      return { made, look: V([p[0] + 0.3, p[1] + 3.3, p[2]]), far: 12.5 };
    },
    lantern: (n) => {
      const posts: P3[] = n ? [on(11, 3.4, 0.12), on(11, 7.4, 0.12), on(12, 11.4, 0.12)] : [on(11, -4.4, 0.12), on(11, 0.9, 0.12), on(12, 6.2, 0.12)], [x, y, z] = posts[1];
      return { made: lanterns(posts), look: V([x + 0.2, y + 1.7, z]), far: 14.5 };
    },
    storks: (n) => {
      const made = storks(n ? [4.6, 5.2, -1.5] : [7.5, 9.3, -7.5]);
      return { made, look: made.mid, far: 9.5 };   // máy quay bám theo đàn
    },
    bridge: (n) => {
      const a = n ? bund(2, 0.4) : bund(5, -4.4), b = n ? bund(2, 4.6) : bund(5, 0);
      return { made: bridge(a, b), look: V([(a[0] + b[0]) / 2, a[1] + 0.6, (a[2] + b[2]) / 2]), far: 9 };
    },
    buffalo: (n) => {
      const [x, y, z] = n ? on(4, 1.4, 0.5) : on(7, -0.1, 0.5), made = place(buffalo(), [x, y - 0.05, z]);
      made.g.rotation.y = -0.45;
      return { made, look: V([x + 0.3, y + 0.9, z]), far: 8.5 };
    },
  };
  const built = new Map<DecorId, Prop>();
  const get = (id: DecorId): Prop => {
    const old = built.get(id);
    if (old) return old;
    const { made, look, far } = recipes[id](narrow()), group = new T.Group();
    bake(made.g);
    if (id === "storks") made.g.traverse((o) => { o.castShadow = false; });   // bay liên tục, không vẽ lại bóng
    group.add(made.g);
    scene.add(group);
    glow();
    const prop = { group, look, far, tick: made.tick };
    built.set(id, prop);
    return prop;
  };

  return {
    get,
    /** Trả về true khi có thay đổi (cảnh cần vẽ lại) */
    show: (id: DecorId, visible: boolean, t: number) => {
      const was = built.get(id)?.group.visible ?? false;
      if (visible === was) return false;
      const p = get(id);
      p.group.visible = visible;
      p.tick(t);
      return true;
    },
    tick: (t: number) => built.forEach((p) => { if (p.group.visible) p.tick(t); }),
    setNight: (on: boolean) => { night = on; glow(); },
    dispose: () => glowMap.dispose(),
  };
}
