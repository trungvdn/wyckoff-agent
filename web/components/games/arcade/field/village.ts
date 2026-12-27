// Bảy món làng quê bày trên ruộng (docs/games.md#trang-trí-ruộng): chòi canh, guồng nước, bù nhìn, đống rơm, hoa ban, hoa đăng, cối xay gió.
// Mỗi hàm trả khối đã dựng và hàm chuyển động; chỗ đặt và góc nhìn ở `recipes` của props.ts. Màu là token `--color-field-*`.
import * as T from "three";
import { moving, V, type Kit, type Made, type P3 } from "./kit";
import { edge, hash, topOf } from "./terrain";

const TAU = Math.PI * 2;
/** Chất liệu tự sáng theo ngày đêm và quầng sáng của nó, do props.ts giữ để đổi cùng bộ màu */
export type Glowing = (name: string) => { body: T.Material; halo: T.SpriteMaterial };

export function createVillage({ lamb, mesh, ball, tube, bamboo }: Kit, mound: T.Material, glowing: Glowing) {
  const cane = lamb("bamboo"), knot = lamb("bamboo-knot"), rope = lamb("rope"), weave = lamb("weave"), straw = lamb("straw", 0.1), strawDark = lamb("straw-dark", 0.06), hat = lamb("hat", 0.08);
  const rod = (a: P3, b: P3, r: number, mat: T.Material = cane) => tube([a, b], r, r, mat, 1, 7);
  /** Gò đất thấp dưới chân món, che gốc lúa */
  const base = (r: number, h: number) => mesh(new T.SphereGeometry(r, 24, 8, 0, TAU, 0, 1.57), mound, [0, -0.02, 0], [1, h / r, 1]);
  /** Dải phẳng chạy theo đường cong, bề ngang nằm ngang mặt đất */
  const ribbon = (pts: P3[], half: number, mat: T.Material, seg = 60) => {
    const curve = new T.CatmullRomCurve3(pts.map(V), false, "centripetal"), at: number[] = [], idx: number[] = [];
    for (let i = 0; i <= seg; i++) {
      const p = curve.getPointAt(i / seg), d = curve.getTangentAt(i / seg).setY(0).normalize();
      at.push(p.x - d.z * half, p.y, p.z + d.x * half, p.x + d.z * half, p.y, p.z - d.x * half);
      if (i < seg) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    }
    const geo = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(at, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return { curve, m: mesh(geo, mat) };
  };
  const conical = (r: number, h: number) => {   // nón lá: chóp và các vòng nan
    const g = new T.Group();
    g.add(mesh(new T.ConeGeometry(r, h, 28), hat, [0, h / 2, 0]));
    for (const u of [0.02, 0.34, 0.64]) g.add(mesh(new T.TorusGeometry(r * (1 - u) + 0.004, r * 0.022, 5, 28), strawDark, [0, h * u, 0], [1, 1, 1], [Math.PI / 2, 0, 0]));
    return g;
  };

  // ---- Chòi canh: sàn tre trên bốn cọc, mái lá cọ nhiều lớp, ghế tre, thang, đèn dầu
  function watchHut(): Made {
    const g = new T.Group(), palm = [lamb("palm"), lamb("palm-dark"), lamb("thatch")], W = 1.15, D = 0.85, F = 1.15, H = 2.75;
    for (const x of [-W, W]) for (const z of [-D, D]) {
      g.add(bamboo([[x * 1.08, -0.4, z * 1.08], [x, F, z], [x, H, z]], 0.075, 0.06, 7, cane, knot));
      g.add(rod([x * 1.04, 0.25, z], [x * 0.2, F - 0.08, z], 0.035, knot));
    }
    for (const z of [-D, 0, D]) g.add(rod([-W - 0.15, F - 0.08, z], [W + 0.15, F - 0.08, z], 0.055, knot));
    for (let i = 0; i <= 22; i++) g.add(mesh(new T.CylinderGeometry(0.052, 0.052, D * 2 + 0.3, 7), i % 4 ? cane : knot, [-W - 0.08 + (i / 22) * (W * 2 + 0.16), F, 0], [1, 1, 1], [Math.PI / 2, 0, 0]));
    // Vách phên phía sau, lan can hai bên
    g.add(mesh(new T.BoxGeometry(W * 2, 0.95, 0.04), weave, [0, F + 0.5, -D]));
    for (let i = 0; i <= 10; i++) g.add(rod([-W + (i / 10) * W * 2, F, -D + 0.03], [-W + (i / 10) * W * 2, F + 0.98, -D + 0.03], 0.018, knot));
    for (const s of [-1, 1]) for (const y of [0.32, 0.62]) g.add(rod([s * W, F + y, -D], [s * W, F + y, D], 0.035));
    // Ghế tre có tựa
    for (let i = 0; i < 5; i++) g.add(rod([-0.68, F + 0.42, -0.5 + i * 0.09], [0.68, F + 0.42, -0.5 + i * 0.09], 0.042, i % 2 ? knot : cane));
    for (const y of [0.66, 0.84]) g.add(rod([-0.68, F + y, -0.58], [0.68, F + y, -0.58], 0.036));
    for (const x of [-0.6, 0.6]) g.add(rod([x, F, -0.12], [x, F + 0.42, -0.12], 0.036, knot), rod([x, F, -0.56], [x, F + 0.88, -0.6], 0.036, knot));
    const cap = conical(0.27, 0.17);   // nón để quên trên ghế
    cap.position.set(0.36, F + 0.46, -0.3);
    g.add(cap);
    // Mái: hai mặt dốc, mỗi mặt bốn lớp lá xếp gối nhau
    const leaf = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute([-0.09, 0, 0, 0.09, 0, 0, 0.075, -0.5, 0.02, -0.09, 0, 0, 0.075, -0.5, 0.02, -0.075, -0.52, 0.02, -0.075, -0.52, 0.02, 0.075, -0.5, 0.02, 0, -0.66, 0], 3));
    leaf.computeVertexNormals();
    const ridge = 3.62, run = 1.42, drop = 1.18, slope = Math.atan2(run, drop);
    for (const s of [-1, 1]) {
      const pane = mesh(new T.PlaneGeometry(W * 2 + 0.62, Math.hypot(run, drop)), palm[1], [0, ridge - drop / 2 - 0.03, (s * run) / 2]);
      pane.rotation.x = -s * slope;
      g.add(pane);
      for (let row = 0; row < 4; row++) for (let i = 0; i < 22; i++) {
        const u = 0.02 + row * 0.235, n = i + row * 40 + (s > 0 ? 0 : 500), x = -W - 0.36 + ((i + (row % 2) * 0.5) / 21.5) * (W * 2 + 0.72);
        const m = mesh(leaf, palm[Math.floor(hash(n) * 2.6)], [x, ridge - drop * u + 0.05, s * run * u], [1.15, 0.92 + hash(n + 9) * 0.22, 1]);
        m.rotation.order = "YXZ";
        m.rotation.set(-slope * 0.94, s > 0 ? 0 : Math.PI, (hash(n + 3) - 0.5) * 0.16);
        g.add(m);
      }
    }
    g.add(bamboo([[-W - 0.5, ridge + 0.06, 0], [0, ridge + 0.09, 0], [W + 0.5, ridge + 0.06, 0]], 0.07, 0.06, 8, cane, knot));
    // Thang tre tựa sàn
    for (const x of [0.35, 0.85]) g.add(rod([x, -0.35, D + 0.95], [x, F + 0.25, D + 0.12], 0.04));
    for (let i = 0; i < 5; i++) { const u = 0.2 + i * 0.17; g.add(rod([0.31, -0.35 + (F + 0.6) * u, D + 0.95 - 0.83 * u], [0.89, -0.35 + (F + 0.6) * u, D + 0.95 - 0.83 * u], 0.03, knot)); }
    // Đèn dầu treo trước hiên
    const lamp = moving(new T.Group()), { body, halo } = glowing("lamp"), h = new T.Sprite(halo);
    lamp.position.set(-0.62, H - 0.32, D + 0.02);
    h.position.set(0, -0.42, 0.1);
    h.scale.setScalar(1.5);
    lamp.add(rod([0, 0, 0], [0, -0.28, 0], 0.012, rope), mesh(new T.ConeGeometry(0.13, 0.09, 12), knot, [0, -0.29, 0]), ball([0, -0.42, 0], [0.09, 0.11, 0.09], body), mesh(new T.CylinderGeometry(0.09, 0.1, 0.05, 12), knot, [0, -0.54, 0]), h);
    g.add(lamp);
    return { g, tick: (t) => { lamp.rotation.z = Math.sin(t * 1.3) * 0.1; lamp.rotation.x = Math.sin(t) * 0.05; } };
  }

  // ---- Guồng nước: bánh xe tre quay quanh trục, ống múc nước lên máng, khe suối nhỏ có đá hai bờ
  function waterWheel(step: number, p: P3): Made {
    const g = new T.Group(), water = lamb("stream", 0.06), foam = lamb("feather", 0.2), stone = lamb("stone"), R = 1.42, Y = 1.5;
    // Suối: từ bậc trên đổ xuống, lượn dưới bánh xe, tràn qua bờ xuống bậc dưới. Tọa độ tính theo chỗ đặt `p`
    const wall = (k: number, x: number) => edge(k, p[0] + x) - p[2], y = (k: number) => topOf(k) - p[1];
    const path: P3[] = [[3.1, y(step + 1) + 0.1, wall(step + 1, 3.1) - 0.75], [2.75, y(step + 1) + 0.16, wall(step + 1, 2.75) - 0.1], [2.5, y(step) + 0.12, wall(step + 1, 2.5) + 0.42],
      [1.5, 0.08, 0.12], [0, 0.07, 0.02], [-1.3, 0.09, 0.2], [-1.75, 0.17, wall(step, -1.75) - 0.1], [-1.95, y(step - 1) + 0.1, wall(step, -1.95) + 0.45], [-2.3, y(step - 1) + 0.07, wall(step, -2.3) + 1.05]];
    const { curve, m } = ribbon(path, 0.42, water);
    g.add(m);
    for (let i = 0; i < 34; i++) {
      const u = 0.03 + (Math.floor(i / 2) / 17) * 0.94, side = i % 2 ? 1 : -1, c = curve.getPointAt(u), d = curve.getTangentAt(u).setY(0).normalize(), off = side * (0.44 + hash(i) * 0.14), r = 0.13 + hash(i + 50) * 0.13;
      g.add(mesh(new T.IcosahedronGeometry(1, 1), stone, [c.x - d.z * off, c.y - 0.02, c.z + d.x * off], [r * 1.25, r * 0.75, r], [0, hash(i + 7) * 6, 0]));
    }
    const drift = Array.from({ length: 9 }, (_, i) => { const b = moving(ball([0, 0, 0], [0.11, 0.022, 0.06], foam)); b.castShadow = false; g.add(b); return { b, u: i / 9, off: (hash(i + 3) - 0.5) * 0.4 }; });
    // Giá đỡ trục
    for (const z of [-0.52, 0.52]) {
      for (const s of [-1, 1]) g.add(bamboo([[s * 0.85, -0.3, z * 1.25], [s * 0.06, Y + 0.22, z]], 0.07, 0.055, 5, cane, knot));
      g.add(rod([-0.55, 0.45, z * 1.17], [0.55, 0.45, z * 1.17], 0.04, knot));
    }
    const wheel = moving(new T.Group());
    wheel.position.y = Y;
    wheel.add(mesh(new T.CylinderGeometry(0.075, 0.075, 1.3, 12), knot, [0, 0, 0], [1, 1, 1], [Math.PI / 2, 0, 0]), mesh(new T.CylinderGeometry(0.17, 0.17, 0.62, 14), cane, [0, 0, 0], [1, 1, 1], [Math.PI / 2, 0, 0]));
    for (const z of [-0.24, 0.24]) {
      wheel.add(mesh(new T.TorusGeometry(R, 0.042, 7, 56), cane, [0, 0, z]), mesh(new T.TorusGeometry(R * 0.62, 0.028, 6, 44), knot, [0, 0, z]));
      for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; wheel.add(rod([Math.cos(a) * 0.12, Math.sin(a) * 0.12, z * 0.8], [Math.cos(a) * R, Math.sin(a) * R, z], 0.026)); }
    }
    for (let i = 0; i < 14; i++) {   // cánh phên và ống múc nước
      const a = (i / 14) * TAU + 0.11, x = Math.cos(a), yy = Math.sin(a);
      wheel.add(mesh(new T.BoxGeometry(0.34, 0.03, 0.46), weave, [x * (R - 0.05), yy * (R - 0.05), 0], [1, 1, 1], [0, 0, a]));
      wheel.add(mesh(new T.CylinderGeometry(0.06, 0.06, 0.42, 9), i % 2 ? cane : knot, [Math.cos(a + 0.2) * (R + 0.02), Math.sin(a + 0.2) * (R + 0.02), 0.3], [1, 1, 1], [0.25, 0, a + 0.5]));
    }
    g.add(wheel);
    // Máng tre hứng nước ở đỉnh bánh xe, dẫn sang bậc trên
    const top: P3 = [-0.35, Y + R - 0.12, 0.42], out: P3 = [-2, y(step + 1) + 0.78, wall(step + 1, -2) - 0.35];
    const trough = (a: P3, b: P3) => {
      const len = V(a).distanceTo(V(b)), c = mesh(new T.CylinderGeometry(0.13, 0.13, len, 12, 1, true, Math.PI, Math.PI), cane), dir = V(b).sub(V(a)).normalize();
      c.position.copy(V(a).lerp(V(b), 0.5));
      c.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3().crossVectors(dir, new T.Vector3(0, 1, 0)).normalize(), dir, new T.Vector3().crossVectors(new T.Vector3().crossVectors(dir, new T.Vector3(0, 1, 0)).normalize(), dir)));
      return c;
    };
    g.add(trough(top, out), rod(top, out, 0.075, water));
    for (const u of [0.12, 0.62]) { const c = V(top).lerp(V(out), u); for (const s of [-1, 1]) g.add(rod([c.x + s * 0.28, -0.2, c.z], [c.x - s * 0.08, c.y + 0.12, c.z], 0.036, knot)); }
    g.add(tube([out, [out[0] - 0.22, out[1] - 0.12, out[2]], [out[0] - 0.3, y(step + 1), out[2]]], 0.07, 0.1, water, 10));
    const drip = Array.from({ length: 5 }, (_, i) => { const b = moving(ball([0, 0, 0], [0.035, 0.06, 0.035], foam)); b.castShadow = false; g.add(b); return { b, at: i / 5 }; });
    return { g, tick: (t) => {
      wheel.rotation.z = t * 0.55;
      for (const { b, u, off } of drift) {
        const k = (u + t * 0.07) % 1, c = curve.getPointAt(k), d = curve.getTangentAt(k).setY(0).normalize();
        b.position.set(c.x - d.z * off, c.y + 0.03, c.z + d.x * off);
        b.rotation.y = -Math.atan2(d.z, d.x);
      }
      for (const { b, at } of drip) { const k = (at + t * 0.9) % 1; b.position.set(-R * 0.8 - at * 0.3, Y + R * 0.55 - k * k * 1.9, 0.32 + at * 0.1); }
    } };
  }

  // ---- Bù nhìn: áo bà ba, khăn rằn, nón lá, tay rơm; cả người đung đưa theo gió
  function scarecrow(): Made {
    const g = new T.Group(), man = moving(new T.Group()), shirt = lamb("ba-ba", 0.12), shirtDark = lamb("ba-ba-dark", 0.08), scarf = lamb("feather", 0.12), ink = lamb("ink-3d"), patch = lamb("trim", 0.1);
    g.add(base(0.75, 0.24), bamboo([[0, -0.3, 0], [0, 0.95, 0]], 0.06, 0.055, 4, cane, knot), man);
    man.position.y = 0.55;   // tâm lắc
    const tuft = (at: P3, dir: P3, n: number, len: number, spread: number) => {
      for (let i = 0; i < n; i++) {
        const a = hash(i + at[0] * 7) * TAU, r = spread * (0.35 + hash(i + 20) * 0.65), l = len * (0.75 + hash(i + 40) * 0.4);
        const side = dir[0] ? [0, Math.cos(a) * r, Math.sin(a) * r] : [Math.cos(a) * r, 0, Math.sin(a) * r];
        man.add(tube([at, [at[0] + dir[0] * l + side[0], at[1] + dir[1] * l + side[1], at[2] + side[2]]], 0.02, 0.012, i % 3 ? straw : strawDark, 1, 4));
      }
    };
    // Thân áo xòe tà, viền nẹp và cúc
    const cut = [[0.2, 0], [0.36, 0.02], [0.33, 0.3], [0.285, 0.62], [0.27, 0.82], [0.16, 0.94], [0.08, 0.97]].map(([r, y]) => new T.Vector2(r, y));
    man.add(mesh(new T.LatheGeometry(cut, 22), shirt, [0, 0.32, 0], [1, 1, 0.72]));
    man.add(tube([[0, 1.22, 0.16], [0, 0.95, 0.215], [0, 0.6, 0.24], [0, 0.34, 0.265]], 0.022, 0.022, shirtDark, 14, 5));
    for (const y of [1.08, 0.88, 0.68, 0.5]) man.add(ball([0.035, y, 0.235], [0.022, 0.022, 0.016], scarf));
    man.add(mesh(new T.BoxGeometry(0.17, 0.15, 0.02), patch, [-0.17, 0.55, 0.225], [1, 1, 1], [-0.06, -0.5, 0.14]));
    for (const s of [-1, 1]) {
      man.add(tube([[s * 0.16, 1.17, 0], [s * 0.5, 1.13, 0.02], [s * 0.88, 1.07, 0.03]], 0.13, 0.17, shirt, 12, 12), mesh(new T.TorusGeometry(0.165, 0.02, 6, 18), shirtDark, [s * 0.88, 1.07, 0.03], [1, 1, 1], [0, Math.PI / 2, 0]));
      tuft([s * 0.86, 1.07, 0.03], [s, -0.1, 0], 14, 0.3, 0.13);
    }
    man.add(rod([-1.2, 1.09, -0.02], [1.2, 1.09, -0.02], 0.035, knot));
    tuft([0, 0.34, 0], [0, -1, 0], 26, 0.4, 0.3);
    // Đầu vải bố, mắt cúc, miệng khâu, khăn rằn quấn cổ
    man.add(ball([0, 1.52, 0], [0.235, 0.25, 0.225], lamb("burlap", 0.12)), ball([-0.085, 1.54, 0.2], [0.03, 0.034, 0.02], ink), ball([0.085, 1.54, 0.2], [0.03, 0.034, 0.02], ink));
    man.add(tube([[-0.1, 1.43, 0.195], [0, 1.395, 0.215], [0.1, 1.43, 0.195]], 0.011, 0.011, ink, 10, 5), ball([-0.14, 1.46, 0.172], [0.036, 0.024, 0.014], lamb("ban-heart", 0.15)), ball([0.14, 1.46, 0.172], [0.036, 0.024, 0.014], lamb("ban-heart", 0.15)));
    tuft([0, 1.36, 0], [0, -1, 0], 12, 0.12, 0.2);
    man.add(mesh(new T.TorusGeometry(0.17, 0.062, 9, 24), scarf, [0, 1.29, 0], [1, 1, 1.15], [Math.PI / 2, 0, 0]));
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; man.add(mesh(new T.TorusGeometry(0.066, 0.01, 4, 10), ink, [Math.cos(a) * 0.17, 1.29, Math.sin(a) * 0.17], [1, 1, 1], [0, -a, 0])); }
    const tails = [-0.05, 0.07].map((x, k) => {
      const tail = moving(new T.Group());
      tail.position.set(x, 1.26, 0.22);
      tail.add(mesh(new T.BoxGeometry(0.11, 0.36 + k * 0.08, 0.02), scarf, [0, -0.18 - k * 0.04, 0]));
      for (let i = 0; i < 4; i++) tail.add(mesh(new T.BoxGeometry(0.112, 0.022, 0.024), ink, [0, -0.09 - i * 0.085, 0]));
      man.add(tail);
      return tail;
    });
    const top = conical(0.52, 0.34);
    top.position.set(0, 1.62, 0);
    top.rotation.set(0.06, 0, -0.1);
    man.add(top);
    return { g, tick: (t) => {
      man.rotation.z = Math.sin(t * 1.1) * 0.055 + Math.sin(t * 2.3) * 0.018;
      man.rotation.y = Math.sin(t * 0.7) * 0.12;
      tails.forEach((q, i) => { q.rotation.z = Math.sin(t * 2.2 + i) * 0.16; q.rotation.x = -0.14 + Math.sin(t * 1.7 + i * 2) * 0.14; });
    } };
  }

  // ---- Đống rơm: ụ tròn quanh cọc giữa, sợi rơm phủ xuống, hai bó rơm dưới chân
  function haystack(): Made {
    const g = new T.Group(), strand = new T.BoxGeometry(0.036, 1, 0.022), up = new T.Vector3(0, 1, 0), tones = [straw, strawDark, lamb("straw-pale", 0.12)];
    const prof = [[1.12, 0], [1.24, 0.22], [1.27, 0.5], [1.17, 0.9], [0.95, 1.32], [0.63, 1.7], [0.3, 1.96], [0.08, 2.1]].map(([r, y]) => new T.Vector2(r, y)), curve = new T.SplineCurve(prof);
    g.add(base(1.85, 0.3));
    const pile = new T.Group();
    pile.position.y = 0.16;
    pile.add(mesh(new T.LatheGeometry(curve.getPoints(24), 40), straw), bamboo([[0, 1.9, 0], [0.02, 2.5, 0]], 0.05, 0.04, 3, cane, knot));
    for (let i = 0; i < 1100; i++) {
      const u = hash(i) ** 0.8 * 0.96, a = hash(i + 700) * TAU, q = curve.getPoint(1 - u), d = curve.getTangent(1 - u), dir = new T.Vector3(Math.cos(a) * d.x, d.y, Math.sin(a) * d.x).normalize(), r = q.x + 0.012 + hash(i + 90) * 0.03;
      const m = mesh(strand, tones[i % 5 === 0 ? 1 : i % 3 === 0 ? 2 : 0], [Math.cos(a) * r, Math.max(0.12, q.y), Math.sin(a) * r], [1, 0.34 + hash(i + 300) * 0.3, 1]);
      m.quaternion.setFromUnitVectors(up, dir).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), (hash(i + 40) - 0.5) * 0.5));
      pile.add(m);
    }
    for (let i = 0; i < 26; i++) pile.add(mesh(strand, tones[i % 3], [Math.cos(i * 0.24) * 0.1, 2.08, Math.sin(i * 0.24) * 0.1], [1, 0.32, 1], [Math.sin(i * 1.7) * 0.75, i, Math.cos(i * 1.3) * 0.75]));
    // Rơm rơi quanh chân
    for (let i = 0; i < 70; i++) { const a = hash(i + 210) * TAU, r = 1.2 + hash(i + 260) * 0.42; pile.add(mesh(strand, tones[i % 3], [Math.cos(a) * r, 0.06 + (1.6 - r) * 0.12, Math.sin(a) * r], [1, 0.38, 1], [Math.PI / 2, hash(i) * 6, 0])); }
    const sheaf = (x: number, z: number, lean: number) => {
      const s = new T.Group();
      for (let i = 0; i < 40; i++) { const a = hash(i + 12) * TAU, r = Math.sqrt(hash(i + 60)) * 0.13; s.add(tube([[Math.cos(a) * r * 1.7, 0, Math.sin(a) * r * 1.7], [Math.cos(a) * r * 0.8, 0.42, Math.sin(a) * r * 0.8], [Math.cos(a) * r * 2.6, 0.95 + hash(i) * 0.14, Math.sin(a) * r * 2.6]], 0.024, 0.014, tones[i % 3], 4, 4)); }
      s.add(mesh(new T.TorusGeometry(0.13, 0.03, 6, 16), rope, [0, 0.42, 0], [1, 1, 1], [Math.PI / 2, 0, 0]));
      s.position.set(x, 0.1, z);
      s.rotation.set(-0.14, 0, lean);
      return s;
    };
    pile.add(sheaf(1.42, 0.42, 0.16), sheaf(-1.3, 0.72, -0.1));
    g.add(pile);
    return { g, tick: () => {} };
  }

  // ---- Khóm hoa ban: nhiều thân từ một gốc, hoa trắng năm cánh họng hồng tím, vài cánh bay theo gió
  function banFlower(): Made {
    const g = new T.Group(), crown = moving(new T.Group()), bark = lamb("bark"), white = lamb("ban", 0.3), heart = lamb("ban-heart", 0.25), green = lamb("bamboo-leaf", 0.08), z = new T.Vector3(0, 0, 1);
    const stems: P3[][] = [[[0, 0, 0], [-0.3, 0.7, 0.05], [-0.95, 1.5, 0.1]], [[0.05, 0, 0], [0.05, 0.9, -0.05], [-0.15, 2, -0.1]], [[0.1, 0, 0.05], [0.42, 0.75, 0.05], [1.02, 1.62, 0]], [[0, 0, 0.05], [0.12, 0.6, 0.3], [0.36, 1.25, 0.6]], [[-0.05, 0, 0], [-0.2, 0.7, -0.3], [-0.45, 1.6, -0.55]], [[0.08, 0, 0], [0.3, 0.9, -0.2], [0.62, 2.1, -0.3]]];
    g.add(base(0.95, 0.26));
    for (const s of stems) crown.add(tube(s, 0.085, 0.03, bark, 14, 7));
    const petal = new T.Shape();
    petal.moveTo(0, 0.02); petal.bezierCurveTo(0.075, 0.06, 0.1, 0.17, 0.02, 0.24); petal.bezierCurveTo(-0.085, 0.2, -0.075, 0.07, 0, 0.02);
    const petalGeo = new T.ShapeGeometry(petal, 5);
    const blobs: [number, number, number, number][] = [[-0.95, 1.55, 0.1, 0.52], [-0.15, 2.1, -0.1, 0.62], [1, 1.68, 0, 0.52], [0.36, 1.35, 0.6, 0.46], [-0.45, 1.65, -0.5, 0.5], [0.6, 2.15, -0.3, 0.54], [-0.4, 1.35, 0.45, 0.4]];
    let n = 0;
    for (const [bx, by, bz, r] of blobs) for (let i = 0; i < 26; i++, n++) {
      const cy = 1 - 1.65 * ((i + 0.5) / 26), a = i * 2.4 + bx * 5, ring = Math.sqrt(1 - cy * cy), dir = new T.Vector3(Math.cos(a) * ring, cy, Math.sin(a) * ring);
      const at = new T.Vector3(bx, by, bz).addScaledVector(dir, r * (0.82 + hash(n) * 0.3));
      if (i % 4 === 1) {   // lá ban: hai thùy tròn
        const l = new T.Group();
        for (const s of [-1, 1]) l.add(mesh(new T.CircleGeometry(0.115, 9), green, [s * 0.07, 0, 0], [0.85, 1.25, 1], [0, s * 0.3, s * -0.2]));
        l.position.copy(at).addScaledVector(dir, -0.09);
        l.quaternion.setFromUnitVectors(z, dir);
        crown.add(l);
        continue;
      }
      const f = new T.Group(), size = 0.82 + hash(n + 33) * 0.42;
      for (let k = 0; k < 5; k++) f.add(mesh(petalGeo, white, [0, 0, 0], [1, 1, 1], [0, 0, (k / 5) * TAU + 0.3]));
      f.children.forEach((c, k) => { c.position.z = 0.012 * (k % 2); });
      f.add(mesh(new T.CircleGeometry(0.052, 7), heart, [0, 0, 0.022]));
      f.position.copy(at);
      f.quaternion.setFromUnitVectors(z, dir.lerp(new T.Vector3(0.05, 0.25, 0.8), 0.35).normalize());
      f.rotateZ(hash(n + 5) * 6);
      f.scale.setScalar(size);
      crown.add(f);
    }
    g.add(crown);
    for (let i = 0; i < 16; i++) { const a = hash(i + 80) * TAU, r = 0.35 + hash(i + 90) * 0.5; g.add(mesh(petalGeo, white, [Math.cos(a) * r, 0.27 - r * r * 0.22, Math.sin(a) * r], [0.7, 0.7, 0.7], [-1.5, 0, a])); }
    const fall = Array.from({ length: 7 }, (_, i) => { const b = moving(mesh(petalGeo, white, [0, 0, 0], [0.62, 0.62, 0.62])); b.castShadow = false; g.add(b); return { b, i }; });
    return { g, tick: (t) => {
      crown.rotation.z = Math.sin(t * 0.8) * 0.014;
      for (const { b, i } of fall) {   // mỗi cánh rơi 7 giây rồi bắt đầu lại từ tán
        const k = (t / 7 + i * 0.37) % 1, x0 = -0.9 + hash(i) * 1.8;
        b.visible = k < 0.86;
        b.position.set(x0 + k * 1.5 + Math.sin(t * 1.4 + i) * 0.22, 1.7 - k * 1.75 + hash(i + 4) * 0.4, 0.5 + hash(i + 8) * 0.5 + Math.cos(t * 1.1 + i) * 0.15);
        b.rotation.set(t * 1.3 + i, t * 0.9 + i * 2, t * 0.7);
      }
    } };
  }

  // ---- Hoa đăng: mương nước chạy dọc mép bậc, bảy đèn hoa sen trôi chậm
  function floatLanterns(step: number, x0: number, x1: number): Made {
    const g = new T.Group(), water = lamb("stream", 0.06), seg = 44, y = topOf(step), pink = glowing("lotus"), pale = glowing("lotus-pale"), core = glowing("lamp");
    const strip = (rows: [number, number][], mat: T.Material) => {   // mỗi hàng: lệch theo z so với mép bậc, cao so với mặt bậc
      const at: number[] = [], idx: number[] = [], n = rows.length;
      for (let i = 0; i <= seg; i++) for (const [dz, dy] of rows) { const x = x0 + ((x1 - x0) * i) / seg; at.push(x, y + dy, edge(step, x) + dz); }
      for (let i = 0; i < seg; i++) for (let q = 0; q < n - 1; q++) { const a = i * n + q; idx.push(a, a + 1, a + n, a + n, a + 1, a + n + 1); }
      const geo = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(at, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      return mesh(geo, mat);
    };
    g.add(strip([[0.74, -0.9], [0.62, 0.12], [0.55, 0.24], [0.45, 0.24], [0.38, 0.1]], mound), strip([[-0.38, 0.1], [-0.45, 0.24], [-0.55, 0.24], [-0.68, -0.2]], mound), strip([[0.4, 0.15], [-0.4, 0.15]], water));
    for (const x of [x0, x1]) {   // hai đầu mương: phên chắn và cọc tre
      const z = edge(step, x);
      for (const dz of [-0.5, 0.5]) g.add(rod([x, y - 0.5, z + dz], [x, y + 0.52, z + dz], 0.05));
      for (let i = 0; i < 4; i++) g.add(rod([x, y - 0.1 + i * 0.13, z - 0.5], [x, y - 0.1 + i * 0.13, z + 0.5], 0.042, i % 2 ? knot : cane));
    }
    const petal = new T.Shape();
    petal.moveTo(-0.05, 0); petal.bezierCurveTo(-0.13, 0.1, -0.09, 0.24, 0, 0.32); petal.bezierCurveTo(0.09, 0.24, 0.13, 0.1, 0.05, 0);
    const petalGeo = new T.ShapeGeometry(petal, 6);
    const boats = Array.from({ length: 7 }, () => {
      const b = moving(new T.Group()), h = new T.Sprite(pink.halo);
      b.add(mesh(new T.CylinderGeometry(0.2, 0.15, 0.06, 14), lamb("bamboo-leaf", 0.1), [0, 0.03, 0]));
      for (const [n, r, tilt, s, at] of [[9, 0.15, 0.95, 1, 0], [7, 0.1, 0.45, 0.95, 0.2]]) for (let k = 0; k < n; k++) {
        const a = (k / n) * TAU + at, m = mesh(petalGeo, n === 9 ? pink.body : pale.body, [Math.cos(a) * r, 0.05, Math.sin(a) * r], [s, s, s]);
        m.rotation.order = "YXZ";
        m.rotation.set(tilt, Math.PI / 2 - a, 0);
        b.add(m);
      }
      b.add(mesh(new T.CylinderGeometry(0.045, 0.05, 0.14, 10), lamb("feather", 0.4), [0, 0.12, 0]), ball([0, 0.25, 0], [0.036, 0.075, 0.036], core.body), h);
      h.position.set(0, 0.26, 0.12);
      h.scale.setScalar(1.35);
      g.add(b);
      return b;
    });
    return { g, tick: (t) => boats.forEach((b, i) => {
      const u = ((i + 0.5) / 7 + t * 0.011) % 1, x = x0 + 0.35 + (x1 - x0 - 0.7) * u;
      b.position.set(x, y + 0.16 + Math.sin(t * 1.5 + i * 1.3) * 0.012, edge(step, x) + Math.sin(i * 2.1) * 0.12);
      b.rotation.set(Math.sin(t * 1.2 + i) * 0.05, t * 0.12 + i, Math.cos(t * 1.4 + i) * 0.05);
      b.scale.setScalar(1.05 * Math.min(1, u * 14, (1 - u) * 14));   // hiện dần ở đầu mương, tắt dần ở cuối
    }) };
  }

  // ---- Cối xay gió: tháp bốn chân tre giằng chéo, tám cánh phên quay đón gió, đuôi lái
  function windmill(): Made {
    const g = new T.Group(), H = 3.7, foot = 0.95, neck = 0.2, leg = (sx: number, sz: number, u: number): P3 => { const r = foot + (neck - foot) * u; return [sx * r, H * u, sz * r]; };
    g.add(base(1.6, 0.4));
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    corners.forEach(([sx, sz], i) => {
      const [tx, tz] = corners[(i + 1) % 4];
      g.add(bamboo([leg(sx, sz, -0.08), leg(sx, sz, 1)], 0.085, 0.055, 9, cane, knot));
      for (const u of [0.26, 0.52, 0.76]) g.add(rod(leg(sx, sz, u), leg(tx, tz, u), 0.04, knot));
      for (const [a, b] of [[0, 0.26], [0.26, 0.52], [0.52, 0.76]]) g.add(rod(leg(sx, sz, a + 0.02), leg(tx, tz, b), 0.026));
    });
    g.add(mesh(new T.CylinderGeometry(0.34, 0.34, 0.08, 16), knot, [0, H, 0]));
    const head = moving(new T.Group()), blades = moving(new T.Group());
    head.position.y = H + 0.24;
    head.add(mesh(new T.CylinderGeometry(0.1, 0.1, 1.5, 12), cane, [0, 0, -0.05], [1, 1, 1], [Math.PI / 2, 0, 0]), mesh(new T.CylinderGeometry(0.16, 0.2, 0.34, 14), knot, [0, -0.08, 0]), rod([0, 0, -0.7], [0, 0.06, -1.75], 0.045));
    const vane = new T.Shape([[0, -0.1], [0.75, -0.42], [0.62, 0], [0.75, 0.46], [0, 0.12]].map(([x, y]) => new T.Vector2(x, y)));
    head.add(mesh(new T.ShapeGeometry(vane), lamb("silk-red", 0.14), [0, 0.06, -1.6], [1, 1, 1], [0, Math.PI / 2, 0]));
    blades.position.z = 0.72;
    blades.add(ball([0, 0, 0.06], [0.2, 0.2, 0.17], lamb("trim", 0.25)), mesh(new T.TorusGeometry(1.02, 0.024, 6, 48), knot));
    const L = 1.85, sail = new T.Shape([[0.02, 0.36], [0.3, 0.46], [0.4, L - 0.06], [0.02, L]].map(([x, y]) => new T.Vector2(x, y))), sailGeo = new T.ShapeGeometry(sail);
    for (let i = 0; i < 8; i++) {
      const b = new T.Group();
      b.add(rod([0, 0, 0], [0, L + 0.05, 0], 0.036), mesh(sailGeo, lamb("weave", 0.16), [0, 0, 0.01], [1, 1, 1], [0, 0.32, 0]));
      for (let k = 0; k < 6; k++) { const y = 0.5 + k * 0.25; b.add(rod([0, y, 0.02], [0.3 + k * 0.012, y + 0.02, -0.08], 0.016, knot)); }
      b.add(rod([0.29, 0.46, -0.075], [0.385, L - 0.06, -0.105], 0.02, knot));
      b.rotation.z = (i / 8) * TAU;
      blades.add(b);
    }
    head.add(blades);
    g.add(head);
    return { g, tick: (t) => {
      blades.rotation.z = -t * 0.9;
      head.rotation.y = 0.22 + Math.sin(t * 0.23) * 0.16;
    } };
  }

  return { watchHut, waterWheel, scarecrow, haystack, banFlower, floatLanterns, windmill };
}
