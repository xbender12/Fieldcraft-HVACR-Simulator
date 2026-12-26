export type HardwareTier = 'low' | 'medium' | 'high' | 'ultra';

export interface HardwareProfile {
  tier: HardwareTier;
  gpuLabel: string;
  cores: number;
  memoryGb: number | null;
  isMobile: boolean;
  recommendedLodScale: number;
}

function cleanGpuName(raw: string): string {
  const angleMatch = raw.match(/ANGLE\s*\([^,]+,\s*([^,(]+)/i);
  const cleaned = (angleMatch ? angleMatch[1] : raw)
    .replace(/Direct3D11.*$/i, '')
    .replace(/OpenGL.*$/i, '')
    .replace(/vs_\d+_\d+.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 'WebGL 2 GPU';
  return cleaned.length > 44 ? `${cleaned.slice(0, 41)}...` : cleaned;
}

/**
 * Safely probes browser/GPU capabilities to pick an initial LOD detail multiplier
 * for 'Auto' mode while letting any player customize LOD manually in Settings.
 */
export function detectHardwareProfile(
  gl?: WebGLRenderingContext | WebGL2RenderingContext | null
): HardwareProfile {
  let rawGpu = 'WebGL 2 GPU';
  if (gl) {
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const val = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      if (typeof val === 'string' && val.trim().length > 0) {
        rawGpu = val;
      }
    } catch {
      try {
        const val = gl.getParameter(gl.RENDERER);
        if (typeof val === 'string' && val.trim().length > 0) rawGpu = val;
      } catch {
        // Fallback to generic label
      }
    }
  }

  const gpuLabel = cleanGpuName(rawGpu);
  const lower = rawGpu.toLowerCase();
  const cores =
    typeof navigator !== 'undefined' && typeof navigator.hardwareConcurrency === 'number'
      ? navigator.hardwareConcurrency
      : 4;
  const memRaw =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory
      : undefined;
  const memoryGb = typeof memRaw === 'number' && Number.isFinite(memRaw) ? memRaw : null;
  const isMobile =
    typeof window !== 'undefined'
      ? window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768
      : false;

  const isSoftware =
    lower.includes('swiftshader') ||
    lower.includes('llvmpipe') ||
    lower.includes('microsoft basic');

  const isUltraGpu =
    !isMobile &&
    /(rtx|rx\s*[6789]|gtx\s*(16|20)|apple m[234]|m[1234]\s*(pro|max|ultra))/i.test(rawGpu);

  const isHighGpu =
    !isMobile &&
    /(nvidia|geforce|radeon|apple m1|intel.*arc|iris xe)/i.test(rawGpu);

  let tier: HardwareTier = 'medium';
  let recommendedLodScale = 1.0;

  if (isSoftware || (isMobile && (cores <= 4 || (memoryGb !== null && memoryGb <= 4)))) {
    tier = 'low';
    recommendedLodScale = 0.65;
  } else if (isUltraGpu && cores >= 8) {
    tier = 'ultra';
    recommendedLodScale = 2.0;
  } else if (isHighGpu && cores >= 6) {
    tier = 'high';
    recommendedLodScale = 1.45;
  }

  return {
    tier,
    gpuLabel,
    cores,
    memoryGb,
    isMobile,
    recommendedLodScale
  };
}
