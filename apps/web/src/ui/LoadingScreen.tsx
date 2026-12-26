import { useEffect, useState } from 'preact/hooks';

const FIELD_TIPS = [
  'Tip: Always verify your meter on a known live source before and after checking zero energy (NFPA 70E).',
  'Tip: On a 1-pole + shunt contactor, L2 stays live on T2 even when the thermostat is off.',
  'Tip: Always charge R-454B strictly as LIQUID to prevent zeotropic blend fractionation.',
  'Tip: A healthy closed contactor drops less than 0.5 VAC across L1–T1 under load.',
  'Tip: Pulling a deep vacuum below 500 µm boils out trapped moisture and confirms zero leaks.'
];

interface Props {
  visible: boolean;
  title: string;
  subtitle?: string;
}

/**
 * Branded lightweight transition overlay shown briefly while lazy jobsite 3D assets
 * and WebGL shaders compile cleanly before entering the yard.
 */
export function LoadingScreen({ visible, title, subtitle }: Props) {
  const [rendered, setRendered] = useState(visible);
  const [tip] = useState(() => FIELD_TIPS[Math.floor(Math.random() * FIELD_TIPS.length)]);

  useEffect(() => {
    if (visible) {
      setRendered(true);
      return;
    }
    const id = window.setTimeout(() => setRendered(false), 260);
    return () => window.clearTimeout(id);
  }, [visible]);

  if (!rendered) return null;

  return (
    <div class={`loading-overlay ${visible ? 'show' : 'hide'}`} role="status" aria-live="polite">
      <div class="loading-card">
        <div class="loading-brand">FIELDCRAFT 3D</div>
        <div class="loading-title">{title}</div>
        {subtitle && <div class="loading-sub">{subtitle}</div>}
        <div class="loading-bar-track">
          <div class="loading-bar-fill" />
        </div>
        <div class="loading-tip">{tip}</div>
      </div>
    </div>
  );
}
