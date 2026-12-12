import React from "react";
import { AbsoluteFill, Img, interpolate, useCurrentFrame } from "remotion";
import { PAPER } from "../../paper/look";
import { Hand, Marker, Sheet, Stamp, useImpact, usePop, useProgress } from "../../paper/kit";
import { Sfx, Splatter, WordCaption, useCue } from "../../paper/scene";
import { Big, Choices, Chip, DOLLAR, GOLD, HBars, Head, Hi, Page, Photo, Reason, Source, anh, anh2, makeSeries, useCount, vn } from "./dola/kit";

/**
 * "Lịch sử đồng Đô la Mỹ, tập 2: ngôi vương bị thách thức" (9:16, Sổ tay giấy, giọng Gemini Aoede, không nhạc nền, 9 trang):
 * nhắc lại tập 1, euro, nhân dân tệ, SDR và BRICS, vàng, stablecoin, triển vọng, câu hỏi. Lời đọc `scripts/mxh/do-la-my-2/sceneN.txt`, nguồn
 * từng số ở `scripts/mxh/do-la-my-1/nghien-cuu.md` (mục 12), giọng ở `public/mxh/do-la-my-2/`.
 *
 * `MXH-DoLaMy2`: video đầy đủ. `MXH-DoLaMy2-Mau`: từng trang không có giọng.
 */

const CNY = PAPER.red;

const Row: React.FC<{ n: string; at: number; img: string; focus?: string; color?: string; children: React.ReactNode }> = ({ n, at, img, focus = "50% 30%", color = DOLLAR, children }) => (
  <Reason n={n} at={at} color={color}>
    <div style={{ display: "flex", gap: 20, alignItems: "center" }}>
      <Img src={img} style={{ width: 140, height: 100, objectFit: "cover", objectPosition: focus, flexShrink: 0 }} />
      <Hand size={36} color={PAPER.ink}>
        {children}
      </Hand>
    </div>
  </Reason>
);

/** Trang 1: nhắc lại tập 1 bằng 4 mốc (số và nguồn như tập 1), dẫn sang câu hỏi của tập 2. */
const Tap1: React.FC = () => {
  const cue = useCue();
  const y1792 = cue("thaler", 40);
  const y44 = cue("1944", 130);
  const y71 = cue("1971", 260);
  const y74 = cue("ba năm sau", 310);
  const half = cue("đứng vững", 400);
  const q = cue("liệu", 450);
  return (
    <Page n={1} crumpled>
      <Head kicker="Tập 2 · Nhắc lại tập 1" size={96}>
        Đường lên
        <br />
        <Hi at={half - 20}>ngôi vua</Hi> của đô la
      </Head>
      <div style={{ position: "absolute", top: 470, left: 80, right: 70, display: "flex", flexDirection: "column", gap: 18 }}>
        <Row n="1792" at={y1792} img={anh("thaler")} focus="50% 50%">
          Từ đồng xu bạc thaler thành tiền chính thức của Mỹ
        </Row>
        <Row n="1944" at={y44} img={anh("bretton")} focus="50% 40%">
          Bretton Woods: đô la neo vàng, 35 đô một ounce
        </Row>
        <Row n="1971" at={y71} img={anh("nixon")} color={PAPER.red}>
          Nixon đóng cửa sổ vàng
        </Row>
        <Row n="1974" at={y74} img={anh("faisal")} focus="50% 20%">
          Thương vụ dầu mỏ với Ả Rập Xê Út
        </Row>
      </div>
      <div style={{ position: "absolute", top: 1110, left: 170, width: 740 }}>
        <Sheet at={half - 4} rotate={-1.2} color={PAPER.sticky} tape={false} style={{ padding: "22px 30px", textAlign: "center" }}>
          <Hand size={46} color={PAPER.ink}>
            Hơn nửa thế kỷ <Hi at={half + 6}>đứng vững</Hi>
          </Hand>
        </Sheet>
      </div>
      <Hand size={54} color={PAPER.red} at={q} style={{ position: "absolute", top: 1300, left: 80, right: 80, textAlign: "center" }}>
        Có đồng tiền nào đang đe dọa?
      </Hand>
      <Source>Tóm tắt tập 1 (nguồn chi tiết ở tập 1) · Ảnh: đồng thaler Berlin-George (CC BY-SA 4.0); Bretton Woods, Nixon, vua Faisal (PD)</Source>
      <WordCaption />
      {[y1792, y44, y71, y74].map((a) => (
        <Sfx key={a} name="lat-the.wav" at={a - 4} volume={0.45} />
      ))}
      <Sfx name="da-quang.wav" at={half + 6} volume={0.35} />
      <Sfx name="but-chi.wav" at={q} duration={20} volume={0.4} />
    </Page>
  );
};

const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const cue = useCue();
  const y99 = cue("71", 60);
  const now = cue("56,7", 150);
  const split = cue("chia", 260);
  const eur = cue("euro", 330, 1);
  const jpy = cue("yên", 370);
  const cny = cue("nhân", 410);
  const oth = cue("các đồng", 460);
  const q = cue("ai đang", 520);
  const v = useCount(71, 56.7, now - 10, now + 14);
  const shake = useImpact(q, 14);
  const dim = interpolate(frame, [q + 5, q + 14], [1, 0.3], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <Page n={2}>
      <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px)` }}>
        <AbsoluteFill style={{ opacity: dim }}>
          <Head kicker="Từ 1999 đến nay" size={90}>
            Ngôi vương
            <br />
            <Hi at={split - 30}>mất lãnh thổ</Hi>
          </Head>
          <div style={{ position: "absolute", top: 480, left: 110, width: 860 }}>
            <Sheet at={y99 - 6} rotate={-1.2} style={{ padding: "30px 36px 24px" }}>
              <Hand size={34} color={PAPER.inkSoft}>
                Tỷ trọng đô la trong dự trữ ngoại hối thế giới
              </Hand>
              <div style={{ display: "flex", alignItems: "baseline", gap: 34, marginTop: 8 }}>
                <div>
                  <Big size={90} color={DOLLAR}>
                    71%
                  </Big>
                  <Hand size={32} color={PAPER.inkSoft}>
                    năm 1999
                  </Hand>
                </div>
                <Big size={70} color={PAPER.inkSoft} style={{ opacity: useProgress(now - 10, 8) }}>
                  →
                </Big>
                <div style={{ opacity: useProgress(now - 10, 8) }}>
                  <Big size={90} color={PAPER.red}>
                    {vn(v, 1)}%
                  </Big>
                  <Hand size={32} color={PAPER.inkSoft}>
                    quý 2/2026
                  </Hand>
                </div>
              </div>
            </Sheet>
          </div>
          <div style={{ position: "absolute", top: 860, left: 80, width: 920 }}>
            <Sheet at={split - 4} rotate={0.8} color={PAPER.sticky} tape={false} style={{ padding: "26px 26px 14px" }}>
              <Hand size={36} color={PAPER.ink}>
                Phần còn lại chia cho nhiều nơi:
              </Hand>
              <HBars
                max={25}
                width={440}
                row={74}
                labelW={250}
                font={36}
                rows={[
                  { name: "Euro", v: 20.6, label: "20,6%", color: PAPER.blue, at: eur },
                  { name: "Yên Nhật", v: 4.96, label: "≈ 5%", color: PAPER.inkSoft, at: jpy },
                  { name: "Nhân dân tệ", v: 2.11, label: "≈ 2%", color: CNY, at: cny },
                  { name: "Các đồng khác", v: 6.2, label: "> 6%", color: PAPER.inkSoft, at: oth },
                ]}
              />
            </Sheet>
          </div>
        </AbsoluteFill>
        <Splatter at={q} color={PAPER.red} cx={540} cy={1390} />
        <Stamp at={q} size={84} rotate={-5} style={{ left: 120, top: 1300, width: 840, whiteSpace: "nowrap" }}>
          AI ĐE DỌA?
        </Stamp>
      </AbsoluteFill>
      <Source>Nguồn: IMF COFER (quý 2/2026, Data Brief 30/09/2026); Atlantic Council (1999: 71%)</Source>
      <WordCaption />
      <Sfx name="lat-the.wav" at={y99 - 6} volume={0.5} />
      <Sfx name="da-quang.wav" at={now + 10} volume={0.35} />
      <Sfx name="lat-the.wav" at={split - 4} volume={0.45} />
      {[eur, jpy, cny, oth].map((a) => (
        <Sfx key={a} name="ke-thuoc.wav" at={a} duration={14} volume={0.28} />
      ))}
      <Sfx name="cop.wav" at={q + 4} />
    </Page>
  );
};

const Euro: React.FC = () => {
  const cue = useCue();
  const fifth = cue("một phần năm", 80);
  const fx = cue("28,9", 130);
  const debt = cue("nợ quốc tế", 190);
  const dig = cue("kỹ thuật số", 260);
  const ecb = cue("ecb", 330);
  const ac = cue("atlantic", 420);
  const lim = cue("giới hạn", 480);
  return (
    <Page n={3}>
      <Head kicker="Ứng viên 1" color={PAPER.blue} size={96}>
        Euro: <Hi at={20}>đối thủ lớn nhất</Hi>
      </Head>
      <div style={{ position: "absolute", top: 440, left: 110, right: 70, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 16 }}>
        <Chip at={fifth} kind="pro">
          ≈ 1/5 dự trữ thế giới
        </Chip>
        <Chip at={fx} kind="pro">
          có mặt ở 28,9% giao dịch ngoại hối
        </Chip>
        <Chip at={debt} kind="pro">
          2025: nợ quốc tế bằng euro cao kỷ lục
        </Chip>
        <Chip at={dig} kind="pro">
          euro kỹ thuật số: có thể phát hành năm 2029
        </Chip>
        <Chip at={ecb} kind="con">
          thị trường vốn còn chia cắt (ECB thừa nhận)
        </Chip>
      </div>
      <Photo src={anh2("euronotes")} at={fifth - 4} width={420} height={300} fit="cover" focus="50% 50%" rotate={-2} caption="Tiền giấy euro, loạt Europa" style={{ left: 100, top: 850 }} />
      <Photo src={anh2("lagarde")} at={ecb - 4} width={300} height={290} focus="50% 20%" rotate={2.5} caption="Christine Lagarde, Chủ tịch ECB" style={{ left: 640, top: 840 }} />
      <div style={{ position: "absolute", top: 1250, left: 120, width: 840 }}>
        <Sheet at={ac - 6} rotate={-1.2} color={PAPER.sticky} tape={false} style={{ padding: "24px 32px" }}>
          <Hand size={30} color={PAPER.inkSoft}>
            Atlantic Council:
          </Hand>
          <Hand size={44} color={PAPER.ink}>
            mạnh trong khu vực, nhưng <Marker progress={useProgress(lim, 12)}>bị giới hạn toàn cầu</Marker>
          </Hand>
        </Sheet>
      </div>
      <Source>IMF COFER quý 2/2026; BIS 2025; ECB 6/2026; Atlantic Council · Ảnh: PawełMM (CC BY-SA 3.0), Nghị viện châu Âu (CC BY 2.0)</Source>
      <WordCaption />
      {[fifth, fx, debt, dig, ecb].map((a) => (
        <Sfx key={a} name="lat-the.wav" at={a - 2} volume={0.3} />
      ))}
      <Sfx name="lat-the.wav" at={ac - 6} volume={0.45} />
      <Sfx name="da-quang.wav" at={lim} volume={0.4} />
    </Page>
  );
};

const NhanDanTe: React.FC = () => {
  const cue = useCue();
  const fx = cue("gần 9", 110);
  const tf = cue("tài trợ", 170);
  const cips = cue("cips", 260);
  const mb = cue("95", 330);
  const res = cue("2,11", 420);
  const end = cue("được dùng", 470);
  const shake = useImpact(res + 6, 10);
  return (
    <Page n={4}>
      <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px)` }}>
        <Head kicker="Ứng viên 2" color={CNY} size={88}>
          Nhân dân tệ:
          <br />
          <Hi at={20}>lớn nhanh nhất</Hi>
        </Head>
        <div style={{ position: "absolute", top: 480, left: 80, width: 920 }}>
          <Sheet at={fx - 8} rotate={-0.8} style={{ padding: "30px 26px 14px" }}>
            <Hand size={32} color={PAPER.inkSoft}>
              Tỷ trọng của nhân dân tệ
            </Hand>
            <HBars
              max={10}
              width={420}
              row={84}
              labelW={330}
              font={34}
              rows={[
                { name: "Ngoại hối (2025)", v: 9, label: "≈ 9%", color: CNY, at: fx },
                { name: "Tài trợ thương mại", v: 8, label: "≈ 8%", color: CNY, at: tf },
                { name: "(euro ở đây)", v: 6, label: "≈ 6%", color: PAPER.blue, at: tf + 16 },
                { name: "Dự trữ NHTW", v: 2.11, label: "2,11%", color: PAPER.inkSoft, at: res },
              ]}
            />
          </Sheet>
        </div>
        <div style={{ position: "absolute", top: 940, left: 110, right: 70, display: "flex", flexWrap: "wrap", gap: 14 }}>
          <Chip at={cips}>CIPS: 25 nghìn tỷ đô (2025)</Chip>
          <Chip at={mb}>mBridge: ≈ 95% là nhân dân tệ số</Chip>
        </div>
        <Photo src={anh2("rmb")} at={cips - 4} width={330} height={190} focus="60% 50%" rotate={2} caption="Tiền nhân dân tệ qua các thời kỳ" style={{ left: 680, top: 960 }} />
        <div style={{ position: "absolute", top: 1330, left: 150, width: 780, opacity: useProgress(end - 4, 10) }}>
          <Sheet at={end - 4} rotate={1.4} color={PAPER.sticky} tape={false} style={{ padding: "20px 28px", textAlign: "center" }}>
            <Hand size={44} color={PAPER.ink}>
              Buôn bán nhiều, nhưng <Marker progress={useProgress(end + 20, 12)}>chưa được cất giữ</Marker>
            </Hand>
          </Sheet>
        </div>
      </AbsoluteFill>
      <Source>BIS 2025; ECB 6/2026 (Swift, CIPS, mBridge); IMF COFER quý 2/2026 · Ảnh: CatOnMars (CC BY 4.0)</Source>
      <WordCaption />
      <Sfx name="ke-thuoc.wav" at={fx} duration={14} volume={0.3} />
      <Sfx name="ke-thuoc.wav" at={tf} duration={14} volume={0.3} />
      <Sfx name="ke-thuoc.wav" at={tf + 16} duration={14} volume={0.3} />
      <Sfx name="lat-the.wav" at={cips - 2} volume={0.3} />
      <Sfx name="lat-the.wav" at={mb - 2} volume={0.3} />
      <Sfx name="ke-thuoc.wav" at={res} duration={14} volume={0.3} />
      <Sfx name="lat-the.wav" at={end - 4} volume={0.45} />
    </Page>
  );
};

const Sdr: React.FC = () => {
  const cue = useCue();
  const bancor = cue("bancor", 120);
  const sdr = cue("sdr", 190);
  const basket = cue("rổ", 300);
  const usd = cue("43,38", 340);
  const eur = cue("29,31", 380);
  const cny = cue("12,28", 410);
  const jpy = cue("7,59", 440);
  const gbp = cue("7,44", 470);
  const y21 = cue("2021", 500);
  const brics = cue("brics", 590);
  const p = usePop(sdr - 4, 12);
  return (
    <Page n={5}>
      <Head kicker="Tiền chung cho thế giới?" size={92}>
        <Hi at={sdr}>SDR</Hi> và BRICS
      </Head>
      <Photo src={anh("keynes")} at={bancor - 4} width={170} height={180} focus="50% 25%" rotate={3} caption="Keynes, 1933" style={{ left: 810, top: 150 }} />
      <Hand size={36} color={PAPER.inkSoft} at={bancor} style={{ position: "absolute", top: 400, left: 140, right: 80 }}>
        gần giống ý tưởng bancor của Keynes năm 1944
      </Hand>
      <div style={{ position: "absolute", top: 470, left: 80, width: 920 }}>
        <Sheet at={sdr - 4} rotate={-0.8} style={{ padding: "28px 26px 12px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 20, transform: `scale(${0.9 + 0.1 * p})`, transformOrigin: "left center" }}>
            <Big size={52} color={PAPER.blue}>
              SDR
            </Big>
            <Hand size={32} color={PAPER.ink}>
              quyền rút vốn đặc biệt của IMF: tài sản đổi ra tiền khi cần, không phải tiền tệ
            </Hand>
          </div>
          <Hand size={30} color={PAPER.inkSoft} at={basket} style={{ marginTop: 10 }}>
            Rổ định giá SDR (từ 8/2022)
          </Hand>
          <HBars
            max={45}
            width={420}
            row={66}
            labelW={260}
            font={34}
            rows={[
              { name: "Đô la Mỹ", v: 43.38, label: "43,38%", color: DOLLAR, at: usd },
              { name: "Euro", v: 29.31, label: "29,31%", color: PAPER.blue, at: eur },
              { name: "Nhân dân tệ", v: 12.28, label: "12,28%", color: CNY, at: cny },
              { name: "Yên Nhật", v: 7.59, label: "7,59%", color: PAPER.inkSoft, at: jpy },
              { name: "Bảng Anh", v: 7.44, label: "7,44%", color: PAPER.inkSoft, at: gbp },
            ]}
          />
        </Sheet>
      </div>
      <div style={{ position: "absolute", top: 1080, left: 100, right: 70, display: "flex", flexDirection: "column", gap: 14 }}>
        <Reason n="2021" at={y21} color={PAPER.blue}>
          <Hand size={34} color={PAPER.ink}>
            <div style={{ display: "flex", gap: 18, alignItems: "center" }}>
              <Img src={anh2("imf")} style={{ width: 150, height: 100, objectFit: "cover", flexShrink: 0 }} />
              <span>IMF cấp phát SDR tương đương 650 tỷ đô</span>
            </div>
          </Hand>
        </Reason>
        <Reason n="BRICS" at={brics} color={PAPER.red}>
          <Hand size={34} color={PAPER.ink}>
            <div style={{ display: "flex", gap: 18, alignItems: "center" }}>
              <Img src={anh2("brics")} style={{ width: 150, height: 100, objectFit: "cover", objectPosition: "50% 40%", flexShrink: 0 }} />
              <span>New Delhi 9/2026: thanh toán nội tệ, chưa có tiền chung</span>
            </div>
          </Hand>
        </Reason>
      </div>
      <Source>IMF factsheet SDR, PR 22/153; Atlantic Council · Ảnh (PD): Keynes, trụ sở IMF; BRICS 2023 (Văn phòng Thủ tướng Ấn Độ, GODL-India)</Source>
      <WordCaption />
      <Sfx name="lat-the.wav" at={sdr - 4} volume={0.5} />
      {[usd, eur, cny, jpy, gbp].map((a) => (
        <Sfx key={a} name="ke-thuoc.wav" at={a} duration={12} volume={0.26} />
      ))}
      <Sfx name="lat-the.wav" at={y21 - 4} volume={0.45} />
      <Sfx name="lat-the.wav" at={brics - 4} volume={0.45} />
    </Page>
  );
};

const Vang: React.FC = () => {
  const cue = useCue();
  const t863 = cue("863", 90);
  const cn = cue("350", 150);
  const geo = cue("địa chính trị", 210);
  const mk = cue("27", 300);
  const but = cue("phần lớn", 380);
  const p23 = cue("16", 440);
  const wgc = cue("74", 540);
  const P = (a: number) => useProgress(a, 12);
  const pair = (title: string, at: number, g: number, e: number, gl: string, el: string) => (
    <div style={{ flex: 1, opacity: P(at - 4) }}>
      <Hand size={30} color={PAPER.inkSoft}>
        {title}
      </Hand>
      <svg width={380} height={250} viewBox="0 0 380 250" style={{ overflow: "visible" }}>
        <rect x={30} y={210 - g * 5.5 * P(at)} width={130} height={g * 5.5 * P(at)} fill={GOLD} opacity={0.88} rx={4} filter="url(#ink-line)" />
        <rect x={200} y={210 - e * 5.5 * P(at + 10)} width={130} height={e * 5.5 * P(at + 10)} fill={PAPER.blue} opacity={0.85} rx={4} filter="url(#ink-line)" />
        <text x={95} y={200 - g * 5.5 * P(at)} textAnchor="middle" fontFamily={PAPER.serif} fontWeight={900} fontSize={42} fill={GOLD} opacity={P(at)}>
          {gl}
        </text>
        <text x={265} y={200 - e * 5.5 * P(at + 10)} textAnchor="middle" fontFamily={PAPER.serif} fontWeight={900} fontSize={42} fill={PAPER.blue} opacity={P(at + 10)}>
          {el}
        </text>
        <text x={95} y={244} textAnchor="middle" fontFamily={PAPER.hand} fontSize={30} fill={PAPER.ink}>
          vàng
        </text>
        <text x={265} y={244} textAnchor="middle" fontFamily={PAPER.hand} fontSize={30} fill={PAPER.ink}>
          euro
        </text>
      </svg>
    </div>
  );
  return (
    <Page n={6}>
      <Head kicker="Về với thứ lâu đời nhất" color={GOLD} size={96}>
        <Hi at={20}>Vàng</Hi> trở lại
      </Head>
      <div style={{ position: "absolute", top: 410, left: 110, right: 70, display: "flex", alignItems: "center", gap: 24 }}>
        <div style={{ opacity: P(t863 - 6) }}>
          <Img src={anh2("goldbar")} style={{ width: 210, height: 150, objectFit: "cover", boxShadow: "0 12px 18px -12px rgba(40,25,5,0.6)" }} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: "flex-start" }}>
          <Chip at={t863}>2025: các NHTW mua ròng 863 tấn</Chip>
          <Chip at={cn}>Trung Quốc: hơn 350 tấn từ 2022</Chip>
          <Chip at={geo}>ECB: địa chính trị ảnh hưởng quyết định mua</Chip>
        </div>
      </div>
      <div style={{ position: "absolute", top: 700, left: 80, width: 920 }}>
        <Sheet at={mk - 8} rotate={-0.6} style={{ padding: "26px 30px 16px" }}>
          <Hand size={32} color={PAPER.inkSoft}>
            Tỷ trọng trong dự trữ chính thức thế giới, cuối 2025
          </Hand>
          <div style={{ display: "flex", gap: 30 }}>
            {pair("theo giá thị trường", mk, 27, 15, "27%", "≈ 15%")}
            {pair("theo giá cuối năm 2023", p23, 16, 16, "16%", "16%")}
          </div>
          <Hand size={32} color={PAPER.red} at={but} style={{ textAlign: "center" }}>
            phần lớn do giá vàng tăng
          </Hand>
        </Sheet>
      </div>
      <div style={{ position: "absolute", top: 1170, left: 130, width: 820, opacity: P(wgc - 6) }}>
        <Sheet at={wgc - 6} rotate={1.2} color={PAPER.sticky} tape={false} style={{ padding: "18px 28px", display: "flex", alignItems: "center", gap: 24 }}>
          <Big size={84} color={PAPER.red}>
            <Hi at={wgc + 4}>74%</Hi>
          </Big>
          <Hand size={32} color={PAPER.ink}>
            NHTW trả lời: tỷ trọng đô la sẽ thấp hơn sau 5 năm (WGC 6/2026)
          </Hand>
        </Sheet>
      </div>
      <Source>Hội đồng Vàng Thế giới (2025: 863,3 tấn; khảo sát 6/2026); ECB 6/2026 · Ảnh thỏi vàng: Ank Kumar (CC BY-SA 4.0)</Source>
      <WordCaption />
      {[t863, cn, geo].map((a) => (
        <Sfx key={a} name="lat-the.wav" at={a - 2} volume={0.3} />
      ))}
      <Sfx name="ke-thuoc.wav" at={mk} duration={20} volume={0.3} />
      <Sfx name="ke-thuoc.wav" at={p23} duration={20} volume={0.3} />
      <Sfx name="lat-the.wav" at={wgc - 6} volume={0.45} />
      <Sfx name="da-quang.wav" at={wgc + 4} volume={0.4} />
    </Page>
  );
};

const Stablecoin: React.FC = () => {
  const frame = useCurrentFrame();
  const cue = useCue();
  const sc = cue("stablecoin", 70);
  const t300 = cue("300", 110);
  const p99 = cue("99", 170);
  const genius = cue("genius", 230);
  const bk = cue("brookings", 280);
  const end = cue("tiền số mới", 350);
  const fill = interpolate(frame, [p99 - 4, p99 + 24], [0, 99], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const R = 150;
  const C = 2 * Math.PI * R;
  return (
    <Page n={7}>
      <Head kicker="Thứ mới nhất" color={PAPER.blue} size={92}>
        Tiền số
        <br />
        <Hi at={end}>chở đô la đi xa</Hi>
      </Head>
      <div style={{ position: "absolute", top: 480, left: 90, width: 900 }}>
        <Sheet at={sc - 6} rotate={-1} style={{ padding: "30px 34px 20px", display: "flex", alignItems: "center", gap: 30 }}>
          <svg width={360} height={360} viewBox="0 0 360 360" style={{ flexShrink: 0 }}>
            <circle cx={180} cy={180} r={R} fill="none" stroke={PAPER.rule} strokeWidth={56} />
            <circle
              cx={180}
              cy={180}
              r={R}
              fill="none"
              stroke={DOLLAR}
              strokeWidth={56}
              strokeDasharray={`${(fill / 100) * C} ${C}`}
              transform="rotate(-90 180 180)"
              filter="url(#ink-rough)"
            />
            <text x={180} y={196} textAnchor="middle" fontFamily={PAPER.serif} fontWeight={900} fontSize={70} fill={DOLLAR} style={{ fontVariantNumeric: "tabular-nums" }}>
              {fill > 0 ? `${Math.round(fill)}%` : ""}
            </text>
            <text x={180} y={240} textAnchor="middle" fontFamily={PAPER.hand} fontSize={30} fill={PAPER.ink} opacity={useProgress(p99 + 20, 8)}>
              tính bằng USD
            </text>
          </svg>
          <div>
            <Hand size={34} color={PAPER.inkSoft}>
              Stablecoin: tiền mã hóa neo giá
            </Hand>
            <Big size={76} color={PAPER.ink} style={{ opacity: useProgress(t300, 8) }}>
              ≈ 300 tỷ đô
            </Big>
            <Hand size={30} color={PAPER.inkSoft}>
              tổng giá trị (IMF)
            </Hand>
          </div>
        </Sheet>
      </div>
      <div style={{ position: "absolute", top: 1000, left: 100, right: 70, display: "flex", flexDirection: "column", gap: 14 }}>
        <Reason n="7/2025" at={genius} color={PAPER.blue}>
          <Hand size={34} color={PAPER.ink}>
            Mỹ ban hành luật GENIUS quản lý stablecoin
          </Hand>
        </Reason>
        <Reason n="Brookings" at={bk} color={DOLLAR}>
          <Hand size={34} color={PAPER.ink}>
            quản lý tốt → có thể củng cố vai trò quốc tế của đô la
          </Hand>
        </Reason>
      </div>
      <Source>Nguồn: IMF (blog 07/08/2026); Brookings 19/08/2026; luật GENIUS ký 18/07/2025</Source>
      <WordCaption />
      <Sfx name="lat-the.wav" at={sc - 6} volume={0.5} />
      <Sfx name="but-chi.wav" at={p99 - 4} duration={28} volume={0.28} />
      <Sfx name="lat-the.wav" at={genius - 4} volume={0.45} />
      <Sfx name="lat-the.wav" at={bk - 4} volume={0.45} />
      <Sfx name="da-quang.wav" at={end} volume={0.4} />
    </Page>
  );
};

const TrienVong: React.FC = () => {
  const cue = useCue();
  const ac = cue("atlantic", 80);
  const imf = cue("imf", 230);
  const sdr = cue("trước tháng", 340);
  const qd = cue("thế giới đang", 470);
  const multi = cue("nhiều cực", 560);
  const dec = cue("thập kỷ", 820);
  return (
    <Page n={8}>
      <Head kicker="Tương lai" size={96}>
        Thế giới <Hi at={multi}>nhiều cực</Hi>
      </Head>
      <div style={{ position: "absolute", top: 400, left: 100, right: 70, display: "flex", flexDirection: "column", gap: 16 }}>
        <Reason n="AC" at={ac} color={DOLLAR}>
          <Hand size={34} color={PAPER.ink}>
            Atlantic Council: số một vẫn vững ngắn và trung hạn, tỷ trọng giảm dần
          </Hand>
        </Reason>
        <Reason n="IMF" at={imf} color={PAPER.blue}>
          <Hand size={34} color={PAPER.ink}>
            Quý 2/2025: phần lớn mức giảm chỉ do biến động tỷ giá
          </Hand>
        </Reason>
        <Reason n="7/2027" at={sdr} color={PAPER.red}>
          <Hand size={34} color={PAPER.ink}>
            IMF xem lại rổ SDR: dịp đo lại vị thế các đồng tiền
          </Hand>
        </Reason>
      </div>
      <div style={{ position: "absolute", top: 960, left: 110, width: 860 }}>
        <Sheet at={qd - 6} rotate={-1.2} color={PAPER.sticky} tape={false} style={{ padding: "24px 32px" }}>
          <Hand size={30} color={PAPER.red}>
            Quan điểm cá nhân, không phải khuyến nghị
          </Hand>
          <Hand size={40} color={PAPER.ink} style={{ marginTop: 6 }}>
            Đô la vẫn đứng đầu, nhường dần chỗ cho euro, nhân dân tệ và vàng
          </Hand>
          <Hand size={40} color={PAPER.ink} at={dec} style={{ marginTop: 6 }}>
            → thay đổi tính bằng <Marker progress={useProgress(dec + 4, 12)}>thập kỷ</Marker>, không phải vài năm
          </Hand>
        </Sheet>
      </div>
      <Source>Nguồn: Atlantic Council Dollar Dominance Monitor; IMF COFER (quý 2/2025); IMF (xem lại rổ SDR trước 31/07/2027)</Source>
      <WordCaption />
      <Sfx name="buoc-1.wav" at={ac - 4} volume={0.5} />
      <Sfx name="buoc-2.wav" at={imf - 4} volume={0.5} />
      <Sfx name="buoc-3.wav" at={sdr - 4} volume={0.5} />
      <Sfx name="lat-the.wav" at={qd - 6} volume={0.45} />
      <Sfx name="da-quang.wav" at={multi} volume={0.35} />
      <Sfx name="da-quang.wav" at={dec + 4} volume={0.4} />
    </Page>
  );
};

const Ket: React.FC = () => {
  const cue = useCue();
  const q = cue("hai mươi", 330);
  const opts = [
    { k: "A", name: "Vẫn là đô la Mỹ", at: cue("vẫn là", 430), color: DOLLAR },
    { k: "B", name: "Euro", at: cue("euro", 470, 1), color: PAPER.blue },
    { k: "C", name: "Nhân dân tệ", at: cue("nhân dân tệ", 500, 1), color: CNY },
    { k: "D", name: "Vàng", at: cue("vàng", 530, 1), color: GOLD },
  ];
  const cmt = cue("bình luận", 570);
  return (
    <Page n={9}>
      <Head kicker="20 năm nữa" size={84}>
        Dự trữ lớn nhất
        <br />
        <Hi at={q}>sẽ là gì?</Hi>
      </Head>
      <Hand size={38} color={PAPER.red} at={cue("ngôi vương", 200)} style={{ position: "absolute", top: 460, left: 140, right: 80 }}>
        Ngôi vương chưa đổ, nhưng không còn đứng một mình
      </Hand>
      <div style={{ position: "absolute", top: 580, left: 140, right: 140 }}>
        <Choices opts={opts} size={54} />
      </div>
      <Hand size={52} color={PAPER.ink} at={cmt} style={{ position: "absolute", top: 1250, left: 0, right: 0, textAlign: "center" }}>
        <Marker progress={useProgress(cmt + 4, 12)}>Bình luận A, B, C hay D</Marker> ↓
      </Hand>
      <Source at={cmt}>Quan điểm cá nhân, không phải khuyến nghị đầu tư · Giọng đọc AI</Source>
      <WordCaption />
      {opts.map((o, i) => (
        <Sfx key={o.k} name={`go-${i + 1}.wav`} dir="mxh/lam-phat" at={o.at - 3} volume={0.4} />
      ))}
      <Sfx name="ting.wav" at={cmt} volume={0.6} />
    </Page>
  );
};

const ORDER = ["tap1", "hook", "euro", "nhandante", "sdr", "vang", "stablecoin", "trienvong", "ket"];
const SCENES: Record<string, React.FC> = {
  tap1: Tap1,
  hook: Hook,
  euro: Euro,
  nhandante: NhanDanTe,
  sdr: Sdr,
  vang: Vang,
  stablecoin: Stablecoin,
  trienvong: TrienVong,
  ket: Ket,
};

export const DoLaMy2 = makeSeries("mxh/do-la-my-2", ORDER, SCENES, { tap1: 20, ket: 75, vang: 20, sdr: 20, trienvong: 24 });
