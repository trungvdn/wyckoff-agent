// Đèn, bục tròn và ảnh nhỏ của Studio nhân vật (#86, docs/contests.md#nhân-vật). Nhập three trực tiếp: chỉ nạp bằng
// `import()` trong component client.
import * as THREE from "three";
import { ACCS, OUTFITS, STYLES, type Avatar } from "@/lib/avatar";
import { AVATAR_SCALE, buildAvatar, type AvatarRig } from "./buildAvatar";

export type ThumbKey = "style" | "outfit" | "acc";

export function addStudioLights(scene: THREE.Scene): void {
  scene.add(new THREE.HemisphereLight(0xfff6ea, 0xc9d9ff, 1.48));
  for (const [x, y, z, color, power] of [
    [-4, 6, 5, 0xffeed7, 2.12], [4, 2, 2, 0xd0e5ff, 0.72], [3, 4, -4, 0x45fff1, 4], [-3, 2, -3, 0xffd689, 2.1],
  ]) {
    const l = new THREE.DirectionalLight(color, power);
    l.position.set(x, y, z);
    scene.add(l);
  }
}

/** Bục tròn hai tầng, viền sáng xanh ngọc */
export function buildStand(): THREE.Group {
  const g = new THREE.Group();
  const cyl = (color: string, y: number, top: number, bottom: number, h: number, metalness: number) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, h, 64), new THREE.MeshStandardMaterial({ color, metalness, roughness: 0.31 }));
    m.position.y = y;
    g.add(m);
  };
  cyl("#112932", -0.155, 1.64, 1.59, 0.27, 0.46);
  cyl("#203940", -0.04, 1.58, 1.65, 0.08, 0.4);
  for (const [r, y, color, w] of [[1.64, -0.085, "#3fffe0", 0.017], [1.61, -0.24, "#15987d", 0.009], [1.5, 0.006, "#3ecab9", 0.008], [1.32, 0.006, "#336661", 0.004]] as const) {
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, w, 10, 64), new THREE.MeshBasicMaterial({ color }));
    m.position.y = y;
    m.rotation.x = Math.PI / 2;
    g.add(m);
  }
  const shade = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshStandardMaterial({ color: "#0e1a22", roughness: 0.57 }));
  shade.rotation.x = -Math.PI / 2;
  shade.scale.set(0.91, 0.46, 1);
  shade.position.y = 0.018;
  g.add(shade);
  return g;
}

/** Nhân vật theo đơn vị của studio (cao chừng 4,2), đứng trên bục ở gốc tọa độ */
export function studioAvatar(a: Avatar, gown = false): AvatarRig {
  const rig = buildAvatar(a, undefined, { gown });
  rig.group.scale.setScalar(1 / AVATAR_SCALE);
  return rig;
}

export function disposeScene(scene: THREE.Scene): void {
  scene.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
  });
}

const PX = 192;

/** Vẽ ảnh nhỏ của từng lựa chọn từ đúng mô hình, theo màu da, tóc, áo đang chọn */
export class ThumbPainter {
  private renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  private scene = new THREE.Scene();
  private cache = new Map<string, string[]>();

  constructor() {
    this.renderer.setSize(PX, PX, false);
    addStudioLights(this.scene);
  }

  paint(key: ThumbKey, a: Avatar): string[] {
    const plain: Avatar = { ...a, acc: "none", medal: null, medal_kind: undefined };
    const id = `${key}|${JSON.stringify({ ...plain, [key]: null })}`;
    const old = this.cache.get(id);
    if (old) return old;
    if (this.cache.size > 11) this.cache.delete(this.cache.keys().next().value!);
    const outfit = key === "outfit";
    const half = outfit ? 1.06 : 1.53, mid = outfit ? 1.18 : 3.09;
    const cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 70);
    cam.position.set(0, mid + 0.9, 12);
    cam.lookAt(0, mid, 0);
    const options: Partial<Avatar>[] = key === "style" ? STYLES.map(([style]) => ({ style })) : outfit ? OUTFITS.map(([o]) => ({ outfit: o })) : ACCS.map(([acc]) => ({ acc }));
    const out = options.map((o) => {
      const rig = studioAvatar({ ...plain, ...o });
      rig.head.visible = !outfit;
      rig.group.rotation.y = key === "style" ? (o.style === "pony" ? 1.24 : 0.46) : -0.15;
      this.scene.add(rig.group);
      this.renderer.render(this.scene, cam);
      const url = this.renderer.domElement.toDataURL();
      this.scene.remove(rig.group);
      rig.dispose();
      return url;
    });
    this.cache.set(id, out);
    return out;
  }

  dispose(): void {
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
