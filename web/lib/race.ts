// Đường đua giải tháng (#86, docs/contests.md#đường-đua): phần hình học của biểu đồ. Hạng, khoảng cách, áo, diễn biến do
// server tính (wyckoff/contest_race.py); ở đây chỉ nội suy vị trí giữa hai phiên và xếp nhãn.

export interface TrackPoint { s: number; v: number }

/** Điểm vẽ ROI: thêm vạch xuất phát 0% ở phiên trước phiên đầu có số */
export function roiTrack(points: { s: number; roi_pct: number }[]): TrackPoint[] {
  if (points.length === 0) return [];
  return [{ s: points[0].s - 1, v: 0 }, ...points.map((p) => ({ s: p.s, v: p.roi_pct }))];
}

/** Giá trị tại vị trí `s` (giữa hai phiên thì nội suy thẳng); ngoài khoảng có số thì lấy đầu mút */
export function valueAt(track: TrackPoint[], s: number): number | null {
  if (track.length === 0) return null;
  if (s <= track[0].s) return track[0].v;
  for (let i = 1; i < track.length; i++) {
    const a = track[i - 1], b = track[i];
    if (s <= b.s) return a.v + ((b.v - a.v) * (s - a.s)) / (b.s - a.s);
  }
  return track[track.length - 1].v;
}

/** Bản ghi mới nhất không sau phiên `s`; trước bản đầu tiên thì lấy bản đầu tiên */
export function latestAt<T extends { s: number }>(rows: T[], s: number): T | undefined {
  let out = rows[0];
  for (const r of rows) if (r.s <= s) out = r;
  return out;
}

/** Đẩy các nhãn (đã sắp từ trên xuống) cách nhau ít nhất `gap`, không vượt `max`; trả vị trí mới cùng thứ tự */
export function spreadLabels(ys: number[], gap: number, max: number): number[] {
  const out = [...ys];
  for (let i = 1; i < out.length; i++) out[i] = Math.max(out[i], out[i - 1] + gap);
  let limit = max;
  for (let i = out.length - 1; i >= 0; i--) {
    out[i] = Math.min(out[i], limit);
    limit = out[i] - gap;
  }
  return out;
}

/** Các mốc tròn trên trục ROI, luôn có 0 khi 0 nằm trong khoảng; tối đa khoảng 6 mốc */
export function roiTicks(lo: number, hi: number): number[] {
  const span = Math.max(hi - lo, 0.01);
  const unit = 10 ** Math.floor(Math.log10(span / 5));
  const step = [1, 2, 5, 10].map((m) => m * unit).find((x) => span / x <= 6) ?? 10 * unit;
  const out: number[] = [];
  for (let i = Math.ceil(lo / step); i * step <= hi; i++) out.push(Math.round(i * step * 1e6) / 1e6);
  return out;
}
