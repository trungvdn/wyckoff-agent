import React from "react";
import { AbsoluteFill, interpolate, staticFile, useCurrentFrame } from "remotion";
import { PAPER } from "../../paper/look";
import { Hand, InkPath, Marker, Sheet, Stamp, useImpact, usePop, useProgress } from "../../paper/kit";
import { Sfx, Splatter, WordCaption, useCue } from "../../paper/scene";
import { Big, Choices, Chip, Coin, Head, Hi, Milestones, Page, Photo, Reason, Source, makeSeries } from "./dola/kit";

/**
 * "Đồng euro, tập 1: vì sao châu Âu bỏ tiền riêng" (9:16, Sổ tay giấy, giọng Gemini Aoede, không nhạc nền, 8 trang):
 * câu đố mở đầu, con rắn tiền tệ, EMS và Maastricht, Thứ Tư Đen, euro ra đời, những năm đầu, đỉnh 2008, câu hỏi.
 * Lời đọc `scripts/mxh/dong-euro-1/sceneN.txt`, nguồn từng số ở `scripts/mxh/dong-euro-1/nghien-cuu.md`, giọng và ảnh
 * (nguồn, giấy phép ở `anh/nguon-anh.json`) ở `public/mxh/dong-euro-1/`.
 *
 * `MXH-DongEuro1`: video đầy đủ. `MXH-DongEuro1-Mau`: từng trang không có giọng.
 */

export const EURO = PAPER.blue;
const anh = (name: string) => staticFile(`mxh/dong-euro-1/anh/${name}.jpg`);
const LP = "mxh/lam-phat";

const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const cue = useCue();
  const bridge = cue("những cây cầu", 30);
  const people = cue("357", 120);
  const lost = cue("30", 210);
  const broke = cue("mười ba", 290);
  const reveal = cue("đó là", 380);
  const why = cue("vì sao", 440);
  const shake = useImpact(why, 14);
  const dim = interpolate(frame, [why + 5, why + 14], [1, 0.12], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const cover = interpolate(frame, [reveal - 4, reveal + 8], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <Page n={1} crumpled>
      <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px)` }}>
        <AbsoluteFill style={{ opacity: dim }}>
          <Head kicker="Câu đố tiền tệ" size={96}>
            Đồng tiền
            <br />
            <Hi at={reveal + 4}>không quốc gia</Hi>
          </Head>
          <div style={{ position: "absolute", top: 470, left: 110, right: 70, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 16 }}>
            <Chip at={bridge}>cây cầu in trên tờ tiền: không có thật</Chip>
            <Chip at={people}>357 triệu người · 21 nước dùng chung</Chip>
            <Chip at={lost} kind="con">
              chưa đầy 2 năm: mất gần 30% so với đô la
            </Chip>
            <Chip at={broke} kind="con">
              13 tuổi: suýt tan vỡ
            </Chip>
          </div>
          <div style={{ position: "absolute", top: 860, left: 170, width: 740, height: 420 }}>
            <Photo src={anh("euronotes")} at={bridge - 6} width={740} height={420} bare fit="cover" focus="50% 50%" rotate={-1.5} style={{ left: 0, top: 0 }} />
            <div
              style={{
                position: "absolute",
                inset: -6,
                background: PAPER.sheet,
                opacity: cover * useProgress(bridge - 6, 8),
                transform: "rotate(-1.5deg)",
                boxShadow: "0 16px 26px -16px rgba(40,25,5,0.6)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Big size={210} color={PAPER.inkSoft}>
                ?
              </Big>
            </div>
          </div>
        </AbsoluteFill>
        <Splatter at={why} color={PAPER.red} cx={540} cy={1080} />
        <Stamp at={why} size={110} rotate={-6} style={{ left: 250, top: 990, width: 580 }}>
          VÌ SAO?
        </Stamp>
      </AbsoluteFill>
      <Source>EC 28/01/2026 (21 nước, 357 triệu); RTE/AFP (1,17 → 0,823 USD) · Ảnh: PawełMM (CC BY-SA 3.0)</Source>
      <WordCaption />
      {[bridge, people, lost, broke].map((a) => (
        <Sfx key={a} name="lat-the.wav" at={a - 2} volume={0.35} />
      ))}
      <Sfx name="lat-the.wav" at={reveal - 4} volume={0.6} />
      <Sfx name="cop.wav" at={why + 4} />
    </Page>
  );
};

const ConRan: React.FC = () => {
  const frame = useCurrentFrame();
  const cue = useCue();
  const coins = cue("mác", 60);
  const y71 = cue("1971", 150);
  const snake = cue("con rắn", 230);
  const fr74 = cue("1974", 330);
  const fr76 = cue("1976", 380);
  const y77 = cue("1977", 430);
  const draw = useProgress(snake, 30);
  // khúc "franc Pháp" rụng năm 1974, gắn lại, rụng lần nữa năm 1976
  const off1 = interpolate(frame, [fr74, fr74 + 8, fr74 + 30, fr74 + 38], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const off2 = interpolate(frame, [fr76, fr76 + 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const off = Math.max(off1, off2);
  const dm = useProgress(y77, 12);
  const body = "M70 150 C 170 60, 260 240, 360 150 S 560 60, 660 150 S 840 240, 900 150";
  return (
    <Page n={2}>
      <Head kicker="Thập niên 1970" size={96}>
        Mỗi nước
        <br />
        <Hi at={coins + 10}>một đồng tiền</Hi>
      </Head>
      <div style={{ position: "absolute", top: 450, left: 100, right: 70, display: "flex", gap: 26, alignItems: "center" }}>
        {[
          ["DM", "mác Đức"],
          ["FRF", "franc Pháp"],
          ["ITL", "lia Ý"],
          ["…", "hơn chục đồng"],
        ].map(([t, s], i) => {
          const p = usePop(coins + i * 6, 12);
          return (
            <div key={t} style={{ transform: `scale(${p}) rotate(${(i % 2 ? 1 : -1) * 6}deg)`, opacity: Math.min(1, p * 2) }}>
              <Coin size={190} text={t} sub={s} color={i === 0 ? "#D9C27A" : "#B9BDC2"} />
            </div>
          );
        })}
      </div>
      <Hand size={36} color={PAPER.red} at={y71} style={{ position: "absolute", top: 690, left: 120, right: 80 }}>
        1971: Mỹ thôi đổi đô la ra vàng → chiếc neo chung lung lay
      </Hand>
      <div style={{ position: "absolute", top: 780, left: 60, width: 960 }}>
        <Sheet at={snake - 6} rotate={-0.8} style={{ padding: "26px 30px 18px" }}>
          <Hand size={32} color={PAPER.inkSoft}>
            1972: &quot;con rắn tiền tệ&quot;, hẹn không lệch nhau quá xa
          </Hand>
          <svg width={900} height={280} viewBox="0 0 960 280" style={{ overflow: "visible" }}>
            <InkPath d={body} progress={draw} color={PAPER.green} width={34} />
            <circle cx={900} cy={150} r={26} fill={PAPER.green} opacity={draw > 0.95 ? 1 : 0} />
            <circle cx={910} cy={140} r={5} fill={PAPER.sheet} opacity={draw > 0.95 ? 1 : 0} />
            {/* khúc franc Pháp */}
            <g transform={`translate(${off * 40} ${off * 120}) rotate(${off * 24} 430 140)`} opacity={draw > 0.4 ? 1 : 0}>
              <rect x={380} y={110} width={110} height={60} rx={14} fill="#B9BDC2" stroke={PAPER.ink} strokeWidth={4} filter="url(#ink-line)" />
              <text x={435} y={152} textAnchor="middle" fontFamily={PAPER.serif} fontWeight={900} fontSize={30} fill={PAPER.ink}>
                FRF
              </text>
            </g>
            <g opacity={dm}>
              <rect x={810} y={100} width={130} height={60} rx={14} fill="#D9C27A" stroke={PAPER.ink} strokeWidth={4} filter="url(#ink-line)" />
              <text x={875} y={142} textAnchor="middle" fontFamily={PAPER.serif} fontWeight={900} fontSize={32} fill={PAPER.ink}>
                DM
              </text>
            </g>
          </svg>
        </Sheet>
      </div>
      <div style={{ position: "absolute", top: 1190, left: 100, right: 70, display: "flex", flexDirection: "column", gap: 12 }}>
        <Reason n="1974·76" at={fr74} color={PAPER.red}>
          <Hand size={34} color={PAPER.ink}>
            franc Pháp rời đi, quay lại, rồi lại rời
          </Hand>
        </Reason>
        <Reason n="1977" at={y77} color={PAPER.inkSoft}>
          <Hand size={34} color={PAPER.ink}>
            còn lại: <Marker progress={useProgress(y77 + 10, 12)}>vùng mác Đức</Marker> + vài đồng nhỏ
          </Hand>
        </Reason>
      </div>
      <Source>Nguồn: Wikipedia &quot;Snake in the tunnel&quot;; Liên minh châu Âu, History and purpose of the euro</Source>
      <WordCaption />
      {[0, 1, 2, 3].map((i) => (
        <Sfx key={i} name="lat-the.wav" at={coins + i * 6} volume={0.25} />
      ))}
      <Sfx name="but-chi.wav" at={snake} duration={30} volume={0.3} />
      <Sfx name="bop.wav" dir={LP} at={fr74 + 2} volume={0.45} />
      <Sfx name="bop.wav" dir={LP} at={fr76 + 2} volume={0.45} />
      <Sfx name="da-quang.wav" at={y77 + 10} volume={0.35} />
    </Page>
  );
};

const Maastricht: React.FC = () => {
  const cue = useCue();
  const ems = cue("1979", 40);
  const del = cue("delors", 140);
  const treaty = cue("maastricht", 230);
  const c1 = cue("thâm hụt", 330);
  const c2 = cue("nợ công", 390);
  const c3 = cue("lạm phát", 450);
  const rule = cue("muốn dùng", 560);
  const paper = cue("ít nhất", 640);
  return (
    <Page n={3}>
      <Head kicker="Lần thử hai" size={96}>
        Luật <Hi at={c1}>vào cửa</Hi>
      </Head>
      <div style={{ position: "absolute", top: 400, left: 100, right: 70, display: "flex", flexDirection: "column", gap: 12 }}>
        <Reason n="1979" at={ems} color={PAPER.blue}>
          <Hand size={34} color={PAPER.ink}>
            Hệ thống Tiền tệ châu Âu: biên độ ±2,25%
          </Hand>
        </Reason>
        <Reason n="1989" at={del} color={PAPER.blue}>
          <Hand size={34} color={PAPER.ink}>
            Báo cáo Delors: lộ trình 3 bước tới tiền chung
          </Hand>
        </Reason>
      </div>
      <Photo src={anh("maastricht")} at={treaty - 4} width={330} height={210} focus="50% 50%" rotate={2.5} caption="Bản Hiệp ước Maastricht" style={{ left: 680, top: 700 }} />
      <div style={{ position: "absolute", top: 720, left: 90, width: 560 }}>
        <Sheet at={treaty - 4} rotate={-1.2} style={{ padding: "26px 30px 18px" }}>
          <Hand size={32} color={PAPER.red}>
            Maastricht · 2/1992
          </Hand>
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 8, alignItems: "flex-start" }}>
            <Chip at={c1} size={32}>
              thâm hụt ≤ 3% GDP
            </Chip>
            <Chip at={c2} size={32}>
              nợ công ≤ 60% GDP
            </Chip>
            <Chip at={c3} size={32}>
              lạm phát ≤ +1,5 điểm %
            </Chip>
          </div>
        </Sheet>
      </div>
      <div style={{ position: "absolute", top: 1200, left: 130, width: 820 }}>
        <Sheet at={rule - 4} rotate={1} color={PAPER.sticky} tape={false} style={{ padding: "20px 28px", textAlign: "center" }}>
          <Hand size={42} color={PAPER.ink}>
            Dùng chung tiền = giữ kỷ luật chung
          </Hand>
          <Hand size={38} color={PAPER.red} at={paper} style={{ marginTop: 4 }}>
            <Marker progress={useProgress(paper + 4, 12)}>…ít nhất là trên giấy</Marker>
          </Hand>
        </Sheet>
      </div>
      <Source>Nguồn: Wikipedia &quot;Euro convergence criteria&quot;; Liên minh châu Âu · Ảnh: European Commission (CC BY 3.0)</Source>
      <WordCaption />
      <Sfx name="buoc-1.wav" at={ems - 4} volume={0.5} />
      <Sfx name="buoc-2.wav" at={del - 4} volume={0.5} />
      <Sfx name="lat-the.wav" at={treaty - 4} volume={0.45} />
      {[c1, c2, c3].map((a, i) => (
        <Sfx key={a} name={`buoc-${i + 1}.wav`} at={a - 2} volume={0.4} />
      ))}
      <Sfx name="lat-the.wav" at={rule - 4} volume={0.45} />
      <Sfx name="da-quang.wav" at={paper + 4} volume={0.4} />
    </Page>
  );
};

const ThuTuDen: React.FC = () => {
  const frame = useCurrentFrame();
  const cue = useCue();
  const sell = cue("bán tháo", 120);
  const r12 = cue("12", 190);
  const r15 = cue("15", 260);
  const fail = cue("vẫn không", 300);
  const seven = cue("bảy giờ", 330);
  const soros = cue("soros", 390);
  const italy = cue("ý cũng", 470);
  const lesson = cue("bài học", 510);
  const shake = useImpact(seven + 2, 14);
  const P = (a: number) => useProgress(a, 12);
  const step = (x: number, h: number, label: string, time: string, at: number, color: string) => (
    <g opacity={P(at)}>
      <rect x={x} y={300 - h * P(at)} width={170} height={h * P(at)} fill={color} opacity={0.85} rx={4} filter="url(#ink-line)" />
      <text x={x + 85} y={286 - h * P(at)} textAnchor="middle" fontFamily={PAPER.serif} fontWeight={900} fontSize={52} fill={color} style={{ fontVariantNumeric: "tabular-nums" }}>
        {label}
      </text>
      <text x={x + 85} y={344} textAnchor="middle" fontFamily={PAPER.hand} fontSize={30} fill={PAPER.ink}>
        {time}
      </text>
    </g>
  );
  const cross = interpolate(frame, [fail, fail + 10], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <Page n={4}>
      <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px)` }}>
        <Head kicker="16/9/1992" size={104}>
          <Hi at={seven + 6}>Thứ Tư Đen</Hi>
        </Head>
        <Hand size={36} color={PAPER.inkSoft} at={sell} style={{ position: "absolute", top: 345, left: 140, right: 80 }}>
          Giới đầu cơ bán tháo đồng bảng Anh
        </Hand>
        <div style={{ position: "absolute", top: 410, left: 80, width: 920 }}>
          <Sheet at={sell} rotate={-0.8} style={{ padding: "24px 30px 14px" }}>
            <Hand size={32} color={PAPER.inkSoft}>
              Lãi suất cơ bản của Anh trong một ngày
            </Hand>
            <svg width={840} height={360} viewBox="0 0 840 360" style={{ overflow: "visible" }}>
              <line x1={20} y1={300} x2={820} y2={300} stroke={PAPER.ink} strokeWidth={3} />
              {step(40, 120, "10%", "sáng", sell, PAPER.inkSoft)}
              {step(320, 150, "12%", "10:30", r12, PAPER.red)}
              {step(600, 190, "15%?", "hứa", r15, PAPER.red)}
              <InkPath d="M590 90 L 790 300" progress={cross} color={PAPER.ink} width={8} />
              <InkPath d="M790 90 L 590 300" progress={cross} color={PAPER.ink} width={8} />
            </svg>
          </Sheet>
        </div>
        <Photo src={anh("soros")} at={soros - 4} width={300} height={230} focus="50% 30%" rotate={-2.5} caption="George Soros (ảnh 2011)" style={{ left: 640, top: 900 }} />
        <div style={{ position: "absolute", top: 920, left: 100, width: 500, display: "flex", flexDirection: "column", gap: 12, alignItems: "flex-start" }}>
          <Chip at={seven} kind="con" size={32}>
            19:00: Anh rời cơ chế tỷ giá
          </Chip>
          <Chip at={soros} size={32}>
            Soros: ≈ 1 tỷ bảng (ước tính)
          </Chip>
          <Chip at={italy} kind="con" size={32}>
            Ý cũng tạm rời
          </Chip>
        </div>
        <div style={{ position: "absolute", top: 1240, left: 130, width: 820 }}>
          <Sheet at={lesson - 4} rotate={1} color={PAPER.sticky} tape={false} style={{ padding: "18px 26px", textAlign: "center" }}>
            <Hand size={40} color={PAPER.ink}>
              Neo lỏng → dễ bị tấn công → <Marker progress={useProgress(lesson + 40, 12)}>bỏ hẳn tiền riêng</Marker>
            </Hand>
          </Sheet>
        </div>
      </AbsoluteFill>
      <Source>Nguồn: Wikipedia &quot;Black Wednesday&quot;; Banco de España · Ảnh: World Economic Forum (CC BY-SA 2.0)</Source>
      <WordCaption />
      <Sfx name="lat-the.wav" at={sell} volume={0.45} />
      <Sfx name="ke-thuoc.wav" at={r12} duration={14} volume={0.3} />
      <Sfx name="ke-thuoc.wav" at={r15} duration={14} volume={0.3} />
      <Sfx name="but-chi.wav" at={fail} duration={12} volume={0.3} />
      <Sfx name="bop.wav" dir={LP} at={seven + 2} volume={0.5} />
      <Sfx name="lat-the.wav" at={soros - 4} volume={0.4} />
      <Sfx name="lat-the.wav" at={italy - 2} volume={0.3} />
      <Sfx name="lat-the.wav" at={lesson - 4} volume={0.45} />
      <Sfx name="da-quang.wav" at={lesson + 40} volume={0.4} />
    </Page>
  );
};

const RaDoi: React.FC = () => {
  const cue = useCue();
  const born = cue("11", 60);
  const lock = cue("khóa", 150);
  const dm = cue("1,95583", 200);
  const fr = cue("6,55957", 260);
  const it = cue("1.936,27", 310);
  const fail = cue("trượt", 400);
  const y01 = cue("2001", 450);
  const gs = cue("goldman", 500);
  const later = cue("tập sau", 640);
  const P = (a: number) => useProgress(a, 10);
  const row = (code: string, v: string, name: string, at: number) => (
    <div style={{ display: "flex", alignItems: "baseline", gap: 18, opacity: P(at), transform: `translateX(${(1 - P(at)) * 30}px)` }}>
      <Big size={44} color={EURO}>
        1 €
      </Big>
      <Big size={44} color={PAPER.inkSoft}>
        =
      </Big>
      <Big size={58}>{v}</Big>
      <Hand size={36} color={PAPER.ink}>
        {name}
      </Hand>
      <Hand size={26} color={PAPER.inkSoft}>
        {code}
      </Hand>
    </div>
  );
  return (
    <Page n={5}>
      <Head kicker="1/1/1999" size={96}>
        Euro ra đời
        <br />
        <Hi at={born}>ở 11 nước</Hi>
      </Head>
      <div style={{ position: "absolute", top: 470, left: 80, width: 920 }}>
        <Sheet at={born + 10} rotate={-0.8} style={{ padding: "28px 34px 20px" }}>
          <Hand size={32} color={PAPER.inkSoft}>
            mới là tiền ghi sổ, chưa có tờ tiền nào
          </Hand>
          <Hand size={32} color={PAPER.red} at={lock}>
            Tỷ giá khóa vĩnh viễn
          </Hand>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 6 }}>
            {row("DEM", "1,95583", "mác Đức", dm)}
            {row("FRF", "6,55957", "franc Pháp", fr)}
            {row("ITL", "1.936,27", "lia Ý", it)}
          </div>
        </Sheet>
      </div>
      <div style={{ position: "absolute", top: 930, left: 100, right: 70, display: "flex", flexDirection: "column", gap: 12, alignItems: "flex-start" }}>
        <Chip at={fail} kind="con">
          1998: Hy Lạp nộp đơn nhưng trượt
        </Chip>
        <Chip at={y01}>2001: Hy Lạp được vào</Chip>
      </div>
      <div style={{ position: "absolute", top: 1130, left: 120, width: 840 }}>
        <Sheet at={gs - 4} rotate={1.2} color={PAPER.sticky} tape={false} style={{ padding: "20px 28px" }}>
          <Hand size={36} color={PAPER.ink}>
            Hoán đổi tiền tệ với Goldman Sachs: <b>bị cho là</b> giúp che bớt nợ. Goldman: hợp pháp, nhưng lẽ ra phải minh bạch hơn.
          </Hand>
          <Hand size={36} color={PAPER.red} at={later} style={{ textAlign: "right", marginTop: 4 }}>
            <Marker progress={useProgress(later + 4, 12)}>→ quay lại ở tập 2</Marker>
          </Hand>
        </Sheet>
      </div>
      <Source>Nguồn: ECB; Wikipedia &quot;Euro&quot;, &quot;Euro convergence criteria&quot;; MercoPress 22/02/2010</Source>
      <WordCaption />
      <Sfx name="lat-the.wav" at={born + 10} volume={0.45} />
      {[dm, fr, it].map((a, i) => (
        <Sfx key={a} name={`buoc-${i + 1}.wav`} at={a - 2} volume={0.4} />
      ))}
      <Sfx name="lat-the.wav" at={fail - 2} volume={0.35} />
      <Sfx name="lat-the.wav" at={y01 - 2} volume={0.35} />
      <Sfx name="lat-the.wav" at={gs - 4} volume={0.45} />
      <Sfx name="da-quang.wav" at={later + 4} volume={0.4} />
    </Page>
  );
};

const NhungNamDau: React.FC = () => {
  const cue = useCue();
  const a117 = cue("1,17", 60);
  const a82 = cue("82", 110);
  const cash = cue("2002", 160);
  const teuro = cue("teuro", 210);
  const woty = cue("từ của năm", 290);
  const kalina = cue("kalina", 380);
  const spijk = cue("spijkenisse", 520);
  const real = cue("xây thật", 560);
  const shake = useImpact(teuro + 2, 10);
  return (
    <Page n={6}>
      <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px)` }}>
        <Head kicker="Những năm đầu" size={96}>
          <Hi at={20}>Không suôn sẻ</Hi>
        </Head>
        <div style={{ position: "absolute", top: 390, left: 80, width: 470 }}>
          <Sheet at={a117 - 4} rotate={-1.2} style={{ padding: "20px 22px 10px" }}>
            <Hand size={28} color={PAPER.inkSoft}>
              Đô la Mỹ cho 1 euro
            </Hand>
            <svg width={420} height={230} viewBox="0 0 420 230" style={{ overflow: "visible" }}>
              <Milestones
                pts={[
                  { x: 50, y: 60, label: "1,17 · 12/1998", at: a117 },
                  { x: 360, y: 180, label: "0,82 · 10/2000", at: a82, color: PAPER.red, below: false },
                ]}
              />
            </svg>
          </Sheet>
        </div>
        <div style={{ position: "absolute", top: 400, left: 590, width: 420 }}>
          <Sheet at={teuro - 4} rotate={1.5} style={{ padding: "18px 22px", textAlign: "center" }}>
            <Hand size={28} color={PAPER.inkSoft}>
              1/1/2002: tiền mặt euro
            </Hand>
            <Big size={78} color={PAPER.red} style={{ transform: "rotate(-4deg)", margin: "6px 0" }}>
              TEURO
            </Big>
            <Hand size={30} color={PAPER.ink}>
              teuer = đắt
            </Hand>
            <Hand size={30} color={PAPER.ink} at={woty}>
              <Marker progress={useProgress(woty + 4, 12)}>Từ của năm 2002</Marker>
            </Hand>
          </Sheet>
        </div>
        <Hand size={34} color={PAPER.ink} at={kalina} style={{ position: "absolute", top: 820, left: 120, right: 80 }}>
          Robert Kalina vẽ cầu theo phong cách kiến trúc, không phải cầu có thật: không nước nào được ưu ái
        </Hand>
        <Photo src={anh("cau200")} at={spijk - 4} width={600} height={330} focus="50% 55%" rotate={-1.5} caption="Cầu 200 € ở Spijkenisse, Hà Lan (2015)" style={{ left: 110, top: 990 }} />
        <div style={{ position: "absolute", top: 1060, left: 740, width: 260 }}>
          <Sheet at={real - 2} rotate={3} color={PAPER.sticky} tape={false} style={{ padding: "16px 18px", textAlign: "center" }}>
            <Big size={56} color={PAPER.green}>
              7 cầu
            </Big>
            <Hand size={28} color={PAPER.ink}>
              xây thật 2011–2013
            </Hand>
          </Sheet>
        </div>
      </AbsoluteFill>
      <Source>RTE/AFP; GfdS qua wissen.de; Euronews 27/07/2026 · Ảnh: Roel van Deursen (CC BY 2.0)</Source>
      <WordCaption />
      <Sfx name="but-chi.wav" at={a82 - 14} duration={16} volume={0.3} />
      <Sfx name="cop.wav" at={teuro + 2} volume={0.7} />
      <Sfx name="da-quang.wav" at={woty + 4} volume={0.35} />
      <Sfx name="lat-the.wav" at={spijk - 4} volume={0.45} />
      <Sfx name="lat-the.wav" at={real - 2} volume={0.4} />
    </Page>
  );
};

const HoangKim: React.FC = () => {
  const cue = useCue();
  const top = cue("1,60", 70);
  const x2 = cue("gần gấp đôi", 150);
  const won = cue("tưởng", 210);
  const crisis = cue("khủng hoảng", 260);
  const bill = cue("hóa đơn", 320);
  const frame = useCurrentFrame();
  const ring = interpolate(frame, [top + 6, top + 24], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <Page n={7}>
      <Head kicker="Tháng 7/2008" size={100}>
        Thời <Hi at={top}>hoàng kim</Hi>
      </Head>
      <div style={{ position: "absolute", top: 420, left: 70, width: 940 }}>
        <Sheet at={6} rotate={-0.8} style={{ padding: "24px 26px 10px" }}>
          <Hand size={30} color={PAPER.inkSoft}>
            Đô la Mỹ cho 1 euro
          </Hand>
          <svg width={880} height={470} viewBox="0 0 880 470" style={{ overflow: "visible" }}>
            <line x1={20} y1={330} x2={860} y2={330} stroke={PAPER.rule} strokeWidth={3} strokeDasharray="10 10" />
            <text x={860} y={320} textAnchor="end" fontFamily={PAPER.hand} fontSize={26} fill={PAPER.inkSoft}>
              1 đô
            </text>
            <Milestones
              pts={[
                { x: 60, y: 270, label: "1,17 · 1998", at: 8 },
                { x: 250, y: 420, label: "0,82 · 2000", at: 20, below: true, color: PAPER.red },
                { x: 760, y: 90, label: "1,60 · 7/2008", at: top, color: PAPER.green },
              ]}
            />
            <ellipse cx={760} cy={90} rx={90} ry={52} fill="none" stroke={PAPER.red} strokeWidth={5} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - ring} filter="url(#ink-line)" />
            <text x={470} y={200} textAnchor="middle" fontFamily={PAPER.hand} fontSize={44} fill={PAPER.green} opacity={useProgress(x2, 10)}>
              gần ×2 trong 8 năm
            </text>
          </svg>
        </Sheet>
      </div>
      <Hand size={40} color={PAPER.ink} at={won} style={{ position: "absolute", top: 1010, left: 140, right: 80 }}>
        Châu Âu tưởng đã thắng…
      </Hand>
      <div style={{ position: "absolute", top: 1100, left: 130, width: 820 }}>
        <Sheet at={crisis - 4} rotate={1.2} color={PAPER.sticky} tape={false} style={{ padding: "20px 28px" }}>
          <Hand size={38} color={PAPER.ink}>
            2008: khủng hoảng tài chính toàn cầu
          </Hand>
          <Hand size={40} color={PAPER.red} at={bill}>
            → <Marker progress={useProgress(bill + 4, 12)}>hóa đơn sắp được gửi tới</Marker>
          </Hand>
        </Sheet>
      </div>
      <Source>Nguồn: RTE/AFP 05/07/2022 (đỉnh kỷ lục 1,6038 USD, 7/2008)</Source>
      <WordCaption />
      <Sfx name="but-chi.wav" at={top - 14} duration={16} volume={0.3} />
      <Sfx name="khoanh.wav" at={top + 6} volume={0.4} />
      <Sfx name="lat-the.wav" at={crisis - 4} volume={0.45} />
      <Sfx name="da-quang.wav" at={bill + 4} volume={0.4} />
    </Page>
  );
};

const Ket: React.FC = () => {
  const cue = useCue();
  const sum = cue("1,60", 120);
  const bill = cue("tấm hóa đơn", 170);
  const q = cue("vì sao", 260);
  const opts = [
    { k: "A", name: "Buôn bán, đi lại dễ hơn", at: cue("để buôn", 340), color: PAPER.green },
    { k: "B", name: "Tránh bị đầu cơ tấn công", at: cue("để không", 390), color: PAPER.red },
    { k: "C", name: "Gắn kết châu Âu chặt hơn", at: cue("để gắn", 450), color: EURO },
    { k: "D", name: "Đủ nặng ký cạnh đô la", at: cue("hay để", 500), color: "#C99A1E" },
  ];
  const cmt = cue("bình luận", 560);
  return (
    <Page n={8}>
      <Head kicker="Tập 1 · Đồng euro" size={84}>
        Vì sao bỏ
        <br />
        <Hi at={q}>tiền riêng?</Hi>
      </Head>
      <div style={{ position: "absolute", top: 400, left: 130, width: 820, opacity: useProgress(sum - 30, 10) }}>
        <Sheet at={sum - 30} rotate={-1} color={PAPER.sticky} tape={false} style={{ padding: "14px 24px", textAlign: "center" }}>
          <Hand size={34} color={PAPER.ink}>
            Tập 2: <Marker progress={useProgress(bill, 12)}>tấm hóa đơn</Marker> đang chờ
          </Hand>
        </Sheet>
      </div>
      <div style={{ position: "absolute", top: 560, left: 120, right: 120 }}>
        <Choices opts={opts} size={46} />
      </div>
      <Hand size={52} color={PAPER.ink} at={cmt} style={{ position: "absolute", top: 1250, left: 0, right: 0, textAlign: "center" }}>
        <Marker progress={useProgress(cmt + 4, 12)}>Bình luận A, B, C hay D</Marker> ↓
      </Hand>
      <Source at={cmt}>Quan điểm cá nhân, không phải khuyến nghị đầu tư · Giọng đọc AI</Source>
      <WordCaption />
      <Sfx name="lat-the.wav" at={sum - 30} volume={0.4} />
      {opts.map((o, i) => (
        <Sfx key={o.k} name={`go-${i + 1}.wav`} dir={LP} at={o.at - 3} volume={0.4} />
      ))}
      <Sfx name="ting.wav" at={cmt} volume={0.6} />
    </Page>
  );
};

const ORDER = ["hook", "conran", "maastricht", "thutuden", "radoi", "nhungnamdau", "hoangkim", "ket"];
const SCENES: Record<string, React.FC> = {
  hook: Hook,
  conran: ConRan,
  maastricht: Maastricht,
  thutuden: ThuTuDen,
  radoi: RaDoi,
  nhungnamdau: NhungNamDau,
  hoangkim: HoangKim,
  ket: Ket,
};

export const DongEuro1 = makeSeries("mxh/dong-euro-1", ORDER, SCENES, { ket: 75, nhungnamdau: 20, hoangkim: 20 });
