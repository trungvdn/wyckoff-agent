// Lớp diễn đạt: chuyển câu kỹ thuật của engine Wyckoff (điều kiện xác nhận Markdown, `Condition.detail` ở
// wyckoff/revision.py) sang tiếng Việt dễ đọc cho bản xem trước trang Thị trường. Chỉ đổi cách nói, giữ nguyên mọi
// con số và ngưỡng của engine, không thêm kết luận. Mẫu câu không nhận ra thì trả nguyên văn (viết hoa chữ đầu).
// Module thuần (không import runtime) để test bằng `node --test lib/*.test.mjs`; hàm định dạng số truyền từ ngoài vào.
/** Một điều kiện của `stage.trend_conditions` (wyckoff/revision.py::Condition). */
export type EngineCondition = { key: string; label: string; met: boolean; detail: string };

export type PlainCondition = {
  key: string;
  met: boolean;
  /** Tên điều kiện dễ hiểu (có thể đổi theo đạt hay chưa) */
  label: string;
  /** Diễn giải một câu, giữ số của engine */
  text: string;
  /** Câu gốc của engine, cho tooltip "chi tiết kỹ thuật" */
  raw: string;
  /** Thuật ngữ xuất hiện trong câu, để gắn chú giải */
  terms: string[];
};

/** Số kiểu Việt Nam trong câu của engine ("1.648,63", "0,91") -> number; không đọc được thì null. */
export function parseVn(x: string): number | null {
  const n = Number(x.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

const NUM = "(-?[\\d.]+(?:,\\d+)?)";
const cap = (x: string) => (x ? x[0].toUpperCase() + x.slice(1) : x);
const end = (x: string) => (/[.!?]$/.test(x) ? x : `${x}.`);
const count = (n: string, what: string) => (n === "0" ? `chưa ghi nhận ${what}` : `${n} ${what}`);

/** `fmtPct(x)`: định dạng phần trăm không dấu, ví dụ 2.44 -> "2,44". */
export function plainCondition(c: EngineCondition, fmtPct: (x: number) => string): PlainCondition {
  const raw = c.detail;
  const base = { key: c.key, met: c.met, raw };
  let m: RegExpMatchArray | null;
  switch (c.key) {
    case "breakdown":
      if ((m = raw.match(new RegExp(`^close ${NUM} so với hỗ trợ ${NUM}, thủng từ ${NUM}$`)))) {
        const close = parseVn(m[1]), sup = parseVn(m[2]);
        const pct = close != null && sup ? ((sup - close) / sup) * 100 : null;
        const text = c.met && pct != null && pct > 0
          ? `Giá đóng cửa ${m[1]} thấp hơn vùng hỗ trợ ${m[2]} khoảng ${fmtPct(pct)}% (phiên thủng hỗ trợ đóng cửa ở ${m[3]}).`
          : `Giá đóng cửa ${m[1]} đã trở lại trên vùng hỗ trợ ${m[2]} (phiên thủng hỗ trợ đóng cửa ở ${m[3]}).`;
        return { ...base, label: "Phá vỡ hỗ trợ", text, terms: [] };
      }
      if ((m = raw.match(new RegExp(`^chưa có close dưới ${NUM}$`))))
        return { ...base, label: "Phá vỡ hỗ trợ", text: `Chưa có phiên đóng cửa dưới vùng hỗ trợ ${m[1]}.`, terms: [] };
      break;
    case "lh_ll":
      if ((m = raw.match(/^(\d+) đỉnh thấp hơn, (\d+) đáy thấp hơn sau khi thủng(, close đã vượt đỉnh gần nhất)?$/))) {
        const tail = m[3] ? "; giá đóng cửa đã vượt lại đỉnh gần nhất" : "";
        return {
          ...base, terms: ["LH–LL"],
          label: c.met ? "Cấu trúc giảm: đỉnh, đáy thấp dần" : "Chưa hình thành cấu trúc giảm hoàn chỉnh",
          text: `Sau khi thủng hỗ trợ: ${count(m[1], "đỉnh thấp hơn")}, ${count(m[2], "đáy thấp hơn")}${tail}.`,
        };
      }
      break;
    case "weak_rally":
      if ((m = raw.match(new RegExp(`^hồi ${NUM}% nhịp giảm, volume nhịp hồi ${NUM}x so với nhịp giảm ${NUM}x$`))))
        return {
          ...base, label: "Nhịp hồi yếu", terms: [],
          text: `Giá ${c.met ? "chỉ " : ""}hồi ${m[1]}% nhịp giảm trước đó; khối lượng nhịp hồi bằng ${m[2]} lần trung bình, nhịp giảm ${m[3]} lần.`,
        };
      break;
    case "supply":
      if ((m = raw.match(new RegExp(`^phiên giảm: volume ${NUM}x, biên độ ${NUM} ATR; phiên tăng: volume ${NUM}x, biên độ ${NUM} ATR$`))))
        return {
          ...base, label: "Bên bán áp đảo bên mua", terms: ["ATR"],
          text: `Phiên giảm: khối lượng ${m[1]} lần trung bình, biên độ ${m[2]} ATR; phiên tăng: ${m[3]} lần, ${m[4]} ATR.`,
        };
      if ((m = raw.match(/^chưa đủ phiên để so sánh \((\d+) giảm, (\d+) tăng\)$/)))
        return { ...base, label: "Bên bán áp đảo bên mua", terms: [], text: `Chưa đủ phiên để so sánh (${m[1]} phiên giảm, ${m[2]} phiên tăng).` };
      break;
    case "no_demand":
      if (raw === "không có SOS, không có phiên demand vượt đỉnh gần nhất")
        return {
          ...base, label: "Chưa có lực cầu đủ mạnh", terms: ["SOS"],
          text: "Chưa có phiên tăng mạnh kèm khối lượng lớn (SOS) hay phiên cầu nào đóng cửa vượt đỉnh gần nhất.",
        };
      if ((m = raw.match(/^có SOS (.+)$/)))
        return { ...base, label: "Chưa có lực cầu đủ mạnh", terms: ["SOS"], text: `Đã có phiên tăng mạnh kèm khối lượng lớn (SOS) ngày ${m[1]}.` };
      if ((m = raw.match(new RegExp(`^phiên demand close ${NUM} vượt đỉnh gần nhất$`))))
        return { ...base, label: "Chưa có lực cầu đủ mạnh", terms: [], text: `Có phiên cầu đóng cửa ${m[1]}, vượt đỉnh gần nhất.` };
      break;
  }
  const text = end(cap(raw.replace(/\bclose\b/g, "giá đóng cửa").replace(/\bvolume\b/g, "khối lượng").replace(/\bdemand\b/g, "cầu")));
  return { ...base, label: c.label === "Cấu trúc LH–LL" ? "Cấu trúc đỉnh, đáy thấp dần" : c.label, text, terms: /LH–LL/.test(c.label) ? ["LH–LL"] : [] };
}
