import { InvoiceBreakdown, SimCommand, SimSnapshot } from '@hvac/schema';

type Listener = (snapshot: SimSnapshot, invoice?: InvoiceBreakdown) => void;

export class SimClient {
  private worker: Worker;
  private listeners = new Set<Listener>();
  private latestSnapshot: SimSnapshot | null = null;

  constructor() {
    this.worker = new Worker(new URL('./sim.worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (ev: MessageEvent<{ type: string; snapshot: SimSnapshot; invoice?: InvoiceBreakdown }>) => {
      if (ev.data?.type === 'SNAPSHOT') {
        this.latestSnapshot = ev.data.snapshot;
        for (const fn of this.listeners) {
          fn(ev.data.snapshot, ev.data.invoice);
        }
      }
    };
  }

  public send(cmd: SimCommand): void {
    this.worker.postMessage(cmd);
  }

  public subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    if (this.latestSnapshot) {
      fn(this.latestSnapshot);
    }
    return () => {
      this.listeners.delete(fn);
    };
  }

  public getSnapshot(): SimSnapshot | null {
    return this.latestSnapshot;
  }

  public dispose(): void {
    this.worker.terminate();
    this.listeners.clear();
  }
}
