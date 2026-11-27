/**
 * Framework-free autosave state machine, driven by the editor hook and unit
 * tested on its own.
 *
 * Rules:
 * - Edits are debounced; at most one save is in flight at any time.
 * - Edits made while a save is running go out in the next save, based on the
 *   revision the server just returned (never the stale one).
 * - A conflict stops autosave until the user picks what to do.
 * - Losing access stops autosave for good; network errors retry with backoff.
 */

export type SaveReply =
  | { kind: "saved"; revision: number }
  | { kind: "conflict"; revision: number; editedBy: string | null }
  | { kind: "rejected"; message: string; fatal: boolean }
  | { kind: "network" };

export type AutosaveStatus =
  | { state: "saved"; at: Date | null }
  | { state: "pending" }
  | { state: "saving" }
  | { state: "retrying"; attempt: number }
  | { state: "conflict"; editedBy: string | null }
  | { state: "error"; message: string }
  | { state: "locked"; message: string };

type Options<T> = {
  revision: number;
  save: (body: T, baseRevision: number) => Promise<SaveReply>;
  onStatus: (status: AutosaveStatus) => void;
  debounceMs?: number;
  retryDelaysMs?: number[];
  now?: () => Date;
};

export class Autosave<T> {
  private revision: number;
  private latest: T | undefined;
  private dirty = false;
  private inFlight: Promise<void> | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private attempt = 0;
  /** Why autosave is paused. "error" clears on the next edit; the others need adopt(). */
  private halted: "conflict" | "locked" | "error" | null = null;
  private readonly debounceMs: number;
  private readonly retryDelaysMs: number[];

  constructor(private readonly options: Options<T>) {
    this.revision = options.revision;
    this.debounceMs = options.debounceMs ?? 1000;
    this.retryDelaysMs = options.retryDelaysMs ?? [2000, 5000, 10000];
  }

  get baseRevision(): number {
    return this.revision;
  }

  /** Why autosave is currently paused, if it is. */
  get pausedBy(): "conflict" | "locked" | "error" | null {
    return this.halted;
  }

  get hasUnsavedChanges(): boolean {
    return this.dirty || this.inFlight !== null;
  }

  /** Call on every content change. */
  change(body: T): void {
    this.latest = body;
    this.dirty = true;
    if (this.halted === "error") this.halted = null; // a new edit may fix what the server rejected
    if (this.halted) return;
    this.options.onStatus({ state: "pending" });
    this.schedule(this.debounceMs);
  }

  /** Save now (Cmd/Ctrl+S, leaving the page, before a restore). Resolves once nothing is pending. */
  async flush(): Promise<void> {
    this.clearTimer();
    while (!this.halted && (this.dirty || this.inFlight)) {
      if (this.inFlight) await this.inFlight;
      else await this.run();
      if (this.attempt > 0) return; // offline: don't spin, the retry timer takes over
    }
  }

  /**
   * Start again from a server-confirmed revision: after "Load latest", after
   * a restore, or after saving a copy. Local unsaved edits are dropped.
   */
  adopt(revision: number): void {
    this.clearTimer();
    this.revision = revision;
    this.dirty = false;
    this.latest = undefined;
    this.halted = null;
    this.attempt = 0;
    this.options.onStatus({ state: "saved", at: this.options.now?.() ?? new Date() });
  }

  dispose(): void {
    this.clearTimer();
    this.halted = "locked";
  }

  private schedule(delay: number) {
    this.clearTimer();
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.run();
    }, delay);
  }

  private clearTimer() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private run(): Promise<void> {
    if (this.inFlight) return this.inFlight; // the follow-up save is triggered when it settles
    if (!this.dirty || this.halted || this.latest === undefined) return Promise.resolve();

    const body = this.latest;
    this.dirty = false;
    this.options.onStatus({ state: "saving" });

    this.inFlight = this.options
      .save(body, this.revision)
      .catch((): SaveReply => ({ kind: "network" }))
      .then((reply) => this.settle(reply))
      .finally(() => {
        this.inFlight = null;
        // Edits that arrived mid-save go out right away (a retry timer, if set, wins).
        if (this.dirty && !this.halted && !this.timer) this.schedule(0);
      });
    return this.inFlight;
  }

  private settle(reply: SaveReply) {
    switch (reply.kind) {
      case "saved":
        this.revision = reply.revision;
        this.attempt = 0;
        if (!this.dirty) this.options.onStatus({ state: "saved", at: this.options.now?.() ?? new Date() });
        return;
      case "conflict":
        this.dirty = true; // keep the user's edits on screen and unsaved
        this.halted = "conflict";
        this.options.onStatus({ state: "conflict", editedBy: reply.editedBy });
        return;
      case "rejected":
        this.dirty = true;
        if (reply.fatal) {
          this.halted = "locked";
          this.options.onStatus({ state: "locked", message: reply.message });
        } else {
          this.halted = "error";
          this.options.onStatus({ state: "error", message: reply.message });
        }
        return;
      case "network": {
        this.dirty = true;
        const delay = this.retryDelaysMs[Math.min(this.attempt, this.retryDelaysMs.length - 1)] ?? 5000;
        this.attempt += 1;
        this.options.onStatus({ state: "retrying", attempt: this.attempt });
        this.schedule(delay);
      }
    }
  }
}
