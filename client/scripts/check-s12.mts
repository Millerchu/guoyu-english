import "fake-indexeddb/auto";

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

import {
  ANIMALS_LESSON_V1,
  COMPLETE_ROUTE,
  COURSE_GAME_WORD_ORDER,
  FULL_COURSE_REQUIRED_STEP_IDS,
  STEP_ROUTES,
  buildCourseGameBoard,
  listAnimalsMediaKeys,
  tokenizeSentenceForRead,
} from "../src/learning/animals-lesson.ts";
import {
  createLearningFlowController,
  nextRouteAfterStep,
  nextRouteForProgress,
  nextStepAfter,
} from "../src/learning/learning-flow.ts";
import { writePreparedTodayTask, type KeyValueStorage } from "../src/learning/prepared-task.ts";
import { openIndexedDbDatabase } from "../src/repositories/indexeddb-database.ts";
import { createLearningRepository } from "../src/repositories/learning-repository.ts";
import { buildPreparedAnimalsTask, clearS10Fixture } from "../src/testing/s10-fixture.ts";

function createMemoryStorage(): KeyValueStorage {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

async function deleteIndexedDb(name: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error("deleteDatabase failed"));
    request.onblocked = () => resolve();
  });
}

describe("S12 读一句与课程小游戏", () => {
  test("新五步任务必须走完听、说、认、读、玩才完成，支持写失败重试和独立星星预估", async () => {
    const dbName = `guoyu-s12-five-${randomUUID()}`;
    const storage = createMemoryStorage();
    const fixedDate = new Date("2026-12-01T02:00:00.000Z");
    const task = buildPreparedAnimalsTask({
      childId: 51,
      now: fixedDate,
      requiredStepIds: FULL_COURSE_REQUIRED_STEP_IDS,
      storage,
    });
    writePreparedTodayTask(task, storage);

    let db = await openIndexedDbDatabase({ databaseName: dbName });
    try {
      let repository = createLearningRepository(db, { now: () => fixedDate });
      let flow = createLearningFlowController({
        repository,
        taskStorage: storage,
        now: () => fixedDate,
      });

      for (const lexeme of ANIMALS_LESSON_V1.lexemes) {
        assert.equal((await flow.recordItemCompleted("step-listen", lexeme.lexemeId)).saved, true);
      }
      for (const sentence of ANIMALS_LESSON_V1.sentences) {
        assert.equal((await flow.recordItemCompleted("step-speak", sentence.sentenceId)).saved, true);
      }
      for (const question of ANIMALS_LESSON_V1.questions) {
        assert.equal((await flow.recordItemCompleted("step-recognize", question.questionId)).saved, true);
      }

      const afterRecognize = await flow.loadProgress();
      assert.ok(afterRecognize);
      assert.equal(afterRecognize.allRequiredCompleted, false);
      assert.equal(nextRouteForProgress(afterRecognize), STEP_ROUTES["step-read"]);
      assert.equal(nextRouteAfterStep(afterRecognize, "step-recognize"), STEP_ROUTES["step-read"]);
      assert.equal(nextStepAfter(afterRecognize, "step-recognize"), "step-read");

      // 读一句第一句注入写失败，验证不误报已保存且重试复用同一 eventId
      const firstSentenceId = ANIMALS_LESSON_V1.sentences[0]!.sentenceId;
      db.armWriteFault(2);
      const readFailed = await flow.recordItemCompleted("step-read", firstSentenceId);
      assert.equal(readFailed.saved, false);
      assert.equal(readFailed.message.includes("已保存"), false);
      const retriedRead = await flow.recordItemCompleted("step-read", firstSentenceId);
      assert.equal(retriedRead.saved, true);
      const outboxWithRead = await repository.listOutbox(50);
      assert.equal(
        outboxWithRead.find((item) => item.stepId === "step-read" && item.targetId === firstSentenceId)?.eventId,
        readFailed.retryAction.eventId,
      );

      for (const sentence of ANIMALS_LESSON_V1.sentences.slice(1)) {
        assert.equal((await flow.recordItemCompleted("step-read", sentence.sentenceId)).saved, true);
      }

      const afterRead = await flow.loadProgress();
      assert.ok(afterRead);
      assert.equal(afterRead.steps["step-read"].completed, true);
      assert.equal(afterRead.allRequiredCompleted, false);
      assert.equal(nextRouteForProgress(afterRead), STEP_ROUTES["step-game"]);
      assert.equal(nextRouteAfterStep(afterRead, "step-read"), STEP_ROUTES["step-game"]);
      assert.equal(nextStepAfter(afterRead, "step-read"), "step-game");

      // 课程小游戏写失败重试复用同一 eventId，发送 GAME_FINISHED + context=COURSE
      db.armWriteFault(2);
      const gameFailed = await flow.recordCourseGameCompleted();
      assert.equal(gameFailed.saved, false);
      assert.equal(gameFailed.message.includes("已保存"), false);
      const retriedGame = await flow.recordCourseGameCompleted();
      assert.equal(retriedGame.saved, true);

      // 重复触发再玩一局不再新增 outbox 或星星
      const replayOutcome = await flow.recordCourseGameCompleted();
      assert.equal(replayOutcome.saved, true);

      // 重开数据库恢复 5 步完成状态
      await db.close();
      db = await openIndexedDbDatabase({ databaseName: dbName });
      repository = createLearningRepository(db, { now: () => fixedDate });
      flow = createLearningFlowController({
        repository,
        taskStorage: storage,
        now: () => fixedDate,
      });

      const finalState = await flow.loadProgress();
      assert.ok(finalState);
      assert.equal(finalState.steps["step-game"].completed, true);
      assert.equal(finalState.gameCompleted, true);
      assert.equal(finalState.allRequiredCompleted, true);
      assert.equal(nextRouteForProgress(finalState), COMPLETE_ROUTE);
      assert.equal(nextRouteAfterStep(finalState, "step-game"), COMPLETE_ROUTE);
      assert.equal(nextStepAfter(finalState, "step-game"), null);

      const outbox = await repository.listOutbox(100);
      assert.equal(outbox.length, 21);
      const gameEntries = outbox.filter((entry) => entry.stepId === "step-game");
      assert.equal(gameEntries.length, 1);
      assert.equal(gameEntries[0]?.eventId, gameFailed.retryAction.eventId);
      assert.equal(gameEntries[0]?.eventType, "GAME_FINISHED");
      assert.equal(gameEntries[0]?.targetId, "animals-001");
      assert.equal(gameEntries[0]?.context, "COURSE");

      const stars = await db.transaction("readonly", (tx) => tx.list("estimatedStar"));
      assert.equal(stars.filter((s) => s.rule === "SPEAK_STAR").length, 5);
      assert.equal(stars.filter((s) => s.rule === "READ_STAR").length, 5);
      assert.equal(stars.filter((s) => s.rule === "COURSE_GAME_STAR").length, 1);
      assert.equal(stars.length, 11);

      clearS10Fixture(storage);
    } finally {
      await db.close();
      await deleteIndexedDb(dbName);
    }
  });

  test("旧三步任务快照仍按三步完成并直达完成页", async () => {
    const dbName = `guoyu-s12-three-${randomUUID()}`;
    const storage = createMemoryStorage();
    const fixedDate = new Date("2026-12-01T02:00:00.000Z");
    const legacyTask = buildPreparedAnimalsTask({
      childId: 52,
      now: fixedDate,
      requiredStepIds: ANIMALS_LESSON_V1.defaultRequiredStepIds,
      storage,
    });
    writePreparedTodayTask(legacyTask, storage);

    const db = await openIndexedDbDatabase({ databaseName: dbName });
    try {
      const repository = createLearningRepository(db, { now: () => fixedDate });
      const flow = createLearningFlowController({
        repository,
        taskStorage: storage,
        now: () => fixedDate,
      });
      for (const lexeme of ANIMALS_LESSON_V1.lexemes) {
        await flow.recordItemCompleted("step-listen", lexeme.lexemeId);
      }
      for (const sentence of ANIMALS_LESSON_V1.sentences) {
        await flow.recordItemCompleted("step-speak", sentence.sentenceId);
      }
      for (const question of ANIMALS_LESSON_V1.questions) {
        await flow.recordItemCompleted("step-recognize", question.questionId);
      }
      const state = await flow.loadProgress();
      assert.ok(state);
      assert.equal(state.allRequiredCompleted, true);
      assert.equal(nextRouteForProgress(state), COMPLETE_ROUTE);
      assert.equal(nextRouteAfterStep(state, "step-recognize"), COMPLETE_ROUTE);
      assert.equal(nextStepAfter(state, "step-recognize"), null);
    } finally {
      await db.close();
      await deleteIndexedDb(dbName);
    }
  });

  test("读一句点读、课程小游戏动物范围、路由注册与交互边界符合契约", () => {
    const mediaKeys = new Set(listAnimalsMediaKeys());
    for (const sentence of ANIMALS_LESSON_V1.sentences) {
      const tokens = tokenizeSentenceForRead(sentence);
      assert.ok(tokens.length > 0);
      for (const token of tokens) {
        assert.equal(mediaKeys.has(token.audioKey), true);
      }
    }

    const board = buildCourseGameBoard(ANIMALS_LESSON_V1);
    assert.equal(board.images.length, 5);
    assert.equal(board.words.length, 5);
    assert.deepEqual(
      board.words.map((item) => item.lexemeId),
      COURSE_GAME_WORD_ORDER,
    );
    for (let i = 0; i < board.images.length; i += 1) {
      assert.notEqual(board.images[i]?.lexemeId, board.words[i]?.lexemeId);
    }

    const pagesJson = JSON.parse(
      readFileSync(new URL("../src/pages.json", import.meta.url), "utf8"),
    ) as { pages: { path: string }[] };
    const paths = pagesJson.pages.map((page) => page.path);
    assert.equal(paths.includes("pages/learn/read"), true);
    assert.equal(paths.includes("pages/learn/game"), true);

    const readSource = readFileSync(new URL("../src/pages/learn/read.vue", import.meta.url), "utf8");
    assert.equal(readSource.includes("失败"), false);
    assert.equal(readSource.includes("autoplay"), false);
    assert.equal(readSource.includes("STEP_SKIPPED"), false);
    assert.equal(readSource.includes("跳过"), false);

    const gameSource = readFileSync(new URL("../src/pages/learn/game.vue", import.meta.url), "utf8");
    assert.equal(gameSource.includes("失败"), false);
    assert.equal(gameSource.includes("autoplay"), false);
    assert.equal(gameSource.includes("再试试"), true);
  });
});
