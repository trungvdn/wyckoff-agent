import React from "react";
import { AbsoluteFill, CalculateMetadataFunction, Html5Audio, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";
import { getAudioDurationInSeconds } from "@remotion/media-utils";
import { PAPER } from "../../paper/look";
import { Hand, InkPath, Marker, PaperPage, Sheet, Stamp, useImpact, usePop, useProgress } from "../../paper/kit";
import { Kicker, SceneTimingProvider, Sfx, Splatter, Title, WordCaption, useCue } from "../../paper/scene";
import type { WordTiming } from "../../lib/captions";

/**
 * Video mạng xã hội "Lạm phát ăn mòn tiền của bạn" (9:16, Sổ tay giấy, giọng Gemini Aoede, không nhạc nền, 13 trang): giá phở,
 * bánh mì 2026 -> lạm phát Việt Nam 2005–2025 -> phở tăng nhanh hơn CPI -> lợi suất thực -> kênh hợp pháp -> so sánh
 * 10 năm (Batdongsan.com.vn) -> ưu nhược từng kênh (4 trang) -> quan điểm tác giả -> chu kỳ hiện tại -> câu hỏi.
 * Mọi con số và nguồn ở `scripts/mxh/lam-phat/nghien-cuu.md`; lời đọc `scripts/mxh/lam-phat/sceneN.txt`; giọng và thời
 * gian từng từ ở `public/mxh/lam-phat/`. Hiệu ứng âm thanh dùng chung `public/mxh/nguoi-moi/sfx/`.
 *
 * `MXH-LamPhat`: video đầy đủ. `MXH-LamPhat-Mau`: từng cảnh không có giọng (mốc hình dự phòng).
 */

export type LamPhatScene = "hook" | "cpi" | "pho" | "nguyentac" | "kenh" | "sosanh" | "chungkhoan" | "vang" | "batdongsan" | "tietkiem" | "quandiem" | "chuky" | "cauhoi";
export type LamPhatPreviewProps = { scene: LamPhatScene };

const ORDER: LamPhatScene[] = ["hook", "cpi", "pho", "nguyentac", "kenh", "sosanh", "chungkhoan", "vang", "batdongsan", "tietkiem", "quandiem", "chuky", "cauhoi"];
const LOGO = "brand/logo-paper2pro-mark.png";
const GOLD = "#C99A1E";

/** Trang sổ tay tài chính có logo nhỏ góc trên trái và số trang. */
const Page: React.FC<{ n: number; children: React.ReactNode; crumpled?: boolean }> = ({ n, children, crumpled }) => (
  <PaperPage crumpled={crumpled} logo={staticFile(LOGO)} page={`Sổ tay tài chính · ${n}/13`}>
    {children}
  </PaperPage>
);

/** Dòng nguồn nhỏ dưới phụ đề. */
const Source: React.FC<{ children: React.ReactNode; at?: number }> = ({ children, at = 6 }) => (
  <Hand size={27} color={PAPER.inkSoft} at={at} style={{ position: "absolute", bottom: 236, left: 110, right: 90, textAlign: "center", lineHeight: 1.25 }}>
    {children}
  </Hand>
);

/** Tiêu đề trang: dòng nhỏ viết tay rồi tiêu đề chữ có chân, trượt vào. */
const Head: React.FC<{ kicker: string; color?: string; size?: number; children: React.ReactNode }> = ({ kicker, color, size = 100, children }) => {
  const p = usePop(0, 16);
  return (
    <div style={{ position: "absolute", top: 170, left: 140, right: 80, opacity: Math.min(1, p * 1.5), transform: `translateY(${(1 - p) * 34}px)` }}>
      <Kicker color={color}>{kicker}</Kicker>
      <div style={{ height: 18 }} />
      <Title size={size}>{children}</Title>
    </div>
  );
};

/** Số đếm chạy từ `from` tới `to` trong khung [a, b], định dạng kiểu Việt Nam. */
const useCount = (from: number, to: number, a: number, b: number) =>
  interpolate(useCurrentFrame(), [a, b], [from, to], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: (t) => 1 - Math.pow(1 - t, 2) });

/* ----------------------------------------------------------------------------------------------------------------- */
/* Cảnh 1: Hook. Tem giá phở, bánh mì 2026; 70 nghìn: 7 bát phở năm 2004, 4 ổ bánh mì năm 2014 còn 2; mộc.       */
/* ----------------------------------------------------------------------------------------------------------------- */

const Bowl: React.FC<{ size?: number }> = ({ size = 92 }) => (
  <svg width={size} height={size * 0.8} viewBox="0 0 100 80" style={{ overflow: "visible" }}>
    <path d="M30 14 C 26 6, 34 2, 30 -6 M50 12 C 46 4, 54 0, 50 -8 M70 14 C 66 6, 74 2, 70 -6" fill="none" stroke={PAPER.inkSoft} strokeWidth={3} strokeLinecap="round" filter="url(#ink-line)" />
    <path d="M6 30 L 94 30 C 92 58, 72 74, 50 74 C 28 74, 8 58, 6 30 Z" fill={PAPER.sheet} stroke={PAPER.ink} strokeWidth={4} strokeLinejoin="round" filter="url(#ink-line)" />
    <path d="M14 38 C 34 44, 66 44, 86 38" fill="none" stroke={PAPER.red} strokeWidth={3} filter="url(#ink-line)" />
    <path d="M60 22 L 98 4 M64 26 L 100 12" stroke={PAPER.ink} strokeWidth={3} strokeLinecap="round" filter="url(#ink-line)" />
  </svg>
);

const Bread: React.FC<{ size?: number }> = ({ size = 110 }) => (
  <svg width={size} height={size * 0.5} viewBox="0 0 120 60" style={{ overflow: "visible" }}>
    <path d="M6 34 C 6 14, 40 6, 64 8 C 92 10, 116 18, 114 34 C 112 48, 88 54, 60 54 C 30 54, 6 48, 6 34 Z" fill="#E8B866" stroke={PAPER.ink} strokeWidth={4} strokeLinejoin="round" filter="url(#ink-line)" />
    <path d="M36 22 L 46 34 M58 18 L 68 32 M80 20 L 90 34" stroke="#A86A1F" strokeWidth={4} strokeLinecap="round" filter="url(#ink-line)" />
  </svg>
);

/** Tem giá nhỏ đặt cạnh nhau ở đầu trang 1. */
const SmallTag: React.FC<{ at: number; priceAt: number; label: string; price: string; unit: string; rotate: number; left: number }> = ({ at, priceAt, label, price, unit, rotate, left }) => (
  <div style={{ position: "absolute", top: 270, left, width: 440 }}>
    <Sheet at={at} rotate={rotate} style={{ padding: "36px 30px 24px" }}>
      <Hand size={36} color={PAPER.inkSoft}>
        {label}
      </Hand>
      <div style={{ fontFamily: PAPER.serif, fontWeight: 900, fontSize: 84, color: PAPER.ink, lineHeight: 1.05, letterSpacing: "-0.03em", opacity: useProgress(priceAt, 8) }}>
        <Marker progress={useProgress(priceAt + 4, 12)}>{price}</Marker>
      </div>
      <Hand size={32} color={PAPER.blue}>
        {unit}
      </Hand>
    </Sheet>
  </div>
);

const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const cue = useCue();
  const pho = cue("55", 60);
  const mi = cue("ổ bánh", 116);
  const y2004 = cue("2004", 272);
  const bay = cue("bảy", 326);
  const y2014 = cue("2014", 352);
  const bon = cue("bốn", 394);
  const hai = cue("hai", 451);
  const q = cue("đi đâu", 496);
  const shake = useImpact(q, 18);
  const dim = interpolate(frame, [q + 5, q + 14], [1, 0.55], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const gone = useProgress(hai, 12);
  return (
    <Page n={1} crumpled>
      <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px)` }}>
        <AbsoluteFill style={{ opacity: dim }}>
          <Hand size={46} color={PAPER.red} at={0} style={{ position: "absolute", top: 180, left: 140, transform: "rotate(-2deg)" }}>
            Giá năm 2026
          </Hand>
          <SmallTag at={2} priceAt={pho} label="Phở Bát Đàn, Hà Nội" price="55–70k" unit="đồng một bát" rotate={-2.4} left={90} />
          <SmallTag at={mi - 6} priceAt={cue("25", 221)} label="Bánh mì vỉa hè Sài Gòn" price="25–35k" unit="đồng một ổ" rotate={2} left={550} />

          <div style={{ position: "absolute", top: 580, left: 100, width: 880 }}>
            <Sheet at={y2004 - 4} rotate={-1} color={PAPER.sticky} style={{ padding: "30px 36px 22px" }}>
              <Hand size={44} color={PAPER.ink}>
                Năm 2004, <b>70.000 đồng</b> mua được:
              </Hand>
              <div style={{ display: "flex", gap: 14, marginTop: 14 }}>
                {Array.from({ length: 7 }, (_, i) => {
                  const p = usePop(bay - 14 + i * 4, 12);
                  return (
                    <div key={i} style={{ transform: `scale(${p})`, opacity: Math.min(1, p * 2) }}>
                      <Bowl size={88} />
                    </div>
                  );
                })}
              </div>
              <Hand size={30} color={PAPER.inkSoft} style={{ marginTop: 8 }}>
                7 bát phở tái nạm Bát Đàn, 10.000 đồng một bát
              </Hand>
            </Sheet>
          </div>

          <div style={{ position: "absolute", top: 880, left: 100, width: 880 }}>
            <Sheet at={y2014 - 4} rotate={1} color={PAPER.sticky} style={{ padding: "30px 36px 22px" }}>
              <Hand size={44} color={PAPER.ink}>
                Năm 2014, <b>70.000 đồng</b> mua được:
              </Hand>
              <div style={{ display: "flex", alignItems: "center", gap: 18, marginTop: 14 }}>
                {Array.from({ length: 4 }, (_, i) => {
                  const p = usePop(bon - 8 + i * 4, 12);
                  const fade = i >= 2 ? 1 - gone * 0.8 : 1;
                  return (
                    <div key={i} style={{ transform: `scale(${p})`, opacity: Math.min(1, p * 2) * fade, filter: i >= 2 && gone > 0 ? `grayscale(${gone})` : undefined }}>
                      <Bread />
                    </div>
                  );
                })}
                <Hand size={44} color={PAPER.red} style={{ opacity: gone, marginLeft: 8 }}>
                  → nay còn <Marker progress={useProgress(hai + 6, 10)}>2 ổ</Marker>
                </Hand>
              </div>
              <Hand size={30} color={PAPER.inkSoft} style={{ marginTop: 8 }}>
                bánh mì 10–20 nghìn năm 2014, 25–35 nghìn năm 2026 (lấy giá giữa)
              </Hand>
            </Sheet>
          </div>
        </AbsoluteFill>
        <Splatter at={q} color={PAPER.red} cx={540} cy={1330} />
        <Stamp at={q} size={96} rotate={-4} style={{ left: 110, top: 1262, width: 860, whiteSpace: "nowrap" }}>
          TIỀN ĐI ĐÂU?
        </Stamp>
      </AbsoluteFill>
      <Source>Nguồn: CafeF 16/04/2026, 07/10/2026; Infonet 12/10/2022 (giá niêm yết Bát Đàn); VnExpress 19/05/2014 (bánh mì)</Source>
      <WordCaption />
      <Sfx name="lat-the.wav" at={2} volume={0.5} />
      <Sfx name="lat-the.wav" at={mi - 6} volume={0.5} />
      <Sfx name="da-quang.wav" at={pho + 4} volume={0.35} />
      <Sfx name="lat-the.wav" at={y2004 - 4} volume={0.5} />
      {Array.from({ length: 7 }, (_, i) => (
        <Sfx key={i} name="bop.wav" dir="mxh/lam-phat" at={bay - 14 + i * 4} volume={0.35} />
      ))}
      <Sfx name="lat-the.wav" at={y2014 - 4} volume={0.5} />
      {Array.from({ length: 4 }, (_, i) => (
        <Sfx key={`b${i}`} name="bop.wav" dir="mxh/lam-phat" at={bon - 8 + i * 4} volume={0.35} />
      ))}
      <Sfx name="da-quang.wav" at={hai + 6} volume={0.35} />
      <Sfx name="cop.wav" at={q + 4} />
    </Page>
  );
};

/* ----------------------------------------------------------------------------------------------------------------- */
/* Cảnh 2: CPI Việt Nam 2005–2025 (World Bank), đỉnh 2008, 2011; giá cả ×3,27; 100 triệu còn 31 triệu sức mua.         */
/* ----------------------------------------------------------------------------------------------------------------- */

const CPI: [number, number][] = [
  [2005, 8.28], [2006, 7.42], [2007, 8.34], [2008, 23.12], [2009, 6.72], [2010, 9.21], [2011, 18.68], [2012, 9.09], [2013, 6.59], [2014, 4.08],
  [2015, 0.63], [2016, 2.67], [2017, 3.52], [2018, 3.54], [2019, 2.8], [2020, 3.22], [2021, 1.83], [2022, 3.16], [2023, 3.25], [2024, 3.62], [2025, 3.31],
];

const CpiScene: React.FC = () => {
  const frame = useCurrentFrame();
  const cue = useCue();
  const draw = cue("việt nam", 53);
  const peak = cue("23", 90);
  const recent = cue("gần đây", 165);
  const times = cue("ba lần", 292);
  const money = cue("100", 321);
  const end = cue("31", 432);
  const H = 360;
  const k = H / 27;
  const x0 = 50;
  const step = 38;
  const recentP = useProgress(recent, 12);
  const peakP = useProgress(peak, 14);
  const timesP = useProgress(times - 4, 10);
  const moneyP = useProgress(money - 4, 10);
  const v = useCount(100, 30.6, money + 10, end + 6);
  const shrink = v / 100;
  return (
    <Page n={2}>
      <Head kicker="Lạm phát Việt Nam 2005–2025" size={104}>
        Câu trả lời:
        <br />
        <Marker progress={useProgress(16, 14)}>lạm phát</Marker>
      </Head>

      <div style={{ position: "absolute", top: 500, left: 70, width: 940 }}>
        <Sheet at={4} rotate={-0.8} style={{ padding: "44px 30px 20px" }}>
          <Hand size={32} color={PAPER.inkSoft}>
            CPI tăng mỗi năm (%)
          </Hand>
          <svg width={880} height={H + 60} viewBox={`0 0 880 ${H + 60}`} style={{ overflow: "visible" }}>
            <InkPath d={`M30 10 L 30 ${H + 6} L 870 ${H + 6}`} progress={useProgress(4, 10)} width={3} color={PAPER.inkSoft} />
            {CPI.map(([year, val], i) => {
              const g = interpolate(frame, [draw + i * 2.2, draw + i * 2.2 + 12], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
              const h = val * k * g;
              const hot = year === 2008 || year === 2011;
              const color = hot && peakP > 0 ? PAPER.red : year >= 2015 && recentP > 0 ? PAPER.green : PAPER.inkSoft;
              const x = x0 + i * step;
              return (
                <g key={year}>
                  <rect x={x} y={H + 4 - h} width={26} height={h} fill={color} opacity={0.85} rx={2} filter="url(#ink-line)" />
                  {year % 5 === 0 ? (
                    <text x={x + 13} y={H + 44} textAnchor="middle" fontFamily={PAPER.hand} fontSize={28} fill={PAPER.inkSoft}>
                      {year}
                    </text>
                  ) : null}
                </g>
              );
            })}
            <g opacity={peakP}>
              <ellipse cx={x0 + 3 * step + 13} cy={H + 4 - 23.12 * k + 14} rx={30} ry={42} fill="none" stroke={PAPER.red} strokeWidth={4} filter="url(#ink-line)" />
              <text x={x0 + 3 * step + 50} y={H + 4 - 23.12 * k + 10} fontFamily={PAPER.hand} fontSize={34} fill={PAPER.red}>
                23,12%
              </text>
              <text x={x0 + 6 * step + 34} y={H + 4 - 18.68 * k + 10} fontFamily={PAPER.hand} fontSize={30} fill={PAPER.red}>
                18,68%
              </text>
            </g>
            <g opacity={recentP}>
              <text x={x0 + 15 * step} y={H - 120} textAnchor="middle" fontFamily={PAPER.hand} fontSize={38} fill={PAPER.green}>
                khoảng 3% mỗi năm
              </text>
            </g>
          </svg>
        </Sheet>
      </div>

      <Hand size={60} color={PAPER.ink} style={{ position: "absolute", top: 1030, left: 140, opacity: timesP }}>
        Giá cả 2005 → 2025: <Marker progress={useProgress(times + 2, 12)}>×3,27</Marker>
      </Hand>

      <div style={{ position: "absolute", top: 1130, left: 140, right: 90, opacity: moneyP }}>
        <Hand size={36} color={PAPER.inkSoft}>
          100 triệu cất từ 2005, sức mua hôm nay:
        </Hand>
        <div style={{ display: "flex", alignItems: "center", gap: 26, marginTop: 10 }}>
          <div style={{ width: 380, height: 70, position: "relative" }}>
            <div style={{ position: "absolute", inset: 0, border: `3px dashed ${PAPER.inkSoft}`, borderRadius: 6, opacity: 0.6 }} />
            <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${shrink * 100}%`, background: shrink < 0.99 ? PAPER.red : PAPER.green, opacity: 0.75, borderRadius: 6, filter: "url(#ink-rough)" }} />
          </div>
          <div style={{ fontFamily: PAPER.serif, fontWeight: 900, fontSize: 76, color: shrink < 0.99 ? PAPER.red : PAPER.ink, fontVariantNumeric: "tabular-nums" }}>
            {Math.round(v)} triệu
          </div>
        </div>
      </div>

      <Source>Nguồn: World Bank, chỉ tiêu FP.CPI.TOTL.ZG (khớp Cục Thống kê); ×3,27 và sức mua là phép tính nhân dồn</Source>
      <WordCaption />
      <Sfx name="but-chi.wav" at={draw} duration={50} volume={0.3} />
      <Sfx name="khoanh.wav" at={peak} volume={0.5} />
      <Sfx name="da-quang.wav" at={times + 2} volume={0.4} />
    </Page>
  );
};

/* ----------------------------------------------------------------------------------------------------------------- */
/* Cảnh 3: Phở ×7,5 so với CPI ×3,7 (2004 -> 2026); bánh mì ×2 so với CPI ×1,4 (2014 -> 2026).                     */
/* ----------------------------------------------------------------------------------------------------------------- */

const Pho: React.FC = () => {
  const cue = useCue();
  const cpi = cue("3,7", 181);
  const real = cue("7,5", 266);
  const mi = cue("ổ bánh", 395);
  const doi = cue("đôi", 481);
  const k14 = cue("1,4", 550);
  const H = 400;
  const k = H / 74;
  const cpiP = useProgress(cpi - 6, 18);
  const realP = useProgress(real - 6, 18);
  const miP = useProgress(mi - 6, 10);
  const bar = (x: number, val: number, p: number, color: string, top: string, bottom: string) => (
    <g>
      <rect x={x} y={H - val * k * p} width={170} height={val * k * p} fill={color} opacity={0.82} rx={4} filter="url(#ink-line)" />
      <text x={x + 85} y={H - val * k * p - 18} textAnchor="middle" fontFamily={PAPER.serif} fontWeight={900} fontSize={44} fill={color} opacity={p}>
        {top}
      </text>
      <text x={x + 85} y={H + 44} textAnchor="middle" fontFamily={PAPER.hand} fontSize={32} fill={PAPER.ink}>
        {bottom}
      </text>
    </g>
  );
  return (
    <Page n={3}>
      <Head kicker="Nhanh hơn con số trung bình" size={96}>
        Lạm phát trong
        <br />
        <Marker progress={useProgress(16, 14)}>bát phở</Marker>
      </Head>

      <div style={{ position: "absolute", top: 480, left: 90, width: 900 }}>
        <Sheet at={4} rotate={1} style={{ padding: "38px 36px 26px" }}>
          <Hand size={34} color={PAPER.inkSoft}>
            Phở Bát Đàn, giá trung bình các loại (đồng một bát)
          </Hand>
          <svg width={820} height={H + 60} viewBox={`0 0 820 ${H + 60}`} style={{ overflow: "visible", marginTop: 16 }}>
            <InkPath d={`M10 ${H + 2} L 810 ${H + 2}`} progress={useProgress(6, 10)} width={3} color={PAPER.inkSoft} />
            {bar(40, 8.33, 1, PAPER.inkSoft, "≈8.300", "2004")}
            {bar(320, 30.8, cpiP, PAPER.blue, "≈30.800", "nếu theo CPI")}
            {bar(600, 62.5, realP, PAPER.red, "≈62.500", "thực tế 2026")}
            <text x={405} y={H - 30.8 * k + 60} textAnchor="middle" fontFamily={PAPER.serif} fontWeight={900} fontSize={46} fill={PAPER.sheet} opacity={useProgress(cpi + 10, 10)}>
              ×3,7
            </text>
            <text x={685} y={H - 62.5 * k + 70} textAnchor="middle" fontFamily={PAPER.serif} fontWeight={900} fontSize={54} fill={PAPER.sheet} opacity={useProgress(real + 10, 10)}>
              ×7,5
            </text>
          </svg>
        </Sheet>
      </div>

      <div style={{ position: "absolute", top: 1110, left: 110, width: 860, opacity: miP }}>
        <Sheet at={mi - 6} rotate={-1.4} color={PAPER.sticky} tape={false} style={{ padding: "24px 34px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
            <Bread size={96} />
            <Hand size={40} color={PAPER.ink}>
              Bánh mì 2014 → 2026: 15k → 30k
            </Hand>
          </div>
          <div style={{ display: "flex", gap: 40, marginTop: 10, paddingLeft: 120, fontFamily: PAPER.serif, fontWeight: 900, fontSize: 50 }}>
            <span style={{ color: PAPER.red, opacity: useProgress(doi, 8) }}>
              <Marker progress={useProgress(doi + 4, 10)}>×2</Marker>
            </span>
            <span style={{ color: PAPER.blue, opacity: useProgress(k14, 8) }}>CPI chỉ ×1,4</span>
          </div>
        </Sheet>
      </div>

      <Source>Nguồn: Infonet 12/10/2022, CafeF 16/04/2026 (phở); VnExpress 19/05/2014, CafeF 07/10/2026 (bánh mì); CPI: World Bank, Cục Thống kê (2026: bình quân 11 tháng), tự tính</Source>
      <WordCaption />
      <Sfx name="ke-thuoc.wav" at={cpi - 6} duration={18} volume={0.3} />
      <Sfx name="ke-thuoc.wav" at={real - 6} duration={18} volume={0.3} />
      <Sfx name="lat-the.wav" at={mi - 6} volume={0.5} />
      <Sfx name="da-quang.wav" at={doi + 4} volume={0.4} />
    </Page>
  );
};

const NguyenTac: React.FC = () => {
  const cue = useCue();
  const sau = cue("sau khi", 93);
  const yen = cue("tiền nằm", 135);
  const part = (text: string, color: string, at: number) => (
    <span style={{ opacity: useProgress(at, 8), color }}>{text}</span>
  );
  const shake = useImpact(yen + 6, 10);
  return (
    <Page n={4}>
      <Head kicker="Nguyên tắc" color={PAPER.green} size={100}>
        Muốn tiền
        <br />
        không bị <Marker progress={useProgress(16, 14)}>ăn mòn</Marker>
      </Head>
      <div style={{ position: "absolute", top: 620, left: 100, width: 880 }}>
        <Sheet at={cue("tài sản", 43) - 6} rotate={-1} style={{ padding: "50px 40px 40px", textAlign: "center" }}>
          <div style={{ fontFamily: PAPER.serif, fontWeight: 900, fontSize: 66, lineHeight: 1.2, color: PAPER.ink }}>
            {part("Lợi suất thực", PAPER.green, cue("tài sản", 43))}
            <br />
            {part("= Lợi suất ", PAPER.ink, cue("tăng", 59))}
            {part("− Lạm phát", PAPER.red, cue("lạm phát", 75))}
          </div>
          <Hand size={38} color={PAPER.blue} at={sau} style={{ marginTop: 16 }}>
            (sau khi trừ phí, thuế)
          </Hand>
        </Sheet>
      </div>
      <div style={{ position: "absolute", top: 1070, left: 170, width: 740, transform: `translate(${shake.x}px, ${shake.y}px)` }}>
        <Sheet at={yen} rotate={1.8} color={PAPER.sticky} tape={false} style={{ padding: "30px 36px", textAlign: "center" }}>
          <Hand size={42} color={PAPER.ink}>
            Tiền để yên:
          </Hand>
          <div style={{ fontFamily: PAPER.serif, fontWeight: 900, fontSize: 70, color: PAPER.red, fontVariantNumeric: "tabular-nums" }}>
            0% − 3% = <Marker progress={useProgress(yen + 14, 12)}>−3%/năm</Marker>
          </div>
        </Sheet>
      </div>
      <Source>Minh họa với lạm phát khoảng 3% mỗi năm (bình quân 2015–2025)</Source>
      <WordCaption />
      <Sfx name="lat-the.wav" at={cue("tài sản", 43) - 6} volume={0.5} />
      <Sfx name="but-chi.wav" at={sau} duration={12} volume={0.3} />
      <Sfx name="lat-the.wav" at={yen} volume={0.5} />
      <Sfx name="da-quang.wav" at={yen + 14} volume={0.4} />
    </Page>
  );
};

/* ----------------------------------------------------------------------------------------------------------------- */
/* Cảnh 5: Năm kênh hợp pháp (dấu tích), sàn forex và tiền mã hóa (cảnh báo).                                         */
/* ----------------------------------------------------------------------------------------------------------------- */

const Tick: React.FC<{ at: number }> = ({ at }) => {
  const p = useProgress(at, 10);
  return (
    <svg width={64} height={64} viewBox="0 0 64 64" style={{ flexShrink: 0, overflow: "visible" }}>
      <circle cx={32} cy={32} r={27} fill="none" stroke={PAPER.green} strokeWidth={4} opacity={p} filter="url(#ink-line)" />
      <InkPath d="M18 33 L 28 43 L 47 20" progress={p} color={PAPER.green} width={6} />
    </svg>
  );
};

const Kenh: React.FC = () => {
  const cue = useCue();
  const items: { name: string; note: string; at: number }[] = [
    { name: "Gửi tiết kiệm", note: "bảo hiểm tới 350 triệu/người/ngân hàng", at: cue("gửi", 45) },
    { name: "Vàng", note: "mua bán ở đơn vị được cấp phép", at: cue("vàng", 71) },
    { name: "Chứng khoán", note: "qua công ty chứng khoán: cổ phiếu, quỹ, trái phiếu", at: cue("chứng khoán", 117) },
    { name: "Bất động sản", note: "Luật Kinh doanh bất động sản 2023", at: cue("bất động", 166) },
    { name: "Đô la Mỹ", note: "giữ, mua bán ở tổ chức được phép", at: cue("giữ", 194) },
  ];
  const fx = cue("forex", 243);
  const crypto = cue("tiền mã", 317);
  const warn = (at: number, title: string, note: string, rotate: number) => (
    <div style={{ width: 430 }}>
      <Sheet at={at} rotate={rotate} tape={false} style={{ padding: "26px 28px", border: `4px solid ${PAPER.red}` }}>
        <div style={{ fontFamily: PAPER.serif, fontWeight: 900, fontSize: 46, color: PAPER.red, lineHeight: 1 }}>⚠ {title}</div>
        <Hand size={32} color={PAPER.ink} style={{ marginTop: 10 }}>
          {note}
        </Hand>
      </Sheet>
    </div>
  );
  return (
    <Page n={5}>
      <Head kicker="Để tiền không bị ăn mòn" color={PAPER.green} size={96}>
        Đặt tiền <Marker progress={useProgress(cue("đâu", 40) - 4, 14)}>vào đâu?</Marker>
      </Head>
      <Hand size={40} color={PAPER.inkSoft} at={cue("ở việt nam", 70)} style={{ position: "absolute", top: 370, left: 140 }}>
        Kênh hợp pháp ở Việt Nam:
      </Hand>
      <div style={{ position: "absolute", top: 460, left: 130, right: 70, display: "flex", flexDirection: "column", gap: 22 }}>
        {items.map((it) => {
          const p = useProgress(it.at - 4, 10);
          return (
            <div key={it.name} style={{ display: "flex", alignItems: "center", gap: 24, opacity: p, transform: `translateX(${(1 - p) * -30}px)` }}>
              <Tick at={it.at} />
              <div>
                <div style={{ fontFamily: PAPER.serif, fontWeight: 800, fontSize: 54, color: PAPER.ink, lineHeight: 1 }}>{it.name}</div>
                <Hand size={32} color={PAPER.blue}>
                  {it.note}
                </Hand>
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", top: 1100, left: 90, right: 90, display: "flex", justifyContent: "space-between" }}>
        {warn(fx, "Sàn forex", "NHNN chưa cấp phép sàn nào", -1.8)}
        {warn(crypto, "Tiền mã hóa", "mới thí điểm, rủi ro rất cao", 1.6)}
      </div>
      <Source>Nguồn: Luật BHTG 2025, TT 05/2026/TT-NHNN; NĐ 232/2025/NĐ-CP; NHNN; Nghị quyết 05/2025/NQ-CP</Source>
      <WordCaption />
      {items.map((it) => (
        <Sfx key={it.name} name="but-chi.wav" at={it.at} duration={9} volume={0.3} />
      ))}
      <Sfx name="lat-the.wav" at={fx} volume={0.5} />
      <Sfx name="lat-the.wav" at={crypto} volume={0.5} />
    </Page>
  );
};

/* ----------------------------------------------------------------------------------------------------------------- */
/* Cảnh 6: So sánh 10 năm (Batdongsan.com.vn, gốc quý I/2015 = 100), vạch lạm phát ×1,36, vàng dẫn đầu.               */
/* ----------------------------------------------------------------------------------------------------------------- */

const SoSanh: React.FC = () => {
  const cue = useCue();
  const rows: { name: string; v: number; label: string; color: string; at: number }[] = [
    { name: "Vàng", v: 3.57, label: "×3,57", color: GOLD, at: cue("vàng", 114) },
    { name: "Đất nền", v: 3.12, label: "×3,12", color: PAPER.inkSoft, at: cue("đất", 166) },
    { name: "Chung cư", v: 3.1, label: "×3,1", color: PAPER.inkSoft, at: cue("chung", 214) },
    { name: "Chứng khoán", v: 2.78, label: "×2,78", color: PAPER.blue, at: cue("chứng", 255) },
    { name: "Tiết kiệm", v: 1.67, label: "×1,67", color: PAPER.green, at: cue("tiết", 309) },
    { name: "Đô la Mỹ", v: 1.24, label: "×1,24", color: PAPER.inkSoft, at: cue("đô", 355) },
  ];
  const line = cue("giá cả", 423);
  const lead = cue("dẫn đầu", 507);
  const X0 = 250;
  const K = 150;
  const ROW = 108;
  const lineP = useProgress(line, 14);
  const leadP = useProgress(lead - 4, 14);
  const frame = useCurrentFrame();
  return (
    <Page n={6}>
      <Head kicker="Quý I/2015 → quý III/2025" size={92}>
        Kênh nào tăng
        <br />
        <Marker progress={useProgress(16, 14)}>nhiều nhất?</Marker>
      </Head>
      <div style={{ position: "absolute", top: 500, left: 70, width: 940 }}>
        <Sheet at={4} rotate={-0.6} style={{ padding: "40px 30px 26px" }}>
          <svg width={880} height={ROW * 6 + 30} viewBox={`0 0 880 ${ROW * 6 + 30}`} style={{ overflow: "visible" }}>
            {rows.map((r, i) => {
              const g = interpolate(frame, [r.at, r.at + 14], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: (t) => 1 - Math.pow(1 - t, 3) });
              const y = 20 + i * ROW;
              return (
                <g key={r.name} opacity={Math.min(1, g * 3)}>
                  <text x={X0 - 20} y={y + 48} textAnchor="end" fontFamily={PAPER.hand} fontSize={40} fill={PAPER.ink}>
                    {r.name}
                  </text>
                  <rect x={X0} y={y + 10} width={r.v * K * g} height={56} fill={r.color} opacity={0.85} rx={4} filter="url(#ink-line)" />
                  <text x={X0 + r.v * K * g + 14} y={y + 52} fontFamily={PAPER.serif} fontWeight={900} fontSize={44} fill={r.color === PAPER.inkSoft ? PAPER.ink : r.color}>
                    {r.label}
                  </text>
                </g>
              );
            })}
            <g opacity={lineP}>
              <InkPath d={`M${X0 + 1.36 * K} 0 L ${X0 + 1.36 * K} ${ROW * 6 + 20}`} progress={lineP} color={PAPER.red} width={5} />
              <text x={X0 + 1.36 * K + 10} y={ROW * 6 + 18} fontFamily={PAPER.hand} fontSize={34} fill={PAPER.red}>
                lạm phát ×1,36
              </text>
            </g>
            <g opacity={useProgress(line + 20, 10)}>
              <text x={X0 + 1.24 * K + 140} y={20 + 5 * ROW + 50} fontFamily={PAPER.hand} fontSize={34} fill={PAPER.red}>
                ← thua lạm phát
              </text>
            </g>
            <g opacity={leadP}>
              <ellipse cx={X0 + 3.57 * K + 70} cy={20 + 40} rx={96} ry={44} fill="none" stroke={PAPER.red} strokeWidth={5} filter="url(#ink-line)" />
            </g>
          </svg>
        </Sheet>
      </div>
      <Hand size={52} color={PAPER.ink} style={{ position: "absolute", top: 1290, left: 140, opacity: leadP }}>
        Giai đoạn này: <Marker progress={useProgress(lead + 4, 12)}>vàng dẫn đầu</Marker>
      </Hand>
      <Source>Nguồn: Batdongsan.com.vn, công bố 07/10/2025 (Viettimes, Tuổi Trẻ dẫn lại); chứng khoán theo VN-Index, chưa gồm cổ tức</Source>
      <WordCaption />
      {rows.map((r) => (
        <Sfx key={r.name} name="ke-thuoc.wav" at={r.at} duration={14} volume={0.28} />
      ))}
      <Sfx name="but-chi.wav" at={line} duration={14} volume={0.3} />
      <Sfx name="khoanh.wav" at={lead - 4} volume={0.5} />
    </Page>
  );
};

/* ----------------------------------------------------------------------------------------------------------------- */
/* Cảnh 7–10: ưu, nhược từng kênh. Dùng chung: thẻ ưu (xanh) / nhược (đỏ), đường nối các mốc có nguồn.               */
/* ----------------------------------------------------------------------------------------------------------------- */

/** Thẻ ưu điểm (+, xanh) hoặc nhược điểm (−, đỏ), hiện ở khung `at`. */
const Chip: React.FC<{ at: number; pro?: boolean; children: React.ReactNode; size?: number }> = ({ at, pro = false, children, size = 34 }) => {
  const p = usePop(at - 2, 14);
  const color = pro ? PAPER.green : PAPER.red;
  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 10,
        background: PAPER.sheet,
        border: `3px solid ${color}`,
        borderRadius: 10,
        padding: "8px 18px",
        fontFamily: PAPER.hand,
        fontSize: size,
        color: PAPER.ink,
        lineHeight: 1.15,
        boxShadow: "0 8px 14px -10px rgba(60,40,10,0.45)",
        transform: `scale(${p}) rotate(${pro ? -0.8 : 0.8}deg)`,
        transformOrigin: "left center",
        opacity: Math.min(1, p * 2),
      }}
    >
      <b style={{ color, fontFamily: PAPER.serif, fontSize: size * 1.1 }}>{pro ? "+" : "−"}</b>
      <span>{children}</span>
    </div>
  );
};

type Pt = { x: number; y: number; label?: string; at: number; color?: string; below?: boolean };

/** Đường nối các mốc: đoạn tới mốc i vẽ dần từ mốc i−1 tới khung `at` của mốc i; mốc có chấm và nhãn. */
const Milestones: React.FC<{ pts: Pt[]; color?: string }> = ({ pts, color = PAPER.ink }) => {
  const frame = useCurrentFrame();
  return (
    <g>
      {pts.slice(1).map((b, i) => {
        const a = pts[i];
        const p = interpolate(frame, [b.at - 14, b.at + 2], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        return <InkPath key={i} d={`M${a.x} ${a.y} L ${b.x} ${b.y}`} progress={p} color={b.color ?? color} width={6} />;
      })}
      {pts.map((pt, i) => {
        const o = interpolate(frame, [pt.at, pt.at + 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        return (
          <g key={i} opacity={o}>
            <circle cx={pt.x} cy={pt.y} r={9} fill={pt.color ?? color} />
            {pt.label ? (
              <text x={pt.x} y={pt.below ? pt.y + 46 : pt.y - 22} textAnchor="middle" fontFamily={PAPER.hand} fontSize={32} fill={pt.color ?? color}>
                {pt.label}
              </text>
            ) : null}
          </g>
        );
      })}
    </g>
  );
};

const ChungKhoan: React.FC = () => {
  const cue = useCue();
  const uu = cue("ưu", 112);
  const vni = cue("vn-index", 212);
  const top = cue("1.784", 327);
  const x18 = cue("18", 379);
  const nhuoc = cue("nhược", 484);
  const y22 = cue("2022", 596);
  const ls = cue("lãi suất", 632);
  const tp = cue("trái phiếu", 671);
  const gc = cue("giải chấp", 734);
  const fall = cue("912", 848);
  const pct = cue("40", 899);
  const back = cue("vượt", 998);
  // Trục: năm 2000..2026 -> x 60..820; điểm 0..1.900 -> y 420..20
  const X = (yr: number) => 60 + ((yr - 2000) / 26) * 760;
  const Y = (v: number) => 420 - (v / 1900) * 400;
  const pts: Pt[] = [
    { x: X(2000.6), y: Y(100), label: "100", at: vni + 10, below: true },
    { x: X(2015), y: Y(545.63), label: "545", at: vni + 40 },
    { x: X(2022), y: Y(1528.57), label: "1.528", at: y22, color: PAPER.ink },
    { x: X(2022.87), y: Y(911.9), label: "912", at: fall, color: PAPER.red, below: true },
    { x: X(2023), y: Y(1007.09), at: fall + 20, color: PAPER.ink },
    { x: X(2026), y: Y(1784.49), label: "1.784", at: Math.max(top, back), color: PAPER.green },
  ];
  // "1.784" được đọc trước khi kể 2022: hiện số cuối 2025 sớm ở góc phải như đích dài hạn
  const goalP = useProgress(top, 10);
  const dropP = useProgress(pct - 4, 12);
  const shake = useImpact(pct, 12);
  return (
    <Page n={7}>
      <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px)` }}>
        <Head kicker="Kênh 1 · Chứng khoán" size={80}>
          Tăng dài hạn,
          <br />
          rung lắc theo chu kỳ
        </Head>
        <div style={{ position: "absolute", top: 430, left: 110, right: 70, display: "flex", flexWrap: "wrap", gap: 14 }}>
          <Chip at={uu} pro>giá trị tăng theo doanh nghiệp</Chip>
          <Chip at={nhuoc}>biến động theo chu kỳ, rủi ro doanh nghiệp</Chip>
        </div>
        <div style={{ position: "absolute", top: 590, left: 70, width: 940 }}>
          <Sheet at={vni - 8} rotate={-0.6} style={{ padding: "36px 30px 20px" }}>
            <Hand size={30} color={PAPER.inkSoft}>
              VN-Index, nối các mốc có nguồn (chưa gồm cổ tức)
            </Hand>
            <svg width={880} height={470} viewBox="0 0 880 470" style={{ overflow: "visible" }}>
              <InkPath d="M40 10 L 40 424 L 860 424" progress={useProgress(vni - 6, 10)} width={3} color={PAPER.inkSoft} />
              {[2000, 2010, 2022, 2026].map((yr) => (
                <text key={yr} x={X(yr)} y={460} textAnchor="middle" fontFamily={PAPER.hand} fontSize={28} fill={PAPER.inkSoft}>
                  {yr}
                </text>
              ))}
              <Milestones pts={pts} />
              <g opacity={goalP * (1 - useProgress(back - 2, 6))}>
                <text x={X(2026)} y={Y(1784.49) - 22} textAnchor="middle" fontFamily={PAPER.hand} fontSize={32} fill={PAPER.green}>
                  1.784 (2025)
                </text>
              </g>
              <g opacity={useProgress(x18, 10)}>
                <text x={X(2008)} y={Y(1300)} textAnchor="middle" fontFamily={PAPER.serif} fontWeight={900} fontSize={54} fill={PAPER.green}>
                  ×17,8
                </text>
                <text x={X(2008)} y={Y(1300) + 42} textAnchor="middle" fontFamily={PAPER.hand} fontSize={32} fill={PAPER.green}>
                  khoảng 12%/năm
                </text>
              </g>
              <g opacity={dropP}>
                <ellipse cx={X(2022.45)} cy={Y(1220)} rx={48} ry={170} fill="none" stroke={PAPER.red} strokeWidth={5} filter="url(#ink-line)" />
                <text x={X(2022.45) - 90} y={Y(800)} textAnchor="end" fontFamily={PAPER.serif} fontWeight={900} fontSize={60} fill={PAPER.red}>
                  −40%
                </text>
              </g>
              <g opacity={useProgress(back + 6, 10)}>
                <text x={X(2026) - 10} y={Y(1784.49) + 56} textAnchor="end" fontFamily={PAPER.hand} fontSize={32} fill={PAPER.green}>
                  vượt đỉnh cũ ✓
                </text>
              </g>
            </svg>
          </Sheet>
        </div>
        <div style={{ position: "absolute", top: 1190, left: 110, right: 70 }}>
          <Hand size={34} color={PAPER.red} at={y22}>
            2022:
          </Hand>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 6 }}>
            <Chip at={ls} size={30}>lãi suất tăng nhanh</Chip>
            <Chip at={tp} size={30}>trái phiếu đổ vỡ</Chip>
            <Chip at={gc} size={30}>bán giải chấp</Chip>
          </div>
        </div>
      </AbsoluteFill>
      <Source>Nguồn: Finhay (gốc 100 điểm, 28/07/2000); BSC, DNSE (2014, 2025); VnEconomy 26/01/2023 (2022: đóng cửa 1.528,57 → 911,9, −40,34%)</Source>
      <WordCaption />
      <Sfx name="lat-the.wav" at={uu - 2} volume={0.35} />
      <Sfx name="but-chi.wav" at={vni} duration={46} volume={0.28} />
      <Sfx name="da-quang.wav" at={x18} volume={0.35} />
      <Sfx name="lat-the.wav" at={nhuoc - 2} volume={0.35} />
      <Sfx name="but-chi.wav" at={y22 - 14} duration={16} volume={0.28} />
      {[ls, tp, gc].map((a) => (
        <Sfx key={a} name="lat-the.wav" at={a - 2} volume={0.3} />
      ))}
      <Sfx name="but-chi.wav" at={fall - 14} duration={16} volume={0.28} />
      <Sfx name="khoanh.wav" at={pct - 4} volume={0.5} />
      <Sfx name="but-chi.wav" at={back - 14} duration={16} volume={0.28} />
    </Page>
  );
};

const Vang: React.FC = () => {
  const cue = useCue();
  const giu = cue("giữ", 51);
  const de = cue("dễ", 89);
  const onp = cue("bất ổn", 152);
  const p35 = cue("35", 200);
  const peak = cue("191,3", 273);
  const noYield = cue("không sinh", 401);
  const p139 = cue("139", 593);
  const loss = cue("55", 674);
  const spread = cue("chênh lệch", 720);
  const X = (t: number) => 60 + ((t - 2015) / 12) * 760;
  const Y = (v: number) => 400 - (v / 200) * 380;
  const pts: Pt[] = [
    { x: X(2015.1), y: Y(35), label: "35 triệu (2015)", at: p35, color: GOLD, below: true },
    { x: X(2026.08), y: Y(191.3), label: "191,3 (1/2026)", at: peak, color: GOLD },
    { x: X(2026.83), y: Y(139), label: "139 (31/10)", at: p139, color: PAPER.red, below: true },
  ];
  return (
    <Page n={8}>
      <Head kicker="Kênh 2 · Vàng" size={84}>
        Giữ giá, nhưng
        <br />
        không sinh lời
      </Head>
      <div style={{ position: "absolute", top: 430, left: 110, right: 70, display: "flex", flexWrap: "wrap", gap: 14 }}>
        <Chip at={giu} pro>giữ giá dài hạn</Chip>
        <Chip at={de} pro>dễ mua bán</Chip>
        <Chip at={onp} pro>nơi trú ẩn khi bất ổn</Chip>
      </div>
      <div style={{ position: "absolute", top: 600, left: 70, width: 940 }}>
        <Sheet at={p35 - 8} rotate={0.6} style={{ padding: "36px 30px 24px" }}>
          <Hand size={30} color={PAPER.inkSoft}>
            Vàng miếng SJC, triệu đồng một lượng (giá bán)
          </Hand>
          <svg width={880} height={440} viewBox="0 0 880 440" style={{ overflow: "visible" }}>
            <InkPath d="M40 10 L 40 404 L 860 404" progress={useProgress(p35 - 6, 10)} width={3} color={PAPER.inkSoft} />
            <Milestones pts={pts} />
          </svg>
        </Sheet>
      </div>
      <div style={{ position: "absolute", top: 1170, left: 110, right: 70, display: "flex", flexWrap: "wrap", gap: 12 }}>
        <Chip at={noYield}>không lãi, không cổ tức</Chip>
        <Chip at={spread}>chênh mua bán tới 4 triệu</Chip>
      </div>
      <Splatter at={loss} color={PAPER.red} cx={540} cy={1320} seed={4} />
      <Stamp at={loss} size={84} rotate={-5} style={{ left: 200, top: 1230, width: 680 }}>
        −55 TRIỆU
        <div style={{ fontSize: 40, marginTop: 6 }}>mỗi lượng, mua ở đỉnh</div>
      </Stamp>
      <Source>Nguồn: Viettimes 19/02/2015; Znews 31/10/2026 (đỉnh 191,3 triệu, 136–139 triệu); Dân trí 04/12/2026 (131,5–135,5 triệu)</Source>
      <WordCaption />
      {[giu, de, onp].map((a) => (
        <Sfx key={a} name="lat-the.wav" at={a - 2} volume={0.3} />
      ))}
      <Sfx name="but-chi.wav" at={peak - 14} duration={16} volume={0.28} />
      <Sfx name="lat-the.wav" at={noYield - 2} volume={0.3} />
      <Sfx name="but-chi.wav" at={p139 - 14} duration={16} volume={0.28} />
      <Sfx name="cop.wav" at={loss + 4} volume={0.85} />
      <Sfx name="lat-the.wav" at={spread - 2} volume={0.3} />
    </Page>
  );
};

/** Một mốc trên dòng thời gian bất động sản. */
const Era: React.FC<{ at: number; year: string; color: string; children: React.ReactNode }> = ({ at, year, color, children }) => {
  const p = useProgress(at - 4, 10);
  return (
    <div style={{ display: "flex", gap: 22, alignItems: "flex-start", opacity: p, transform: `translateX(${(1 - p) * 30}px)` }}>
      <div style={{ fontFamily: PAPER.serif, fontWeight: 900, fontSize: 48, color, width: 130, flexShrink: 0 }}>{year}</div>
      <div style={{ flex: 1 }}>
        <Sheet at={at - 4} rotate={0} tape={false} style={{ padding: "18px 24px", borderLeft: `6px solid ${color}` }}>
          {children}
        </Sheet>
      </div>
    </div>
  );
};

const BatDongSan: React.FC = () => {
  const cue = useCue();
  const real = cue("tài sản thật", 27);
  const con = cue("cần vốn", 173);
  const e22 = cue("sau năm", 259);
  const freeze = cue("đóng băng", 371);
  const e23 = cue("nửa đầu", 402);
  const e26 = cue("năm 2026", 659);
  const end = cue("giá cao", 920);
  const shake = useImpact(freeze, 10);
  return (
    <Page n={9}>
      <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px)` }}>
        <Head kicker="Kênh 3 · Bất động sản" size={84}>
          Giá cao, nhưng
          <br />
          <Marker progress={useProgress(end + 2, 12)}>không dễ bán</Marker>
        </Head>
        <div style={{ position: "absolute", top: 430, left: 110, right: 70, display: "flex", flexWrap: "wrap", gap: 14 }}>
          <Chip at={real} pro>tài sản thật: để ở, cho thuê</Chip>
          <Chip at={con}>vốn lớn, khó bán gấp</Chip>
        </div>
        <div style={{ position: "absolute", top: 680, left: 100, right: 70, display: "flex", flexDirection: "column", gap: 24 }}>
          <Era at={e22} year="2022" color={PAPER.red}>
            <Hand size={36} color={PAPER.ink}>
              khủng hoảng trái phiếu, lãi suất cao
            </Hand>
          </Era>
          <Era at={e23} year="2023" color={PAPER.red}>
            <Hand size={36} color={PAPER.ink}>
              nửa đầu năm: giao dịch <b style={{ color: PAPER.red }}>−64%</b>
            </Hand>
          </Era>
          <Era at={e26} year="2026" color={PAPER.blue}>
            <Hand size={36} color={PAPER.ink}>
              chung cư Hà Nội ~123 triệu/m²
            </Hand>
            <Hand size={32} color={PAPER.red}>
              giao dịch vẫn giảm
            </Hand>
          </Era>
        </div>
        <Stamp at={freeze} size={58} rotate={-6} style={{ left: 560, top: 540 }}>
          ĐÓNG BĂNG
        </Stamp>
      </AbsoluteFill>
      <Source>Nguồn: Bộ Xây dựng qua VnEconomy 06/07/2023 (nửa đầu 2023: −63,87% so với nửa cuối 2022) và VTV 22/08/2026 (quý II/2026)</Source>
      <WordCaption />
      {[real, con].map((a) => (
        <Sfx key={a} name="lat-the.wav" at={a - 2} volume={0.3} />
      ))}
      <Sfx name="cop.wav" at={freeze + 4} volume={0.7} />
      {[e22, e23, e26].map((a) => (
        <Sfx key={`e${a}`} name="lat-the.wav" at={a - 4} volume={0.35} />
      ))}
      <Sfx name="da-quang.wav" at={end + 2} volume={0.4} />
    </Page>
  );
};

const TietKiem: React.FC = () => {
  const cue = useCue();
  const safe = cue("an toàn", 39);
  const rut = cue("rút", 62);
  const bh = cue("bảo hiểm", 91);
  const lai = cue("nhưng lãi", 162);
  const tru = cue("trừ", 218);
  const zero = cue("gần như", 275);
  const part = (at: number, children: React.ReactNode, color: string = PAPER.ink) => <span style={{ opacity: useProgress(at, 8), color }}>{children}</span>;
  return (
    <Page n={10}>
      <Head kicker="Kênh 4 · Tiết kiệm" size={96}>
        <Marker progress={useProgress(safe, 12)}>An toàn nhất</Marker>
      </Head>
      <div style={{ position: "absolute", top: 400, left: 110, right: 70, display: "flex", flexWrap: "wrap", gap: 14 }}>
        <Chip at={rut} pro>rút được ngay</Chip>
        <Chip at={bh} pro>bảo hiểm tới 350 triệu/ngân hàng</Chip>
      </div>
      <div style={{ position: "absolute", top: 660, left: 110, width: 860 }}>
        <Sheet at={lai - 4} rotate={-1} color={PAPER.sticky} style={{ padding: "40px 36px", textAlign: "center" }}>
          <Hand size={40} color={PAPER.ink}>
            Lãi thực năm 2026
          </Hand>
          <div style={{ fontFamily: PAPER.serif, fontWeight: 900, fontSize: 70, lineHeight: 1.25, fontVariantNumeric: "tabular-nums" }}>
            {part(lai, "~5%", PAPER.green)} {part(tru, "− 4,44%", PAPER.red)}
            <br />
            {part(zero, <Marker progress={useProgress(zero + 4, 12)}>≈ 0,6%</Marker>)}
          </div>
        </Sheet>
      </div>
      <Source>Nguồn: lãi tiền gửi 12 tháng khoảng 5% (MBS, DNSE); CPI bình quân 11 tháng 2026: 4,44% (Cục Thống kê); TT 05/2026/TT-NHNN</Source>
      <WordCaption />
      <Sfx name="da-quang.wav" at={safe} volume={0.35} />
      <Sfx name="lat-the.wav" at={rut - 2} volume={0.3} />
      <Sfx name="lat-the.wav" at={bh - 2} volume={0.3} />
      <Sfx name="lat-the.wav" at={lai - 4} volume={0.45} />
      <Sfx name="da-quang.wav" at={zero + 4} volume={0.4} />
    </Page>
  );
};

/* ----------------------------------------------------------------------------------------------------------------- */
/* Cảnh 11: Quan điểm tác giả: tìm hiểu chứng khoán, bốn lý do.                                                       */
/* ----------------------------------------------------------------------------------------------------------------- */

const Reason: React.FC<{ n: number; at: number; title: string; note: string }> = ({ n, at, title, note }) => {
  const p = useProgress(at - 4, 10);
  return (
    <div style={{ opacity: p, transform: `translateX(${(1 - p) * 40}px)` }}>
      <Sheet at={at - 4} rotate={n % 2 ? -0.8 : 0.8} tape={false} style={{ padding: "22px 30px", display: "flex", alignItems: "center", gap: 24 }}>
        <div
          style={{
            width: 72,
            height: 72,
            borderRadius: "50%",
            border: `5px solid ${PAPER.blue}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: PAPER.serif,
            fontWeight: 900,
            fontSize: 44,
            color: PAPER.blue,
            flexShrink: 0,
            filter: "url(#ink-rough)",
          }}
        >
          {n}
        </div>
        <div>
          <div style={{ fontFamily: PAPER.serif, fontWeight: 800, fontSize: 46, color: PAPER.ink, lineHeight: 1.02 }}>{title}</div>
          <Hand size={31} color={PAPER.blue} style={{ marginTop: 6 }}>
            {note}
          </Hand>
        </div>
      </Sheet>
    </div>
  );
};

const QuanDiem: React.FC = () => {
  const cue = useCue();
  const choose = cue("tìm hiểu", 110);
  const notWhy = cue("không phải", 141);
  // "bốn" đã xuất hiện trước đó ("bốn lý do") nên lấy lần thứ hai
  const r = [cue("một", 224), cue("hai", 385), cue("ba", 570), cue("bốn", 706, 1)];
  return (
    <Page n={11}>
      <Head kicker="Quan điểm của tôi" size={86}>
        Vậy nên chọn
        <br />
        kênh nào?
      </Head>
      <Hand size={56} color={PAPER.ink} at={choose - 4} style={{ position: "absolute", top: 420, left: 140, right: 80 }}>
        → Tôi chọn tìm hiểu <Marker progress={useProgress(choose + 8, 12)}>chứng khoán</Marker>
      </Hand>
      <Hand size={36} color={PAPER.red} at={notWhy} style={{ position: "absolute", top: 494, left: 196 }}>
        không phải vì tăng nhiều nhất
      </Hand>
      <div style={{ position: "absolute", top: 580, left: 100, right: 80, display: "flex", flexDirection: "column", gap: 20 }}>
        <Reason n={1} at={r[0]} title="Vượt lạm phát dài hạn" note="VN-Index ~12%/năm (2000–2025), chưa gồm cổ tức" />
        <Reason n={2} at={r[1]} title="Làm chủ doanh nghiệp" note="đứng về phía quán phở được tăng giá" />
        <Reason n={3} at={r[2]} title="Vốn nhỏ, rút tiền nhanh" note="lô lẻ từ 1 cổ phiếu; tiền về sau T+2" />
        <Reason n={4} at={r[3]} title="Minh bạch, học được" note="doanh nghiệp niêm yết công bố báo cáo tài chính" />
      </div>
      <Source>Quan điểm cá nhân, không phải khuyến nghị đầu tư · Nguồn: Finhay, DNSE (VN-Index); HOSE (lô lẻ từ 12/09/2022, T+2 từ 29/08/2022)</Source>
      <WordCaption />
      <Sfx name="da-quang.wav" at={choose + 8} volume={0.4} />
      <Sfx name="buoc-1.wav" at={r[0]} volume={0.4} />
      <Sfx name="buoc-2.wav" at={r[1]} volume={0.4} />
      <Sfx name="buoc-3.wav" at={r[2]} volume={0.4} />
      <Sfx name="buoc-3.wav" at={r[3]} volume={0.4} />
    </Page>
  );
};

/* ----------------------------------------------------------------------------------------------------------------- */
/* Cảnh 12: Chu kỳ hiện tại: VN-Index 2026, sức ép và hỗ trợ, dự báo không phải lời hứa.                             */
/* ----------------------------------------------------------------------------------------------------------------- */

const ChuKy: React.FC = () => {
  const cue = useCue();
  const y26 = cue("năm 2026", 64);
  const p1900 = cue("1.900", 139);
  const p1660 = cue("1.660", 255);
  const ls = cue("lãi suất", 306);
  const kn = cue("khối ngoại", 344);
  const ftse = cue("ftse", 504);
  const von = cue("dòng vốn", 562);
  const lnh = cue("dự báo", 689);
  const promise = cue("lời hứa", 867);
  const warn = cue("tìm hiểu", 943);
  const X = (m: number) => 60 + (m / 12) * 760; // tháng trong năm 2026
  const Y = (v: number) => 300 - ((v - 1600) / 350) * 260;
  const pts: Pt[] = [
    { x: X(0), y: Y(1784.49), label: "1.784", at: y26 + 6, below: true },
    { x: X(1.9), y: Y(1899.44), label: "~1.900 (2/2026)", at: p1900, color: PAPER.green },
    { x: X(11.1), y: Y(1659.6), label: "1.660 (4/12)", at: p1660, color: PAPER.red, below: true },
  ];
  const shake = useImpact(promise, 12);
  const dim = interpolate(useCurrentFrame(), [promise + 5, promise + 14], [1, 0.08], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const col = (title: string, color: string, items: [number, React.ReactNode][]) => (
    <div style={{ flex: 1 }}>
      <Hand size={40} color={color} at={items[0][0] - 6}>
        {title}
      </Hand>
      <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 8 }}>
        {items.map(([at, txt], i) => (
          <Chip key={i} at={at} pro={color === PAPER.green} size={29}>
            {txt}
          </Chip>
        ))}
      </div>
    </div>
  );
  return (
    <Page n={12}>
      <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px)` }}>
        <Head kicker="Chu kỳ hiện tại" size={86}>
          Thị trường
          <br />
          đang ở đâu?
        </Head>
        <AbsoluteFill style={{ opacity: dim }}>
          <div style={{ position: "absolute", top: 420, left: 70, width: 940 }}>
            <Sheet at={y26 - 6} rotate={-0.5} style={{ padding: "30px 30px 16px" }}>
              <Hand size={30} color={PAPER.inkSoft}>
                VN-Index năm 2026 (nối các mốc)
              </Hand>
              <svg width={880} height={340} viewBox="0 0 880 340" style={{ overflow: "visible" }}>
                <InkPath d="M40 10 L 40 320 L 860 320" progress={useProgress(y26 - 4, 10)} width={3} color={PAPER.inkSoft} />
                <Milestones pts={pts} />
              </svg>
            </Sheet>
          </div>
          <div style={{ position: "absolute", top: 900, left: 100, right: 70, display: "flex", gap: 26 }}>
            {col("Sức ép", PAPER.red, [
              [ls, "lãi suất neo cao"],
              [kn, "khối ngoại bán ròng năm thứ 4 (~135.800 tỷ)"],
            ])}
            {col("Hỗ trợ", PAPER.green, [
              [ftse, "vào nhóm mới nổi FTSE từ 21/9"],
              [von, "vốn theo chỉ số giải ngân tới 2027"],
              [lnh, "lợi nhuận 2027 dự báo +10–12%"],
            ])}
          </div>
        </AbsoluteFill>
        <Splatter at={promise} color={PAPER.red} cx={540} cy={760} seed={5} />
        <Stamp at={promise} size={96} rotate={-6} style={{ left: 190, top: 640, width: 700 }}>
          DỰ BÁO
          <div>≠ LỜI HỨA</div>
        </Stamp>
        <Hand size={48} color={PAPER.ink} at={warn - 4} style={{ position: "absolute", top: 1010, left: 0, right: 0, textAlign: "center" }}>
          <Marker progress={useProgress(warn + 4, 14)}>Tìm hiểu kỹ trước khi bỏ tiền thật</Marker>
        </Hand>
      </AbsoluteFill>
      <Source>Dự báo của SSI (VnEconomy 13/10/2026), SHS (VnEconomy 09/12/2026); VN-Index 2026: Finhay; quan điểm cá nhân, không phải khuyến nghị</Source>
      <WordCaption />
      <Sfx name="but-chi.wav" at={p1900 - 14} duration={16} volume={0.28} />
      <Sfx name="but-chi.wav" at={p1660 - 14} duration={16} volume={0.28} />
      {[ls, kn, ftse, von, lnh].map((a) => (
        <Sfx key={a} name="lat-the.wav" at={a - 2} volume={0.3} />
      ))}
      <Sfx name="cop.wav" at={promise + 4} volume={0.85} />
      <Sfx name="da-quang.wav" at={warn + 4} volume={0.4} />
    </Page>
  );
};

/* ----------------------------------------------------------------------------------------------------------------- */
/* Cảnh 13: Câu hỏi cho người xem, bốn lựa chọn hiện theo lời đọc (không đếm ngược).                                   */
/* ----------------------------------------------------------------------------------------------------------------- */

const CauHoi: React.FC = () => {
  const cue = useCue();
  const opts: { k: string; name: string; at: number; color: string }[] = [
    { k: "A", name: "Tiết kiệm", at: cue("tiết", 86), color: PAPER.green },
    { k: "B", name: "Vàng", at: cue("vàng", 107), color: GOLD },
    { k: "C", name: "Bất động sản", at: cue("bất", 123), color: PAPER.inkSoft },
    { k: "D", name: "Chứng khoán", at: cue("chứng", 149), color: PAPER.blue },
  ];
  const cmt = cue("bình luận", 175);
  return (
    <Page n={13}>
      <Head kicker="Đến lượt bạn" size={104}>
        Bạn sẽ chọn
        <br />
        <Marker progress={useProgress(16, 14)}>kênh nào?</Marker>
      </Head>
      <div style={{ position: "absolute", top: 520, left: 150, right: 150, display: "flex", flexDirection: "column", gap: 26 }}>
        {opts.map((o, i) => {
          const p = usePop(o.at - 3, 13);
          return (
            <div
              key={o.k}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 30,
                background: PAPER.sheet,
                borderRadius: 999,
                padding: "18px 34px",
                border: `4px solid ${PAPER.ink}`,
                boxShadow: `0 8px 0 ${o.color}`,
                transform: `rotate(${i % 2 ? 1 : -1}deg) scale(${p})`,
                opacity: Math.min(1, p * 2),
              }}
            >
              <div
                style={{
                  width: 76,
                  height: 76,
                  borderRadius: "50%",
                  background: o.color,
                  color: PAPER.sheet,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontFamily: PAPER.serif,
                  fontWeight: 900,
                  fontSize: 48,
                }}
              >
                {o.k}
              </div>
              <div style={{ fontFamily: PAPER.serif, fontWeight: 800, fontSize: 60, color: PAPER.ink }}>{o.name}</div>
            </div>
          );
        })}
      </div>
      <Hand size={54} color={PAPER.ink} at={cmt} style={{ position: "absolute", top: 1240, left: 0, right: 0, textAlign: "center" }}>
        <Marker progress={useProgress(cmt + 4, 12)}>Bình luận A, B, C hay D</Marker> ↓
      </Hand>
      <Source at={cmt}>Số liệu quá khứ không đảm bảo kết quả tương lai · Quan điểm cá nhân, không phải khuyến nghị đầu tư · Giọng đọc AI</Source>
      <WordCaption />
      {opts.map((o, i) => (
        <Sfx key={o.k} name={`go-${i + 1}.wav`} dir="mxh/lam-phat" at={o.at - 3} volume={0.4} />
      ))}
      <Sfx name="ting.wav" at={cmt} volume={0.6} />
    </Page>
  );
};

/* ----------------------------------------------------------------------------------------------------------------- */

const SCENES: Record<LamPhatScene, React.FC> = {
  hook: Hook,
  cpi: CpiScene,
  pho: Pho,
  nguyentac: NguyenTac,
  kenh: Kenh,
  sosanh: SoSanh,
  chungkhoan: ChungKhoan,
  vang: Vang,
  batdongsan: BatDongSan,
  tietkiem: TietKiem,
  quandiem: QuanDiem,
  chuky: ChuKy,
  cauhoi: CauHoi,
};

export const LamPhatPreview: React.FC<LamPhatPreviewProps> = ({ scene }) => {
  const Scene = SCENES[scene];
  return <Scene />;
};

/** Khung chồng lên nhau khi lật trang; khung giữ lại sau lời đọc. */
const TURN = 12;
const TAIL: Partial<Record<LamPhatScene, number>> = { cauhoi: 75, chuky: 30, sosanh: 20, chungkhoan: 20, vang: 20, batdongsan: 20 };

type LoadedScene = { key: LamPhatScene; audio: string; words: WordTiming[]; frames: number };
export type LamPhatVideoProps = { scenes: LoadedScene[] | null };

export const calculateLamPhatMetadata: CalculateMetadataFunction<LamPhatVideoProps> = async () => {
  const scenes: LoadedScene[] = [];
  for (const [i, key] of ORDER.entries()) {
    const audio = staticFile(`mxh/lam-phat/scene${i + 1}.mp3`);
    const seconds = await getAudioDurationInSeconds(audio);
    const res = await fetch(staticFile(`mxh/lam-phat/scene${i + 1}.json`));
    const words = ((await res.json()) as WordTiming[]).filter((w) => w.text.trim());
    const frames = Math.ceil(seconds * PAPER.fps) + (TAIL[key] ?? 14);
    scenes.push({ key, audio, words, frames });
  }
  const total = scenes.reduce((sum, s) => sum + s.frames, 0) - TURN * (scenes.length - 1);
  return { durationInFrames: total, props: { scenes } };
};

/** Trang mới lật vào từ mép trái như lật sổ. */
const PageTurn: React.FC<{ children: React.ReactNode; first: boolean }> = ({ children, first }) => {
  const frame = useCurrentFrame();
  const t = first ? 1 : interpolate(frame, [0, TURN], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: (x) => 1 - Math.pow(1 - x, 2) });
  if (t >= 1) return <AbsoluteFill>{children}</AbsoluteFill>;
  return (
    <AbsoluteFill style={{ perspective: 2600 }}>
      <AbsoluteFill style={{ transformOrigin: "left center", transform: `rotateY(${(1 - t) * -88}deg)`, boxShadow: `${-30 * (1 - t)}px 0 60px rgba(40,25,5,${0.45 * (1 - t)})` }}>
        {children}
        <AbsoluteFill style={{ background: `linear-gradient(90deg, rgba(40,25,5,${0.35 * (1 - t)}), transparent 60%)` }} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const LamPhatVideo: React.FC<LamPhatVideoProps> = ({ scenes }) => {
  if (!scenes) return null;
  let from = 0;
  return (
    <AbsoluteFill style={{ background: PAPER.paper }}>
      {scenes.map((s, i) => {
        const Scene = SCENES[s.key];
        const start = from;
        from += s.frames - TURN;
        return (
          <Sequence key={s.key} from={start} durationInFrames={s.frames}>
            <PageTurn first={i === 0}>
              <SceneTimingProvider value={{ words: s.words, offset: 0 }}>
                <Scene />
              </SceneTimingProvider>
            </PageTurn>
            <Html5Audio src={s.audio} />
            {i > 0 ? <Sfx name="lat-trang.wav" at={0} volume={0.5} /> : null}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
