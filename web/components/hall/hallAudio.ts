// Âm thanh hội trường (#86 bước 7d): tiếng vỗ tay và đoạn kèn ngắn tự tổng hợp bằng Web Audio, không dùng file nhạc.
// Mặc định tắt; chỉ tạo AudioContext khi người xem bấm bật (trình duyệt chặn âm thanh tự phát).

export interface HallAudio {
  /** Vỗ tay: `n` tiếng rời, rải trong khoảng `spread` giây */
  clap: (n?: number, spread?: number) => void;
  /** Kèn chúc mừng; `big` cho giải cao nhất */
  fanfare: (big?: boolean) => void;
  close: () => void;
}

export function createHallAudio(): HallAudio | null {
  const Ctor = typeof window !== "undefined" ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) : undefined;
  if (!Ctor) return null;
  const ctx = new Ctor();
  const master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);

  // Bộ đệm nhiễu trắng dùng chung cho tiếng vỗ tay
  const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.25), ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  function oneClap(at: number) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 1100 + Math.random() * 900;
    band.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.35 + Math.random() * 0.25, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.09 + Math.random() * 0.05);
    src.connect(band).connect(g).connect(master);
    src.start(at, Math.random() * 0.1);
    src.stop(at + 0.16);
  }

  function note(freq: number, at: number, dur: number, vol = 0.18) {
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

  return {
    clap(n = 1, spread = 0) {
      void ctx.resume();
      const t = ctx.currentTime + 0.01;
      for (let i = 0; i < n; i++) oneClap(t + Math.random() * spread);
    },
    fanfare(big = false) {
      void ctx.resume();
      const t = ctx.currentTime + 0.02;
      const seq: [number, number, number][] = big
        ? [[523, 0, 0.18], [659, 0.18, 0.18], [784, 0.36, 0.18], [1047, 0.54, 0.7], [784, 0.54, 0.7], [659, 0.54, 0.7]]
        : [[392, 0, 0.16], [523, 0.16, 0.16], [659, 0.32, 0.5], [523, 0.32, 0.5]];
      for (const [f, d, len] of seq) note(f, t + d, len);
    },
    close() {
      void ctx.close();
    },
  };
}
