/**
 * Generative 124 BPM Bright Upbeat Terraria-Inspired Adventure Menu Theme ("Adventure")
 * Pure Web Audio API (zero external audio files):
 * - Key: G Major / C Lydian — sunny, playful, energizing exploration loop
 * - 16-bar A/B structure:
 *   - Section A (bars 1–8): Gmaj7 -> Dadd9 -> Em7 -> Cmaj9
 *   - Section B (bars 9–16): Cmaj9 -> G/B -> Am7 -> D7sus4/D
 * - Warm organic layered instruments:
 *   1. Woody marimba / soft square-triangle lead melody (LP 2200 Hz)
 *   2. Bouncy syncopated picked bassline (triangle + filtered sawtooth, LP 520 Hz)
 *   3. Sparkling 8th-note major-chord marimba/celesta arpeggios panned gently L/R
 *   4. Light acoustic shaker, woody rim-tap, and warm soft acoustic kick groove
 *   5. Short bright room reverb (1.1 s) + light stereo delay
 */

const BPM = 124;
const BEAT_SEC = 60 / BPM;
const SIXTEENTH_SEC = BEAT_SEC / 4;

interface AdventureBarGroup {
  bass: Array<{ step: number; hz: number; durBeats: number; vel: number }>;
  arpHz: number[];
  lead: Array<{ step: number; hz: number; durBeats: number; vel: number }>;
  padHz: number[];
  bSection?: boolean;
}

// Each entry covers 2 bars (32 sixteenth steps); 8 entries = 16 bars total.
const PROGRESSION: AdventureBarGroup[] = [
  // Bars 1–2: Gmaj7 (bright sunny kickoff)
  {
    padHz: [196.0, 246.94, 293.66, 369.99],
    arpHz: [392.0, 493.88, 587.33, 739.99, 783.99],
    bass: [
      { step: 0, hz: 98.0, durBeats: 0.7, vel: 0.95 },
      { step: 6, hz: 146.83, durBeats: 0.45, vel: 0.72 },
      { step: 8, hz: 98.0, durBeats: 0.65, vel: 0.85 },
      { step: 14, hz: 123.47, durBeats: 0.45, vel: 0.7 },
      { step: 16, hz: 98.0, durBeats: 0.7, vel: 0.92 },
      { step: 22, hz: 146.83, durBeats: 0.45, vel: 0.75 },
      { step: 24, hz: 185.0, durBeats: 0.55, vel: 0.68 },
      { step: 28, hz: 146.83, durBeats: 0.5, vel: 0.72 }
    ],
    lead: [
      { step: 0, hz: 587.33, durBeats: 0.85, vel: 0.92 }, // D5
      { step: 4, hz: 739.99, durBeats: 0.65, vel: 0.82 }, // F#5
      { step: 8, hz: 783.99, durBeats: 1.1, vel: 1.0 }, // G5
      { step: 14, hz: 659.25, durBeats: 0.5, vel: 0.78 }, // E5
      { step: 16, hz: 587.33, durBeats: 0.85, vel: 0.88 }, // D5
      { step: 20, hz: 493.88, durBeats: 0.65, vel: 0.8 }, // B4
      { step: 24, hz: 587.33, durBeats: 1.0, vel: 0.9 }, // D5
      { step: 30, hz: 659.25, durBeats: 0.45, vel: 0.72 } // E5
    ]
  },
  // Bars 3–4: Dadd9 (playful climb)
  {
    padHz: [146.83, 220.0, 293.66, 329.63],
    arpHz: [293.66, 369.99, 440.0, 659.25, 739.99],
    bass: [
      { step: 0, hz: 73.42, durBeats: 0.7, vel: 0.95 },
      { step: 6, hz: 110.0, durBeats: 0.45, vel: 0.72 },
      { step: 8, hz: 73.42, durBeats: 0.65, vel: 0.85 },
      { step: 14, hz: 92.5, durBeats: 0.45, vel: 0.7 },
      { step: 16, hz: 73.42, durBeats: 0.7, vel: 0.92 },
      { step: 22, hz: 110.0, durBeats: 0.45, vel: 0.75 },
      { step: 24, hz: 146.83, durBeats: 0.55, vel: 0.72 },
      { step: 28, hz: 123.47, durBeats: 0.5, vel: 0.74 }
    ],
    lead: [
      { step: 0, hz: 739.99, durBeats: 0.9, vel: 0.94 }, // F#5
      { step: 4, hz: 659.25, durBeats: 0.6, vel: 0.82 }, // E5
      { step: 8, hz: 587.33, durBeats: 0.9, vel: 0.9 }, // D5
      { step: 12, hz: 440.0, durBeats: 0.7, vel: 0.8 }, // A4
      { step: 16, hz: 587.33, durBeats: 0.85, vel: 0.88 }, // D5
      { step: 20, hz: 659.25, durBeats: 0.65, vel: 0.85 }, // E5
      { step: 24, hz: 739.99, durBeats: 1.25, vel: 0.96 } // F#5
    ]
  },
  // Bars 5–6: Em7 (bouncy groove)
  {
    padHz: [164.81, 196.0, 246.94, 293.66],
    arpHz: [329.63, 392.0, 493.88, 587.33, 783.99],
    bass: [
      { step: 0, hz: 82.41, durBeats: 0.7, vel: 0.95 },
      { step: 6, hz: 123.47, durBeats: 0.45, vel: 0.74 },
      { step: 8, hz: 82.41, durBeats: 0.65, vel: 0.84 },
      { step: 14, hz: 98.0, durBeats: 0.45, vel: 0.72 },
      { step: 16, hz: 82.41, durBeats: 0.7, vel: 0.92 },
      { step: 22, hz: 123.47, durBeats: 0.45, vel: 0.76 },
      { step: 24, hz: 146.83, durBeats: 0.55, vel: 0.74 },
      { step: 28, hz: 123.47, durBeats: 0.45, vel: 0.72 }
    ],
    lead: [
      { step: 0, hz: 783.99, durBeats: 0.8, vel: 0.96 }, // G5
      { step: 4, hz: 880.0, durBeats: 0.55, vel: 0.86 }, // A5
      { step: 8, hz: 987.77, durBeats: 1.1, vel: 1.0 }, // B5
      { step: 14, hz: 783.99, durBeats: 0.55, vel: 0.84 }, // G5
      { step: 16, hz: 659.25, durBeats: 0.85, vel: 0.9 }, // E5
      { step: 20, hz: 587.33, durBeats: 0.65, vel: 0.82 }, // D5
      { step: 24, hz: 493.88, durBeats: 1.1, vel: 0.88 } // B4
    ]
  },
  // Bars 7–8: Cmaj9 (warm sunny cadence)
  {
    padHz: [130.81, 196.0, 246.94, 293.66],
    arpHz: [261.63, 329.63, 392.0, 493.88, 587.33],
    bass: [
      { step: 0, hz: 65.41, durBeats: 0.7, vel: 0.95 },
      { step: 6, hz: 98.0, durBeats: 0.45, vel: 0.74 },
      { step: 8, hz: 65.41, durBeats: 0.65, vel: 0.86 },
      { step: 14, hz: 82.41, durBeats: 0.45, vel: 0.72 },
      { step: 16, hz: 73.42, durBeats: 0.7, vel: 0.9 },
      { step: 22, hz: 110.0, durBeats: 0.45, vel: 0.74 },
      { step: 24, hz: 146.83, durBeats: 0.6, vel: 0.78 },
      { step: 28, hz: 110.0, durBeats: 0.45, vel: 0.74 }
    ],
    lead: [
      { step: 0, hz: 523.25, durBeats: 0.8, vel: 0.9 }, // C5
      { step: 4, hz: 587.33, durBeats: 0.6, vel: 0.86 }, // D5
      { step: 8, hz: 659.25, durBeats: 0.95, vel: 0.95 }, // E5
      { step: 14, hz: 587.33, durBeats: 0.5, vel: 0.82 }, // D5
      { step: 16, hz: 739.99, durBeats: 0.85, vel: 0.92 }, // F#5
      { step: 22, hz: 659.25, durBeats: 0.55, vel: 0.84 }, // E5
      { step: 26, hz: 587.33, durBeats: 0.9, vel: 0.9 } // D5
    ]
  },
  // Bars 9–10 (Section B): Cmaj9 heroic lift
  {
    bSection: true,
    padHz: [130.81, 196.0, 246.94, 329.63],
    arpHz: [329.63, 392.0, 493.88, 587.33, 659.25],
    bass: [
      { step: 0, hz: 65.41, durBeats: 0.7, vel: 0.98 },
      { step: 6, hz: 98.0, durBeats: 0.45, vel: 0.78 },
      { step: 8, hz: 130.81, durBeats: 0.6, vel: 0.88 },
      { step: 14, hz: 98.0, durBeats: 0.45, vel: 0.74 },
      { step: 16, hz: 65.41, durBeats: 0.7, vel: 0.95 },
      { step: 22, hz: 98.0, durBeats: 0.45, vel: 0.76 },
      { step: 24, hz: 130.81, durBeats: 0.6, vel: 0.86 },
      { step: 30, hz: 123.47, durBeats: 0.4, vel: 0.74 }
    ],
    lead: [
      { step: 0, hz: 659.25, durBeats: 0.9, vel: 0.95 }, // E5
      { step: 4, hz: 783.99, durBeats: 0.65, vel: 0.9 }, // G5
      { step: 8, hz: 987.77, durBeats: 1.0, vel: 1.0 }, // B5
      { step: 14, hz: 880.0, durBeats: 0.55, vel: 0.86 }, // A5
      { step: 16, hz: 783.99, durBeats: 0.9, vel: 0.94 }, // G5
      { step: 20, hz: 880.0, durBeats: 0.6, vel: 0.88 }, // A5
      { step: 24, hz: 1046.5, durBeats: 1.15, vel: 1.0 } // C6
    ]
  },
  // Bars 11–12 (Section B): G/B bright stride
  {
    bSection: true,
    padHz: [123.47, 196.0, 246.94, 293.66],
    arpHz: [392.0, 493.88, 587.33, 739.99, 987.77],
    bass: [
      { step: 0, hz: 61.74, durBeats: 0.7, vel: 0.96 },
      { step: 6, hz: 98.0, durBeats: 0.45, vel: 0.76 },
      { step: 8, hz: 123.47, durBeats: 0.6, vel: 0.88 },
      { step: 14, hz: 98.0, durBeats: 0.45, vel: 0.74 },
      { step: 16, hz: 61.74, durBeats: 0.7, vel: 0.94 },
      { step: 22, hz: 98.0, durBeats: 0.45, vel: 0.76 },
      { step: 24, hz: 146.83, durBeats: 0.6, vel: 0.84 },
      { step: 28, hz: 123.47, durBeats: 0.5, vel: 0.78 }
    ],
    lead: [
      { step: 0, hz: 987.77, durBeats: 0.85, vel: 0.98 }, // B5
      { step: 4, hz: 880.0, durBeats: 0.6, vel: 0.88 }, // A5
      { step: 8, hz: 783.99, durBeats: 1.0, vel: 0.96 }, // G5
      { step: 14, hz: 739.99, durBeats: 0.55, vel: 0.84 }, // F#5
      { step: 16, hz: 783.99, durBeats: 0.85, vel: 0.94 }, // G5
      { step: 22, hz: 587.33, durBeats: 0.65, vel: 0.86 }, // D5
      { step: 26, hz: 493.88, durBeats: 0.85, vel: 0.84 } // B4
    ]
  },
  // Bars 13–14 (Section B): Am7 playful hop
  {
    bSection: true,
    padHz: [110.0, 196.0, 261.63, 329.63],
    arpHz: [261.63, 329.63, 392.0, 440.0, 659.25],
    bass: [
      { step: 0, hz: 110.0, durBeats: 0.7, vel: 0.96 },
      { step: 6, hz: 130.81, durBeats: 0.45, vel: 0.76 },
      { step: 8, hz: 110.0, durBeats: 0.65, vel: 0.86 },
      { step: 14, hz: 82.41, durBeats: 0.45, vel: 0.74 },
      { step: 16, hz: 110.0, durBeats: 0.7, vel: 0.92 },
      { step: 22, hz: 164.81, durBeats: 0.45, vel: 0.78 },
      { step: 24, hz: 130.81, durBeats: 0.6, vel: 0.82 },
      { step: 28, hz: 110.0, durBeats: 0.5, vel: 0.76 }
    ],
    lead: [
      { step: 0, hz: 659.25, durBeats: 0.8, vel: 0.92 }, // E5
      { step: 4, hz: 523.25, durBeats: 0.6, vel: 0.84 }, // C5
      { step: 8, hz: 659.25, durBeats: 0.85, vel: 0.92 }, // E5
      { step: 12, hz: 783.99, durBeats: 0.65, vel: 0.9 }, // G5
      { step: 16, hz: 880.0, durBeats: 0.95, vel: 1.0 }, // A5
      { step: 22, hz: 783.99, durBeats: 0.55, vel: 0.88 }, // G5
      { step: 26, hz: 659.25, durBeats: 0.85, vel: 0.88 } // E5
    ]
  },
  // Bars 15–16 (Section B): D7sus4 -> D bright turnaround back home to G
  {
    bSection: true,
    padHz: [146.83, 196.0, 220.0, 293.66],
    arpHz: [293.66, 392.0, 440.0, 587.33, 739.99],
    bass: [
      { step: 0, hz: 73.42, durBeats: 0.7, vel: 0.96 },
      { step: 6, hz: 110.0, durBeats: 0.45, vel: 0.78 },
      { step: 8, hz: 146.83, durBeats: 0.65, vel: 0.88 },
      { step: 14, hz: 110.0, durBeats: 0.45, vel: 0.76 },
      { step: 16, hz: 73.42, durBeats: 0.7, vel: 0.96 },
      { step: 22, hz: 92.5, durBeats: 0.45, vel: 0.78 },
      { step: 24, hz: 110.0, durBeats: 0.55, vel: 0.84 },
      { step: 28, hz: 146.83, durBeats: 0.5, vel: 0.86 }
    ],
    lead: [
      { step: 0, hz: 783.99, durBeats: 0.9, vel: 0.94 }, // G5
      { step: 6, hz: 739.99, durBeats: 0.65, vel: 0.88 }, // F#5
      { step: 12, hz: 659.25, durBeats: 0.65, vel: 0.84 }, // E5
      { step: 16, hz: 587.33, durBeats: 0.9, vel: 0.92 }, // D5
      { step: 22, hz: 659.25, durBeats: 0.55, vel: 0.86 }, // E5
      { step: 26, hz: 739.99, durBeats: 0.65, vel: 0.94 }, // F#5
      { step: 30, hz: 783.99, durBeats: 0.4, vel: 0.88 } // G5 pickup
    ]
  }
];

function makeBrightRoomImpulse(ctx: AudioContext, seconds = 1.1): AudioBuffer {
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * seconds);
  const impulse = ctx.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const tNorm = i / len;
      const env = Math.pow(1 - tNorm, 2.8) * (i < 180 ? i / 180 : 1);
      const n = Math.random() * 2 - 1;
      lp = lp * 0.42 + n * 0.58;
      data[i] = lp * env;
    }
  }
  return impulse;
}

export class TerrariaMusicEngine {
  private ctx: AudioContext;
  private outBus: AudioNode;
  private masterGain: GainNode;
  private dryBus: GainNode;
  private reverbSend: GainNode;
  private delaySend: GainNode;
  private noiseBuffer: AudioBuffer;

  private running = false;
  private timerId: number | null = null;
  private step = 0; // 16th-note step across 8 groups × 32 steps = 256 steps
  private nextNoteTime = 0;

  constructor(ctx: AudioContext, destination: AudioNode) {
    this.ctx = ctx;
    this.outBus = destination;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0;

    // Gentle warmth & headroom control
    const highShelf = ctx.createBiquadFilter();
    highShelf.type = 'lowpass';
    highShelf.frequency.value = 6800;
    highShelf.Q.value = 0.5;
    highShelf.connect(this.masterGain).connect(this.outBus);

    this.dryBus = ctx.createGain();
    this.dryBus.gain.value = 0.85;
    this.dryBus.connect(highShelf);

    // Short bright room reverb
    const reverb = ctx.createConvolver();
    reverb.buffer = makeBrightRoomImpulse(ctx, 1.1);
    const revHp = ctx.createBiquadFilter();
    revHp.type = 'highpass';
    revHp.frequency.value = 260;
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.28;
    this.reverbSend.connect(revHp).connect(reverb).connect(highShelf);

    // Light upbeat dotted-8th stereo slap delay
    const dL = ctx.createDelay(0.8);
    const dR = ctx.createDelay(0.8);
    dL.delayTime.value = BEAT_SEC * 0.75;
    dR.delayTime.value = BEAT_SEC * 0.5;
    const fb = ctx.createGain();
    fb.gain.value = 0.24;
    const dLp = ctx.createBiquadFilter();
    dLp.type = 'lowpass';
    dLp.frequency.value = 2600;
    const panL = ctx.createStereoPanner();
    const panR = ctx.createStereoPanner();
    panL.pan.value = -0.45;
    panR.pan.value = 0.45;
    this.delaySend = ctx.createGain();
    this.delaySend.gain.value = 0.18;
    this.delaySend.connect(dL);
    dL.connect(dLp).connect(panL).connect(highShelf);
    dL.connect(fb).connect(dR);
    dR.connect(panR).connect(highShelf);

    // Short noise buffer for light shaker & rim ticks
    const nLen = Math.floor(ctx.sampleRate * 0.12);
    this.noiseBuffer = ctx.createBuffer(1, nLen, ctx.sampleRate);
    const nd = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < nLen; i++) nd[i] = Math.random() * 2 - 1;
  }

  public isRunning(): boolean {
    return this.running;
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.step = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.06;
    const t = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(t);
    this.masterGain.gain.setValueAtTime(0.0001, t);
    this.masterGain.gain.linearRampToValueAtTime(0.55, t + 0.45);
    this.timerId = window.setInterval(() => this.scheduler(), 28);
  }

  public stop(): void {
    if (!this.running) return;
    this.running = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    const t = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(t);
    this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), t);
    this.masterGain.gain.linearRampToValueAtTime(0.0001, t + 0.35);
  }

  public dispose(): void {
    this.stop();
    try {
      this.masterGain.disconnect();
    } catch {
      // ignore
    }
  }

  private scheduler(): void {
    if (!this.running || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (this.nextNoteTime < now - 0.15) {
      this.nextNoteTime = now + 0.04;
    }
    while (this.nextNoteTime < now + 0.16) {
      this.scheduleStep(this.step, this.nextNoteTime);
      // Very gentle upbeat swing on odd 16th steps
      const swing = this.step % 2 === 0 ? 0.011 : -0.011;
      this.nextNoteTime += SIXTEENTH_SEC + swing;
      this.step = (this.step + 1) % 256;
    }
  }

  private scheduleStep(globalStep: number, time: number): void {
    const groupIdx = Math.floor(globalStep / 32) % PROGRESSION.length;
    const localStep = globalStep % 32;
    const group = PROGRESSION[groupIdx];

    // 1. Warm subtle background pad every 2 bars (adds glue & cheerfulness)
    if (localStep === 0) {
      this.playWarmPad(group.padHz, time, 32 * SIXTEENTH_SEC, group.bSection ? 0.045 : 0.032);
    }

    // 2. Bouncy syncopated bassline
    for (const b of group.bass) {
      if (b.step === localStep) {
        this.playBouncyBass(b.hz, time, b.durBeats * BEAT_SEC, b.vel * 0.16);
      }
    }

    // 3. Sparkling 8th-note marimba/celesta chord arpeggios
    if (localStep % 2 === 0) {
      const arpIdx = ((localStep / 2) + (group.bSection ? 1 : 0)) % group.arpHz.length;
      const hz = group.arpHz[arpIdx];
      const pan = (localStep % 4 === 0 ? -0.35 : 0.35);
      const vel = localStep % 4 === 0 ? 0.068 : 0.05;
      this.playArpPluck(hz, time, vel, pan);
    }

    // 4. Warm playful marimba / soft square-triangle lead melody
    for (const n of group.lead) {
      if (n.step === localStep) {
        this.playLeadMelody(n.hz, time, n.durBeats * BEAT_SEC, n.vel * (group.bSection ? 0.11 : 0.095));
      }
    }

    // 5. Light acoustic kick / woody rim / shaker groove
    const barStep = localStep % 16;
    if (barStep === 0 || barStep === 8 || (group.bSection && barStep === 14)) {
      this.playSoftKick(time, barStep === 0 ? 0.12 : 0.085);
    }
    if (barStep === 4 || barStep === 12) {
      this.playWoodRim(time, group.bSection ? 0.048 : 0.036);
    }
    if (localStep % 2 === 0) {
      const accented = localStep % 4 === 2;
      this.playShaker(time, accented ? 0.032 : 0.018);
    }
  }

  private playLeadMelody(hz: number, time: number, dur: number, peak: number): void {
    const tri = this.ctx.createOscillator();
    tri.type = 'triangle';
    tri.frequency.setValueAtTime(hz, time);

    const sq = this.ctx.createOscillator();
    sq.type = 'square';
    sq.frequency.setValueAtTime(hz, time);

    const sqMix = this.ctx.createGain();
    sqMix.gain.value = 0.22;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 1.6;
    filter.frequency.setValueAtTime(3200, time);
    filter.frequency.exponentialRampToValueAtTime(1450, time + Math.min(0.28, dur));

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.012);
    env.gain.exponentialRampToValueAtTime(peak * 0.42, time + 0.09);
    env.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.18, dur));

    // Tiny woody marimba mallet transient
    const click = this.ctx.createOscillator();
    click.type = 'sine';
    click.frequency.setValueAtTime(hz * 3.0, time);
    click.frequency.exponentialRampToValueAtTime(hz * 1.1, time + 0.02);
    const clickG = this.ctx.createGain();
    clickG.gain.setValueAtTime(peak * 0.26, time);
    clickG.gain.exponentialRampToValueAtTime(0.0001, time + 0.026);
    click.connect(clickG).connect(this.dryBus);
    click.start(time);
    click.stop(time + 0.032);

    tri.connect(filter);
    sq.connect(sqMix).connect(filter);
    filter.connect(env);
    env.connect(this.dryBus);
    env.connect(this.reverbSend);
    env.connect(this.delaySend);

    tri.start(time);
    sq.start(time);
    tri.stop(time + Math.max(0.2, dur + 0.03));
    sq.stop(time + Math.max(0.2, dur + 0.03));
  }

  private playBouncyBass(hz: number, time: number, dur: number, peak: number): void {
    const tri = this.ctx.createOscillator();
    tri.type = 'triangle';
    tri.frequency.setValueAtTime(hz, time);

    const saw = this.ctx.createOscillator();
    saw.type = 'sawtooth';
    saw.frequency.setValueAtTime(hz, time);
    const sawMix = this.ctx.createGain();
    sawMix.gain.value = 0.28;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(780, time);
    lp.frequency.exponentialRampToValueAtTime(280, time + Math.min(0.18, dur));

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.14, dur));

    tri.connect(lp);
    saw.connect(sawMix).connect(lp);
    lp.connect(env).connect(this.dryBus);

    tri.start(time);
    saw.start(time);
    tri.stop(time + dur + 0.03);
    saw.stop(time + dur + 0.03);
  }

  private playArpPluck(hz: number, time: number, peak: number, panVal: number): void {
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(hz, time);

    const shimmer = this.ctx.createOscillator();
    shimmer.type = 'sine';
    shimmer.frequency.setValueAtTime(hz * 2, time);
    const sMix = this.ctx.createGain();
    sMix.gain.value = 0.16;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.26);

    const pan = this.ctx.createStereoPanner();
    pan.pan.value = panVal;

    osc.connect(env);
    shimmer.connect(sMix).connect(env);
    env.connect(pan);
    pan.connect(this.dryBus);
    pan.connect(this.reverbSend);

    osc.start(time);
    shimmer.start(time);
    osc.stop(time + 0.29);
    shimmer.stop(time + 0.29);
  }

  private playWarmPad(freqs: number[], time: number, dur: number, peakPerNote: number): void {
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1150;
    const env = this.ctx.createGain();
    const safeDur = Math.max(1.0, dur);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(1.0, time + 0.4);
    env.gain.setValueAtTime(1.0, Math.max(time + 0.41, time + safeDur - 0.55));
    env.gain.linearRampToValueAtTime(0.0001, time + safeDur);
    lp.connect(env);
    env.connect(this.dryBus);
    env.connect(this.reverbSend);

    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;
      const g = this.ctx.createGain();
      g.gain.value = peakPerNote;
      osc.connect(g).connect(lp);
      osc.start(time);
      osc.stop(time + dur + 0.05);
    }
  }

  private playSoftKick(time: number, peak: number): void {
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, time);
    osc.frequency.exponentialRampToValueAtTime(48, time + 0.095);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(peak, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);
    osc.connect(g).connect(this.dryBus);
    osc.start(time);
    osc.stop(time + 0.16);
  }

  private playWoodRim(time: number, peak: number): void {
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920, time);
    osc.frequency.exponentialRampToValueAtTime(360, time + 0.028);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(peak, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.036);
    osc.connect(g).connect(this.dryBus);
    osc.connect(this.reverbSend);
    osc.start(time);
    osc.stop(time + 0.045);
  }

  private playShaker(time: number, peak: number): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 5800 + Math.random() * 600;
    bp.Q.value = 1.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(peak, time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.055);
    src.connect(bp).connect(g).connect(this.dryBus);
    src.start(time);
    src.stop(time + 0.065);
  }
}
