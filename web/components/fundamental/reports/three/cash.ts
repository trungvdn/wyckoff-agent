// Hình 3D Lưu chuyển tiền tệ: bể tiền dâng lên, hạ xuống theo từng dòng tiền. Dòng vào đứng bên trái, dòng ra dồn sang bên phải, cùng
// một thang với mực tiền trong bể.
import { fmtSignedTy, fmtTy0 } from "@/lib/format";
import type { CashWindow } from "@/lib/types";
import { COLORS } from "../shared";
import { HIGH, clamp, ease, easeOut, mix, type Scene } from "./stage";

const TANK = 4.25;                 // chiều cao bể
const START = [3.6, 9.4, 14.6];    // lúc mỗi dòng tiền xuất hiện
const FLOW = [4.2, 3.6, 3.2];      // thời gian chảy
const DROPS = 16;

export const CASH_SCENE: Scene<CashWindow> = {
  edges: [0, 3.6, 9.4, 14.6, 19.4, 24],
  geo: (w) => (w < 620 ? { W: 0.86, X: 1.32, lab: 76, ext: 3.9 } : { W: 1.5, X: w < 760 ? 2.3 : 2.85, lab: 128, ext: (w < 760 ? 4.6 : 5.7) + 2 }),
  build(s, d) {
    const { W: bw, X: bx } = s.geo, { T } = s.lib, small = s.small;
    let level = d.begin, peak = Math.max(d.begin, d.end, 1);
    for (const f of d.flows) { level += f.value; peak = Math.max(peak, level); }
    const k = (TANK * 0.94) / peak;
    const unit = (token: string, o = 1) => s.mesh(new T.BoxGeometry(1, 1, 1), token, o);
    const water = unit("--color-fin-revenue");
    const glass = s.wire(bw + 0.08, TANK + 0.12, "--color-muted");
    const pane = unit("--color-muted", 0.07);
    pane.castShadow = false;
    pane.material.depthWrite = false;
    pane.renderOrder = 5;
    const base = { [-1]: 0, [1]: 0 } as Record<-1 | 1, number>;
    const flows = d.flows.map((f) => {
      const side: -1 | 1 = f.value >= 0 ? -1 : 1, h = Math.max(0.02, Math.abs(f.value) * k), y0 = base[side], token = COLORS[f.key];
      base[side] += h + 0.12;
      return {
        side, h, y0, value: f.value, moved: 0, shown: 0, m: unit(token), frame: s.wire(bw, h, token),
        drops: Array.from({ length: DROPS }, () => s.mesh(new T.SphereGeometry(small ? 0.06 : 0.075, 12, 10), token)),
        tag: s.tag(side, f.label, fmtSignedTy(f.value, small)),
      };
    });
    const c = bw / 2 + 0.07;
    const mark = new T.LineLoop(new T.BufferGeometry().setFromPoints([[-c, -c], [c, -c], [c, c], [-c, c]].map(([a, b]) => new T.Vector3(a, 0, b))),
      new T.LineBasicMaterial({ color: s.color("--color-fg"), transparent: true }));
    s.scene.add(mark);
    const gain = d.end - d.begin;
    const change = unit(gain >= 0 ? "--color-fin-profit" : "--color-neg");
    change.castShadow = false;
    const top = s.label(), begin = s.label(small ? [["name", "Đầu"], ["name", "kỳ"]] : [["name", `Đầu kỳ ${fmtTy0(d.begin)}`]], "-translate-x-1/2 font-semibold");
    // Nước ở giao diện Sáng đậm hơn nên chữ đổi sang màu sáng
    begin.style.color = document.documentElement.getAttribute("data-theme") === "light" ? "var(--color-fin-ink-inv)" : "var(--color-fin-ink)";

    return (t) => {
      const done = ease((t - 19.5) / 0.8);
      let lv = d.begin * easeOut((t - 0.4) / 1.6) + d.other * done;
      flows.forEach((f, j) => {
        f.moved = ease((t - START[j] - 0.7) / FLOW[j]);
        f.shown = ease((t - START[j] - 0.1) / 0.5);
        lv += f.value * f.moved;
      });
      const h = Math.max(0.01, lv * k);
      water.scale.set(bw - 0.06, h, bw - 0.06);
      water.position.set(0, h / 2, 0);
      glass.position.y = pane.position.y = TANK / 2 + 0.06;
      glass.material.opacity = 0.7;
      pane.scale.set(bw + 0.08, TANK + 0.12, bw + 0.08);
      flows.forEach((f, j) => {
        const into = f.side < 0, x = f.side * bx, dim = 1 - 0.45 * done;
        const fh = Math.max(0.001, f.h * (into ? 1 - f.moved : f.moved));
        f.m.scale.set(bw, fh, bw);
        f.m.position.set(x, f.y0 + fh / 2, 0);
        s.fade(f.m, fh > 0.004 ? f.shown * dim : 0);
        f.frame.position.set(x, f.y0 + f.h / 2, 0);
        s.fadeWire(f.frame, f.shown * (into ? 1 : 0.8) * dim);
        const go = t - START[j] - 0.7, flowing = clamp(go / 0.35) * (1 - clamp((go - FLOW[j] + 0.25) / 0.45));
        const a = into ? [x, f.y0 + fh] : [0, h], b = into ? [0, h] : [x, f.y0 + fh], pk = Math.max(TANK + 0.45, a[1] + 0.4, b[1] + 0.4);
        const bend = 2 * pk - (a[1] + b[1]) / 2;
        f.drops.forEach((m, i) => {
          const q = (((t * 0.85 + i / DROPS) % 1) + 1) % 1;
          m.position.set(mix(a[0], b[0], q), (1 - q) ** 2 * a[1] + 2 * q * (1 - q) * bend + q * q * b[1], Math.sin(i * 2.4) * 0.05);
          s.fade(m, flowing * clamp(q * 8) * clamp((1 - q) * 8));
        });
      });
      for (const side of [-1, 1] as const) {
        s.place(flows.filter((f) => f.side === side).reverse().map((f) => Object.assign(f.tag, { y: f.y0 + f.h / 2, wt: f.shown, o: f.shown })), side * bx, bw);
      }
      const mo = ease((t - 2.4) / 0.5);
      mark.position.y = d.begin * k;
      mark.material.opacity = mo;
      mark.visible = mo > 0.01;
      const gh = Math.max(0.05, Math.abs(gain) * k);
      change.scale.set(bw, gh + 0.02, bw);
      change.position.set(0, Math.min(d.begin, d.end) * k + gh / 2 + 0.01, 0);
      s.fade(change, done * 0.95);
      const [tx, ty] = s.project(0, HIGH + 0.62, 0);
      s.put(top, tx, small ? 22 : ty - 6, clamp((t - 1) / 0.5), t >= 19.8
        ? [["name", `${fmtTy0(d.begin)} → ${fmtTy0(d.end)}`], [gain > 0 ? "up" : gain < 0 ? "down" : "big", `${fmtSignedTy(gain)} tỷ`]]
        : [["name", "Tiền đang có"], ["big", `${fmtTy0(Math.max(0, lv))} tỷ`]]);
      // Chữ "Đầu kỳ" nằm trên mặt nước, chỉ hiện khi nước còn cao hơn vạch
      const [lx, ly] = s.project(0, d.begin * k, bw / 2);
      s.put(begin, lx, ly + (small ? 19 : 13), d.begin * k < (small ? 0.85 : 0.3) ? 0 : mo * clamp((lv * k - d.begin * k + 0.12) * 12) * (1 - (gain < 0 ? done : 0)));
    };
  },
};
