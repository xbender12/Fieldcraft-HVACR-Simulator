/**
 * Deterministic Seed PRNG & 2D Smooth Value Noise (`@hvac/sim-career`)
 * ====================================================================
 * Pure, zero-DOM / zero-Three.js deterministic random engine supporting
 * shareable codes like `PHX-8492` or arbitrary player-entered strings.
 */

/** FNV-1a 32-bit string hash returning an unsigned uint32 seed. */
export function hashSeedString(raw: string): number {
  const input = (raw ?? '').trim().toUpperCase();
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Deterministic Mulberry32 PRNG returning floats in `[0, 1)`. */
export function createSeededRng(seed: string | number): () => number {
  let a = (typeof seed === 'number' ? seed : hashSeedString(seed)) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Normalizes user-entered seed text to clean uppercase shareable format. */
export function normalizeSeedCode(raw: string | undefined | null, fallbackPrefix = 'FC'): string {
  const cleaned = (raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
  if (cleaned.length > 0) return cleaned;
  return `${fallbackPrefix}-1000`;
}

/** Generates a crisp shareable seed code such as `PHX-8492`. */
export function generateShareableSeed(prefix = 'FC', rng?: () => number): string {
  const cleanPrefix = prefix
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4) || 'FC';
  const r = rng ? rng() : Math.random();
  const num = 1000 + Math.floor(r * 9000);
  return `${cleanPrefix}-${num}`;
}

/** Deterministically derives a child shareable seed from a Master Career Seed + salt. */
export function deriveChildSeed(masterSeed: string, salt: string, prefix = 'JOB'): string {
  const h = hashSeedString(`${normalizeSeedCode(masterSeed)}::${salt}`);
  const num = 1000 + (h % 9000);
  const cleanPrefix = prefix
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4) || 'JOB';
  return `${cleanPrefix}-${num}`;
}

/** Generates a deterministic 4-digit commercial keypad PIN (`1000`–`9999`). */
export function deriveAccessCode(seed: string | number): string {
  const h = typeof seed === 'number' ? seed >>> 0 : hashSeedString(`${seed}::PIN`);
  return String(1000 + (h % 9000));
}

function hashGrid2D(ix: number, iz: number, seedInt: number): number {
  let h = (ix * 374761393 + iz * 668265263 + seedInt * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic 2D smooth value noise in `[0, 1]` used for natural foliage & boulder clustering.
 */
export function valueNoise2D(x: number, z: number, seedInt: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smoothstep(x - ix);
  const fz = smoothstep(z - iz);

  const v00 = hashGrid2D(ix, iz, seedInt);
  const v10 = hashGrid2D(ix + 1, iz, seedInt);
  const v01 = hashGrid2D(ix, iz + 1, seedInt);
  const v11 = hashGrid2D(ix + 1, iz + 1, seedInt);

  const a = v00 + (v10 - v00) * fx;
  const b = v01 + (v11 - v01) * fx;
  return a + (b - a) * fz;
}
