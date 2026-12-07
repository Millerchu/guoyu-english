import { buildMediaRequestUrl } from "../media/media-assets";
import { listInstalledContentPacks } from "../media/content-pack-cache";
import { isRecord, UUID_PATTERN } from "../repositories/record-parse";
import type { LearningAction } from "../repositories/types";
import { ANIMALS_LESSON_V1, ANIMALS_LESSON_V2, STEP_ROUTES, type AnimalsLessonContent } from "./animals-lesson";
import { readDeviceSession } from "./device-session";
import { createDefaultStorage } from "./prepared-task";
import { createUuidV4 } from "./uuid";

export const FREE_PRACTICE_ROUTE = `${STEP_ROUTES["step-game"]}?context=FREE`;
export const FREE_PRACTICE_LESSON = ANIMALS_LESSON_V2;
const FREE_PRACTICE_CANDIDATE_LESSONS: readonly AnimalsLessonContent[] = [
  ANIMALS_LESSON_V2,
  ANIMALS_LESSON_V1,
];

const lexemeIds = FREE_PRACTICE_LESSON.lexemes.map((item) => item.lexemeId);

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

export interface CachedFreePracticeBundle {
  readonly lesson: AnimalsLessonContent;
  readonly media: ReadonlyMap<string, Response>;
}

export async function resolveCachedFreePractice(
  storage: CacheStorage | undefined = globalThis.caches,
): Promise<CachedFreePracticeBundle | null> {
  if (!storage || typeof URL.createObjectURL !== "function") return null;
  const packs = await listInstalledContentPacks(storage);
  for (const candidate of FREE_PRACTICE_CANDIDATE_LESSONS) {
    const mediaKeys = candidate.lexemes.flatMap((item) => [item.imageKey, item.audioKey]);
    for (const pack of packs) {
      if (pack.manifest.lessonId !== candidate.lessonId
          || pack.manifest.lessonVersion !== candidate.version) continue;
      const paths = new Set(pack.manifest.assets.map((asset) => asset.path));
      if (!mediaKeys.every((key) => paths.has(key))) continue;
      const entries = await Promise.all(mediaKeys.map(async (key) => [
        key, await storage.match(buildMediaRequestUrl(key), { cacheName: pack.cacheName }),
      ] as const));
      const available = entries.filter((entry): entry is readonly [string, Response] => entry[1]?.ok === true);
      if (available.length === mediaKeys.length) {
        return { lesson: candidate, media: new Map(available) };
      }
    }
  }
  return null;
}

export async function cachedFreePracticeMedia(
  storage: CacheStorage | undefined = globalThis.caches,
): Promise<ReadonlyMap<string, Response> | null> {
  return (await resolveCachedFreePractice(storage))?.media ?? null;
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
