// Hình 3D Cân đối kế toán: hai chồng khối tài sản và nguồn vốn cao bằng nhau; nhấc phần ngắn hạn lên, thả lần lượt tiền, phải thu,
// tồn kho vào khung nợ ngắn hạn để thấy trả được bao nhiêu; phần chênh là vốn lưu động. Vốn chủ âm thì chồng nợ cao hơn chồng tài sản.
import { fmtPctInt, fmtSignedTy, fmtTy, fmtTy0 } from "@/lib/format";
import type { BalanceDetail, ReportPart } from "@/lib/types";
import { COLORS, ink } from "../shared";
import { HIGH, clamp, ease, easeOut, mix, type Scene } from "./stage";

const LIFT = 0.55;
/** Từ dưới lên */
const ASSETS = ["other_long", "fixed", "other", "other_short", "inventory", "receivables", "investments", "cash"];
const SOURCES = ["equity", "long_liab", "liab", "short_liab"];

export const BALANCE_SCENE: Scene<BalanceDetail> = {
  edges: [0, 5.4, 10.6, 15, 23.4, 27],
  geo: (w) => (w < 620 ? { W: 1.02, X: 1.12, lab: 80, ext: 3.96 } : { W: 1.6, X: w < 760 ? 1.85 : 2.2, lab: 150, ext: (w < 760 ? 3.7 : 4.4) + 2.3 }),
  build(s, d) {
    const { W: bw, X: bx } = s.geo, { T } = s.lib, small = s.small;
    const sum = (p: ReportPart[]) => p.reduce((a, q) => a + Math.max(0, q.value), 0);
    const k = HIGH / Math.max(sum(d.assets), sum(d.sources), 1);
    const stack = (parts: ReportPart[], order: string[], side: -1 | 1) => {
      let y = 0;
      const list = order.flatMap((key) => parts.filter((p) => p.key === key && p.value > 0));
      const step = (list.length > 6 ? 4.3 : 5 * 0.86) / Math.max(1, side < 0 ? list.length : 5);
      return list.map((p, j) => {
        const h = Math.max(0.035, p.value * k);
        const b = {
          key: p.key, side, near: p.near, value: p.value, h, y0: y, at: [0, 0, 0] as [number, number, number],
          start: side < 0 ? 0.35 + j * Math.min(0.72, step) : 5.7 + j * 0.85, m: s.box(bw, h, COLORS[p.key]),
          tag: s.tag(side, small ? p.short : p.label, small ? fmtTy0(p.value) : fmtTy(p.value), p.change == null ? null : fmtSignedTy(p.change)),
          inner: s.label([["name", p.short]], small ? "-translate-x-full" : "-translate-x-1/2 font-semibold"),
        };
        if (!small) b.inner.style.color = ink(p.key);
        y += p.value * k;
        return b;
      });
    };
    const assets = stack(d.assets, ASSETS, -1), sources = stack(d.sources, SOURCES, 1), blocks = [...assets, ...sources];
    const topA = sum(d.assets) * k, topL = sum(d.sources) * k;
    const cov = d.coverage, debt = cov ? sources.find((b) => b.key === "short_liab") : undefined;
    const sa = d.short_assets ?? 0, sl = d.short_liabilities ?? 0, wc = d.working_capital ?? 0;
    // Thứ tự trả nợ: dễ thành tiền trước, rải đều trong bước 4
    const gapS = cov && cov.steps.length > 1 ? 4.65 / (cov.steps.length - 1) : 0;
    let into = 0;
    const pay = new Map((cov?.steps ?? []).map((c, j) => {
      const e = { to: into, start: 15.9 + j * gapS, moved: 0, step: c };
      into += assets.find((b) => b.key === c.key)?.h ?? 0;
      return [c.key, e] as const;
    }));
    const frame = debt ? s.wire(bw, debt.h, "--color-fin-liab-short") : null;
    let wedge: ReturnType<typeof s.mesh> | null = null;
    if (cov) {
      const ya = topA - sa * k, yl = topL - sl * k;
      const shape = new T.Shape([new T.Vector2(-bx + bw / 2, ya), new T.Vector2(bx - bw / 2, ya), new T.Vector2(bx - bw / 2, yl)]);
      wedge = s.mesh(new T.ExtrudeGeometry(shape, { depth: bw * 0.7, bevelEnabled: false }), wc >= 0 ? "--color-fin-profit" : "--color-neg");
      wedge.castShadow = wedge.receiveShadow = false;
      wedge.position.z = -bw * 0.35;
      wedge.material.side = T.DoubleSide;
    }
    const beam = d.equity > 0 ? s.mesh(new s.lib.RB(bx * 2 + bw + 0.3, 0.07, 0.34, 2, 0.03), "--color-fg") : null;
    const mid = s.label(), top = s.label(small ? [["name", "Hai bên cùng"], ["value", `${fmtTy0(d.total)} tỷ`]] : [["value", `Hai bên cùng ${fmtTy0(d.total)} tỷ`]]);

    return (t) => {
      const lift = ease((t - 10.7) / 1.1) * (1 - ease((t - 23.5) / 1.2));
      const pour = ease((t - 15.1) / 0.8) * (1 - ease((t - 23.5) / 1));
      const base = (debt?.y0 ?? 0) + LIFT * lift;
      for (const p of pay.values()) p.moved = ease((t - p.start) / 1.25) * (1 - ease((t - 23.5) / 1.2));
      for (const b of blocks) {
        const fall = easeOut((t - b.start) / 0.75), q = pay.get(b.key)?.moved ?? 0, arc = Math.sin(q * Math.PI);
        let x = b.side * bx, y = b.y0 + b.h / 2 + (1 - fall) * 2.6 + (b.near ? LIFT * lift : 0), o = clamp((t - b.start) / 0.3), sx = 1;
        if (q > 0) { x = mix(x, bx, q); y = mix(y, base + (pay.get(b.key)?.to ?? 0) + b.h / 2, q) + arc * 0.35; sx = mix(1, 0.86, q); }
        if (!b.near) o *= 1 - 0.86 * lift;
        if (b === debt) o *= 1 - 0.8 * pour;
        b.at = [x, y, arc * 1.9];
        b.m.position.set(...b.at);
        b.m.scale.set(sx, 1, sx);
        s.fade(b.m, o);
        b.m.renderOrder = b === debt ? 3 : b.side < 0 ? 1 : 0;
      }
      if (frame && debt) { frame.position.set(bx, base + debt.h / 2, 0); s.fadeWire(frame, pour); }
      const wo = ease((t - 24.7) / 0.9);
      if (wedge) { wedge.material.opacity = wo * 0.55; wedge.visible = wo > 0.01; wedge.material.depthWrite = false; }
      const bo = beam ? ease((t - 8.6) / 0.5) * (1 - ease((t - 10.6) / 0.4)) : 0;
      if (beam) { s.fade(beam, bo); beam.position.set(0, HIGH + 0.06 + (1 - easeOut((t - 8.6) / 0.6)) * 1.2, 0); }
      for (const side of [-1, 1] as const) {
        s.place(blocks.filter((b) => b.side === side).reverse().map((b) => {
          const q = pay.get(b.key)?.moved ?? 0;
          return Object.assign(b.tag, { y: q ? b.y0 + b.h / 2 + LIFT * lift : b.at[1], wt: 1 - q, o: clamp((t - b.start - 0.45) / 0.3) * (b.near ? 1 : 1 - lift) * (1 - clamp(q * 4)) });
        }), side * bx, bw);
      }
      for (const b of blocks) {
        // Khung hẹp: khối nhỏ hơn chữ nên tên đứng bên trái khối
        const [x, y] = small ? s.project(b.at[0] - bw / 2 - 0.14, b.at[1], b.at[2] + bw / 2) : s.project(b.at[0], b.at[1], b.at[2] + bw / 2);
        s.put(b.inner, x, y, b.h > 0.26 ? clamp((pay.get(b.key)?.moved ?? 0) * 4 - 3) * pour : 0);
      }
      const paid = [...pay.values()].filter((p) => p.moved > 0.92).at(-1)?.step;
      if (cov && t > 23.8 && wo > 0.05) {
        const [x, y] = s.project(0, Math.max(topA - sa * k, topL - sl * k) + 0.6, 0);
        s.put(mid, x, small ? 22 : y, wo, [["name", "Vốn lưu động"], ["big", fmtSignedTy(wc, true) + (small ? "" : " tỷ")]]);
      } else if (cov && debt && pour > 0.5 && t < 23.5) {
        const [x, y] = s.project(0, base + debt.h / 2 + 0.25, 0);
        s.put(mid, x, small ? 22 : y, (pour - 0.5) * 2, paid?.covered
          ? [["name", "Đủ trả nợ"], ["up", `Dư ${fmtTy0(paid.left)} tỷ`]] : [["name", "Trả được"], ["big", fmtPctInt((paid?.ratio ?? 0) * 100)]]);
      } else s.put(mid, 0, 0, 0);
      const [x, y] = s.project(0, HIGH + 0.42, 0);
      s.put(top, x, y - (small ? 14 : 0), bo > 0.05 ? bo : 0);
    };
  },
};
