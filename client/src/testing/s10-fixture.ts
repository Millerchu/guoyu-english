import { ANIMALS_LESSON_V1, listAnimalsMediaKeys } from "../learning/animals-lesson";
import {
  clearPreparedTodayTask,
  writePreparedTodayTask,
  type KeyValueStorage,
  type PreparedTodayTask,
} from "../learning/prepared-task";
import { shanghaiLearningDay } from "../learning/uuid";
import { prepareMediaAssets, type PrepareMediaResult } from "../media/media-assets";

import type { LearningStepId } from "../repositories/types";

export interface S10FixtureOptions {
  readonly childId?: number;
  readonly taskId?: string;
  readonly learningDay?: string;
  readonly requiredStepIds?: readonly LearningStepId[];
  readonly now?: Date;
  readonly storage?: KeyValueStorage | null;
}

/**
 * S10 测试入口专用初始化工具。
 * 生产首页不调用本模块，避免在生产入口写死儿童身份或构造权威任务。
 */
export function buildPreparedAnimalsTask(options: S10FixtureOptions = {}): PreparedTodayTask {
  const learningDay = options.learningDay ?? shanghaiLearningDay(options.now ?? new Date());
  const childId = options.childId ?? 101;
  return {
    taskId: options.taskId ?? `test-task-${childId}-${learningDay}`,
    childId,
    learningDay,
    lessonId: ANIMALS_LESSON_V1.lessonId,
    lessonVersion: ANIMALS_LESSON_V1.version,
    requiredStepIds: [...(options.requiredStepIds ?? ANIMALS_LESSON_V1.defaultRequiredStepIds)],
  };
}

export async function prepareS10OfflineFixture(
  options: S10FixtureOptions = {},
): Promise<{ readonly task: PreparedTodayTask; readonly media: PrepareMediaResult }> {
  const task = buildPreparedAnimalsTask(options);
  writePreparedTodayTask(task, options.storage);
  const media = await prepareMediaAssets(listAnimalsMediaKeys());
  return { task, media };
}

export function clearS10Fixture(storage?: KeyValueStorage | null): void {
  clearPreparedTodayTask(storage);
}
