import { newestStreak, parseStreakSnapshot, type StreakSnapshot } from "../api/rewards";
import { shanghaiLearningDay } from "../learning/uuid";
import { ackDetails, inAckEpoch } from "./answer-attempts";
import type { AckJournalRecord, EstimatedStarRecord, EstimatedStarRule, LocalTransaction, OutboxRecord, PullChangeRecord } from "./local-database";
import { isLearningStepId, isMicrophoneSkipReason, isRecord, progressKeyOf, starKeyOf } from "./record-parse";
import type { QuestionAnswerPayload, RewardActivity, TaskActivity, TaskActivityItem } from "./types";

interface ScopedChange {
  readonly seq: number;
  readonly resource: string;
  readonly value: Readonly<Record<string, unknown>>;
}

type LearningEventRecord = OutboxRecord | AckJournalRecord;

export function estimatedStarRuleFor(action: Pick<LearningEventRecord, "stepId" | "eventType" | "context">): EstimatedStarRule | null {
  if (action.stepId === "step-speak" && action.eventType === "STEP_FINISHED") return "SPEAK_STAR";
  if (action.stepId === "step-read") return "READ_STAR";
  if (action.stepId === "step-game" && action.context === "COURSE") return "COURSE_GAME_STAR";
  return null;
}

export function pullScope(streamEpoch: string, childId: string | number): string {
  return `s11:${streamEpoch}:${childId}`;
}

function scopedChanges(
  rows: readonly PullChangeRecord[], childId: number, streamEpoch?: string,
): readonly ScopedChange[] {
  if (!streamEpoch) return [];
  const scope = pullScope(streamEpoch, childId);
  const changes: ScopedChange[] = [];
  for (const row of rows) {
    const stored: unknown = JSON.parse(row.json);
    if (!isRecord(stored) || stored.scope !== scope || !isRecord(stored.change)) continue;
    const { seq, resource, operation, value } = stored.change;
    if (typeof seq === "number" && typeof resource === "string" && operation === "UPSERT" && isRecord(value)) {
      changes.push({ seq, resource, value });
    }
  }
  return changes;
}

function mergeStars(
  childId: number,
  streamEpoch: string | undefined,
  changes: readonly ScopedChange[],
  outbox: readonly OutboxRecord[],
  estimates: readonly EstimatedStarRecord[],
  journal: readonly AckJournalRecord[],
): Pick<RewardActivity, "confirmedStars" | "estimatedStars"> {
  let coveredThrough = 0;
  let confirmedStars = 0;
  const coveredGrants = new Set<string>();
  for (const { resource, value } of changes) {
    if (resource === `reward_summary:${childId}` && value.streamEpoch === streamEpoch
        && typeof value.settlementCursor === "number" && Number.isSafeInteger(value.settlementCursor)
        && value.settlementCursor > coveredThrough && typeof value.confirmedStars === "number"
        && Number.isSafeInteger(value.confirmedStars) && value.confirmedStars >= 0 && Array.isArray(value.grants)) {
      coveredThrough = value.settlementCursor;
      confirmedStars = value.confirmedStars;
      for (const grant of value.grants) {
        if (isRecord(grant) && typeof grant.grantKey === "string") coveredGrants.add(grant.grantKey);
      }
    }
  }

  const uncoveredKeys = new Set(estimates.filter((row) => row.estimateKey.startsWith(`${childId}:`)
    && !coveredGrants.has(row.estimateKey)).map((row) => row.estimateKey));
  if (!uncoveredKeys.size) return { confirmedStars, estimatedStars: 0 };
  const estimatedKeys = new Set<string>();
  for (const row of [...outbox, ...journal]) {
    if (row.childId !== childId || !row.occurredAt || !row.targetId) continue;
    const rule = estimatedStarRuleFor(row);
    if (!rule) continue;
    const key = `${childId}:${shanghaiLearningDay(row.occurredAt)}:${starKeyOf(rule, row.targetId)}`;
    if (!uncoveredKeys.has(key)) continue;
    if ("status" in row) {
      if (row.status === "PENDING") estimatedKeys.add(key);
    } else if (row.result !== "REJECTED" && streamEpoch) {
      const settlement = ackDetails(row);
      if (settlement.streamEpoch === streamEpoch && typeof settlement.commitCursor === "string"
          && /^\d+$/.test(settlement.commitCursor) && BigInt(settlement.commitCursor) > BigInt(coveredThrough)) {
        estimatedKeys.add(key);
      }
    }
  }

  return { confirmedStars, estimatedStars: estimatedKeys.size };
}

export async function readRewardActivity(
  tx: LocalTransaction, childId: number, streamEpoch?: string,
): Promise<RewardActivity> {
  const [outbox, estimates, journal, rows] = await Promise.all([
    tx.list("outbox"), tx.list("estimatedStar"), tx.list("ackJournal"), tx.list("pullChange"),
  ]);
  const changes = scopedChanges(rows, childId, streamEpoch);
  let streak: StreakSnapshot | null = null;
  for (const { seq, resource, value } of changes) {
    if (resource === `streak_summary:${childId}`) {
      streak = newestStreak(streak, parseStreakSnapshot(value, String(seq)));
    }
  }
  return { ...mergeStars(childId, streamEpoch, changes, outbox, estimates, journal), streak };
}

export async function readTaskActivity(
  tx: LocalTransaction,
  childId: number,
  learningDay: string,
  streamEpoch?: string,
): Promise<TaskActivity> {
  const prefix = `${childId}:${learningDay}:`;
  const [progress, outbox, estimates, journal, rows] = await Promise.all([
    tx.list("progress"), tx.list("outbox"), tx.list("estimatedStar"), tx.list("ackJournal"), tx.list("pullChange"),
  ]);
  const acknowledgements = new Map(journal.map((row) => [row.eventId, row]));
  const belongsToTask = (row: LearningEventRecord): boolean => row.context !== "FREE" && row.childId === childId
    && !!row.occurredAt && shanghaiLearningDay(row.occurredAt) === learningDay;
  const taskOutbox = outbox.filter(belongsToTask);
  const liveEvents = [
    ...taskOutbox.filter((row) => row.status === "PENDING"),
    ...journal.filter((row) => row.result !== "REJECTED" && belongsToTask(row) && inAckEpoch(ackDetails(row), streamEpoch)),
  ];
  const attempts = new Map<string, Set<number>>();
  const attemptGroupKey = (payload: QuestionAnswerPayload): string =>
    JSON.stringify([payload.taskId, payload.questionId, payload.attemptGroupId]);
  for (const { payload } of liveEvents) {
    if (!payload) continue;
    const key = attemptGroupKey(payload);
    const numbers = attempts.get(key) ?? new Set<number>();
    numbers.add(payload.attemptNo);
    attempts.set(key, numbers);
  }
  const completed = new Map<string, TaskActivityItem>();
  function addItem(stepId: TaskActivityItem["stepId"], targetId: string | null, skipped: boolean): void {
    const key = progressKeyOf(stepId, targetId);
    if (skipped && completed.has(key)) return;
    completed.set(key, { stepId, targetId, ...(skipped ? { eventType: "STEP_SKIPPED" } : {}) });
  }
  const queued = new Map(outbox.map((row) => [row.eventId, row]));
  for (const row of progress) {
    if (!row.progressKey.startsWith(prefix)) continue;
    const ack = acknowledgements.get(row.eventId);
    const event = queued.get(row.eventId);
    if (ack && (ack.result === "REJECTED" || !inAckEpoch(ackDetails(ack), streamEpoch))) continue;
    if (event && event.status !== "PENDING") continue;
    const payload = (ack ?? event)?.payload;
    if (payload) {
      const numbers = attempts.get(attemptGroupKey(payload));
      let firstMissing = 1;
      while (numbers?.has(firstMissing)) firstMissing += 1;
      if (payload.attemptNo >= firstMissing) continue;
    }
    addItem(row.stepId, row.targetId, row.eventType === "STEP_SKIPPED");
  }
  // 进度索引只指向一个事件。独立的已确认动作可继续支撑同一项目。
  for (const row of liveEvents) {
    if (!row.payload && isLearningStepId(row.stepId)) addItem(row.stepId, row.targetId, row.eventType === "STEP_SKIPPED");
  }
  const items = [...completed.values()];
  const changes = scopedChanges(rows, childId, streamEpoch);
  const { confirmedStars, estimatedStars } = mergeStars(childId, streamEpoch, changes, outbox, estimates, journal);
  let stickerGranted = false;

  for (const { resource, value } of changes) {
    if (resource === `daily_checkin:${childId}:${learningDay}` && value.sticker === "CHECKIN_STICKER") {
      stickerGranted = true;
    } else if (typeof value.stepId === "string" && isLearningStepId(value.stepId)
        && resource === `daily_step_progress:${prefix}${value.stepId}`
        && value.completed === true) {
      items.push({ stepId: value.stepId, targetId: null });
    } else if (typeof value.targetId === "string" && value.learningDay === learningDay
        && resource === `daily_speak_skip:${prefix}${value.targetId}` && isMicrophoneSkipReason(value.reason)) {
      items.push({ stepId: "step-speak", targetId: value.targetId, eventType: "STEP_SKIPPED" });
    } else if (typeof value.grantKey === "string" && resource === `star_ledger:${value.grantKey}`) {
      const speakPrefix = `${prefix}SPEAK_STAR:`;
      const readPrefix = `${prefix}READ_STAR:`;
      const gamePrefix = `${prefix}COURSE_GAME_STAR:`;
      if (value.grantKey.startsWith(speakPrefix)) {
        items.push({ stepId: "step-speak", targetId: value.grantKey.slice(speakPrefix.length) });
      } else if (value.grantKey.startsWith(readPrefix)) {
        items.push({ stepId: "step-read", targetId: value.grantKey.slice(readPrefix.length) });
      } else if (value.grantKey.startsWith(gamePrefix)) {
        items.push({ stepId: "step-game", targetId: value.grantKey.slice(gamePrefix.length) });
      }
    }
  }

  return {
    items,
    pendingOutboxCount: taskOutbox.filter((row) => row.status === "PENDING").length,
    rejectedOutboxCount: taskOutbox.filter((row) => row.status === "REJECTED").length,
    confirmedStars,
    estimatedStars,
    stickerGranted,
  };
}
