import { shanghaiLearningDay } from "../learning/uuid";
import type { LocalTransaction } from "./local-database";
import { isLearningStepId, isMicrophoneSkipReason, isRecord } from "./record-parse";
import type { TaskActivity, TaskActivityItem } from "./types";

export function pullScope(streamEpoch: string, childId: string | number): string {
  return `s11:${streamEpoch}:${childId}`;
}

export async function readTaskActivity(
  tx: LocalTransaction,
  childId: number,
  learningDay: string,
  streamEpoch?: string,
): Promise<TaskActivity> {
  const prefix = `${childId}:${learningDay}:`;
  const [progress, outbox, estimates, journal, changes] = await Promise.all([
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
  const pendingIds = new Set(outbox.filter((row) => row.status === "PENDING").map((row) => row.eventId));
  const coveredGrants = new Set<string>();
  const scope = streamEpoch ? pullScope(streamEpoch, childId) : null;
  let coveredThrough = 0;
  let confirmedStars = 0;
  let stickerGranted = false;

  if (scope) {
    for (const row of changes) {
      const stored: unknown = JSON.parse(row.json);
      if (!isRecord(stored) || stored.scope !== scope || !isRecord(stored.change)) continue;
      const { resource, operation, value } = stored.change;
      if (typeof resource !== "string" || operation !== "UPSERT" || !isRecord(value)) continue;

      if (resource === `reward_summary:${childId}` && value.streamEpoch === streamEpoch
          && typeof value.settlementCursor === "number" && Number.isSafeInteger(value.settlementCursor)
          && value.settlementCursor > coveredThrough && typeof value.confirmedStars === "number"
          && Number.isSafeInteger(value.confirmedStars) && value.confirmedStars >= 0
          && Array.isArray(value.grants)) {
        coveredThrough = value.settlementCursor;
        confirmedStars = value.confirmedStars;
        for (const grant of value.grants) {
          if (isRecord(grant) && typeof grant.grantKey === "string") coveredGrants.add(grant.grantKey);
        }
      } else if (resource === `daily_checkin:${childId}:${learningDay}` && value.sticker === "CHECKIN_STICKER") {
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
  }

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

  return {
    items,
    pendingOutboxCount: taskOutbox.filter((row) => row.status === "PENDING").length,
    rejectedOutboxCount: taskOutbox.filter((row) => row.status === "REJECTED").length,
    confirmedStars,
    estimatedStars,
    stickerGranted,
  };
}
