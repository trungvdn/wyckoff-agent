import React from "react";
import { AbsoluteFill, interpolate, staticFile, useCurrentFrame } from "remotion";
import { PAPER } from "../../paper/look";
import { Hand, Marker, Sheet, Stamp, useImpact, usePop, useProgress } from "../../paper/kit";
import { Sfx, Splatter, WordCaption, useCue } from "../../paper/scene";
import { Big, Choices, Chip, HBars, Head, Hi, Milestones, Page, Photo, Reason, Source, makeSeries } from "./dola/kit";

/**
 * "Đồng euro, tập 2: khủng hoảng, vượt qua và euro số" (9:16, Sổ tay giấy, giọng Gemini Aoede, không nhạc nền, 9 trang):
 * câu đố mở đầu, domino nợ công, chiếc điều hòa chung, Draghi, Síp và Hy Lạp 2015, lãi suất âm, vay chung và Hy Lạp
 * lội ngược dòng, hôm nay và euro số, câu hỏi. Lời đọc `scripts/mxh/dong-euro-2/sceneN.txt`, nguồn từng số ở
 * `scripts/mxh/dong-euro-1/nghien-cuu.md`, giọng và ảnh (nguồn ở `anh/nguon-anh.json`) ở `public/mxh/dong-euro-2/`.
 *
 * `MXH-DongEuro2`: video đầy đủ. `MXH-DongEuro2-Mau`: từng trang không có giọng.
 */

const EURO = PAPER.blue;
const anh = (name: string) => staticFile(`mxh/dong-euro-2/anh/${name}.jpg`);
const LP = "mxh/lam-phat";

const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const cue = useCue();
  const peak = cue("1,60", 40);
  const bet = cue("bốn năm", 90);
  const c1 = cue("15,4", 180);
  const c2 = cue("đảo quốc", 230);
  const c3 = cue("bỏ phiếu", 290);
  const c4 = cue("rẻ hơn", 360);
  const what = cue("chuyện gì", 410);
  const shake = useImpact(what, 14);
  const dim = interpolate(frame, [what + 5, what + 14], [1, 0.12], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <Page n={1} crumpled>
      <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px)` }}>
        <AbsoluteFill style={{ opacity: dim }}>
          <Head kicker="Tập 2 · Đồng euro" size={92}>
            Từ đỉnh cao
            <br />
            đến <Hi at={bet}>bờ vực</Hi>
          </Head>
          <div style={{ position: "absolute", top: 470, left: 110, display: "flex", alignItems: "baseline", gap: 20, opacity: useProgress(peak, 10) }}>
            <Big size={110} color={PAPER.green}>
              1,60 $
            </Big>
            <Hand size={36} color={PAPER.inkSoft}>
              cho 1 euro · 7/2008
            </Hand>
          </div>
          <div style={{ position: "absolute", top: 650, left: 110, right: 70, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 16 }}>
            <Chip at={c1} kind="con">
              hẹn thâm hụt dưới 3% → thực tế 15,4%
            </Chip>
            <Chip at={c2} kind="con">
              tiền tiết kiệm → cổ phần
            </Chip>
            <Chip at={c3} kind="con">
              bỏ phiếu &quot;không&quot; → 7 ngày sau vẫn ký
            </Chip>
            <Chip at={c4} kind="pro">
              nước từng phải cứu nay vay rẻ hơn Pháp
            </Chip>
          </div>
        </AbsoluteFill>
        <Splatter at={what} color={PAPER.red} cx={540} cy={1250} />
        <Stamp at={what} size={96} rotate={-5} style={{ left: 170, top: 1170, width: 740, whiteSpace: "nowrap" }}>
          CHUYỆN GÌ?
        </Stamp>
      </AbsoluteFill>
      <Source>RTE/AFP; Eurostat; Wikipedia (Síp 2013, Hy Lạp 2015); Euronews 26/11/2026</Source>
      <WordCaption />
      <Sfx name="da-quang.wav" at={bet} volume={0.3} />
      {[c1, c2, c3, c4].map((a) => (
        <Sfx key={a} name="lat-the.wav" at={a - 2} volume={0.35} />
      ))}
      <Sfx name="cop.wav" at={what + 4} />
    </Page>
  );
};

const Domino: React.FC = () => {
  const frame = useCurrentFrame();
  const cue = useCue();
  const d127 = cue("12,7", 90);
  const d65 = cue("gấp đôi", 130);
  const d154 = cue("15,4", 180);
  const limit = cue("trong khi", 220);
  const diet = cue("ăn kiêng", 290);
  const gr = cue("110", 360);
  const ie = cue("85", 420);
  const pt = cue("78", 470);
  const es = cue("100", 520);
  const tiles = [
    { name: "Hy Lạp", v: "110", y: "5/2010", at: gr },
    { name: "Ireland", v: "85", y: "11/2010", at: ie },
    { name: "Bồ Đào Nha", v: "78", y: "5/2011", at: pt },
    { name: "Tây Ban Nha", v: "≤ 100", y: "2012", at: es },
  ];
  return (
    <Page n={2}>
      <Head kicker="Hóa đơn đầu tiên" size={96}>
        Hy Lạp: <Hi at={gr}>domino</Hi>
      </Head>
      <div style={{ position: "absolute", top: 400, left: 80, width: 920 }}>
        <Sheet at={d127 - 6} rotate={-0.8} style={{ padding: "24px 26px 8px" }}>
          <Hand size={30} color={PAPER.inkSoft}>
            Thâm hụt ngân sách Hy Lạp 2009, % GDP
          </Hand>
          <HBars
            max={16}
            width={420}
            row={70}
            labelW={290}
            font={34}
            rows={[
              { name: "Ngưỡng Maastricht", v: 3, label: "3%", color: PAPER.green, at: limit },
              { name: "Dự kiến trước", v: 6.5, label: "6,5%", color: PAPER.inkSoft, at: d65 },
              { name: "Công bố 10/2009", v: 12.7, label: "12,7%", color: PAPER.red, at: d127 },
              { name: "Eurostat sửa", v: 15.4, label: "15,4%", color: PAPER.red, at: d154 },
            ]}
          />
        </Sheet>
      </div>
      <div style={{ position: "absolute", top: 790, left: 170, width: 740 }}>
        <Sheet at={diet - 4} rotate={1.4} color={PAPER.sticky} tape={false} style={{ padding: "14px 24px", textAlign: "center" }}>
          <Hand size={38} color={PAPER.ink}>
            Hẹn ăn kiêng <b>3 bát</b> cơm… ăn hết <Marker progress={useProgress(diet + 30, 12)}>15 bát</Marker>
          </Hand>
        </Sheet>
      </div>
      <Hand size={30} color={PAPER.inkSoft} at={gr - 4} style={{ position: "absolute", top: 930, left: 120 }}>
        Gói cứu trợ, tỷ euro
      </Hand>
      <div style={{ position: "absolute", top: 1000, left: 90, right: 70, display: "flex", gap: 22 }}>
        {tiles.map((t, i) => {
          const p = usePop(t.at - 2, 12);
          const next = tiles[i + 1]?.at ?? es + 40;
          const fall = interpolate(frame, [next - 2, next + 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          return (
            <div
              key={t.name}
              style={{
                width: 200,
                height: 290,
                background: PAPER.sheet,
                border: `5px solid ${PAPER.ink}`,
                borderRadius: 16,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 4,
                opacity: Math.min(1, p * 2),
                transform: `scale(${p}) rotate(${fall * 16}deg)`,
                transformOrigin: "bottom right",
                boxShadow: "0 12px 18px -12px rgba(40,25,5,0.6)",
              }}
            >
              <Big size={62} color={PAPER.red}>
                {t.v}
              </Big>
              <Hand size={30} color={PAPER.ink} style={{ textAlign: "center", lineHeight: 1.05 }}>
                {t.name}
              </Hand>
              <Hand size={26} color={PAPER.inkSoft}>
                {t.y}
              </Hand>
            </div>
          );
        })}
      </div>
      <Source>IMF 02/05/2010; Eurostat; Wikipedia &quot;Eurozone crisis&quot; (Tây Ban Nha: hạn mức 100, dùng 41,3 tỷ)</Source>
      <WordCaption />
      {[limit, d65, d127, d154].map((a) => (
        <Sfx key={a} name="ke-thuoc.wav" at={a} duration={14} volume={0.28} />
      ))}
      <Sfx name="lat-the.wav" at={diet - 4} volume={0.45} />
      <Sfx name="da-quang.wav" at={diet + 30} volume={0.35} />
      {tiles.map((t) => (
        <Sfx key={t.name} name="bop.wav" dir={LP} at={t.at} volume={0.4} />
      ))}
    </Page>
  );
};

const DieuHoa: React.FC = () => {
  const frame = useCurrentFrame();
  const cue = useCue();
  const rate = cue("hạ lãi suất", 60);
  const fx = cue("mất giá", 110);
  const no = cue("không làm", 200);
  const ecb = cue("frankfurt", 250);
  const ac = cue("điều hòa", 320);
  const cold = cue("lạnh", 370);
  const hot = cue("nóng", 400);
  const remote = cue("điều khiển", 430);
  const gdp = cue("26", 560);
  const four = cue("bốn người", 640);
  const P = (a: number) => useProgress(a, 10);
  const breeze = (frame % 40) / 40;
  const person = (x: number, color: string, label: string, at: number) => (
    <g opacity={P(at)}>
      <circle cx={x} cy={150} r={22} fill="none" stroke={PAPER.ink} strokeWidth={5} filter="url(#ink-line)" />
      <path d={`M${x} 172 L ${x} 240 M${x - 30} 196 L ${x + 30} 196 M${x} 240 L ${x - 24} 290 M${x} 240 L ${x + 24} 290`} stroke={PAPER.ink} strokeWidth={5} strokeLinecap="round" filter="url(#ink-line)" />
      <text x={x} y={110} textAnchor="middle" fontFamily={PAPER.hand} fontSize={34} fill={color}>
        {label}
      </text>
    </g>
  );
  return (
    <Page n={3}>
      <Head kicker="Hạn chế cốt lõi" size={92}>
        Một <Hi at={ac}>chiếc điều hòa</Hi>
      </Head>
      <div style={{ position: "absolute", top: 400, left: 100, right: 70, display: "flex", flexDirection: "column", gap: 12, alignItems: "flex-start" }}>
        <Chip at={rate} kind="con" size={32}>
          không tự hạ lãi suất
        </Chip>
        <Chip at={fx} kind="con" size={32}>
          không để đồng tiền mất giá cho hàng rẻ đi
        </Chip>
        <Chip at={ecb} size={32}>
          lãi suất do ECB ở Frankfurt quyết cho cả khối
        </Chip>
      </div>
      <div style={{ position: "absolute", top: 650, left: 80, width: 920, opacity: P(no) }}>
        <Hand size={34} color={PAPER.red} style={{ textAlign: "center" }}>
          Hy Lạp dùng euro → không làm được cả hai
        </Hand>
      </div>
      <div style={{ position: "absolute", top: 720, left: 80, width: 920 }}>
        <Sheet at={ac - 4} rotate={-0.6} style={{ padding: "16px 20px 8px" }}>
          <svg width={880} height={330} viewBox="0 0 880 330" style={{ overflow: "visible" }}>
            <rect x={300} y={10} width={280} height={70} rx={14} fill={PAPER.sheet} stroke={PAPER.ink} strokeWidth={5} filter="url(#ink-line)" />
            <path d="M320 60 L 560 60" stroke={PAPER.ink} strokeWidth={3} strokeDasharray="10 8" />
            {[0, 1, 2].map((i) => (
              <path key={i} d={`M${360 + i * 80} ${90 + breeze * 30} q 10 12 0 24`} stroke={EURO} strokeWidth={4} fill="none" opacity={P(ac) * (1 - breeze)} />
            ))}
            {person(130, EURO, "lạnh quá!", cold)}
            {person(750, PAPER.red, "nóng quá!", hot)}
            <g opacity={P(remote)}>
              <rect x={410} y={200} width={60} height={100} rx={10} fill={PAPER.ink} />
              <circle cx={440} cy={228} r={10} fill={PAPER.red} />
              <text x={440} y={325} textAnchor="middle" fontFamily={PAPER.hand} fontSize={28} fill={PAPER.ink}>
                1 điều khiển
              </text>
            </g>
          </svg>
        </Sheet>
      </div>
      <div style={{ position: "absolute", top: 1130, left: 130, width: 820 }}>
        <Sheet at={gdp - 4} rotate={1.2} color={PAPER.sticky} tape={false} style={{ padding: "16px 26px", display: "flex", alignItems: "center", gap: 24 }}>
          <div>
            <Big size={56} color={PAPER.red}>
              GDP −26%
            </Big>
            <Hand size={30} color={PAPER.ink}>
              Hy Lạp 2008–2014 · thất nghiệp ≈ 25%
            </Hand>
          </div>
          <svg width={220} height={90} viewBox="0 0 220 90" style={{ opacity: P(four) }}>
            {[0, 1, 2, 3].map((i) => (
              <g key={i} fill={i === 3 ? PAPER.red : PAPER.inkSoft}>
                <circle cx={30 + i * 52} cy={22} r={14} />
                <rect x={14 + i * 52} y={40} width={32} height={44} rx={10} />
              </g>
            ))}
          </svg>
        </Sheet>
      </div>
      <Source>Nguồn: Wikipedia &quot;Greek government-debt crisis&quot; (GDP 242 → 179 tỷ euro, thất nghiệp gần 25%)</Source>
      <WordCaption />
      <Sfx name="lat-the.wav" at={rate - 2} volume={0.35} />
      <Sfx name="lat-the.wav" at={fx - 2} volume={0.35} />
      <Sfx name="lat-the.wav" at={ecb - 2} volume={0.35} />
      <Sfx name="lat-the.wav" at={ac - 4} volume={0.45} />
      <Sfx name="buoc-1.wav" at={cold} volume={0.4} />
      <Sfx name="buoc-2.wav" at={hot} volume={0.4} />
      <Sfx name="lat-the.wav" at={gdp - 4} volume={0.45} />
    </Page>
  );
};

const Draghi: React.FC = () => {
  const cue = useCue();
  const bet = cue("đặt cược", 40);
  const say = cue("trong phạm vi", 170);
  const any = cue("bất cứ điều gì", 230);
  const enough = cue("tin tôi", 300);
  const omt = cue("một tuần", 350);
  const never = cue("chưa từng", 450);
  const gun = cue("súng", 520);
  return (
    <Page n={4}>
      <Head kicker="26/7/2012 · London" size={92}>
        Một câu nói
        <br />
        <Hi at={enough}>cứu euro</Hi>
      </Head>
      <Hand size={34} color={PAPER.red} at={bet} style={{ position: "absolute", top: 450, left: 140, right: 80 }}>
        Thị trường đặt cược euro sẽ tan vỡ
      </Hand>
      <Photo src={anh("draghi")} at={say - 30} width={250} height={300} focus="50% 20%" rotate={-3} caption="Mario Draghi" style={{ left: 90, top: 540 }} />
      <div style={{ position: "absolute", top: 540, left: 380, width: 620 }}>
        <Sheet at={say - 4} rotate={1} style={{ padding: "26px 30px", borderRadius: 40 }}>
          <Hand size={40} color={PAPER.ink} style={{ lineHeight: 1.2 }}>
            &quot;Trong phạm vi nhiệm vụ, ECB sẵn sàng làm <Marker progress={useProgress(any, 12)}>bất cứ điều gì</Marker> để bảo vệ euro.
          </Hand>
          <Hand size={44} color={PAPER.red} at={enough} style={{ marginTop: 8 }}>
            Tin tôi đi, thế là đủ.&quot;
          </Hand>
        </Sheet>
      </div>
      <div style={{ position: "absolute", top: 940, left: 100, right: 70, display: "flex", flexDirection: "column", gap: 12, alignItems: "flex-start" }}>
        <Chip at={omt} size={34}>
          2/8/2012: chương trình mua trái phiếu OMT
        </Chip>
        <Hand size={38} color={PAPER.ink} at={gun - 12}>
          Có súng → <Marker progress={useProgress(gun + 20, 12)}>không cần bóp cò</Marker>
        </Hand>
      </div>
      <Stamp at={never} size={72} rotate={-6} style={{ left: 150, top: 1180, width: 780, whiteSpace: "nowrap" }}>
        CHƯA DÙNG LẦN NÀO
      </Stamp>
      <Source>ECB, phát biểu 26/07/2012; Wikipedia &quot;Outright Monetary Transactions&quot; · Ảnh: Quirinale</Source>
      <WordCaption />
      <Sfx name="lat-the.wav" at={say - 30} volume={0.4} />
      <Sfx name="lat-the.wav" at={say - 4} volume={0.45} />
      <Sfx name="da-quang.wav" at={any} volume={0.35} />
      <Sfx name="lat-the.wav" at={omt - 2} volume={0.35} />
      <Sfx name="cop.wav" at={never + 4} />
      <Sfx name="da-quang.wav" at={gun + 20} volume={0.35} />
    </Page>
  );
};

const SipHyLap: React.FC = () => {
  const frame = useCurrentFrame();
  const cue = useCue();
  const cy = cue("síp", 60);
  const pct = cue("47,5", 140);
  const wake = cue("tỉnh dậy", 230);
  const gr = cue("2015", 290);
  const vote = cue("61,31", 370);
  const seven = cue("bảy ngày", 440);
  const yes = cue("nói có", 520);
  const flip = interpolate(frame, [seven + 4, seven + 16], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <Page n={5}>
      <Head kicker="Khủng hoảng chưa rời đi" size={92}>
        Síp và <Hi at={gr}>Hy Lạp</Hi>
      </Head>
      <div style={{ position: "absolute", top: 400, left: 100, right: 70 }}>
        <Reason n="3/2013" at={cy} color={PAPER.red}>
          <Hand size={34} color={PAPER.ink}>
            Síp đóng cửa mọi ngân hàng · gói 10 tỷ euro
          </Hand>
          <Hand size={34} color={PAPER.red} at={pct}>
            47,5% tiền gửi trên 100.000 € (ngân hàng lớn nhất) → cổ phần
          </Hand>
        </Reason>
      </div>
      <div style={{ position: "absolute", top: 650, left: 170, width: 740 }}>
        <Sheet at={wake - 4} rotate={-1.2} color={PAPER.sticky} tape={false} style={{ padding: "14px 24px", textAlign: "center" }}>
          <Hand size={38} color={PAPER.ink}>
            Gửi tiết kiệm, tỉnh dậy thành <Marker progress={useProgress(wake + 20, 12)}>cổ đông bất đắc dĩ</Marker>
          </Hand>
        </Sheet>
      </div>
      <div style={{ position: "absolute", top: 820, left: 100, right: 70 }}>
        <Reason n="2015" at={gr} color={PAPER.red}>
          <Hand size={34} color={PAPER.ink}>
            Hy Lạp: ngân hàng đóng cửa cả tuần, rút tiền ATM bị giới hạn
          </Hand>
        </Reason>
      </div>
      <Photo src={anh("ballot")} at={vote - 6} width={300} height={270} fit="contain" focus="50% 50%" rotate={-2.5} caption="Lá phiếu 5/7/2015" style={{ left: 100, top: 1010 }} />
      <div style={{ position: "absolute", top: 1030, left: 450, width: 560, display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ opacity: useProgress(vote, 10) }}>
          <Big size={64} color={PAPER.red}>
            &quot;KHÔNG&quot; 61,31%
          </Big>
        </div>
        <div style={{ opacity: flip, transform: `translateY(${(1 - flip) * 20}px)` }}>
          <Hand size={34} color={PAPER.ink}>
            12/7/2015 · 7 ngày sau: đồng ý gói 3, tới 86 tỷ €
          </Hand>
        </div>
        <Hand size={40} color={PAPER.green} at={yes}>
          <Marker progress={useProgress(yes + 4, 12)}>…rồi vẫn phải nói &quot;CÓ&quot;</Marker>
        </Hand>
      </div>
      <Source>Wikipedia (Síp 2013; trưng cầu 2015; gói 3); Fortune/Reuters 05/07/2015 · Ảnh lá phiếu: Chính phủ Hy Lạp (PD)</Source>
      <WordCaption />
      <Sfx name="bop.wav" dir={LP} at={cy} volume={0.45} />
      <Sfx name="lat-the.wav" at={wake - 4} volume={0.45} />
      <Sfx name="da-quang.wav" at={wake + 20} volume={0.35} />
      <Sfx name="lat-the.wav" at={gr - 4} volume={0.4} />
      <Sfx name="lat-the.wav" at={vote - 6} volume={0.4} />
      <Sfx name="cop.wav" at={vote} volume={0.5} />
      <Sfx name="lat-the.wav" at={seven + 4} volume={0.4} />
      <Sfx name="da-quang.wav" at={yes + 4} volume={0.4} />
    </Page>
  );
};

const LaiAm: React.FC = () => {
  const cue = useCue();
  const m01 = cue("0,1", 90);
  const m05 = cue("0,5", 150);
  const fee = cue("gửi xe", 230);
  const inf = cue("10,6", 300);
  const par = cue("ngang giá", 370);
  const up = cue("quay ngoắt", 420);
  const four = cue("4", 450);
  // trục: x theo năm 2013–2024, y: 0% ở y=300, 1 điểm % = 52 px
  const X = (yr: number) => 40 + (yr - 2013) * 70;
  const Y = (r: number) => 300 - r * 52;
  const shade = useProgress(m01, 20);
  return (
    <Page n={6}>
      <Head kicker="Thời kỳ lạ" size={90}>
        Gửi tiền <Hi at={fee}>phải trả phí</Hi>
      </Head>
      <div style={{ position: "absolute", top: 450, left: 70, width: 940 }}>
        <Sheet at={m01 - 6} rotate={-0.6} style={{ padding: "22px 26px 10px" }}>
          <Hand size={30} color={PAPER.inkSoft}>
            Lãi suất tiền gửi của ECB, %
          </Hand>
          <svg width={880} height={420} viewBox="0 0 880 420" style={{ overflow: "visible" }}>
            <rect x={X(2014.45)} y={Y(0)} width={X(2022.57) - X(2014.45)} height={30} fill={PAPER.red} opacity={0.14 * shade} />
            <line x1={20} y1={Y(0)} x2={860} y2={Y(0)} stroke={PAPER.ink} strokeWidth={3} />
            <text x={20} y={Y(0) - 10} fontFamily={PAPER.hand} fontSize={26} fill={PAPER.inkSoft}>
              0%
            </text>
            <Milestones
              color={PAPER.red}
              pts={[
                { x: X(2014.45), y: Y(-0.1), label: "−0,1 · 2014", at: m01, below: true },
                { x: X(2019.7), y: Y(-0.5), label: "−0,5 · 2019", at: m05, below: true },
                { x: X(2022.57), y: Y(0), label: "0 · 7/2022", at: par - 10, color: PAPER.ink },
                { x: X(2023.72), y: Y(4), label: "4,0 · 9/2023", at: four, color: PAPER.green },
              ]}
            />
          </svg>
        </Sheet>
      </div>
      <div style={{ position: "absolute", top: 950, left: 100, right: 70, display: "flex", flexDirection: "column", gap: 12, alignItems: "flex-start" }}>
        <Chip at={fee} kind="con" size={32}>
          như gửi xe mà tiền gửi xe trừ thẳng vào tài khoản
        </Chip>
        <Chip at={inf} kind="con" size={32}>
          10/2022: lạm phát khu vực euro 10,6%
        </Chip>
        <Chip at={par} kind="con" size={32}>
          7/2022: 1 euro = 1 đô, lần đầu sau gần 20 năm
        </Chip>
        <Chip at={up} kind="pro" size={32}>
          ECB quay ngoắt: lên 4% (9/2023)
        </Chip>
      </div>
      <Source>ECB, bảng lãi suất chủ chốt; Eurostat 17/11/2022; Wikipedia &quot;Euro&quot;, CBS News (ngang giá 7/2022)</Source>
      <WordCaption />
      <Sfx name="but-chi.wav" at={m01 - 10} duration={14} volume={0.28} />
      <Sfx name="but-chi.wav" at={m05 - 10} duration={14} volume={0.28} />
      <Sfx name="lat-the.wav" at={fee - 2} volume={0.35} />
      <Sfx name="lat-the.wav" at={inf - 2} volume={0.35} />
      <Sfx name="lat-the.wav" at={par - 2} volume={0.35} />
      <Sfx name="but-chi.wav" at={four - 10} duration={14} volume={0.28} />
      <Sfx name="lat-the.wav" at={up - 2} volume={0.35} />
    </Page>
  );
};

const VuotQua: React.FC = () => {
  const cue = useCue();
  const ngeu = cue("750", 110);
  const gr = cue("học trò", 230);
  const twist = cue("lội ngược", 330);
  const g = cue("4,15", 390);
  const it = cue("4,37", 430);
  const fr = cue("4,73", 460);
  const debt = cue("140,8", 520);
  return (
    <Page n={7}>
      <Head kicker="Vượt qua" size={92}>
        Buộc chặt hơn
        <br />
        và <Hi at={twist}>lội ngược dòng</Hi>
      </Head>
      <div style={{ position: "absolute", top: 480, left: 100, right: 70, display: "flex", flexDirection: "column", gap: 14 }}>
        <Reason n="7/2020" at={ngeu} color={EURO}>
          <Hand size={34} color={PAPER.ink}>
            EU vay chung 750 tỷ euro, quy mô chưa từng có · trả tới 2058
          </Hand>
        </Reason>
        <Reason n="8/2018" at={gr} color={PAPER.green}>
          <Hand size={34} color={PAPER.ink}>
            Hy Lạp thoát chương trình cứu trợ, nay trả nợ trước hạn
          </Hand>
        </Reason>
      </div>
      <div style={{ position: "absolute", top: 860, left: 80, width: 920 }}>
        <Sheet at={twist - 4} rotate={-0.8} style={{ padding: "22px 26px 8px" }}>
          <Hand size={30} color={PAPER.inkSoft}>
            Lãi suất vay 10 năm, 25/11/2026
          </Hand>
          <HBars
            max={5}
            width={420}
            row={76}
            labelW={230}
            font={36}
            rows={[
              { name: "Hy Lạp", v: 4.15, label: "4,15%", color: PAPER.green, at: g },
              { name: "Ý", v: 4.37, label: "4,37%", color: PAPER.inkSoft, at: it },
              { name: "Pháp", v: 4.73, label: "4,73%", color: PAPER.inkSoft, at: fr },
            ]}
          />
        </Sheet>
      </div>
      <Hand size={36} color={PAPER.red} at={debt} style={{ position: "absolute", top: 1240, left: 140, right: 80 }}>
        Dù vậy: nợ công Hy Lạp vẫn 140,8% GDP (quý 2/2026)
      </Hand>
      <Source>Wikipedia &quot;Next Generation EU&quot;, &quot;Third Economic Adjustment Programme for Greece&quot;; Euronews 26/11/2026</Source>
      <WordCaption />
      <Sfx name="buoc-1.wav" at={ngeu - 4} volume={0.5} />
      <Sfx name="buoc-2.wav" at={gr - 4} volume={0.5} />
      <Sfx name="lat-the.wav" at={twist - 4} volume={0.45} />
      {[g, it, fr].map((a) => (
        <Sfx key={a} name="ke-thuoc.wav" at={a} duration={14} volume={0.28} />
      ))}
      <Sfx name="lat-the.wav" at={debt - 2} volume={0.3} />
    </Page>
  );
};

const HomNay: React.FC = () => {
  const frame = useCurrentFrame();
  const cue = useCue();
  const m21 = cue("21", 40);
  const res = cue("20,6", 130);
  const fx = cue("28,9", 180);
  const vnd = cue("27.500", 290);
  const next = cue("bước tiếp", 330);
  const deal = cue("thỏa thuận", 420);
  const pilot = cue("2027", 480);
  const y29 = cue("2029", 530);
  const cap = cue("3.000", 640);
  const mine = cue("theo tôi", 690);
  const stage1 = interpolate(frame, [next - 6, next + 6], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <Page n={8}>
      <Head kicker="Hôm nay và tương lai" size={92}>
        <Hi at={next + 10}>Euro số</Hi> sắp tới
      </Head>
      <AbsoluteFill style={{ opacity: stage1 }}>
        <div style={{ position: "absolute", top: 430, left: 100, right: 70, display: "flex", flexDirection: "column", gap: 16, alignItems: "flex-start" }}>
          <Chip at={m21}>21 nước, mới nhất Bulgaria (1/2026)</Chip>
          <Chip at={res} kind="pro">
            20,6% dự trữ ngoại hối thế giới (quý 2/2026)
          </Chip>
          <Chip at={fx} kind="pro">
            28,9% giao dịch ngoại hối, chỉ sau đô la
          </Chip>
        </div>
        <Photo src={anh("euronotes")} at={m21 - 4} width={460} height={260} focus="50% 50%" rotate={-2} style={{ left: 120, top: 830 }} />
        <div style={{ position: "absolute", top: 860, left: 630, width: 380 }}>
          <Sheet at={vnd - 4} rotate={2} color={PAPER.sticky} tape={false} style={{ padding: "18px 20px", textAlign: "center" }}>
            <Big size={60}>≈ 27.500 đ</Big>
            <Hand size={28} color={PAPER.ink}>
              1 euro · Vietcombank mua tiền mặt 10/12/2026
            </Hand>
          </Sheet>
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{ opacity: 1 - stage1 }}>
        <div style={{ position: "absolute", top: 430, left: 100, right: 70, display: "flex", flexDirection: "column", gap: 14 }}>
          <Reason n="10/12/26" at={deal} color={EURO}>
            <Hand size={34} color={PAPER.ink}>
              Hội đồng và Nghị viện châu Âu: thỏa thuận chính trị
            </Hand>
          </Reason>
          <Reason n="2027" at={pilot} color={EURO}>
            <Hand size={34} color={PAPER.ink}>
              thử nghiệm từ nửa cuối năm
            </Hand>
          </Reason>
          <Reason n="2029" at={y29} color={PAPER.green}>
            <Hand size={34} color={PAPER.ink}>
              sớm nhất người dân trả tiền bằng euro số · dịch vụ cơ bản miễn phí · giữ tối đa ≈ 3.000 € (<span style={{ opacity: useProgress(cap, 8) }}>Lagarde, chưa chốt</span>)
            </Hand>
          </Reason>
        </div>
        <div style={{ position: "absolute", top: 1110, left: 130, width: 820 }}>
          <Sheet at={mine - 4} rotate={-1} color={PAPER.sticky} tape={false} style={{ padding: "16px 26px" }}>
            <Hand size={26} color={PAPER.red}>
              Quan điểm cá nhân, không phải khuyến nghị
            </Hand>
            <Hand size={38} color={PAPER.ink}>
              Chung một đồng tiền, nhưng <Marker progress={useProgress(mine + 60, 12)}>chưa chung một ngân sách</Marker>
            </Hand>
          </Sheet>
        </div>
      </AbsoluteFill>
      <Source>EC 28/01/2026; IMF COFER; BIS 2025; VietnamBiz 10/12/2026; ITdaily 10/12/2026 · Ảnh: PawełMM (CC BY-SA 3.0)</Source>
      <WordCaption />
      {[m21, res, fx].map((a) => (
        <Sfx key={a} name="lat-the.wav" at={a - 2} volume={0.3} />
      ))}
      <Sfx name="lat-the.wav" at={vnd - 4} volume={0.45} />
      <Sfx name="lat-trang.wav" at={next - 6} volume={0.4} />
      <Sfx name="buoc-1.wav" at={deal - 4} volume={0.5} />
      <Sfx name="buoc-2.wav" at={pilot - 4} volume={0.5} />
      <Sfx name="buoc-3.wav" at={y29 - 4} volume={0.5} />
      <Sfx name="lat-the.wav" at={mine - 4} volume={0.45} />
      <Sfx name="da-quang.wav" at={mine + 60} volume={0.35} />
    </Page>
  );
};

const Ket: React.FC = () => {
  const cue = useCue();
  const q = cue("điều gì", 200);
  const opts = [
    { k: "A", name: "Câu nói của Draghi", at: cue("câu nói", 260, 1), color: EURO },
    { k: "B", name: "Lợi ích buôn bán chung", at: cue("lợi ích", 310), color: PAPER.green },
    { k: "C", name: "Ý chí chính trị châu Âu", at: cue("ý chí", 360), color: "#C99A1E" },
    { k: "D", name: "Rời đi còn đắt hơn ở lại", at: cue("hay rời", 410), color: PAPER.red },
  ];
  const cmt = cue("bình luận", 480);
  return (
    <Page n={9}>
      <Head kicker="Tập 2 · Đồng euro" size={84}>
        Điều gì giữ euro
        <br />
        <Hi at={q}>đứng vững?</Hi>
      </Head>
      <div style={{ position: "absolute", top: 520, left: 120, right: 120 }}>
        <Choices opts={opts} size={46} />
      </div>
      <Hand size={52} color={PAPER.ink} at={cmt} style={{ position: "absolute", top: 1220, left: 0, right: 0, textAlign: "center" }}>
        <Marker progress={useProgress(cmt + 4, 12)}>Bình luận A, B, C hay D</Marker> ↓
      </Hand>
      <Source at={cmt}>Quan điểm cá nhân, không phải khuyến nghị đầu tư · Giọng đọc AI</Source>
      <WordCaption />
      {opts.map((o, i) => (
        <Sfx key={o.k} name={`go-${i + 1}.wav`} dir={LP} at={o.at - 3} volume={0.4} />
      ))}
      <Sfx name="ting.wav" at={cmt} volume={0.6} />
    </Page>
  );
};

const ORDER = ["hook", "domino", "dieuhoa", "draghi", "siphylap", "laiam", "vuotqua", "homnay", "ket"];
const SCENES: Record<string, React.FC> = {
  hook: Hook,
  domino: Domino,
  dieuhoa: DieuHoa,
  draghi: Draghi,
  siphylap: SipHyLap,
  laiam: LaiAm,
  vuotqua: VuotQua,
  homnay: HomNay,
  ket: Ket,
};

export const DongEuro2 = makeSeries("mxh/dong-euro-2", ORDER, SCENES, { ket: 75, homnay: 20, siphylap: 20 });
