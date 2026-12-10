import React from "react";
import { BookOpen, Gamepad2, LineChart } from "lucide-react";
import { AbsoluteFill, CalculateMetadataFunction, Html5Audio, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { PAPER } from "../../paper/look";
import { Hand, InkPath, Marker, PaperLogo, PaperPage, Sheet, Stamp, Tape, useImpact, usePop, useProgress } from "../../paper/kit";
import { Kicker, SceneTimingProvider, Sfx, Splatter, Title, WordCaption, useCue } from "../../paper/scene";
import { getAudioDurationInSeconds } from "@remotion/media-utils";
import type { WordTiming } from "../../lib/captions";
import { HieuQua, HocPhi, ThieuSot } from "./NguoiMoiCanh";

/**
 * Video mạng xã hội "Nhà đầu tư mới" (9:16, phong cách Sổ tay giấy, giọng Gemini Aoede): người mới thua lỗ vì thiếu kiến
 * thức, kỹ năng, kỷ luật -> ba bước học, luyện, thực hành bằng tiền ảo -> vì sao hiệu quả -> Paper2Pro -> lời mời đăng ký.
 * Kịch bản, mốc âm thanh, script tạo âm thanh và chụp giao diện ở `scripts/mxh/nguoi-moi/`; giọng đọc, thời gian từng
 * từ, ảnh giao diện, hiệu ứng âm thanh ở `public/mxh/nguoi-moi/`. Số liệu là giả định; không nêu mã cổ phiếu (ảnh giao
 * diện chỉ có mã DEMO, đã cắt bỏ dải chỉ số thị trường). Cảnh 2, 3, 5 ở `NguoiMoiCanh.tsx`.
 *
 * `MXH-NguoiMoi`: video đầy đủ. `MXH-NguoiMoi-Mau`: từng cảnh không có giọng (ảnh tĩnh, mốc hình dự phòng).
 */

export type NguoiMoiScene = "hook" | "thieu" | "hocphi" | "steps" | "hieuqua" | "brand" | "outro";
export type NguoiMoiPreviewProps = { scene: NguoiMoiScene };

/** Độ dài cảnh (khung, 30 khung/giây). */
export const NGUOI_MOI_FRAMES: Record<NguoiMoiScene, number> = { hook: 150, thieu: 520, hocphi: 180, steps: 600, hieuqua: 380, brand: 340, outro: 260 };

/* ----------------------------------------------------------------------------------------------------------------- */
/* Cảnh 1: Hook 5 giây. Giây thứ 2 mộc đỏ "-30% TÀI KHOẢN" đập xuống trang sổ (tiếng Cộp), trang rung.               */
/* ----------------------------------------------------------------------------------------------------------------- */

const STAMP_AT = 56; // mộc chạm giấy ở khung 61 (khoảng 2,0 giây)

const Hook: React.FC = () => {
  const line = useProgress(4, 46);
  const notes = [useProgress(16, 8), useProgress(28, 8), useProgress(40, 8)];
  const title = usePop(0, 16);
  const shake = useImpact(STAMP_AT, 18);
  const why = useProgress(92, 12);
  const dim = interpolate(useCurrentFrame(), [STAMP_AT + 5, STAMP_AT + 14], [1, 0.32], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const pts = "M30 300 C 80 290, 110 250, 160 236 S 240 160, 300 118 C 330 100, 350 112, 372 150 S 430 214, 470 230 C 520 250, 545 238, 580 270 S 660 330, 700 352 C 730 368, 760 372, 790 380";
  return (
    <PaperPage crumpled page="trang 1">
      <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px)` }}>
        <div style={{ position: "absolute", top: 180, left: 140, right: 80, transform: `translateY(${(1 - title) * 40}px)`, opacity: Math.min(1, title * 1.5) }}>
          <Kicker>Nhật ký 3 tháng đầu tiên</Kicker>
          <div style={{ height: 24 }} />
          <Title size={138}>
            Mới chơi
            <br />
            3 tháng...
          </Title>
        </div>

        <div style={{ position: "absolute", top: 610, left: 92, width: 900 }}>
          <Sheet at={2} rotate={-2.2} style={{ padding: "54px 30px 30px" }}>
            <svg width={840} height={470} viewBox="0 0 840 470" style={{ overflow: "visible", opacity: dim }}>
              <InkPath d="M20 20 L 22 430 L 820 432" progress={useProgress(2, 10)} width={4} color={PAPER.inkSoft} />
              <line x1={22} y1={250} x2={820} y2={250} stroke={PAPER.inkSoft} strokeWidth={3} strokeDasharray="10 12" opacity={0.5} />
              <text x={700} y={236} fontFamily={PAPER.hand} fontSize={30} fill={PAPER.inkSoft}>
                vốn ban đầu
              </text>
              <InkPath d={pts} progress={line} color={PAPER.ink} width={8} />
              <g opacity={notes[0]}>
                <InkPath d="M250 64 Q 280 70, 292 100" progress={notes[0]} color={PAPER.blue} width={4} />
                <text x={70} y={56} fontFamily={PAPER.hand} fontSize={36} fill={PAPER.blue}>
                  mua vì nhóm chat hô
                </text>
              </g>
              <g opacity={notes[1]}>
                <InkPath d="M560 200 Q 540 230, 520 244" progress={notes[1]} color={PAPER.blue} width={4} />
                <text x={520} y={190} fontFamily={PAPER.hand} fontSize={36} fill={PAPER.blue}>
                  gồng lỗ
                </text>
              </g>
              <g opacity={notes[2]}>
                <circle cx={790} cy={380} r={26} fill="none" stroke={PAPER.red} strokeWidth={5} filter="url(#ink-line)" />
                <text x={640} y={415} fontFamily={PAPER.hand} fontSize={36} fill={PAPER.red}>
                  bán đáy
                </text>
              </g>
            </svg>
          </Sheet>
        </div>
        <Splatter at={STAMP_AT} color={PAPER.red} cx={560} cy={880} />
        <Stamp at={STAMP_AT} size={116} rotate={-11} style={{ left: 150, top: 720, width: 780, mixBlendMode: "normal" }}>
          −30%
          <div style={{ fontSize: 74, letterSpacing: "0.04em", marginTop: 6 }}>TÀI KHOẢN</div>
        </Stamp>

        <div style={{ position: "absolute", top: 1250, left: 140, right: 90, opacity: why, transform: `translateY(${(1 - why) * 24}px)` }}>
          <Hand size={74} color={PAPER.ink} style={{ transform: "rotate(-2deg)" }}>
            <Marker progress={useProgress(98, 12)}>Đây là lý do!</Marker>
            <span style={{ color: PAPER.red, marginLeft: 18 }}>↓</span>
          </Hand>
          <Hand size={30} color={PAPER.inkSoft} style={{ marginTop: 26 }}>
            * Số liệu giả định
          </Hand>
        </div>
      </AbsoluteFill>
      {/* Đường giá đổ xuống: tiếng trượt trầm dần, không phải tiếng bút vì không có tay vẽ */}
      <Sfx name="giam-gia.wav" at={4} duration={46} volume={0.4} />
      <Sfx name="da-quang.wav" at={98} volume={0.45} />
      <Sfx name="cop.wav" at={STAMP_AT + 4} />
    </PaperPage>
  );
};

/** Một bậc thang: mảnh giấy dán trên bậc. */
const Step: React.FC<{ n: number; title: string; note: React.ReactNode; at: number; left: number; top: number; rotate: number; color: string; width?: number }> = ({
  n,
  title,
  note,
  at,
  left,
  top,
  rotate,
  color,
  width = 620,
}) => (
  <div style={{ position: "absolute", left, top, width }}>
    <Sheet at={at} rotate={rotate} style={{ padding: "30px 34px 28px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
        <div
          style={{
            width: 78,
            height: 78,
            borderRadius: "50%",
            border: `5px solid ${color}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: PAPER.serif,
            fontWeight: 900,
            fontSize: 48,
            color,
            flexShrink: 0,
            filter: "url(#ink-rough)",
          }}
        >
          {n}
        </div>
        <div style={{ fontFamily: PAPER.serif, fontWeight: 800, fontSize: 50, color: PAPER.ink, lineHeight: 1.02, whiteSpace: "nowrap" }}>{title}</div>
      </div>
      <Hand size={38} color={PAPER.blue} style={{ marginTop: 14, paddingLeft: 100 }}>
        {note}
      </Hand>
    </Sheet>
  </div>
);

/** Cảnh 4: ba mảnh giấy đi lên chéo (Học, Luyện, Thực hành), nối bằng mũi tên mực, cờ đích là tiền thật. */
const Steps: React.FC = () => {
  const cue = useCue();
  const s1 = cue("một học", 20);
  const s2 = cue("hai luyện", 34);
  const wyckoff = useProgress(cue("wyckoff và vsa", 30), 14);
  const s3 = cue("ba thực hành", 48);
  const flag = s3 + 36;
  return (
  <PaperPage page="trang 4">
    <div style={{ position: "absolute", top: 190, left: 140, right: 80 }}>
      <Kicker color={PAPER.green}>Con đường chắc hơn</Kicker>
      <div style={{ height: 22 }} />
      <Title size={116}>
        3 bước
        <br />
        từ Paper
        <br />
        đến <Marker progress={useProgress(30, 14)}>Pro</Marker>
      </Title>
    </div>

    <svg width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
      {/* Mũi tên 1 -> 2 và 2 -> 3 */}
      <InkPath d="M822 1240 C 852 1220, 860 1185, 852 1150 M 834 1168 L 852 1146 L 870 1168" progress={useProgress(s2 - 10, 14)} width={5} color={PAPER.blue} />
      <InkPath d="M292 1035 C 240 1025, 218 975, 236 922 M 218 944 L 236 918 L 256 942" progress={useProgress(s3 - 10, 14)} width={5} color={PAPER.blue} />
      {/* Cờ đích trên bậc 3 */}
      <InkPath d="M930 680 L 930 520 M 930 524 L 1004 550 L 930 576" progress={useProgress(flag - 6, 12)} width={6} color={PAPER.red} />
    </svg>
    <Hand size={40} color={PAPER.red} at={flag} style={{ position: "absolute", top: 520, left: 610, transform: "rotate(-4deg)", textAlign: "right", width: 300 }}>
      tiền thật,
      <br />
      khi đã quen tay
    </Hand>

    <Step
      n={1}
      title="Học nền tảng"
      note={
        <>
          bảng giá, báo cáo tài chính,
          <br />
          phân tích kỹ thuật <Marker progress={wyckoff}>Wyckoff, VSA</Marker>
        </>
      }
      width={690}
      at={s1}
      left={120}
      top={1150} rotate={-1.6} color={PAPER.blue} />
    <Step n={2} title="Luyện kỹ năng" note="biểu đồ, điểm vào, phản xạ" at={s2} left={300} top={940} rotate={1.4} color={PAPER.blue} />
    <Step n={3} title="Thực hành tiền ảo" note="quy tắc chốt lỗ, nhật ký lệnh" at={s3} left={180} top={710} rotate={-1.2} color={PAPER.green} />

    {/* Mỗi bước một nốt cao dần; mũi tên, cờ vẽ bằng bút; tô dạ quang */}
    <Sfx name="da-quang.wav" at={30} volume={0.4} />
    {[s1, s2, s3].map((s, i) => (
      <React.Fragment key={i}>
        <Sfx name={`buoc-${i + 1}.wav`} at={s + 2} volume={0.45} />
      </React.Fragment>
    ))}
    <Sfx name="da-quang.wav" at={cue("wyckoff và vsa", 30)} volume={0.4} />
    <Sfx name="but-chi.wav" at={s2 - 10} duration={14} volume={0.35} />
    <Sfx name="but-chi.wav" at={s3 - 10} duration={14} volume={0.35} />
    <Sfx name="but-chi.wav" at={flag - 6} duration={12} volume={0.35} />

    <WordCaption fallback={[{ text: "Ba, thực hành bằng tiền ảo, quen tay rồi mới dùng tiền thật.", from: 0, to: 600 }]} />
  </PaperPage>
  );
};

/* ----------------------------------------------------------------------------------------------------------------- */
/* Cảnh 6: Paper2Pro 11 giây. Ba thẻ phác thảo vẽ tay lật 3D sang ảnh chụp giao diện thật, đúng lúc lời đọc nhắc tới. */
/* ----------------------------------------------------------------------------------------------------------------- */

const CARD_W = 860;
const CARD_H = 260;
const FRAME = 8; // viền giấy quanh ảnh chụp

/** Ảnh chụp 2560×1600 (scripts/mxh/nguoi-moi/chup_giao_dien.py), cắt vùng bắt đầu (x, y) rộng w px ảnh gốc. */
const Shot: React.FC<{ src: string; x: number; y: number; w: number }> = ({ src, x, y, w }) => {
  const k = (CARD_W - FRAME * 2) / w;
  return (
    <div style={{ position: "absolute", inset: FRAME, overflow: "hidden", borderRadius: 8, background: "#0E1215" }}>
      <Img src={staticFile(src)} style={{ position: "absolute", width: 2560 * k, height: 1600 * k, left: -x * k, top: -y * k }} />
    </div>
  );
};

const sketchStroke = { fill: "none", stroke: PAPER.ink, strokeWidth: 4, strokeLinecap: "round" as const, filter: "url(#ink-line)" };

/** Mặt trước: thẻ phác thảo vẽ tay. */
const SketchFace: React.FC<{ icon: React.ElementType; title: string; note: string; sketch: React.ReactNode }> = ({ icon: Icon, title, note, sketch }) => (
  <div style={{ position: "absolute", inset: 0, background: PAPER.sheet, borderRadius: 6, padding: "30px 36px", display: "flex", gap: 30, alignItems: "center" }}>
    <div style={{ flex: 1 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <Icon size={54} color={PAPER.green} strokeWidth={2.4} />
        <div style={{ fontFamily: PAPER.serif, fontWeight: 800, fontSize: 54, color: PAPER.ink, lineHeight: 1 }}>{title}</div>
      </div>
      <Hand size={38} color={PAPER.blue} style={{ marginTop: 14 }}>
        {note}
      </Hand>
    </div>
    <div style={{ width: 250, height: 180, flexShrink: 0 }}>{sketch}</div>
  </div>
);

/** Thẻ lật 3D: rơi xuống ở `at`, lật quanh trục dọc ở `flipAt` (nhấc lên, nghiêng, ánh giấy lướt qua). */
const FlipCard: React.FC<{ at: number; flipAt: number; rotate: number; label: string; front: React.ReactNode; back: React.ReactNode }> = ({
  at,
  flipAt,
  rotate,
  label,
  front,
  back,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const drop = usePop(at);
  const fp = spring({ frame: frame - flipAt, fps, config: { damping: 15, mass: 0.9, stiffness: 90 } });
  const lift = Math.sin(Math.min(1, fp) * Math.PI);
  const tag = usePop(flipAt + 16);
  return (
    <div
      style={{
        position: "relative",
        width: CARD_W,
        height: CARD_H,
        perspective: 1700,
        transform: `translateY(${(1 - drop) * 70}px) rotate(${rotate * (1 - 0.5 * Math.min(1, fp))}deg)`,
        opacity: Math.min(1, drop * 1.6),
      }}
    >
      {/* Bóng đổ trên trang giấy, loang rộng khi thẻ nhấc lên */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: 8,
          boxShadow: `0 ${18 + lift * 40}px ${30 + lift * 50}px -12px rgba(60,40,10,${0.35 - lift * 0.12})`,
          transform: `scale(${1 - lift * 0.06})`,
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          transformStyle: "preserve-3d",
          transform: `translateZ(${lift * 120}px) rotateY(${fp * 180}deg) rotateX(${lift * 6}deg)`,
        }}
      >
        <div style={{ position: "absolute", inset: 0, backfaceVisibility: "hidden" }}>
          {front}
          <Tape x="50%" rotate={rotate > 0 ? 3 : -3} />
        </div>
        <div style={{ position: "absolute", inset: 0, backfaceVisibility: "hidden", transform: "rotateY(180deg)", background: PAPER.sheet, borderRadius: 10 }}>
          {back}
          {/* Ánh sáng lướt qua mặt ảnh lúc vừa lật xong */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              borderRadius: 10,
              background: `linear-gradient(105deg, transparent ${fp * 120 - 40}%, rgba(255,255,255,0.35) ${fp * 120 - 25}%, transparent ${fp * 120 - 10}%)`,
            }}
          />
        </div>
      </div>
      {/* Nhãn giấy dán sau khi lật */}
      <div
        style={{
          position: "absolute",
          left: -14,
          top: -26,
          background: PAPER.sticky,
          padding: "6px 20px 8px",
          fontFamily: PAPER.hand,
          fontSize: 38,
          color: PAPER.ink,
          transform: `rotate(-4deg) scale(${tag})`,
          transformOrigin: "left center",
          boxShadow: "0 6px 10px -6px rgba(60,40,10,0.45)",
          opacity: tag > 0.01 ? 1 : 0,
        }}
      >
        {label}
      </div>
    </div>
  );
};

const Brand: React.FC = () => {
  const cue = useCue();
  const FLIPS = [cue("khóa học", 88), cue("trò chơi", 165), cue("đầu tư giả lập", 238)];
  const head = usePop(0, 16);
  const note = useProgress(FLIPS[0] + 20, 12);
  return (
    <PaperPage page="trang 6">
      <div style={{ position: "absolute", top: 160, left: 140, right: 80, opacity: Math.min(1, head * 1.5), transform: `translateY(${(1 - head) * 30}px)` }}>
        <PaperLogo height={80} star={staticFile("brand/logo-paper2pro-mark.png")} />
        <div style={{ height: 30 }} />
        <Title size={104}>
          Cả 3 bước,
          <br />
          <Marker progress={useProgress(14, 14)}>một nơi</Marker>.
        </Title>
      </div>

      <div style={{ position: "absolute", top: 556, left: 110, display: "flex", flexDirection: "column", gap: 42 }}>
        <FlipCard
          at={10}
          flipAt={FLIPS[0]}
          rotate={-1.4}
          label="Khóa học"
          front={
            <SketchFace
              icon={BookOpen}
              title="Khóa học"
              note="từ phân tích cơ bản đến phân tích kỹ thuật nâng cao Wyckoff"
              sketch={
                <svg viewBox="0 0 250 180" width={250} height={180}>
                  {[0, 1, 2].map((i) => (
                    <g key={i}>
                      <rect x={10} y={20 + i * 52} width={34} height={34} rx={4} {...sketchStroke} />
                      <path d={`M18 ${38 + i * 52} l 8 9 l 16 -20`} {...sketchStroke} stroke={PAPER.green} strokeWidth={5} />
                      <path d={`M64 ${38 + i * 52} L ${200 - i * 30} ${38 + i * 52}`} {...sketchStroke} stroke={PAPER.inkSoft} />
                    </g>
                  ))}
                </svg>
              }
            />
          }
          back={<Shot src="mxh/nguoi-moi/ui-khoa-hoc.png" x={40} y={300} w={1650} />}
        />
        <FlipCard
          at={18}
          flipAt={FLIPS[1]}
          rotate={1.3}
          label="Trò chơi"
          front={
            <SketchFace
              icon={Gamepad2}
              title="Trò chơi"
              note="luyện phản xạ qua tình huống"
              sketch={
                <svg viewBox="0 0 250 180" width={250} height={180}>
                  {[
                    [20, 90, 120, true],
                    [60, 70, 110, true],
                    [100, 60, 130, false],
                    [140, 90, 150, false],
                  ].map(([x, top, bot, up], i) => (
                    <g key={i}>
                      <path d={`M${(x as number) + 12} ${(top as number) - 14} L ${(x as number) + 12} ${(bot as number) + 14}`} {...sketchStroke} />
                      <rect x={x as number} y={top as number} width={24} height={(bot as number) - (top as number)} {...sketchStroke} fill={up ? PAPER.green : PAPER.red} fillOpacity={0.75} />
                    </g>
                  ))}
                  <text x={190} y={120} fontFamily={PAPER.serif} fontWeight={900} fontSize={84} fill={PAPER.red}>
                    ?
                  </text>
                </svg>
              }
            />
          }
          back={<Shot src="mxh/nguoi-moi/ui-tro-choi.png" x={40} y={235} w={1700} />}
        />
        <FlipCard
          at={26}
          flipAt={FLIPS[2]}
          rotate={-1}
          label="Đầu tư giả lập"
          front={
            <SketchFace
              icon={LineChart}
              title="Đầu tư giả lập"
              note="giá thị trường thật, tiền ảo"
              sketch={
                <div
                  style={{
                    border: `4px solid ${PAPER.ink}`,
                    borderRadius: 10,
                    padding: "12px 16px",
                    fontFamily: PAPER.hand,
                    fontSize: 32,
                    color: PAPER.ink,
                    transform: "rotate(2deg)",
                    background: PAPER.sticky,
                    lineHeight: 1.25,
                  }}
                >
                  <div>
                    <b style={{ color: PAPER.green }}>MUA</b> DEMO
                  </div>
                  <div>100 cp · LO</div>
                  <div style={{ color: PAPER.red }}>tiền ảo ✓</div>
                </div>
              }
            />
          }
          back={<Shot src="mxh/nguoi-moi/ui-dau-tu-gia-lap.png" x={420} y={760} w={2030} />}
        />
      </div>

      <Hand size={30} color={PAPER.inkSoft} style={{ position: "absolute", top: 1610, left: 0, right: 0, textAlign: "center", opacity: note }}>
        Ảnh chụp giao diện Paper2Pro · mã minh họa DEMO
      </Hand>

      <WordCaption
        fallback={[
          { text: "Paper2Pro gom cả ba bước vào một nơi.", from: 0, to: 84 },
          { text: "Khóa học từ phân tích cơ bản đến phân tích kỹ thuật nâng cao Wyckoff.", from: 84, to: 162 },
          { text: "Trò chơi tương tác để luyện phản xạ.", from: 162, to: 234 },
          { text: "Và Đầu tư giả lập, đặt lệnh theo giá thị trường thật bằng tiền ảo.", from: 234, to: 330 },
        ]}
      />
      {FLIPS.map((f) => (
        <Sfx key={f} name="lat-the.wav" at={f} volume={0.8} />
      ))}
      <Sfx name="da-quang.wav" at={14} volume={0.4} />
    </PaperPage>
  );
};

/* ----------------------------------------------------------------------------------------------------------------- */
/* Cảnh 7: Outro 7 giây. Tờ giấy nhàu được vuốt phẳng (tiếng vuốt giấy), hiện lời nhắn, mộc xanh ngọc logo Paper2Pro  */
/* đập xuống ở giây thứ 5 (tiếng Cộp), rồi nút Đăng ký bật lên.                                                      */
/* ----------------------------------------------------------------------------------------------------------------- */

const SMOOTH_AT = 8; // bắt đầu vuốt phẳng
const SMOOTH_DUR = 40;
/** Lời đọc cảnh 7 bắt đầu sau khi tờ giấy đã phẳng. */
export const OUTRO_VOICE_AT = 44;

/** Số giả ngẫu nhiên tất định theo chỉ số. */
const rnd = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const SW = 840;
const SH = 860;

/** Tờ giấy: `p` = 0 nhàu thành cục, 1 phẳng. Viền và các mặt gãy nội suy giữa hai trạng thái, nếp gãy mờ dần. */
const CrumpledSheet: React.FC<{ p: number; children?: React.ReactNode }> = ({ p, children }) => {
  const cx = SW / 2;
  const cy = SH / 2;
  const squeeze = (x: number, y: number, i: number) => {
    const k = 0.4 + (rnd(i) - 0.5) * 0.16;
    const cxp = cx + (x - cx) * k + (rnd(i + 50) - 0.5) * 40;
    const cyp = cy + (y - cy) * k + (rnd(i + 90) - 0.5) * 40;
    return [cxp + (x - cxp) * p, cyp + (y - cyp) * p];
  };
  // Viền: 32 điểm trên chu vi hình chữ nhật
  const outline: number[][] = [];
  const N = 32;
  for (let i = 0; i < N; i++) {
    const s = (i / N) * 4;
    const side = Math.floor(s);
    const f = s - side;
    const [x, y] = side === 0 ? [f * SW, 0] : side === 1 ? [SW, f * SH] : side === 2 ? [SW - f * SW, SH] : [0, SH - f * SH];
    outline.push(squeeze(x, y, i));
  }
  // Lưới điểm cho các mặt gãy
  const cols = 6;
  const rows = 7;
  const grid: number[][][] = [];
  for (let r = 0; r <= rows; r++) {
    grid.push([]);
    for (let c = 0; c <= cols; c++) {
      const edge = r === 0 || c === 0 || r === rows || c === cols;
      const jx = edge ? 0 : (rnd(r * 13 + c) - 0.5) * (SW / cols) * 0.6;
      const jy = edge ? 0 : (rnd(r * 7 + c * 3 + 200) - 0.5) * (SH / rows) * 0.6;
      grid[r].push(squeeze((c / cols) * SW + jx, (r / rows) * SH + jy, 300 + r * 17 + c));
    }
  }
  const facets: { pts: number[][]; shade: string }[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = grid[r][c];
      const b = grid[r][c + 1];
      const d = grid[r + 1][c];
      const e = grid[r + 1][c + 1];
      const i = r * cols + c;
      const tri = rnd(i + 900) > 0.5 ? [[a, b, e], [a, e, d]] : [[a, b, d], [b, e, d]];
      tri.forEach((pts, j) => {
        const v = rnd(i * 2 + j + 500);
        const alpha = (0.05 + v * 0.22) * Math.pow(1 - p, 1.3);
        facets.push({ pts, shade: v > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(60,40,10,${alpha})` });
      });
    }
  }
  const poly = (pts: number[][]) => pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const sweep = Math.sin(Math.PI * Math.min(1, Math.max(0, p)));
  return (
    <div style={{ position: "relative", width: SW, height: SH }}>
      <svg width={SW} height={SH} style={{ position: "absolute", inset: 0, overflow: "visible", filter: "drop-shadow(0 22px 26px rgba(60,40,10,0.32))" }}>
        <defs>
          <clipPath id="sheet-clip">
            <polygon points={poly(outline)} />
          </clipPath>
          <linearGradient id="smooth-sweep" x1="0" x2="1" y1="0" y2="0.3">
            <stop offset={Math.max(0, p - 0.25)} stopColor="#fff" stopOpacity={0} />
            <stop offset={p} stopColor="#fff" stopOpacity={0.55 * sweep} />
            <stop offset={Math.min(1, p + 0.08)} stopColor="#fff" stopOpacity={0} />
          </linearGradient>
        </defs>
        <polygon points={poly(outline)} fill={PAPER.sheet} />
        <g clipPath="url(#sheet-clip)">
          {facets.map((f, i) => (
            <polygon key={i} points={poly(f.pts)} fill={f.shade} stroke={`rgba(60,40,10,${0.18 * Math.pow(1 - p, 1.5)})`} strokeWidth={1.5} />
          ))}
          {/* Nếp gãy còn lại rất mờ sau khi vuốt, như giấy từng bị vo */}
          {p > 0.9
            ? [[60, 140, 780, 520], [120, 700, 700, 90], [40, 420, 800, 470]].map(([x1, y1, x2, y2], i) => (
                <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(60,40,10,0.05)" strokeWidth={2} />
              ))
            : null}
          <rect width={SW} height={SH} fill="url(#smooth-sweep)" />
        </g>
      </svg>
      <div style={{ position: "absolute", inset: 0 }}>{children}</div>
    </div>
  );
};

/**
 * Con trỏ chuột trượt vào từ góc dưới phải, tới (x, y) ngay trước khung `at`, nhấn xuống ở `at`: vòng sóng loang ra và
 * mấy tia sáng quanh điểm bấm.
 */
const ClickCursor: React.FC<{ at: number; x: number; y: number }> = ({ at, x, y }) => {
  const frame = useCurrentFrame();
  const move = interpolate(frame, [at - 18, at - 2], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: (t) => 1 - Math.pow(1 - t, 3),
  });
  if (frame < at - 18) return null;
  const cx = interpolate(move, [0, 1], [1000, x]);
  const cy = interpolate(move, [0, 1], [1820, y]) - Math.sin(move * Math.PI) * 60;
  const press = interpolate(frame, [at, at + 3, at + 9], [1, 0.82, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const ring = interpolate(frame, [at, at + 20], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const rays = interpolate(frame, [at + 1, at + 12], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <>
      {frame >= at ? (
        <svg width={1080} height={1920} style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
          <circle cx={x} cy={y} r={20 + ring * 90} fill="none" stroke={PAPER.green} strokeWidth={6 * (1 - ring) + 1} opacity={1 - ring} />
          {[-150, -110, -70, -30, 10].map((deg) => {
            const a = (deg * Math.PI) / 180;
            const r0 = 34 + rays * 30;
            const r1 = r0 + 26 * (1 - rays * 0.6);
            return (
              <line
                key={deg}
                x1={x + Math.cos(a) * r0}
                y1={y + Math.sin(a) * r0}
                x2={x + Math.cos(a) * r1}
                y2={y + Math.sin(a) * r1}
                stroke={PAPER.marker}
                strokeWidth={7}
                strokeLinecap="round"
                opacity={1 - rays}
              />
            );
          })}
        </svg>
      ) : null}
      <svg
        width={72}
        height={100}
        viewBox="0 0 24 33"
        style={{
          position: "absolute",
          left: cx,
          top: cy,
          transform: `scale(${press})`,
          transformOrigin: "0 0",
          filter: "drop-shadow(3px 6px 6px rgba(40,25,5,0.4))",
        }}
      >
        <path d="M1 1 L 1 26 L 7.5 20 L 12 31 L 16.5 29 L 12 18.5 L 21 18.5 Z" fill="#fff" stroke={PAPER.ink} strokeWidth={1.8} strokeLinejoin="round" />
      </svg>
    </>
  );
};

const Outro: React.FC = () => {
  const frame = useCurrentFrame();
  const enter = usePop(0, 13);
  const p = interpolate(frame, [SMOOTH_AT, SMOOTH_AT + SMOOTH_DUR], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: (t) => 1 - Math.pow(1 - t, 2.4),
  });
  const cue = useCue();
  const flat = SMOOTH_AT + SMOOTH_DUR;
  const at = [Math.max(flat, cue("học trước", 84)), Math.max(flat + 8, cue("thử trước", 100)), Math.max(flat + 16, cue("rồi mới", 116))];
  const lines = [useProgress(at[0], 10), useProgress(at[1], 10), useProgress(at[2], 10)];
  const markerP = useProgress(at[2] + 8, 12);
  // Mộc logo đập xuống ngay trước khi lời đọc nói "Đăng ký", nút Đăng ký bật lên đúng lúc đó
  const BUTTON_AT = cue("đăng ký", 172);
  const LOGO_STAMP_AT = BUTTON_AT - 24;
  const shake = useImpact(LOGO_STAMP_AT, 12);
  const btn = usePop(BUTTON_AT, 10);
  const arrow = useProgress(BUTTON_AT + 8, 12);
  const rot = 22 * (1 - p) - 1.5;
  // Nói xong "Đăng ký Paper2Pro" thì con trỏ chuột bấm vào nút (tiếng ting)
  const CLICK_AT = Math.max(BUTTON_AT + 14, cue("ngay", BUTTON_AT + 22));
  const press = interpolate(frame, [CLICK_AT, CLICK_AT + 3, CLICK_AT + 9], [0, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <PaperPage page="trang 7">
      <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px)` }}>
        <div
          style={{
            position: "absolute",
            left: (1080 - SW) / 2,
            top: 250,
            transform: `translateY(${(1 - enter) * -500}px) rotate(${rot}deg)`,
          }}
        >
          <CrumpledSheet p={p}>
            <div style={{ position: "absolute", left: 70, right: 60, top: 80 }}>
              <Hand size={40} color={PAPER.inkSoft} style={{ opacity: lines[0] }}>
                Ghi nhớ cho người mới
              </Hand>
              <div style={{ height: 20 }} />
              <div style={{ fontFamily: PAPER.serif, fontWeight: 900, fontSize: 96, lineHeight: 1.04, color: PAPER.ink, letterSpacing: "-0.03em" }}>
                <div style={{ opacity: lines[0], transform: `translateX(${(1 - lines[0]) * -20}px)` }}>Học trước.</div>
                <div style={{ opacity: lines[1], transform: `translateX(${(1 - lines[1]) * -20}px)` }}>Thử trước.</div>
              </div>
              <Hand size={62} color={PAPER.blue} style={{ marginTop: 18, opacity: lines[2] }}>
                <Marker progress={markerP}>Rồi mới đầu tư thật.</Marker>
              </Hand>
            </div>
          </CrumpledSheet>
        </div>

        <Splatter at={LOGO_STAMP_AT} color={PAPER.green} cx={600} cy={960} seed={3} />
        <Stamp at={LOGO_STAMP_AT} color={PAPER.green} size={70} rotate={-8} style={{ left: 330, top: 860, display: "flex", alignItems: "center", gap: 18 }}>
          <Img
            src={staticFile("brand/logo-paper2pro-mark.png")}
            style={{ height: 96, width: 96 * (395 / 389), filter: "grayscale(1) brightness(0.55) sepia(1) hue-rotate(115deg) saturate(3)" }}
          />
          <span style={{ fontFamily: PAPER.body, fontWeight: 700 }}>Paper2Pro</span>
        </Stamp>
      </AbsoluteFill>

      <div style={{ position: "absolute", top: 1240, left: 0, right: 0, display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div
          style={{
            background: PAPER.green,
            color: PAPER.sheet,
            fontFamily: PAPER.body,
            fontWeight: 700,
            fontSize: 50,
            padding: "24px 60px",
            borderRadius: 999,
            transform: `rotate(-1deg) translateY(${press * 6}px) scale(${btn * (1 - press * 0.03)})`,
            boxShadow: `0 ${8 - press * 6}px 0 ${PAPER.ink}`,
            filter: `brightness(${1 + press * 0.12})`,
            border: `4px solid ${PAPER.ink}`,
            opacity: btn > 0.01 ? 1 : 0,
          }}
        >
          Đăng ký Paper2Pro
        </div>
        <Hand size={44} color={PAPER.ink} style={{ marginTop: 34, opacity: arrow }}>
          từ trang giấy đến <Marker progress={arrow}>tay vững</Marker>
        </Hand>
      </div>
      <Hand size={30} color={PAPER.inkSoft} style={{ position: "absolute", bottom: 300, left: 0, right: 0, textAlign: "center", opacity: arrow }}>
        Nội dung giáo dục, không phải khuyến nghị đầu tư · Giọng đọc AI
      </Hand>

      <ClickCursor at={CLICK_AT} x={575} y={1300} />

      <Sfx name="vuot-giay.wav" at={SMOOTH_AT} volume={0.8} />
      <Sfx name="ting.wav" at={CLICK_AT} volume={0.85} />
      <Sfx name="cop-xanh.wav" at={LOGO_STAMP_AT + 4} />
      <Sfx name="da-quang.wav" at={at[2] + 8} volume={0.4} />
    </PaperPage>
  );
};

/* ----------------------------------------------------------------------------------------------------------------- */

const SCENES: Record<NguoiMoiScene, React.FC> = {
  hook: Hook,
  thieu: ThieuSot,
  hocphi: HocPhi,
  steps: Steps,
  hieuqua: HieuQua,
  brand: Brand,
  outro: Outro,
};

/** Một cảnh không có giọng đọc (ảnh tĩnh duyệt phong cách, mốc hình dự phòng). */
export const NguoiMoiPreview: React.FC<NguoiMoiPreviewProps> = ({ scene }) => {
  const Scene = SCENES[scene];
  return <Scene />;
};

/* ----------------------------------------------------------------------------------------------------------------- */
/* Video đầy đủ: 7 cảnh, độ dài theo giọng đọc (public/mxh/nguoi-moi/sceneN.mp3, thời gian từng từ sceneN.json),     */
/* chuyển cảnh bằng lật trang sổ.                                                                                    */
/* ----------------------------------------------------------------------------------------------------------------- */

/** Thứ tự cảnh; cảnh thứ i đọc sceneI.mp3. */
const ORDER: NguoiMoiScene[] = ["hook", "thieu", "hocphi", "steps", "hieuqua", "brand", "outro"];
/** Khung chồng lên nhau khi lật trang. */
const TURN = 12;
/** Khung bắt đầu lời đọc trong cảnh và khung giữ lại sau lời đọc. */
const VOICE_AT: Partial<Record<NguoiMoiScene, number>> = { outro: OUTRO_VOICE_AT };
const TAIL: Partial<Record<NguoiMoiScene, number>> = { outro: 45, brand: 24 };

type LoadedScene = { key: NguoiMoiScene; audio: string; words: WordTiming[]; frames: number; voiceAt: number };
export type NguoiMoiVideoProps = { scenes: LoadedScene[] | null };

export const calculateNguoiMoiMetadata: CalculateMetadataFunction<NguoiMoiVideoProps> = async () => {
  const scenes: LoadedScene[] = [];
  for (const [i, key] of ORDER.entries()) {
    const audio = staticFile(`mxh/nguoi-moi/scene${i + 1}.mp3`);
    const seconds = await getAudioDurationInSeconds(audio);
    const res = await fetch(staticFile(`mxh/nguoi-moi/scene${i + 1}.json`));
    const words = ((await res.json()) as WordTiming[]).filter((w) => w.text.trim());
    const voiceAt = VOICE_AT[key] ?? 0;
    const minimum = key === "hook" ? 150 : 0;
    const frames = Math.max(minimum, voiceAt + Math.ceil(seconds * PAPER.fps) + (TAIL[key] ?? 14));
    scenes.push({ key, audio, words, frames, voiceAt });
  }
  const total = scenes.reduce((sum, s) => sum + s.frames, 0) - TURN * (scenes.length - 1);
  return { durationInFrames: total, props: { scenes } };
};

/** Trang mới lật vào từ mép trái như lật sổ, trong `TURN` khung đầu cảnh. */
const PageTurn: React.FC<{ children: React.ReactNode; first: boolean }> = ({ children, first }) => {
  const frame = useCurrentFrame();
  const t = first ? 1 : interpolate(frame, [0, TURN], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: (x) => 1 - Math.pow(1 - x, 2) });
  if (t >= 1) return <AbsoluteFill>{children}</AbsoluteFill>;
  return (
    <AbsoluteFill style={{ perspective: 2600 }}>
      <AbsoluteFill
        style={{
          transformOrigin: "left center",
          transform: `rotateY(${(1 - t) * -88}deg)`,
          boxShadow: `${-30 * (1 - t)}px 0 60px rgba(40,25,5,${0.45 * (1 - t)})`,
        }}
      >
        {children}
        <AbsoluteFill style={{ background: `linear-gradient(90deg, rgba(40,25,5,${0.35 * (1 - t)}), transparent 60%)` }} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const NguoiMoiVideo: React.FC<NguoiMoiVideoProps> = ({ scenes }) => {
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
              <SceneTimingProvider value={{ words: s.words, offset: s.voiceAt }}>
                <Scene />
              </SceneTimingProvider>
            </PageTurn>
            <Sequence from={s.voiceAt} layout="none">
              <Html5Audio src={s.audio} />
            </Sequence>
            {i > 0 ? <Sfx name="lat-trang.wav" at={0} volume={0.5} /> : null}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
