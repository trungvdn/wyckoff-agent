import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { PAPER } from "../../paper/look";
import { Hand, InkPath, Marker, Sheet, Stamp, useImpact, usePop, useProgress } from "../../paper/kit";
import { Sfx, Splatter, WordCaption, useCue } from "../../paper/scene";
import { Img } from "remotion";
import { Arrow, Barrel, Big, Bill, Choices, Chip, DOLLAR, GOLD, GoldBar, HBars, Head, Hi, Milestones, Page, Photo, Pt, Reason, Source, anh, makeSeries, useCount, vn } from "./dola/kit";

/**
 * "Lịch sử đồng Đô la Mỹ, tập 1: từ đồng xu bạc đến đồng tiền thống trị thế giới" (9:16, Sổ tay giấy, giọng Gemini Aoede,
 * không nhạc nền, 14 trang). Lời đọc `scripts/mxh/do-la-my-1/sceneN.txt`, nguồn từng số ở
 * `scripts/mxh/do-la-my-1/nghien-cuu.md`, giọng và thời gian từng từ ở `public/mxh/do-la-my-1/`.
 *
 * `MXH-DoLaMy1`: video đầy đủ. `MXH-DoLaMy1-Mau`: từng trang không có giọng (mốc hình dự phòng).
 */

/** Đồng xu chụp thật, cắt tròn: `scale` phóng ảnh, `x`, `y` dời tâm (phần trăm). */
const CoinPhoto: React.FC<{ name: string; size: number; scale?: number; x?: number; y?: number }> = ({ name, size, scale = 1.15, x = 0, y = 0 }) => (
  <div style={{ width: size, height: size, borderRadius: "50%", overflow: "hidden", flexShrink: 0, boxShadow: "0 14px 22px -12px rgba(40,25,5,0.65)", border: `3px solid ${PAPER.ink}` }}>
    <Img src={anh(name)} style={{ width: `${scale * 100}%`, height: `${scale * 100}%`, objectFit: "cover", marginLeft: `${-((scale - 1) * 50) + x}%`, marginTop: `${-((scale - 1) * 50) + y}%` }} />
  </div>
);

const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const cue = useCue();
  const clues: { at: number; kind: "pro" | "con" | "info"; text: string }[] = [
    { at: cue("vài", 67), kind: "info", text: "in tờ 100 chỉ tốn vài xu" },
    { at: cue("bán", 112), kind: "info", text: "thế giới phải bán hàng thật để có" },
    { at: cue("gần", 161), kind: "info", text: "có mặt ở 89,2% giao dịch ngoại hối" },
    { at: cue("dầu", 245), kind: "info", text: "dầu mỏ, vàng niêm yết bằng đồng tiền này" },
    { at: cue("1971", 345), kind: "con", text: "từ 1971 mất giá hơn 100 lần so với vàng" },
    { at: cue("cất", 482), kind: "pro", text: "ngân hàng trung ương cất giữ nhiều nhất (56,7%)" },
  ];
  const reveal = cue("đô la mỹ", 545);
  const king = cue("ngôi", 636);
  const end = cue("chuỗi", 688);
  const r = interpolate(frame, [reveal - 4, reveal + 12], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: (t) => t * t });
  const shake = useImpact(king, 14);
  const dim = interpolate(frame, [king + 4, king + 12], [1, 0.08], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const stampOut = interpolate(frame, [end - 6, end + 4], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const billP = usePop(4, 14);
  return (
    <Page n={1} crumpled>
      <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px)` }}>
        <Head kicker="Tập 1 · Lịch sử đồng Đô la Mỹ" size={92}>
          {r < 0.5 ? "Đồng tiền" : "Đô la Mỹ:"}
          <br />
          <Hi at={reveal}>{r < 0.5 ? "bí ẩn" : "vua tiền tệ"}</Hi>
        </Head>
        <div style={{ position: "absolute", top: 440, left: 110, width: 860, height: 362, transform: `scale(${0.9 + 0.1 * billP}) rotate(-1.5deg)`, opacity: Math.min(1, billP * 2) }}>
          <Img src={anh("bill100")} style={{ width: 860, height: 362, objectFit: "cover", filter: `blur(${(1 - r) * 16}px) grayscale(${1 - r})`, boxShadow: "0 18px 28px -16px rgba(40,25,5,0.7)" }} />
          <div
            style={{
              position: "absolute",
              inset: -10,
              background: PAPER.sheet,
              border: `4px dashed ${PAPER.inkSoft}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              transform: `translateX(${r * 1100}px) rotate(${r * 18}deg)`,
              transformOrigin: "left bottom",
              boxShadow: "0 18px 28px -16px rgba(40,25,5,0.6)",
            }}
          >
            <div style={{ fontFamily: PAPER.serif, fontWeight: 900, fontSize: 230, color: PAPER.red, lineHeight: 1 }}>?</div>
          </div>
        </div>
        <div style={{ position: "absolute", top: 850, left: 110, right: 60, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 12, opacity: dim }}>
          {clues.map((c) => (
            <Chip key={c.text} at={c.at} kind={c.kind} size={36}>
              {c.text}
            </Chip>
          ))}
        </div>
        <Hand size={46} color={PAPER.ink} at={end} style={{ position: "absolute", top: 1310, left: 0, right: 0, textAlign: "center" }}>
          một chuỗi nước cờ, <Marker progress={useProgress(end + 30, 12)}>từ 500 năm trước</Marker>
        </Hand>
        <div style={{ opacity: stampOut }}>
          <Splatter at={king} color={PAPER.red} cx={540} cy={1080} />
          <Stamp at={king} size={96} rotate={-5} style={{ left: 170, top: 990, width: 740, whiteSpace: "nowrap" }}>
            VÌ SAO?
          </Stamp>
        </div>
      </AbsoluteFill>
      <Source>Eichengreen (vài xu); BIS 2025; IMF COFER quý 2/2026; Fortune 09/12/2026 (vàng), ×108 tự tính · Ảnh tờ 100 đô: BEP (PD)</Source>
      <WordCaption />
      <Sfx name="lat-the.wav" at={4} volume={0.45} />
      {clues.map((c) => (
        <Sfx key={c.text} name="lat-the.wav" at={c.at - 2} volume={0.32} />
      ))}
      <Sfx name="vuot-giay.wav" at={reveal - 4} volume={0.6} />
      <Sfx name="da-quang.wav" at={reveal + 6} volume={0.4} />
      <Sfx name="cop.wav" at={king + 4} />
      <Sfx name="da-quang.wav" at={end + 30} volume={0.35} />
    </Page>
  );
};

const Thaler: React.FC = () => {
  const cue = useCue();
  const coin = cue("đồng xu", 20);
  const th = cue("thaler", 150);
  const dl = cue("dollar", 190);
  const sp = cue("tám", 230);
  const ship = cue("tàu buôn", 300);
  const coinP = usePop(th - 6, 12);
  const spP = usePop(sp - 6, 12);
  return (
    <Page n={2}>
      <Head kicker="Đầu thế kỷ 16 · Bohemia" size={96}>
        Từ thaler
        <br />
        đến <Hi at={dl}>dollar</Hi>
      </Head>
      <div style={{ position: "absolute", top: 520, left: 110, width: 860 }}>
        <Sheet at={coin} rotate={-1} style={{ padding: "34px 36px 26px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 30 }}>
            <div style={{ transform: `scale(${coinP}) rotate(${(1 - coinP) * -40}deg)` }}>
              <CoinPhoto name="thaler" size={230} scale={1.12} />
            </div>
            <div>
              <Hand size={38} color={PAPER.inkSoft}>
                Joachimsthal (nay thuộc Séc)
              </Hand>
              <Hand size={58} color={PAPER.ink} at={th} style={{ marginTop: 8 }}>
                thaler
              </Hand>
              <Hand size={58} color={DOLLAR} at={dl}>
                → <Hi at={dl + 4}>dollar</Hi>
              </Hand>
            </div>
          </div>
        </Sheet>
      </div>
      <div style={{ position: "absolute", top: 940, left: 110, width: 860 }}>
        <Sheet at={sp - 6} rotate={1.2} color={PAPER.sticky} tape={false} style={{ padding: "26px 34px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 30 }}>
            <div style={{ transform: `scale(${spP})` }}>
              <CoinPhoto name="real8" size={170} scale={2.05} x={-2} y={-2} />
            </div>
            <div>
              <Hand size={42} color={PAPER.ink}>
                Đô la Tây Ban Nha
              </Hand>
              <Hand size={34} color={PAPER.blue} at={ship}>
                theo tàu buôn đi khắp thế giới
              </Hand>
              <svg width={420} height={60} viewBox="0 0 420 60" style={{ overflow: "visible", marginTop: 6 }}>
                <InkPath d="M4 36 C 40 14, 70 54, 110 34 S 180 14, 220 34 S 290 54, 330 34 S 390 18, 416 32" progress={useProgress(ship, 24)} color={PAPER.blue} width={4} />
              </svg>
            </div>
          </div>
        </Sheet>
      </div>
      <Source>Ảnh: Berlin-George (CC BY-SA 4.0), Coinman62 (PD) qua Wikimedia Commons · Nguồn: Wikipedia "Thaler" (đồng đầu tiên đúc năm 1518 hoặc 1520 tùy mục), "Spanish dollar"</Source>
      <WordCaption />
      <Sfx name="lat-the.wav" at={coin} volume={0.5} />
      <Sfx name="da-quang.wav" at={dl + 4} volume={0.4} />
      <Sfx name="lat-the.wav" at={sp - 6} volume={0.5} />
      <Sfx name="but-chi.wav" at={ship} duration={24} volume={0.25} />
    </Page>
  );
};

const Act1792: React.FC = () => {
  const cue = useCue();
  const date = cue("ngày 2", 60);
  const gr = cue("371,25", 160);
  const g = cue("24,1", 210);
  const ngang = cue("ngang", 250);
  const y1857 = cue("1857", 340);
  return (
    <Page n={3}>
      <Head kicker="2/4/1792" size={100}>
        Đô la Mỹ
        <br />
        <Hi at={20}>ra đời</Hi>
      </Head>
      <div style={{ position: "absolute", top: 520, left: 110, width: 860 }}>
        <Sheet at={date - 6} rotate={-1.2} style={{ padding: "36px 40px 30px", textAlign: "center" }}>
          <Hand size={40} color={PAPER.inkSoft}>
            Đạo luật Đúc tiền · Tổng thống Washington ký
          </Hand>
          <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 30, marginTop: 18 }}>
            <div style={{ width: 190, height: 250, flexShrink: 0, position: "relative" }}><Photo src={anh("washington")} at={date - 2} width={190} height={210} focus="50% 12%" rotate={-3} caption="G. Washington" style={{ left: 0, top: -10 }} /></div>
            <div style={{ textAlign: "left" }}>
              <Hand size={40} color={PAPER.ink} at={gr}>
                371,25 grain bạc ròng
              </Hand>
              <Big size={96} color={PAPER.ink} style={{ opacity: useProgress(g, 8) }}>
                <Hi at={g + 4}>≈ 24,1 g</Hi>
              </Big>
            </div>
          </div>
          <Hand size={36} color={PAPER.blue} at={ngang} style={{ marginTop: 14 }}>
            = ngang giá đồng đô la Tây Ban Nha
          </Hand>
        </Sheet>
      </div>
      <div style={{ position: "absolute", top: 1080, left: 150, width: 780 }}>
        <Sheet at={y1857 - 6} rotate={1.5} color={PAPER.sticky} tape={false} style={{ padding: "22px 30px" }}>
          <Hand size={40} color={PAPER.ink}>
            Đồng bạc Tây Ban Nha vẫn tiêu hợp pháp ở Mỹ tới <b>1857</b>
          </Hand>
        </Sheet>
      </div>
      <Source>Ảnh: Gilbert Stuart, 1796 (PD) · Nguồn: Wikipedia "Coinage Act of 1792" (371 4/16 grain = 24,1 g bạc ròng)</Source>
      <WordCaption />
      <Sfx name="lat-the.wav" at={date - 6} volume={0.5} />
      <Sfx name="da-quang.wav" at={g + 4} volume={0.4} />
      <Sfx name="lat-the.wav" at={y1857 - 6} volume={0.45} />
    </Page>
  );
};

const Greenback: React.FC = () => {
  const cue = useCue();
  const y61 = cue("1861", 30);
  const xanh = cue("xanh lá", 140);
  const gb = cue("greenback", 175);
  const ten = cue("cái tên", 230);
  return (
    <Page n={4}>
      <Head kicker="1861 · Nội chiến Mỹ" size={100}>
        Đồng <Hi at={gb + 6}>bạc xanh</Hi>
      </Head>
      <div style={{ position: "absolute", top: 470, left: 90, width: 900 }}>
        <Sheet at={y61} rotate={-1} style={{ padding: "40px 40px 30px", textAlign: "center" }}>
          <Hand size={38} color={PAPER.inkSoft}>
            Tiền giấy không trả lãi của Bộ Tài chính Mỹ
          </Hand>
          <div style={{ marginTop: 16 }}>
            <div style={{ position: "relative", height: 420 }}>
              <Photo src={anh("greenback")} at={y61 + 4} width={480} height={417} bare fit="contain" rotate={-2} style={{ left: 30, top: 0 }} />
              <Hand size={34} color={DOLLAR} at={xanh} style={{ position: "absolute", left: 540, top: 240, width: 260, textAlign: "left" }}>
                ← mặt sau in màu xanh lá
              </Hand>
            </div>
          </div>
          <Hand size={64} color={DOLLAR} at={gb} style={{ marginTop: 8 }}>
            greenback
          </Hand>
        </Sheet>
      </div>
      <div style={{ position: "absolute", top: 1140, left: 170, width: 740 }}>
        <Sheet at={ten - 4} rotate={1.4} color={PAPER.sticky} tape={false} style={{ padding: "20px 30px", textAlign: "center" }}>
          <Hand size={42} color={PAPER.ink}>
            Cái tên theo đô la tới tận hôm nay
          </Hand>
        </Sheet>
      </div>
      <Source>Ảnh: Demand Note 5 đô 1861, Smithsonian NMAH (PD) · Nguồn: U.S. Currency Education Program (uscurrency.gov), Lịch sử tiền giấy Mỹ</Source>
      <WordCaption />
      <Sfx name="lat-the.wav" at={y61} volume={0.5} />
      <Sfx name="but-chi.wav" at={xanh - 4} duration={26} volume={0.25} />
      <Sfx name="da-quang.wav" at={gb + 6} volume={0.4} />
      <Sfx name="lat-the.wav" at={ten - 4} volume={0.45} />
    </Page>
  );
};

const Fed: React.FC = () => {
  const cue = useCue();
  const date = cue("ngày 23", 50);
  const fed = cue("fed", 150);
  const note = cue("giấy bạc", 230);
  const p = usePop(fed - 4, 10);
  return (
    <Page n={5}>
      <Head kicker="23/12/1913" size={100}>
        <Hi at={fed}>Fed</Hi> ra đời
      </Head>
      <Photo src={anh("wilson")} at={date - 4} width={250} height={290} focus="50% 25%" rotate={3} caption="Woodrow Wilson" style={{ left: 720, top: 140 }} />
      <div style={{ position: "absolute", top: 560, left: 110, width: 860 }}>
        <Sheet at={date - 6} rotate={-1.2} style={{ padding: "36px 40px 30px" }}>
          <Hand size={40} color={PAPER.inkSoft}>
            Tổng thống Wilson ký
          </Hand>
          <Big size={64} color={PAPER.ink} style={{ marginTop: 6 }}>
            Đạo luật Dự trữ Liên bang
          </Big>
          <div style={{ display: "flex", alignItems: "center", gap: 30, marginTop: 24 }}>
            <div
              style={{
                fontFamily: PAPER.serif,
                fontWeight: 900,
                fontSize: 110,
                color: PAPER.blue,
                border: `6px solid ${PAPER.blue}`,
                borderRadius: 18,
                padding: "0 26px",
                transform: `scale(${p}) rotate(-3deg)`,
                opacity: Math.min(1, p * 2),
              }}
            >
              FED
            </div>
            <Hand size={40} color={PAPER.ink} at={fed + 6}>
              ngân hàng trung ương của Mỹ
            </Hand>
          </div>
        </Sheet>
      </div>
      <div style={{ position: "absolute", top: 1040, left: 150, width: 780, opacity: useProgress(note - 4, 10) }}>
        <Sheet at={note - 4} rotate={1.2} color={PAPER.sticky} tape={false} style={{ padding: "24px 30px", display: "flex", alignItems: "center", gap: 22 }}>
          <Img src={anh("bill1")} style={{ width: 300, height: 128, objectFit: "cover", flexShrink: 0, boxShadow: "0 10px 16px -10px rgba(40,25,5,0.6)" }} />
          <Hand size={38} color={PAPER.ink}>
            giấy bạc Dự trữ Liên bang, đến nay vẫn vậy
          </Hand>
        </Sheet>
      </div>
      <Source>Ảnh: Harris &amp; Ewing 1919 (PD); tờ 1 đô (PD) · Nguồn: Federal Reserve History "Federal Reserve Act Signed into Law"; uscurrency.gov</Source>
      <WordCaption />
      <Sfx name="lat-the.wav" at={date - 6} volume={0.5} />
      <Sfx name="cop-xanh.wav" at={fed} volume={0.6} />
      <Sfx name="lat-the.wav" at={note - 4} volume={0.45} />
    </Page>
  );
};

const Gold1934: React.FC = () => {
  const cue = useCue();
  const y34 = cue("1934", 70);
  const a = cue("20,67", 190);
  const b = cue("35", 230);
  const pct = cue("59", 290);
  const shake = useImpact(pct + 12, 12);
  const H = 360;
  const k = H / 40;
  const aP = useProgress(a - 4, 14);
  const bP = useProgress(b - 4, 14);
  const bar = (x: number, v: number, p: number, color: string, label: string, sub: string) => (
    <g>
      <rect x={x} y={H - v * k * p} width={190} height={v * k * p} fill={color} opacity={0.85} rx={4} filter="url(#ink-line)" />
      <text x={x + 95} y={H - v * k * p - 18} textAnchor="middle" fontFamily={PAPER.serif} fontWeight={900} fontSize={54} fill={color} opacity={p}>
        {label}
      </text>
      <text x={x + 95} y={H + 44} textAnchor="middle" fontFamily={PAPER.hand} fontSize={34} fill={PAPER.ink}>
        {sub}
      </text>
    </g>
  );
  return (
    <Page n={6}>
      <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px)` }}>
        <Head kicker="1934 · Đại suy thoái" size={96}>
          Neo vàng
          <br />
          bị <Hi at={b}>nới ra</Hi>
        </Head>
        <Photo src={anh("fdr")} at={y34 - 6} width={250} height={270} focus="50% 40%" rotate={3} caption="F. D. Roosevelt" style={{ left: 720, top: 140 }} />
        <div style={{ position: "absolute", top: 540, left: 110, width: 860 }}>
          <Sheet at={y34} rotate={-0.8} style={{ padding: "36px 40px 22px" }}>
            <Hand size={34} color={PAPER.inkSoft}>
              Giá vàng chính thức, đô la một ounce
            </Hand>
            <svg width={780} height={H + 60} viewBox={`0 0 780 ${H + 60}`} style={{ overflow: "visible", marginTop: 16 }}>
              <InkPath d={`M10 ${H + 2} L 770 ${H + 2}`} progress={useProgress(y34, 10)} width={3} color={PAPER.inkSoft} />
              {bar(110, 20.67, aP, GOLD, "20,67", "Đạo luật 1900")}
              {bar(470, 35, bP, PAPER.red, "35", "Đạo luật Dự trữ Vàng 1934")}
            </svg>
          </Sheet>
        </div>
        <div style={{ position: "absolute", top: 1100, left: 120, width: 520, opacity: useProgress(pct - 4, 10) }}>
          <Sheet at={pct - 4} rotate={1.5} color={PAPER.sticky} tape={false} style={{ padding: "22px 28px" }}>
            <Hand size={38} color={PAPER.ink}>
              Giá trị vàng của 1 đô la còn
            </Hand>
            <Big size={80} color={PAPER.red}>
              <Hi at={pct + 4}>59%</Hi>
            </Big>
          </Sheet>
        </div>
        <Stamp at={pct + 12} size={62} rotate={-10} style={{ left: 680, top: 1140 }}>
          PHÁ GIÁ
        </Stamp>
      </AbsoluteFill>
      <Source>Ảnh: FDR 12/3/1933 (PD) · Nguồn: Federal Reserve History "Gold Reserve Act of 1934" (Roosevelt ký 30/01/1934)</Source>
      <WordCaption />
      <Sfx name="lat-the.wav" at={y34} volume={0.5} />
      <Sfx name="ke-thuoc.wav" at={a - 4} duration={14} volume={0.3} />
      <Sfx name="ke-thuoc.wav" at={b - 4} duration={14} volume={0.3} />
      <Sfx name="lat-the.wav" at={pct - 4} volume={0.45} />
      <Sfx name="cop.wav" at={pct + 16} volume={0.8} />
    </Page>
  );
};

/** Thẻ nhân vật ở Bretton Woods. */
const Side: React.FC<{ at: number; flag: string; name: string; role: string; idea: string; color: string; rotate: number; win?: number; photo: string; focus?: string }> = ({ at, flag, name, role, idea, color, rotate, win, photo, focus = "50% 25%" }) => (
  <div style={{ width: 420, position: "relative" }}>
    <Sheet at={at} rotate={rotate} style={{ padding: "26px 22px 20px", borderTop: `8px solid ${color}` }}>
      <Img src={anh(photo)} style={{ display: "block", width: "100%", height: 230, objectFit: "cover", objectPosition: focus, filter: "sepia(0.18)", marginBottom: 10 }} />
      <Hand size={30} color={PAPER.inkSoft}>
        {flag}
      </Hand>
      <Big size={54} color={PAPER.ink}>
        {name}
      </Big>
      <Hand size={28} color={PAPER.inkSoft}>
        {role}
      </Hand>
      <Hand size={36} color={color} style={{ marginTop: 10 }}>
        {idea}
      </Hand>
    </Sheet>
    {win !== undefined ? (
      <Stamp at={win} size={40} rotate={-8} color={PAPER.green} style={{ right: -6, top: -34 }}>
        THẮNG
      </Stamp>
    ) : null}
  </div>
);

const BrettonWoods: React.FC = () => {
  const cue = useCue();
  const y44 = cue("tháng 7", 60);
  const keynes = cue("keynes", 150);
  const bancor = cue("bancor", 260);
  const white = cue("harry", 290);
  const win = cue("ai thắng", 400);
  const plan = cue("kế hoạch được", 420);
  const whisper = cue("nói nhỏ", 520);
  const quarter = cue("ba phần tư", 640);
  const peg = cue("35", 720);
  const axis = cue("trục", 800);
  const pegP = useProgress(peg - 6, 16);
  return (
    <Page n={7}>
      <Head kicker="7/1944 · Bretton Woods" size={88}>
        Đấu trí
        <br />
        <Hi at={20}>trên núi</Hi>
      </Head>
      <Photo src={anh("bretton")} at={y44 - 6} width={330} height={220} focus="50% 40%" rotate={2.5} caption="44 nước, khai mạc 1/7/1944" style={{ left: 640, top: 130 }} />
      <div style={{ position: "absolute", top: 450, left: 90, right: 70, display: "flex", justifyContent: "space-between" }}>
        <Side at={keynes - 4} flag="Phe Anh" name="Keynes" role="cố vấn Bộ Tài chính Anh" idea={"tiền chung: bancor"} color={PAPER.blue} rotate={-1.5} photo="keynes" focus="50% 20%" />
        <Side at={white - 4} flag="Phe Mỹ" name="White" role="Bộ Tài chính Mỹ" idea={"cứ dùng đô la!"} color={DOLLAR} rotate={1.5} win={plan} photo="whitekeynes" focus="50% 15%" />
      </div>
      <Hand size={40} color={PAPER.red} at={win} style={{ position: "absolute", top: 965, left: 0, right: 0, textAlign: "center" }}>
        Ai thắng? → kế hoạch giống của White
      </Hand>
      <div style={{ position: "absolute", top: 1035, left: 110, width: 860 }}>
        <Sheet at={whisper - 4} rotate={-1} color={PAPER.sticky} tape={false} style={{ padding: "20px 30px" }}>
          <Hand size={36} color={PAPER.inkSoft}>
            (nói nhỏ thôi)
          </Hand>
          <Hand size={40} color={PAPER.ink}>
            Anh mang ý tưởng · Mỹ mang <b>két vàng</b>
          </Hand>
          <div style={{ display: "flex", alignItems: "center", gap: 18, marginTop: 6, opacity: useProgress(quarter - 4, 10) }}>
            <GoldBar width={110} />
            <Hand size={40} color={PAPER.red}>
              Mỹ giữ <Hi at={quarter + 4}>≈ 3/4 vàng dự trữ thế giới</Hi>
            </Hand>
          </div>
        </Sheet>
      </div>
      <svg width={1080} height={200} viewBox="0 0 1080 200" style={{ position: "absolute", top: 1290, left: 0, overflow: "visible", opacity: Math.min(1, pegP * 2) }}>
        <text x={190} y={92} textAnchor="middle" fontFamily={PAPER.serif} fontWeight={900} fontSize={46} fill={GOLD}>
          Vàng
        </text>
        <Arrow d="M270 80 L 400 80" progress={pegP} head={[384, 66, 402, 80, 384, 94]} />
        <text x={335} y={60} textAnchor="middle" fontFamily={PAPER.hand} fontSize={30} fill={PAPER.ink}>
          35 đô/oz
        </text>
        <text x={500} y={92} textAnchor="middle" fontFamily={PAPER.serif} fontWeight={900} fontSize={50} fill={DOLLAR}>
          USD
        </text>
        <Arrow d="M590 80 L 720 80" progress={useProgress(peg + 20, 14)} head={[704, 66, 722, 80, 704, 94]} />
        <text x={870} y={92} textAnchor="middle" fontFamily={PAPER.hand} fontSize={38} fill={PAPER.ink} opacity={useProgress(peg + 30, 10)}>
          £ · franc · yên…
        </text>
        <text x={500} y={150} textAnchor="middle" fontFamily={PAPER.hand} fontSize={36} fill={PAPER.red} opacity={useProgress(axis, 10)}>
          đô la = trục của hệ thống
        </text>
      </svg>
      <Source>Fed History "Creation of the Bretton Woods System", "Nixon Ends Convertibility" · Ảnh (PD): Keynes 1933, White và Keynes 1946 (IMF), Bretton Woods 1944</Source>
      <WordCaption />
      <Sfx name="lat-the.wav" at={keynes - 4} volume={0.5} />
      <Sfx name="lat-the.wav" at={white - 4} volume={0.5} />
      <Sfx name="cop-xanh.wav" at={plan + 4} volume={0.6} />
      <Sfx name="lat-the.wav" at={whisper - 4} volume={0.45} />
      <Sfx name="da-quang.wav" at={quarter + 4} volume={0.4} />
      <Sfx name="but-chi.wav" at={peg - 6} duration={30} volume={0.25} />
    </Page>
  );
};

const LoHong: React.FC = () => {
  const frame = useCurrentFrame();
  const cue = useCue();
  const triffin = cue("triffin", 120);
  const flood = cue("tràn", 210);
  const priv = cue("đặc quyền", 300);
  const xu = cue("vài xu", 380);
  const y65 = cue("1965", 500);
  const tau = cue("tàu", 570);
  const stack = interpolate(frame, [flood - 10, flood + 40], [1, 6], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <Page n={8}>
      <Head kicker="Thập niên 1960" size={90}>
        Đô la tràn,
        <br />
        <Hi at={flood}>vàng đứng yên</Hi>
      </Head>
      <div style={{ position: "absolute", top: 470, left: 110, width: 860 }}>
        <Sheet at={6} rotate={-0.8} style={{ padding: "26px 34px 18px" }}>
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-around", height: 220 }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
              <div style={{ position: "relative", width: 220, height: 170 }}>
                {Array.from({ length: 6 }, (_, i) => (
                  <div key={i} style={{ position: "absolute", left: (i % 2) * 14, bottom: i * 16, opacity: Math.min(1, Math.max(0, stack - i)) }}>
                    <Img src={anh("bill100")} style={{ width: 200, height: 84, objectFit: "cover", boxShadow: "0 6px 10px -6px rgba(40,25,5,0.6)" }} />
                  </div>
                ))}
              </div>
              <Hand size={30} color={DOLLAR}>
                đô la ở nước ngoài
              </Hand>
            </div>
            <div style={{ textAlign: "center" }}>
              <GoldBar width={170} />
              <Hand size={30} color={GOLD}>
                vàng của Mỹ
              </Hand>
            </div>
          </div>
          <Hand size={34} color={PAPER.red} at={triffin} style={{ textAlign: "center", marginTop: 6 }}>
            Thế lưỡng nan Triffin: thế giới cần đô la → Mỹ phải bơm đô la ra
          </Hand>
        </Sheet>
      </div>
      <div style={{ position: "absolute", top: 870, left: 110, width: 860 }}>
        <Sheet at={priv - 4} rotate={1} color={PAPER.sticky} tape={false} style={{ padding: "20px 30px" }}>
          <Hand size={40} color={PAPER.ink}>
            “<Hi at={priv + 4}>Đặc quyền quá đáng</Hi>” · Giscard d&apos;Estaing (Pháp)
          </Hand>
          <div style={{ display: "flex", gap: 22, alignItems: "center", marginTop: 10, opacity: useProgress(xu - 6, 10) }}>
            <Hand size={36} color={DOLLAR}>
              In tờ 100 đô: vài xu
            </Hand>
            <Hand size={40} color={PAPER.ink}>
              ⇄
            </Hand>
            <Hand size={36} color={PAPER.red}>
              Nước khác: 100 đô hàng thật
            </Hand>
          </div>
        </Sheet>
      </div>
      <div style={{ position: "absolute", top: 1150, left: 110, width: 860 }}>
        <Reason n="1965" at={y65} color={PAPER.blue}>
          <div style={{ display: "flex", gap: 20, alignItems: "center" }}>
            <Img src={anh("degaulle")} style={{ width: 120, height: 150, objectFit: "cover", objectPosition: "50% 10%", flexShrink: 0, filter: "sepia(0.18)" }} />
            <div>
          <Hand size={36} color={PAPER.ink}>
            de Gaulle: Pháp đổi đô la lấy vàng
          </Hand>
          <Hand size={30} color={PAPER.inkSoft} at={tau}>
            (tương truyền cử cả tàu hải quân chở vàng về)
          </Hand>
          </div>
          </div>
        </Reason>
      </div>
      <Source>Fed History; Wikipedia "Exorbitant privilege" · Ảnh de Gaulle: Egon Steiner, Bundesarchiv (CC BY-SA 3.0 de)</Source>
      <WordCaption />
      <Sfx name="lat-the.wav" at={6} volume={0.45} />
      <Sfx name="bop.wav" dir="mxh/lam-phat" at={flood} volume={0.35} />
      <Sfx name="but-chi.wav" at={triffin} duration={16} volume={0.25} />
      <Sfx name="lat-the.wav" at={priv - 4} volume={0.45} />
      <Sfx name="da-quang.wav" at={priv + 4} volume={0.4} />
      <Sfx name="lat-the.wav" at={y65 - 4} volume={0.45} />
    </Page>
  );
};

const Nixon: React.FC = () => {
  const frame = useCurrentFrame();
  const cue = useCue();
  const run = cue("ồ ạt", 90);
  const close = cue("đóng cửa", 200);
  const freeze = cue("đóng băng", 330);
  const tax = cue("phụ thu", 400);
  const quote = cue("đô la là", 520);
  const prob = cue("vấn đề", 570);
  const y73 = cue("tháng 3", 650);
  const shake = useImpact(close, 16);
  const dim = interpolate(frame, [close + 40, close + 54], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <Page n={9}>
      <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px)` }}>
        <Head kicker="Tối 15/8/1971" size={96}>
          Đóng cửa
          <br />
          <Hi at={close}>sổ vàng</Hi>
        </Head>
        <Photo src={anh("nixon")} at={6} width={240} height={270} focus="50% 25%" rotate={3} caption="Richard Nixon" style={{ left: 740, top: 130 }} />
        <Hand size={36} color={PAPER.red} at={run - 6} style={{ position: "absolute", top: 500, left: 140, right: 80 }}>
          đô la ở nước ngoài &gt; vàng trong két → nguy cơ bị rút vàng
        </Hand>
        <div style={{ position: "absolute", top: 610, left: 110, right: 80, display: "flex", flexDirection: "column", gap: 16 }}>
          <Reason n="1" at={close + 10}>
            <Hand size={36} color={PAPER.ink}>
              Chính phủ nước ngoài hết đổi đô la lấy vàng
            </Hand>
          </Reason>
          <Reason n="2" at={freeze}>
            <Hand size={36} color={PAPER.ink}>
              Đóng băng lương, giá 90 ngày
            </Hand>
          </Reason>
          <Reason n="3" at={tax}>
            <Hand size={36} color={PAPER.ink}>
              Phụ thu nhập khẩu 10%
            </Hand>
          </Reason>
        </div>
        <div style={{ position: "absolute", top: 1010, left: 120, width: 840 }}>
          <Sheet at={quote - 6} rotate={-1.2} color={PAPER.sticky} tape={false} style={{ padding: "22px 28px", borderRadius: 30, display: "flex", gap: 22, alignItems: "center" }}>
            <Img src={anh("connally")} style={{ width: 150, height: 190, objectFit: "cover", objectPosition: "50% 20%", flexShrink: 0, filter: "sepia(0.18)", border: `6px solid ${PAPER.sheet}` }} />
            <div>
            <Hand size={30} color={PAPER.inkSoft}>
              Bộ trưởng Tài chính Connally, với các nước G10:
            </Hand>
            <Hand size={46} color={PAPER.ink}>
              “Đô la là tiền của chúng tôi, nhưng là <Hi at={prob}>vấn đề của các anh</Hi>.”
            </Hand>
            </div>
          </Sheet>
        </div>
        <Hand size={40} color={PAPER.blue} at={y73} style={{ position: "absolute", top: 1300, left: 140, right: 80 }}>
          3/1973: châu Âu thả nổi → Bretton Woods coi như chấm dứt
        </Hand>
        <div style={{ opacity: dim }}>
          <Splatter at={close} color={PAPER.red} cx={540} cy={820} seed={3} />
          <Stamp at={close} size={92} rotate={-6} style={{ left: 150, top: 740, width: 780 }}>
            ĐÓNG CỬA
          </Stamp>
        </div>
      </AbsoluteFill>
      <Source>Fed History; Office of the Historian; Chatham House 14/09/2021 · Ảnh (PD): Nixon, Connally (NARA)</Source>
      <WordCaption />
      <Sfx name="cop.wav" at={close + 4} />
      <Sfx name="buoc-1.wav" at={close + 6} volume={0.5} />
      <Sfx name="buoc-2.wav" at={freeze - 4} volume={0.5} />
      <Sfx name="buoc-3.wav" at={tax - 4} volume={0.5} />
      <Sfx name="lat-the.wav" at={quote - 6} volume={0.45} />
      <Sfx name="da-quang.wav" at={prob} volume={0.4} />
      <Sfx name="but-chi.wav" at={y73} duration={14} volume={0.25} />
    </Page>
  );
};

const Saudi: React.FC = () => {
  const frame = useCurrentFrame();
  const cue = useCue();
  const x4 = cue("gấp bốn", 120);
  const simon = cue("william", 170);
  const khan = cue("thành cát", 260);
  const nut = cue("một tuần", 320);
  const oil = cue("mua dầu", 440);
  const aid = cue("viện trợ", 470);
  const bond = cue("dồn tiền", 540);
  const secret = cue("tuyệt mật", 610);
  const y16 = cue("2016", 680);
  const joke = cue("nói vui", 740);
  const opec = cue("opec", 880);
  const sDim = interpolate(frame, [y16 - 6, y16 + 6], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const loop = (at: number) => useProgress(at - 6, 16);
  return (
    <Page n={10}>
      <Head kicker="7/1974 · Jeddah, Ả Rập Xê Út" size={86}>
        Thương vụ
        <br />
        <Hi at={20}>giữa sa mạc</Hi>
      </Head>
      <Photo src={anh("simon")} at={simon - 4} width={200} height={240} focus="50% 20%" rotate={-3} caption="William Simon" style={{ left: 100, top: 440 }} />
      <div style={{ position: "absolute", top: 450, left: 340, right: 60, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 12 }}>
        <Chip at={x4} kind="con">
          cấm vận dầu: giá dầu ×4
        </Chip>
        <Chip at={simon}>Bộ trưởng Tài chính Mỹ, cựu trùm trái phiếu</Chip>
        <Chip at={khan} kind="info">
          tự ví mình với Thành Cát Tư Hãn
        </Chip>
        <Chip at={nut} kind="con">
          1 tuần trước: gọi vua Iran “gã dở hơi”
        </Chip>
      </div>
      <div style={{ position: "absolute", top: 760, left: 90, width: 900 }}>
        <Sheet at={oil - 8} rotate={-0.6} style={{ padding: "26px 26px 18px" }}>
          <svg width={848} height={330} viewBox="0 0 848 330" style={{ overflow: "visible" }}>
            <text x={130} y={170} textAnchor="middle" fontFamily={PAPER.serif} fontWeight={900} fontSize={64} fill={DOLLAR}>
              Mỹ
            </text>
            <text x={710} y={170} textAnchor="middle" fontFamily={PAPER.serif} fontWeight={900} fontSize={54} fill={GOLD}>
              Ả Rập
            </text>
            <Arrow d="M230 70 C 360 20, 490 20, 610 70" progress={loop(oil)} head={[590, 52, 612, 72, 588, 82]} color={PAPER.ink} />
            <text x={420} y={36} textAnchor="middle" fontFamily={PAPER.hand} fontSize={34} fill={PAPER.ink} opacity={loop(oil)}>
              mua dầu bằng đô la
            </text>
            <Arrow d="M230 140 L 610 140" progress={loop(aid)} head={[592, 126, 612, 140, 592, 154]} color={PAPER.blue} />
            <text x={420} y={126} textAnchor="middle" fontFamily={PAPER.hand} fontSize={32} fill={PAPER.blue} opacity={loop(aid)}>
              viện trợ, khí tài quân sự
            </text>
            <Arrow d="M610 230 C 490 300, 360 300, 230 230" progress={loop(bond)} head={[250, 214, 228, 232, 252, 246]} color={DOLLAR} />
            <text x={420} y={320} textAnchor="middle" fontFamily={PAPER.hand} fontSize={34} fill={DOLLAR} opacity={loop(bond)}>
              tiền dầu → trái phiếu chính phủ Mỹ
            </text>
            <g transform="translate(395 160)" opacity={loop(oil)}>
              <Barrel size={70} />
            </g>
          </svg>
        </Sheet>
      </div>
      <div style={{ opacity: sDim }}>
        <Stamp at={secret} size={50} rotate={-10} style={{ left: 770, top: 680 }}>
          TUYỆT MẬT
        </Stamp>
      </div>
      <Hand size={34} color={PAPER.red} at={y16} style={{ position: "absolute", top: 1172, left: 350 }}>
        Bí mật lộ năm 2016 (Bloomberg)
      </Hand>
      <Photo src={anh("faisal")} at={secret - 6} width={200} height={230} focus="50% 20%" rotate={3} caption="Vua Faisal" style={{ left: 90, top: 1160 }} />
      <div style={{ position: "absolute", top: 1240, left: 330, width: 660 }}>
        <Sheet at={joke - 4} rotate={1.2} color={PAPER.sticky} tape={false} style={{ padding: "18px 28px" }}>
          <Hand size={36} color={PAPER.ink}>
            Mỹ bán sự an toàn → Ả Rập trả bằng đô la → gửi lại Mỹ giữ hộ
          </Hand>
          <Hand size={30} color={PAPER.inkSoft} at={opec}>
            Dầu OPEC đến nay vẫn thường niêm yết bằng đô la
          </Hand>
        </Sheet>
      </div>
      <Source>Bloomberg 30/05/2016; Wikipedia "Petrocurrency" · Ảnh (PD): Simon (chân dung của Kinstler), Vua Faisal</Source>
      <WordCaption />
      {[x4, simon, khan, nut].map((a) => (
        <Sfx key={a} name="lat-the.wav" at={a - 2} volume={0.3} />
      ))}
      <Sfx name="but-chi.wav" at={oil - 6} duration={16} volume={0.25} />
      <Sfx name="but-chi.wav" at={aid - 6} duration={16} volume={0.25} />
      <Sfx name="but-chi.wav" at={bond - 6} duration={16} volume={0.25} />
      <Sfx name="cop.wav" at={secret + 4} volume={0.8} />
      <Sfx name="lat-the.wav" at={joke - 4} volume={0.45} />
    </Page>
  );
};

const VuKhi: React.FC = () => {
  const cue = useCue();
  const gate = cue("qua cửa", 120);
  const y14 = cue("2014", 200);
  const hat = cue("hat-trick", 330);
  const fine = cue("9", 360);
  const y22 = cue("2022", 470);
  const frz = cue("300", 560);
  const y00 = cue("2000", 680);
  const y03 = cue("ba năm", 780);
  const gt = cue("giả thuyết", 860);
  const you = cue("bạn tự", 940);
  const shake = useImpact(fine, 10);
  return (
    <Page n={11}>
      <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px)` }}>
        <Head kicker="Qua cửa nhà ai, theo luật nhà nấy" size={92}>
          Đô la thành
          <br />
          <Hi at={20}>vũ khí</Hi>
        </Head>
        <Hand size={38} color={PAPER.inkSoft} at={gate} style={{ position: "absolute", top: 450, left: 140, right: 80 }}>
          Thanh toán đô la thường phải đi qua hệ thống tài chính Mỹ
        </Hand>
        <div style={{ position: "absolute", top: 540, left: 100, right: 70, display: "flex", flexDirection: "column", gap: 18 }}>
          <Reason n="2014" at={y14}>
            <Hand size={36} color={PAPER.ink}>
              BNP Paribas (Pháp) nhận tội: giao dịch đô la cho Sudan, Iran, Cuba
            </Hand>
            <Hand size={34} color={PAPER.red} at={hat}>
              “cú hat-trick vi phạm” · phạt <b>≈ 9 tỷ USD</b>
            </Hand>
          </Reason>
          <Reason n="2022" at={y22}>
            <Hand size={36} color={PAPER.ink}>
              Mỹ cấm giao dịch với ngân hàng trung ương Nga
            </Hand>
            <Hand size={34} color={PAPER.red} at={frz}>
              ≈ 300 tỷ USD dự trữ bị đóng băng (phần lớn ở châu Âu)
            </Hand>
          </Reason>
          <Reason n="2000" at={y00} color={PAPER.blue}>
            <Hand size={36} color={PAPER.ink}>
              Iraq nhận tiền bán dầu bằng euro (LHQ cho phép)
            </Hand>
            <Hand size={34} color={PAPER.inkSoft} at={y03}>
              2003: Mỹ tấn công Iraq, lý do chính thức: vũ khí hủy diệt hàng loạt
            </Hand>
          </Reason>
        </div>
        <div style={{ position: "absolute", top: 1260, left: 170, width: 740, opacity: useProgress(gt - 4, 10) }}>
          <Sheet at={gt - 4} rotate={-1.5} color={PAPER.sticky} tape={false} style={{ padding: "14px 26px", textAlign: "center" }}>
            <Hand size={36} color={PAPER.ink}>
              “Vì đồng euro”: giả thuyết, chưa có bằng chứng · <Hi at={you}>bạn tự kết luận</Hi>
            </Hand>
          </Sheet>
        </div>
        <Stamp at={fine} size={56} rotate={-8} style={{ left: 600, top: 1120 }}>
          PHẠT
        </Stamp>
      </AbsoluteFill>
      <Source>Nguồn: Bộ Tư pháp Mỹ 30/06/2014; Bộ Tài chính Mỹ 28/02/2022; Wikipedia "Confiscation of Russian central bank funds"; RFE/RL 03/11/2000</Source>
      <WordCaption />
      <Sfx name="lat-the.wav" at={y14 - 4} volume={0.45} />
      <Sfx name="cop.wav" at={fine + 4} volume={0.7} />
      <Sfx name="lat-the.wav" at={y22 - 4} volume={0.45} />
      <Sfx name="lat-the.wav" at={y00 - 4} volume={0.45} />
      <Sfx name="lat-the.wav" at={gt - 4} volume={0.45} />
      <Sfx name="da-quang.wav" at={you} volume={0.4} />
    </Page>
  );
};

const HomNay: React.FC = () => {
  const cue = useCue();
  const fx = cue("89,2", 110);
  const res = cue("56,7", 250);
  const x3 = cue("ba lần", 330);
  return (
    <Page n={12}>
      <Head kicker="Đô la hôm nay" size={100}>
        Vẫn <Hi at={20}>đứng đầu</Hi>
      </Head>
      <div style={{ position: "absolute", top: 480, left: 80, width: 920 }}>
        <Sheet at={fx - 10} rotate={-0.8} style={{ padding: "34px 30px 20px" }}>
          <Hand size={34} color={PAPER.inkSoft}>
            Có mặt trong giao dịch ngoại hối (4/2025, 9,6 nghìn tỷ USD/ngày)
          </Hand>
          <HBars
            max={100}
            rows={[
              { name: "Đô la Mỹ", v: 89.2, label: "89,2%", color: DOLLAR, at: fx },
              { name: "Euro", v: 28.9, label: "28,9%", color: PAPER.blue, at: fx + 20 },
            ]}
          />
        </Sheet>
      </div>
      <div style={{ position: "absolute", top: 850, left: 80, width: 920 }}>
        <Sheet at={res - 10} rotate={0.8} style={{ padding: "34px 30px 20px" }}>
          <Hand size={34} color={PAPER.inkSoft}>
            Dự trữ ngoại hối của các ngân hàng trung ương (quý 2/2026)
          </Hand>
          <HBars
            max={100}
            rows={[
              { name: "Đô la Mỹ", v: 56.7, label: "56,7%", color: DOLLAR, at: res },
              { name: "Euro", v: 20.6, label: "20,6%", color: PAPER.blue, at: res + 20 },
            ]}
          />
        </Sheet>
      </div>
      <Hand size={50} color={PAPER.ink} at={x3} style={{ position: "absolute", top: 1230, left: 140 }}>
        <Hi at={x3 + 4}>gần 3 lần euro</Hi>
      </Hand>
      <Source>Nguồn: BIS Triennial Survey 2025 (tổng hai phía là 200%); IMF COFER quý 2/2026 (Data Brief 30/09/2026)</Source>
      <WordCaption />
      <Sfx name="ke-thuoc.wav" at={fx} duration={14} volume={0.3} />
      <Sfx name="ke-thuoc.wav" at={fx + 20} duration={14} volume={0.3} />
      <Sfx name="ke-thuoc.wav" at={res} duration={14} volume={0.3} />
      <Sfx name="ke-thuoc.wav" at={res + 20} duration={14} volume={0.3} />
      <Sfx name="da-quang.wav" at={x3 + 4} volume={0.4} />
    </Page>
  );
};

const SucMua: React.FC = () => {
  const cue = useCue();
  const y13 = cue("1913", 60);
  const n34 = cue("34", 110);
  const xu = cue("12", 190);
  const gold = cue("còn vàng", 230);
  const g35 = cue("35", 250);
  const g3780 = cue("3.780", 280);
  const peak = cue("5.405", 330);
  const X = (t: number) => 70 + ((t - 1971) / 56) * 740;
  const Y = (v: number) => 300 - (v / 5600) * 270;
  const pts: Pt[] = [
    { x: X(1971), y: Y(35), label: "35 (1971)", at: g35, color: GOLD, below: true },
    { x: X(2026.08), y: Y(5405), label: "5.405 (29/1/2026)", at: peak, color: PAPER.red },
    { x: X(2026.94), y: Y(3780), label: "3.780", at: peak + 16, color: GOLD, below: true },
  ];
  return (
    <Page n={13}>
      <Head kicker="Mặt trái" size={96}>
        Thống trị ≠
        <br />
        <Hi at={20}>giữ giá</Hi>
      </Head>
      <div style={{ position: "absolute", top: 470, left: 100, right: 80, display: "flex", flexDirection: "column", gap: 16 }}>
        <Reason n="1913" at={y13} color={PAPER.red}>
          <Hand size={38} color={PAPER.ink}>
            Món hàng 1 đô → nay cần <b style={{ color: PAPER.red }}>gần 34 đô</b>
          </Hand>
        </Reason>
        <Reason n="1971" at={xu - 10} color={PAPER.red}>
          <Hand size={38} color={PAPER.ink}>
            1 đô cất từ đó → nay chỉ mua được <b style={{ color: PAPER.red }}>≈ 12 xu</b>
          </Hand>
        </Reason>
      </div>
      <div style={{ position: "absolute", top: 830, left: 90, width: 900 }}>
        <Sheet at={gold - 6} rotate={0.6} style={{ padding: "30px 30px 20px" }}>
          <Hand size={32} color={PAPER.inkSoft}>
            Vàng, đô la một ounce (nối các mốc có nguồn)
          </Hand>
          <svg width={840} height={360} viewBox="0 0 840 360" style={{ overflow: "visible" }}>
            <InkPath d="M50 10 L 50 304 L 830 304" progress={useProgress(gold - 4, 10)} width={3} color={PAPER.inkSoft} />
            <Milestones pts={pts} />
            <g opacity={useProgress(g3780 + 6, 10)}>
              <text x={X(1998)} y={Y(2600)} textAnchor="middle" fontFamily={PAPER.serif} fontWeight={900} fontSize={60} fill={PAPER.red}>
                ×108
              </text>
            </g>
            <g opacity={useProgress(peak + 4, 10)}>
              <ellipse cx={X(2026.08)} cy={Y(5405)} rx={34} ry={30} fill="none" stroke={PAPER.red} strokeWidth={4} filter="url(#ink-line)" />
            </g>
          </svg>
        </Sheet>
      </div>
      <Source>Nguồn: BLS CPI-U (1913: 9,9; 1971: 40,5; 11/2026: 336,04), tự tính; Fortune 09/12/2026; GoldPrice.com (đỉnh đóng cửa 29/01/2026)</Source>
      <WordCaption />
      <Sfx name="lat-the.wav" at={y13 - 4} volume={0.45} />
      <Sfx name="lat-the.wav" at={xu - 14} volume={0.45} />
      <Sfx name="but-chi.wav" at={peak - 14} duration={30} volume={0.25} />
      <Sfx name="khoanh.wav" at={peak + 4} volume={0.5} />
      <Sfx name="da-quang.wav" at={n34} volume={0.3} />
    </Page>
  );
};

const KetTap1: React.FC = () => {
  const cue = useCue();
  const opts = [
    { k: "A", name: "Két vàng thời Bretton Woods", at: cue("két vàng", 330, 1), color: GOLD },
    { k: "B", name: "Dầu mỏ", at: cue("dầu mỏ", 370, 1), color: "#3B3A36" },
    { k: "C", name: "Hệ thống tài chính Mỹ", at: cue("hệ thống", 400, 1), color: DOLLAR },
    { k: "D", name: "Chưa có lựa chọn tốt hơn", at: cue("thế giới chưa", 440), color: PAPER.blue },
  ];
  const next = cue("tập sau", 200);
  const cmt = cue("bình luận", 500);
  return (
    <Page n={14}>
      <Head kicker="Đến lượt bạn" size={86}>
        Điều gì giữ đô la
        <br />
        <Hi at={cue("điều gì", 260)}>đứng đầu?</Hi>
      </Head>
      <Hand size={38} color={PAPER.red} at={next} style={{ position: "absolute", top: 450, left: 140, right: 80 }}>
        Ngôi vương có lung lay? → tập 2
      </Hand>
      <div style={{ position: "absolute", top: 540, left: 120, right: 120 }}>
        <Choices opts={opts} size={46} />
      </div>
      <Hand size={52} color={PAPER.ink} at={cmt} style={{ position: "absolute", top: 1250, left: 0, right: 0, textAlign: "center" }}>
        <Marker progress={useProgress(cmt + 4, 12)}>Bình luận A, B, C hay D</Marker> ↓
      </Hand>
      <Source at={cmt}>Nội dung chỉ để tìm hiểu, không phải khuyến nghị đầu tư · Giọng đọc AI</Source>
      <WordCaption />
      {opts.map((o, i) => (
        <Sfx key={o.k} name={`go-${i + 1}.wav`} dir="mxh/lam-phat" at={o.at - 3} volume={0.4} />
      ))}
      <Sfx name="ting.wav" at={cmt} volume={0.6} />
    </Page>
  );
};

const ORDER = ["hook", "thaler", "y1792", "greenback", "fed", "y1934", "bretton", "lohong", "nixon", "saudi", "vukhi", "homnay", "sucmua", "ket"];
const SCENES: Record<string, React.FC> = {
  hook: Hook,
  thaler: Thaler,
  y1792: Act1792,
  greenback: Greenback,
  fed: Fed,
  y1934: Gold1934,
  bretton: BrettonWoods,
  lohong: LoHong,
  nixon: Nixon,
  saudi: Saudi,
  vukhi: VuKhi,
  homnay: HomNay,
  sucmua: SucMua,
  ket: KetTap1,
};

export const DoLaMy1 = makeSeries("mxh/do-la-my-1", ORDER, SCENES, { ket: 75, bretton: 20, nixon: 20, saudi: 20, vukhi: 24, sucmua: 20 });
