import { buildMediaRequestUrl } from "../media/media-assets";
import { listInstalledContentPacks } from "../media/content-pack-cache";
import { isRecord, UUID_PATTERN } from "../repositories/record-parse";
import type { LearningAction } from "../repositories/types";
import { ANIMALS_LESSON_V1, STEP_ROUTES } from "./animals-lesson";
import { readDeviceSession } from "./device-session";
import { createDefaultStorage } from "./prepared-task";
import { createUuidV4 } from "./uuid";

export const FREE_PRACTICE_ROUTE = `${STEP_ROUTES["step-game"]}?context=FREE`;
export const FREE_PRACTICE_LESSON = ANIMALS_LESSON_V1;

const lexemeIds = FREE_PRACTICE_LESSON.lexemes.map((item) => item.lexemeId);
const mediaKeys = FREE_PRACTICE_LESSON.lexemes.flatMap((item) => [item.imageKey, item.audioKey]);

export interface FreePracticeRound {
  readonly eventId: string;
  readonly matchedIds: readonly string[];
  readonly completedAt?: string;
}

export interface FreePracticeScope {
  readonly childId: number;
  readonly storageKey: string;
}

export function currentFreePracticeScope(): FreePracticeScope | null {
  const { binding, selectedChildId, streamEpoch } = readDeviceSession();
  if (!binding || selectedChildId === null || !streamEpoch) return null;
  return {
    childId: selectedChildId,
    storageKey: `guoyu.freePractice.v1:${binding.deviceId}:${streamEpoch}:${selectedChildId}`,
  };
}

export async function cachedFreePracticeMedia(
  storage: CacheStorage | undefined = globalThis.caches,
): Promise<ReadonlyMap<string, Response> | null> {
  if (!storage || typeof URL.createObjectURL !== "function") return null;
  const packs = await listInstalledContentPacks(storage);
  for (const pack of packs) {
    if (pack.manifest.lessonId !== FREE_PRACTICE_LESSON.lessonId
        || pack.manifest.lessonVersion !== FREE_PRACTICE_LESSON.version) continue;
    const paths = new Set(pack.manifest.assets.map((asset) => asset.path));
    if (!mediaKeys.every((key) => paths.has(key))) continue;
    const entries = await Promise.all(mediaKeys.map(async (key) => [
      key, await storage.match(buildMediaRequestUrl(key), { cacheName: pack.cacheName }),
    ] as const));
    const available = entries.filter((entry): entry is readonly [string, Response] => entry[1]?.ok === true);
    if (available.length === mediaKeys.length) return new Map(available);
  }
  return null;
}

export function newFreePracticeRound(): FreePracticeRound {
  return { eventId: createUuidV4(), matchedIds: [] };
}

export function readFreePracticeRound(scope: FreePracticeScope): FreePracticeRound | null {
  const raw = createDefaultStorage()?.getItem(scope.storageKey);
  const round: unknown = raw ? JSON.parse(raw) : null;
  if (!isRecord(round) || typeof round.eventId !== "string" || !UUID_PATTERN.test(round.eventId)
      || !Array.isArray(round.matchedIds)) return null;
  const savedIds = round.matchedIds;
  const matchedIds = lexemeIds.filter((id) => savedIds.includes(id));
  const completedAt = typeof round.completedAt === "string" && Number.isFinite(Date.parse(round.completedAt))
    ? round.completedAt : undefined;
  if (matchedIds.length === lexemeIds.length && !completedAt) return null;
  return { eventId: round.eventId, matchedIds, ...(completedAt ? { completedAt } : {}) };
}

export function writeFreePracticeRound(scope: FreePracticeScope, round: FreePracticeRound): void {
  if (currentFreePracticeScope()?.storageKey !== scope.storageKey) {
    throw new Error("当前学习对象已变更");
  }
  const storage = createDefaultStorage();
  if (!storage) throw new Error("设备无法保存复习进度");
  storage.setItem(scope.storageKey, JSON.stringify(round));
}

export function completeFreePracticeAction(scope: FreePracticeScope, round: FreePracticeRound): LearningAction {
  if (!round.completedAt || round.matchedIds.length !== lexemeIds.length
      || currentFreePracticeScope()?.storageKey !== scope.storageKey) {
    throw new Error("复习记录尚未完成或学习对象已变更");
  }
  return {
    childId: scope.childId,
    eventId: round.eventId,
    occurredAt: round.completedAt,
    eventType: "PRACTICE_FINISHED",
    stepId: "step-game",
    targetId: FREE_PRACTICE_LESSON.lessonId,
    context: "FREE",
  };
}
