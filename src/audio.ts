/* 轻量 WebAudio 音效:落子"嗒"声、胜利琶音、提示音 */

let ctx: AudioContext | null = null;
let enabled = true;

export function setSfxEnabled(v: boolean) {
  enabled = v;
}

function ac(): AudioContext | null {
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(
  freq: number,
  dur: number,
  opts: { type?: OscillatorType; gain?: number; when?: number; slideTo?: number } = {},
) {
  const c = ac();
  if (!c) return;
  const { type = "sine", gain = 0.12, when = 0, slideTo } = opts;
  const t0 = c.currentTime + when;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

export const sfx = {
  /** 玻璃落子声:短促清脆,音高随手数微变 */
  place(n: number, pink: boolean) {
    if (!enabled) return;
    const base = pink ? 1750 : 1350;
    const vary = 1 + ((n % 5) - 2) * 0.03;
    tone(base * vary, 0.09, { type: "triangle", gain: 0.1, slideTo: base * 0.32 });
    tone(base * 2.02 * vary, 0.05, { type: "sine", gain: 0.045 });
  },
  win() {
    if (!enabled) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
      tone(f, 0.5, { type: "sine", gain: 0.09, when: i * 0.11 }),
    );
    tone(1568, 0.8, { type: "sine", gain: 0.04, when: 0.46 });
  },
  draw() {
    if (!enabled) return;
    tone(392, 0.3, { type: "sine", gain: 0.08 });
    tone(311, 0.42, { type: "sine", gain: 0.08, when: 0.16 });
  },
  undo() {
    if (!enabled) return;
    tone(300, 0.08, { type: "triangle", gain: 0.07, slideTo: 190 });
  },
  ui() {
    if (!enabled) return;
    tone(680, 0.06, { type: "sine", gain: 0.05 });
  },
};
