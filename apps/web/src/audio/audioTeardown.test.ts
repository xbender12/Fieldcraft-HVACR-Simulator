import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProceduralAudioEngine } from './synthEngine.js';

interface RecordedParamCall {
  op: 'setValueAtTime' | 'exponentialRampToValueAtTime' | 'linearRampToValueAtTime' | 'setTargetAtTime';
  value: number;
}

class MockAudioParam {
  public value = 0;
  public calls: RecordedParamCall[] = [];
  public setValueAtTime(value: number, _time: number) {
    this.calls.push({ op: 'setValueAtTime', value });
    this.value = value;
  }
  public exponentialRampToValueAtTime(value: number, _time: number) {
    if (value <= 0) {
      throw new RangeError(`exponentialRampToValueAtTime received non-positive value: ${value}`);
    }
    this.calls.push({ op: 'exponentialRampToValueAtTime', value });
    this.value = value;
  }
  public linearRampToValueAtTime(value: number, _time: number) {
    this.calls.push({ op: 'linearRampToValueAtTime', value });
    this.value = value;
  }
  public setTargetAtTime(value: number, _time: number, _tc: number) {
    this.calls.push({ op: 'setTargetAtTime', value });
    this.value = value;
  }
  public cancelScheduledValues(_time: number) {}
}

class MockAudioNode {
  public connected = false;
  public disconnectCount = 0;
  public connect(dest: unknown) {
    this.connected = true;
    return dest;
  }
  public disconnect() {
    this.connected = false;
    this.disconnectCount += 1;
  }
}

class MockScheduledNode extends MockAudioNode {
  public started = false;
  public stopped = false;
  public stopCount = 0;
  public kind: 'buffer' | 'oscillator';
  public frequency = new MockAudioParam();
  public buffer: unknown = null;
  public loop = false;
  public type = 'sine';
  public playbackRate = new MockAudioParam();

  constructor(kind: 'buffer' | 'oscillator') {
    super();
    this.kind = kind;
  }
  public start() {
    this.started = true;
  }
  public stop() {
    this.stopped = true;
    this.stopCount += 1;
  }
}

class MockGainNode extends MockAudioNode {
  public gain = new MockAudioParam();
}

class MockFilterNode extends MockAudioNode {
  public type = 'lowpass';
  public frequency = new MockAudioParam();
  public Q = new MockAudioParam();
}

class MockAudioBuffer {
  public duration: number;
  private channels: Float32Array[];
  constructor(ch: number, len: number, sr: number) {
    this.duration = len / sr;
    this.channels = Array.from({ length: ch }, () => new Float32Array(len));
  }
  public getChannelData(ch: number): Float32Array {
    return this.channels[ch];
  }
}

class MockAudioContext {
  public sampleRate = 48000;
  public currentTime = 1.0;
  public state = 'running';
  public destination = new MockAudioNode();
  public createdSources: MockScheduledNode[] = [];
  public createdGains: MockGainNode[] = [];
  public closed = false;

  public resume() {
    this.state = 'running';
    return Promise.resolve();
  }
  public close() {
    this.closed = true;
    this.state = 'closed';
    return Promise.resolve();
  }
  public createGain() {
    const g = new MockGainNode();
    this.createdGains.push(g);
    return g;
  }
  public createBiquadFilter() {
    return new MockFilterNode();
  }
  public createConvolver() {
    return Object.assign(new MockAudioNode(), { buffer: null as unknown });
  }
  public createDelay(_maxDelayTime?: number) {
    return Object.assign(new MockAudioNode(), { delayTime: new MockAudioParam() });
  }
  public createStereoPanner() {
    return Object.assign(new MockAudioNode(), { pan: new MockAudioParam() });
  }
  public createBuffer(ch: number, len: number, sr: number) {
    return new MockAudioBuffer(ch, len, sr);
  }
  public createBufferSource() {
    const s = new MockScheduledNode('buffer');
    this.createdSources.push(s);
    return s;
  }
  public createOscillator() {
    const o = new MockScheduledNode('oscillator');
    this.createdSources.push(o);
    return o;
  }
}

describe('ProceduralAudioEngine teardown & loop-stacking hardening', () => {
  let activeIntervals: Map<number, number>;
  let nextIntervalId: number;
  let lastCtx: MockAudioContext;
  let warnSpy: ReturnType<typeof vi.spyOn>;
  let errSpy: ReturnType<typeof vi.spyOn>;

  const ambientTimerCount = () =>
    Array.from(activeIntervals.values()).filter((ms) => ms >= 2000).length;

  beforeEach(() => {
    activeIntervals = new Map<number, number>();
    nextIntervalId = 1;
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const winMock = {
      AudioContext: class extends MockAudioContext {
        constructor() {
          super();
          lastCtx = this;
        }
      },
      setInterval: (_fn: () => void, ms: number) => {
        const id = nextIntervalId++;
        activeIntervals.set(id, ms);
        return id;
      },
      clearInterval: (id: number) => {
        activeIntervals.delete(id);
      },
      setTimeout: (_fn: () => void, _ms: number) => nextIntervalId++,
      clearTimeout: (_id: number) => {}
    };

    vi.stubGlobal('window', winMock);
    vi.stubGlobal('document', {
      createElement: () => ({
        src: '',
        play: () => Promise.resolve()
      })
    });
    vi.stubGlobal('fetch', () => Promise.reject(new Error('offline test')));
  });

  afterEach(() => {
    expect(warnSpy).not.toHaveBeenCalled();
    expect(errSpy).not.toHaveBeenCalled();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function unlockEngine(): ProceduralAudioEngine {
    const engine = new ProceduralAudioEngine();
    engine.unlock();
    expect(engine.isUnlocked()).toBe(true);
    return engine;
  }

  it('starts 0 ambient loops and 0 timers on Main Menu', () => {
    const engine = unlockEngine();
    expect(engine.getAudioEnvironmentMode()).toBe('menu');
    expect(engine.getActiveAmbientLoopCount()).toBe(0);
    expect(engine.getDiagnostics().activeAmbientLoops).toBe(0);
    expect(ambientTimerCount()).toBe(0);
    engine.dispose();
    expect(activeIntervals.size).toBe(0);
  });

  it('explicitly stops and disconnects prior loops across 24 rapid Menu ↔ Yard ↔ Kitchen switches with flat count', () => {
    const engine = unlockEngine();
    const observedCounts: number[] = [];

    for (let i = 0; i < 24; i++) {
      // Enter Yard morning (suburban -> wind + gust = 2 loops + bird timer)
      engine.setMenuMode(false);
      engine.setEnvironmentAtmosphere('summer', 'morning', 'clear');
      engine.updateFryerAudio({ active: false, pilotLit: false, burnersFiring: false, oilBoiling: 0, doorOpen: false });
      engine.updateAmbientMachine(true, false, 780);
      expect(engine.getAudioEnvironmentMode()).toBe('yard');
      const yardMorningCount = engine.getActiveAmbientLoopCount();
      expect(yardMorningCount).toBe(2);
      expect(activeIntervals.size).toBe(1);
      observedCounts.push(yardMorningCount);

      // Dusk night in Yard (still 2 loops, switches bird timer -> cricket timer)
      engine.setEnvironmentAtmosphere('summer', 'dusk_night', 'clear');
      expect(engine.getActiveAmbientLoopCount()).toBe(2);
      expect(activeIntervals.size).toBe(1);

      // Enter Kitchen via updateFryerAudio (automatic mode sync) — stops wind/gust/birds/crickets/AC hum!
      engine.updateAmbientMachine(false, false, 0);
      engine.updateFryerAudio({ active: true, pilotLit: true, burnersFiring: true, oilBoiling: 0.4, doorOpen: true });
      expect(engine.getAudioEnvironmentMode()).toBe('kitchen');
      const kitchenCount = engine.getActiveAmbientLoopCount();
      expect(kitchenCount).toBe(1);
      expect(engine.getDiagnostics().liveWindGain).toBe(0);
      expect(activeIntervals.size).toBe(0); // zero birds/crickets leaking into Kitchen
      observedCounts.push(kitchenCount);

      // Back to Menu — stops hood + burner + sizzle -> 0 ambient loops, 0 ambient timers
      engine.setMenuMode(true);
      expect(engine.getActiveAmbientLoopCount()).toBe(0);
      expect(ambientTimerCount()).toBe(0);
      observedCounts.push(0);
    }

    // Strictly bounded and flat across all cycles
    expect(Math.max(...observedCounts)).toBeLessThanOrEqual(3);

    // Every single looping source created before dispose must already be stopped & disconnected
    const liveLoopingSources = lastCtx.createdSources.filter((s) => s.loop && !s.stopped);
    expect(liveLoopingSources).toHaveLength(0);
    const connectedAfterMenu = lastCtx.createdSources.filter((s) => s.started && !s.stopped);
    expect(connectedAfterMenu).toHaveLength(0);

    // Every stopped source must also have been disconnected
    for (const s of lastCtx.createdSources) {
      if (s.stopped) {
        expect(s.disconnectCount).toBeGreaterThanOrEqual(1);
      }
    }

    engine.dispose();
    expect(lastCtx.closed).toBe(true);
    expect(engine.getActiveAmbientLoopCount()).toBe(0);
    expect(activeIntervals.size).toBe(0);
  });

  it('bounds rooftop/workshop Yard preset to <= 3 ambient loops and drops drone when returning to suburban', () => {
    const engine = unlockEngine();
    engine.setMenuMode(false);
    engine.applySettings({
      audioMuted: false,
      masterVolume: 0.85,
      musicVolume: 0.55,
      sfxVolume: 0.85,
      equipmentVolume: 0.35,
      equipmentMuted: false,
      windVolume: 0.25,
      windMuted: false,
      ambienceVolume: 0.6,
      ambiencePreset: 'rooftop',
      menuMusicTheme: 'adventure'
    });
    expect(engine.getActiveAmbientLoopCount()).toBe(3); // wind + gust + drone

    engine.applySettings({
      audioMuted: false,
      masterVolume: 0.85,
      musicVolume: 0.55,
      sfxVolume: 0.85,
      equipmentVolume: 0.35,
      equipmentMuted: false,
      windVolume: 0.25,
      windMuted: false,
      ambienceVolume: 0.6,
      ambiencePreset: 'suburban',
      menuMusicTheme: 'adventure'
    });
    expect(engine.getActiveAmbientLoopCount()).toBe(2); // wind + gust only

    // Explicit dispose cleans up everything
    engine.dispose();
    for (const s of lastCtx.createdSources) {
      expect(s.stopped).toBe(true);
      expect(s.disconnectCount).toBeGreaterThanOrEqual(1);
    }
    expect(engine.getActiveAmbientLoopCount()).toBe(0);
  });

  it('switches directly from Kitchen to Yard even when Carrier compressor & fan are idle', () => {
    const engine = unlockEngine();
    engine.setAudioEnvironmentMode('kitchen');
    expect(engine.getActiveAmbientLoopCount()).toBe(1);
    expect(activeIntervals.size).toBe(0);

    // App.tsx calls updateFryerAudio({ active: false }) then updateAmbientMachine(false, false, 0)
    engine.updateFryerAudio({ active: false, pilotLit: false, burnersFiring: false, oilBoiling: 0, doorOpen: false });
    engine.updateAmbientMachine(false, false, 0);
    expect(engine.getAudioEnvironmentMode()).toBe('yard');
    expect(engine.getActiveAmbientLoopCount()).toBe(2);
    engine.dispose();
  });

  it('clears timers and stops all loops on mute and on dispose', () => {
    const engine = unlockEngine();
    engine.setAudioEnvironmentMode('yard');
    expect(engine.getActiveAmbientLoopCount()).toBe(2);
    expect(activeIntervals.size).toBe(1);

    engine.setMuted(true);
    expect(engine.getActiveAmbientLoopCount()).toBe(0);
    expect(activeIntervals.size).toBe(0);

    engine.setMuted(false);
    expect(engine.getActiveAmbientLoopCount()).toBe(2);
    expect(activeIntervals.size).toBe(1);

    engine.dispose();
    expect(engine.getActiveAmbientLoopCount()).toBe(0);
    expect(activeIntervals.size).toBe(0);
  });
});
