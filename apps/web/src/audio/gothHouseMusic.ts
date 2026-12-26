/**
 * Generative 114 BPM Chill Lo-Fi Ambient Atmospheric Goth House Menu Music.
 * Pure Web Audio API (zero external copyrighted audio files):
 * - Stereo algorithmic dark plate reverb (2.8 s decay)
 * - Analog tape saturation + warm 3.4 kHz lo-fi lowpass + subtle vinyl crackle
 * - Velvety deep-house 4-on-the-floor kick, dusty off-beat hats, cavernous rim/clap
 * - Slow detuned dark minor-9th synth pads (Cm9 -> Abmaj7 -> Fm9 -> G7#5b9)
 * - Hypnotic sidechained sub-bass + haunting dotted-eighth ping-pong delay bell plucks
 */

const BPM = 114;
const BEAT_SEC = 60 / BPM;
const SIXTEENTH_SEC = BEAT_SEC / 4;

interface ChordDef {
  bassHz: number;
  padHz: number[];
  pluckHz: number[];
}

// Dark nocturnal C minor progression: Cm9 -> Abmaj7 -> Fm9 -> G7(#5b9)
const PROGRESSION: ChordDef[] = [
  {
    bassHz: 65.41, // C2
    padHz: [130.81, 155.56, 196.0, 233.08, 293.66],
    pluckHz: [311.13, 392.0, 466.16, 587.33]
  },
  {
    bassHz: 51.91, // Ab1
    padHz: [103.83, 155.56, 196.0, 246.94, 311.13],
    pluckHz: [311.13, 392.0, 493.88, 523.25]
  },
  {
    bassHz: 43.65, // F1
    padHz: [130.81, 155.56, 174.61, 207.65, 261.63],
    pluckHz: [261.63, 311.13, 349.23, 415.3]
  },
  {
    bassHz: 49.0, // G1
    padHz: [123.47, 155.56, 196.0, 220.0, 293.66],
    pluckHz: [293.66, 311.13, 392.0, 466.16]
  }
];

function makeDarkTapeCurve(): Float32Array<ArrayBuffer> {
  const n = 512;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    // Soft analog warmth saturation
    curve[i] = Math.tanh(x * 1.45) / Math.tanh(1.45);
  }
  return curve;
}

function makeDarkPlateImpulse(ctx: AudioContext, seconds = 2.8): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * seconds);
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, 2.6);
      const noise = Math.random() * 2 - 1;
      // Dark damping filter so reverb sounds velvety & nocturnal
      lp = lp * 0.72 + noise * 0.28;
      data[i] = lp * env;
    }
  }
  return impulse;
}

function makeVinylBuffer(ctx: AudioContext): AudioBuffer {
  const length = ctx.sampleRate * 3;
  const buf = ctx.createBuffer(1, length, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i++) {
    // Gentle warm hiss + sparse tiny crackle pops
    const dust = Math.random() < 0.00055 ? (Math.random() * 2 - 1) * 0.55 : 0;
    last = last * 0.92 + (Math.random() * 2 - 1) * 0.025;
    d[i] = last + dust;
  }
  return buf;
}

export class GothHouseMusicEngine {
  private ctx: AudioContext;
  private outBus: AudioNode;
  private masterGain: GainNode;
  private sidechainGain: GainNode;
  private reverbNode: ConvolverNode;
  private reverbSend: GainNode;
  private delayLeft: DelayNode;
  private delayRight: DelayNode;
  private delaySend: GainNode;
  private noiseBuffer: AudioBuffer;
  private vinylSrc: AudioBufferSourceNode | null = null;
  private vinylGain: GainNode;
  private vinylTimerId: number | null = null;

  private running = false;
  private timerId: number | null = null;
  private step = 0; // 16th-note step counter
  private nextNoteTime = 0;

  constructor(ctx: AudioContext, destination: AudioNode) {
    this.ctx = ctx;
    this.outBus = destination;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0;

    // Warm lo-fi tape bus: WaveShaper -> 3.4 kHz lowpass -> masterGain
    const tape = ctx.createWaveShaper();
    tape.curve = makeDarkTapeCurve();
    const lofiLp = ctx.createBiquadFilter();
    lofiLp.type = 'lowpass';
    lofiLp.frequency.value = 3400;
    lofiLp.Q.value = 0.7;

    tape.connect(lofiLp).connect(this.masterGain).connect(this.outBus);

    // Sidechain ducking bus for pads & bass
    this.sidechainGain = ctx.createGain();
    this.sidechainGain.gain.value = 1;
    this.sidechainGain.connect(tape);

    // Dark stereo plate reverb
    this.reverbNode = ctx.createConvolver();
    this.reverbNode.buffer = makeDarkPlateImpulse(ctx, 2.8);
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.58;
    const revHp = ctx.createBiquadFilter();
    revHp.type = 'highpass';
    revHp.frequency.value = 140;
    this.reverbSend.connect(revHp).connect(this.reverbNode).connect(tape);

    // Dotted-eighth stereo ping-pong tape delay
    this.delayLeft = ctx.createDelay(1.0);
    this.delayRight = ctx.createDelay(1.0);
    this.delayLeft.delayTime.value = BEAT_SEC * 0.75;
    this.delayRight.delayTime.value = BEAT_SEC * 0.75;
    const fbL = ctx.createGain();
    const fbR = ctx.createGain();
    fbL.gain.value = 0.42;
    fbR.gain.value = 0.42;
    const delayLp = ctx.createBiquadFilter();
    delayLp.type = 'lowpass';
    delayLp.frequency.value = 1800;

    const panL = ctx.createStereoPanner();
    const panR = ctx.createStereoPanner();
    panL.pan.value = -0.65;
    panR.pan.value = 0.65;

    this.delaySend = ctx.createGain();
    this.delaySend.gain.value = 0.36;

    this.delaySend.connect(this.delayLeft);
    this.delayLeft.connect(delayLp).connect(panL).connect(this.reverbSend);
    this.delayLeft.connect(fbL).connect(this.delayRight);
    this.delayRight.connect(panR).connect(this.reverbSend);
    this.delayRight.connect(fbR).connect(this.delayLeft);
    panL.connect(tape);
    panR.connect(tape);

    // Shared short white noise buffer for hats/claps
    const nLen = Math.floor(ctx.sampleRate * 0.6);
    this.noiseBuffer = ctx.createBuffer(1, nLen, ctx.sampleRate);
    const nd = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < nLen; i++) nd[i] = Math.random() * 2 - 1;

    // Subtle vinyl crackle bed
    this.vinylGain = ctx.createGain();
    this.vinylGain.gain.value = 0.032;
    this.vinylGain.connect(tape);
  }

  public isRunning(): boolean {
    return this.running;
  }

  public start(): void {
    if (this.running) return;
    if (this.vinylTimerId !== null) {
      window.clearTimeout(this.vinylTimerId);
      this.vinylTimerId = null;
    }
    this.running = true;
    this.step = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.08;

    // Smooth atmospheric fade-in
    this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
    this.masterGain.gain.setTargetAtTime(0.72, this.ctx.currentTime, 0.55);

    if (!this.vinylSrc) {
      const src = this.ctx.createBufferSource();
      src.buffer = makeVinylBuffer(this.ctx);
      src.loop = true;
      src.connect(this.vinylGain);
      src.start();
      this.vinylSrc = src;
    }

    // Lookahead scheduler (tight musical timing)
    this.timerId = window.setInterval(() => this.scheduler(), 45);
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
    this.masterGain.gain.setTargetAtTime(0, t, 0.35);
    if (this.vinylSrc) {
      const src = this.vinylSrc;
      this.vinylSrc = null;
      this.vinylTimerId = window.setTimeout(() => {
        try {
          src.stop();
        } catch {
          // ignore
        }
        this.vinylTimerId = null;
      }, 1100);
    }
  }

  private scheduler(): void {
    if (!this.running || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (this.nextNoteTime < now - 0.15) {
      this.nextNoteTime = now + 0.04;
    }
    const lookahead = 0.16;
    while (this.nextNoteTime < now + lookahead) {
      this.scheduleStep(this.step, this.nextNoteTime);
      this.nextNoteTime += SIXTEENTH_SEC;
      this.step = (this.step + 1) % 128; // 8-bar loop
    }
  }

  private scheduleStep(step: number, time: number): void {
    const bar = Math.floor(step / 16);
    const beatInBar = step % 16;
    const chord = PROGRESSION[Math.floor(bar / 2) % PROGRESSION.length];

    // 1. Muted velvety deep-house 4-on-the-floor kick (beats 0, 4, 8, 12)
    if (beatInBar % 4 === 0) {
      this.playKick(time);
      // Sidechain duck on pads/sub
      this.sidechainGain.gain.cancelScheduledValues(time);
      this.sidechainGain.gain.setValueAtTime(0.42, time);
      this.sidechainGain.gain.exponentialRampToValueAtTime(1.0, time + BEAT_SEC * 0.65);
    }

    // 2. Cavernous lo-fi rim / soft clap on beats 2 & 4 (steps 4, 12)
    if (beatInBar === 4 || beatInBar === 12) {
      this.playRimClap(time);
    }

    // 3. Dusty off-beat open/closed hi-hat groove (slight lo-fi swing on odd 16ths)
    if (beatInBar % 4 === 2) {
      this.playHat(time, 0.095, 0.14); // off-beat shimmer
    } else if (beatInBar === 7 || beatInBar === 15) {
      this.playHat(time + 0.012, 0.042, 0.06); // swung ghost hat
    }

    // 4. Lush dark minor-9th atmospheric pad every 2 bars
    if (bar % 2 === 0 && beatInBar === 0) {
      this.playPadChord(chord.padHz, time, BEAT_SEC * 8.1);
    }

    // 5. Hypnotic sub-bass pulse (off-beat deep house movement)
    if (beatInBar === 0 || beatInBar === 6 || beatInBar === 10 || beatInBar === 14) {
      const freq = beatInBar === 14 ? chord.bassHz * 1.122 : chord.bassHz; // subtle minor-2nd tension
      this.playSubBass(freq, time, SIXTEENTH_SEC * (beatInBar === 0 ? 5.2 : 3.2));
    }

    // 6. Haunting dark bell / Rhodes plucks feeding dotted-eighth tape delay
    const pluckTriggers = [0, 3, 6, 11, 14];
    if (pluckTriggers.includes(beatInBar) && (bar + step) % 2 === 0) {
      const idx = Math.floor((step * 7 + bar * 3) % chord.pluckHz.length);
      this.playPluck(chord.pluckHz[idx], time);
    }
  }

  private playKick(time: number): void {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 175;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, time);
    osc.frequency.exponentialRampToValueAtTime(48, time + 0.09);
    g.gain.setValueAtTime(0.46, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.34);
    osc.connect(lp).connect(g).connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.36);
  }

  private playRimClap(time: number): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1150;
    bp.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.11, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.14);
    src.connect(bp).connect(g);
    g.connect(this.masterGain);
    g.connect(this.reverbSend);
    src.start(time);
    src.stop(time + 0.16);
  }

  private playHat(time: number, peak: number, dur: number): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5200;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(peak, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    src.connect(hp).connect(g);
    g.connect(this.masterGain);
    g.connect(this.reverbSend);
    src.start(time);
    src.stop(time + dur + 0.02);
  }

  private playPadChord(freqs: number[], time: number, dur: number): void {
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(380, time);
    filter.frequency.linearRampToValueAtTime(920, time + dur * 0.45);
    filter.frequency.linearRampToValueAtTime(320, time + dur);
    filter.Q.value = 1.8;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(0.075, time + 1.1);
    g.gain.setValueAtTime(0.068, Math.max(time + 1.11, time + dur - 1.4));
    g.gain.exponentialRampToValueAtTime(0.001, time + Math.max(1.2, dur));

    filter.connect(g);
    g.connect(this.sidechainGain);
    g.connect(this.reverbSend);

    freqs.forEach((hz, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.value = hz;
      // Gentle chorus detune for moody gothic sheen
      osc.detune.value = (i - 2) * 7.5;
      osc.connect(filter);
      osc.start(time);
      osc.stop(time + dur + 0.05);
    });
  }

  private playSubBass(hz: number, time: number, dur: number): void {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 210;
    osc.type = 'sawtooth';
    osc.frequency.value = hz;
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(0.24, time + 0.025);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(lp).connect(g).connect(this.sidechainGain);
    osc.start(time);
    osc.stop(time + dur + 0.03);
  }

  private playPluck(hz: number, time: number): void {
    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    overtone.type = 'sine';
    osc.frequency.value = hz;
    overtone.frequency.value = hz * 2;
    const og = this.ctx.createGain();
    og.gain.value = 0.25;
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(0.075, time + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.9);
    osc.connect(g);
    overtone.connect(og).connect(g);
    g.connect(this.reverbSend);
    g.connect(this.delaySend);
    osc.start(time);
    overtone.start(time);
    osc.stop(time + 0.95);
    overtone.stop(time + 0.95);
  }

  public dispose(): void {
    this.stop();
    if (this.vinylTimerId !== null) {
      window.clearTimeout(this.vinylTimerId);
      this.vinylTimerId = null;
    }
    try {
      this.vinylSrc?.stop();
      this.masterGain.disconnect();
    } catch {
      // ignore
    }
    this.vinylSrc = null;
  }
}
