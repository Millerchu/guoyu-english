import type { AckJournalRecord, OutboxRecord } from "./local-database";
import { isRecord } from "./record-parse";
import type { QuestionAnswerPayload, QuestionSelection } from "./types";

export function ackDetails(row: AckJournalRecord): Readonly<Record<string, unknown>> {
  const parsed: unknown = row.settlementJson ? JSON.parse(row.settlementJson) : null;
  return isRecord(parsed) ? parsed : {};
}

export function inAckEpoch(details: Readonly<Record<string, unknown>>, streamEpoch?: string): boolean {
  return !streamEpoch || typeof details.streamEpoch !== "string" || details.streamEpoch === streamEpoch;
}

const VACANT_ATTEMPT_CODES = new Set(["TIME_REVIEW_REQUIRED", "EVENT_TOO_OLD", "INVALID_ARGUMENT"]);

export function allocateAnswerAttempt(
  queued: readonly OutboxRecord[], journal: readonly AckJournalRecord[],
  childId: number, selection: QuestionSelection, eventId: string, streamEpoch?: string,
): QuestionAnswerPayload {
  let lastSequence = 0;
  let group: QuestionAnswerPayload | undefined;
  let groupEvidence = -1;
  let lastAttempt = 0;
  const reserved = new Set<number>();
  const vacant = new Set<number>();
  const acknowledgedIds = new Set(journal.map((row) => row.eventId));

  for (const row of [...queued, ...journal]) {
    const payload = row.payload;
    if (!payload) continue;
    lastSequence = Math.max(lastSequence, payload.deviceActionSeq);
    if (row.childId !== childId || payload.taskId !== selection.taskId || payload.questionId !== selection.questionId) {
      continue;
    }
    let evidence = 0;
    if ("result" in row) {
      const details = ackDetails(row);
      if (!inAckEpoch(details, streamEpoch)) continue;
      if (row.result === "REJECTED" && typeof details.rejectionCode === "string"
          && VACANT_ATTEMPT_CODES.has(details.rejectionCode)) {
        vacant.add(payload.attemptNo);
        lastAttempt = Math.max(lastAttempt, payload.attemptNo);
        continue;
      }
      // 冲突或未知拒绝可能已有服务端作答占位，不能据此补用序号。
      if (row.result !== "REJECTED") evidence = 2;
    } else if (row.status === "PENDING") {
      evidence = 1;
    } else if (row.status !== "REJECTED" || acknowledgedIds.has(row.eventId)) {
      continue;
    }
    reserved.add(payload.attemptNo);
    lastAttempt = Math.max(lastAttempt, payload.attemptNo);
    if (!group || evidence > groupEvidence
        || (evidence === groupEvidence && payload.deviceActionSeq < group.deviceActionSeq)) {
      group = payload;
      groupEvidence = evidence;
    }
  }

  let attemptNo = lastAttempt + 1;
  for (const candidate of vacant) {
    if (!reserved.has(candidate)) attemptNo = Math.min(attemptNo, candidate);
  }
  // 只传作答事实。待定及已入账的后序答案继续使用原作答组。
  const { taskId, questionId, questionVersion, lexemeId, selectedOptionIds, sessionId } = selection;
  return {
    taskId, questionId, questionVersion, lexemeId, selectedOptionIds, sessionId,
    activityType: "RECOGNIZE",
    attemptGroupId: group?.attemptGroupId ?? eventId,
    attemptId: eventId,
    attemptNo,
    deviceActionSeq: lastSequence + 1,
  };
}
