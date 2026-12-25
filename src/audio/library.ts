import type { Recipe } from './synthesis/recipes';
import type { CookRequest, CookResponse } from './synthesis/synth.worker';

interface Entry {
  promise: Promise<AudioBuffer>;
  buffer?: AudioBuffer;
  users: number;
  idleSince: number;
}

/** How long an unused sound stays in memory in case you come back to it. */
const KEEP_IDLE_MS = 20_000;
/** Above this, unused sounds are dropped at once, oldest first. */
const COMFORTABLE_BYTES = 90e6;

const bytesOf = (e: Entry) => (e.buffer?.length ?? 0) * 8;

/**
 * Makes, shares and eventually forgets the rendered sounds. Buffers are
 * reference counted, so several hours of wandering between worlds never
 * holds much more than the current one in memory.
 */
export class SoundLibrary {
  /** Two, so a long thunderclap does not hold up the rain behind it. */
  private workers = [0, 1].map(() => ({
    busy: 0,
    port: new Worker(new URL('./synthesis/synth.worker.ts', import.meta.url), { type: 'module' }),
  }));
  private pending = new Map<number, (r: CookResponse) => void>();
  private entries = new Map<string, Entry>();
  private nextId = 1;

  constructor(private ctx: BaseAudioContext) {
    for (const w of this.workers) {
      w.port.onmessage = ({ data }: MessageEvent<CookResponse>) => {
        w.busy--;
        this.pending.get(data.id)?.(data);
        this.pending.delete(data.id);
      };
    }
  }

  acquire(recipe: Recipe, seed = 0): Promise<AudioBuffer> {
    const key = `${recipe}#${seed}`;
    let entry = this.entries.get(key);
    if (!entry) {
      const promise = new Promise<CookResponse>((resolve) => {
        const id = this.nextId++;
        this.pending.set(id, resolve);
        const request: CookRequest = { id, recipe, seed, sampleRate: this.ctx.sampleRate };
        const w = this.workers.reduce((a, b) => (b.busy < a.busy ? b : a));
        w.busy++;
        w.port.postMessage(request);
      }).then(({ left, right }) => {
        const buffer = this.ctx.createBuffer(2, left.length, this.ctx.sampleRate);
        buffer.copyToChannel(left, 0);
        buffer.copyToChannel(right, 1);
        fresh.buffer = buffer;
        return buffer;
      });
      const fresh: Entry = { promise, users: 0, idleSince: 0 };
      entry = fresh;
      this.entries.set(key, entry);
    }
    entry.users++;
    return entry.promise;
  }

  release(recipe: Recipe, seed = 0) {
    const entry = this.entries.get(`${recipe}#${seed}`);
    if (!entry) return;
    entry.users = Math.max(0, entry.users - 1);
    entry.idleSince = performance.now();
  }

  /** Called on the engine's heartbeat. */
  sweep() {
    const now = performance.now();
    let bytes = 0;
    for (const e of this.entries.values()) bytes += bytesOf(e);
    const idle = [...this.entries].filter(([, e]) => e.users === 0 && e.buffer).sort((a, b) => a[1].idleSince - b[1].idleSince);
    for (const [key, e] of idle) {
      if (now - e.idleSince < KEEP_IDLE_MS && bytes < COMFORTABLE_BYTES) break;
      bytes -= bytesOf(e);
      this.entries.delete(key);
    }
  }

  get stats() {
    let bytes = 0;
    for (const e of this.entries.values()) bytes += bytesOf(e);
    return { sounds: this.entries.size, megabytes: Math.round(bytes / 1e5) / 10 };
  }
}
