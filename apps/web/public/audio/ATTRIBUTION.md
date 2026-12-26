# Audio Asset Attribution

All bundled hardware and mechanical sound effects in `public/audio/sfx/` are sourced from open-licensed libraries:

## `joshwcomeau/button-sounds` (MIT License)
Source: https://github.com/joshwcomeau/button-sounds
License: MIT (Copyright © 2026-present Josh Comeau)

- `hi75-knob.mp3` — Multi-sample rotary dial / knob detents (8 variations)
- `guitar-toggle-on.mp3` — Heavy switch / disconnect engagement (6 variations)
- `guitar-toggle-off.mp3` — Heavy switch / disconnect release (6 variations)
- `lock-closed.mp3` — LOTO padlock / latch close (5 variations)
- `lock-open.mp3` — LOTO padlock / latch open (6 variations)
- `sd-metallic.mp3` — Crisp metallic probe contacts, spades & ratchet clicks (7 variations)
- `low-thumps.mp3` — Heavy contactor pull-in & tool bag placement thump (6 variations)
- `camera-latch.mp3` — Metal access door / cover latch snap (5 variations)

Sprite timing follows the shared map in `button-sounds`: `downN` at `[N*1000, 190]` ms and `upN` at `[N*1000 + 200, 790]` ms.

## Kenney Audio Packs via `zuujis-cc0/opengameart-kenney-sound-effect` (CC0 1.0 Public Domain)
Source: https://github.com/zuujis-cc0/opengameart-kenney-sound-effect (mirrored from OpenGameArt / Kenney.nl)
License: CC0 1.0 Universal (Public Domain)

- `clothBelt.ogg` — Canvas tool bag & zipper rustle
- `metalClick.ogg` — Hex fastener & metallic click
- `metalLatch.ogg` — Magnetic tray & latch ping
- `metalPot1.ogg` — Sheet-metal access cover lift/lean resonance
- `switch12.wav` — Tactile UI/switch detent
- `click1.wav` — Subtle UI click

## Procedural Audio (Original Code)
- **Menu Music (`gothHouseMusic.ts`)**: Generative 114 BPM chill lo-fi ambient atmospheric goth house soundtrack synthesized in real time via Web Audio API (no copyrighted loops or external music streams).
- **Jobsite Ambience & Machine Acoustics (`synthEngine.ts`)**: Real-time multi-layer stereo breeze/rooftop/workshop ambience, multi-harmonic scroll compressor hum & LRA shudder, blade-pass condenser fan airflow, electrical arcs, Schrader vapor puffs, continuity tones, and soap bubbles.
