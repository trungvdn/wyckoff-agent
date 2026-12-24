// Cây, chòi canh và người gieo hạt trên ruộng (docs/games.md#ruộng-bậc-thang). Mỗi cấp bậc một loài và một màu, cùng loài với huy hiệu
// (art/emblems.ts): hạt nứt vỏ, mầm hai lá, đào nở hoa, phượng vĩ, cây đa vàng treo đèn lồng.
import * as T from "three";

type P3 = [number, number, number];
/** Một khối tán lá: tâm x, y, z và bán kính */
type Blob = [number, number, number, number];
export type Color = (name: string) => T.Color;

/** Cây mốc của từng cấp: hoành độ, tỉ lệ, nửa bề rộng tán và độ cao đặt nhãn, cỡ gò đất, bán kính vòng sáng */
export const MILESTONES = [
  { x: 7.4, scale: 1.05, half: 0.75, mid: 0.6, mound: 0.75, ring: 1.05 },
  { x: 7.6, scale: 1.1, half: 1.35, mid: 0.8, mound: 0.75, ring: 1.05 },
  { x: 7.6, scale: 1.2, half: 1.35, mid: 1.3, mound: 0.9, ring: 1.25 },
  { x: 10.4, scale: 1.05, half: 2.4, mid: 2, mound: 1.2, ring: 1.7 },
  { x: 5.6, scale: 1.12, half: 3.6, mid: 2.6, mound: 2, ring: 2.7 },
] as const;

const PEACH: Blob[] = [[0, 1.95, 0, 0.66], [0.62, 1.6, 0.1, 0.5], [-0.6, 1.5, 0, 0.52], [0.1, 1.5, 0.45, 0.46]];
const FLAME: Blob[] = [[0, 2.75, 0, 0.8], [1, 2.5, 0.1, 0.7], [-1, 2.45, 0, 0.72], [1.75, 2.2, 0, 0.5], [-1.75, 2.15, 0, 0.52], [0.2, 2.4, 0.7, 0.62]];
const BANYAN: Blob[] = [[0, 3.8, 0, 1.3], [1.5, 3.2, 0.1, 1.08], [-1.5, 3.1, 0, 1.12], [0.4, 3, 0.9, 0.95], [-0.6, 3.3, -0.7, 1], [2.6, 2.6, 0, 0.8], [-2.6, 2.5, 0, 0.82]];
const FAR: Blob[] = [[0, 1.5, 0, 0.72], [0.55, 1.15, 0, 0.5], [-0.5, 1.05, 0.1, 0.5]];

export function createFlora(color: Color, rnd: () => number) {
  const dummy = new T.Object3D(), dir = new T.Vector3();
  const bark = new T.MeshLambertMaterial({ color: color("bark") });
  /** Vật liệu tự sáng nhẹ để cây mốc vẫn rõ màu ban đêm */
  const lit = (name: string, glow = 0.16) => new T.MeshLambertMaterial({ side: T.DoubleSide, color: color(name), emissive: color(name), emissiveIntensity: glow });
  const farLeaf = new T.MeshLambertMaterial({ side: T.DoubleSide });

  const leaf = new T.BufferGeometry();
  leaf.setAttribute("position", new T.Float32BufferAttribute([0, -1, 0, 0.55, 0, 0.12, 0, 1, 0, 0, -1, 0, 0, 1, 0, -0.55, 0, 0.12], 3));
  leaf.computeVertexNormals();

  const tube = (pts: P3[], segments: number, radius: number, mat: T.Material) =>
    new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p))), segments, radius, 6), mat);
  const ball = (at: P3, size: P3, mat: T.Material) => {
    const m = new T.Mesh(new T.SphereGeometry(1, 20, 14), mat);
    m.position.set(...at);
    m.scale.set(...size);
    m.castShadow = true;
    return m;
  };
  const box = (size: P3, mat: T.Material, at: P3) => {
    const m = new T.Mesh(new T.BoxGeometry(...size), mat);
    m.position.set(...at);
    m.castShadow = true;
    return m;
  };

  /** Thân cong thuôn dần, cành tới từng khối tán, tán ghép từ lá rời */
  function tree(blobs: Blob[], height: number, radius: number, leafSize: number, density: number, mat: T.Material) {
    const g = new T.Group();
    const curve = new T.CatmullRomCurve3([[0, -0.1, 0], [radius * 1.2, height * 0.35, 0], [-radius, height * 0.7, 0.05], [0, height, 0]].map(([x, y, z]) => new T.Vector3(x, y, z)));
    const trunk = new T.TubeGeometry(curve, 12, radius, 7), pos = trunk.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = Math.min(1, Math.max(pos.getY(i), 0) / height), c = curve.getPoint(y), taper = 1.55 - y * 0.95;
      pos.setX(i, c.x + (pos.getX(i) - c.x) * taper);
      pos.setZ(i, c.z + (pos.getZ(i) - c.z) * taper);
    }
    trunk.computeVertexNormals();
    const body = new T.Mesh(trunk, bark);
    body.castShadow = true;
    g.add(body);
    for (const [x, y, z] of blobs) {
      if (y > height * 0.6) g.add(new T.Mesh(new T.TubeGeometry(new T.LineCurve3(new T.Vector3(0, height * 0.6, 0), new T.Vector3(x * 0.8, y, z * 0.8)), 1, radius * 0.4, 5), bark));
    }
    const count = (r: number) => Math.round(density * r * r);
    const leaves = new T.InstancedMesh(leaf, mat, blobs.reduce((a, b) => a + count(b[3]), 0)), shade = new T.Color();
    let n = 0;
    for (const [x, y, z, r] of blobs) {
      for (let i = 0; i < count(r); i++) {
        dir.set(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize();
        const q = r * (0.68 + 0.36 * rnd()), p = dummy.position;
        p.set(x + dir.x * q, y + dir.y * q * 0.78, z + dir.z * q);
        dummy.lookAt(p.x + dir.x * 2, p.y + dir.y * 2 + 0.6, p.z + dir.z * 2);
        dummy.rotateZ(rnd() * 6.28);
        dummy.rotateX(rnd() - 0.5);
        dummy.scale.setScalar(leafSize * (0.7 + rnd() * 0.6));
        dummy.updateMatrix();
        leaves.setMatrixAt(n, dummy.matrix);
        leaves.setColorAt(n++, shade.setScalar(0.62 + 0.4 * (dir.y * 0.5 + 0.5) + rnd() * 0.14));
      }
    }
    leaves.castShadow = true;
    g.add(leaves);
    return g;
  }

  /** Hoa điểm trên mặt tán */
  function bloom(g: T.Group, blobs: Blob[], name: string, perBlob: number, size: number) {
    const mat = new T.MeshLambertMaterial({ color: color(name), emissive: color(name), emissiveIntensity: 0.35 });
    const im = new T.InstancedMesh(new T.OctahedronGeometry(size, 0), mat, blobs.length * perBlob);
    let n = 0;
    for (const [x, y, z, r] of blobs) {
      for (let i = 0; i < perBlob; i++) {
        dir.set(rnd() * 2 - 1, rnd() * 1.6 - 0.6, rnd() * 2 - 0.6).normalize();
        dummy.position.set(x + dir.x * r * 1.04, y + dir.y * r * 0.82, z + dir.z * r * 1.04);
        dummy.rotation.set(rnd() * 3, rnd() * 3, 0);
        dummy.scale.setScalar(0.7 + rnd() * 0.7);
        dummy.updateMatrix();
        im.setMatrixAt(n++, dummy.matrix);
      }
    }
    g.add(im);
    return g;
  }

  function seedling() {
    const g = new T.Group(), shell = ball([0, 0.42, 0], [0.44, 0.56, 0.44], lit("seed", 0.12));
    shell.rotation.z = -0.25;
    g.add(shell, tube([[0.14, 0.98, 0.1], [0.02, 0.8, 0.33], [0.16, 0.62, 0.42], [0, 0.42, 0.46]], 12, 0.03, lit("seed-crack", 0.05)),
      tube([[0.12, 0.9, 0], [0.12, 1.15, 0], [0.26, 1.3, 0]], 8, 0.045, lit("shoot", 0.25)), ball([0.32, 1.33, 0], [0.13, 0.08, 0.08], lit("shoot", 0.35)));
    return g;
  }

  function sprout() {
    const g = new T.Group(), shape = new T.Shape(), dark = lit("sprout-2", 0.18);
    shape.moveTo(0, 0);
    shape.bezierCurveTo(0.15, 0.5, 0.65, 0.62, 1.15, 0.42);
    shape.bezierCurveTo(1.05, -0.1, 0.5, -0.32, 0, 0);
    const blade = new T.ExtrudeGeometry(shape, { depth: 0.05, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 14 });
    g.add(tube([[0, 0, 0], [0.05, 0.5, 0], [0, 1, 0]], 10, 0.065, dark));
    for (const [side, mat] of [[1, dark], [-1, lit("sprout-1", 0.22)]] as const) {
      const m = new T.Mesh(blade, mat);
      m.position.y = 0.96;
      m.scale.x = side;
      m.rotation.x = -0.35;
      m.castShadow = true;
      g.add(m);
    }
    return g;
  }

  function banyan() {
    const g = tree(BANYAN, 2.7, 0.36, 0.19, 430, lit("banyan", 0.2));
    [-2.3, -1.6, -1, 1, 1.7, 2.4].forEach((x, i) => g.add(box([0.07, 2.3, 0.07], bark, [x, 1.15, 0.15 * (i % 3) - 0.1])));
    const lantern = new T.MeshBasicMaterial({ color: color("lantern"), fog: false });
    for (const [x, y] of [[-2.7, 1.55], [-1.3, 1.85], [0.5, 1.75], [1.4, 1.5], [2.75, 1.7]]) {
      g.add(ball([x, y, 0.7], [0.17, 0.21, 0.17], lantern), box([0.02, 0.6, 0.02], bark, [x, y + 0.45, 0.7]));
    }
    return g;
  }

  /** Chòi canh ruộng; `window` và `glow` đổi theo bộ màu */
  function hut() {
    const g = new T.Group(), wood = new T.MeshLambertMaterial({ color: color("wood") });
    for (const x of [-0.5, 0.5]) for (const z of [-0.35, 0.35]) g.add(box([0.07, 0.8, 0.07], wood, [x, 0.3, z]));
    const pane = new T.MeshBasicMaterial({ fog: false }), glow = new T.PointLight(color("lamp"), 0, 7, 1.6);
    glow.position.set(0.3, 1.1, 1);
    const roof = new T.Mesh(new T.ExtrudeGeometry(new T.Shape([new T.Vector2(-0.85, 0), new T.Vector2(0.85, 0), new T.Vector2(0, 0.72)]), { depth: 1.4, bevelEnabled: false }),
      new T.MeshLambertMaterial({ color: color("thatch") }));
    roof.position.set(-0.7, 1.18, 0);
    roof.rotation.y = Math.PI / 2;
    roof.castShadow = true;
    g.add(box([1.25, 0.07, 0.95], wood, [0, 0.6, 0]), box([1.05, 0.6, 0.75], new T.MeshLambertMaterial({ color: color("hut") }), [0, 0.92, 0]),
      box([0.3, 0.3, 0.02], pane, [0.2, 0.95, 0.385]), box([0.24, 0.5, 0.02], wood, [-0.25, 0.86, 0.385]), roof, glow);
    g.rotation.y = 0.35;
    g.scale.setScalar(1.15);
    return { group: g, pane, glow };
  }

  /** Người gieo hạt đội nón lá */
  function farmer() {
    const g = new T.Group(), cloth = new T.MeshLambertMaterial({ color: color("cloth") }), wood = new T.MeshLambertMaterial({ color: color("wood") });
    const body = new T.Mesh(new T.CapsuleGeometry(0.13, 0.28, 4, 10), cloth);
    body.position.y = 0.42;
    const head = new T.Mesh(new T.SphereGeometry(0.1, 12, 10), new T.MeshLambertMaterial({ color: color("skin") }));
    head.position.y = 0.76;
    const hat = new T.Mesh(new T.ConeGeometry(0.27, 0.19, 20), new T.MeshLambertMaterial({ color: color("hat") }));
    hat.position.y = 0.88;
    body.castShadow = head.castShadow = hat.castShadow = true;
    const arm = box([0.06, 0.32, 0.06], cloth, [0.17, 0.46, 0.05]);
    arm.rotation.z = 0.7;
    g.add(body, head, hat, arm, box([0.07, 0.3, 0.07], wood, [-0.06, 0.13, 0]), box([0.07, 0.3, 0.07], wood, [0.07, 0.13, 0]));
    g.scale.setScalar(1.25);
    return { group: g, arm };
  }

  const species = [seedling, sprout,
    () => bloom(tree(PEACH, 1.5, 0.1, 0.14, 560, lit("peach")), PEACH, "petal", 26, 0.05),
    () => bloom(tree(FLAME, 2.1, 0.17, 0.16, 500, lit("flame")), FLAME, "stamen", 16, 0.055), banyan];

  return { landmark: (i: number) => species[i](), farTree: () => tree(FAR, 1.2, 0.09, 0.17, 330, farLeaf), farLeaf, hut, farmer };
}
