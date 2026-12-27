// Cảnh ruộng bậc thang ở đầu Sảnh Gieo Hạt (docs/games.md#ruộng-bậc-thang): mỗi Hạt Mầm là một cây lúa, tầng đã xong thì chín vàng, tầng
// đang trồng màu xanh, tầng chưa tới là mặt nước. Module này kéo theo three.js nên chỉ nạp bằng `import()` (RiceField.tsx). Màu đọc từ
// token `--color-field-*` (app/arcade.css) lúc dựng và mỗi lần đổi Sáng, Tối. Khung ngoài màn hình hoặc tab ẩn thì ngừng vẽ.
import * as T from "three";
import type { Theme } from "@/lib/theme";
import type { DecorId } from "../giftInfo";
import { createFlora, MILESTONES } from "./flora";
import { createProps } from "./props";
import { edge, FIRST_STEP, hash, noise, plantSpots, randomFrom, RISE, STEP_COUNT, topOf } from "./terrain";

export interface FieldOptions {
  /** Ngưỡng Hạt Mầm của 5 cấp (`levels[].floor` do server trả) */
  floors: readonly number[];
  theme: Theme;
  reduced: boolean;
  /** Vị trí (px trong khung) của từng cây mốc sau mỗi khung hình, để đặt nhãn HTML */
  onFrame: (posts: [number, number][]) => void;
  /** Trình duyệt thu hồi WebGL giữa chừng */
  onLost: () => void;
}

export interface Field {
  /** Đặt số cây; `sweep` thì cả ruộng mọc lại từ đầu */
  plant: (total: number, sweep?: boolean) => void;
  setTheme: (theme: Theme) => void;
  /** Bày hoặc cất một món trang trí */
  show: (id: DecorId, on: boolean) => void;
  /** Đưa máy quay tới một món; null thì về toàn cảnh */
  focus: (id: DecorId | null) => void;
  /** Mưa 2,4 giây khi tưới */
  rain: () => void;
  dispose: () => void;
}

const X0 = -46, X1 = 46, SEGMENTS = 300, NARROW = 700, RAIN_S = 2.4, NEVER = 1e9;
/** Độ sáng theo bộ màu; hướng nắng hoặc trăng */
const LIGHT = {
  light: { key: 2.9, mist: 0.75, lamp: 0, spot: 0, night: 0, sun: [-0.12, 0.15, -1] },
  dark: { key: 2.5, mist: 0.16, lamp: 14, spot: 7, night: 1, sun: [0.2, 0.17, -1] },
} as const;

const SKY_GLSL = `uniform vec3 zenith,mid,horizon,sun,sunDir;uniform float uNight;
  vec3 sky(vec3 d){float y=max(d.y,0.);vec3 c=mix(horizon,mid,smoothstep(0.,.17,y));c=mix(c,zenith,smoothstep(.12,.6,y));
  float s=max(dot(d,sunDir),0.);c+=sun*(pow(s,900.)*1.5+pow(s,60.)*mix(.32,.16,uNight)+pow(s,8.)*mix(.2,.1,uNight));return c;}`;

type Strip = { p: number[]; c: number[]; v: number[]; i: number[] };

export function createField(host: HTMLElement, { floors, theme, reduced, onFrame, onLost }: FieldOptions): Field {
  const max = floors[floors.length - 1], rnd = randomFrom(7);
  const color = (name: string) => new T.Color(getComputedStyle(document.documentElement).getPropertyValue(`--color-field-${name}`).trim() || "gray");

  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  const canvas = renderer.domElement;
  canvas.className = "absolute inset-0 block size-full";
  host.append(canvas);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;   // bóng chỉ vẽ lại khi có vật di chuyển
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 2, 0.5, 260);
  scene.fog = new T.Fog(0xffffff, 26, 95);

  const U = {
    uT: { value: 0 }, uTier: { value: 0 }, uNight: { value: 0 }, sunDir: { value: new T.Vector3(0, 0, -1) },
    zenith: { value: new T.Color() }, mid: { value: new T.Color() }, horizon: { value: new T.Color() }, sun: { value: new T.Color() },
    mud: { value: new T.Color() }, fogC: { value: new T.Color() }, young: { value: new T.Color() }, ripe: { value: new T.Color() },
  };

  // ---- Trời, sao, ba lớp núi (càng xa càng gần màu trời)
  scene.add(new T.Mesh(new T.SphereGeometry(200, 32, 20), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms: U,
    vertexShader: "varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `${SKY_GLSL}varying vec3 d;void main(){gl_FragColor=vec4(sky(normalize(d)),1.);\n#include <colorspace_fragment>\n}`,
  })));
  const starAt: number[] = [];
  for (let i = 0; i < 420; i++) {
    const a = rnd() * 6.28, e = 0.1 + rnd() * 0.9;
    starAt.push(Math.cos(a) * Math.cos(e) * 180, Math.sin(e) * 180, -Math.abs(Math.sin(a) * Math.cos(e)) * 180);
  }
  const stars = new T.Points(new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(starAt, 3)),
    new T.PointsMaterial({ color: color("star"), size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.8, fog: false }));
  scene.add(stars);
  const hills = [0, 1, 2].map((i) => {
    const s = new T.Shape(), w = 95 + i * 45;
    s.moveTo(-w, -30);
    for (let x = -w; x <= w; x += 1.5) s.lineTo(x, 0.5 + i * 3.6 + (3.4 + i * 2) * noise(x * 0.045 + 9, 60 + i) + 1.6 * noise(x * 0.15, 70 + i) + 0.35 * noise(x * 0.6, 80 + i));
    s.lineTo(w, -30);
    const m = new T.Mesh(new T.ShapeGeometry(s), new T.MeshBasicMaterial({ fog: false }));
    m.position.z = -48 - i * 26;
    scene.add(m);
    return m;
  });

  const key = new T.DirectionalLight(0xffffff, 2), ambient = new T.HemisphereLight(0xffffff, 0xffffff, 2);
  key.position.set(-17, 27, 6);
  key.target.position.set(4, 3, -8);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -30, right: 30, top: 24, bottom: -24, near: 1, far: 80 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.04;
  scene.add(key, key.target, ambient);

  // ---- Bậc ruộng: vách và bờ (đất), mặt nước. Mỗi dải là các hàng điểm chạy dọc trục x
  const land: Strip = { p: [], c: [], v: [], i: [] }, water: Strip = { p: [], c: [], v: [], i: [] };
  const strip = (o: Strip, rows: ((x: number) => void)[]) => {
    const n = rows.length, base = o.p.length / 3;
    for (let s = 0; s <= SEGMENTS; s++) for (const f of rows) f(X0 + ((X1 - X0) * s) / SEGMENTS);
    for (let s = 0; s < SEGMENTS; s++) for (let q = 0; q < n - 1; q++) {
      const a = base + s * n + q;
      o.i.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
    }
  };
  for (let k = 0; k <= STEP_COUNT; k++) {
    const y = topOf(k);
    const row = (dy: number, dz: number, t: number) => (x: number) => {
      land.p.push(x, y + dy, edge(k, x) + dz);
      land.c.push(t, 0.5 + 0.25 * noise(x * 2.6, k + 40) + 0.25 * noise(x * 7, k + 90), 0);
    };
    strip(land, [row(-RISE - 0.4, 0.34, 0.15), row(-RISE * 0.45, 0.2, 0.45), row(0.02, 0.06, 0.8), row(0.1, -0.04, 1), row(0.1, -0.16, 1), row(-0.05, -0.24, 0.6)]);
    strip(water, [0, 0.5, 1].map((v) => (x: number) => {
      const a = edge(k, x) - 0.2, b = k < STEP_COUNT ? edge(k + 1, x) + 0.32 : a - 4.4;
      water.p.push(x, y, a + (b - a) * v);
      water.v.push(v);
    }));
  }
  const crest = (d: number, up: number, t: number) => (x: number) => {
    const n = noise(x * 0.13, 95) + 0.5 * noise(x * 0.33 + d, 96);
    land.p.push(x, topOf(STEP_COUNT) - 0.06 + up * (1 + 0.5 * n), edge(STEP_COUNT, x) - 4.3 - d);
    land.c.push(t, 0.5 + 0.4 * noise(x * 1.3 + d, 97), 0);
  };
  strip(land, [crest(0, 0, 0.6), crest(0.5, 0.22, 0.95), crest(3, 0.55, 0.9), crest(8, 1.5, 0.75), crest(15, 2.6, 0.65), crest(26, 3.2, 0.6), crest(40, 1, 0.6)]);
  // Đáy thung lũng trước bậc đầu
  strip(water, [0, 1].map((v) => (x: number) => { water.p.push(x, -RISE, v ? edge(0, x) + 0.3 : 60); water.v.push(v); }));

  const landGeo = new T.BufferGeometry();
  landGeo.setAttribute("position", new T.Float32BufferAttribute(land.p, 3));
  landGeo.setAttribute("color", new T.Float32BufferAttribute(land.c, 3));
  landGeo.setIndex(land.i);
  landGeo.computeVertexNormals();
  const landMesh = new T.Mesh(landGeo, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
  landMesh.castShadow = landMesh.receiveShadow = true;
  const waterGeo = new T.BufferGeometry();
  waterGeo.setAttribute("position", new T.Float32BufferAttribute(water.p, 3));
  waterGeo.setAttribute("v", new T.Float32BufferAttribute(water.v, 1));
  waterGeo.setIndex(water.i);
  scene.add(landMesh, new T.Mesh(waterGeo, new T.ShaderMaterial({
    side: T.DoubleSide, uniforms: U,
    vertexShader: "attribute float v;varying float q;varying vec3 w;void main(){q=v;w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}",
    fragmentShader: `${SKY_GLSL}uniform float uT;uniform vec3 mud,fogC;varying float q;varying vec3 w;
      void main(){vec3 V=normalize(w-cameraPosition);
      vec3 n=normalize(vec3(.018*sin(w.x*5.+uT*.9+sin(w.z*3.))+.012*sin(w.z*9.-uT*1.3),1.,.018*cos(w.z*6.+uT*.8+w.x*1.7)));
      vec3 R=reflect(V,n);R.y=abs(R.y);float f=.3+.7*pow(1.-max(dot(-V,n),0.),2.2);
      vec3 c=mix(mud,sky(normalize(R)),f);c*=mix(1.,.62,smoothstep(.62,1.,q));c*=mix(.8,1.,smoothstep(0.,.1,q));
      float d=distance(w,cameraPosition);c=mix(c,fogC,smoothstep(26.,95.,d));gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
      }`,
  })));

  // ---- Lúa: một InstancedMesh, mỗi cây 7 lá; lúc mọc (`birth`), màu xanh hay chín và gió tính trong shader
  const bladeAt: number[] = [], bladeH: number[] = [];
  for (let b = 0; b < 7; b++) {
    const a = (b / 7) * 6.283 + 0.3 * b, l = 0.1 + 0.09 * hash(b), h = 0.36 + 0.14 * hash(b + 9), cx = Math.cos(a), cz = Math.sin(a), wx = -cz * 0.022, wz = cx * 0.022;
    const A = [-wx, 0, -wz], B = [wx, 0, wz], C = [cx * l * 0.5 - wx, h * 0.72, cz * l * 0.5 - wz], D = [cx * l * 0.5 + wx, h * 0.72, cz * l * 0.5 + wz], E = [cx * l * 1.7, h, cz * l * 1.7];
    for (const q of [A, B, C, C, B, D, C, D, E]) { bladeAt.push(...q); bladeH.push(q[1] / h); }
  }
  const riceGeo = new T.BufferGeometry();
  riceGeo.setAttribute("position", new T.Float32BufferAttribute(bladeAt, 3));
  riceGeo.setAttribute("normal", new T.Float32BufferAttribute(bladeAt.map((_, i) => (i % 3 === 1 ? 1 : 0.15)), 3));
  riceGeo.setAttribute("h", new T.Float32BufferAttribute(bladeH, 1));
  const spots = plantSpots(floors, rnd), dummy = new T.Object3D();
  const birth = new T.InstancedBufferAttribute(new Float32Array(max).fill(NEVER), 1), tierOfPlant = new Float32Array(max);
  const riceMat = new T.MeshLambertMaterial({ side: T.DoubleSide });
  const rice = new T.InstancedMesh(riceGeo, riceMat, max);
  rice.frustumCulled = false;
  rice.receiveShadow = true;
  spots.forEach((p, i) => {
    const s = (p.step < 5 ? 1.5 : 1.3) * (0.85 + rnd() * 0.35);
    dummy.position.set(p.x, p.y - 0.02, p.z);
    dummy.rotation.y = rnd() * 6.28;
    dummy.scale.set(s * 1.15, s, s * 1.15);
    dummy.updateMatrix();
    rice.setMatrixAt(i, dummy.matrix);
    tierOfPlant[i] = p.tier;
  });
  riceGeo.setAttribute("birth", birth);
  riceGeo.setAttribute("tier", new T.InstancedBufferAttribute(tierOfPlant, 1));
  riceMat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uT: U.uT, uTier: U.uTier, young: U.young, ripe: U.ripe });
    s.vertexShader = `attribute float h,birth,tier;uniform float uT,uTier;varying float vH,vR,vS;\n${s.vertexShader.replace("#include <begin_vertex>", `
      float g=clamp((uT-birth)/.8,0.,1.);g=g<=0.?0.:1.+2.2*pow(g-1.,3.)+1.2*pow(g-1.,2.);vec3 ip=instanceMatrix[3].xyz;vH=h;vR=clamp(uTier-tier,0.,1.);vS=fract(sin(ip.x*91.7+ip.z*47.3)*4375.5);
      vec3 transformed=position*g;transformed.y*=mix(1.,.9,vR);
      float wv=sin(uT*1.5+ip.x*.55+ip.z*.4)*.6+sin(uT*2.7+ip.x*1.4)*.25;transformed.x+=(wv*.07+vR*.06)*h*h*g;`)}`;
    s.fragmentShader = `uniform vec3 young,ripe;varying float vH,vR,vS;\n${s.fragmentShader.replace("#include <color_fragment>", `
      vec3 rc=mix(young*(.82+.36*vS),ripe*(.86+.26*vS),smoothstep(0.,1.,vR));rc=mix(rc*mix(vec3(.34,.5,.4),vec3(.55,.6,.35),vR),rc*1.12,smoothstep(0.,.85,vH));diffuseColor.rgb=rc;`)
      .replace("#include <normal_fragment_begin>", "vec3 normal=normalize((viewMatrix*vec4(-.25,1.,.12,0.)).xyz);vec3 nonPerturbedNormal=normal;")}`;
  };
  scene.add(rice);

  // ---- Năm cây mốc, cây nền, chòi canh, người gieo hạt
  const flora = createFlora(color, rnd), moundMat = new T.MeshLambertMaterial();
  const stand = <G extends T.Object3D>(g: G, step: number, x: number, back: number) => {
    const a = edge(step, x), b = step < STEP_COUNT ? edge(step + 1, x) : a - 3;
    g.position.set(x, topOf(step), a + (b - a) * back);
    scene.add(g);
    return g;
  };
  const heroes = MILESTONES.map((m, i) => {
    const g = new T.Group(), mound = new T.Mesh(new T.SphereGeometry(m.mound, 20, 8, 0, 6.283, 0, 1.57), moundMat);
    mound.scale.y = 0.28;
    mound.receiveShadow = true;
    g.add(mound, flora.landmark(i));
    g.scale.setScalar(m.scale);
    return stand(g, FIRST_STEP[i], m.x, i === 4 ? 0.55 : 0.5);
  });
  const halo = new T.Mesh(new T.RingGeometry(1, 1.13, 56), new T.MeshBasicMaterial({ color: color("halo-ring"), transparent: true, opacity: 0.95, side: T.DoubleSide, fog: false, depthWrite: false }));
  halo.rotation.x = -Math.PI / 2;
  const spot = new T.PointLight(color("spot"), 0, 9, 1.4);
  scene.add(halo, spot);
  [[14, -4.5, 0.9], [14, 16.5, 0.9], [14, 21, 1.1], [14, -7.5, 0.9], [11, 17.6, 0.8], [7, -14.5, 0.75], [14, 24, 1.6]].forEach(([step, x, s], i) => {
    const g = flora.farTree();
    g.scale.setScalar(s);
    g.rotation.y = i;
    stand(g, step, x, step === STEP_COUNT ? 1.75 + hash(i) * 0.6 : 0.9);
  });
  const hut = flora.hut(), farmer = flora.farmer(), man = farmer.group;
  stand(hut.group, 8, -3.4, 0.55);
  scene.add(man);

  // ---- Món trang trí và máy quay xem gần: `near` 0 là toàn cảnh, 1 là đứng trước món `held`
  const props = createProps(color, scene, moundMat, () => host.clientWidth < NARROW);
  let eye: DecorId | null = null, held: DecorId | null = null, near = 0;
  const eyeAt = new T.Vector3(), eyeCam = new T.Vector3();

  // ---- Sương thung lũng, mưa khi tưới
  const puff = document.createElement("canvas");
  puff.width = puff.height = 128;
  const ctx = puff.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, a] of [[0, 0.75], [0.5, 0.28], [1, 0]]) g.addColorStop(at, `rgb(255 255 255 / ${a})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  const mistMat = new T.SpriteMaterial({ map: new T.CanvasTexture(puff), transparent: true, depthWrite: false, fog: false });
  const mist = [[-26, 4.5, -36, 34, 7], [-6, 7.6, -44, 40, 6], [-34, 3, -26, 30, 6], [22, 11, -46, 44, 7]].map(([x, y, z, w, h]) => {
    const s = new T.Sprite(mistMat);
    s.position.set(x, y, z);
    s.scale.set(w, h, 1);
    scene.add(s);
    return { s, x };
  });
  const DROPS = 900, dropAt = new Float32Array(DROPS * 6);
  const drops = Array.from({ length: DROPS }, () => [rnd() * 34 - 16, rnd() * 15, rnd() * 26 - 18, 13 + rnd() * 6]);
  const rainMat = new T.LineBasicMaterial({ color: color("rain"), transparent: true, opacity: 0, fog: false });
  const rainMesh = new T.LineSegments(new T.BufferGeometry().setAttribute("position", new T.BufferAttribute(dropAt, 3)), rainMat);
  rainMesh.frustumCulled = false;
  rainMesh.visible = false;
  scene.add(rainMesh);

  // ---- Trạng thái
  let total = 0, tierGoal = 0, first = true, onScreen = true, alive = true, raf = 0, t = 0, last = performance.now(), rainEnd = -9, popAt = 0;
  let px = 0, py = 0, cx = 0, cy = 0;
  const manAt = new T.Vector3(), look = new T.Vector3(), v = new T.Vector3();

  const aim = () => {
    // Cấp 1, 2: máy quay lùi lại để thấy bậc đầu
    const n = host.clientWidth < NARROW, back = 3.5 * Math.max(0, 2 - U.uTier.value) + Math.max(0, 1 - U.uTier.value), x = n ? 4.7 : 0.5;
    cam.position.set(x + cx * 0.9, (n ? 15.5 : 14) - cy * 0.5, (n ? 26 : 22.5) + back);
    look.set(x + cx * 0.2, n ? 6.6 : 5.5, back - 10);
    if (held && near > 0.001) {
      const p = props.get(held), w = near * near * (3 - 2 * near), d = p.far * (n ? 1.25 : 1);
      eyeAt.copy(p.look);
      if (n) eyeAt.y += d * 0.13; else eyeAt.x -= d * 0.2;   // chừa chỗ cho khối chữ: phía trên hoặc bên trái
      eyeCam.set(eyeAt.x + cx * 2 + d * 0.1, eyeAt.y + d * 0.24 - cy, eyeAt.z + d);
      cam.position.lerp(eyeCam, w);
      look.lerp(eyeAt, w);
    }
    cam.lookAt(look);
  };
  const draw = () => {
    if (!alive || !host.clientWidth) return;
    aim();
    renderer.render(scene, cam);
    onFrame(heroes.map((g, i) => {
      const m = MILESTONES[i];
      v.copy(g.position);
      v.x -= m.half * m.scale;
      v.y += m.mid * m.scale;
      v.project(cam);
      return [(v.x * 0.5 + 0.5) * host.clientWidth, (-v.y * 0.5 + 0.5) * host.clientHeight];
    }));
  };

  /** Giảm chuyển động: gộp các thay đổi liền nhau vào một lần vẽ */
  const later = () => {
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); });
  };

  function plant(count: number, sweep = false) {
    const n = Math.max(0, Math.min(Math.round(count), max)), old = total, again = sweep || n < old;
    for (let i = n; i < old; i++) birth.array[i] = NEVER;
    for (let i = again ? 0 : old; i < n; i++) birth.array[i] = reduced ? -9 : again ? t + 0.25 + (i / n) * 1.7 : t + ((i - old) / Math.max(1, n - old)) * 0.9;
    birth.needsUpdate = true;
    total = n;
    tierGoal = Math.max(0, floors.filter((f) => n >= f).length - 1);
    if (first || reduced) U.uTier.value = tierGoal;
    const s = spots[Math.min(n, max - 1)];
    manAt.set(s.x - 0.35, s.y, s.z);
    if (first || sweep || reduced) man.position.copy(manAt);
    man.visible = n < max;
    first = false;
    const g = heroes[tierGoal];
    popAt = t;
    halo.position.copy(g.position).y += 0.05;
    halo.scale.setScalar(MILESTONES[tierGoal].ring);
    spot.position.set(g.position.x, g.position.y + 1.6, g.position.z + 2.2);
    renderer.shadowMap.needsUpdate = true;
    if (reduced) draw();
  }

  const landTone = Float32Array.from(land.c);
  function setTheme(next: Theme) {
    const L = LIGHT[next];
    for (const k of ["zenith", "mid", "horizon", "sun", "mud", "young", "ripe"] as const) U[k].value.copy(color(k));
    U.fogC.value.copy(color("fog"));
    scene.fog?.color.copy(U.fogC.value);
    U.uNight.value = L.night;
    U.sunDir.value.set(L.sun[0], L.sun[1], L.sun[2]).normalize();
    key.color.copy(color("key"));
    key.intensity = L.key;
    ambient.color.copy(color("ambient"));
    props.setNight(L.night === 1);
    ambient.groundColor.copy(color("ground"));
    stars.visible = L.night === 1;
    hills.forEach((h, i) => h.material.color.copy(color(`hill-${i + 1}`)));
    mistMat.opacity = L.mist;
    mistMat.color.copy(color("mist"));
    const wall = color("wall"), earth = color("earth"), bund = color("bund"), mixed = new T.Color(), attr = landGeo.getAttribute("color");
    for (let i = 0; i < attr.count; i++) {
      const tone = landTone[i * 3], grain = landTone[i * 3 + 1];
      if (tone >= 0.6) mixed.copy(wall).lerp(bund, tone).multiplyScalar(0.9 + grain * 0.2); else mixed.copy(earth).lerp(wall, 0.35 + grain * 0.5 + tone * 0.3);
      attr.setXYZ(i, mixed.r, mixed.g, mixed.b);
    }
    attr.needsUpdate = true;
    moundMat.color.copy(bund);
    flora.farLeaf.color.copy(color("leaf-far"));
    hut.pane.color.copy(color("window"));
    hut.glow.intensity = L.lamp;
    spot.intensity = L.spot;
    renderer.shadowMap.needsUpdate = true;
    draw();
  }

  function size() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;   // tab Sảnh chơi đang ẩn
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, w < NARROW ? 1.5 : 1.75));
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    cam.fov = w < NARROW ? 40 : 30;
    cam.updateProjectionMatrix();
    draw();
  }

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    // Khung đầu mang mốc giờ sớm hơn lúc dựng cảnh: không cho đồng hồ chạy lùi, các món đồ tính vị trí theo t >= 0
    const dt = Math.max(0, Math.min((now - last) / 1000, 0.05));
    last = now;
    if (!onScreen || document.hidden) return;
    t += dt;
    U.uT.value = t;
    cx += (px - cx) * 0.04;
    cy += (py - cy) * 0.04;
    U.uTier.value += (tierGoal - U.uTier.value) * 0.03;
    if (man.position.distanceToSquared(manAt) > 1e-4) {
      man.position.lerp(manAt, 0.05);
      renderer.shadowMap.needsUpdate = true;
    }
    man.rotation.z = Math.sin(t * 1.6) * 0.03;
    farmer.arm.rotation.z = 0.7 + Math.sin(t * 2.2) * 0.35;
    const q = Math.min(1, (t - popAt) / 0.9);
    heroes.forEach((g, i) => {
      const on = i === tierGoal;
      g.scale.setScalar(MILESTONES[i].scale * (on ? 1 + 0.1 * Math.sin(q * 9.4) * (1 - q) : 1));
      g.rotation.z = on ? Math.sin(t * 0.9) * 0.008 : 0;
    });
    near += ((eye ? 1 : 0) - near) * 0.045;
    props.tick(t);
    halo.material.opacity = 0.7 + 0.25 * Math.sin(t * 2);
    mist.forEach((m, i) => { m.s.position.x = m.x + Math.sin(t * 0.05 + i) * 5; });
    const left = rainEnd - t;
    rainMesh.visible = left > 0;
    if (left > 0) {
      rainMat.opacity = 0.55 * Math.min(1, left, (RAIN_S - left) * 3);
      drops.forEach((d, i) => {
        d[1] -= d[3] * dt;
        if (d[1] < 0) d[1] += 15;
        dropAt.set([d[0], d[1], d[2], d[0] + 0.05, d[1] + 0.42, d[2]], i * 6);
      });
      rainMesh.geometry.attributes.position.needsUpdate = true;
    }
    draw();
  }

  const onMove = (e: PointerEvent) => { px = e.clientX / window.innerWidth - 0.5; py = e.clientY / window.innerHeight - 0.5; };
  const resized = new ResizeObserver(size), seen = new IntersectionObserver((e) => { onScreen = e[e.length - 1].isIntersecting; });
  resized.observe(host);
  seen.observe(host);
  canvas.addEventListener("webglcontextlost", onLost);
  setTheme(theme);
  size();
  if (reduced) U.uT.value = t = 1;
  else {
    window.addEventListener("pointermove", onMove, { passive: true });
    raf = requestAnimationFrame(frame);
  }

  return {
    plant, setTheme,
    show: (id, on) => {
      if (!props.show(id, on, t)) return;
      renderer.shadowMap.needsUpdate = true;
      if (reduced) later();
    },
    focus: (id) => {
      eye = id;
      if (id) held = id;
      if (reduced) {
        near = id ? 1 : 0;
        later();
      }
    },
    rain: () => { if (!reduced) rainEnd = t + RAIN_S; },
    dispose: () => {
      alive = false;
      cancelAnimationFrame(raf);
      resized.disconnect();
      seen.disconnect();
      window.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("webglcontextlost", onLost);
      scene.traverse((o) => {
        const m = o as Partial<T.Mesh>;
        m.geometry?.dispose();
        for (const mat of m.material ? [m.material].flat() : []) mat.dispose();
        if (o instanceof T.InstancedMesh) o.dispose();
      });
      props.dispose();
      mistMat.map?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
