import { useEffect, useState } from 'preact/hooks';

interface Props {
  expectedCode: string;
  propertySeed: string;
  onAudioCue: (cue: 'keypad_beep' | 'keypad_unlock' | 'keypad_deny') => void;
  onUnlock: () => void;
  onClose: () => void;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLR', '0', '#'] as const;

/**
 * Tactile 3×4 commercial back-door numeric access keypad (`commercial_door_keypad.glb`).
 * Supports mouse clicks and physical keyboard digits (`0–9`, `Backspace`, `Enter`, `Escape`).
 */
export function KeypadModal({
  expectedCode,
  propertySeed,
  onAudioCue,
  onUnlock,
  onClose
}: Props) {
  const [entry, setEntry] = useState('');
  const [status, setStatus] = useState<'locked' | 'granted' | 'denied'>('locked');

  const submit = (codeToCheck: string) => {
    const clean = codeToCheck.replace(/\D/g, '').slice(0, 4);
    if (clean === expectedCode) {
      setStatus('granted');
      onAudioCue('keypad_unlock');
      window.setTimeout(() => {
        onUnlock();
      }, 360);
    } else {
      setStatus('denied');
      onAudioCue('keypad_deny');
      setEntry('');
      window.setTimeout(() => setStatus('locked'), 750);
    }
  };

  const pressKey = (k: (typeof KEYS)[number]) => {
    if (status === 'granted') return;
    if (k === 'CLR') {
      onAudioCue('keypad_beep');
      setEntry('');
      setStatus('locked');
      return;
    }
    if (k === '#') {
      submit(entry);
      return;
    }
    onAudioCue('keypad_beep');
    const next = (entry + k).slice(0, 4);
    setEntry(next);
    if (status === 'denied') setStatus('locked');
  };

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key >= '0' && ev.key <= '9') {
        ev.preventDefault();
        pressKey(ev.key as (typeof KEYS)[number]);
      } else if (ev.key === 'Backspace' || ev.key === 'Delete') {
        ev.preventDefault();
        onAudioCue('keypad_beep');
        setEntry((prev) => prev.slice(0, -1));
      } else if (ev.key === 'Enter' || ev.key === '#') {
        ev.preventDefault();
        submit(entry);
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [entry, status, expectedCode]);

  const maskedDisplay = entry.padEnd(4, '•').split('').join(' ');

  return (
    <div
      class="keypad-backdrop"
      data-testid="keypad-modal"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }}
    >
      <div class="keypad-housing" role="dialog" aria-label="Commercial Door Keypad">
        <div class="keypad-top-bar">
          <span class="keypad-title">ENTRY KEYPAD</span>
          <button type="button" class="keypad-close" onClick={onClose} aria-label="Close keypad">
            ✕
          </button>
        </div>

        <div class={`keypad-led ${status}`} data-testid="keypad-status">
          <span class={`keypad-dot ${status}`} />
          <span>
            {status === 'granted'
              ? 'ACCESS GRANTED'
              : status === 'denied'
                ? 'INVALID CODE'
                : 'ENTER 4-DIGIT PIN'}
          </span>
        </div>

        <div class="keypad-screen" data-testid="keypad-display">
          {maskedDisplay}
        </div>

        <div class="keypad-grid">
          {KEYS.map((k) => (
            <button
              key={k}
              type="button"
              data-testid={`keypad-key-${k}`}
              class={`keypad-btn ${k === '#' ? 'enter' : k === 'CLR' ? 'clear' : ''}`}
              onClick={() => pressKey(k)}
            >
              {k}
            </button>
          ))}
        </div>

        <div class="keypad-hint">
          Check <b>Work Order</b> or <b>Property Map [M]</b> for site <code>{propertySeed}</code> access code.
        </div>
      </div>
    </div>
  );
}
