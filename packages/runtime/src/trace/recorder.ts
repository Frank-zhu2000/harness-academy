import { randomUUID } from "node:crypto";
import { SnapshotSchema, TraceEventSchema } from "@harness/contracts";
import type { RecordedRun, TraceRecorder } from "@harness/core";

export function createRecorder(clock: () => number = Date.now): TraceRecorder {
  const recording: RecordedRun = { events: [], snapshots: [] };
  const snapshotIds = new Set<string>();
  const startedAt = clock();
  const prefix = randomUUID();
  let atMs = 0;
  return {
    emit(type, payload, context) {
      atMs = Math.max(atMs, Math.round(clock() - startedAt), 0);
      const seq = recording.events.length + 1;
      recording.events.push(TraceEventSchema.parse({ ...context, id: `${prefix}-${seq}`, seq, atMs, type, payload }));
    },
    snapshot(snapshot) {
      if (snapshotIds.has(snapshot.id)) throw new Error("快照 ID 重复");
      recording.snapshots.push(SnapshotSchema.parse(snapshot));
      snapshotIds.add(snapshot.id);
    },
    read: () => structuredClone(recording),
  };
}
