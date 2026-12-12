import { getAudioDurationInSeconds } from "@remotion/media-utils";
import { CalculateMetadataFunction, staticFile } from "remotion";

/**
 * Dòng thời gian của video "Tranh kể chuyện": ghép âm thanh các cảnh nối nhau, đặt mỗi tranh bắt đầu ở cụm từ `cue`
 * trong lời đọc của cảnh đó, tranh kéo dài tới tranh sau. Dữ liệu: `public/cartoon/<bài>/shots.json` và âm thanh, thời
 * gian từng từ ở `public/<audioDir>/` (`scenes.json`, `<cảnh>.mp3`, `<cảnh>.json`).
 */

export const CARTOON_VIDEO = { width: 1080, height: 1920, fps: 30 } as const;

export type ShotSpec = { scene: string; cue: string; img: string; prompt: string };
export type CartoonSpec = { audioDir: string; title: string; shots: ShotSpec[] };

type RawWord = { text: string; startMs: number; endMs: number };
type SceneSpec = { id: string; title: string; padAfter?: number };

export type Word = { text: string; from: number; to: number };
export type Clip = { src: string; from: number; frames: number };
export type Shot = { img: string; exists: boolean; from: number; frames: number; prompt: string };

export type CartoonProps = {
  lessonDir: string;
  /** Điền ở `calculateCartoonMetadata`. */
  timeline: { title: string; shots: Shot[]; words: Word[]; clips: Clip[]; total: number } | null;
};

const getJson = async <T,>(src: string): Promise<T | null> => {
  try {
    const res = await fetch(src);
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
};

const exists = async (src: string): Promise<boolean> => {
  try {
    return (await fetch(src, { method: "HEAD" })).ok;
  } catch {
    return false;
  }
};

/** So khớp từ không phân biệt hoa thường, bỏ dấu câu (giữ dấu tiếng Việt). */
const clean = (s: string) => s.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

const findPhrase = (words: RawWord[], phrase: string): number => {
  const target = phrase.split(/\s+/).map(clean);
  for (let i = 0; i + target.length <= words.length; i++) {
    if (target.every((t, k) => clean(words[i + k].text) === t)) return i;
  }
  return -1;
};

export const calculateCartoonMetadata: CalculateMetadataFunction<CartoonProps> = async ({ props }) => {
  const fps = CARTOON_VIDEO.fps;
  const spec = await getJson<CartoonSpec>(staticFile(`${props.lessonDir}/shots.json`));
  if (!spec) throw new Error(`Thiếu ${props.lessonDir}/shots.json`);
  const scenes = await getJson<{ scenes: SceneSpec[] }>(staticFile(`${spec.audioDir}/scenes.json`));
  if (!scenes) throw new Error(`Thiếu ${spec.audioDir}/scenes.json`);

  const clips: Clip[] = [];
  const words: Word[] = [];
  const sceneStart: Record<string, number> = {};
  const sceneWords: Record<string, RawWord[]> = {};
  let at = 0;
  for (const s of scenes.scenes) {
    const src = staticFile(`${spec.audioDir}/${s.id}.mp3`);
    const seconds = await getAudioDurationInSeconds(src);
    const frames = Math.max(1, Math.round((seconds + (s.padAfter ?? 0)) * fps));
    const raw = ((await getJson<RawWord[]>(staticFile(`${spec.audioDir}/${s.id}.json`))) ?? []).filter((w) => w.text.trim());
    sceneStart[s.id] = at;
    sceneWords[s.id] = raw;
    clips.push({ src, from: at, frames });
    for (const w of raw) {
      words.push({ text: w.text.trim(), from: at + Math.round((w.startMs / 1000) * fps), to: at + Math.round((w.endMs / 1000) * fps) });
    }
    at += frames;
  }
  const total = at;

  const starts = spec.shots.map((s, i) => {
    if (i === 0) return 0;
    const list = sceneWords[s.scene];
    if (!list) throw new Error(`Tranh ${i + 1}: không có cảnh ${s.scene}`);
    const k = findPhrase(list, s.cue);
    if (k < 0) throw new Error(`Tranh ${i + 1}: không thấy "${s.cue}" trong lời đọc ${s.scene}`);
    // Cắt sớm 2 frame để tranh đổi đúng lúc từ được đọc
    return Math.max(0, sceneStart[s.scene] + Math.round((list[k].startMs / 1000) * fps) - 2);
  });
  const shots: Shot[] = [];
  for (let i = 0; i < spec.shots.length; i++) {
    const end = i + 1 < starts.length ? starts[i + 1] : total;
    const img = `${props.lessonDir}/${spec.shots[i].img}`;
    shots.push({ img, exists: await exists(staticFile(img)), from: starts[i], frames: Math.max(1, end - starts[i]), prompt: spec.shots[i].prompt });
  }
  return { durationInFrames: total, props: { ...props, timeline: { title: spec.title, shots, words, clips, total } } };
};
