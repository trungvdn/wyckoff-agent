// Âm thanh hội trường (#86 bước 7d, docs/contests.md#âm-thanh): tiếng vỗ tay cắt từ file mẫu (public/sounds, nguồn
// Pixabay, giấy phép Pixabay Content License) theo các mức nhẹ, vừa, mạnh; nhạc nền và nhạc lên nhận giải là file admin
// chọn (server đọc ở thư mục nhạc của lễ, không có thì dùng tiếng kèn tự tổng hợp); thuyết minh đọc từng câu đúng giây
// của câu. Nhạc dừng khi công bố giải, lúc phát biểu, và nhỏ hẳn khi người dẫn nói. Mặc định tắt; chỉ bật khi người xem bấm.
import { ceremonyAudioUrl, ceremonyMusicUrl } from "@/lib/api";
import type { CeremonyMusic, HostLine, ShowSegment } from "@/lib/types";

export type ClapLevel = "mine" | "light" | "medium" | "heavy";

/** Trạng thái kịch bản mỗi lần gọi `tick` (4 lần mỗi giây) */
export interface AudioTick { elapsed: number; running: boolean; seg: ShowSegment | null }

export interface HallAudio {
  applause: (level: ClapLevel) => void;
  tick: (t: AudioTick) => void;
  /** Câu thuyết minh đang đọc (để phần chữ đánh dấu), null khi im lặng */
  speaking: () => HostLine | null;
  close: () => void;
}

const MUSIC_VOL = 0.5;
const DUCK_VOL = 0.04;       // người dẫn đang nói: nhạc gần như tắt
const FADE_STEP = 0.06;      // mỗi lần tick
const STALE_S = 2.5;         // câu trễ hơn chừng này (vào muộn, tua) thì bỏ, không đọc dồn

const CLAPS: Record<ClapLevel, { dur: number; gain: number; layers: number; attack: number; synth: number }> = {
  mine: { dur: 0.9, gain: 0.3, layers: 1, attack: 0.02, synth: 4 },
  light: { dur: 2.2, gain: 0.3, layers: 1, attack: 0.2, synth: 10 },
  medium: { dur: 3.6, gain: 0.55, layers: 2, attack: 0.3, synth: 24 },
  heavy: { dur: 6, gain: 0.8, layers: 3, attack: 0.35, synth: 40 },
};

type Slot = "bg" | "award";

/** Nhạc cần phát ở giây `t` của đoạn: không nhạc khi công bố giải và lúc phát biểu */
export function musicFor(seg: ShowSegment | null, t: number): Slot | null {
  if (!seg) return null;
  if (seg.kind === "speech") return null;
  if (seg.kind === "prize" || seg.kind === "group") return t >= (seg.data?.announce_s ?? 7) ? "award" : null;
  return "bg";
}

export function createHallAudio(code: string, music: CeremonyMusic): HallAudio | null {
  const Ctor = typeof window !== "undefined" ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) : undefined;
  if (!Ctor) return null;
  const ctx = new Ctor();
  const master = ctx.createGain();
  master.gain.value = 0.6;
  master.connect(ctx.destination);
  let closed = false;

  // Tiếng vỗ tay mẫu; chưa tải xong thì dùng tiếng tổng hợp
  let sample: AudioBuffer | null = null;
  fetch("/sounds/applause.mp3")
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then((b) => ctx.decodeAudioData(b))
    .then((buf) => { sample = buf; })
    .catch(() => {});

  const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.25), ctx.sampleRate);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  function synthClap(at: number) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 1100 + Math.random() * 900;
    band.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.3 + Math.random() * 0.2, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.1);
    src.connect(band).connect(g).connect(master);
    src.start(at, Math.random() * 0.1);
    src.stop(at + 0.16);
  }

  // Một lớp vỗ tay: đoạn ngẫu nhiên của file mẫu, tốc độ, vị trí trái phải khác nhau để nhiều lớp nghe như đông người
  function sampleLayer(buf: AudioBuffer, at: number, dur: number, gain: number, attack: number) {
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 0.92 + Math.random() * 0.16;
    const len = Math.min(dur, buf.duration * 0.9);
    const offset = Math.random() * Math.max(0, buf.duration - len * src.playbackRate.value - 0.05);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(gain, at + attack);
    g.gain.setValueAtTime(gain, at + len * 0.55);
    g.gain.linearRampToValueAtTime(0.0001, at + len);
    src.connect(g);
    if (typeof ctx.createStereoPanner === "function") {
      const pan = ctx.createStereoPanner();
      pan.pan.value = Math.random() * 1.2 - 0.6;
      g.connect(pan).connect(master);
    } else {
      g.connect(master);
    }
    src.start(at, offset);
    src.stop(at + len + 0.05);
  }

  function applause(level: ClapLevel) {
    if (closed) return;
    void ctx.resume();
    const c = CLAPS[level];
    const t = ctx.currentTime + 0.01;
    if (!sample) {
      for (let i = 0; i < c.synth; i++) synthClap(t + Math.random() * c.dur * 0.6);
      return;
    }
    for (let i = 0; i < c.layers; i++) {
      sampleLayer(sample, t + (i ? Math.random() * 0.4 : 0), c.dur * (0.85 + Math.random() * 0.3), c.gain / Math.sqrt(i + 1), c.attack);
    }
  }

  function note(freq: number, at: number, dur: number, vol = 0.16) {
    const o = ctx.createOscillator();
    o.type = "triangle";
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.02);
    g.gain.setValueAtTime(vol, at + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(master);
    o.start(at);
    o.stop(at + dur + 0.02);
  }

  function fanfare(big: boolean) {
    void ctx.resume();
    const t = ctx.currentTime + 0.02;
    const seq: [number, number, number][] = big
      ? [[523, 0, 0.18], [659, 0.18, 0.18], [784, 0.36, 0.18], [1047, 0.54, 0.8], [784, 0.54, 0.8], [659, 0.54, 0.8]]
      : [[392, 0, 0.16], [523, 0.16, 0.16], [659, 0.32, 0.55], [523, 0.32, 0.55]];
    for (const [f, d, len] of seq) note(f, t + d, len);
  }

  // Nhạc: mỗi khe một thẻ audio lặp lại, âm lượng chỉnh dần mỗi lần tick
  const slots: Record<Slot, HTMLAudioElement | null> = {
    bg: music.bg ? new Audio(ceremonyMusicUrl(music.bg)) : null,
    award: music.award ? new Audio(ceremonyMusicUrl(music.award)) : null,
  };
  for (const el of Object.values(slots)) {
    if (!el) continue;
    el.loop = true;
    el.preload = "auto";
    el.volume = 0;
  }
  let awardSeg = -1;

  function fade(el: HTMLAudioElement | null, want: number) {
    if (!el) return;
    const v = el.volume + Math.max(-FADE_STEP, Math.min(FADE_STEP, want - el.volume));
    el.volume = Math.max(0, Math.min(1, v));
    if (want > 0 && el.paused) void el.play().catch(() => {});
    if (want === 0 && el.volume === 0 && !el.paused) el.pause();
  }

  // Thuyết minh: hàng đợi các câu đã tới giờ, đọc lần lượt
  const played = new Set<string>();
  const queue: HostLine[] = [];
  let voice: HTMLAudioElement | null = null;
  let current: HostLine | null = null;
  let last = -1;

  function stopVoice() {
    if (voice) {
      voice.onended = null;
      voice.onerror = null;
      voice.pause();
      voice.removeAttribute("src");
    }
    voice = null;
    current = null;
  }

  function next() {
    stopVoice();
    const line = queue.shift();
    if (!line?.audio || closed) return;
    const el = new Audio(ceremonyAudioUrl(code, line.audio));
    el.volume = 1;
    el.onended = () => { if (voice === el) next(); };
    el.onerror = () => { if (voice === el) next(); };
    voice = el;
    current = line;
    void el.play().catch(() => { if (voice === el) next(); });
  }

  function tick({ elapsed, running, seg }: AudioTick) {
    if (closed) return;
    // Tua hoặc nhảy đoạn: bỏ câu đang đọc và hàng đợi
    if (last >= 0 && (elapsed < last - 0.75 || elapsed > last + 3)) {
      queue.length = 0;
      played.clear();
      stopVoice();
    }
    last = elapsed;
    if (!running) {
      voice?.pause();
      fade(slots.bg, 0);
      fade(slots.award, 0);
      return;
    }
    if (voice?.paused) void voice.play().catch(() => {});
    const t = seg ? elapsed - seg.at : 0;

    if (seg?.data) {
      const segIndex = seg.i;
      seg.data.host.forEach((line, i) => {
        const id = `${segIndex}:${i}`;
        if (played.has(id) || t < line.t) return;
        played.add(id);
        if (line.audio && t - line.t < STALE_S) queue.push(line);
      });
      if (!voice && queue.length) next();
    }

    const slot = musicFor(seg, t);
    if (slot === "award" && seg && awardSeg !== seg.i) {
      awardSeg = seg.i;
      if (slots.award) slots.award.currentTime = 0;
      else fanfare(seg.kind === "prize" && !!seg.data?.top);
    }
    const playing: Slot | null = slot === "award" && !slots.award ? "bg" : slot;
    const vol = voice ? DUCK_VOL : MUSIC_VOL;
    fade(slots.bg, playing === "bg" ? vol : 0);
    fade(slots.award, playing === "award" ? vol : 0);
  }

  return {
    applause,
    tick,
    speaking: () => current,
    close() {
      closed = true;
      queue.length = 0;
      stopVoice();
      for (const el of Object.values(slots)) {
        if (!el) continue;
        el.pause();
        el.removeAttribute("src");
      }
      void ctx.close();
    },
  };
}
