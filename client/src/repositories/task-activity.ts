import { newestStreak, parseStreakSnapshot, type StreakSnapshot } from "../api/rewards";
import { shanghaiLearningDay } from "../learning/uuid";
import type { AckJournalRecord, EstimatedStarRecord, LocalTransaction, OutboxRecord, PullChangeRecord } from "./local-database";
import { isLearningStepId, isMicrophoneSkipReason, isRecord } from "./record-parse";
import type { RewardActivity, TaskActivity, TaskActivityItem } from "./types";

interface ScopedChange {
  readonly seq: number;
  readonly resource: string;
  readonly value: Readonly<Record<string, unknown>>;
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
  acknowledgements: ReadonlyMap<string, AckJournalRecord>,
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

  const pendingIds = new Set(outbox.filter((row) => row.status === "PENDING").map((row) => row.eventId));
  const estimatedStars = estimates.filter((row) => {
    if (!row.estimateKey.startsWith(`${childId}:`) || coveredGrants.has(row.estimateKey)) return false;
    if (pendingIds.has(row.eventId)) return true;
    const ack = acknowledgements.get(row.eventId);
    if (!ack?.settlementJson || ack.result === "REJECTED" || !streamEpoch) return false;
    const settlement: unknown = JSON.parse(ack.settlementJson);
    return isRecord(settlement) && settlement.streamEpoch === streamEpoch
      && typeof settlement.commitCursor === "string" && /^\d+$/.test(settlement.commitCursor)
      && BigInt(settlement.commitCursor) > BigInt(coveredThrough);
  }).length;

  return { confirmedStars, estimatedStars };
}

export async function readRewardActivity(
  tx: LocalTransaction, childId: number, streamEpoch?: string,
): Promise<RewardActivity> {
  const [outbox, estimates, journal, rows] = await Promise.all([
    tx.list("outbox"), tx.list("estimatedStar"), tx.list("ackJournal"), tx.list("pullChange"),
  ]);
  const acknowledgements = new Map(journal.map((row) => [row.eventId, row]));
  const changes = scopedChanges(rows, childId, streamEpoch);
  let streak: StreakSnapshot | null = null;
  for (const { seq, resource, value } of changes) {
    if (resource === `streak_summary:${childId}`) {
      streak = newestStreak(streak, parseStreakSnapshot(value, String(seq)));
    }
  }
  return { ...mergeStars(childId, streamEpoch, changes, outbox, estimates, acknowledgements), streak };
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
  const items: TaskActivityItem[] = progress
    .filter((row) => {
      const ack = acknowledgements.get(row.eventId);
      return row.progressKey.startsWith(prefix)
        && !(ack?.eventType === "QUESTION_ANSWERED" && ack.result === "REJECTED");
    })
    .map(({ stepId, targetId, eventType }) => ({ stepId, targetId, ...(eventType ? { eventType } : {}) }));
  const taskOutbox = outbox.filter((row) => row.context !== "FREE" && row.childId === childId
    && row.occurredAt && shanghaiLearningDay(row.occurredAt) === learningDay);
  const changes = scopedChanges(rows, childId, streamEpoch);
  const { confirmedStars, estimatedStars } = mergeStars(childId, streamEpoch, changes, outbox, estimates, acknowledgements);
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
