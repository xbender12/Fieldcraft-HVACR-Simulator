import { InvoiceBreakdown, SimCommand, SimSnapshot } from '@hvac/schema';
import { createSimEngine } from './simEngine.js';

function postSnapshot(snapshot: SimSnapshot, invoice?: InvoiceBreakdown): void {
  self.postMessage({
    type: 'SNAPSHOT',
    snapshot,
    invoice
  });
}

const engine = createSimEngine(postSnapshot);

// Continuous 10 Hz physics tick inside Web Worker
setInterval(() => {
  engine.tick(0.1);
}, 100);

self.onmessage = (ev: MessageEvent<SimCommand>) => {
  engine.dispatch(ev.data);
};

// Initial snapshot immediately on boot
postSnapshot(engine.getSnapshot());
