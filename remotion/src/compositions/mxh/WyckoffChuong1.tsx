import React from "react";
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { PAPER } from "../../paper/look";
import { Hand, InkPath, Sheet, Stamp, useImpact, usePop, useProgress } from "../../paper/kit";
import { Sfx, Splatter, WordCaption, useCue } from "../../paper/scene";
import { Chip, HBars, Head, Hi, Page, Reason, Source, makeSeries } from "./dola/kit";

/**
 * "Phương pháp Wyckoff, Chương 1: đặt đúng câu hỏi" (9:16, Sổ tay giấy, giọng Gemini Aoede, không nhạc nền, 12 trang):
 * mua theo hai đáy rồi thủng đáy, lối mòn đoán giá, mô hình là giả thuyết, năm câu hỏi của nhà quản lý danh mục, ba
 * nhân chứng giá, khối lượng, thời gian, bối cảnh, Composite Man, ba câu hỏi trước khi bấm lệnh, xác suất minh họa,
 * ba cấp độ, vòng lặp quyết định, lời mời theo dõi kênh. Nội dung từ `docs/wyckoff/chapter-01-introduction.md`; lời
 * đọc `scripts/mxh/wyckoff-chuong-1/sceneN.txt`, đối chiếu mục ở `nghien-cuu.md`; giọng ở `public/mxh/wyckoff-chuong-1/`.
 *
 * `MXH-WyckoffChuong1`: video đầy đủ. `MXH-WyckoffChuong1-Mau`: từng trang không có giọng.
 */

const LP = "mxh/lam-phat";
const SRC = "Khóa Phương pháp Wyckoff, Chương 1";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** Chữ bị gạch ngang bằng nét mực đỏ từ khung `at`. */
const Strike: React.FC<{ at: number; children: React.ReactNode; size?: number; color?: string }> = ({ at, children, size = 40, color = PAPER.inkSoft }) => {
  const p = useProgress(at, 12);
  return (
    <span style={{ position: "relative", display: "inline-block" }}>
      <Hand size={size} color={color}>
        {children}
      </Hand>
      <svg width="100%" height={size} viewBox="0 0 100 10" preserveAspectRatio="none" style={{ position: "absolute", left: -6, right: -6, top: size * 0.32, width: "calc(100% + 12px)", overflow: "visible" }}>
        <InkPath d="M0 6 C 30 3, 70 8, 100 4" progress={p} color={PAPER.red} width={1.6} />
      </svg>
    </span>
  );
};

/** Giấy note vàng có chữ viết tay, bật ra ở khung `at`. */
const Note: React.FC<{ at: number; rotate?: number; size?: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ at, rotate = 1, size = 36, children, style }) => (
  <Sheet at={at - 4} rotate={rotate} color={PAPER.sticky} tape={false} style={{ padding: "16px 24px", textAlign: "center", ...style }}>
    <Hand size={size} color={PAPER.ink} style={{ lineHeight: 1.2 }}>
      {children}
    </Hand>
  </Sheet>
);

/**
 * Biểu đồ nhỏ vẽ tay: phần mô hình (`setup`, mực đen) vẽ từ khung `at`, rồi từng đoạn diễn biến sau đó (`after`, màu
 * riêng) nối tiếp; `lines` là đường ngang nét đứt (đáy, đường viền cổ, kháng cự) kèm nhãn.
 */
type Seg = { d: string; color: string };
type Vol = { x: number; h: number; hi?: boolean };
const Mini: React.FC<{ at: number; setup: string; after: Seg[]; lines?: { y: number; label: string }[]; vols?: Vol[]; w?: number; h?: number }> = ({ at, setup, after, lines = [], vols = [], w = 400, h = 220 }) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame, [at, at + 22], [0, 1], clamp);
  return (
    <svg width={w} height={h} viewBox="0 0 400 220" style={{ overflow: "visible" }}>
      {lines.map((l) => (
        <g key={l.y} opacity={p}>
          <line x1={0} x2={400} y1={l.y} y2={l.y} stroke={PAPER.blue} strokeWidth={2.5} strokeDasharray="10 8" />
          <text x={398} y={l.y - 8} textAnchor="end" fontFamily={PAPER.hand} fontSize={22} fill={PAPER.blue}>
            {l.label}
          </text>
        </g>
      ))}
      {vols.map((v) => {
        // Cột khối lượng mọc lên lúc nét giá đi tới đúng vị trí x của cột
        const g = interpolate(p, [Math.max(0, v.x / 400 - 0.08), Math.min(1, v.x / 400 + 0.04)], [0, 1], clamp);
        return <rect key={v.x} x={v.x - 9} y={220 - v.h * g} width={18} height={v.h * g} fill={v.hi ? PAPER.red : PAPER.inkSoft} opacity={v.hi ? 0.75 : 0.4} />;
      })}
      <InkPath d={setup} progress={p} color={PAPER.ink} width={5} />
      {after.map((s, i) => (
        <InkPath key={i} d={s.d} progress={interpolate(frame, [at + 24 + i * 12, at + 36 + i * 12], [0, 1], clamp)} color={s.color} width={6} />
      ))}
    </svg>
  );
};

const HS = "M10 175 L60 115 L95 140 L150 40 L205 140 L240 115 L285 160";
const DB = "M10 30 L80 165 L140 90 L200 165 L265 75";

/* ---------------------------------------------------------------------------------------------------------------- */

const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const cue = useCue();
  const two = cue("hai đáy", 20);
  const buy = cue("mua vào", 80);
  const later = cue("ba phiên", 110);
  const book = cue("sách sai", 170);
  const wrong = cue("cái sai", 210);
  const ask = cue("cách đặt", 330);
  const up = interpolate(frame, [two, buy], [0, 1], clamp);
  const down = interpolate(frame, [later, later + 30], [0, 1], clamp);
  const ring = interpolate(frame, [later + 30, later + 44], [0, 1], clamp);
  const shake = useImpact(wrong, 14);
  const dim = interpolate(frame, [wrong + 2, wrong + 12], [1, 0.1], clamp);
  const pop = usePop(buy, 12);
  return (
    <Page n={1} crumpled>
      <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px)` }}>
        <AbsoluteFill style={{ opacity: dim }}>
          <Head kicker="Phương pháp Wyckoff · Chương 1" size={96}>
            Mua đúng
            <br />
            <Hi at={two}>như sách</Hi>
          </Head>
          <div style={{ position: "absolute", top: 450, left: 70, width: 940 }}>
            <Sheet at={two - 6} rotate={-0.8} style={{ padding: "26px 24px 18px" }}>
              <Hand size={30} color={PAPER.inkSoft}>
                Mô hình hai đáy (tình huống giả định)
              </Hand>
              <svg width={880} height={470} viewBox="0 0 880 470" style={{ overflow: "visible" }}>
                <line x1={20} x2={860} y1={330} y2={330} stroke={PAPER.blue} strokeWidth={3} strokeDasharray="12 10" opacity={up} />
                <text x={850} y={320} textAnchor="end" fontFamily={PAPER.hand} fontSize={28} fill={PAPER.blue} opacity={up}>
                  vùng đáy
                </text>
                <InkPath d="M30 60 L190 330 L330 190 L470 330 L640 120" progress={up} color={PAPER.ink} width={7} />
                <text x={190} y={378} textAnchor="middle" fontFamily={PAPER.hand} fontSize={30} fill={PAPER.ink} opacity={up}>
                  đáy 1
                </text>
                <text x={470} y={378} textAnchor="middle" fontFamily={PAPER.hand} fontSize={30} fill={PAPER.ink} opacity={up > 0.7 ? 1 : 0}>
                  đáy 2
                </text>
                <g transform={`translate(640 120) scale(${pop})`}>
                  <circle r={16} fill={PAPER.green} />
                  <text y={-30} textAnchor="middle" fontFamily={PAPER.serif} fontWeight={900} fontSize={40} fill={PAPER.green}>
                    MUA
                  </text>
                </g>
                <InkPath d="M640 120 L700 210 L760 280 L850 440" progress={down} color={PAPER.red} width={7} />
                <ellipse cx={850} cy={440} rx={46} ry={34} fill="none" stroke={PAPER.red} strokeWidth={5} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - ring} filter="url(#ink-line)" />
              </svg>
            </Sheet>
          </div>
          <div style={{ position: "absolute", top: 1070, left: 150, width: 780 }}>
            <Note at={book} rotate={-1.2}>
              Sách sai à? <span style={{ color: PAPER.red }}>Không hẳn.</span>
            </Note>
          </div>
        </AbsoluteFill>
        <Splatter at={wrong} color={PAPER.red} cx={540} cy={800} />
        <Stamp at={wrong} size={100} rotate={-6} style={{ left: 110, top: 720, width: 860, whiteSpace: "nowrap" }}>
          CÂU HỎI SAI?
        </Stamp>
        <Hand size={46} color={PAPER.ink} at={ask} style={{ position: "absolute", top: 1010, left: 0, right: 0, textAlign: "center" }}>
          Trang đầu: học cách <Hi at={ask + 6}>đặt câu hỏi</Hi>
        </Hand>
      </AbsoluteFill>
      <Source>{SRC} · tình huống minh họa</Source>
      <WordCaption />
      <Sfx name="ting.wav" at={buy} volume={0.35} />
      <Sfx name="lat-the.wav" at={book - 4} volume={0.4} />
      <Sfx name="cop.wav" at={wrong} volume={0.6} />
      <Sfx name="da-quang.wav" at={ask + 6} volume={0.35} />
    </Page>
  );
};

const LoiMon: React.FC = () => {
  const cue = useCue();
  const qs = [
    { t: "Đây có phải Spring?", at: cue("spring", 40), r: -2 },
    { t: "Có nên mua lúc này?", at: cue("nên mua", 70), r: 1.5 },
    { t: "Giá còn tăng nữa?", at: cue("còn tăng", 100), r: 1 },
    { t: "Khi nào thì bán?", at: cue("khi nào", 130), r: -1.5 },
  ];
  const guess = cue("đoán giá", 170);
  const steps = [
    { t: "Thấy mô hình", at: cue("thấy mô hình", 210) },
    { t: "Đoán hướng", at: cue("đoán hướng", 230) },
    { t: "Bấm lệnh", at: cue("bấm lệnh", 250) },
  ];
  const hs = cue("vai đầu vai", 280);
  const db = cue("hai đáy thì", 320);
  const mi = cue("mì gói", 370);
  return (
    <Page n={2}>
      <Head kicker="Lối mòn quen thuộc" size={96}>
        Tất cả để <Hi at={guess}>đoán giá</Hi>
      </Head>
      <div style={{ position: "absolute", top: 400, left: 80, right: 70, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 22 }}>
        {qs.map((q) => (
          <Note key={q.t} at={q.at} rotate={q.r} size={36}>
            {q.t}
          </Note>
        ))}
      </div>
      <div style={{ position: "absolute", top: 720, left: 70, right: 60, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        {steps.map((s, i) => (
          <React.Fragment key={s.t}>
            <div style={{ width: 270 }}>
              <Sheet at={s.at - 4} rotate={i % 2 ? 1 : -1} tape={false} style={{ padding: "22px 10px", textAlign: "center", border: `3px solid ${PAPER.ink}` }}>
                <Hand size={36} color={PAPER.ink}>
                  {s.t}
                </Hand>
              </Sheet>
            </div>
            {i < 2 ? (
              <Hand size={60} color={PAPER.inkSoft} at={steps[i + 1].at - 2}>
                →
              </Hand>
            ) : null}
          </React.Fragment>
        ))}
      </div>
      <div style={{ position: "absolute", top: 880, left: 60, right: 50, display: "flex", gap: 24 }}>
        {[
          { at: hs, t: "Vai đầu vai", act: "→ bán", c: PAPER.red, setup: HS, after: [{ d: "M285 160 L380 210", color: PAPER.red }], line: { y: 140, label: "viền cổ" }, r: -1.5 },
          { at: db, t: "Hai đáy", act: "→ mua", c: PAPER.green, setup: DB, after: [{ d: "M265 75 L380 15", color: PAPER.green }], line: { y: 90, label: "đỉnh giữa" }, r: 1.5 },
        ].map((m) => (
          <div key={m.t} style={{ flex: 1 }}>
            <Sheet at={m.at - 6} rotate={m.r} style={{ padding: "26px 16px 14px", textAlign: "center" }}>
              <Mini at={m.at - 2} setup={m.setup} after={m.after} lines={[m.line]} w={420} h={200} />
              <Hand size={36} color={PAPER.ink}>
                {m.t} <span style={{ color: m.c }}>{m.act}</span>
              </Hand>
            </Sheet>
          </div>
        ))}
      </div>
      <div style={{ position: "absolute", top: 1240, left: 200, width: 700 }}>
        <Note at={mi} rotate={-1.5} size={38}>
          gọn như công thức <span style={{ color: PAPER.red }}>nấu mì gói</span>
        </Note>
      </div>
      <Source>{SRC}, mục 2.1</Source>
      <WordCaption />
      {qs.map((q, i) => (
        <Sfx key={q.t} name={`buoc-${(i % 3) + 1}.wav`} at={q.at - 4} volume={0.35} />
      ))}
      <Sfx name="da-quang.wav" at={guess} volume={0.35} />
      {steps.map((s) => (
        <Sfx key={s.t} name="lat-the.wav" at={s.at - 4} volume={0.3} />
      ))}
      <Sfx name="lat-the.wav" at={hs - 6} volume={0.35} />
      <Sfx name="lat-the.wav" at={db - 6} volume={0.35} />
      <Sfx name="bop.wav" dir={LP} at={mi - 4} volume={0.4} />
    </Page>
  );
};

const KhongDocSach: React.FC = () => {
  const frame = useCurrentFrame();
  const cue = useCue();
  const book = cue("sách giáo", 20);
  const items = [
    { t: "Hai đáy thủng đáy", at: cue("hai đáy có", 60), setup: "M10 30 L80 160 L140 90 L200 160 L250 100", after: [{ d: "M250 100 L300 150 L380 210", color: PAPER.red }], lines: [{ y: 160, label: "đáy" }] },
    { t: "Vai đầu vai không giảm", at: cue("vai đầu vai", 120), setup: HS, after: [{ d: "M285 160 L330 100 L380 30", color: PAPER.red }], lines: [{ y: 140, label: "viền cổ" }] },
    { t: "Vượt kháng cự rồi quay về", at: cue("vượt kháng", 170), setup: "M10 150 L60 85 L110 150 L160 85 L210 150 L260 35", after: [{ d: "M260 35 L310 120 L350 145 L385 110", color: PAPER.red }], lines: [{ y: 70, label: "kháng cự" }, { y: 165, label: "hỗ trợ" }] },
    { t: "Giảm mạnh, rồi tăng tiếp", at: cue("một phiên giảm", 230), setup: "M10 205 L80 160 L150 120 L210 60", after: [{ d: "M210 60 L240 150", color: PAPER.red }, { d: "M240 150 L310 95 L385 20", color: PAPER.green }], lines: [] },
  ];
  const value = cue("vẫn có giá trị", 300);
  const conc = cue("kết luận", 340);
  const hyp = cue("giả thuyết", 380);
  const shake = useImpact(hyp, 12);
  const dim = interpolate(frame, [hyp + 2, hyp + 12], [1, 0.1], clamp);
  return (
    <Page n={3}>
      <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px)` }}>
        <AbsoluteFill style={{ opacity: dim }}>
          <Head kicker="Nhưng" size={92}>
            Thị trường
            <br />
            <Hi at={book}>không đọc sách</Hi>
          </Head>
          <div style={{ position: "absolute", top: 450, left: 60, right: 50, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 22 }}>
            {items.map((it, i) => (
              <Sheet key={it.t} at={it.at - 6} rotate={i % 3 ? 1.2 : -1.2} tape={false} style={{ padding: "16px 12px 10px", textAlign: "center", borderTop: `6px solid ${PAPER.red}` }}>
                <Mini at={it.at - 2} setup={it.setup} after={it.after} lines={it.lines} w={430} h={210} />
                <Hand size={32} color={PAPER.ink}>
                  {it.t}
                </Hand>
              </Sheet>
            ))}
          </div>
          <div style={{ position: "absolute", top: 1060, left: 120, width: 840 }}>
            <Note at={value} rotate={1}>
              Mô hình vẫn có giá trị. Sai là coi mô hình là <span style={{ color: PAPER.red }}>kết luận</span>
            </Note>
          </div>
        </AbsoluteFill>
        <Splatter at={hyp} color={PAPER.red} cx={540} cy={760} />
        <Stamp at={hyp} size={100} rotate={-5} style={{ left: 130, top: 660, width: 820, whiteSpace: "nowrap" }}>
          GIẢ THUYẾT
        </Stamp>
        <Hand size={44} color={PAPER.ink} at={hyp + 10} style={{ position: "absolute", top: 870, left: 0, right: 0, textAlign: "center" }}>
          cần kiểm chứng, không phải kết luận
        </Hand>
      </AbsoluteFill>
      <Source>{SRC}, mục 2.2</Source>
      <WordCaption />
      <Sfx name="da-quang.wav" at={book} volume={0.35} />
      {items.map((it) => (
        <React.Fragment key={it.t}>
          <Sfx name="lat-the.wav" at={it.at - 6} volume={0.3} />
        </React.Fragment>
      ))}
      <Sfx name="lat-the.wav" at={value - 4} volume={0.4} />
      <Sfx name="gach.wav" at={conc} volume={0.3} />
      <Sfx name="cop.wav" at={hyp} volume={0.6} />
    </Page>
  );
};

const NamCauHoi: React.FC = () => {
  const cue = useCue();
  const five = cue("năm câu", 40);
  const rows = [
    { n: "1", k: "Bằng chứng", t: "cung, cầu, dòng tiền đang cho thấy gì?", at: cue("bằng chứng gì", 70), c: PAPER.blue },
    { n: "2", k: "Giả thuyết", t: "kịch bản nào nhiều bằng chứng nhất?", at: cue("kịch bản nào", 130), c: PAPER.blue },
    { n: "3", k: "Độ tin cậy", t: "tin kịch bản đó đến mức nào?", at: cue("mình tin", 180), c: PAPER.blue },
    { n: "4", k: "Phân bổ vốn", t: "tăng, giảm hay giữ tỷ trọng?", at: cue("nên tăng", 220), c: PAPER.green },
    { n: "5", k: "Điều kiện vô hiệu", t: "điều gì chứng minh mình sai?", at: cue("điều gì xảy", 260), c: PAPER.red },
  ];
  const nov = cue("người mới", 310);
  const pro = cue("người có", 350);
  return (
    <Page n={4}>
      <Head kicker="Nhà quản lý danh mục hỏi gì?" size={96}>
        <Hi at={five}>Năm câu hỏi</Hi>
      </Head>
      <div style={{ position: "absolute", top: 360, left: 40, right: 60, display: "flex", flexDirection: "column", gap: 12 }}>
        {rows.map((r) => (
          <Reason key={r.n} n={r.n} at={r.at} color={r.c}>
            <Hand size={36} color={r.c}>
              {r.k}
            </Hand>
            <Hand size={30} color={PAPER.ink}>
              {r.t}
            </Hand>
          </Reason>
        ))}
      </div>
      <div style={{ position: "absolute", top: 1050, left: 70, right: 60, display: "flex", gap: 30 }}>
        <div style={{ flex: 1 }}>
          <Sheet at={nov - 4} rotate={-1.5} style={{ padding: "30px 18px 18px", textAlign: "center" }}>
            <Hand size={30} color={PAPER.inkSoft}>
              Người mới
            </Hand>
            <Hand size={38} color={PAPER.ink}>
              tìm <span style={{ color: PAPER.red }}>1</span> đáp án đúng
            </Hand>
          </Sheet>
        </div>
        <div style={{ flex: 1 }}>
          <Sheet at={pro - 4} rotate={1.5} style={{ padding: "30px 18px 18px", textAlign: "center" }}>
            <Hand size={30} color={PAPER.inkSoft}>
              Người có kinh nghiệm
            </Hand>
            <Hand size={38} color={PAPER.ink}>
              chuẩn bị <span style={{ color: PAPER.green }}>nhiều</span> kịch bản
            </Hand>
          </Sheet>
        </div>
      </div>
      <Source>{SRC}, mục 2.3</Source>
      <WordCaption />
      <Sfx name="da-quang.wav" at={five} volume={0.35} />
      {rows.map((r, i) => (
        <Sfx key={r.n} name={`buoc-${(i % 3) + 1}.wav`} at={r.at - 4} volume={0.35} />
      ))}
      <Sfx name="lat-the.wav" at={nov - 4} volume={0.4} />
      <Sfx name="lat-the.wav" at={pro - 4} volume={0.4} />
    </Page>
  );
};

const NhanChung: React.FC = () => {
  const cue = useCue();
  const turn = cue("thành", 50);
  const three = cue("ba nhân chứng", 110);
  const cols = [
    { k: "Giá", at: cue("giá kể", 140), c: PAPER.blue, lines: ["biên độ", "chỗ đóng cửa", "phản ứng ở hỗ trợ, kháng cự"] },
    { k: "Khối lượng", at: cue("khối lượng cho", 200), c: PAPER.green, lines: ["sôi động tới đâu"] },
    { k: "Thời gian", at: cue("thời gian cho", 280), c: GOLD, lines: ["cung hấp thụ", "nhanh hay chậm"] },
  ];
  const mute = cue("không khai", 250);
  return (
    <Page n={5}>
      <Head kicker="Wyckoff đổi câu hỏi" size={96}>
        <Hi at={three}>Ba nhân chứng</Hi>
      </Head>
      <div style={{ position: "absolute", top: 380, left: 120, right: 70 }}>
        <Strike at={turn} size={44}>
          Giá sẽ đi về đâu?
        </Strike>
        <Hand size={48} color={PAPER.ink} at={turn + 4} style={{ marginTop: 14 }}>
          → Thị trường <span style={{ color: PAPER.red }}>đang nói gì</span>?
        </Hand>
      </div>
      <div style={{ position: "absolute", top: 610, left: 50, right: 50, display: "flex", gap: 20, alignItems: "flex-start" }}>
        {cols.map((c, i) => (
          <div key={c.k} style={{ flex: 1 }}>
            <Sheet at={c.at - 4} rotate={i === 1 ? 1.5 : -1.5} style={{ padding: "34px 16px 22px", minHeight: 380, borderTop: `8px solid ${c.c}` }}>
              <div style={{ fontFamily: PAPER.serif, fontWeight: 900, fontSize: 46, color: c.c, textAlign: "center", lineHeight: 1.05 }}>{c.k}</div>
              <div style={{ height: 16 }} />
              {c.lines.map((l, k) => (
                <Hand key={l} size={32} color={PAPER.ink} at={c.at + 6 + k * 8} style={{ lineHeight: 1.2, marginBottom: 8 }}>
                  • {l}
                </Hand>
              ))}
              {c.k === "Khối lượng" ? (
                <Hand size={30} color={PAPER.red} at={mute} style={{ lineHeight: 1.2, marginTop: 6 }}>
                  đứng một mình: không khai ai đang thắng
                </Hand>
              ) : null}
            </Sheet>
          </div>
        ))}
      </div>
      <Source>{SRC}, mục 3</Source>
      <WordCaption />
      <Sfx name="gach.wav" at={turn} volume={0.35} />
      <Sfx name="da-quang.wav" at={three} volume={0.35} />
      {cols.map((c) => (
        <Sfx key={c.k} name="lat-the.wav" at={c.at - 4} volume={0.4} />
      ))}
      <Sfx name="but-chi.wav" at={mute} duration={16} volume={0.25} />
    </Page>
  );
};

/** Biểu đồ nhỏ: đường xu hướng (giảm dài hoặc tăng dài) kết thúc bằng một cây nến đỏ lớn, cột khối lượng cao vọt. */
const Context: React.FC<{ kind: "down" | "up"; at: number; candle: number }> = ({ kind, at, candle }) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame, [at, at + 24], [0, 1], clamp);
  const c = interpolate(frame, [candle, candle + 8], [0, 1], clamp);
  const ring = interpolate(frame, [candle + 8, candle + 22], [0, 1], clamp);
  const pts = kind === "down" ? "M20 30 L90 70 L150 60 L220 120 L280 110 L350 170" : "M20 190 L90 150 L150 160 L220 100 L280 110 L350 50";
  const cy = kind === "down" ? 165 : 45;
  const vols = [30, 34, 26, 38, 30, 34, 28, 36];
  return (
    <svg width={520} height={300} viewBox="0 0 520 300" style={{ overflow: "visible" }}>
      <InkPath d={pts} progress={p} color={PAPER.ink} width={5} />
      <g opacity={c}>
        <line x1={400} x2={400} y1={cy - 20} y2={cy + 100} stroke={PAPER.red} strokeWidth={4} />
        <rect x={384} y={cy} width={32} height={80} fill={PAPER.red} rx={3} />
      </g>
      {vols.map((v, i) => (
        <rect key={i} x={20 + i * 42} y={290 - v * p} width={28} height={v * p} fill={PAPER.inkSoft} opacity={0.45} />
      ))}
      <rect x={384} y={290 - 90 * c} width={32} height={90 * c} fill={PAPER.red} opacity={0.85} />
      <text x={400} y={190 - (kind === "up" ? 0 : 0)} dx={50} textAnchor="start" fontFamily={PAPER.hand} fontSize={26} fill={PAPER.red} opacity={c}>
        KL lớn
      </text>
      <ellipse cx={400} cy={cy + 40} rx={44} ry={78} fill="none" stroke={PAPER.red} strokeWidth={4} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - ring} filter="url(#ink-line)" />
    </svg>
  );
};

const BoiCanh: React.FC = () => {
  const cue = useCue();
  const alone = cue("riêng lẻ", 30);
  const same = cue("cùng một cây", 70);
  const down = cue("giảm dài", 120);
  const panic = cue("hoảng loạn", 160);
  const up = cue("tăng dài", 200);
  const supply = cue("tràn ra", 250);
  const two = cue("cùng một lời", 280);
  const ctx = cue("bối cảnh mới", 330);
  return (
    <Page n={6}>
      <Head kicker="Đừng hỏi cung một nhân chứng" size={80}>
        <Hi at={ctx}>Bối cảnh</Hi> quyết định
      </Head>
      <Hand size={34} color={PAPER.inkSoft} at={alone} style={{ position: "absolute", top: 380, left: 130, right: 70 }}>
        Cùng một cây nến giảm mạnh, khối lượng lớn:
      </Hand>
      {[
        { at: down, kind: "down" as const, label: "Sau một đợt giảm dài", read: "có thể: người bán hoảng loạn tháo chạy", rd: panic, top: 450, r: -1 },
        { at: up, kind: "up" as const, label: "Sau một đợt tăng dài", read: "có thể: nguồn cung bắt đầu tràn ra", rd: supply, top: 820, r: 1 },
      ].map((b) => (
        <div key={b.kind} style={{ position: "absolute", top: b.top, left: 70, width: 940 }}>
          <Sheet at={b.at - 6} rotate={b.r} style={{ padding: "22px 22px 14px", display: "flex", gap: 10, alignItems: "center" }}>
            <Context kind={b.kind} at={b.at - 2} candle={Math.max(same, b.at + 14)} />
            <div style={{ flex: 1 }}>
              <Hand size={34} color={PAPER.ink}>
                {b.label}
              </Hand>
              <Hand size={32} color={PAPER.red} at={b.rd - 4} style={{ marginTop: 12, lineHeight: 1.2 }}>
                {b.read}
              </Hand>
            </div>
          </Sheet>
        </div>
      ))}
      <div style={{ position: "absolute", top: 1200, left: 150, width: 780 }}>
        <Note at={two} rotate={-1}>
          Cùng một lời khai, hai câu chuyện
        </Note>
      </div>
      <Source>{SRC}, mục 3.4 · hai bối cảnh là ví dụ minh họa</Source>
      <WordCaption />
      <Sfx name="lat-the.wav" at={down - 6} volume={0.4} />
      <Sfx name="lat-the.wav" at={up - 6} volume={0.4} />
      <Sfx name="lat-the.wav" at={two - 4} volume={0.4} />
      <Sfx name="da-quang.wav" at={ctx} volume={0.35} />
    </Page>
  );
};

/** Người vẽ tay đội mũ, vẽ dần từ khung `at`. */
const Figure: React.FC<{ at: number }> = ({ at }) => {
  const frame = useCurrentFrame();
  const p = (k: number) => interpolate(frame, [at + k * 5, at + k * 5 + 10], [0, 1], clamp);
  return (
    <svg width={300} height={380} viewBox="0 0 300 380" style={{ overflow: "visible" }}>
      <InkPath d="M150 60 m-46 0 a46 46 0 1 0 92 0 a46 46 0 1 0 -92 0" progress={p(0)} width={6} />
      <InkPath d="M95 22 L205 22 M118 22 L122 -30 L178 -30 L182 22" progress={p(1)} width={6} />
      <InkPath d="M150 106 L150 250" progress={p(2)} width={7} />
      <InkPath d="M150 140 L80 210 M150 140 L220 210" progress={p(3)} width={6} />
      <InkPath d="M150 250 L95 350 M150 250 L205 350" progress={p(4)} width={6} />
      <InkPath d="M150 112 L140 150 L150 175 L160 150 Z" progress={p(3)} color={PAPER.red} width={4} />
    </svg>
  );
};

const CompositeMan: React.FC = () => {
  const cue = useCue();
  const orgs = [
    { t: "quỹ đầu tư", at: cue("quỹ đầu", 40) },
    { t: "quỹ hưu trí", at: cue("quỹ hưu", 60) },
    { t: "bảo hiểm", at: cue("bảo hiểm", 80) },
    { t: "ngân hàng", at: cue("ngân hàng", 100) },
  ];
  const cm = cue("composite man", 150);
  const boss = cue("ông trùm", 190);
  const think = cue("cách nghĩ", 230);
  const up = cue("tăng mạnh", 270);
  const flat = cue("đi ngang", 340);
  return (
    <Page n={7}>
      <Head kicker="Phía sau giá" size={96}>
        <Hi at={cm}>Composite Man</Hi>
      </Head>
      <div style={{ position: "absolute", top: 380, left: 90, right: 60, display: "flex", flexWrap: "wrap", gap: 12 }}>
        {orgs.map((o) => (
          <Chip key={o.t} at={o.at} size={32}>
            {o.t}
          </Chip>
        ))}
      </div>
      <div style={{ position: "absolute", top: 540, left: 110 }}>
        <Figure at={cm - 6} />
        <Hand size={34} color={PAPER.ink} at={cm + 10} style={{ textAlign: "center", marginTop: 6 }}>
          nhân vật tưởng tượng
        </Hand>
      </div>
      <div style={{ position: "absolute", top: 600, left: 480, right: 60 }}>
        <Strike at={boss + 10} size={42} color={PAPER.ink}>
          ông trùm giật dây
        </Strike>
        <div style={{ height: 30 }} />
        <Note at={think} rotate={1.5} size={40}>
          chỉ là <span style={{ color: PAPER.green }}>một cách nghĩ</span> về dòng vốn lớn
        </Note>
      </div>
      <div style={{ position: "absolute", top: 1010, left: 70, right: 50, display: "flex", gap: 22 }}>
        {[
          {
            at: up,
            kind: "con" as const,
            t: "Tăng mạnh chưa chắc khỏe",
            s: "KL lớn ở vùng cao, giá thất bại ở kháng cự",
            setup: "M10 200 L110 120 L170 50 L205 80 L245 48 L280 82 L320 46 L355 85 L390 70",
            lines: [{ y: 42, label: "kháng cự" }],
            vols: [30, 70, 110, 150, 190, 230, 270, 310, 350].map((x) => ({ x, h: x < 160 ? 22 : 62, hi: x >= 160 })),
            r: -1.2,
          },
          {
            at: flat,
            kind: "pro" as const,
            t: "Đi ngang lâu chưa chắc yếu",
            s: "thử lại hỗ trợ, KL thấp dần",
            setup: "M10 140 L60 65 L110 140 L170 70 L225 140 L285 72 L340 140 L390 90",
            lines: [{ y: 145, label: "hỗ trợ" }],
            vols: [
              { x: 110, h: 60, hi: false },
              { x: 225, h: 38, hi: false },
              { x: 340, h: 18, hi: false },
            ],
            r: 1.2,
          },
        ].map((c) => (
          <div key={c.t} style={{ flex: 1 }}>
            <Sheet at={c.at - 6} rotate={c.r} tape={false} style={{ padding: "18px 14px 12px", textAlign: "center", borderTop: `6px solid ${c.kind === "con" ? PAPER.red : PAPER.green}` }}>
              <Mini at={c.at - 2} setup={c.setup} after={[]} lines={c.lines} vols={c.vols} w={430} h={220} />
              <Hand size={32} color={c.kind === "con" ? PAPER.red : PAPER.green} style={{ marginTop: 8 }}>
                {c.t}
              </Hand>
              <Hand size={27} color={PAPER.ink} at={c.at + 10} style={{ lineHeight: 1.15 }}>
                {c.s}
              </Hand>
            </Sheet>
          </div>
        ))}
      </div>
      <Source>{SRC}, mục 4</Source>
      <WordCaption />
      {orgs.map((o) => (
        <Sfx key={o.t} name="lat-the.wav" at={o.at - 2} volume={0.28} />
      ))}
      <Sfx name="but-chi.wav" at={cm - 6} duration={34} volume={0.3} />
      <Sfx name="da-quang.wav" at={cm} volume={0.35} />
      <Sfx name="gach.wav" at={boss + 10} volume={0.35} />
      <Sfx name="lat-the.wav" at={think - 4} volume={0.4} />
      <Sfx name="lat-the.wav" at={up - 2} volume={0.3} />
      <Sfx name="lat-the.wav" at={flat - 2} volume={0.3} />
    </Page>
  );
};

const BaCauHoi: React.FC = () => {
  const cue = useCue();
  const q1 = cue("điều gì đã", 50);
  const facts = [
    { t: "giá −5%", at: cue("5%", 90) },
    { t: "KL ×2 trung bình 20 phiên", at: cue("gấp đôi", 110) },
    { t: "đóng cửa sát đáy phiên", at: cue("đóng cửa", 140) },
    { t: "thủng hỗ trợ gần nhất", at: cue("thủng hỗ", 160) },
  ];
  const q2 = cue("tại sao", 190);
  const q3 = cue("tôi nên", 250);
  const doc = cue("đi khám", 290);
  const last = cue("hành động luôn", 360);
  return (
    <Page n={8}>
      <Head kicker="Trước khi bấm lệnh" size={96}>
        Ba câu hỏi
      </Head>
      <div style={{ position: "absolute", top: 370, left: 40, right: 60, display: "flex", flexDirection: "column", gap: 14 }}>
        <Reason n="1" at={q1} color={PAPER.blue}>
          <Hand size={36} color={PAPER.blue}>
            Điều gì đã xảy ra?
          </Hand>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 10 }}>
            {facts.map((f) => (
              <Chip key={f.t} at={f.at} size={27}>
                <span style={{ fontVariantNumeric: "tabular-nums" }}>{f.t}</span>
              </Chip>
            ))}
          </div>
        </Reason>
        <Reason n="2" at={q2} color={GOLD}>
          <Hand size={36} color={GOLD}>
            Tại sao có thể xảy ra?
          </Hand>
          <Hand size={30} color={PAPER.ink}>
            cung đang tăng, hay một nhịp điều chỉnh bình thường?
          </Hand>
        </Reason>
        <Reason n="3" at={q3} color={PAPER.green}>
          <Hand size={36} color={PAPER.green}>
            Tôi nên làm gì?
          </Hand>
          <Hand size={30} color={PAPER.ink}>
            với thông tin đang có
          </Hand>
        </Reason>
      </div>
      <div style={{ position: "absolute", top: 1030, left: 130, width: 820 }}>
        <Note at={doc} rotate={-1.2} size={34}>
          Bác sĩ giỏi không kê đơn trước khi hỏi <span style={{ color: PAPER.red }}>đau ở đâu</span>
        </Note>
      </div>
      <Hand size={48} color={PAPER.ink} at={last} style={{ position: "absolute", top: 1220, left: 0, right: 0, textAlign: "center" }}>
        Hành động là <Hi at={last + 8}>bước cuối cùng</Hi>
      </Hand>
      <Source>{SRC}, mục 5.1 · số liệu ví dụ trong bài</Source>
      <WordCaption />
      <Sfx name="buoc-1.wav" at={q1 - 4} volume={0.4} />
      {facts.map((f) => (
        <Sfx key={f.t} name="lat-the.wav" at={f.at - 2} volume={0.25} />
      ))}
      <Sfx name="buoc-2.wav" at={q2 - 4} volume={0.4} />
      <Sfx name="buoc-3.wav" at={q3 - 4} volume={0.4} />
      <Sfx name="lat-the.wav" at={doc - 4} volume={0.4} />
      <Sfx name="da-quang.wav" at={last + 8} volume={0.35} />
    </Page>
  );
};

const XacSuat: React.FC = () => {
  const cue = useCue();
  const prob = cue("xác suất", 50);
  const a = cue("65%", 120);
  const b = cue("25%", 160);
  const c = cue("10%", 190);
  const demo = cue("minh họa", 220);
  const sure = cue("chắc chắn", 260);
  const most = cue("nhiều bằng chứng nhất", 300);
  const fix = cue("sửa con số", 340);
  return (
    <Page n={9}>
      <Head kicker="Không ai biết trước" size={96}>
        Bài toán <Hi at={prob}>xác suất</Hi>
      </Head>
      <div style={{ position: "absolute", top: 400, left: 60, width: 960 }}>
        <Sheet at={a - 30} rotate={-0.8} style={{ padding: "26px 20px 14px" }}>
          <Hand size={30} color={PAPER.inkSoft}>
            Cổ phiếu vừa thoát khỏi vùng tích lũy
          </Hand>
          <HBars
            max={70}
            width={340}
            row={90}
            labelW={330}
            font={34}
            rows={[
              { name: "Tiếp tục tăng", v: 65, label: "65%", color: PAPER.green, at: a },
              { name: "Quay lại kiểm tra", v: 25, label: "25%", color: PAPER.blue, at: b },
              { name: "Bứt phá thất bại", v: 10, label: "10%", color: PAPER.red, at: c },
            ]}
          />
          <Hand size={30} color={PAPER.red} at={demo} style={{ textAlign: "right" }}>
            số minh họa, không phải dự báo
          </Hand>
        </Sheet>
      </div>
      <div style={{ position: "absolute", top: 870, left: 130, right: 70 }}>
        <Strike at={sure + 8} size={44} color={PAPER.ink}>
          &quot;Giá chắc chắn tăng&quot;
        </Strike>
      </div>
      <div style={{ position: "absolute", top: 980, left: 110, width: 860 }}>
        <Note at={most} rotate={1} size={36}>
          &quot;Kịch bản tăng đang có nhiều bằng chứng nhất&quot;
          <br />
          <span style={{ color: PAPER.green }}>→ sửa con số khi có dữ liệu mới</span>
        </Note>
      </div>
      <Source>{SRC}, mục 5.2 · tỷ lệ là ví dụ minh họa trong bài</Source>
      <WordCaption />
      <Sfx name="da-quang.wav" at={prob} volume={0.35} />
      <Sfx name="lat-the.wav" at={a - 30} volume={0.4} />
      {[a, b, c].map((x) => (
        <Sfx key={x} name="ke-thuoc.wav" at={x} volume={0.35} />
      ))}
      <Sfx name="gach.wav" at={sure + 8} volume={0.35} />
      <Sfx name="lat-the.wav" at={most - 4} volume={0.4} />
      <Sfx name="but-chi.wav" at={fix} duration={16} volume={0.25} />
    </Page>
  );
};

const CapDo: React.FC = () => {
  const cue = useCue();
  const steps = [
    { n: "Cấp 1", q: "Đây có phải Spring?", at: cue("cấp một", 50), c: PAPER.blue, left: 60, top: 760 },
    { n: "Cấp 2", q: "Bằng chứng nào ủng hộ?", at: cue("cấp hai", 100), c: GOLD, left: 380, top: 620 },
    { n: "Cấp 3", q: "Bằng chứng nào chứng minh mình sai?", at: cue("cấp ba", 160), c: PAPER.red, left: 700, top: 440 },
  ];
  const spring = cue("thủng đáy", 230);
  const lower = cue("các đáy", 270);
  const key = cue("quan trọng không", 300);
  return (
    <Page n={10}>
      <Head kicker="Người học Wyckoff" size={96}>
        Ba <Hi at={steps[2].at}>cấp độ</Hi>
      </Head>
      {steps.map((s, i) => (
        <div key={s.n} style={{ position: "absolute", top: s.top, left: s.left, width: 320 }}>
          <Sheet at={s.at - 4} rotate={i % 2 ? 1.2 : -1.2} style={{ padding: "30px 18px 20px", textAlign: "center", borderBottom: `10px solid ${s.c}`, height: 1000 - s.top - 40 }}>
            <div style={{ fontFamily: PAPER.serif, fontWeight: 900, fontSize: 44, color: s.c }}>{s.n}</div>
            <Hand size={34} color={PAPER.ink} style={{ marginTop: 8, lineHeight: 1.15 }}>
              {s.q}
            </Hand>
          </Sheet>
        </div>
      ))}
      <div style={{ position: "absolute", top: 1010, left: 80, right: 60, display: "flex", flexDirection: "column", gap: 14, alignItems: "flex-start" }}>
        <Chip at={spring} kind="con" size={31}>
          thủng đáy Spring mà không có lực cầu đỡ
        </Chip>
        <Chip at={lower} kind="con" size={31}>
          các đáy cứ thấp dần
        </Chip>
      </div>
      <div style={{ position: "absolute", top: 1170, left: 110, width: 860 }}>
        <Note at={key} rotate={-1} size={36}>
          Không phải luôn đúng, mà là <span style={{ color: PAPER.red }}>nhận ra sớm khi mình sai</span>
        </Note>
      </div>
      <Source>{SRC}, mục 5.3</Source>
      <WordCaption />
      {steps.map((s, i) => (
        <Sfx key={s.n} name={`buoc-${i + 1}.wav`} at={s.at - 4} volume={0.4} />
      ))}
      <Sfx name="da-quang.wav" at={steps[2].at} volume={0.35} />
      <Sfx name="lat-the.wav" at={spring - 2} volume={0.3} />
      <Sfx name="lat-the.wav" at={lower - 2} volume={0.3} />
      <Sfx name="lat-the.wav" at={key - 4} volume={0.4} />
    </Page>
  );
};

const VongLap: React.FC = () => {
  const frame = useCurrentFrame();
  const cue = useCue();
  const loop = cue("vòng lặp", 30);
  const nodes = [
    { t: "Dữ liệu", at: cue("dữ liệu", 60) },
    { t: "Bằng chứng", at: cue("bằng chứng", 70) },
    { t: "Giả thuyết", at: cue("giả thuyết", 80) },
    { t: "Độ tin cậy", at: cue("độ tin cậy", 90) },
    { t: "Phân bổ vốn", at: cue("phân bổ", 100) },
    { t: "Quản trị rủi ro", at: cue("quản trị", 110) },
    { t: "Quyết định", at: cue("quyết định", 120, 1) },
    { t: "Đánh giá lại", at: cue("đánh giá lại", 130) },
  ];
  const again = cue("quay vòng", 150);
  const none = cue("không làm gì", 180);
  const out = cue("đứng ngoài", 220);
  const nots = [
    { t: "không phải quả cầu pha lê", at: cue("quả cầu", 270) },
    { t: "không phát tín hiệu mua bán", at: cue("không phát", 300) },
    { t: "không hứa lợi nhuận", at: cue("không hứa", 330) },
  ];
  const CX = 540;
  const CY = 720;
  const R = 270;
  const pos = (i: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / nodes.length;
    return { x: CX + R * Math.cos(a), y: CY + R * Math.sin(a) };
  };
  const arc = interpolate(frame, [nodes[0].at, again + 10], [0, 1], clamp);
  const center = usePop(none, 12);
  return (
    <Page n={11}>
      <Head kicker="Ghép tất cả lại" size={92}>
        <Hi at={loop}>Vòng lặp</Hi> quyết định
      </Head>
      <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        <InkPath d={`M ${CX} ${CY - R} A ${R} ${R} 0 1 1 ${CX - 1} ${CY - R}`} progress={arc} color={PAPER.inkSoft} width={5} />
      </svg>
      {nodes.map((n, i) => {
        const p = pos(i);
        return (
          <div key={n.t} style={{ position: "absolute", left: p.x - 120, top: p.y - 32, width: 240, display: "flex", justifyContent: "center" }}>
            <Chip at={n.at} size={30} kind={i === 6 ? "pro" : "info"}>
              {n.t}
            </Chip>
          </div>
        );
      })}
      <div
        style={{
          position: "absolute",
          left: CX - 170,
          top: CY - 110,
          width: 340,
          height: 220,
          borderRadius: "50%",
          background: PAPER.sticky,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          transform: `scale(${center}) rotate(-3deg)`,
          opacity: Math.min(1, center * 2),
          boxShadow: "0 12px 20px -10px rgba(40,25,5,0.5)",
        }}
      >
        <Hand size={34} color={PAPER.ink} style={{ lineHeight: 1.15, padding: "0 26px" }}>
          Không làm gì
          <br />
          <span style={{ color: PAPER.red }}>cũng là quyết định</span>
        </Hand>
      </div>
      <Hand size={30} color={PAPER.inkSoft} at={out} style={{ position: "absolute", top: CY + 120, left: 0, right: 0, textAlign: "center" }}>
        khi chưa đủ bằng chứng
      </Hand>
      <div style={{ position: "absolute", top: 1060, left: 110, right: 60, display: "flex", flexDirection: "column", gap: 12, alignItems: "flex-start" }}>
        {nots.map((n) => (
          <Chip key={n.t} at={n.at} kind="con" size={31}>
            {n.t}
          </Chip>
        ))}
      </div>
      <Source>{SRC}, mục 6, 7.1</Source>
      <WordCaption />
      <Sfx name="da-quang.wav" at={loop} volume={0.35} />
      <Sfx name="but-chi.wav" at={nodes[0].at} duration={Math.max(20, again - nodes[0].at)} volume={0.22} />
      {nodes.map((n) => (
        <Sfx key={n.t} name="lat-the.wav" at={n.at - 2} volume={0.22} />
      ))}
      <Sfx name="bop.wav" dir={LP} at={none} volume={0.4} />
      {nots.map((n) => (
        <Sfx key={n.t} name="lat-the.wav" at={n.at - 2} volume={0.3} />
      ))}
    </Page>
  );
};

/** Biểu tượng vẽ tay cho ba việc ở trang cuối. */
const Icon: React.FC<{ kind: "follow" | "save" | "share"; at: number; color: string }> = ({ kind, at, color }) => {
  const p = useProgress(at, 12);
  const d =
    kind === "follow"
      ? "M40 12 L40 68 M12 40 L68 40"
      : kind === "save"
        ? "M18 8 L62 8 L62 72 L40 54 L18 72 Z"
        : "M10 40 L70 12 L52 70 L38 46 Z M38 46 L70 12";
  return (
    <svg width={80} height={80} viewBox="0 0 80 80" style={{ overflow: "visible", flexShrink: 0 }}>
      <circle cx={40} cy={40} r={38} fill={PAPER.sheet} stroke={color} strokeWidth={4} opacity={p} />
      <g transform="translate(16 16) scale(0.6)">
        <InkPath d={d} progress={p} color={color} width={9} />
      </g>
    </svg>
  );
};

const Action: React.FC<{ k: "follow" | "save" | "share"; t: string; s: string; at: number; c: string; sub: number }> = ({ k, t, s, at, c, sub }) => {
  const p = usePop(at - 4, 13);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 24, opacity: Math.min(1, p * 2), transform: `translateX(${(1 - p) * 40}px)` }}>
      <Icon kind={k} at={at} color={c} />
      <div>
        <Hand size={42} color={c}>
          {t}
        </Hand>
        <Hand size={30} color={PAPER.ink} at={sub}>
          {s}
        </Hand>
      </div>
    </div>
  );
};

const Ket: React.FC = () => {
  const frame = useCurrentFrame();
  const cue = useCue();
  const follow = cue("theo dõi kênh", 120);
  const save = cue("lưu video", 170);
  const share = cue("gửi cho", 200);
  const friend = cue("lúc nào", 220);
  const btn = usePop(follow - 10, 12);
  // Nút được bấm: lún xuống rồi đổi sang "Đã theo dõi"
  const press = interpolate(frame, [follow + 8, follow + 12, follow + 18], [1, 0.9, 1], clamp);
  const done = frame >= follow + 12;
  const rows = [
    { k: "follow" as const, t: "Theo dõi kênh", s: "đọc tiếp những trang sau", at: follow, c: PAPER.red },
    { k: "save" as const, t: "Lưu video", s: "xem lại trước khi bấm lệnh", at: save, c: PAPER.blue },
    { k: "share" as const, t: "Gửi cho bạn", s: "người hay hỏi \"giá còn lên nữa không?\"", at: share, c: PAPER.green },
  ];
  return (
    <Page n={12}>
      <Head kicker="Phương pháp Wyckoff · Chương 1" size={96}>
        Đọc tiếp
        <br />
        <Hi at={follow}>trang sau</Hi>
      </Head>
      <div style={{ position: "absolute", top: 440, left: 120, width: 840 }}>
        <Sheet at={6} rotate={-1} style={{ padding: "40px 30px 34px", display: "flex", flexDirection: "column", alignItems: "center", gap: 26 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
            <Img src={staticFile("brand/logo-paper2pro-mark.png")} style={{ height: 100, objectFit: "contain" }} />
            <div style={{ fontFamily: PAPER.serif, fontWeight: 900, fontSize: 84, color: PAPER.ink, letterSpacing: "-0.02em" }}>Paper2Pro</div>
          </div>
          <div
            style={{
              transform: `scale(${btn * press}) rotate(-2deg)`,
              opacity: Math.min(1, btn * 2),
              background: done ? PAPER.sheet : PAPER.red,
              color: done ? PAPER.red : PAPER.sheet,
              border: `5px solid ${PAPER.red}`,
              borderRadius: 999,
              padding: "14px 54px",
              fontFamily: PAPER.serif,
              fontWeight: 900,
              fontSize: 56,
              boxShadow: done ? "none" : `0 8px 0 ${PAPER.ink}`,
            }}
          >
            {done ? "✓ Đã theo dõi" : "+ Theo dõi"}
          </div>
        </Sheet>
      </div>
      <div style={{ position: "absolute", top: 860, left: 110, right: 80, display: "flex", flexDirection: "column", gap: 22 }}>
        {rows.map((r) => (
          <Action key={r.k} {...r} sub={r.k === "share" ? friend : r.at + 4} />
        ))}
      </div>
      <Source at={10}>Giọng đọc AI</Source>
      <WordCaption />
      <Sfx name="lat-the.wav" at={6} volume={0.4} />
      <Sfx name="bop.wav" dir={LP} at={follow - 10} volume={0.4} />
      <Sfx name="cop-xanh.wav" at={follow + 10} volume={0.45} />
      <Sfx name="da-quang.wav" at={follow} volume={0.3} />
      {rows.map((r, i) => (
        <Sfx key={r.k} name={`go-${i + 1}.wav`} dir={LP} at={r.at - 4} volume={0.4} />
      ))}
      <Sfx name="ting.wav" at={friend + 20} volume={0.5} />
    </Page>
  );
};

const GOLD = "#C99A1E";

const ORDER = ["hook", "loimon", "khongdocsach", "namcauhoi", "nhanchung", "boicanh", "compositeman", "bacauhoi", "xacsuat", "capdo", "vonglap", "ket"];
const SCENES: Record<string, React.FC> = {
  hook: Hook,
  loimon: LoiMon,
  khongdocsach: KhongDocSach,
  namcauhoi: NamCauHoi,
  nhanchung: NhanChung,
  boicanh: BoiCanh,
  compositeman: CompositeMan,
  bacauhoi: BaCauHoi,
  xacsuat: XacSuat,
  capdo: CapDo,
  vonglap: VongLap,
  ket: Ket,
};

export const WyckoffChuong1 = makeSeries("mxh/wyckoff-chuong-1", ORDER, SCENES, { ket: 75, vonglap: 20 });
