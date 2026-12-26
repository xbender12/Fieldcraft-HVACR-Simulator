/**
 * Optional drop-in audio file override loader.
 *
 * Reads `/audio/overrides.json` once after user gesture and ONLY fetches files
 * explicitly listed in that manifest — so default builds incur zero 404 errors.
 *
 * Drop custom `.ogg` or `.mp3` clips into:
 *   - `apps/web/public/audio/sfx/<file>`   (mapped by `sfx.<AudioCue>`)
 *   - `apps/web/public/audio/music/<file>` (mapped by `music.<MenuMusicTheme>`)
 */

export interface AudioOverrideManifest {
  sfx?: Record<string, string>;
  music?: Record<string, string>;
}

export class FileMusicTrack {
  private ctx: AudioContext;
  private outBus: AudioNode;
  private buffer: AudioBuffer;
  private gainNode: GainNode;
  private src: AudioBufferSourceNode | null = null;
  private running = false;
  private fadeTimerId: number | null = null;

  constructor(ctx: AudioContext, destination: AudioNode, buffer: AudioBuffer) {
    this.ctx = ctx;
    this.outBus = destination;
    this.buffer = buffer;
    this.gainNode = ctx.createGain();
    this.gainNode.gain.value = 0;
    this.gainNode.connect(this.outBus);
  }

  public isRunning(): boolean {
    return this.running;
  }

  public start(): void {
    if (this.running) return;
    if (this.fadeTimerId !== null) {
      window.clearTimeout(this.fadeTimerId);
      this.fadeTimerId = null;
    }
    this.running = true;
    try {
      this.src?.stop();
    } catch {
      // ignore
    }
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffer;
    src.loop = true;
    src.connect(this.gainNode);
    const t = this.ctx.currentTime;
    this.gainNode.gain.cancelScheduledValues(t);
    this.gainNode.gain.setValueAtTime(0.0001, t);
    this.gainNode.gain.linearRampToValueAtTime(1.0, t + 0.45);
    src.start(t);
    this.src = src;
  }

  public stop(): void {
    if (!this.running) return;
    this.running = false;
    const t = this.ctx.currentTime;
    this.gainNode.gain.cancelScheduledValues(t);
    this.gainNode.gain.setValueAtTime(Math.max(0.0001, this.gainNode.gain.value), t);
    this.gainNode.gain.linearRampToValueAtTime(0.0001, t + 0.35);
    const stoppingSrc = this.src;
    this.src = null;
    this.fadeTimerId = window.setTimeout(() => {
      try {
        stoppingSrc?.stop();
      } catch {
        // ignore
      }
      this.fadeTimerId = null;
    }, 390);
  }

  public dispose(): void {
    if (this.fadeTimerId !== null) {
      window.clearTimeout(this.fadeTimerId);
      this.fadeTimerId = null;
    }
    this.running = false;
    try {
      this.src?.stop();
      this.gainNode.disconnect();
    } catch {
      // ignore
    }
    this.src = null;
  }
}

export class AudioOverrideLoader {
  private sfxBuffers = new Map<string, AudioBuffer>();
  private musicBuffers = new Map<string, AudioBuffer>();
  private loaded = false;

  public async loadManifest(ctx: AudioContext): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;
    try {
      const resp = await fetch('/audio/overrides.json', { cache: 'no-cache' });
      if (!resp.ok) return;
      const manifest = (await resp.json()) as AudioOverrideManifest;
      const sfxEntries = Object.entries(manifest.sfx ?? {}).filter(
        ([k, v]) => k.length > 0 && typeof v === 'string' && v.trim().length > 0
      );
      const musicEntries = Object.entries(manifest.music ?? {}).filter(
        ([k, v]) => k.length > 0 && typeof v === 'string' && v.trim().length > 0
      );

      await Promise.allSettled([
        ...sfxEntries.map(async ([cue, file]) => {
          const clean = file.replace(/^\/+/, '');
          const r = await fetch(`/audio/sfx/${clean}`);
          if (!r.ok || (r.headers.get('content-type') ?? '').includes('text/html')) return;
          const arr = await r.arrayBuffer();
          const buf = await ctx.decodeAudioData(arr);
          this.sfxBuffers.set(cue, buf);
        }),
        ...musicEntries.map(async ([theme, file]) => {
          const clean = file.replace(/^\/+/, '');
          const r = await fetch(`/audio/music/${clean}`);
          if (!r.ok || (r.headers.get('content-type') ?? '').includes('text/html')) return;
          const arr = await r.arrayBuffer();
          const buf = await ctx.decodeAudioData(arr);
          this.musicBuffers.set(theme, buf);
        })
      ]);
    } catch {
      // Missing or invalid manifest silently falls back to built-in audio
    }
  }

  public getSfxBuffer(cue: string): AudioBuffer | null {
    return this.sfxBuffers.get(cue) ?? null;
  }

  public getMusicBuffer(theme: string): AudioBuffer | null {
    return this.musicBuffers.get(theme) ?? null;
  }

  public getLoadedCount(): number {
    return this.sfxBuffers.size + this.musicBuffers.size;
  }

  public dispose(): void {
    this.sfxBuffers.clear();
    this.musicBuffers.clear();
    this.loaded = false;
  }
}
