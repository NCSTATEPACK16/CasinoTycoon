// Main-thread handle on the sim worker: request/reply commands and the
// latest two snapshots for interpolation.

import type { Command, Snapshot, WorkerIn, WorkerOut } from '../shared/contracts';

export class SimClient {
  private worker: Worker;
  private nextReq = 1;
  private pending = new Map<
    number,
    { resolve: (v: unknown) => void; reject: (e: Error) => void; cmd: Command }
  >();
  prev: Snapshot | null = null;
  curr: Snapshot | null = null;
  /** main-thread performance.now() when curr arrived. */
  currAt = 0;
  private listeners = new Set<(s: Snapshot) => void>();
  private commandListeners = new Set<(cmd: Command, ok: boolean) => void>();
  /** Init is async in the worker (Recast's WASM loads first), so commands
   *  issued before `ready` wait here instead of bouncing off it. */
  private queued: WorkerIn[] = [];
  private isReady = false;
  private disposed = false;

  constructor(seed = Date.now() >>> 0) {
    this.worker = new Worker(new URL('../worker/sim.worker.ts', import.meta.url), {
      type: 'module',
    });
    this.worker.onmessage = (ev: MessageEvent<WorkerOut>) => this.receive(ev.data);
    this.send({ type: 'init', seed });
  }

  private send(msg: WorkerIn): void {
    this.worker.postMessage(msg);
  }

  private receive(msg: WorkerOut): void {
    if (msg.type === 'ready') {
      this.isReady = true;
      for (const q of this.queued) this.send(q);
      this.queued = [];
    } else if (msg.type === 'snapshot') {
      this.prev = this.curr;
      this.curr = msg.snap;
      this.currAt = performance.now();
      for (const l of this.listeners) l(msg.snap);
    } else if (msg.type === 'reply') {
      const p = this.pending.get(msg.reqId);
      if (!p) return;
      this.pending.delete(msg.reqId);
      for (const l of this.commandListeners) l(p.cmd, msg.ok);
      if (msg.ok) p.resolve(msg.data);
      else p.reject(new Error(msg.error ?? 'command failed'));
    }
  }

  command<T = unknown>(cmd: Command): Promise<T> {
    if (this.disposed) return Promise.reject(new Error('SimClient disposed'));
    const reqId = this.nextReq++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(reqId, { resolve: resolve as (v: unknown) => void, reject, cmd });
      const msg: WorkerIn = { type: 'cmd', reqId, cmd };
      if (this.isReady) this.send(msg);
      else this.queued.push(msg);
    });
  }

  onSnapshot(fn: (s: Snapshot) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Every command's outcome once the worker replies, e.g. for sound feedback. */
  onCommand(fn: (cmd: Command, ok: boolean) => void): () => void {
    this.commandListeners.add(fn);
    return () => this.commandListeners.delete(fn);
  }

  /** 0..1 progress from prev toward curr, for render interpolation. */
  alpha(now: number): number {
    if (!this.prev || !this.curr) return 1;
    const span = Math.max(1, this.curr.time - this.prev.time);
    return Math.min(1, (now - this.currAt) / span);
  }

  /** Terminate the simulation worker and release all listeners and pending requests. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.worker.onmessage = null;
    this.worker.terminate();
    const err = new Error('SimClient disposed');
    for (const p of this.pending.values()) p.reject(err);
    this.pending.clear();
    this.queued.length = 0;
    this.listeners.clear();
    this.commandListeners.clear();
    this.prev = null;
    this.curr = null;
  }
}
