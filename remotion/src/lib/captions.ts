/**
 * Thời gian từng từ của lời đọc, tính bằng mili giây từ đầu video.
 * Cùng dạng với `Caption` của @remotion/captions (bỏ các trường không dùng),
 * nên file JSON xuất từ Whisper hoặc công cụ TTS chỉ cần đổi tên trường.
 */
export type WordTiming = {
  text: string;
  startMs: number;
  endMs: number;
};

export type NarrationLine = {
  /** Giây bắt đầu, kết thúc của cảnh trên video 45 giây gốc. */
  startSec: number;
  endSec: number;
  text: string;
};

/**
 * Khi chưa có file thời gian thật: chia đều lời đọc trong từng cảnh, từ dài được
 * nhiều thời gian hơn. `scale` co giãn theo độ dài audio thật.
 */
export const estimateTimings = (lines: NarrationLine[], scale = 1): WordTiming[] => {
  const result: WordTiming[] = [];
  for (const line of lines) {
    const words = line.text.split(/\s+/).filter(Boolean);
    const start = (line.startSec + 0.4) * scale * 1000;
    const end = (line.endSec - 0.4) * scale * 1000;
    const weights = words.map((w) => 2 + w.length + (/[.,?!…]$/.test(w) ? 3 : 0));
    const total = weights.reduce((a, b) => a + b, 0);
    let cursor = start;
    words.forEach((word, i) => {
      const span = ((end - start) * weights[i]) / total;
      result.push({ text: word, startMs: Math.round(cursor), endMs: Math.round(cursor + span) });
      cursor += span;
    });
  }
  return result;
};

export type CaptionChunk = {
  words: WordTiming[];
  startMs: number;
  endMs: number;
};

/** Gom từ thành nhịp 4–6 từ, ngắt sớm ở dấu câu hoặc khoảng lặng dài. */
export const chunkWords = (words: WordTiming[], maxWords = 5, minWords = 4): CaptionChunk[] => {
  const chunks: CaptionChunk[] = [];
  let current: WordTiming[] = [];
  const flush = () => {
    if (current.length) {
      chunks.push({ words: current, startMs: current[0].startMs, endMs: current[current.length - 1].endMs });
      current = [];
    }
  };
  words.forEach((word, i) => {
    const next = words[i + 1];
    current.push(word);
    const sentenceEnd = /[.?!…]$/.test(word.text);
    const softBreak = /[,:;]$/.test(word.text) && current.length >= minWords;
    const pause = next !== undefined && next.startMs - word.endMs > 450;
    if (current.length >= maxWords || sentenceEnd || softBreak || pause) flush();
  });
  flush();
  return chunks;
};
