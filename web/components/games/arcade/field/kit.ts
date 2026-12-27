// Bộ dựng khối dùng chung cho món bày trên ruộng (props.ts, village.ts): chất liệu theo token, khối cầu, ống cong, cây tre, và `bake` gộp
// khối đứng yên cùng chất liệu để máy yếu vẽ ít lượt.
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Color } from "./flora";

export type P3 = [number, number, number];
export type Made = { g: T.Group; tick: (t: number) => void };

export const V = (p: P3) => new T.Vector3(...p);
/** Đánh dấu nút tự chuyển động: `bake` không gộp nó vào khối cha */
export const moving = <O extends T.Object3D>(o: O) => { o.userData.moves = true; return o; };

/** Gộp các lưới đứng yên cùng chất liệu dưới `root` thành một; mỗi nút chuyển động được gộp riêng bên trong nó */
export function bake(root: T.Object3D) {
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

export type Kit = ReturnType<typeof createKit>;
export function createKit(color: Color) {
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
  return { lamb, mesh, ball, tube, bamboo };
}
