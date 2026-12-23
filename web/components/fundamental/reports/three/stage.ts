// Khung 3D dùng chung của ba hình giải thích (docs/financials.md#hình-3d). Mọi thứ là hàm của thời gian `t` (giây): tua, dừng, đổi
// kỳ hay đổi cỡ khung đều ra đúng một hình. Chỉ chạy requestAnimationFrame khi đang phát và khung nằm trong màn hình. three.js do
// `loadLib` nạp bằng import() khi hình hiện ra. Nhãn là phần tử HTML đặt theo tọa độ chiếu nên chữ luôn nét và theo token màu.
import type * as THREE from "three";
import type { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export interface Lib { T: typeof THREE; RB: typeof RoundedBoxGeometry }
export type Mesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
export type Wire = THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
/** Bố cục theo bề rộng khung: cạnh khối, khoảng cách hai chồng tới giữa, chỗ chừa cho nhãn (px), bề ngang cảnh. */
export interface Geo { W: number; X: number; lab: number; ext: number }
/** Một dòng chữ của nhãn: kiểu và nội dung */
export type Line = readonly ["name" | "value" | "big" | "up" | "down" | "small", string];
export interface Tag { side: -1 | 1; el: HTMLElement; line: SVGPolylineElement; y: number; wt: number; o: number }
export interface Scene<D> {
  /** Mốc thời gian đầu mỗi bước, phần tử cuối là lúc hết */
  edges: readonly number[];
  geo: (w: number) => Geo;
  /** Dựng khối và nhãn, trả hàm vẽ một thời điểm */
  build: (s: Stage, d: D) => (t: number) => void;
}

/** Chiều cao chồng khối trong cảnh */
export const HIGH = 5;
export const clamp = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const easeOut = (x: number) => 1 - (1 - clamp(x)) ** 3;
export const ease = (x: number) => { const p = clamp(x); return p * p * (3 - 2 * p); };
export const mix = (a: number, b: number, p: number) => a + (b - a) * p;
const SMALL = 620;

const LINE_CLASS: Record<Line[0], (small: boolean) => string> = {
  name: () => "block",
  value: (s) => `font-semibold text-fg ${s ? "block text-[13px]" : "text-sm"}`,
  big: (s) => `block font-semibold text-fg ${s ? "text-[15px]" : "text-[19px]"}`,
  up: (s) => `block font-semibold text-pos ${s ? "text-[15px]" : "text-[19px]"}`,
  down: (s) => `block font-semibold text-neg ${s ? "text-[15px]" : "text-[19px]"}`,
  small: () => "ml-1.5 text-xs text-muted",
};

export async function loadLib(): Promise<Lib> {
  const [T, g] = await Promise.all([import("three"), import("three/examples/jsm/geometries/RoundedBoxGeometry.js")]);
  return { T, RB: g.RoundedBoxGeometry };
}

export class Stage {
  w = 0;
  h = 0;
  geo: Geo = { W: 1, X: 1, lab: 0, ext: 1 };
  readonly scene: THREE.Scene;
  readonly cam: THREE.PerspectiveCamera;
  private readonly css: CSSStyleDeclaration;

  constructor(readonly lib: Lib, host: HTMLElement, private readonly labels: HTMLElement, private readonly lines: SVGSVGElement) {
    this.scene = new lib.T.Scene();
    this.cam = new lib.T.PerspectiveCamera(26, 1, 0.1, 100);
    this.css = getComputedStyle(host);
  }

  get small() { return this.w < SMALL; }
  color(token: string) { return new this.lib.T.Color(this.css.getPropertyValue(token).trim() || "gray"); }

  mat(token: string, opacity = 1) {
    return new this.lib.T.MeshStandardMaterial({ color: this.color(token), roughness: 0.62, metalness: 0, transparent: true, opacity });
  }
  private add<M extends THREE.Object3D>(m: M): M { this.scene.add(m); return m; }
  mesh(g: THREE.BufferGeometry, token: string, opacity = 1): Mesh {
    const m = this.add(new this.lib.T.Mesh(g, this.mat(token, opacity)));
    m.castShadow = m.receiveShadow = true;
    return m;
  }
  /** Khối bo góc cao `h`, khe hở nhỏ để các khối chồng lên nhau vẫn tách được */
  box(w: number, h: number, token: string): Mesh {
    const gap = Math.min(0.025, h * 0.18);
    return this.mesh(new this.lib.RB(w, h - gap, w, 3, Math.min(0.05, h * 0.3)), token);
  }
  wire(w: number, h: number, token: string): Wire {
    const { T } = this.lib;
    const box = new T.BoxGeometry(w, h, w);
    const m = this.add(new T.LineSegments(new T.EdgesGeometry(box), new T.LineBasicMaterial({ color: this.color(token), transparent: true })));
    box.dispose();
    return m;
  }
  fade(m: Mesh, o: number) {
    m.material.opacity = o;
    m.visible = o > 0.01;
    m.material.depthWrite = o > 0.95;
    m.castShadow = o > 0.5;
  }
  fadeWire(m: Wire, o: number) { m.material.opacity = o; m.visible = o > 0.01; }

  /** Tọa độ trên khung (px) của một điểm trong cảnh */
  project(x: number, y: number, z: number): [number, number] {
    const v = new this.lib.T.Vector3(x, y, z).project(this.cam);
    return [((v.x + 1) / 2) * this.w, ((1 - v.y) / 2) * this.h];
  }

  private fill(el: HTMLElement, lines: readonly Line[]) {
    const key = lines.map((l) => l.join("|")).join("\n");
    if (el.dataset.k === key) return;
    el.dataset.k = key;
    el.replaceChildren(...lines.map(([kind, text]) => {
      const n = document.createElement(kind === "name" || kind === "small" ? "span" : "b");
      n.className = LINE_CLASS[kind](this.small);
      n.textContent = text;
      return n;
    }));
  }
  label(lines: readonly Line[] = [], cls = "-translate-x-1/2 text-center"): HTMLElement {
    const el = document.createElement("div");
    el.className = `absolute -translate-y-1/2 leading-[1.35] whitespace-nowrap text-fg-2 tabular-nums ${this.small ? "text-xs" : "text-[13px]"} ${cls}`;
    this.fill(el, lines);
    el.style.opacity = "0";
    this.labels.append(el);
    return el;
  }
  put(el: HTMLElement, x: number, y: number, o: number, lines?: readonly Line[]) {
    if (lines) this.fill(el, lines);
    el.style.opacity = String(o);
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
  }

  /** Nhãn đứng cạnh khối, nối bằng một đường gấp khúc */
  tag(side: -1 | 1, name: string, value: string, delta?: string | null): Tag {
    const line = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
    line.setAttribute("fill", "none");
    line.setAttribute("stroke", "var(--color-line-strong)");
    this.lines.append(line);
    const lines: Line[] = [["name", name], ["value", value]];
    if (delta && !this.small) lines.push(["small", delta]);
    return { side, line, el: this.label(lines, side < 0 ? "text-right" : ""), y: 0, wt: 0, o: 0 };
  }
  /** Xếp nhãn của một chồng, từ trên xuống. Mỗi nhãn chiếm chỗ theo `wt` (0..1) nên nhãn đến và đi không làm nhãn khác nhảy. */
  place(tags: Tag[], bx: number, bw: number) {
    const s = this.small, gap = s ? 37 : 42, elbow = s ? 10 : 24;
    const at = tags.map((b) => {
      const xs = [-1, 1].flatMap((q) => [-1, 1].map((r) => this.project(bx + (q * bw) / 2, b.y, (r * bw) / 2)[0]));
      return { ex: b.side < 0 ? Math.min(...xs) : Math.max(...xs), ey: this.project(bx, b.y, 0)[1], ly: 0, gap: gap * b.wt };
    });
    at.forEach((p, i) => { p.ly = Math.max(p.ey, i ? at[i - 1].ly + at[i - 1].gap : 20); });
    for (let i = at.length - 1; i >= 0; i--) at[i].ly = Math.min(at[i].ly, i === at.length - 1 ? this.h - 22 : at[i + 1].ly - at[i].gap);
    tags.forEach((b, i) => {
      const { ex, ey, ly } = at[i], x = ex + b.side * elbow;
      b.el.style.opacity = b.line.style.opacity = String(b.o);
      b.el.style.top = `${ly}px`;
      if (b.side < 0) b.el.style.right = `${this.w - x + 4}px`; else b.el.style.left = `${x + 4}px`;
      b.line.setAttribute("points", `${ex + b.side * 2},${ey} ${ex + b.side * elbow * 0.45},${ey} ${x},${ly}`);
    });
  }
}

export type PlayState = "play" | "pause" | "end";
export interface Player<D> {
  set: (d: D, steps: number) => void;
  toggle: () => void;
  seek: (step: number) => void;
  /** Dựng lại cảnh (đổi giao diện Sáng, Tối) */
  rebuild: () => void;
  dispose: () => void;
}

/** Bộ phát: camera, ánh sáng, đồng hồ và kéo để xoay. `onFrame` báo tiến độ để vẽ thanh bước. */
export function createPlayer<D>({ host, lib, scene, onFrame }: {
  host: HTMLElement; lib: Lib; scene: Scene<D>;
  onFrame: (t: number, edges: readonly number[], step: number, state: PlayState) => void;
}): Player<D> {
  const { T } = lib;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  canvas.className = "absolute inset-0 size-full";
  const lines = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  lines.setAttribute("class", "pointer-events-none absolute inset-0 size-full");
  lines.setAttribute("aria-hidden", "true");
  const labels = document.createElement("div");
  labels.className = "pointer-events-none absolute inset-0";
  labels.setAttribute("aria-hidden", "true");
  host.append(canvas, lines, labels);

  let data: D | null = null;
  let edges = scene.edges;
  let stage: Stage | null = null;
  let draw: ((t: number) => void) | null = null;
  let t = 0, playing = !still, fresh = true, seen = false, raf = 0, last = 0, yaw = 0, drag: number | null = null;
  const total = () => edges[edges.length - 1];

  const clear = () => {
    stage?.scene.traverse((o) => {
      const m = o as Partial<THREE.Mesh>;
      m.geometry?.dispose();
      (Array.isArray(m.material) ? m.material : m.material ? [m.material] : []).forEach((x) => x.dispose());
    });
    labels.replaceChildren();
    lines.replaceChildren();
    stage = null;
    draw = null;
  };

  const frame = () => {
    if (!stage || !draw) return;
    const { w, h, cam, geo } = stage;
    const unit = Math.min((h - 34) / 6.75, (w - 2 * geo.lab) / geo.ext);
    const dist = h / (2 * unit * Math.tan((13 * Math.PI) / 180));
    const y = yaw + (still ? 0.3 : 0.3 + 0.1 * Math.sin(t * 0.35)), e = 0.2, mid = 2.95;
    cam.position.set(Math.sin(y) * Math.cos(e) * dist, mid + Math.sin(e) * dist, Math.cos(y) * Math.cos(e) * dist);
    cam.lookAt(0, mid, 0);
    cam.updateMatrixWorld();
    draw(t);
    renderer.render(stage.scene, cam);
    const n = edges.length - 1;
    let step = n - 1;
    for (let i = 0; i < n; i++) if (t < edges[i + 1]) { step = i; break; }
    onFrame(t, edges, step, playing ? "play" : t >= total() ? "end" : "pause");
  };

  const tick = (now: number) => {
    raf = 0;
    if (!playing || !seen) return;
    t = Math.min(total(), t + Math.min(0.05, (now - last) / 1000));
    last = now;
    if (t >= total()) playing = false;
    frame();
    if (playing) raf = requestAnimationFrame(tick);
  };
  const run = () => {
    if (raf || !playing || !seen || !draw) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  };

  const build = () => {
    const w = host.clientWidth, h = host.clientHeight;
    if (data == null || !w || !h) return;
    clear();
    const s = new Stage(lib, host, labels, lines);
    s.w = w;
    s.h = h;
    s.geo = scene.geo(w);
    renderer.setSize(w, h, false);
    s.cam.aspect = w / h;
    s.cam.updateProjectionMatrix();
    const light = document.documentElement.getAttribute("data-theme") === "light";
    s.scene.add(new T.HemisphereLight(s.color("--color-fin-ink-inv"), s.color(light ? "--color-line-strong" : "--color-raised"), 2.5));
    const key = new T.DirectionalLight(s.color("--color-fin-ink-inv"), 1.9);
    key.position.set(-2, 12, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -6, right: 6, top: 8, bottom: -3 });
    key.shadow.radius = 5;
    key.shadow.bias = -0.0008;
    s.scene.add(key);
    const floor = new T.Mesh(new T.PlaneGeometry(40, 40), new T.ShadowMaterial({ opacity: light ? 0.1 : 0.3 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    s.scene.add(floor);
    stage = s;
    draw = scene.build(s, data);
    frame();
    run();
  };

  const io = new IntersectionObserver((e) => { seen = e[e.length - 1].isIntersecting; run(); }, { threshold: 0.35 });
  io.observe(host);
  const ro = new ResizeObserver(() => { if (host.clientWidth !== stage?.w || host.clientHeight !== stage?.h) build(); });
  ro.observe(host);
  const down = (e: PointerEvent) => { drag = e.clientX - yaw * 220; host.setPointerCapture(e.pointerId); };
  const move = (e: PointerEvent) => {
    if (drag == null) return;
    yaw = Math.max(-0.75, Math.min(0.45, (e.clientX - drag) / 220));
    if (!raf) frame();
  };
  const up = () => { drag = null; };
  host.addEventListener("pointerdown", down);
  host.addEventListener("pointermove", move);
  host.addEventListener("pointerup", up);
  host.addEventListener("pointercancel", up);

  return {
    set(d, steps) {
      const done = t >= total();
      data = d;
      edges = scene.edges.slice(0, steps + 1);
      // Đang ở cuối, hoặc người dùng tắt chuyển động: hiện hình cuối của số liệu mới
      if ((fresh && still) || (!fresh && done)) t = total();
      t = Math.min(t, total());
      fresh = false;
      build();
    },
    toggle() {
      if (t >= total()) t = 0;
      playing = !playing;
      frame();
      run();
    },
    seek(step) {
      const end = step >= edges.length - 2;
      if (still) { t = end ? total() : edges[step + 1] - 0.05; playing = false; } else { t = edges[step]; playing = true; }
      frame();
      run();
    },
    rebuild: build,
    dispose() {
      cancelAnimationFrame(raf);
      playing = false;
      io.disconnect();
      ro.disconnect();
      host.removeEventListener("pointerdown", down);
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerup", up);
      host.removeEventListener("pointercancel", up);
      clear();
      renderer.dispose();
      renderer.forceContextLoss();
      host.replaceChildren();
    },
  };
}
