import { createApiRequest, type SyncHttpTransportOptions } from "./sync-transport";
import { SyncRejectedError } from "./errors";
import { createDefaultStorage } from "../learning/prepared-task";
import { isRecord } from "../repositories/record-parse";

export const STREAK_MILESTONES = [3, 7, 14, 30] as const;
type StreakMilestone = typeof STREAK_MILESTONES[number];

export interface StreakAward {
  readonly milestone: StreakMilestone;
  readonly awardedDay: string;
}

export interface StreakSummary {
  readonly consecutiveDays: number;
  readonly asOfLearningDay: string;
  readonly latestCompletedDay: string | null;
  readonly awards: readonly StreakAward[];
}

export interface StreakSnapshot extends StreakSummary {
  readonly projectionCursor: string;
}

function isDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value);
}

export function parseStreakSnapshot(value: unknown, cursor: unknown): StreakSnapshot | null {
  if (!isRecord(value) || typeof cursor !== "string" || !/^\d{1,19}$/.test(cursor)) return null;
  const { consecutiveDays, asOfLearningDay, latestCompletedDay } = value;
  if (typeof consecutiveDays !== "number" || !Number.isSafeInteger(consecutiveDays) || consecutiveDays < 0
      || !isDay(asOfLearningDay) || (latestCompletedDay !== null && !isDay(latestCompletedDay))
      || !Array.isArray(value.awards)) return null;
  const awards: StreakAward[] = [];
  for (const row of value.awards) {
    if (!isRecord(row) || !isDay(row.awardedDay)) return null;
    const milestone = STREAK_MILESTONES.find((days) => days === row.milestone);
    if (!milestone || awards.some((award) => award.milestone === milestone)) return null;
    awards.push({ milestone, awardedDay: row.awardedDay });
  }
  return { projectionCursor: cursor, consecutiveDays, asOfLearningDay, latestCompletedDay, awards };
}

export function newestStreak(left: StreakSnapshot | null, right: StreakSnapshot | null): StreakSnapshot | null {
  if (!left) return right;
  if (!right) return left;
  const leftCursor = BigInt(left.projectionCursor);
  const rightCursor = BigInt(right.projectionCursor);
  if (leftCursor !== rightCursor) return leftCursor > rightCursor ? left : right;
  return left.asOfLearningDay > right.asOfLearningDay ? left : right;
}

export async function fetchStreakSnapshot(
  childId: number, streamEpoch: string, options: SyncHttpTransportOptions,
): Promise<StreakSnapshot> {
  const data = await createApiRequest(options)("GET", `/api/v1/rewards/summary?childId=${childId}`);
  if (!isRecord(data) || data.childId !== childId || data.streamEpoch !== streamEpoch) {
    throw new SyncRejectedError("BAD_RESPONSE");
  }
  const snapshot = parseStreakSnapshot(data, data.projectionCursor);
  if (!snapshot) throw new SyncRejectedError("BAD_RESPONSE");
  return snapshot;
}

function storageKey(childId: number, streamEpoch: string): string {
  return `guoyu.rewards.streak.v1:${streamEpoch}:${childId}`;
}

export function readCachedStreak(childId: number, streamEpoch: string): StreakSnapshot | null {
  try {
    const raw = createDefaultStorage()?.getItem(storageKey(childId, streamEpoch));
    const stored: unknown = raw ? JSON.parse(raw) : null;
    return isRecord(stored) ? parseStreakSnapshot(stored, stored.projectionCursor) : null;
  } catch {
    return null;
  }
}

export function cacheStreak(childId: number, streamEpoch: string, snapshot: StreakSnapshot): void {
  try {
    const current = readCachedStreak(childId, streamEpoch);
    if (newestStreak(current, snapshot) === snapshot) {
      createDefaultStorage()?.setItem(storageKey(childId, streamEpoch), JSON.stringify(snapshot));
    }
  } catch {
    // Pull 已独立落盘；本次可继续显示从服务端直接读取的进度。
  }
}
