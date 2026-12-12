import "fake-indexeddb/auto";

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";
import { DatabaseSync } from "node:sqlite";

import {
  DeviceRevokedError,
  NetworkError,
  RetryAfterError,
  SyncRejectedError,
} from "../src/api/errors.ts";
import { fetchStreakSnapshot, newestStreak, parseStreakSnapshot } from "../src/api/rewards.ts";
import { retryAfterDelayMs } from "../src/api/sync-transport.ts";
import { encodeSyncPushRequest } from "../src/api/sync-json.ts";
import { createSyncHttpTransport } from "../src/api/sync-transport.ts";
import { ANIMALS_LESSON_V1 } from "../src/learning/animals-lesson.ts";
import { createLearningFlowController } from "../src/learning/learning-flow.ts";
import type { FetchLike, FetchResponse, SyncTransport } from "../src/api/sync-transport.ts";
import type { SyncPushRequest } from "../src/api/sync-types.ts";
import {
  ANDROID_SQLITE_DATABASE_NAME,
  ANDROID_SQLITE_DATABASE_PATH,
  ANDROID_SQLITE_DEVICE_VERIFIED,
  createAndroidSqliteExecutor,
} from "../src/repositories/android-sqlite.ts";
import type { PlusSqliteBridge } from "../src/repositories/android-sqlite.ts";
import {
  EventIdReusedError,
  LearningActionNotSavedError,
  LessonNotFoundError,
  PullPageNotSavedError,
  StorageReadError,
  StorageUnavailableError,
} from "../src/repositories/errors.ts";
import { openIndexedDbDatabase } from "../src/repositories/indexeddb-database.ts";
import { createLearningRepository } from "../src/repositories/learning-repository.ts";
import type { LocalDatabase, WriteFaultInjection } from "../src/repositories/local-database.ts";
import { detectPlatformKind } from "../src/repositories/platform.ts";
import { feedbackForSaveFailure } from "../src/repositories/save-feedback.ts";
import { bindSql } from "../src/repositories/sql-executor.ts";
import { openSqliteDatabase } from "../src/repositories/sqlite-database.ts";
import { pullScope } from "../src/repositories/task-activity.ts";
import type { ConnectedLearningRepository, LearningAction, LearningRepository, SyncChange } from "../src/repositories/types.ts";
import { backoffDelayMs } from "../src/sync/backoff.ts";
import { SyncBusyError, SyncRetryError } from "../src/sync/errors.ts";
import { splitSyncPushRequests, syncPushRequestBytes, toPushEvent } from "../src/sync/push-batch.ts";
import { createSyncRunner } from "../src/sync/sync-runner.ts";
import { createNodeSqliteExecutor } from "./node-sqlite-executor.mts";

const actionContext = { childId: 1, occurredAt: "2026-10-31T02:00:00.000Z" };
function fixtureId(index: number): string {
  return "00000000-0000-4000-8000-" + String(index).padStart(12, "0");
}

const fixedNow = (): Date => new Date("2026-10-31T00:00:00.000Z");

async function rejected(work: () => Promise<unknown>): Promise<unknown> {
  try {
    await work();
  } catch (error) {
    return error;
  }
  throw new Error("应当拒绝");
}

interface Session {
  readonly db: LocalDatabase & WriteFaultInjection;
  readonly repository: ConnectedLearningRepository;
  close(): Promise<void>;
  reopen(): Promise<Session>;
}

function track(initial: Session): Session {
  let current = initial;
  const tracked: Session = {
    get db() {
      return current.db;
    },
    get repository() {
      return current.repository;
    },
    async reopen() {
      current = await current.reopen();
      return tracked;
    },
    close: () => current.close(),
  };
  return tracked;
}

function repositoryFor(db: LocalDatabase, now: () => Date = fixedNow): ConnectedLearningRepository {
  return createLearningRepository(db, { now });
}

async function openIndexed(name: string): Promise<Session> {
  const db = await openIndexedDbDatabase({ databaseName: name });
  return {
    db,
    repository: repositoryFor(db),
    close: () => db.close(),
    reopen: async () => {
      await db.close();
      return openIndexed(name);
    },
  };
}

async function openNode(path: string): Promise<Session> {
  const db = await openSqliteDatabase(createNodeSqliteExecutor(path));
  return {
    db,
    repository: repositoryFor(db),
    close: () => db.close(),
    reopen: async () => {
      await db.close();
      return openNode(path);
    },
  };
}

async function openAndroid(path: string): Promise<Session> {
  const native = new DatabaseSync(path);
  const fake = createFakePlus(native);
  const db = await openSqliteDatabase(createAndroidSqliteExecutor(fake.bridge));
  return {
    db,
    repository: repositoryFor(db),
    close: () => db.close(),
    reopen: async () => {
      await db.close();
      return openAndroid(path);
    },
  };
}

async function withKind(kind: "indexeddb" | "sqlite" | "android", work: (session: Session) => Promise<void>): Promise<void> {
  if (kind === "indexeddb") {
    const name = `guoyu-s09-${randomUUID()}`;
    const session = track(await openIndexed(name));
    try {
      await work(session);
    } finally {
      await session.close();
      await deleteIndexedDb(name);
    }
    return;
  }
  const dir = await mkdtemp(join(tmpdir(), "guoyu-s09-"));
  try {
    const session = track(await (kind === "sqlite" ? openNode(join(dir, "app.db")) : openAndroid(join(dir, "app.db"))));
    try {
      await work(session);
    } finally {
      await session.close();
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function deleteIndexedDb(name: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => {
      resolve();
    };
    request.onerror = () => {
      reject(request.error ?? new Error("deleteDatabase failed"));
    };
    request.onblocked = () => {
      resolve();
    };
  });
}

const speak = {
  ...actionContext, eventId: fixtureId(1),
  stepId: "step-speak" as const,
  targetId: "sent-i-see-a-cat",
};

for (const kind of ["indexeddb", "sqlite", "android"] as const) {
  describe(kind, () => {
    test("事务失败不留半条 outbox，重试不换 eventId", async () => {
      await withKind(kind, async (session) => {
        session.db.armWriteFault(3);
        const error = await rejected(() => session.repository.saveLearningAction(speak));
        assert.ok(error instanceof LearningActionNotSavedError);
        assert.equal(error.saved, false);
        const feedback = feedbackForSaveFailure(error);
        assert.equal(feedback.saved, false);
        assert.equal(feedback.message.includes("已保存"), false);
        assert.equal(error.message.includes("已保存"), false);
        assert.deepEqual(await session.repository.listOutbox(10), []);
        assert.equal((await session.db.transaction("readonly", (tx) => tx.list("progress"))).length, 0);
        assert.equal((await session.db.transaction("readonly", (tx) => tx.list("estimatedStar"))).length, 0);

        await session.repository.saveLearningAction(speak);
        await session.repository.saveLearningAction(speak);
        const listed = await session.repository.listOutbox(10);
        assert.equal(listed.length, 1);
        assert.equal(listed[0]?.eventId, fixtureId(1));
        assert.equal(listed[0]?.eventType, "STEP_FINISHED");
        assert.equal(listed[0]?.targetId, "sent-i-see-a-cat");
        const stars = await session.db.transaction("readonly", (tx) => tx.list("estimatedStar"));
        assert.equal(stars.length, 1);
        assert.equal(stars[0]?.eventId, fixtureId(1));
        assert.equal(stars[0]?.state, "PENDING");
      });
    });

    test("旧队列保留且不挡新动作，儿童与上海学习日分别计进度和预估星", async () => {
      await withKind(kind, async (session) => {
        await session.db.transaction("readwrite", tx => tx.put("outbox", {
          eventId: "legacy", seq: 1, eventType: "STEP_FINISHED", stepId: "step-listen",
          targetId: null, status: "PENDING", createdAt: fixedNow().toISOString(),
        }));
        for (const [childId, occurredAt] of [[1, "2026-10-31T15:59:59Z"], [1, "2026-10-31T16:00:00Z"],
          [2, "2026-10-31T16:00:00Z"]] as const) {
          await session.repository.saveLearningAction({ ...speak, eventId: randomUUID(), childId, occurredAt });
        }
        await session.reopen();
        const pending = await session.repository.listOutbox(1);
        assert.equal(pending[0]?.childId, 1);
        assert.equal(pending[0]?.occurredAt, "2026-10-31T15:59:59.000Z");
        await session.db.transaction("readonly", async tx => {
          assert.equal((await tx.list("outbox")).length, 4);
          assert.equal((await tx.list("progress")).length, 3);
          assert.equal((await tx.list("estimatedStar")).length, 3);
        });
      });
    });

    test("Pull 写到一半不推进游标", async () => {
      await withKind(kind, async (session) => {
        await session.repository.savePullPage([{}], "cursor-1");
        session.db.armWriteFault(2);
        const error = await rejected(() => session.repository.savePullPage([{}, {}], "cursor-2"));
        assert.ok(error instanceof PullPageNotSavedError);
        assert.equal(error.saved, false);
        const cursor = await session.db.transaction("readonly", (tx) => tx.get("pullCursor", "local"));
        assert.equal(cursor?.nextCursor, "cursor-1");
        const changes = await session.db.transaction("readonly", (tx) => tx.list("pullChange"));
        assert.equal(changes.length, 1);
        assert.equal(changes[0]?.json, "{}");

        await session.repository.savePullPage([{}], "cursor-2");
        const advanced = await session.db.transaction("readonly", (tx) => tx.get("pullCursor", "local"));
        assert.equal(advanced?.nextCursor, "cursor-2");
        assert.equal((await session.db.transaction("readonly", (tx) => tx.list("pullChange"))).length, 2);
      });
    });

    test("重新打开后仍是原来的 eventId", async () => {
      await withKind(kind, async (session) => {
        await session.repository.saveLearningAction({
          ...actionContext, eventId: fixtureId(2),
          stepId: "step-listen",
          targetId: "lexeme-cat",
        });
        await session.reopen();
        const listed = await session.repository.listOutbox(5);
        assert.equal(listed.length, 1);
        assert.equal(listed[0]?.eventId, fixtureId(2));
        const lesson = await session.repository.getLesson("animals-001", 1);
        assert.equal(lesson.lessonId, "animals-001");
        assert.equal(lesson.version, 1);
        assert.deepEqual(
          lesson.steps.map((step) => step.stepId),
          ["step-listen", "step-speak", "step-recognize", "step-read"],
        );
      });
    });

    test("课程小游戏 GAME_FINISHED 与 context=COURSE 落盘并在重开后保留", async () => {
      await withKind(kind, async (session) => {
        await assert.rejects(
          () => session.repository.saveLearningAction({
            ...actionContext,
            eventId: fixtureId(31),
            stepId: "step-game",
            targetId: "animals-001",
          }),
          (error: unknown) => error instanceof Error && error.message.includes("没有保存") && !error.message.includes("已保存"),
        );
        await assert.rejects(
          () => session.repository.saveLearningAction({
            ...actionContext,
            eventId: fixtureId(32),
            eventType: "STEP_FINISHED",
            stepId: "step-read",
          }),
          (error: unknown) => error instanceof Error && error.message.includes("没有保存") && !error.message.includes("已保存"),
        );
        await session.repository.saveLearningAction({
          ...actionContext,
          eventId: fixtureId(33),
          eventType: "GAME_FINISHED",
          stepId: "step-game",
          targetId: "animals-001",
          context: "COURSE",
        });
        await session.reopen();
        const listed = await session.repository.listOutbox(5);
        assert.equal(listed.length, 1);
        assert.equal(listed[0]?.eventId, fixtureId(33));
        assert.equal(listed[0]?.eventType, "GAME_FINISHED");
        assert.equal(listed[0]?.stepId, "step-game");
        assert.equal(listed[0]?.targetId, "animals-001");
        assert.equal(listed[0]?.context, "COURSE");
      });
    });

    test("认一认先错后对保留首答与序号，FREE 复习只写出站记录", async () => {
      await withKind(kind, async (session) => {
        const first: LearningAction = {
          ...actionContext,
          eventId: fixtureId(41),
          eventType: "QUESTION_ANSWERED",
          stepId: "step-recognize",
          targetId: "q-cat",
          context: "COURSE",
          selection: {
            taskId: "task-1-20261031", questionId: "q-cat", questionVersion: 1, lexemeId: "lexeme-cat",
            selectedOptionIds: ["opt-dog"], sessionId: fixtureId(40), correct: false,
          },
        };
        await session.repository.saveLearningAction(first);
        const [wrong] = await session.repository.listOutbox(5);
        assert.equal(wrong?.payload?.attemptNo, 1);
        assert.deepEqual(wrong?.payload?.selectedOptionIds, ["opt-dog"]);
        assert.ok(wrong?.payload && !("correct" in wrong.payload));
        assert.equal((await session.repository.readTaskActivity(1, "2026-10-31")).items.length, 0);
        await session.repository.ackOutbox(first.eventId, "ACCEPTED");
        await session.reopen();

        const retry: LearningAction = {
          ...first, eventId: fixtureId(42),
          selection: { ...first.selection!, selectedOptionIds: ["opt-cat"], sessionId: fixtureId(43), correct: true },
        };
        await session.repository.saveLearningAction(retry);
        await session.repository.saveLearningAction(retry);
        const before = await session.repository.readTaskActivity(1, "2026-10-31");
        assert.deepEqual(before.items.map((item) => item.targetId), ["q-cat"]);
        await session.repository.saveLearningAction({
          ...actionContext, eventId: fixtureId(44), eventType: "PRACTICE_FINISHED",
          stepId: "step-game", targetId: "animals-001", context: "FREE",
        });
        await session.reopen();
        const batch = splitSyncPushRequests(await session.repository.listOutbox(5), "epoch-1")[0]!;
        const [answer, practice] = JSON.parse(encodeSyncPushRequest(batch)).events;
        assert.equal(answer.payload.attemptGroupId, first.eventId);
        assert.equal(answer.payload.attemptNo, 2);
        assert.equal(answer.payload.deviceActionSeq, 2);
        assert.deepEqual(answer.payload.selectedOptionIds, ["opt-cat"]);
        assert.equal(practice.context, "FREE");
        assert.equal(practice.eventType, "PRACTICE_FINISHED");
        assert.deepEqual(await session.repository.readTaskActivity(1, "2026-10-31"), before);
      });
    });

    test("绘本事实跨重启持久化，恢复时隔离旧事件和已读进度", async () => {
      await withKind(kind, async (session) => {
        const eventId = fixtureId(54);
        const read = {
          ...actionContext, eventId, eventType: "BOOK_PAGE_READ", stepId: "step-book", context: "FREE", targetId: "line-06",
          bookRead: {
            bookId: "little-cat-finds-home", bookVersion: 1, pageId: "page-06", itemId: "line-06", playbackId: eventId,
            playbackResult: "ended", startedAt: "2026-10-31T01:59:52.000Z", sessionId: fixtureId(55),
          },
        } as const;
        await session.repository.saveLearningAction(read);
        await session.reopen();
        const [pending] = await session.repository.listOutbox(10);
        assert.deepEqual(toPushEvent(pending), read);
        const scope = [read.childId, "epoch-a", read.bookRead.bookId, 1] as const;
        assert.deepEqual((await session.repository.readBookProgress(...scope)).items, ["line-06"]);
        assert.equal((await session.repository.readBookProgress(...scope)).completed, false);
        await session.repository.holdBeforeRecovery("epoch-b");
        await session.reopen();
        assert.deepEqual(await session.repository.listOutbox(10), []);
        assert.deepEqual((await session.repository.readBookProgress(...scope)).items, []);
        const [candidate] = await session.repository.listReplayEntries([read.childId], "epoch-b");
        assert.deepEqual(candidate.event, pending);
        const newId = fixtureId(56);
        await session.repository.saveLearningAction({ ...actionContext, eventId: newId, stepId: "step-listen" });
        await session.repository.holdBeforeRecovery("epoch-b");
        assert.deepEqual((await session.repository.listOutbox(10)).map((event) => event.eventId), [newId]);
        await session.repository.resolveReplay(eventId, "epoch-b", "test-receipt");
        assert.deepEqual(await session.repository.listReplayEntries([read.childId], "epoch-b"), []);
        assert.deepEqual((await session.repository.readBookProgress(read.childId, "epoch-b", scope[2], 1)).items,
          ["line-06"]);
      });
    });

    test("跳过录音的进度和原因随 outbox 一起写入，确认后仍可补录", async () => {
      await withKind(kind, async (session) => {
        const skip = {
          ...speak,
          eventId: fixtureId(34),
          eventType: "STEP_SKIPPED",
          reason: "MIC_PERMISSION_DENIED",
        } as const;
        session.db.armWriteFault(2);
        await assert.rejects(() => session.repository.saveLearningAction(skip), LearningActionNotSavedError);
        const day = "2026-10-31";
        assert.deepEqual((await session.repository.readTaskActivity(skip.childId, day)).items, []);
        assert.deepEqual(await session.repository.listOutbox(10), []);

        await session.repository.saveLearningAction(skip);
        await session.reopen();
        const pending = await session.repository.listOutbox(10);
        assert.deepEqual(pending, [skip]);
        const [batch] = splitSyncPushRequests(pending, "epoch-13");
        assert.deepEqual(JSON.parse(encodeSyncPushRequest(batch)).events, [skip]);
        assert.equal((await session.repository.readTaskActivity(skip.childId, day)).estimatedStars, 0);

        await session.repository.ackOutbox(skip.eventId, "ACCEPTED");
        await session.reopen();
        const activity = await session.repository.readTaskActivity(skip.childId, day);
        assert.deepEqual(activity.items, [{ stepId: skip.stepId, targetId: skip.targetId, eventType: "STEP_SKIPPED" }]);
        assert.equal(activity.pendingOutboxCount, 0);
        await assert.rejects(() => session.repository.saveLearningAction({ ...skip, reason: "MIC_UNAVAILABLE" }),
          EventIdReusedError);

        await session.repository.saveLearningAction(speak);
        const supplemented = await session.repository.readTaskActivity(skip.childId, day);
        assert.deepEqual(supplemented.items, [{ stepId: speak.stepId, targetId: speak.targetId }]);
        assert.equal(supplemented.estimatedStars, 1);
      });
    });

    test("被拒绝的游戏、跟读补录和读一句可重做，其他确认记录仍计入进度", async () => {
      await withKind(kind, async (session) => {
        const day = "2026-10-31";
        const epoch = "epoch-review";
        const sentence = ANIMALS_LESSON_V1.sentences[0]!.sentenceId;
        const task = {
          taskId: "task-1-20261031", childId: 1, learningDay: day, lessonId: "animals-001", lessonVersion: 1,
          requiredStepIds: ["step-speak", "step-read", "step-game"], streamEpoch: epoch,
        } as const;
        let lastId = 200;
        const flow = () => createLearningFlowController({
          repository: session.repository, now: fixedNow, getTask: () => task, createEventId: () => fixtureId(++lastId),
        });
        const first = flow();
        await first.recordSpeakSkipped(sentence, "MIC_UNAVAILABLE");
        await session.repository.ackOutbox(fixtureId(201), "ACCEPTED");
        for (const outcome of [
          await first.recordCourseGameCompleted(), await first.recordItemCompleted("step-speak", sentence),
          await first.recordItemCompleted("step-read", sentence),
        ]) assert.equal(outcome.saved, true);
        for (const id of [202, 203, 204]) {
          await session.repository.ackOutbox(fixtureId(id), "REJECTED", undefined, "TIME_REVIEW_REQUIRED", epoch);
        }
        await session.reopen();
        const reopened = flow();
        const rejected = await reopened.loadProgress();
        assert.equal(rejected?.gameCompleted, false);
        assert.deepEqual(rejected?.speakSkippedIds, [sentence]);
        assert.deepEqual(rejected?.readCompletedIds, []);
        assert.equal(rejected?.estimatedStars, 0);
        assert.equal(rejected?.rejectedOutboxCount, 3);

        assert.equal((await reopened.recordCourseGameCompleted()).saved, true);
        assert.equal((await reopened.recordItemCompleted("step-speak", sentence)).saved, true);
        assert.equal((await reopened.recordItemCompleted("step-read", sentence)).saved, true);
        const pending = await session.repository.listOutbox(10);
        assert.deepEqual(pending.map((row) => row.eventId), [205, 206, 207].map(fixtureId));
        assert.equal((await reopened.loadProgress())?.estimatedStars, 3);
        await session.repository.ackOutbox(fixtureId(205), "ACCEPTED",
          { streamEpoch: epoch, commitCursor: "1", grantOutcomes: [] });
        const duplicate = fixtureId(208);
        await session.repository.saveLearningAction({ ...pending[0]!, eventId: duplicate });
        await session.repository.ackOutbox(duplicate, "REJECTED", undefined, "INVALID_ARGUMENT");
        assert.equal((await reopened.loadProgress())?.gameCompleted, true);
        await session.repository.savePullPage([{
          seq: 1, operation: "UPSERT", resource: "reward_summary:1",
          value: { streamEpoch: epoch, settlementCursor: 1, confirmedStars: 1,
            grants: [{ grantKey: `1:${day}:COURSE_GAME_STAR:animals-001` }] },
        }], "1", pullScope(epoch, 1));
        const confirmed = await reopened.loadProgress();
        assert.equal(confirmed?.confirmedStars, 1);
        assert.equal(confirmed?.estimatedStars, 2);
        assert.equal(confirmed?.gameCompleted, true);
      });
    });

    test("认一认只补明确未入账的序号，保留待定和乱序入账作答的原载荷", async () => {
      await withKind(kind, async (session) => {
        const epoch = "epoch-review";
        const day = "2026-10-31";
        const first = {
          ...actionContext, eventId: fixtureId(221), streamEpoch: epoch, eventType: "QUESTION_ANSWERED",
          stepId: "step-recognize", targetId: "q-cat", context: "COURSE",
          selection: { taskId: "task-1-20261031", questionId: "q-cat", questionVersion: 1, lexemeId: "lexeme-cat",
            selectedOptionIds: ["opt-dog"], sessionId: fixtureId(220), correct: false },
        } as const;
        const correct = { ...first, eventId: fixtureId(222),
          selection: { ...first.selection, selectedOptionIds: ["opt-cat"], correct: true } } as const;
        await session.repository.saveLearningAction(first);
        await session.repository.saveLearningAction(correct);
        const [pendingFirst, later] = await session.repository.listOutbox(5);
        assert.equal(later?.payload?.attemptNo, 2);
        await session.repository.ackOutbox(correct.eventId, "ACCEPTED",
          { streamEpoch: epoch, commitCursor: "0", grantOutcomes: [] });
        await session.reopen();
        await session.repository.saveLearningAction(first);
        assert.deepEqual(await session.repository.listOutbox(5), [pendingFirst]);
        await session.repository.ackOutbox(first.eventId, "REJECTED", undefined, "TIME_REVIEW_REQUIRED", epoch);
        assert.deepEqual((await session.repository.readTaskActivity(1, day, epoch)).items, []);
        const replacement = { ...first, eventId: fixtureId(223) };
        await session.repository.saveLearningAction(replacement);
        const [filled] = await session.repository.listOutbox(5);
        assert.equal(filled?.payload?.attemptNo, 1);
        assert.equal(filled?.payload?.attemptGroupId, later?.payload?.attemptGroupId);
        assert.equal(filled?.payload?.deviceActionSeq, 3);
        assert.deepEqual((await session.repository.readTaskActivity(1, day, epoch)).items,
          [{ stepId: "step-recognize", targetId: "q-cat" }]);
        await session.repository.ackOutbox(replacement.eventId, "REJECTED", undefined, "ATTEMPT_CONFLICT", epoch);
        await session.repository.saveLearningAction({ ...correct, eventId: fixtureId(224) });
        assert.equal((await session.repository.listOutbox(5))[0]?.payload?.attemptNo, 3);
        assert.deepEqual((await session.repository.readTaskActivity(1, day, epoch)).items, []);

        const onlyRejected = { ...first, childId: 2, eventId: fixtureId(225) };
        await session.repository.saveLearningAction(onlyRejected);
        await session.repository.ackOutbox(onlyRejected.eventId, "REJECTED", undefined, "TIME_REVIEW_REQUIRED", epoch);
        await session.repository.saveLearningAction({ ...correct, childId: 2, eventId: fixtureId(226) });
        const [restart] = await session.repository.listOutbox(5, [2]);
        assert.equal(restart?.payload?.attemptNo, 1);
        assert.equal(restart?.payload?.attemptId, fixtureId(226));
      });
    });
  });
}

test("相同 eventId 不改载荷，听和认不预估星星，说、读、玩按规则预估且确认不删预估", async () => {
  const db = await openSqliteDatabase(createNodeSqliteExecutor());
  try {
    let ticks = 0;
    const repository = createLearningRepository(db, {
      now: () => new Date(Date.UTC(2026, 9, 31, 0, 0, ticks++)),
    });
    await repository.saveLearningAction({ ...actionContext, eventId: fixtureId(3), stepId: "step-listen" });
    await repository.saveLearningAction({ ...actionContext, eventId: fixtureId(13), stepId: "step-recognize" });
    await assert.rejects(
      () => repository.saveLearningAction({ ...actionContext, eventId: fixtureId(3), stepId: "step-recognize" }),
      EventIdReusedError,
    );
    const listed = await repository.listOutbox(10);
    assert.equal(listed.length, 2);
    assert.equal(listed[0]?.eventId, fixtureId(3));
    assert.equal(listed[0]?.stepId, "step-listen");
    const createdAt = (await db.transaction("readonly", (tx) => tx.list("outbox")))[0]?.createdAt;
    await repository.saveLearningAction({ ...actionContext, eventId: fixtureId(3), stepId: "step-listen" });
    const afterRetry = await db.transaction("readonly", (tx) => tx.list("outbox"));
    assert.equal(afterRetry.length, 2);
    assert.equal(afterRetry[0]?.createdAt, createdAt);
    assert.equal(afterRetry[0]?.eventId, fixtureId(3));

    await repository.saveLearningAction({ ...actionContext, eventId: fixtureId(4), stepId: "step-speak", targetId: "sent-i-see-a-cat" });
    await repository.saveLearningAction({ ...actionContext, eventId: fixtureId(5), stepId: "step-speak", targetId: "sent-i-see-a-cat" });
    await repository.saveLearningAction({ ...actionContext, eventId: fixtureId(6), stepId: "step-read", targetId: "sent-i-see-a-dog" });
    await repository.saveLearningAction({ ...actionContext, eventId: fixtureId(16), stepId: "step-read", targetId: "sent-i-see-a-dog" });
    await repository.saveLearningAction({
      ...actionContext,
      eventId: fixtureId(17),
      eventType: "GAME_FINISHED",
      stepId: "step-game",
      targetId: "animals-001",
      context: "COURSE",
    });
    await repository.saveLearningAction({
      ...actionContext,
      eventId: fixtureId(18),
      eventType: "GAME_FINISHED",
      stepId: "step-game",
      targetId: "animals-001",
      context: "COURSE",
    });
    const stars = await db.transaction("readonly", (tx) => tx.list("estimatedStar"));
    assert.equal(stars.length, 3);
    assert.equal(stars.find((item) => item.rule === "SPEAK_STAR")?.eventId, fixtureId(4));
    assert.equal(stars.find((item) => item.rule === "READ_STAR")?.eventId, fixtureId(6));
    assert.equal(stars.find((item) => item.rule === "COURSE_GAME_STAR")?.eventId, fixtureId(17));

    await assert.rejects(
      () => repository.saveLearningAction({ ...actionContext, eventId: fixtureId(7), stepId: "step-speak" }),
      (error: unknown) => error instanceof Error && error.message.includes("没有保存") && !error.message.includes("已保存"),
    );
    assert.equal((await repository.listOutbox(10)).some((entry) => entry.eventId === fixtureId(7)), false);

    await repository.ackOutbox(fixtureId(4), "ACCEPTED");
    const pending = (await repository.listOutbox(10)).map((entry) => entry.eventId);
    assert.deepEqual(pending.includes(fixtureId(4)), false);
    assert.equal(pending.includes(fixtureId(5)), true);
    assert.equal((await db.transaction("readonly", (tx) => tx.list("estimatedStar"))).length, 3);
    await repository.ackOutbox(fixtureId(4), "DUPLICATE");
    const journal = await db.transaction("readonly", (tx) => tx.get("ackJournal", fixtureId(4)));
    assert.equal(journal?.eventId, fixtureId(4));
    assert.equal(journal?.result, "ACCEPTED");

    db.armWriteFault(2);
    await assert.rejects(() => repository.ackOutbox(fixtureId(5), "REJECTED"));
    assert.equal((await repository.listOutbox(10)).some((entry) => entry.eventId === fixtureId(5)), true);
    assert.equal(await db.transaction("readonly", (tx) => tx.get("ackJournal", fixtureId(5))), undefined);

    await repository.ackOutbox(fixtureId(5), "REJECTED");
    assert.equal((await repository.listOutbox(10)).some((entry) => entry.eventId === fixtureId(5)), false);
    const rejected = await db.transaction("readonly", (tx) => tx.get("outbox", fixtureId(5)));
    assert.equal(rejected?.eventId, fixtureId(5));
    assert.equal(rejected?.status, "REJECTED");

    await assert.rejects(() => repository.getLesson("animals-001", 3), LessonNotFoundError);
    await assert.rejects(
      () => repository.savePullPage([1 as unknown as SyncChange], "cursor-9"),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.equal(error.message.includes("已保存"), false);
        return true;
      },
    );
    assert.equal(await db.transaction("readonly", (tx) => tx.get("pullCursor", "local")), undefined);
  } finally {
    await db.close();
  }
});

test("关闭数据库后不能把队列读成空列表", async () => {
  const db = await openSqliteDatabase(createNodeSqliteExecutor());
  const repository = repositoryFor(db);
  await repository.saveLearningAction({ ...actionContext, eventId: fixtureId(3), stepId: "step-listen" });
  await db.close();
  await assert.rejects(() => repository.listOutbox(10), StorageReadError);
  await assert.rejects(() => repository.countPendingOutbox(), StorageReadError);
});

test("家长待同步计数区分零条和超过批量读取上限的队列", async () => {
  await withKind("indexeddb", async (session) => {
    const repository = session.repository;
    assert.equal(await repository.countPendingOutbox(), 0);
    for (let index = 1; index <= 201; index += 1) {
      await repository.saveLearningAction({ ...actionContext, eventId: fixtureId(index), stepId: "step-listen" });
      if (index >= 200) assert.equal(await repository.countPendingOutbox(), index);
    }
    await repository.ackOutbox(fixtureId(201), "REJECTED", undefined, "INVALID_ARGUMENT");
    assert.equal(await repository.countPendingOutbox(), 200);
    await repository.holdBeforeRecovery("epoch-next");
    assert.equal(await repository.countPendingOutbox(), 0);
  });
});

test("Push 失败和部分 ACK 都复用原来的 eventId", async () => {
  const db = await openSqliteDatabase(createNodeSqliteExecutor());
  try {
    const repository = repositoryFor(db);
    await repository.saveLearningAction({ ...actionContext, eventId: fixtureId(8), stepId: "step-listen", targetId: "lexeme-cat" });
    await repository.saveLearningAction({ ...actionContext, eventId: fixtureId(9), stepId: "step-listen", targetId: "lexeme-dog" });
    const seen: string[][] = [];
    let calls = 0;
    const transport: SyncTransport = {
      async push(request: SyncPushRequest) {
        calls += 1;
        seen.push(request.events.map((event) => event.eventId));
        assert.equal(request.schemaVersion, 2);
        if (calls === 1) {
          throw new NetworkError();
        }
        const first = request.events[0];
        if (!first) {
          throw new Error("empty batch");
        }
        if (calls === 2) {
          return { results: [{ eventId: first.eventId, status: "ACCEPTED" }] };
        }
        return {
          results: request.events.map((event) => ({ eventId: event.eventId, status: "ACCEPTED" as const })),
        };
      },
      async pull() {
        throw new Error("pull 不应被调用");
      },
    };
    const runner = createSyncRunner(repository, transport, { random: () => 0 });
    const retry = await rejected(() => runner.push("epoch-1"));
    assert.ok(retry instanceof SyncRetryError);
    assert.equal(retry.delayMs, 5000);
    assert.equal(retry.message.includes("已保存"), false);
    assert.deepEqual(
      (await repository.listOutbox(10)).map((entry) => entry.eventId),
      [fixtureId(8), fixtureId(9)],
    );
    await runner.push("epoch-1");
    assert.deepEqual(seen, [[fixtureId(8), fixtureId(9)], [fixtureId(8), fixtureId(9)], [fixtureId(9)]]);
    assert.deepEqual(await repository.listOutbox(10), []);
    const stars = await db.transaction("readonly", (tx) => tx.list("estimatedStar"));
    assert.equal(stars.length, 0);
  } finally {
    await db.close();
  }
});

test("EVENT_ID_REUSED、设备撤销和限流都不新编 eventId", async () => {
  const db = await openSqliteDatabase(createNodeSqliteExecutor());
  try {
    const repository = repositoryFor(db);
    await repository.saveLearningAction({ ...actionContext, eventId: fixtureId(2), stepId: "step-speak", targetId: "sent-i-see-a-dog" });
    const runner = createSyncRunner(
      repository,
      {
        async push(request) {
          return {
            results: request.events.map((event) => ({
              eventId: event.eventId,
              status: "ACCEPTED" as const,
              code: "EVENT_ID_REUSED" as const,
            })),
          };
        },
        async pull() {
          throw new Error("unused");
        },
      },
      { random: () => 0 },
    );
    await runner.push("epoch-1");
    assert.deepEqual(await repository.listOutbox(10), []);
    const kept = await db.transaction("readonly", (tx) => tx.get("outbox", fixtureId(2)));
    assert.equal(kept?.eventId, fixtureId(2));
    assert.equal(kept?.status, "REJECTED");
    assert.equal((await db.transaction("readonly", (tx) => tx.list("estimatedStar"))).length, 1);

    await repository.saveLearningAction({ ...actionContext, eventId: fixtureId(10), stepId: "step-listen" });
    const revoked = createSyncRunner(repository, {
      async push() {
        throw new DeviceRevokedError();
      },
      async pull() {
        throw new Error("unused");
      },
    });
    await assert.rejects(() => revoked.push("epoch-1"), DeviceRevokedError);
    assert.equal((await repository.listOutbox(10)).some((entry) => entry.eventId === fixtureId(10)), true);

    const limited = createSyncRunner(
      repository,
      {
        async push() {
          throw new RetryAfterError(12_000);
        },
        async pull() {
          throw new Error("unused");
        },
      },
      { random: () => 0 },
    );
    const retry = await rejected(() => limited.push("epoch-1"));
    assert.ok(retry instanceof SyncRetryError);
    assert.equal(retry.delayMs, 12_000);
    assert.equal((await repository.listOutbox(10)).some((entry) => entry.eventId === fixtureId(10)), true);
  } finally {
    await db.close();
  }
});

test("Pull 第二页失败时停在上一页游标", async () => {
  const db = await openSqliteDatabase(createNodeSqliteExecutor());
  try {
    const repository = repositoryFor(db);
    let calls = 0;
    const runner = createSyncRunner(repository, {
      async push() {
        throw new Error("unused");
      },
      async pull() {
        calls += 1;
        if (calls === 1) {
          return {
            changes: [{ seq: 1 } as unknown as SyncChange],
            nextCursor: "1",
            hasMore: true,
          };
        }
        throw new NetworkError();
      },
    });
    await assert.rejects(
      () => runner.pull({ childId: "child-1", streamEpoch: "epoch-1", cursor: "", limit: 100 }),
      SyncRetryError,
    );
    const cursor = await db.transaction("readonly", (tx) => tx.get("pullCursor", pullScope("epoch-1", "child-1")));
    assert.equal(cursor?.nextCursor, "1");
    const stored = await db.transaction("readonly", (tx) => tx.list("pullChange"));
    assert.equal(stored.length, 1);
    assert.equal(stored[0]?.json.includes("seq"), true);
  } finally {
    await db.close();
  }
});

test("学习进度在 ACK 后保留，Pull 按儿童和代次确认星星与贴纸", async () => {
  const db = await openSqliteDatabase(createNodeSqliteExecutor());
  try {
    const repository = repositoryFor(db);
    const { childId } = actionContext;
    const day = "2026-10-31";
    const epoch = "epoch-1";
    const scope = pullScope(epoch, childId);
    const grantKey = `${childId}:${day}:SPEAK_STAR:sentence-cat`;
    const action = { ...actionContext, eventId: fixtureId(101), stepId: "step-speak", targetId: "sentence-cat" } as const;
    await repository.saveLearningAction(action);
    await repository.saveLearningAction({ ...action, childId: 2, eventId: fixtureId(102) });
    assert.deepEqual((await repository.listOutbox(100, [childId])).map((item) => item.eventId), [action.eventId]);
    assert.equal((await repository.readTaskActivity(childId, day, epoch)).estimatedStars, 1);
    await repository.ackOutbox(action.eventId, "ACCEPTED", {
      streamEpoch: epoch, commitCursor: "2", grantOutcomes: [{ grantKey, delta: 1, status: "CONFIRMED" }],
    });
    await repository.ackOutbox(action.eventId, "DUPLICATE");
    const acknowledged = await repository.readTaskActivity(childId, day, epoch);
    assert.equal(acknowledged.pendingOutboxCount, 0);
    assert.deepEqual(acknowledged.items, [{ stepId: "step-speak", targetId: "sentence-cat" }]);
    assert.equal(acknowledged.estimatedStars, 1);

    await repository.savePullPage([
      { seq: 1, operation: "UPSERT", resource: `star_ledger:${grantKey}`, value: { grantKey, delta: 1 } },
    ], "1", scope);
    assert.equal((await repository.readTaskActivity(childId, day, epoch)).estimatedStars, 1);
    const page = [
      { seq: 2, operation: "UPSERT", resource: "reward_summary:1",
        value: { streamEpoch: epoch, settlementCursor: 2, confirmedStars: 1, grants: [{ grantKey, delta: 1 }] } },
      { seq: 3, operation: "UPSERT", resource: `daily_step_progress:1:${day}:step-listen`,
        value: { stepId: "step-listen", learningDay: day, completed: true } },
      { seq: 4, operation: "UPSERT", resource: `daily_checkin:1:${day}`,
        value: { learningDay: day, sticker: "CHECKIN_STICKER" } },
    ];
    await repository.savePullPage(page, "4", scope);
    await repository.savePullPage(page, "4", scope);
    const confirmed = await repository.readTaskActivity(childId, day, epoch);
    assert.equal(confirmed.confirmedStars, 1);
    assert.equal(confirmed.estimatedStars, 0);
    assert.equal(confirmed.stickerGranted, true);
    assert.ok(confirmed.items.some((item) => item.stepId === "step-listen" && item.targetId === null));
    assert.equal((await repository.readTaskActivity(childId, day, "old-epoch")).stickerGranted, false);
    assert.equal((await repository.readTaskActivity(2, day, epoch)).confirmedStars, 0);
    assert.equal(await repository.readPullCursor(scope), "4");

    await repository.ackOutbox(fixtureId(102), "REJECTED", undefined, "EVENT_TOO_OLD");
    const rejectedActivity = await repository.readTaskActivity(2, day, epoch);
    assert.equal(rejectedActivity.estimatedStars, 0);
    assert.equal(rejectedActivity.rejectedOutboxCount, 1);
    const journal = await db.transaction("readonly", (tx) => tx.get("ackJournal", fixtureId(102)));
    assert.equal(JSON.parse(journal!.settlementJson!).rejectionCode, "EVENT_TOO_OLD");
  } finally {
    await db.close();
  }
});

test("奖励页离线读取历史累计星，ACK 与重放 Pull 不重复计数，徽章投影按儿童和代次隔离", async () => {
  const db = await openSqliteDatabase(createNodeSqliteExecutor());
  try {
    const repository = repositoryFor(db);
    const { childId } = actionContext;
    const epoch = "epoch-s25";
    const day = "2026-10-31";
    const scope = pullScope(epoch, childId);
    const grantKey = `${childId}:${day}:SPEAK_STAR:sentence-cat`;
    const action = { ...actionContext, eventId: fixtureId(251), stepId: "step-speak", targetId: "sentence-cat" } as const;
    await repository.saveLearningAction(action);
    await repository.ackOutbox(action.eventId, "ACCEPTED", {
      streamEpoch: epoch, commitCursor: "2", grantOutcomes: [{ grantKey, delta: 1, status: "CONFIRMED" }],
    });
    assert.deepEqual(await repository.readRewards(childId, epoch),
      { confirmedStars: 0, estimatedStars: 1, streak: null });

    const streak = {
      consecutiveDays: 3, asOfLearningDay: day, latestCompletedDay: day, awards: [{ milestone: 3, awardedDay: day }],
    };
    const page: SyncChange[] = [
      { seq: 2, operation: "UPSERT", resource: `reward_summary:${childId}`,
        value: { streamEpoch: epoch, settlementCursor: 2, confirmedStars: 1, grants: [{ grantKey, delta: 1 }] } },
      { seq: 3, operation: "UPSERT", resource: `streak_summary:${childId}`, value: streak },
    ];
    await repository.savePullPage(page, "3", scope);
    await repository.savePullPage(page, "3", scope);
    const reward = await repository.readRewards(childId, epoch);
    const nextDay = await repository.readTaskActivity(childId, "2026-11-01", epoch);
    assert.deepEqual(reward, { confirmedStars: 1, estimatedStars: 0, streak: { ...streak, projectionCursor: "3" } });
    assert.equal(nextDay.confirmedStars, reward.confirmedStars);
    assert.equal(nextDay.estimatedStars, reward.estimatedStars);
    assert.equal(nextDay.items.length, 0);
    assert.deepEqual(await repository.readRewards(childId, "old-epoch"),
      { confirmedStars: 0, estimatedStars: 0, streak: null });
    assert.deepEqual(await repository.readRewards(2, epoch),
      { confirmedStars: 0, estimatedStars: 0, streak: null });
  } finally {
    await db.close();
  }
});

test("同一水位的新学习日可更新连续值，保留已有徽章且 GET 不注入额外星数", async () => {
  const latestCompletedDay = "2026-12-01";
  const awards = [{ milestone: 3, awardedDay: latestCompletedDay }];
  const pulled = parseStreakSnapshot({
    consecutiveDays: 3, asOfLearningDay: latestCompletedDay, latestCompletedDay, awards,
  }, "10");
  const data = {
    childId: 7, streamEpoch: "epoch-s25", projectionCursor: "10", confirmedStars: 99,
    consecutiveDays: 0, asOfLearningDay: "2026-12-03", latestCompletedDay, awards,
  };
  const fetchSummary = async (url: string, request: { method: string }): Promise<FetchResponse> => {
    assert.equal(url, "/api/v1/rewards/summary?childId=7");
    assert.equal(request.method, "GET");
    return new Response(JSON.stringify({
      requestId: "test-request", code: "OK", message: "ok", serverTime: "2026-12-03T01:00:00Z", data,
    }));
  };
  const current = await fetchStreakSnapshot(7, "epoch-s25", { fetchImpl: fetchSummary });
  assert.ok(pulled);
  assert.deepEqual(current.awards, pulled.awards);
  assert.equal(newestStreak(pulled, current)?.consecutiveDays, 0);
  assert.equal(newestStreak(current, pulled)?.asOfLearningDay, "2026-12-03");
  assert.equal("confirmedStars" in current, false);
  assert.equal(parseStreakSnapshot({ ...data, awards: [...awards, ...awards] }, "10"), null);
  await assert.rejects(fetchStreakSnapshot(7, "old-epoch", { fetchImpl: fetchSummary }),
    (error) => error instanceof SyncRejectedError && error.reason === "BAD_RESPONSE");
});

test("同步忙时第二次调用不会重发", async () => {
  const db = await openSqliteDatabase(createNodeSqliteExecutor());
  try {
    const repository = repositoryFor(db);
    await repository.saveLearningAction({ ...actionContext, eventId: fixtureId(3), stepId: "step-listen" });
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const runner = createSyncRunner(repository, {
      async push() {
        await gate;
        return { results: [{ eventId: fixtureId(3), status: "ACCEPTED" }] };
      },
      async pull() {
        throw new Error("unused");
      },
    });
    const first = runner.push("epoch-1");
    await assert.rejects(() => runner.push("epoch-1"), SyncBusyError);
    release?.();
    await first;
    assert.deepEqual(await repository.listOutbox(10), []);
  } finally {
    await db.close();
  }
});

test("HTTP Push 带 schemaVersion 和 eventId，错误信息不含令牌", async () => {
  const token = "device-token-test";
  const requests: { url: string; init: { method: string; headers: Readonly<Record<string, string>>; body?: string } }[] = [];
  const fetchImpl: FetchLike = async (url, init) => {
    requests.push({ url, init });
    if (requests.length === 1) {
      return jsonResponse(200, {
        streamEpoch: "epoch-1",
        results: [{ eventId: fixtureId(3), status: "ACCEPTED", streamEpoch: "epoch-1", commitCursor: "1", grantOutcomes: [] }],
      });
    }
    throw new Error("network down");
  };
  const transport = createSyncHttpTransport({
    baseUrl: "http://127.0.0.1:9",
    deviceToken: token,
    fetchImpl,
  });
  const pushed = await transport.push({
    schemaVersion: 2,
    streamEpoch: "epoch-1",
    events: [{ ...actionContext, eventId: fixtureId(3), eventType: "STEP_FINISHED", stepId: "step-listen" }],
  });
  assert.equal(pushed.results[0]?.eventId, fixtureId(3));
  assert.equal(requests[0]?.url, "http://127.0.0.1:9/api/v1/sync/push");
  assert.equal(requests[0]?.init.method, "POST");
  assert.equal(requests[0]?.init.headers.Authorization, `Bearer ${token}`);
  assert.equal(requests[0]?.init.body?.includes('"schemaVersion":2'), true);
  assert.equal(JSON.parse(requests[0]!.init.body!).events[0].eventId, fixtureId(3));
  const failure = await rejected(() =>
    transport.push({
      schemaVersion: 2,
      streamEpoch: "epoch-1",
      events: [{ ...actionContext, eventId: fixtureId(3), eventType: "STEP_FINISHED", stepId: "step-listen" }],
    }),
  );
  assert.ok(failure instanceof NetworkError);
  assert.equal(String(failure).includes(token), false);

  const denied = createSyncHttpTransport({
    baseUrl: "http://127.0.0.1:9",
    deviceToken: token,
    fetchImpl: async () => jsonResponse(401, {}, "DEVICE_REVOKED"),
  });
  await assert.rejects(() => denied.pull({ childId: "child-1", streamEpoch: "epoch-1", cursor: "", limit: 100 }), DeviceRevokedError);

  const limited = createSyncHttpTransport({
    baseUrl: "http://127.0.0.1:9",
    fetchImpl: async () => jsonResponse(429, {}, "OK", { "retry-after": "12" }),
  });
  const limitedError = await rejected(() =>
    limited.pull({ childId: "child-1", streamEpoch: "epoch-1", cursor: "0", limit: 100 }),
  );
  assert.ok(limitedError instanceof RetryAfterError);
  assert.equal(limitedError.delayMs, 12_000);

  const rejectedTransport = createSyncHttpTransport({
    baseUrl: "http://127.0.0.1:9",
    fetchImpl: async () => jsonResponse(400, {}, "INVALID_ARGUMENT"),
  });
  const rejectedError = await rejected(() =>
    rejectedTransport.pull({ childId: "child-1", streamEpoch: "epoch-1", cursor: "0", limit: 100 }),
  );
  assert.ok(rejectedError instanceof SyncRejectedError);
  assert.equal(rejectedError.reason, "INVALID_ARGUMENT");
  assert.equal(rejectedError.message.includes(token), false);
});

test("拆批保持 eventId，退避不超过 5 分钟", () => {
  const entries = [0, 1, 2, 3, 4].map((index) => ({
    ...actionContext,
    eventId: fixtureId(index),
    eventType: "STEP_FINISHED" as const,
    stepId: "step-listen" as const,
  }));
  const batches = splitSyncPushRequests(entries, "epoch-1", { maxEvents: 2 });
  assert.deepEqual(
    batches.map((batch) => batch.events.map((event) => event.eventId)),
    [[fixtureId(0), fixtureId(1)], [fixtureId(2), fixtureId(3)], [fixtureId(4)]],
  );
  assert.equal(batches[0]?.schemaVersion, 2);
  const one = splitSyncPushRequests([entries[0]!], "epoch-1");
  const first = one[0];
  assert.ok(first);
  const width = syncPushRequestBytes(first);
  const byByte = splitSyncPushRequests(entries, "epoch-1", { maxBytes: width });
  assert.deepEqual(
    byByte.map((batch) => batch.events.map((event) => event.eventId)),
    entries.map(entry => [entry.eventId]),
  );
  assert.throws(() => splitSyncPushRequests(entries, "epoch-1", { maxBytes: 8 }));
  assert.equal(backoffDelayMs(0, 0), 5_000);
  assert.equal(backoffDelayMs(1, 0), 15_000);
  assert.equal(backoffDelayMs(2, 0), 45_000);
  assert.equal(backoffDelayMs(3, 0), 300_000);
  assert.equal(backoffDelayMs(9, 0), 300_000);
  const jittered = backoffDelayMs(0, 0.5);
  assert.ok(jittered < 5_000 && jittered >= 4_000);
  assert.equal(retryAfterDelayMs("12"), 12_000);
  assert.equal(retryAfterDelayMs("soon"), null);
  assert.equal(bindSql("VALUES (?, ?)", ["o'brien", null]), "VALUES ('o''brien', NULL)");

  const gamePush = toPushEvent({
    ...actionContext,
    eventId: fixtureId(99),
    eventType: "GAME_FINISHED",
    stepId: "step-game",
    targetId: "animals-001",
    context: "COURSE",
  });
  const encodedGame = JSON.parse(encodeSyncPushRequest({
    schemaVersion: 2,
    streamEpoch: "epoch-1",
    events: [gamePush],
  })) as { events: { eventType: string; context?: string; stepId: string; targetId?: string }[] };
  assert.equal(encodedGame.events[0]?.eventType, "GAME_FINISHED");
  assert.equal(encodedGame.events[0]?.context, "COURSE");
  assert.equal(encodedGame.events[0]?.stepId, "step-game");
  assert.equal(encodedGame.events[0]?.targetId, "animals-001");
});

test("readTaskActivity 正确识别 READ_STAR 与 COURSE_GAME_STAR 的 Pull 投影", async () => {
  const db = await openSqliteDatabase(createNodeSqliteExecutor());
  try {
    const repository = repositoryFor(db);
    const { childId } = actionContext;
    const day = "2026-10-31";
    const epoch = "epoch-1";
    const scope = pullScope(epoch, childId);
    const readGrant = `${childId}:${day}:READ_STAR:sent-i-see-a-cat`;
    const gameGrant = `${childId}:${day}:COURSE_GAME_STAR:animals-001`;
    await repository.saveLearningAction({
      ...actionContext,
      eventId: fixtureId(201),
      stepId: "step-read",
      targetId: "sent-i-see-a-cat",
    });
    await repository.saveLearningAction({
      ...actionContext,
      eventId: fixtureId(202),
      eventType: "GAME_FINISHED",
      stepId: "step-game",
      targetId: "animals-001",
      context: "COURSE",
    });
    assert.equal((await repository.readTaskActivity(childId, day, epoch)).estimatedStars, 2);

    await repository.savePullPage([
      { seq: 1, operation: "UPSERT", resource: `star_ledger:${readGrant}`, value: { grantKey: readGrant, delta: 1 } },
      { seq: 2, operation: "UPSERT", resource: `star_ledger:${gameGrant}`, value: { grantKey: gameGrant, delta: 1 } },
      { seq: 3, operation: "UPSERT", resource: `daily_step_progress:${childId}:${day}:step-game`,
        value: { stepId: "step-game", learningDay: day, completed: true } },
      { seq: 4, operation: "UPSERT", resource: `reward_summary:${childId}`,
        value: {
          streamEpoch: epoch,
          settlementCursor: 4,
          confirmedStars: 2,
          grants: [{ grantKey: readGrant, delta: 1 }, { grantKey: gameGrant, delta: 1 }],
        } },
    ], "4", scope);

    const activity = await repository.readTaskActivity(childId, day, epoch);
    assert.equal(activity.confirmedStars, 2);
    assert.equal(activity.estimatedStars, 0);
    assert.ok(activity.items.some((item) => item.stepId === "step-read" && item.targetId === "sent-i-see-a-cat"));
    assert.ok(activity.items.some((item) => item.stepId === "step-game" && item.targetId === "animals-001"));
  } finally {
    await db.close();
  }
});

test("有 plus.sqlite 时不退回 IndexedDB，且标明没有真机验证", async () => {
  assert.equal(ANDROID_SQLITE_DEVICE_VERIFIED, false);
  const bridge = fakeBridge();
  assert.equal(detectPlatformKind({ plus: { sqlite: bridge }, indexedDB: indexedDB }), "android-sqlite");
  assert.equal(detectPlatformKind({ indexedDB }), "indexeddb");
  const missing = detectPlatformKindSafe({});
  assert.ok(missing instanceof StorageUnavailableError);
  assert.equal(missing.saved, false);

  const dir = await mkdtemp(join(tmpdir(), "guoyu-s09-"));
  try {
    const native = new DatabaseSync(join(dir, "app.db"));
    const fake = createFakePlus(native);
    const db = await openSqliteDatabase(createAndroidSqliteExecutor(fake.bridge));
    assert.deepEqual(fake.opened, [{ name: ANDROID_SQLITE_DATABASE_NAME, path: ANDROID_SQLITE_DATABASE_PATH }]);
    await db.close();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

function detectPlatformKindSafe(host: Parameters<typeof detectPlatformKind>[0]): StorageUnavailableError | string {
  try {
    return detectPlatformKind(host);
  } catch (error) {
    if (error instanceof StorageUnavailableError) {
      return error;
    }
    throw error;
  }
}

function jsonResponse(
  status: number,
  data: unknown,
  code = "OK",
  headers: Readonly<Record<string, string>> = {},
): FetchResponse {
  const body = JSON.stringify({
    requestId: "req-1",
    code,
    message: code,
    data,
    serverTime: "2026-10-31T00:00:00.000Z",
  });
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get(name: string) {
        return headers[name.toLowerCase()] ?? null;
      },
    },
    text: () => Promise.resolve(body),
  };
}

function fakeBridge(): PlusSqliteBridge {
  return {
    openDatabase: (options) => {
      options.success();
    },
    executeSql: (options) => {
      options.success();
    },
    selectSql: (options) => {
      options.success([]);
    },
    transaction: (options) => {
      options.success();
    },
    closeDatabase: (options) => {
      options.success();
    },
  };
}

function createFakePlus(db: DatabaseSync): { bridge: PlusSqliteBridge; opened: { name: string; path: string }[] } {
  const opened: { name: string; path: string }[] = [];
  const bridge: PlusSqliteBridge = {
    openDatabase(options) {
      opened.push({ name: options.name, path: options.path });
      options.success();
    },
    executeSql(options) {
      try {
        db.exec(options.sql);
        options.success();
      } catch (error) {
        options.fail({ message: error instanceof Error ? error.message : "execute failed" });
      }
    },
    selectSql(options) {
      try {
        options.success(db.prepare(options.sql).all() as readonly unknown[]);
      } catch (error) {
        options.fail({ message: error instanceof Error ? error.message : "select failed" });
      }
    },
    transaction(options) {
      try {
        if (options.operation === "begin") {
          db.exec("BEGIN");
        } else if (options.operation === "commit") {
          db.exec("COMMIT");
        } else {
          db.exec("ROLLBACK");
        }
        options.success();
      } catch (error) {
        options.fail({ message: error instanceof Error ? error.message : "transaction failed" });
      }
    },
    closeDatabase(options) {
      try {
        db.close();
        options.success();
      } catch (error) {
        options.fail({ message: error instanceof Error ? error.message : "close failed" });
      }
    },
  };
  return { bridge, opened };
}
