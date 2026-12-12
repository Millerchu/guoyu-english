import { createAndroidSqliteExecutor, type PlusSqliteBridge } from "./android-sqlite";
import { StorageUnavailableError } from "./errors";
import { openIndexedDbDatabase } from "./indexeddb-database";
import { createLearningRepository } from "./learning-repository";
import type { LocalDatabase } from "./local-database";
import { openSqliteDatabase } from "./sqlite-database";
import type { ConnectedLearningRepository, EventSettlement, LearningAction, LessonSnapshot, OutboxAckResult, OutboxEntry, SyncChange } from "./types";

export interface PlatformHost {
  readonly target?: "android" | "h5";
  readonly indexedDB?: IDBFactory;
  readonly plus?: {
    readonly sqlite?: PlusSqliteBridge;
  };
}

export type PlatformKind = "android-sqlite" | "indexeddb";

/**
 * 同时存在 plus.sqlite 和 IndexedDB 时使用 SQLite。
 * 不能在 Android 上悄悄退回 IndexedDB。
 */
export function detectPlatformKind(host: PlatformHost): PlatformKind {
  if (host.target !== "h5" && isPlusSqlite(host.plus?.sqlite)) {
    return "android-sqlite";
  }
  if (host.target !== "android" && host.indexedDB) {
    return "indexeddb";
  }
  throw new StorageUnavailableError();
}

export function readGlobalPlatformHost(): PlatformHost {
  // #ifdef APP-PLUS
  const sqlite = typeof plus === "undefined" ? undefined : plus.sqlite;
  return { target: "android", plus: isPlusSqlite(sqlite) ? { sqlite } : undefined };
  // #endif
  // #ifndef APP-PLUS
  return { target: "h5", indexedDB: globalThis.indexedDB };
  // #endif
}

export async function openPlatformDatabase(host: PlatformHost = readGlobalPlatformHost()): Promise<LocalDatabase> {
  const kind = detectPlatformKind(host);
  if (kind === "android-sqlite") {
    const sqlite = host.plus?.sqlite;
    if (!isPlusSqlite(sqlite)) {
      throw new StorageUnavailableError();
    }
    return openSqliteDatabase(createAndroidSqliteExecutor(sqlite));
  }
  if (!host.indexedDB) {
    throw new StorageUnavailableError();
  }
  return openIndexedDbDatabase({ factory: host.indexedDB });
}

export function createPlatformLearningRepository(host?: PlatformHost): ConnectedLearningRepository {
  return createLazyRepository(() => openPlatformDatabase(host));
}

export const learningRepository = createPlatformLearningRepository();

function createLazyRepository(open: () => Promise<LocalDatabase>): ConnectedLearningRepository {
  let pending: Promise<ConnectedLearningRepository> | null = null;
  const ready = (): Promise<ConnectedLearningRepository> => {
    if (!pending) {
      pending = open()
        .then((db) => createLearningRepository(db))
        .catch((error: unknown) => {
          pending = null;
          throw error;
        });
    }
    return pending;
  };
  return {
    saveLearningAction(action: LearningAction): Promise<void> {
      return ready().then((repository) => repository.saveLearningAction(action));
    },
    listOutbox(limit: number, childIds?: readonly number[]): Promise<readonly OutboxEntry[]> {
      return ready().then((repository) => repository.listOutbox(limit, childIds));
    },
    countPendingOutbox: () => ready().then((repository) => repository.countPendingOutbox()),
    ackOutbox(eventId: string, result: OutboxAckResult, settlement?: EventSettlement, rejectionCode?: string, streamEpoch?: string): Promise<void> {
      return ready().then((repository) => repository.ackOutbox(eventId, result, settlement, rejectionCode, streamEpoch));
    },
    savePullPage(changes: readonly SyncChange[], nextCursor: string, scope?: string): Promise<void> {
      return ready().then((repository) => repository.savePullPage(changes, nextCursor, scope));
    },
    getLesson(lessonId: string, version: number): Promise<LessonSnapshot> {
      return ready().then((repository) => repository.getLesson(lessonId, version));
    },
    readTaskActivity(childId, learningDay, streamEpoch) {
      return ready().then((repository) => repository.readTaskActivity(childId, learningDay, streamEpoch));
    },
    readRewards: (...args) => ready().then((repository) => repository.readRewards(...args)),
    holdBeforeRecovery: (nextEpoch) => ready().then((repository) => repository.holdBeforeRecovery(nextEpoch)),
    listReplayEntries: (...args) => ready().then((repository) => repository.listReplayEntries(...args)),
    resolveReplay: (...args) => ready().then((repository) => repository.resolveReplay(...args)),
    readBookProgress: (...args) => ready().then((repository) => repository.readBookProgress(...args)),
    readPullCursor(scope) {
      return ready().then((repository) => repository.readPullCursor(scope));
    },
  };
}

function isPlusSqlite(value: unknown): value is PlusSqliteBridge {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as {
    openDatabase?: unknown;
    executeSql?: unknown;
    selectSql?: unknown;
    transaction?: unknown;
    closeDatabase?: unknown;
  };
  return (
    typeof candidate.openDatabase === "function" &&
    typeof candidate.executeSql === "function" &&
    typeof candidate.selectSql === "function" &&
    typeof candidate.transaction === "function" &&
    typeof candidate.closeDatabase === "function"
  );
}
