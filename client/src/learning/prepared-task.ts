import type { LearningStepId } from "../repositories/types";

export const PREPARED_TASK_STORAGE_KEY = "guoyu.preparedTodayTask.v1";

export interface PreparedTodayTask {
  readonly taskId: string;
  readonly childId: number;
  readonly learningDay: string;
  readonly lessonId: string;
  readonly lessonVersion: number;
  readonly requiredStepIds: readonly LearningStepId[];
  readonly completionRuleVersion?: number;
}

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const VALID_STEPS: readonly LearningStepId[] = [
  "step-listen",
  "step-speak",
  "step-recognize",
  "step-read",
  "step-game",
];

function isValidStepId(value: unknown): value is LearningStepId {
  return typeof value === "string" && VALID_STEPS.some((step) => step === value);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parsePreparedTodayTask(raw: unknown): PreparedTodayTask | null {
  if (!isPlainRecord(raw)) {
    return null;
  }
  const { taskId, childId, learningDay, lessonId, lessonVersion, requiredStepIds } = raw;
  if (typeof taskId !== "string" || taskId.trim().length === 0 || taskId.length > 120) {
    return null;
  }
  if (typeof childId !== "number" || !Number.isSafeInteger(childId) || childId < 1) {
    return null;
  }
  if (typeof learningDay !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(learningDay)) {
    return null;
  }
  if (typeof lessonId !== "string" || lessonId.trim().length === 0 || lessonId.length > 80) {
    return null;
  }
  if (typeof lessonVersion !== "number" || !Number.isSafeInteger(lessonVersion) || lessonVersion < 1) {
    return null;
  }
  if (!Array.isArray(requiredStepIds) || requiredStepIds.length === 0) {
    return null;
  }
  const steps: LearningStepId[] = [];
  for (const item of requiredStepIds) {
    if (!isValidStepId(item)) {
      return null;
    }
    if (!steps.includes(item)) {
      steps.push(item);
    }
  }
  const ruleVersion = isPlainRecord(raw.snapshot) ? raw.snapshot.completionRuleVersion : raw.completionRuleVersion;
  const completionRuleVersion = typeof ruleVersion === "number" && Number.isSafeInteger(ruleVersion) && ruleVersion > 0
    ? ruleVersion : undefined;
  return {
    taskId,
    childId,
    learningDay,
    lessonId,
    lessonVersion,
    requiredStepIds: steps,
    ...(completionRuleVersion !== undefined ? { completionRuleVersion } : {}),
  };
}

interface UniStorageLike {
  readonly getStorageSync?: (key: string) => unknown;
  readonly setStorageSync?: (key: string, data: unknown) => void;
  readonly removeStorageSync?: (key: string) => void;
}

function readGlobalUniStorage(): UniStorageLike | null {
  const holder = globalThis as { readonly uni?: UniStorageLike };
  if (holder.uni && typeof holder.uni.getStorageSync === "function") {
    return holder.uni;
  }
  return null;
}

export function createDefaultStorage(): KeyValueStorage | null {
  // #ifdef APP-PLUS
  if (typeof plus !== "undefined" && plus.storage) {
    return {
      getItem: (key) => plus.storage.getItem(key),
      setItem: (key, value) => {
        plus.storage.setItem(key, value);
        if (plus.storage.getItem(key) !== value) throw new Error("Android 本地设置保存失败");
      },
      removeItem: (key) => plus.storage.removeItem(key),
    };
  }
  // #endif
  // #ifndef APP-PLUS
  if (typeof globalThis.localStorage !== "undefined") {
    return {
      getItem: (key) => globalThis.localStorage.getItem(key),
      setItem: (key, value) => {
        globalThis.localStorage.setItem(key, value);
      },
      removeItem: (key) => {
        globalThis.localStorage.removeItem(key);
      },
    };
  }
  const uniStorage = readGlobalUniStorage();
  if (uniStorage && uniStorage.getStorageSync && uniStorage.setStorageSync && uniStorage.removeStorageSync) {
    const getSync = uniStorage.getStorageSync.bind(uniStorage);
    const setSync = uniStorage.setStorageSync.bind(uniStorage);
    const removeSync = uniStorage.removeStorageSync.bind(uniStorage);
    return {
      getItem: (key) => {
        const value = getSync(key);
        return typeof value === "string" && value.length > 0 ? value : null;
      },
      setItem: (key, value) => {
        setSync(key, value);
      },
      removeItem: (key) => {
        removeSync(key);
      },
    };
  }
  // #endif
  return null;
}

export function readPreparedTodayTask(storage: KeyValueStorage | null = createDefaultStorage()): PreparedTodayTask | null {
  if (!storage) {
    return null;
  }
  try {
    const serialized = storage.getItem(PREPARED_TASK_STORAGE_KEY);
    if (!serialized) {
      return null;
    }
    const parsed = JSON.parse(serialized) as unknown;
    return parsePreparedTodayTask(parsed);
  } catch {
    return null;
  }
}

export function writePreparedTodayTask(
  task: PreparedTodayTask,
  storage: KeyValueStorage | null = createDefaultStorage(),
): void {
  const validated = parsePreparedTodayTask(task);
  if (!validated) {
    throw new Error("今日任务上下文无效，无法写入");
  }
  if (!storage) {
    throw new Error("当前环境不支持本地任务存储");
  }
  storage.setItem(PREPARED_TASK_STORAGE_KEY, JSON.stringify(validated));
}

export function clearPreparedTodayTask(storage: KeyValueStorage | null = createDefaultStorage()): void {
  if (!storage) {
    return;
  }
  storage.removeItem(PREPARED_TASK_STORAGE_KEY);
}
