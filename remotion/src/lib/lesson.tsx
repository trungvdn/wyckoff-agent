import React from "react";
import { getAudioDurationInSeconds } from "@remotion/media-utils";
import {
  AbsoluteFill,
  CalculateMetadataFunction,
  Html5Audio,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { MamolaLogo, mamolaLogoWidth } from "../components/MamolaLogo";
import { Paper2ProLogo, paper2ProLogoWidth } from "../components/Paper2ProLogo";
import { KaraokeSubtitle } from "../components/KaraokeSubtitle";
import { COLORS, FONT_FAMILY, STYLE } from "../theme";
import { WordTiming } from "./captions";
import { LayoutProvider, VERTICAL_LAYOUT, WIDE_LAYOUT, useLayout } from "./layout";

/**
 * Video bài học ngang 1920×1080 của khóa Nhập môn chứng khoán.
 *
 * Mỗi bài có thư mục `public/nhap-mon/<mã bài>/`: `scenes.json` (thứ tự cảnh, tên cảnh, khoảng chờ sau cảnh) và
 * `<cảnh>.mp3`, `<cảnh>.json` (thời gian từng từ) do `scripts/tts_series.py` tạo từ `scripts/nhap-mon/<mã bài>/`.
 * Độ dài cảnh lấy theo audio thật; `scripts/nhap_mon_export.py` đọc cùng `scenes.json` để ghi manifest, phụ đề cho web.
 */
export const LESSON_VIDEO = { width: 1920, height: 1080, fps: 30 } as const;

export type SceneSpec = { id: string; title: string; padAfter?: number };
export type LessonSpec = { course: string; lesson: string; title: string; scenes: SceneSpec[] };

export type LoadedScene = SceneSpec & { audioSrc: string | null; seconds: number; words: WordTiming[] };

export type LessonProps = {
  lessonDir: string;
  /** Điền ở calculateMetadata; null khi chưa đọc. */
  spec: LessonSpec | null;
  scenes: LoadedScene[] | null;
  /** Khổ dọc 9:16 (1080×1920) cho mạng xã hội: cùng audio và cảnh, bố cục `VERTICAL_LAYOUT`. */
  vertical?: boolean;
};

const FALLBACK_SCENE_SECONDS = 8;

const fetchOk = async (src: string): Promise<Response | null> => {
  try {
    const res = await fetch(src);
    return res.ok ? res : null;
  } catch {
    return null;
  }
};

export const calculateLessonMetadata: CalculateMetadataFunction<LessonProps> = async ({ props }) => {
  const specRes = await fetchOk(staticFile(`${props.lessonDir}/scenes.json`));
  if (!specRes) throw new Error(`Thiếu ${props.lessonDir}/scenes.json`);
  const spec = (await specRes.json()) as LessonSpec;
  const scenes: LoadedScene[] = [];
  for (const s of spec.scenes) {
    const audio = staticFile(`${props.lessonDir}/${s.id}.mp3`);
    const hasAudio = (await fetchOk(audio)) !== null;
    const seconds = hasAudio ? await getAudioDurationInSeconds(audio) : FALLBACK_SCENE_SECONDS;
    const cap = await fetchOk(staticFile(`${props.lessonDir}/${s.id}.json`));
    const words = cap ? ((await cap.json()) as WordTiming[]).filter((w) => w.text.trim()) : [];
    scenes.push({ ...s, audioSrc: hasAudio ? audio : null, seconds, words });
  }
  const total = scenes.reduce((sum, s) => sum + s.seconds + (s.padAfter ?? 0), 0);
  return {
    durationInFrames: Math.max(1, Math.ceil(total * LESSON_VIDEO.fps)),
    props: { ...props, spec, scenes },
  };
};

/** Thông tin một cảnh cho hàm vẽ: thời gian từng từ (tính từ đầu cảnh) và số frame của cảnh. */
export type SceneContext = {
  words: WordTiming[];
  /** Frame trong cảnh, kể cả khoảng chờ `padAfter`. */
  frames: number;
  /** Frame khi lời đọc của cảnh kết thúc. */
  speechFrames: number;
  /** Frame bắt đầu đọc cụm từ; không thấy thì trả `fallback` (giây). */
  cue: (phrase: string, fallbackSec: number, nth?: number) => number;
};

export type SceneRenderer = React.FC<SceneContext>;

const norm = (w: string) => w.toLowerCase().replace(/[.,:;!?…"“”()]/g, "");

const makeCue =
  (words: WordTiming[], fps: number) =>
  (phrase: string, fallbackSec: number, nth = 0): number => {
    const target = phrase.split(/\s+/).map(norm);
    let seen = 0;
    for (let i = 0; i + target.length <= words.length; i++) {
      if (target.every((t, k) => norm(words[i + k].text) === t)) {
        if (seen === nth) return Math.round((words[i].startMs / 1000) * fps);
        seen++;
      }
    }
    return Math.round(fallbackSec * fps);
  };

type LessonVideoProps = LessonProps & {
  renderers: Record<string, SceneRenderer>;
  /** Dòng nhận diện góc trên, ví dụ "Nhập môn chứng khoán · Bài 1.1". */
  badge: string;
  /** Logo Mamola ở góc trên bên trái; khổ ngang thì dòng `badge` dời sang ngay bên phải logo. Đang thử ở bài 1.1. */
  brand?: boolean;
  /** Logo dùng khi bật `brand`: mặc định Mamola (video khóa học cũ); video mạng xã hội dùng Paper2Pro. */
  logo?: "mamola" | "paper2pro";
};

export const LessonVideo: React.FC<LessonVideoProps> = ({ scenes, renderers, badge, vertical, brand: brandIn = false, logo = "mamola" }) => {
  const { fps } = useVideoConfig();
  // Tham số `logo` lúc render ghi đè lựa chọn của từng bài
  const brand = STYLE.logo ?? brandIn;
  let start = 0;
  return (
    <LayoutProvider value={vertical ? VERTICAL_LAYOUT : WIDE_LAYOUT}>
      <AbsoluteFill style={{ fontFamily: FONT_FAMILY, backgroundColor: COLORS.background }}>
        {(scenes ?? []).map((s) => {
          const speechFrames = Math.round(s.seconds * fps);
          const frames = Math.max(1, Math.round((s.seconds + (s.padAfter ?? 0)) * fps));
          const from = start;
          start += frames;
          const Render = renderers[s.id];
          return (
            <Sequence key={s.id} from={from} durationInFrames={frames} name={s.title}>
              {Render ? (
                <Render words={s.words} frames={frames} speechFrames={speechFrames} cue={makeCue(s.words, fps)} />
              ) : null}
              <KaraokeSubtitle words={s.words} />
              {s.audioSrc ? <Html5Audio src={s.audioSrc} /> : null}
            </Sequence>
          );
        })}
        <Badge text={badge} brand={brand} logo={logo} />
        {brand ? <BrandCorner logo={logo} /> : null}
        <ProgressBar />
      </AbsoluteFill>
    </LayoutProvider>
  );
};

/** Vị trí logo Mamola: góc trên bên trái, cao 38px (3,5% của 1080). */
const BRAND_CORNER = { top: 36, left: 48, height: 38 } as const;
/** Khổ ngang có logo: dòng badge bắt đầu sau logo và một khoảng cách. */
const badgeAfterLogo = (logo: "mamola" | "paper2pro") =>
  BRAND_CORNER.left + (logo === "paper2pro" ? paper2ProLogoWidth : mamolaLogoWidth)(BRAND_CORNER.height) + 24;

/** Logo cố định ở mọi cảnh, trên cùng lớp hình, không chặn thao tác (video chỉ để xem). */
const BrandCorner: React.FC<{ logo: "mamola" | "paper2pro" }> = ({ logo }) => {
  // Khổ dọc (badge canh giữa ở dưới logo) có chỗ cho logo Paper2Pro lớn hơn, dễ thấy trên điện thoại
  const big = logo === "paper2pro" && useLayout().header.align === "center";
  const h = big ? 50 : BRAND_CORNER.height;
  return (
  <div
    style={{
      position: "absolute",
      top: BRAND_CORNER.top,
      left: BRAND_CORNER.left,
      opacity: 0.92,
      zIndex: 50,
      pointerEvents: "none",
      // Chữ "ola" của logo màu trắng: nền sáng thì đặt logo trên viên tối
      ...(STYLE.light ? { background: "#0B0C10", borderRadius: 14, padding: "6px 14px", margin: "-6px -14px" } : {}),
    }}
  >
    {logo === "paper2pro" ? <Paper2ProLogo height={h} /> : <MamolaLogo height={h} />}
  </div>
  );
};

const Badge: React.FC<{ text: string; brand: boolean; logo: "mamola" | "paper2pro" }> = ({ text, brand, logo }) => {
  const { header } = useLayout();
  const centered = header.align === "center";
  const afterLogo = brand && !centered;
  return (
  <div
    style={{
      position: "absolute",
      top: centered ? 90 : afterLogo ? BRAND_CORNER.top : 40,
      height: afterLogo ? BRAND_CORNER.height : undefined,
      left: centered ? 0 : afterLogo ? badgeAfterLogo(logo) : 110,
      right: centered ? 0 : undefined,
      justifyContent: centered ? "center" : undefined,
      display: "flex",
      alignItems: "center",
      gap: 14,
      fontSize: 24,
      fontWeight: 700,
      letterSpacing: 4,
      textTransform: "uppercase",
      color: COLORS.textMuted,
    }}
  >
    {afterLogo ? (
      <div style={{ width: 2, height: 28, background: "rgba(255,255,255,0.18)" }} />
    ) : (
      <div style={{ width: 12, height: 12, borderRadius: 6, background: COLORS.accent }} />
    )}
    {text}
  </div>
  );
};

const ProgressBar: React.FC = () => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const p = interpolate(frame, [0, durationInFrames - 1], [0, 100], { extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 6, background: "rgba(255,255,255,0.06)" }}>
      <div style={{ width: `${p}%`, height: "100%", background: COLORS.accent }} />
    </div>
  );
};
