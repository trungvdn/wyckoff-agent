// Hình 3D Kết quả kinh doanh: khối doanh thu bên trái, từng khoản chi bay sang phải, còn lại là lợi nhuận; rồi phóng to phần thay đổi
// so với cùng kỳ (bên trái đẩy lên, bên phải kéo xuống). Số đọc từ API, ở đây chỉ đổi ra độ cao và vị trí.
import { fmtDec1, fmtSignedTy, fmtTy, fmtTy0 } from "@/lib/format";
import type { IncomeDetail } from "@/lib/types";
import { COLORS } from "../shared";
import { HIGH, clamp, ease, easeOut, mix, type Line, type Scene } from "./stage";

export const PROFIT_SCENE: Scene<IncomeDetail> = {
  edges: [0, 4, 9.4, 16, 19.6, 27],
  geo: (w) => (w < 620 ? { W: 1.02, X: 1.12, lab: 80, ext: 3.96 } : { W: 1.6, X: w < 760 ? 1.85 : 2.2, lab: 150, ext: (w < 760 ? 3.7 : 4.4) + 2.3 }),
  build(s, d) {
    const { W: bw, X: bx } = s.geo, small = s.small, one = small ? fmtTy0 : fmtTy;
    const costs = d.costs.filter((c) => c.key !== "net" && c.value > 0);
    const spent = costs.reduce((a, c) => a + c.value, 0);
    const unit = Math.max(d.revenue + d.extra_income, spent) / HIGH;
    // Chồng trái từ dưới lên: lợi nhuận, thuế, tài chính, quản lý, bán hàng, giá vốn
    const profit = d.net_profit > 0 ? [{ key: "net", label: "Lợi nhuận sau thuế", short: "Lợi nhuận", value: d.net_profit }] : [];
    let y = 0;
    const left = [...profit, ...[...costs].reverse()].map((c) => {
      const h = Math.max(0.035, c.value / unit), net = c.key === "net", name = small ? c.short : c.label;
      const b = {
        net, value: c.value, h, y0: y, y1: 0, start: 0, moved: 0, m: s.box(bw, h, COLORS[c.key]), own: s.color(COLORS[c.key]),
        L: s.tag(-1, name, one(c.value)), R: net ? null : s.tag(1, name, one(c.value)),
      };
      y += c.value / unit;
      return b;
    });
    // Thứ tự trả: giá vốn trước, xếp từ đáy chồng phải
    const paid = left.filter((b) => !b.net).reverse();
    y = 0;
    paid.forEach((b, j) => { b.y1 = y; b.start = j ? 9.8 + (j - 1) * 1.45 : 5.2; y += b.value / unit; });
    const rev = s.color("--color-fin-revenue");
    const whole = s.box(bw, d.revenue / unit, "--color-fin-revenue");
    const extra = d.extra_income > 0 ? s.box(bw, Math.max(0.035, d.extra_income / unit), "--color-fin-neutral") : null;
    const revTag = s.tag(-1, "Doanh thu", one(d.revenue) + (small ? "" : " tỷ"));
    const over = d.net_profit < 0 ? s.wire(bw + 0.05, -d.net_profit / unit, "--color-neg") : null;
    const mid = s.label();
    // Phần thay đổi so với cùng kỳ, phóng to cho đầy khung
    const g = d.bridge;
    const zoom = g ? (HIGH * 0.86) / Math.max(g.up, g.down, 1) : 0;
    const sides = ([-1, 1] as const).map((side) => {
      let base = 0;
      const items = (g?.steps ?? []).filter((c) => (side < 0 ? c.value > 0 : c.value < 0)).sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).map((c, j) => {
        const h = Math.max(0.035, Math.abs(c.value) * zoom);
        const b = { h, y0: base, start: 20.5 + (side < 0 ? 0 : 2) + j * 0.42, m: s.box(bw, h, side < 0 ? "--color-fin-profit" : "--color-neg"), tag: s.tag(side, c.label, fmtSignedTy(c.value, small)) };
        base += h;
        return b;
      });
      return { side, items, top: base, head: s.label(), text: [["name", side < 0 ? "Đẩy lên" : "Kéo xuống"], ["value", one(side < 0 ? g?.up : g?.down)]] as Line[] };
    });
    const net = d.costs.find((c) => c.key === "net")?.per100 ?? 0;

    return (t) => {
      const on = 1 - ease((t - 19.6) / 0.8), tint = ease((t - 4.1) / 0.9), dim = t > 16 ? 1 - 0.72 * ease((t - 16.1) / 0.8) : 1, drop = easeOut((t - 0.3) / 0.9);
      let out = 0;
      for (const b of left) {
        const q = b.net ? 0 : ease((t - b.start) / 1.3), arc = Math.sin(q * Math.PI);
        b.moved = q;
        if (q > 0.92) out += b.value;
        b.m.position.set(mix(-bx, bx, q), mix(b.y0, b.y1, q) + b.h / 2 + (1 - drop) * 3 + arc * 0.5, arc * 1.9);
        b.m.material.color.copy(rev).lerp(b.own, tint);
        s.fade(b.m, t < 4.1 ? 0 : on * (b.net ? 1 : dim));
      }
      const solid = t < 4.1 ? clamp((t - 0.3) / 0.3) : 0;
      whole.position.set(-bx, d.revenue / unit / 2 + (1 - drop) * 3, 0);
      s.fade(whole, solid);
      if (extra) {
        extra.position.set(-bx, (d.revenue + d.extra_income / 2) / unit + (1 - easeOut((t - 1.6) / 0.9)) * 2, 0);
        s.fade(extra, t < 4.1 ? clamp((t - 1.6) / 0.3) : 0);
      }
      if (over) { over.position.set(bx, (d.revenue - d.net_profit / 2) / unit, 0); s.fadeWire(over, ease((t - 16) / 0.6) * on); }

      s.place([...left].reverse().map((b) => Object.assign(b.L, { y: b.y0 + b.h / 2, wt: 1 - clamp(b.moved * 2.5 - 0.5), o: tint * (1 - clamp(b.moved * 5)) * on })), -bx, bw);
      s.place([...paid].reverse().flatMap((b) => (b.R ? [Object.assign(b.R, { y: b.y1 + b.h / 2, wt: clamp(b.moved * 2.5 - 1), o: clamp(b.moved * 5 - 4) * on * (dim < 1 ? 0.45 + 0.55 * dim : 1) })] : [])), bx, bw);
      s.place([Object.assign(revTag, { y: HIGH * 0.55, wt: 1, o: clamp((t - 1) / 0.4) * (1 - clamp((t - 3.9) / 0.4)) })], -bx, bw);

      const [mx, my] = s.project(0, HIGH * 0.62, 0), ty = small ? 22 : my;
      if (t < 19.9) {
        s.put(mid, mx, ty, ease((t - 5) / 0.6) * on, t >= 16.2
          ? [["name", d.net_profit >= 0 ? "100 đồng, giữ" : "100 đồng, lỗ"], [d.net_profit >= 0 ? "up" : "down", `${fmtDec1(Math.abs(net))} đồng`]]
          : [["name", "Còn lại"], ["big", one(d.revenue - out) + (small ? "" : " tỷ")]]);
      } else if (g) {
        s.put(mid, mx, ty, ease((t - 24.6) / 0.7), [["name", "Lợi nhuận"], [g.delta > 0 ? "up" : g.delta < 0 ? "down" : "big", `${fmtSignedTy(g.delta)} tỷ`]]);
      }
      for (const { side, items, top, head, text } of sides) {
        for (const b of items) {
          b.m.position.set(side * bx, b.y0 + b.h / 2 + (1 - easeOut((t - b.start) / 0.7)) * 2.6, 0);
          s.fade(b.m, clamp((t - b.start) / 0.3));
        }
        s.place([...items].reverse().map((b) => Object.assign(b.tag, { y: b.y0 + b.h / 2, wt: 1, o: clamp((t - b.start - 0.4) / 0.3) })), side * bx, bw);
        const [x, hy] = s.project(side * bx, top + 0.55, 0);
        s.put(head, x, hy, items.length ? clamp((t - items[items.length - 1].start - 0.5) / 0.4) : 0, text);
      }
    };
  },
};
