/**
 * Generative 90 BPM Uplifting Cinematic Ambient-Orchestral Menu Music ("Horizon")
 * Inspired by Microsoft Flight Simulator (2020/2024) — pure Web Audio API (zero external audio files):
 * - Lush stereo Concert Hall Reverb (4.2 s decay with warm air bloom & 160 Hz HPF)
 * - Stereo dotted-eighth / quarter ping-pong delay (2.8 kHz warm low-pass feedback)
 * - Gentle soft-limiter warmth curve + 7.5 kHz air smoothing filter
 * - 16-bar evolving A/B cue (Dmaj9 -> Bm9 -> Gmaj9#11 -> A6add9/Asus4 | Bm11 -> F#m7add11 -> Gmaj9 -> Em9/Asus4)
 * - Layers:
 *   1. Swelling orchestral string / warm analog pad ensemble (wide detuned open voicings)
 *   2. Expressive felt piano / glassy e-piano soaring melody
 *   3. Silky pulsing 8th-note marimba / pluck arpeggio sequence (no club drums)
 *   4. Deep warm sub-cello pedal bass
 *   5. Cinematic French horn / cello legato counter-melody (Section B bloom)
 *   6. Ultra-soft airy shimmer brush texture (Section B altitude lift)
 */

const BPM = 90;
const BEAT_SEC = 60 / BPM;
const SIXTEENTH_SEC = BEAT_SEC / 4;

interface ChordDef {
  bassHz: number;
  padHz: number[];
  arpHz: number[];
  leadNotes: Array<{ step: number; hz: number; durBeats: number; vel: number }>;
  hornHz?: number;
}

// Section A (bars 1–8): Calm Horizon — Dmaj9 -> Bm9 -> Gmaj9(#11) -> Asus4/A6add9
// Section B (bars 9–16): Soaring Lift — Bm11 -> F#m7add11 -> Gmaj9 -> Em9 -> Asus4
const PROGRESSION: ChordDef[] = [
  // Bars 1–2: Dmaj9 (open hopeful sunrise)
  {
    bassHz: 73.42, // D2
    padHz: [146.83, 220.0, 277.18, 329.63, 369.99],
    arpHz: [293.66, 369.99, 440.0, 554.37, 659.25],
    leadNotes: [
      { step: 0, hz: 587.33, durBeats: 2.2, vel: 0.95 }, // D5
      { step: 8, hz: 659.25, durBeats: 1.8, vel: 0.78 }, // E5
      { step: 16, hz: 739.99, durBeats: 2.6, vel: 1.0 }, // F#5
      { step: 24, hz: 880.0, durBeats: 2.4, vel: 0.88 } // A5
    ]
  },
  // Bars 3–4: Bm9 (warm introspective glide)
  {
    bassHz: 61.74, // B1
    padHz: [123.47, 185.0, 220.0, 277.18, 293.66],
    arpHz: [246.94, 293.66, 369.99, 440.0, 554.37],
    leadNotes: [
      { step: 0, hz: 739.99, durBeats: 2.0, vel: 0.88 }, // F#5
      { step: 8, hz: 659.25, durBeats: 1.5, vel: 0.75 }, // E5
      { step: 14, hz: 587.33, durBeats: 2.2, vel: 0.82 }, // D5
      { step: 22, hz: 554.37, durBeats: 1.5, vel: 0.7 }, // C#5
      { step: 26, hz: 493.88, durBeats: 2.1, vel: 0.86 } // B4
    ]
  },
  // Bars 5–6: Gmaj9(#11) (classic soaring Lydian horizon lift!)
  {
    bassHz: 49.0, // G1
    padHz: [98.0, 146.83, 246.94, 277.18, 369.99],
    arpHz: [246.94, 293.66, 369.99, 440.0, 554.37],
    leadNotes: [
      { step: 0, hz: 440.0, durBeats: 1.8, vel: 0.8 }, // A4
      { step: 6, hz: 493.88, durBeats: 1.6, vel: 0.82 }, // B4
      { step: 12, hz: 587.33, durBeats: 2.2, vel: 0.92 }, // D5
      { step: 20, hz: 739.99, durBeats: 2.0, vel: 0.96 }, // F#5
      { step: 26, hz: 659.25, durBeats: 2.2, vel: 0.84 } // E5
    ]
  },
  // Bars 7–8: A6add9 -> Asus4 resolution
  {
    bassHz: 55.0, // A1
    padHz: [110.0, 164.81, 220.0, 293.66, 369.99],
    arpHz: [220.0, 277.18, 329.63, 440.0, 587.33],
    leadNotes: [
      { step: 0, hz: 659.25, durBeats: 2.6, vel: 0.9 }, // E5
      { step: 12, hz: 587.33, durBeats: 1.8, vel: 0.78 }, // D5
      { step: 20, hz: 554.37, durBeats: 2.6, vel: 0.86 } // C#5
    ]
  },
  // Bars 9–10 (Section B): Bm11 soaring bloom
  {
    bassHz: 61.74, // B1
    padHz: [123.47, 185.0, 220.0, 293.66, 329.63],
    arpHz: [293.66, 329.63, 369.99, 440.0, 587.33],
    hornHz: 293.66, // D4 noble legato
    leadNotes: [
      { step: 0, hz: 739.99, durBeats: 2.2, vel: 1.0 }, // F#5
      { step: 8, hz: 880.0, durBeats: 2.0, vel: 0.94 }, // A5
      { step: 16, hz: 987.77, durBeats: 2.8, vel: 1.0 }, // B5
      { step: 26, hz: 880.0, durBeats: 1.8, vel: 0.84 } // A5
    ]
  },
  // Bars 11–12 (Section B): F#m7add11 expanse
  {
    bassHz: 46.25, // F#1
    padHz: [110.0, 164.81, 185.0, 246.94, 329.63],
    arpHz: [246.94, 277.18, 329.63, 440.0, 554.37],
    hornHz: 277.18, // C#4
    leadNotes: [
      { step: 0, hz: 739.99, durBeats: 2.2, vel: 0.9 }, // F#5
      { step: 8, hz: 659.25, durBeats: 1.8, vel: 0.82 }, // E5
      { step: 16, hz: 554.37, durBeats: 2.6, vel: 0.88 }, // C#5
      { step: 24, hz: 659.25, durBeats: 2.2, vel: 0.84 } // E5
    ]
  },
  // Bars 13–14 (Section B): Gmaj9 open sky
  {
    bassHz: 49.0, // G1
    padHz: [98.0, 146.83, 220.0, 246.94, 369.99],
    arpHz: [246.94, 293.66, 369.99, 440.0, 587.33],
    hornHz: 246.94, // B3
    leadNotes: [
      { step: 0, hz: 587.33, durBeats: 2.0, vel: 0.92 }, // D5
      { step: 8, hz: 659.25, durBeats: 1.6, vel: 0.86 }, // E5
      { step: 14, hz: 739.99, durBeats: 2.4, vel: 0.98 }, // F#5
      { step: 22, hz: 880.0, durBeats: 2.6, vel: 0.92 } // A5
    ]
  },
  // Bars 15–16 (Section B): Em9 -> Asus4 turnaround back home to Dmaj9
  {
    bassHz: 41.2, // E1 (steps 0..15, shifts to A1 55 Hz at step 16)
    padHz: [123.47, 164.81, 196.0, 246.94, 293.66],
    arpHz: [220.0, 293.66, 329.63, 440.0, 554.37],
    hornHz: 220.0, // A3
    leadNotes: [
      { step: 0, hz: 659.25, durBeats: 2.2, vel: 0.86 }, // E5
      { step: 10, hz: 587.33, durBeats: 1.8, vel: 0.8 }, // D5
      { step: 16, hz: 554.37, durBeats: 2.2, vel: 0.84 }, // C#5
      { step: 24, hz: 493.88, durBeats: 2.4, vel: 0.78 } // B4 -> resolves gently to D5 on loop
    ]
  }
];

function makeWarmLimiterCurve(): Float32Array<ArrayBuffer> {
  const n = 512;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = Math.tanh(x * 1.18) / Math.tanh(1.18);
  }
  return curve;
}

function makeConcertHallImpulse(ctx: AudioContext, seconds = 4.2): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * seconds);
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const tNorm = i / length;
      const env = Math.pow(1 - tNorm, 2.35) * (i < 420 ? i / 420 : 1);
      const noise = Math.random() * 2 - 1;
      // Airy hall bloom early, gently damped tail later
      const coeff = 0.56 + tNorm * 0.24;
      lp = lp * coeff + noise * (1 - coeff);
      data[i] = lp * env;
    }
  }
  return impulse;
}

export class FlightSimMusicEngine {
  private ctx: AudioContext;
  private outBus: AudioNode;
  private masterGain: GainNode;
  private reverbNode: ConvolverNode;
  private reverbSend: GainNode;
  private delayLeft: DelayNode;
  private delayRight: DelayNode;
  private delaySend: GainNode;
  private airBuffer: AudioBuffer;

  private running = false;
  private timerId: number | null = null;
  private step = 0; // 16th-note step counter across 16 bars (256 steps)
  private nextNoteTime = 0;

  constructor(ctx: AudioContext, destination: AudioNode) {
    this.ctx = ctx;
    this.outBus = destination;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0;

    // Gentle mastering polish: soft limiter warmth -> 7.5 kHz silky air lowpass -> masterGain
    const limiter = ctx.createWaveShaper();
    limiter.curve = makeWarmLimiterCurve();
    const airLp = ctx.createBiquadFilter();
    airLp.type = 'lowpass';
    airLp.frequency.value = 7500;
    airLp.Q.value = 0.5;
    limiter.connect(airLp).connect(this.masterGain).connect(this.outBus);

    // Wide stereo Concert Hall Reverb (4.2 s)
    this.reverbNode = ctx.createConvolver();
    this.reverbNode.buffer = makeConcertHallImpulse(ctx, 4.2);
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.62;
    const revHp = ctx.createBiquadFilter();
    revHp.type = 'highpass';
    revHp.frequency.value = 160;
    this.reverbSend.connect(revHp).connect(this.reverbNode).connect(limiter);

    // Stereo ping-pong delay (dotted-8th left, quarter/half right) feeding hall reverb
    this.delayLeft = ctx.createDelay(1.2);
    this.delayRight = ctx.createDelay(1.2);
    this.delayLeft.delayTime.value = BEAT_SEC * 0.75;
    this.delayRight.delayTime.value = BEAT_SEC * 0.5;

    const fbL = ctx.createGain();
    const fbR = ctx.createGain();
    fbL.gain.value = 0.38;
    fbR.gain.value = 0.38;
    const delayLp = ctx.createBiquadFilter();
    delayLp.type = 'lowpass';
    delayLp.frequency.value = 2800;

    const panL = ctx.createStereoPanner();
    const panR = ctx.createStereoPanner();
    panL.pan.value = -0.58;
    panR.pan.value = 0.58;

    this.delaySend = ctx.createGain();
    this.delaySend.gain.value = 0.34;
    this.delaySend.connect(this.delayLeft);
    this.delayLeft.connect(delayLp).connect(panL).connect(this.reverbSend);
    this.delayLeft.connect(fbL).connect(this.delayRight);
    this.delayRight.connect(panR).connect(this.reverbSend);
    this.delayRight.connect(fbR).connect(this.delayLeft);
    panL.connect(limiter);
    panR.connect(limiter);

    // Short soft noise buffer for subtle B-section airy shimmer
    const nLen = Math.floor(ctx.sampleRate * 0.45);
    this.airBuffer = ctx.createBuffer(1, nLen, ctx.sampleRate);
    const ad = this.airBuffer.getChannelData(0);
    for (let i = 0; i < nLen; i++) ad[i] = Math.random() * 2 - 1;
  }

  public isRunning(): boolean {
    return this.running;
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.step = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.08;

    this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
    this.masterGain.gain.setTargetAtTime(0.76, this.ctx.currentTime, 0.8);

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
    this.masterGain.gain.setTargetAtTime(0, t, 0.45);
  }

  private scheduler(): void {
    if (!this.running || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (this.nextNoteTime < now - 0.15) {
      this.nextNoteTime = now + 0.04;
    }
    const lookahead = 0.18;
    while (this.nextNoteTime < now + lookahead) {
      this.scheduleStep(this.step, this.nextNoteTime);
      this.nextNoteTime += SIXTEENTH_SEC;
      this.step = (this.step + 1) % 256; // 16-bar evolving cue
    }
  }

  private scheduleStep(step: number, time: number): void {
    const chordIdx = Math.floor(step / 32) % PROGRESSION.length;
    const stepInChord = step % 32; // 2 bars per chord
    const chord = PROGRESSION[chordIdx];
    const inSectionB = chordIdx >= 4;

    // 1. Lush swelling orchestral string/analog pad every 2 bars
    if (stepInChord === 0) {
      this.playOrchestralPad(chord.padHz, time, BEAT_SEC * 8.4, inSectionB ? 1.12 : 0.92);
    }

    // 2. Deep warm sub-cello pedal bass (re-triggers gently on turnaround bar 16)
    if (stepInChord === 0) {
      const bassDur = chordIdx === 7 ? BEAT_SEC * 4.2 : BEAT_SEC * 8.1;
      this.playCelloBass(chord.bassHz, time, bassDur);
    } else if (chordIdx === 7 && stepInChord === 16) {
      // Shift Em9 -> A1 bass turnaround back to Dmaj9
      this.playCelloBass(55.0, time, BEAT_SEC * 4.2);
    }

    // 3. Silky pulsing 8th-note marimba / synth pluck arpeggio (classic Flight Sim momentum)
    if (stepInChord % 2 === 0) {
      const eighthIdx = stepInChord / 2;
      const pattern = [0, 2, 1, 3, 2, 4, 3, 1, 0, 2, 3, 4, 2, 3, 1, 2];
      const noteHz = chord.arpHz[pattern[eighthIdx % pattern.length]];
      const vel = (eighthIdx % 4 === 0 ? 0.85 : 0.52) * (inSectionB ? 1.08 : 0.88);
      const pan = Math.sin((eighthIdx / 8) * Math.PI) * 0.45;
      this.playArpPluck(noteHz, time, vel, pan);
    }

    // 4. Expressive felt piano / glassy e-piano soaring melody
    for (const note of chord.leadNotes) {
      if (note.step === stepInChord) {
        this.playFeltPiano(note.hz, time, note.durBeats * BEAT_SEC, note.vel);
      }
    }

    // 5. Noble French horn / cello legato counter-melody (Section B bloom only)
    if (inSectionB && chord.hornHz && stepInChord === 0) {
      this.playHornSwell(chord.hornHz, time, BEAT_SEC * 7.8);
    }

    // 6. Whisper-quiet airy brush shimmer on off-beats (Section B only)
    if (inSectionB && stepInChord % 4 === 2) {
      this.playAirShimmer(time, 0.016, 0.22);
    }
  }

  private playOrchestralPad(freqs: number[], time: number, dur: number, gainMult: number): void {
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, time);
    filter.frequency.linearRampToValueAtTime(2100, time + dur * 0.48);
    filter.frequency.linearRampToValueAtTime(520, time + dur);
    filter.Q.value = 1.0;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0008, time);
    g.gain.linearRampToValueAtTime(0.068 * gainMult, time + 1.9);
    g.gain.setValueAtTime(0.062 * gainMult, time + Math.max(2.0, dur - 1.8));
    g.gain.exponentialRampToValueAtTime(0.0008, time + dur);

    const panner = this.ctx.createStereoPanner();
    panner.pan.value = 0;

    filter.connect(g).connect(panner);
    panner.connect(this.masterGain);
    panner.connect(this.reverbSend);

    freqs.forEach((hz, i) => {
      const oscA = this.ctx.createOscillator();
      const oscB = this.ctx.createOscillator();
      oscA.type = i % 2 === 0 ? 'sawtooth' : 'triangle';
      oscB.type = 'triangle';
      oscA.frequency.value = hz;
      oscB.frequency.value = hz;
      oscA.detune.value = (i - 2) * 5.2;
      oscB.detune.value = -(i - 2) * 4.4;
      oscA.connect(filter);
      oscB.connect(filter);
      oscA.start(time);
      oscB.start(time);
      oscA.stop(time + dur + 0.08);
      oscB.stop(time + dur + 0.08);
    });
  }

  private playCelloBass(hz: number, time: number, dur: number): void {
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g2 = this.ctx.createGain();
    const lp = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.value = hz;
    osc2.frequency.value = hz * 2;
    g2.gain.value = 0.24;

    lp.type = 'lowpass';
    lp.frequency.value = 280;

    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(0.18, time + 0.35);
    g.gain.setValueAtTime(0.15, time + Math.max(0.4, dur - 0.8));
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc1.connect(lp);
    osc2.connect(g2).connect(lp);
    lp.connect(g).connect(this.masterGain);
    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.05);
    osc2.stop(time + dur + 0.05);
  }

  private playArpPluck(hz: number, time: number, vel: number, pan: number): void {
    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    const g = this.ctx.createGain();
    const p = this.ctx.createStereoPanner();

    osc.type = 'sine';
    overtone.type = 'triangle';
    osc.frequency.value = hz;
    overtone.frequency.value = hz * 2;
    og.gain.value = 0.14;
    p.pan.value = pan;

    g.gain.setValueAtTime(0.0008, time);
    g.gain.linearRampToValueAtTime(0.042 * vel, time + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0008, time + 0.56);

    osc.connect(g);
    overtone.connect(og).connect(g);
    g.connect(p);
    p.connect(this.masterGain);
    p.connect(this.delaySend);
    p.connect(this.reverbSend);

    osc.start(time);
    overtone.start(time);
    osc.stop(time + 0.62);
    overtone.stop(time + 0.62);
  }

  private playFeltPiano(hz: number, time: number, dur: number, vel: number): void {
    const fundamental = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const shimmer = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    const sg = this.ctx.createGain();
    const lp = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    fundamental.type = 'triangle';
    overtone.type = 'sine';
    shimmer.type = 'sine';
    fundamental.frequency.value = hz;
    overtone.frequency.value = hz * 2;
    shimmer.frequency.value = hz * 3;
    og.gain.value = 0.28;
    sg.gain.value = 0.08;

    // Felt hammer softness: brief bright attack mellowing quickly
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2800, time);
    lp.frequency.exponentialRampToValueAtTime(920, time + 0.65);

    g.gain.setValueAtTime(0.0008, time);
    g.gain.linearRampToValueAtTime(0.095 * vel, time + 0.022);
    g.gain.exponentialRampToValueAtTime(0.0008, time + dur + 0.45);

    fundamental.connect(lp);
    overtone.connect(og).connect(lp);
    shimmer.connect(sg).connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    g.connect(this.delaySend);
    g.connect(this.reverbSend);

    fundamental.start(time);
    overtone.start(time);
    shimmer.start(time);
    const stopAt = time + dur + 0.52;
    fundamental.stop(stopAt);
    overtone.stop(stopAt);
    shimmer.stop(stopAt);
  }

  private playHornSwell(hz: number, time: number, dur: number): void {
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const lp = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.value = hz;
    osc2.frequency.value = hz * 1.003;

    // Gentle orchestral vibrato
    lfo.type = 'sine';
    lfo.frequency.value = 5.0;
    lfoGain.gain.value = 1.6;
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(480, time);
    lp.frequency.linearRampToValueAtTime(1180, time + dur * 0.45);
    lp.frequency.linearRampToValueAtTime(420, time + dur);
    lp.Q.value = 1.3;

    g.gain.setValueAtTime(0.0008, time);
    g.gain.linearRampToValueAtTime(0.048, time + 1.4);
    g.gain.setValueAtTime(0.042, time + Math.max(1.5, dur - 1.4));
    g.gain.exponentialRampToValueAtTime(0.0008, time + dur);

    osc1.connect(lp);
    osc2.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    g.connect(this.reverbSend);

    osc1.start(time);
    osc2.start(time);
    lfo.start(time);
    osc1.stop(time + dur + 0.08);
    osc2.stop(time + dur + 0.08);
    lfo.stop(time + dur + 0.08);
  }

  private playAirShimmer(time: number, peak: number, dur: number): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.airBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 4600;
    bp.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0005, time);
    g.gain.linearRampToValueAtTime(peak, time + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0005, time + dur);
    src.connect(bp).connect(g).connect(this.reverbSend);
    src.start(time);
    src.stop(time + dur + 0.03);
  }

  public dispose(): void {
    this.stop();
    try {
      this.masterGain.disconnect();
    } catch {
      // ignore
    }
  }
}
