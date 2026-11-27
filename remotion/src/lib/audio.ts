import { getAudioDurationInSeconds } from "@remotion/media-utils";
import { staticFile } from "remotion";
import { WordTiming } from "./captions";

const exists = async (src: string): Promise<boolean> => {
  try {
    const res = await fetch(src, { method: "HEAD" });
    return res.ok;
  } catch {
    return false;
  }
};

export type AudioInfo = {
  /** Đường dẫn audio trong public/, null khi chưa có file. */
  audioSrc: string | null;
  durationInSeconds: number;
  /** Thời gian từng từ thật nếu có file JSON, null thì ước tính từ kịch bản. */
  words: WordTiming[] | null;
};

/**
 * Đọc độ dài file audio trong public/ để số frame của video khớp đúng audio.
 * Chưa có audio thì dùng độ dài mặc định của kịch bản.
 */
export const loadAudioInfo = async (
  audioFile: string,
  captionsFile: string,
  fallbackSeconds: number,
): Promise<AudioInfo> => {
  const audioSrc = staticFile(audioFile);
  const hasAudio = await exists(audioSrc);
  const durationInSeconds = hasAudio ? await getAudioDurationInSeconds(audioSrc) : fallbackSeconds;

  let words: WordTiming[] | null = null;
  const captionsSrc = staticFile(captionsFile);
  if (await exists(captionsSrc)) {
    const data = (await (await fetch(captionsSrc)).json()) as WordTiming[];
    words = data.filter((w) => w.text.trim().length > 0);
  }

  return { audioSrc: hasAudio ? audioSrc : null, durationInSeconds, words };
};
