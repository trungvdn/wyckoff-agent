import React from "react";
import { AbsoluteFill, interpolate, staticFile, useCurrentFrame } from "remotion";
import { PAPER } from "../../paper/look";
import { Hand, InkPath, Marker, Sheet, Stamp, useImpact, usePop, useProgress } from "../../paper/kit";
import { Sfx, Splatter, WordCaption, useCue } from "../../paper/scene";
import { Big, Choices, Chip, HBars, Head, Hi, Milestones, Page, Photo, Reason, Source, makeSeries } from "./dola/kit";
import { Flag, FlagLabel } from "./dola/flags";

/**
 * "Đồng yên Nhật: từ chữ tròn năm 1871 đến 160 yên một đô" (9:16, Sổ tay giấy, giọng Gemini Aoede, không nhạc nền,
 * 13 trang): đồng 1 yên lỗ vốn, ra đời 1871, 360 yên một đô, Plaza, bong bóng, thập kỷ mất mát, kỷ lục 2011, bà
 * Watanabe, 2024, can thiệp chung 2026, hôm nay, tương lai, câu hỏi. Lời đọc `scripts/mxh/dong-yen/sceneN.txt`, nguồn
 * từng số ở `scripts/mxh/dong-yen/nghien-cuu.md`, giọng và ảnh (nguồn ở `anh/nguon-anh.json`) ở `public/mxh/dong-yen/`.
 *
 * `MXH-DongYen`: video đầy đủ. `MXH-DongYen-Mau`: từng trang không có giọng.
 */

const GOLD = "#C99A1E";
const anh = (name: string) => staticFile(`mxh/dong-yen/anh/${name}.jpg`);
const LP = "mxh/lam-phat";

const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const cue = useCue();
  const gram = cue("1 gam", 30);
  const float = cue("thì nổi", 70);
  const cost = cue("tốn khoảng", 110);
  const loss = cue("lỗ hai", 170);
  const salary = cue("200.000", 270);
  const y11 = cue("2.655", 330);
  const now = cue("1.242", 400);
  const what = cue("đã đi qua", 470);
  const shake = useImpact(what, 14);
  const dim = interpolate(frame, [what + 2, what + 12], [1, 0.1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <Page n={1} crumpled>
      <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px)` }}>
        <AbsoluteFill style={{ opacity: dim }}>
          <Head kicker="Đồng yên Nhật" size={92}>
            Đồng tiền
            <br />
            <Hi at={loss}>làm ra là lỗ</Hi>
          </Head>
          <Photo src={anh("coinwater")} at={float - 6} width={430} height={300} focus="50% 50%" rotate={-2} caption="Đồng 1 yên nổi trên mặt nước" style={{ left: 90, top: 430 }} />
          <div style={{ position: "absolute", top: 450, left: 570, right: 60, display: "flex", flexDirection: "column", gap: 14, alignItems: "flex-start" }}>
            <Chip at={gram}>nhôm, nặng đúng 1 g</Chip>
            <Chip at={float}>thả xuống nước: nổi</Chip>
            <Chip at={cost} kind="con">
              làm 1 đồng tốn ≈ 3 yên
            </Chip>
          </div>
          <div style={{ position: "absolute", top: 830, left: 80, width: 920 }}>
            <Sheet at={salary - 4} rotate={-0.8} style={{ padding: "22px 26px 8px" }}>
              <Hand size={30} color={PAPER.inkSoft}>
                Lương 200.000 yên (giả sử) đổi ra đô la Mỹ
              </Hand>
              <HBars
                max={2800}
                width={430}
                row={80}
                labelW={240}
                font={38}
                rows={[
                  { name: "Năm 2011", v: 2655, label: "≈ 2.655 $", color: PAPER.green, at: y11 },
                  { name: "12/2026", v: 1242, label: "≈ 1.242 $", color: PAPER.red, at: now },
                ]}
              />
            </Sheet>
          </div>
        </AbsoluteFill>
        <Splatter at={what} color={PAPER.red} cx={540} cy={1060} />
        <Stamp at={what} size={96} rotate={-5} style={{ left: 170, top: 980, width: 740, whiteSpace: "nowrap" }}>
          CHUYỆN GÌ?
        </Stamp>
      </AbsoluteFill>
      <Source>Wikipedia &quot;1 yen coin&quot;; CNN 31/10/2011 (75,32); Reuters 9/12/2026 (≈161), tự tính · Ảnh: Eclipse2009 (CC BY-SA 3.0)</Source>
      <WordCaption />
      <Sfx name="lat-the.wav" at={float - 6} volume={0.4} />
      {[gram, float, cost].map((a) => (
        <Sfx key={a} name="lat-the.wav" at={a - 2} volume={0.3} />
      ))}
      <Sfx name="lat-the.wav" at={salary - 4} volume={0.45} />
      <Sfx name="ke-thuoc.wav" at={y11} duration={14} volume={0.3} />
      <Sfx name="ke-thuoc.wav" at={now} duration={14} volume={0.3} />
      <Sfx name="cop.wav" at={what + 4} />
    </Page>
  );
};

const RaDoi: React.FC = () => {
  const cue = useCue();
  const many = cue("đủ loại", 40);
  const daily = cue("đổi mỗi ngày", 140);
  const market = cue("đi chợ", 170);
  const yen = cue("nghĩa là tròn", 260);
  const gold = cue("1,5", 300);
  const y79 = cue("1879", 360);
  const y82 = cue("1882", 430);
  return (
    <Page n={2}>
      <Head kicker="Năm 1871" size={92}>
        Yên nghĩa là <Hi at={yen}>&quot;tròn&quot;</Hi>
      </Head>
      <Photo src={anh("hansatsu")} at={many - 4} width={270} height={330} focus="50% 40%" rotate={-2.5} caption="Tiền giấy lãnh địa" style={{ left: 90, top: 400 }} />
      <div style={{ position: "absolute", top: 420, left: 410, right: 60, display: "flex", flexDirection: "column", gap: 14, alignItems: "flex-start" }}>
        <Chip at={many} size={32}>
          tiền vàng · bạc · đồng
        </Chip>
        <Chip at={many + 40} size={32}>
          + tiền giấy của từng lãnh địa
        </Chip>
        <Chip at={daily} kind="con" size={32}>
          tỷ giá giữa chúng đổi mỗi ngày
        </Chip>
        <Hand size={34} color={PAPER.red} at={market}>
          Đi chợ như đi đổi ngoại tệ
        </Hand>
      </div>
      <div style={{ position: "absolute", top: 800, left: 80, width: 920 }}>
        <Sheet at={yen - 10} rotate={-0.8} style={{ padding: "20px 26px", display: "flex", alignItems: "center", gap: 24 }}>
          <div style={{ width: 380 }}>
            <Hand size={30} color={PAPER.inkSoft}>
              27/6/1871 · chính quyền Minh Trị
            </Hand>
            <Big size={58} color={GOLD}>
              1 yên = 1,5 g vàng
            </Big>
            <Hand size={32} color={PAPER.ink} at={gold + 20}>
              = 100 sen
            </Hand>
          </div>
          <Photo src={anh("meiji1yen")} at={yen} width={420} height={200} bare fit="contain" focus="50% 50%" rotate={0} style={{ position: "relative", left: 0, top: 0 }} />
        </Sheet>
      </div>
      <div style={{ position: "absolute", top: 1110, left: 100, right: 70, display: "flex", flexDirection: "column", gap: 12 }}>
        <Reason n="1879" at={y79} color={PAPER.red}>
          <Hand size={34} color={PAPER.ink}>
            153 ngân hàng cùng in tiền giấy
          </Hand>
        </Reason>
        <Reason n="1882" at={y82} color={PAPER.blue}>
          <Hand size={34} color={PAPER.ink}>
            Ngân hàng Trung ương: <Marker progress={useProgress(y82 + 30, 12)}>chỉ một nơi in tiền</Marker>
          </Hand>
        </Reason>
      </div>
      <Source>Bank of Japan; Wikipedia &quot;Japanese yen&quot; · Ảnh: PHGCOM (CC BY-SA 3.0); đồng 1 yên 1872 (PD)</Source>
      <WordCaption />
      <Sfx name="lat-the.wav" at={many - 4} volume={0.4} />
      <Sfx name="lat-the.wav" at={many + 38} volume={0.3} />
      <Sfx name="lat-the.wav" at={daily - 2} volume={0.3} />
      <Sfx name="but-chi.wav" at={market} duration={16} volume={0.25} />
      <Sfx name="lat-the.wav" at={yen - 10} volume={0.45} />
      <Sfx name="da-quang.wav" at={yen + 4} volume={0.35} />
      <Sfx name="buoc-1.wav" at={y79 - 4} volume={0.5} />
      <Sfx name="buoc-2.wav" at={y82 - 4} volume={0.5} />
    </Page>
  );
};

const Neo360: React.FC = () => {
  const cue = useCue();
  const y49 = cue("1949", 80);
  const s360 = cue("360", 120);
  const y22 = cue("22 năm", 180);
  const cars = cue("xe hơi", 250);
  const y71 = cue("308", 330);
  const y73 = cue("1973", 380);
  const P = (a: number) => useProgress(a, 10);
  return (
    <Page n={3}>
      <Head kicker="Sau Thế chiến thứ hai" size={92}>
        <Hi at={s360}>360 yên</Hi> một đô
      </Head>
      <div style={{ position: "absolute", top: 410, left: 170, width: 740 }}>
        <Sheet at={s360 - 4} rotate={-1.5} style={{ padding: "26px 30px", textAlign: "center" }}>
          <Hand size={30} color={PAPER.inkSoft}>
            25/4/1949 · neo cố định
          </Hand>
          <Big size={120} color={PAPER.red}>
            360 ¥ = 1 $
          </Big>
          <Hand size={34} color={PAPER.ink} at={y22}>
            đứng yên ≈ 22 năm
          </Hand>
        </Sheet>
      </div>
      <Hand size={36} color={PAPER.green} at={cars} style={{ position: "absolute", top: 790, left: 130, right: 80 }}>
        Nhật lớn nhanh như thổi: xe hơi, tivi đi khắp thế giới với giá rẻ
      </Hand>
      <div style={{ position: "absolute", top: 920, left: 80, width: 920 }}>
        <Sheet at={y49} rotate={0.8} style={{ padding: "20px 24px 6px" }}>
          <Hand size={28} color={PAPER.inkSoft}>
            Yên cho 1 đô la Mỹ
          </Hand>
          <svg width={860} height={320} viewBox="0 0 860 320" style={{ overflow: "visible" }}>
            <Milestones
              pts={[
                { x: 60, y: 70, label: "360 · 1949", at: y49 },
                { x: 460, y: 70, label: "360 · 1971", at: y22 },
                { x: 600, y: 170, label: "308 · cuối 1971", at: y71, color: PAPER.blue, below: true },
              ]}
            />
            <g opacity={P(y73)}>
              <path d="M720 120 L 720 280 M700 140 L 720 116 L 740 140 M700 260 L 720 284 L 740 260" stroke={PAPER.red} strokeWidth={6} fill="none" strokeLinecap="round" filter="url(#ink-line)" />
              <text x={760} y={210} fontFamily={PAPER.hand} fontSize={32} fill={PAPER.red}>
                2/1973
              </text>
              <text x={760} y={248} fontFamily={PAPER.hand} fontSize={32} fill={PAPER.red}>
                thả nổi
              </text>
            </g>
          </svg>
        </Sheet>
      </div>
      <Source>Nguồn: Wikipedia &quot;Japanese yen&quot; (kế hoạch Dodge 1949, Smithsonian 1971, thả nổi 2/1973)</Source>
      <WordCaption />
      <Sfx name="cop.wav" at={s360} volume={0.45} />
      <Sfx name="but-chi.wav" at={y22 - 14} duration={16} volume={0.28} />
      <Sfx name="lat-the.wav" at={cars - 2} volume={0.3} />
      <Sfx name="but-chi.wav" at={y71 - 14} duration={16} volume={0.28} />
      <Sfx name="khoanh.wav" at={y73} volume={0.35} />
    </Page>
  );
};

const Plaza: React.FC = () => {
  const cue = useCue();
  const hotel = cue("khách sạn plaza", 90);
  const five = cue("năm nước", 70);
  const cUS = cue("mỹ", 80);
  const cJP = cue("nhật", 90);
  const cDE = cue("tây đức", 100);
  const cFR = cue("pháp", 110);
  const cUK = cue("anh", 120);
  const before = cue("236,91", 190);
  const after = cue("128,25", 260);
  const x2 = cue("gần gấp đôi", 330);
  const joke = cue("sáng ngủ", 380);
  return (
    <Page n={4}>
      <Head kicker="22/9/1985" size={92}>
        Cú lên từ <Hi at={hotel}>một khách sạn</Hi>
      </Head>
      <Photo src={anh("plaza")} at={hotel - 6} width={280} height={360} focus="50% 40%" rotate={-2.5} caption="Khách sạn Plaza, New York" style={{ left: 90, top: 450 }} />
      <div style={{ position: "absolute", top: 470, left: 420, right: 60, display: "flex", flexDirection: "column", gap: 14, alignItems: "flex-start" }}>
        <div style={{ display: "flex", gap: 12, marginBottom: 6 }}>
          <FlagLabel c="us" name="Mỹ" at={cUS} size={72} />
          <FlagLabel c="jp" name="Nhật" at={cJP} size={72} />
          <FlagLabel c="de" name="Tây Đức" at={cDE} size={72} />
          <FlagLabel c="fr" name="Pháp" at={cFR} size={72} />
          <FlagLabel c="uk" name="Anh" at={cUK} size={72} />
        </div>
        <Chip at={hotel + 30} size={32}>
          thống nhất kéo đồng đô xuống
        </Chip>
      </div>
      <div style={{ position: "absolute", top: 880, left: 80, width: 920 }}>
        <Sheet at={before - 4} rotate={-0.8} style={{ padding: "22px 26px 8px" }}>
          <Hand size={30} color={PAPER.inkSoft}>
            Một đô đổi được bao nhiêu yên
          </Hand>
          <HBars
            max={250}
            width={420}
            row={80}
            labelW={240}
            font={38}
            rows={[
              { name: "9/1985", v: 236.91, label: "236,91", color: PAPER.inkSoft, at: before },
              { name: "12/1987", v: 128.25, label: "128,25", color: PAPER.green, at: after },
            ]}
          />
        </Sheet>
      </div>
      <div style={{ position: "absolute", top: 1160, left: 130, width: 820 }}>
        <Sheet at={x2 - 4} rotate={1.2} color={PAPER.sticky} tape={false} style={{ padding: "16px 26px" }}>
          <Hand size={38} color={PAPER.ink}>
            Hàng Nhật trong mắt người Mỹ: đắt lên <Marker progress={useProgress(x2 + 6, 12)}>gần ×2 sau 2 năm</Marker>
          </Hand>
          <Hand size={32} color={PAPER.red} at={joke}>
            như sáng ngủ dậy thấy bảng giá bị ai sửa
          </Hand>
        </Sheet>
      </div>
      <Source>Wikipedia &quot;Plaza Accord&quot;, &quot;Japanese asset price bubble&quot; · Ảnh: Yarl (CC BY-SA 3.0)</Source>
      <WordCaption />
      <Sfx name="lat-the.wav" at={hotel - 6} volume={0.4} />
      {[cUS, cJP, cDE, cFR, cUK].map((a) => (
        <Sfx key={a} name="lat-the.wav" at={a - 2} volume={0.25} />
      ))}
      <Sfx name="ke-thuoc.wav" at={before} duration={14} volume={0.3} />
      <Sfx name="ke-thuoc.wav" at={after} duration={14} volume={0.3} />
      <Sfx name="lat-the.wav" at={x2 - 4} volume={0.45} />
      <Sfx name="da-quang.wav" at={x2 + 6} volume={0.35} />
    </Page>
  );
};

const BongBong: React.FC = () => {
  const frame = useCurrentFrame();
  const cue = useCue();
  const land = cue("122", 90);
  const peak = cue("38.915,87", 170);
  const burst = cue("bong bóng vỡ", 230);
  const half = cue("một nửa", 270);
  const y24 = cue("2024", 330);
  const wait = cue("34 năm", 370);
  const joke = cue("ai mua", 430);
  const ring = interpolate(frame, [peak + 6, peak + 24], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <Page n={5}>
      <Head kicker="1986–1991" size={96}>
        <Hi at={burst}>Bong bóng</Hi> vỡ
      </Head>
      <div style={{ position: "absolute", top: 380, left: 100, right: 70, display: "flex", gap: 14 }}>
        <Chip at={land} kind="con" size={32}>
          1986: đất thương mại Tokyo +122%
        </Chip>
      </div>
      <div style={{ position: "absolute", top: 470, left: 70, width: 940 }}>
        <Sheet at={peak - 10} rotate={-0.8} style={{ padding: "22px 26px 8px" }}>
          <Hand size={30} color={PAPER.inkSoft}>
            Chỉ số Nikkei 225, điểm đóng cửa
          </Hand>
          <svg width={880} height={420} viewBox="0 0 880 420" style={{ overflow: "visible" }}>
            <line x1={40} y1={90} x2={860} y2={90} stroke={PAPER.rule} strokeWidth={3} strokeDasharray="10 10" opacity={useProgress(wait, 10)} />
            <Milestones
              pts={[
                { x: 170, y: 90, label: "38.915,87 · 12/1989", at: peak, color: PAPER.red },
                { x: 300, y: 280, label: "≈ một nửa · 8/1990", at: half, color: PAPER.red, below: true },
                { x: 800, y: 80, label: "39.098,68 · 2/2024", at: y24, color: PAPER.green },
              ]}
            />
            <ellipse cx={170} cy={92} rx={34} ry={28} fill="none" stroke={PAPER.red} strokeWidth={5} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - ring} filter="url(#ink-line)" />
            <text x={530} y={200} textAnchor="middle" fontFamily={PAPER.hand} fontSize={42} fill={PAPER.red} opacity={useProgress(wait, 10)}>
              34 năm 2 tháng chờ đỉnh cũ
            </text>
          </svg>
        </Sheet>
      </div>
      <div style={{ position: "absolute", top: 1080, left: 130, width: 820 }}>
        <Sheet at={joke - 4} rotate={1.2} color={PAPER.sticky} tape={false} style={{ padding: "16px 26px", textAlign: "center" }}>
          <Hand size={38} color={PAPER.ink}>
            Mua đúng đỉnh 1989: chờ hòa vốn đến lúc <Marker progress={useProgress(joke + 40, 12)}>con mình đi làm</Marker>
          </Hand>
        </Sheet>
      </div>
      <Source>Wikipedia &quot;Japanese asset price bubble&quot;; nippon.com (Nikkei 22/02/2024)</Source>
      <WordCaption />
      <Sfx name="lat-the.wav" at={land - 2} volume={0.35} />
      <Sfx name="but-chi.wav" at={peak - 14} duration={16} volume={0.28} />
      <Sfx name="khoanh.wav" at={peak + 6} volume={0.4} />
      <Sfx name="bop.wav" dir={LP} at={burst + 2} volume={0.45} />
      <Sfx name="but-chi.wav" at={y24 - 14} duration={16} volume={0.28} />
      <Sfx name="lat-the.wav" at={joke - 4} volume={0.45} />
      <Sfx name="da-quang.wav" at={joke + 40} volume={0.35} />
    </Page>
  );
};

const MatMat: React.FC = () => {
  const cue = useCue();
  const gdp = cue("1,14", 120);
  const flat = cue("giá cả đứng", 180);
  const wage = cue("11", 300);
  const bazooka = cue("bazooka", 400);
  const neg = cue("lãi suất xuống âm", 460);
  const fee = cue("trả phí", 540);
  return (
    <Page n={6}>
      <Head kicker="Những thập kỷ mất mát" size={92}>
        Giá cả <Hi at={flat}>đứng yên</Hi>
      </Head>
      <div style={{ position: "absolute", top: 400, left: 100, right: 70, display: "flex", flexDirection: "column", gap: 14, alignItems: "flex-start" }}>
        <Chip at={gdp} kind="con" size={32}>
          1991–2003: kinh tế chỉ tăng ≈ 1,14%/năm
        </Chip>
        <Chip at={flat} kind="con" size={32}>
          giá đứng yên, có lúc giảm → chẳng ai vội mua
        </Chip>
        <Chip at={wage} kind="con" size={32}>
          1995–2025: lương thực tế −11%
        </Chip>
      </div>
      <Photo src={anh("kuroda")} at={bazooka - 6} width={260} height={330} focus="50% 25%" rotate={-2.5} caption="Haruhiko Kuroda" style={{ left: 90, top: 720 }} />
      <div style={{ position: "absolute", top: 740, left: 400, right: 60, display: "flex", flexDirection: "column", gap: 14 }}>
        <Reason n="2013" at={bazooka} color={PAPER.blue}>
          <Hand size={32} color={PAPER.ink}>
            mua trái phiếu ồ ạt: &quot;bazooka Kuroda&quot;
          </Hand>
        </Reason>
        <Reason n="2016" at={neg} color={PAPER.red}>
          <Hand size={32} color={PAPER.ink}>
            lãi suất xuống âm
          </Hand>
        </Reason>
      </div>
      <div style={{ position: "absolute", top: 1140, left: 130, width: 820 }}>
        <Sheet at={fee - 6} rotate={1.2} color={PAPER.sticky} tape={false} style={{ padding: "16px 26px", textAlign: "center" }}>
          <Hand size={36} color={PAPER.ink}>
            Ngân hàng gửi thêm tiền ở Ngân hàng Trung ương <Marker progress={useProgress(fee + 4, 12)}>còn phải trả phí</Marker>
          </Hand>
        </Sheet>
      </div>
      <Source>Wikipedia &quot;Lost Decades&quot;; nippon.com 28/03/2024 · Ảnh: Asian Development Bank (CC BY 2.0)</Source>
      <WordCaption />
      {[gdp, flat, wage].map((a) => (
        <Sfx key={a} name="lat-the.wav" at={a - 2} volume={0.3} />
      ))}
      <Sfx name="lat-the.wav" at={bazooka - 6} volume={0.4} />
      <Sfx name="buoc-1.wav" at={bazooka - 2} volume={0.45} />
      <Sfx name="buoc-2.wav" at={neg - 4} volume={0.45} />
      <Sfx name="lat-the.wav" at={fee - 6} volume={0.45} />
      <Sfx name="da-quang.wav" at={fee + 4} volume={0.35} />
    </Page>
  );
};

const TruAn: React.FC = () => {
  const frame = useCurrentFrame();
  const cue = useCue();
  const run = cue("chạy về yên", 100);
  const quake = cue("động đất", 160);
  const rec = cue("75,32", 240);
  const sell = cue("8,07", 320);
  const irony = cue("một đất nước", 400);
  const pin = cue("hãy nhớ", 450);
  const ring = interpolate(frame, [rec + 6, rec + 24], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const shake = useImpact(sell + 4, 10);
  return (
    <Page n={7}>
      <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px)` }}>
        <Head kicker="Năm 2011" size={92}>
          Yên là <Hi at={run}>nơi trú ẩn</Hi>
        </Head>
        <div style={{ position: "absolute", top: 400, left: 100, right: 70, display: "flex", flexDirection: "column", gap: 14, alignItems: "flex-start" }}>
          <Chip at={run} size={32}>
            thế giới hoảng sợ → tiền chạy về yên
          </Chip>
          <Chip at={quake} size={32}>
            <Flag c="jp" size={40} at={quake} style={{ marginRight: 10 }} />
            3/2011: động đất phía đông Nhật Bản, yên càng tăng
          </Chip>
        </div>
        <Photo src={anh("dongdat")} at={quake - 4} width={520} height={300} focus="50% 50%" rotate={-2} caption="Phà mắc cạn giữa nhà đổ, 3/2011" style={{ left: 80, top: 540 }} />
        <div style={{ position: "absolute", top: 560, left: 640, width: 370 }}>
          <Sheet at={rec - 6} rotate={1.5} style={{ padding: "36px 16px 22px", textAlign: "center" }}>
            <Hand size={28} color={PAPER.inkSoft}>
              31/10/2011 · 1 đô đổi
            </Hand>
            <div style={{ position: "relative", display: "inline-block" }}>
              <Big size={80} color={PAPER.green}>
                75,32 ¥
              </Big>
              <svg width={300} height={110} viewBox="0 0 300 110" style={{ position: "absolute", left: -12, top: -8, overflow: "visible" }}>
                <ellipse cx={150} cy={52} rx={150} ry={48} fill="none" stroke={PAPER.red} strokeWidth={5} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - ring} filter="url(#ink-line)" />
              </svg>
            </div>
            <Hand size={28} color={PAPER.ink} style={{ marginTop: 12 }}>
              mạnh nhất từ sau chiến tranh
            </Hand>
          </Sheet>
        </div>
        <div style={{ position: "absolute", top: 930, left: 80, width: 420 }}>
          <Sheet at={sell - 4} rotate={-1.5} style={{ padding: "36px 20px 22px", textAlign: "center" }}>
            <Hand size={30} color={PAPER.inkSoft}>
              <Flag c="jp" size={36} at={sell - 4} style={{ marginRight: 8 }} />
              Nhật BÁN yên trong 1 ngày
            </Hand>
            <Big size={80} color={PAPER.red}>
              8,07
            </Big>
            <Hand size={32} color={PAPER.ink}>
              nghìn tỷ yên
            </Hand>
          </Sheet>
        </div>
        <div style={{ position: "absolute", top: 960, left: 540, width: 470 }}>
          <Sheet at={irony - 4} rotate={1.2} color={PAPER.sticky} tape={false} style={{ padding: "18px 22px", textAlign: "center" }}>
            <Hand size={36} color={PAPER.ink}>
              Tốn tiền vì <Marker progress={useProgress(irony + 30, 12)}>tiền của mình quá mạnh</Marker>
            </Hand>
            <Hand size={30} color={PAPER.red} at={pin}>
              → nhớ chi tiết này
            </Hand>
          </Sheet>
        </div>
      </AbsoluteFill>
      <Source>CNN 31/10/2011; Bộ Tài chính Nhật (8,072 nghìn tỷ yên ngày 31/10/2011) · Ảnh: Thủy quân lục chiến Mỹ (PD)</Source>
      <WordCaption />
      <Sfx name="lat-the.wav" at={run - 2} volume={0.3} />
      <Sfx name="lat-the.wav" at={quake - 4} volume={0.45} />
      <Sfx name="lat-the.wav" at={rec - 6} volume={0.4} />
      <Sfx name="khoanh.wav" at={rec + 6} volume={0.4} />
      <Sfx name="cop.wav" at={sell + 4} volume={0.5} />
      <Sfx name="lat-the.wav" at={irony - 4} volume={0.45} />
      <Sfx name="da-quang.wav" at={irony + 30} volume={0.35} />
    </Page>
  );
};

const Watanabe: React.FC = () => {
  const frame = useCurrentFrame();
  const cue = useCue();
  const who = cue("bà watanabe", 60);
  const borrow = cue("vay yên", 130);
  const buy = cue("lira", 190);
  const peso = cue("peso", 210);
  const men = cue("đàn ông", 270);
  const crash = cue("5 tháng 8", 380);
  const worst = cue("tệ nhất", 430);
  const shake = useImpact(men, 12);
  const P = (a: number) => useProgress(a, 10);
  const flow = interpolate(frame, [buy - 10, buy + 10], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <Page n={8}>
      <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px)` }}>
        <Head kicker="Carry trade" size={96}>
          <Hi at={who}>Bà Watanabe</Hi>
        </Head>
        <div style={{ position: "absolute", top: 400, left: 80, width: 920 }}>
          <Sheet at={who} rotate={-0.8} style={{ padding: "26px 28px" }}>
            <Hand size={30} color={PAPER.inkSoft}>
              <Flag c="jp" size={40} at={who} style={{ marginRight: 10 }} />
              Nhà đầu tư cá nhân Nhật Bản
            </Hand>
            <div style={{ display: "flex", alignItems: "center", gap: 20, marginTop: 10 }}>
              <div style={{ opacity: P(borrow), textAlign: "center", width: 280 }}>
                <Big size={64} color={PAPER.blue}>
                  vay ¥
                </Big>
                <Hand size={30} color={PAPER.ink}>
                  lãi gần bằng 0
                </Hand>
              </div>
              <svg width={180} height={60} viewBox="0 0 180 60">
                <path d="M10 30 L 160 30 M140 12 L 164 30 L 140 48" stroke={PAPER.ink} strokeWidth={6} fill="none" strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - flow} filter="url(#ink-line)" />
              </svg>
              <div style={{ opacity: P(buy), textAlign: "center", width: 320 }}>
                <div style={{ display: "flex", justifyContent: "center", gap: 26 }}>
                  <FlagLabel c="tr" name="lira" at={buy} size={64} />
                  <FlagLabel c="mx" name="peso" at={peso} size={64} />
                </div>
                <Hand size={30} color={PAPER.ink}>
                  lãi cao
                </Hand>
              </div>
            </div>
          </Sheet>
        </div>
        <Stamp at={men} size={76} rotate={-5} style={{ left: 120, top: 800, width: 840, whiteSpace: "nowrap" }}>
          85% LÀ ĐÀN ÔNG
        </Stamp>
        <Hand size={30} color={PAPER.inkSoft} at={men + 10} style={{ position: "absolute", top: 930, left: 0, right: 0, textAlign: "center" }}>
          nhà giao dịch ngoại hối cá nhân ở Nhật, năm 2019
        </Hand>
        <div style={{ position: "absolute", top: 1060, left: 100, right: 70, display: "flex", flexDirection: "column", gap: 12, alignItems: "flex-start" }}>
          <Chip at={crash} kind="con" size={32}>
            5/8/2024: ai cũng chạy ra cùng lúc
          </Chip>
          <Chip at={worst} kind="con" size={32}>
            chứng khoán Nhật: ngày tệ nhất kể từ 1987
          </Chip>
        </div>
      </AbsoluteFill>
      <Source>Wikipedia &quot;Mrs. Watanabe&quot;; TIME/Bloomberg 05/08/2024</Source>
      <WordCaption />
      <Sfx name="lat-the.wav" at={who} volume={0.4} />
      <Sfx name="but-chi.wav" at={buy - 10} duration={20} volume={0.28} />
      <Sfx name="cop.wav" at={men + 4} />
      <Sfx name="lat-the.wav" at={crash - 2} volume={0.35} />
      <Sfx name="bop.wav" dir={LP} at={worst} volume={0.45} />
    </Page>
  );
};

const QuayDau: React.FC = () => {
  const cue = useCue();
  const neg = cue("bỏ lãi suất âm", 80);
  const y17 = cue("17 năm", 130);
  const notes = cue("tiền giấy mới", 180);
  const shib = cue("shibusawa", 230);
  const usa = cue("ở mỹ", 290);
  const low = cue("161", 360);
  return (
    <Page n={9}>
      <Head kicker="Năm 2024" size={96}>
        Nhật <Hi at={neg}>quay đầu</Hi>
      </Head>
      <div style={{ position: "absolute", top: 400, left: 100, right: 70 }}>
        <Reason n="19/3" at={neg} color={PAPER.green}>
          <Hand size={34} color={PAPER.ink}>
            bỏ lãi suất âm: <Marker progress={useProgress(y17, 12)}>tăng lãi đầu tiên sau 17 năm</Marker>
          </Hand>
        </Reason>
      </div>
      <Photo src={anh("shibusawa")} at={shib - 10} width={260} height={330} focus="50% 25%" rotate={-2.5} caption="Shibusawa Eiichi" style={{ left: 100, top: 560 }} />
      <div style={{ position: "absolute", top: 600, left: 410, width: 590 }}>
        <Sheet at={notes - 4} rotate={1.2} style={{ padding: "22px 24px", textAlign: "center" }}>
          <Hand size={30} color={PAPER.inkSoft}>
            7/2024 · tiền giấy mới
          </Hand>
          <Big size={68} color={GOLD}>
            10.000 ¥
          </Big>
          <Hand size={30} color={PAPER.ink} at={shib}>
            in hình Shibusawa Eiichi
          </Hand>
        </Sheet>
      </div>
      <div style={{ position: "absolute", top: 1000, left: 100, right: 70, display: "flex", flexDirection: "column", gap: 14, alignItems: "flex-start" }}>
        <Chip at={usa} kind="con" size={32}>
          <Flag c="us" size={40} at={usa} style={{ marginRight: 10 }} />
          lãi suất Mỹ vẫn cao hơn nhiều → tiền chảy khỏi yên
        </Chip>
        <Chip at={low} kind="con" size={34}>
          7/2024: 161 ¥ = 1 $, thấp nhất 37,5 năm
        </Chip>
      </div>
      <Source>nippon.com 28/03/2024; Wikipedia &quot;Japanese yen&quot;, &quot;Lost Decades&quot; · Ảnh: chân dung Shibusawa (PD)</Source>
      <WordCaption />
      <Sfx name="buoc-1.wav" at={neg - 4} volume={0.5} />
      <Sfx name="da-quang.wav" at={y17} volume={0.35} />
      <Sfx name="lat-the.wav" at={notes - 4} volume={0.45} />
      <Sfx name="lat-the.wav" at={shib - 10} volume={0.35} />
      <Sfx name="lat-the.wav" at={usa - 2} volume={0.3} />
      <Sfx name="bop.wav" dir={LP} at={low} volume={0.4} />
    </Page>
  );
};

const CanThiep: React.FC = () => {
  const frame = useCurrentFrame();
  const cue = useCue();
  const low = cue("164", 70);
  const buy = cue("30 và 31", 130);
  const us = cue("mỹ cùng", 170);
  const rec = cue("15,4", 280);
  const remember = cue("nhớ năm 2011", 330);
  const sold = cue("bán yên", 370);
  const bought = cue("mua yên vì", 430);
  const shake = useImpact(rec + 4, 10);
  const L = interpolate(frame, [sold - 4, sold + 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const R = interpolate(frame, [bought - 4, bought + 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const card = (on: number, year: string, verb: string, why: string, color: string, rot: number) => (
    <div style={{ width: 420, opacity: on, transform: `translateY(${(1 - on) * 20}px) rotate(${rot}deg)` }}>
      <Sheet at={0} rotate={0} tape={false} style={{ padding: "18px 20px", textAlign: "center" }}>
        <Hand size={34} color={PAPER.inkSoft}>
          {year}
        </Hand>
        <Big size={60} color={color}>
          {verb}
        </Big>
        <Hand size={32} color={PAPER.ink}>
          {why}
        </Hand>
      </Sheet>
    </div>
  );
  return (
    <Page n={10}>
      <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px)` }}>
        <Head kicker="Năm 2026" size={86}>
          Nhật, Mỹ <Hi at={us}>cùng ra tay</Hi>
        </Head>
        <div style={{ position: "absolute", top: 400, left: 100, right: 70, display: "flex", flexDirection: "column", gap: 14, alignItems: "flex-start" }}>
          <Chip at={low} kind="con" size={34}>
            7/2026: ≈ 164 ¥ = 1 $, thấp nhất 40 năm
          </Chip>
          <Chip at={buy} size={34}>
            <Flag c="jp" size={42} at={buy} style={{ marginRight: 10 }} />
            30–31/7: Nhật mua yên
          </Chip>
          <Chip at={us} kind="pro" size={34}>
            <Flag c="us" size={42} at={us} style={{ marginRight: 10 }} />
            Mỹ cùng tham gia: lần đầu kể từ 2011
          </Chip>
        </div>
        <div style={{ position: "absolute", top: 700, left: 200, width: 680 }}>
          <Sheet at={rec - 6} rotate={-1} color={PAPER.sticky} tape={false} style={{ padding: "16px 24px", textAlign: "center" }}>
            <Hand size={30} color={PAPER.ink}>
              30/7 – 26/8/2026 · kỷ lục
            </Hand>
            <Big size={78} color={PAPER.red}>
              15,4 nghìn tỷ ¥
            </Big>
          </Sheet>
        </div>
        <div style={{ position: "absolute", top: 990, left: 80, right: 80, display: "flex", justifyContent: "space-between" }}>
          {card(L, "2011", "BÁN yên", "vì yên quá mạnh", PAPER.green, -1.5)}
          {card(R, "2026", "MUA yên", "vì yên quá yếu", PAPER.red, 1.5)}
        </div>
        <Hand size={34} color={PAPER.inkSoft} at={remember} style={{ position: "absolute", top: 940, left: 0, right: 0, textAlign: "center" }}>
          Nhớ năm 2011 chứ?
        </Hand>
      </AbsoluteFill>
      <Source>Korea Times/Reuters 03/08/2026; The Nation/Reuters 30/08/2026; CNN 31/10/2011</Source>
      <WordCaption />
      <Sfx name="bop.wav" dir={LP} at={low} volume={0.4} />
      <Sfx name="lat-the.wav" at={buy - 2} volume={0.3} />
      <Sfx name="lat-the.wav" at={us - 2} volume={0.3} />
      <Sfx name="cop.wav" at={rec + 4} volume={0.5} />
      <Sfx name="lat-the.wav" at={sold - 4} volume={0.4} />
      <Sfx name="lat-the.wav" at={bought - 4} volume={0.4} />
    </Page>
  );
};

const HomNay: React.FC = () => {
  const cue = useCue();
  const rate = cue("1,25", 90);
  const fx = cue("161", 170);
  const vcb = cue("vietcombank", 230);
  const pay = cue("31 triệu", 300);
  const home = cue("gửi về", 360);
  return (
    <Page n={11}>
      <Head kicker="Tháng 12/2026" size={96}>
        <Hi at={fx}>Hôm nay</Hi> thì sao?
      </Head>
      <Photo src={anh("ueda")} at={rate - 30} width={250} height={320} focus="50% 25%" rotate={-2.5} caption="Thống đốc Kazuo Ueda" style={{ left: 90, top: 400 }} />
      <div style={{ position: "absolute", top: 430, left: 390, right: 60, display: "flex", flexDirection: "column", gap: 14, alignItems: "flex-start" }}>
        <Chip at={rate} kind="pro" size={32}>
          lãi suất 1,25%: cao nhất kể từ 1995
        </Chip>
        <Chip at={fx} kind="con" size={32}>
          vậy mà 1 $ vẫn ≈ 161 ¥
        </Chip>
      </div>
      <div style={{ position: "absolute", top: 820, left: 110, width: 860 }}>
        <Sheet at={vcb - 4} rotate={-1} color={PAPER.sticky} tape={false} style={{ padding: "20px 28px" }}>
          <Hand size={30} color={PAPER.inkSoft}>
            <Flag c="vn" size={40} at={vcb} style={{ marginRight: 10 }} />
            Vietcombank 10/12/2026 · mua yên tiền mặt
          </Hand>
          <Big size={70}>155,07 đ / ¥</Big>
          <Hand size={38} color={PAPER.ink} at={pay}>
            200.000 ¥ ≈ <Marker progress={useProgress(pay + 4, 12)}>31 triệu đồng</Marker>
          </Hand>
        </Sheet>
      </div>
      <Hand size={36} color={PAPER.red} at={home} style={{ position: "absolute", top: 1180, left: 130, right: 80 }}>
        Người Việt làm việc ở Nhật: yên yếu → mỗi tháng gửi về ít đi
      </Hand>
      <Source>Korea Times/Reuters 09/12/2026; Equiti; VietnamBiz 10/12/2026, tự tính · Ảnh: Văn phòng Nội các Nhật (CC BY 4.0)</Source>
      <WordCaption />
      <Sfx name="lat-the.wav" at={rate - 30} volume={0.4} />
      <Sfx name="lat-the.wav" at={rate - 2} volume={0.3} />
      <Sfx name="lat-the.wav" at={fx - 2} volume={0.3} />
      <Sfx name="lat-the.wav" at={vcb - 4} volume={0.45} />
      <Sfx name="da-quang.wav" at={pay + 4} volume={0.35} />
      <Sfx name="but-chi.wav" at={home} duration={16} volume={0.25} />
    </Page>
  );
};

const TuongLai: React.FC = () => {
  const cue = useCue();
  const r1 = cue("một là", 40);
  const promise = cue("lời hứa", 250);
  const r2 = cue("hai là", 280);
  const r3 = cue("ba là", 370);
  const coin = cue("lỗ vốn", 520);
  const mine = cue("theo tôi", 640);
  return (
    <Page n={12}>
      <Head kicker="Tương lai" size={96}>
        Ba chuyện <Hi at={r1}>cần theo dõi</Hi>
      </Head>
      <div style={{ position: "absolute", top: 450, left: 100, right: 70, display: "flex", flexDirection: "column", gap: 14 }}>
        <Reason n="1" at={r1} color={PAPER.blue}>
          <Hand size={32} color={PAPER.ink}>
            Lãi suất: 1,5% (12/2026) → 1,75% (cuối 3/2027)
          </Hand>
          <Hand size={28} color={PAPER.red} at={promise}>
            dự báo của nhà phân tích (Reuters), không phải lời hứa
          </Hand>
        </Reason>
        <Reason n="2" at={r2} color={PAPER.blue}>
          <Hand size={32} color={PAPER.ink}>
            Ngân sách: kế hoạch chi tiêu của Thủ tướng Takaichi
          </Hand>
        </Reason>
        <Reason n="3" at={r3} color={PAPER.blue}>
          <Hand size={32} color={PAPER.ink}>
            Yên số: chạy thử từ 2023, chưa quyết phát hành
          </Hand>
        </Reason>
      </div>
      <Photo src={anh("coinwater")} at={coin - 6} width={260} height={180} focus="50% 50%" rotate={-3} style={{ left: 110, top: 930 }} />
      <Hand size={34} color={PAPER.ink} at={coin} style={{ position: "absolute", top: 960, left: 420, right: 70 }}>
        7/2026: đồng 1 yên lỗ vốn được đúc hàng loạt trở lại
      </Hand>
      <div style={{ position: "absolute", top: 1170, left: 120, width: 840 }}>
        <Sheet at={mine - 4} rotate={-1} color={PAPER.sticky} tape={false} style={{ padding: "14px 26px" }}>
          <Hand size={26} color={PAPER.red}>
            Quan điểm cá nhân, không phải khuyến nghị
          </Hand>
          <Hand size={34} color={PAPER.ink}>
            Thời tiền gần như miễn phí đã qua, nhưng <Marker progress={useProgress(mine + 90, 12)}>75 ¥ một đô còn rất xa</Marker>
          </Hand>
        </Sheet>
      </div>
      <Source>Korea Times/Reuters 09/12/2026; Bank of Japan (CBDC); Wikipedia &quot;1 yen coin&quot;</Source>
      <WordCaption />
      <Sfx name="buoc-1.wav" at={r1 - 4} volume={0.5} />
      <Sfx name="buoc-2.wav" at={r2 - 4} volume={0.5} />
      <Sfx name="buoc-3.wav" at={r3 - 4} volume={0.5} />
      <Sfx name="lat-the.wav" at={coin - 6} volume={0.4} />
      <Sfx name="lat-the.wav" at={mine - 4} volume={0.45} />
      <Sfx name="da-quang.wav" at={mine + 90} volume={0.35} />
    </Page>
  );
};

/** Một mốc trên dòng thời gian tổng kết: năm được khoanh tròn, nhãn giấy dán cạnh, nét nối sang mốc sau. */
type Stop = { year: string; label: string; at: number; x: number; y: number; up: boolean; color: string };

const Timeline: React.FC<{ stops: Stop[] }> = ({ stops }) => {
  const frame = useCurrentFrame();
  return (
    <div style={{ position: "absolute", top: 380, left: 60, width: 960, height: 420 }}>
      <svg width={960} height={420} viewBox="0 0 960 420" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        {stops.slice(1).map((s, i) => {
          const a = stops[i];
          const p = interpolate(frame, [s.at - 16, s.at], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          const mx = (a.x + s.x) / 2;
          return <InkPath key={s.year} d={`M${a.x + 48} ${a.y} C ${mx} ${a.y}, ${mx} ${s.y}, ${s.x - 48} ${s.y}`} progress={p} color={PAPER.inkSoft} width={5} />;
        })}
        {stops.map((s) => {
          const ring = interpolate(frame, [s.at, s.at + 14], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          return (
            <g key={s.year} opacity={ring > 0 ? 1 : 0}>
              <ellipse cx={s.x} cy={s.y} rx={52} ry={44} fill={PAPER.sheet} stroke={s.color} strokeWidth={6} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - ring} filter="url(#ink-line)" transform={`rotate(-8 ${s.x} ${s.y})`} />
              <text x={s.x} y={s.y + 11} textAnchor="middle" fontFamily={PAPER.serif} fontWeight={900} fontSize={32} fill={PAPER.ink} style={{ fontVariantNumeric: "tabular-nums" }}>
                {s.year}
              </text>
            </g>
          );
        })}
      </svg>
      {stops.map((s, i) => (
        <Tag key={s.year} s={s} rot={i % 2 ? 3 : -3} />
      ))}
    </div>
  );
};

const Tag: React.FC<{ s: Stop; rot: number }> = ({ s, rot }) => {
  const p = usePop(s.at + 8, 12);
  return (
    <div
      style={{
        position: "absolute",
        left: Math.max(-40, s.x - 100),
        top: s.up ? s.y - 140 : s.y + 56,
        width: 200,
        padding: "8px 10px",
        background: PAPER.sticky,
        boxShadow: "0 8px 12px -8px rgba(40,25,5,0.55)",
        textAlign: "center",
        transform: `rotate(${rot}deg) scale(${p})`,
        opacity: Math.min(1, p * 2),
      }}
    >
      <Hand size={31} color={PAPER.ink} style={{ lineHeight: 1.1 }}>
        {s.label}
      </Hand>
    </div>
  );
};

const Ket: React.FC = () => {
  const frame = useCurrentFrame();
  const cue = useCue();
  const stops: Stop[] = [
    { year: "1871", label: "yên = \"tròn\"", at: cue("1871", 30), x: 70, y: 160, up: true, color: GOLD },
    { year: "1949", label: "360 ¥ = 1 $", at: cue("360", 60), x: 234, y: 290, up: false, color: PAPER.blue },
    { year: "1985", label: "khách sạn Plaza", at: cue("plaza", 90), x: 398, y: 160, up: true, color: PAPER.green },
    { year: "1989", label: "bong bóng vỡ", at: cue("bong bóng", 110), x: 562, y: 290, up: false, color: PAPER.red },
    { year: "2024", label: "bà Watanabe tháo chạy", at: cue("watanabe", 130), x: 726, y: 160, up: true, color: PAPER.red },
    { year: "2026", label: "Nhật + Mỹ can thiệp", at: cue("can thiệp", 160), x: 890, y: 290, up: false, color: PAPER.blue },
  ];
  const q = cue("điều gì", 200);
  const opts = [
    { k: "A", name: "Nhật tăng lãi suất", at: cue("nhật tăng", 260), color: PAPER.blue },
    { k: "B", name: "Mỹ hạ lãi suất", at: cue("mỹ hạ", 300), color: PAPER.green },
    { k: "C", name: "Nhật chi tiêu kỷ luật hơn", at: cue("chính phủ nhật", 340), color: GOLD },
    { k: "D", name: "Cơn hoảng loạn mới", at: cue("hay một", 400), color: PAPER.red },
  ];
  const cmt = cue("bình luận", 470);
  // Bốn lựa chọn hiện ra dưới dòng thời gian khi bắt đầu hỏi người xem
  const ask = cue("còn bạn", 190);
  const k = interpolate(frame, [ask - 6, ask + 10], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <Page n={13}>
      <Head kicker="Đồng yên Nhật" size={84}>
        155 năm <Hi at={cue("khúc quanh", 170)}>đồng yên</Hi>
      </Head>
      <Timeline stops={stops} />
      <div style={{ position: "absolute", top: 810, left: 130, right: 130, opacity: k }}>
        <Hand size={40} color={PAPER.red} style={{ textAlign: "center", marginBottom: 14 }}>
          Điều gì kéo yên mạnh trở lại?
        </Hand>
        <Choices opts={opts} size={36} />
      </div>
      <Source at={cmt}>Quan điểm cá nhân, không phải khuyến nghị đầu tư · Giọng đọc AI</Source>
      <WordCaption />
      {stops.map((s, i) => (
        <React.Fragment key={s.year}>
          {i > 0 ? <Sfx name="but-chi.wav" at={s.at - 16} duration={16} volume={0.22} /> : null}
          <Sfx name="khoanh.wav" at={s.at} volume={0.35} />
          <Sfx name="lat-the.wav" at={s.at + 8} volume={0.25} />
        </React.Fragment>
      ))}
      {opts.map((o, i) => (
        <Sfx key={o.k} name={`go-${i + 1}.wav`} dir={LP} at={o.at - 3} volume={0.4} />
      ))}
      <Sfx name="ting.wav" at={cmt} volume={0.6} />
    </Page>
  );
};

const ORDER = ["hook", "radoi", "neo360", "plaza", "bongbong", "matmat", "truan", "watanabe", "quaydau", "canthiep", "homnay", "tuonglai", "ket"];
const SCENES: Record<string, React.FC> = {
  hook: Hook,
  radoi: RaDoi,
  neo360: Neo360,
  plaza: Plaza,
  bongbong: BongBong,
  matmat: MatMat,
  truan: TruAn,
  watanabe: Watanabe,
  quaydau: QuayDau,
  canthiep: CanThiep,
  homnay: HomNay,
  tuonglai: TuongLai,
  ket: Ket,
};

export const DongYen = makeSeries("mxh/dong-yen", ORDER, SCENES, { ket: 75, tuonglai: 20, canthiep: 20 });
