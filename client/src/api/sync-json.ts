import type { SyncPushEvent, SyncPushRequest } from "./sync-types";

/** 稳定字段顺序，Push 字节数和实际请求体使用同一段 JSON。 */
export function encodeSyncPushRequest(request: SyncPushRequest): string {
  return JSON.stringify({
    schemaVersion: request.schemaVersion,
    streamEpoch: request.streamEpoch,
    events: request.events.map((event) => encodeEvent(event)),
  });
}

function encodeEvent(event: SyncPushEvent): SyncPushEvent {
  const encoded: SyncPushEvent = {
    eventId: event.eventId,
    childId: event.childId,
    occurredAt: event.occurredAt,
    eventType: event.eventType,
    stepId: event.stepId,
    ...(event.targetId !== undefined ? { targetId: event.targetId } : {}),
    ...(event.context !== undefined ? { context: event.context } : {}),
    ...(event.reason !== undefined ? { reason: event.reason } : {}),
    ...(event.payload ? { payload: event.payload } : {}),
    ...(event.bookRead ? { bookRead: event.bookRead } : {}),
  };
  return encoded;
}
