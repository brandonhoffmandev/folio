import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Autosave, type AutosaveStatus, type SaveReply } from "@/lib/autosave";

type Call = { body: string; base: number; resolve: (reply: SaveReply) => void; reject: (err: unknown) => void };

/** A save function whose replies the test controls one by one. */
function harness(revision = 1) {
  const calls: Call[] = [];
  const statuses: AutosaveStatus[] = [];
  const autosave = new Autosave<string>({
    revision,
    debounceMs: 500,
    retryDelaysMs: [1000, 2000],
    onStatus: (s) => statuses.push(s),
    save: (body, base) => new Promise<SaveReply>((resolve, reject) => calls.push({ body, base, resolve, reject })),
  });
  const last = () => statuses.at(-1)?.state;
  return { autosave, calls, statuses, last };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("Autosave", () => {
  it("debounces bursts of edits into one save with the latest content", async () => {
    const { autosave, calls, last } = harness();
    autosave.change("a");
    autosave.change("ab");
    autosave.change("abc");
    expect(calls).toHaveLength(0);
    expect(last()).toBe("pending");

    await vi.advanceTimersByTimeAsync(500);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ body: "abc", base: 1 });
  });

  it("never runs two saves at once, and bases the follow-up on the revision the server returned", async () => {
    const { autosave, calls, last } = harness(4);
    autosave.change("first");
    await vi.advanceTimersByTimeAsync(500);
    expect(calls).toHaveLength(1);

    // Typing continues while the first save is still in flight.
    autosave.change("first second");
    await vi.advanceTimersByTimeAsync(2000);
    expect(calls).toHaveLength(1);

    calls[0]!.resolve({ kind: "saved", revision: 5 });
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toHaveLength(2);
    expect(calls[1]).toMatchObject({ body: "first second", base: 5 });

    calls[1]!.resolve({ kind: "saved", revision: 6 });
    await vi.advanceTimersByTimeAsync(0);
    expect(last()).toBe("saved");
    expect(autosave.baseRevision).toBe(6);
    expect(autosave.hasUnsavedChanges).toBe(false);
  });

  it("stops on a conflict, keeps the edits unsaved, and resumes after adopt()", async () => {
    const { autosave, calls, statuses, last } = harness(2);
    autosave.change("mine");
    await vi.advanceTimersByTimeAsync(500);
    calls[0]!.resolve({ kind: "conflict", revision: 3, editedBy: "Marcus Chen" });
    await vi.advanceTimersByTimeAsync(0);

    expect(statuses.at(-1)).toEqual({ state: "conflict", editedBy: "Marcus Chen" });
    expect(autosave.hasUnsavedChanges).toBe(true);

    // Further typing doesn't hammer the server while the conflict is open.
    autosave.change("mine, more");
    await vi.advanceTimersByTimeAsync(5000);
    expect(calls).toHaveLength(1);

    autosave.adopt(3); // user chose "Load their version"
    expect(last()).toBe("saved");
    autosave.change("after reload");
    await vi.advanceTimersByTimeAsync(500);
    expect(calls[1]).toMatchObject({ body: "after reload", base: 3 });
  });

  it("retries network failures with backoff and then succeeds", async () => {
    const { autosave, calls, last } = harness();
    autosave.change("offline edit");
    await vi.advanceTimersByTimeAsync(500);
    calls[0]!.reject(new TypeError("Failed to fetch"));
    await vi.advanceTimersByTimeAsync(0);
    expect(last()).toBe("retrying");

    await vi.advanceTimersByTimeAsync(999);
    expect(calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(calls).toHaveLength(2);

    calls[1]!.resolve({ kind: "saved", revision: 2 });
    await vi.advanceTimersByTimeAsync(0);
    expect(last()).toBe("saved");
  });

  it("locks for good when access is lost, but lets a new edit retry after a validation error", async () => {
    const locked = harness();
    locked.autosave.change("x");
    await vi.advanceTimersByTimeAsync(500);
    locked.calls[0]!.resolve({ kind: "rejected", message: "No access", fatal: true });
    await vi.advanceTimersByTimeAsync(0);
    locked.autosave.change("y");
    await vi.advanceTimersByTimeAsync(5000);
    expect(locked.calls).toHaveLength(1);
    expect(locked.last()).toBe("locked");

    const invalid = harness();
    invalid.autosave.change("too long");
    await vi.advanceTimersByTimeAsync(500);
    invalid.calls[0]!.resolve({ kind: "rejected", message: "Too long", fatal: false });
    await vi.advanceTimersByTimeAsync(5000);
    expect(invalid.calls).toHaveLength(1); // no automatic resend of the same content
    invalid.autosave.change("shorter");
    await vi.advanceTimersByTimeAsync(500);
    expect(invalid.calls).toHaveLength(2);
  });

  it("flush() saves immediately without waiting for the debounce", async () => {
    const { autosave, calls } = harness();
    autosave.change("cmd+s");
    const done = autosave.flush();
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toHaveLength(1);
    calls[0]!.resolve({ kind: "saved", revision: 2 });
    await done;
    expect(autosave.hasUnsavedChanges).toBe(false);
  });
});
