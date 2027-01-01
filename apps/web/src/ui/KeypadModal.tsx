import { useEffect, useRef, useState } from 'preact/hooks';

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

  const entryRef = useRef('');
  const statusRef = useRef<'locked' | 'granted' | 'denied'>('locked');
  const expectedRef = useRef(expectedCode);
  const onUnlockRef = useRef(onUnlock);
  const onCloseRef = useRef(onClose);
  const onAudioRef = useRef(onAudioCue);
  const statusTimerRef = useRef<number | null>(null);

  expectedRef.current = expectedCode;
  onUnlockRef.current = onUnlock;
  onCloseRef.current = onClose;
  onAudioRef.current = onAudioCue;

  const clearStatusTimer = () => {
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
      statusTimerRef.current = null;
    }
  };

  const submit = (codeToCheck: string) => {
    if (statusRef.current === 'granted') return;
    clearStatusTimer();
    const clean = codeToCheck.replace(/\D/g, '').slice(0, 4);
    const target = expectedRef.current.replace(/\D/g, '').slice(0, 4);
    if (clean === target) {
      statusRef.current = 'granted';
      setStatus('granted');
      onAudioRef.current('keypad_unlock');
      statusTimerRef.current = window.setTimeout(() => {
        statusTimerRef.current = null;
        onUnlockRef.current();
      }, 360);
    } else {
      statusRef.current = 'denied';
      setStatus('denied');
      onAudioRef.current('keypad_deny');
      entryRef.current = '';
      setEntry('');
      statusTimerRef.current = window.setTimeout(() => {
        statusTimerRef.current = null;
        if (statusRef.current === 'denied') {
          statusRef.current = 'locked';
          setStatus('locked');
        }
      }, 750);
    }
  };

  const pressKey = (k: (typeof KEYS)[number]) => {
    if (statusRef.current === 'granted') return;
    if (k === 'CLR') {
      clearStatusTimer();
      onAudioRef.current('keypad_beep');
      entryRef.current = '';
      statusRef.current = 'locked';
      setEntry('');
      setStatus('locked');
      return;
    }
    if (k === '#') {
      submit(entryRef.current);
      return;
    }
    clearStatusTimer();
    onAudioRef.current('keypad_beep');
    const next = (entryRef.current + k).slice(0, 4);
    entryRef.current = next;
    setEntry(next);
    if (statusRef.current === 'denied') {
      statusRef.current = 'locked';
      setStatus('locked');
    }
  };

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key >= '0' && ev.key <= '9') {
        ev.preventDefault();
        ev.stopPropagation();
        pressKey(ev.key as (typeof KEYS)[number]);
      } else if (ev.key === 'Backspace' || ev.key === 'Delete') {
        ev.preventDefault();
        ev.stopPropagation();
        if (statusRef.current === 'granted') return;
        clearStatusTimer();
        onAudioRef.current('keypad_beep');
        const next = entryRef.current.slice(0, -1);
        entryRef.current = next;
        setEntry(next);
      } else if (ev.key === 'Enter' || ev.key === '#') {
        ev.preventDefault();
        ev.stopPropagation();
        submit(entryRef.current);
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      clearStatusTimer();
    };
  }, []);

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
              onClick={(ev) => {
                (ev.currentTarget as HTMLButtonElement).blur();
                pressKey(k);
              }}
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
