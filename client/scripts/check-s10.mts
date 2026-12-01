import "fake-indexeddb/auto";

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

import {
  ANIMALS_LESSON_V1,
  COMPLETE_ROUTE,
  STEP_ROUTES,
  listAnimalsMediaKeys,
} from "../src/learning/animals-lesson.ts";
import {
  createLearningFlowController,
  nextRouteAfterStep,
  nextRouteForProgress,
} from "../src/learning/learning-flow.ts";
import {
  PREPARED_TASK_STORAGE_KEY,
  readPreparedTodayTask,
  writePreparedTodayTask,
  type KeyValueStorage,
} from "../src/learning/prepared-task.ts";
import { shanghaiLearningDay } from "../src/learning/uuid.ts";
import {
  ANDROID_AUDIO_DEVICE_VERIFIED,
  MAX_RECORDING_MS,
  createVoiceRecorder,
  inspectBrowserRecordingCapability,
  mapGetUserMediaError,
} from "../src/media/voice-recorder.ts";
import { createLearningRepository } from "../src/repositories/learning-repository.ts";
import { openIndexedDbDatabase } from "../src/repositories/indexeddb-database.ts";
import { pullScope } from "../src/repositories/task-activity.ts";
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

describe("S10 动物课共享契约与学习流", () => {
  test("动物课词条、句子、认一认五题和选项顺序与共享契约完全一致", () => {
    assert.equal(ANIMALS_LESSON_V1.lessonId, "animals-001");
    assert.equal(ANIMALS_LESSON_V1.version, 1);
    assert.deepEqual(ANIMALS_LESSON_V1.defaultRequiredStepIds, [
      "step-listen",
      "step-speak",
      "step-recognize",
    ]);
    assert.deepEqual(
      ANIMALS_LESSON_V1.lexemes.map((item) => item.lexemeId),
      ["lexeme-cat", "lexeme-dog", "lexeme-rabbit", "lexeme-bird", "lexeme-fish"],
    );
    assert.deepEqual(
      ANIMALS_LESSON_V1.sentences.map((item) => item.sentenceId),
      [
        "sent-i-see-a-cat",
        "sent-i-see-a-dog",
        "sent-i-like-rabbits",
        "sent-its-a-dog",
        "sent-whats-this",
      ],
    );
    assert.deepEqual(
      ANIMALS_LESSON_V1.questions.map((q) => ({
        questionId: q.questionId,
        correctLexemeId: q.correctLexemeId,
        options: q.options.map((o) => o.optionId),
      })),
      [
        { questionId: "q-cat", correctLexemeId: "lexeme-cat", options: ["opt-cat", "opt-dog"] },
        {
          questionId: "q-dog",
          correctLexemeId: "lexeme-dog",
          options: ["opt-dog", "opt-rabbit", "opt-bird"],
        },
        {
          questionId: "q-rabbit",
          correctLexemeId: "lexeme-rabbit",
          options: ["opt-rabbit", "opt-cat"],
        },
        {
          questionId: "q-bird",
          correctLexemeId: "lexeme-bird",
          options: ["opt-bird", "opt-fish", "opt-dog"],
        },
        {
          questionId: "q-fish",
          correctLexemeId: "lexeme-fish",
          options: ["opt-fish", "opt-rabbit"],
        },
      ],
    );
    assert.equal(listAnimalsMediaKeys().length, 15);
  });

  test("未准备今日任务时不编造儿童身份，也不写入进度", async () => {
    const dbName = `guoyu-s10-${randomUUID()}`;
    const storage = createMemoryStorage();
    const db = await openIndexedDbDatabase({ databaseName: dbName });
    try {
      const repository = createLearningRepository(db);
      const flow = createLearningFlowController({ repository, taskStorage: storage });
      assert.equal(readPreparedTodayTask(storage), null);
      assert.equal(await flow.loadProgress(), null);
      const outcome = await flow.recordItemCompleted("step-listen", "lexeme-cat");
      assert.equal(outcome.saved, false);
      assert.equal(outcome.message.includes("已保存"), false);
      assert.deepEqual(await repository.listOutbox(20), []);
    } finally {
      await db.close();
      await deleteIndexedDb(dbName);
    }
  });

  test("通过仓储走完听、说、认三步，写失败不显示完成且重试沿用原 eventId，重启后恢复进度", async () => {
    const dbName = `guoyu-s10-${randomUUID()}`;
    const storage = createMemoryStorage();
    const fixedDate = new Date("2026-11-30T02:00:00.000Z");
    const task = buildPreparedAnimalsTask({
      childId: 42,
      now: fixedDate,
      storage,
    });
    writePreparedTodayTask(task, storage);
    assert.equal(task.learningDay, shanghaiLearningDay(fixedDate));
    assert.ok(storage.getItem(PREPARED_TASK_STORAGE_KEY));

    let db = await openIndexedDbDatabase({ databaseName: dbName });
    try {
      let repository = createLearningRepository(db, { now: () => fixedDate });
      let flow = createLearningFlowController({
        repository,
        taskStorage: storage,
        now: () => fixedDate,
      });

      const initial = await flow.loadProgress();
      assert.ok(initial);
      assert.equal(nextRouteForProgress(initial), STEP_ROUTES["step-listen"]);
      assert.equal(initial.allRequiredCompleted, false);

      // 注入一次写失败，验证不会显示完成，且重试沿用原 eventId
      db.armWriteFault(2);
      const failed = await flow.recordItemCompleted("step-listen", "lexeme-cat");
      assert.equal(failed.saved, false);
      assert.equal(failed.message.includes("已保存"), false);
      const failedEventId = failed.retryAction.eventId;
      assert.equal((await flow.loadProgress())?.listenCompletedIds.length, 0);

      // 重试保存成功，验证复用原 eventId
      const retried = await flow.recordItemCompleted("step-listen", "lexeme-cat");
      assert.equal(retried.saved, true);
      const outboxAfterRetry = await repository.listOutbox(20);
      assert.equal(outboxAfterRetry.length, 1);
      assert.equal(outboxAfterRetry[0]?.eventId, failedEventId);
      assert.equal(outboxAfterRetry[0]?.childId, 42);
      assert.equal(outboxAfterRetry[0]?.stepId, "step-listen");
      assert.equal(outboxAfterRetry[0]?.targetId, "lexeme-cat");

      // 完成听一听其余 4 个词
      for (const lexeme of ANIMALS_LESSON_V1.lexemes.slice(1)) {
        const res = await flow.recordItemCompleted("step-listen", lexeme.lexemeId);
        assert.equal(res.saved, true);
      }

      // 模拟刷新/重启：关闭并重新打开 IndexedDB
      await db.close();
      db = await openIndexedDbDatabase({ databaseName: dbName });
      repository = createLearningRepository(db, { now: () => fixedDate });
      flow = createLearningFlowController({
        repository,
        taskStorage: storage,
        now: () => fixedDate,
      });

      const afterReload = await flow.loadProgress();
      assert.ok(afterReload);
      assert.equal(afterReload.steps["step-listen"].completed, true);
      assert.equal(afterReload.steps["step-speak"].completed, false);
      assert.equal(nextRouteForProgress(afterReload), STEP_ROUTES["step-speak"]);
      assert.equal(nextRouteAfterStep(afterReload, "step-listen"), STEP_ROUTES["step-speak"]);

      // 跟我说 5 句
      for (const sentence of ANIMALS_LESSON_V1.sentences) {
        const res = await flow.recordItemCompleted("step-speak", sentence.sentenceId);
        assert.equal(res.saved, true);
      }
      const afterSpeak = await flow.loadProgress();
      assert.ok(afterSpeak);
      assert.equal(afterSpeak.steps["step-speak"].completed, true);
      assert.equal(afterSpeak.allRequiredCompleted, false);
      assert.equal(nextRouteForProgress(afterSpeak), STEP_ROUTES["step-recognize"]);

      // 认一认 5 题
      for (const question of ANIMALS_LESSON_V1.questions) {
        const res = await flow.recordItemCompleted("step-recognize", question.questionId);
        assert.equal(res.saved, true);
      }

      const finalState = await flow.loadProgress();
      assert.ok(finalState);
      assert.equal(finalState.steps["step-recognize"].completed, true);
      assert.equal(finalState.allRequiredCompleted, true);
      assert.equal(finalState.pendingOutboxCount, 15);
      assert.equal(nextRouteForProgress(finalState), COMPLETE_ROUTE);
      assert.equal(nextRouteAfterStep(finalState, "step-recognize"), COMPLETE_ROUTE);

      // 验证 estimatedStar 只在跟我说产生 5 条 PENDING
      const stars = await db.transaction("readonly", (tx) => tx.list("estimatedStar"));
      assert.equal(stars.length, 5);
      assert.ok(stars.every((item) => item.rule === "SPEAK_STAR" && item.state === "PENDING"));

      clearS10Fixture(storage);
      assert.equal(readPreparedTodayTask(storage), null);
    } finally {
      await db.close();
      await deleteIndexedDb(dbName);
    }
  });

  test("另一台设备的跳过进度可续学，补录保留完成进度且只预估一颗星", async () => {
    const dbName = `guoyu-s13-${randomUUID()}`;
    const fixedDate = new Date("2026-12-02T02:00:00.000Z");
    const task = { ...buildPreparedAnimalsTask({ childId: 42, now: fixedDate }), streamEpoch: "epoch-13" };
    const sentences = ANIMALS_LESSON_V1.sentences.map((item) => item.sentenceId);
    const [remoteSentence, ...localSentences] = sentences;
    const db = await openIndexedDbDatabase({ databaseName: dbName });
    try {
      const repository = createLearningRepository(db, { now: () => fixedDate });
      const flow = createLearningFlowController({ repository, getTask: () => task, now: () => fixedDate });
      await repository.savePullPage([{
        seq: 1,
        resource: `daily_speak_skip:${task.childId}:${task.learningDay}:${remoteSentence}`,
        operation: "UPSERT",
        value: { targetId: remoteSentence, learningDay: task.learningDay, reason: "MIC_UNAVAILABLE" },
      }], "1", pullScope(task.streamEpoch, task.childId));
      assert.deepEqual((await flow.loadProgress())?.speakSkippedIds, [remoteSentence]);

      db.armWriteFault(2);
      const failed = await flow.recordSpeakSkipped(localSentences[0], "MIC_PERMISSION_DENIED");
      assert.equal(failed.saved, false);
      assert.deepEqual((await flow.loadProgress())?.speakCompletedIds, [remoteSentence]);
      for (const sentenceId of localSentences) {
        assert.equal((await flow.recordSpeakSkipped(sentenceId, "MIC_PERMISSION_DENIED")).saved, true);
      }
      const afterSkip = await flow.loadProgress();
      assert.equal(afterSkip?.steps["step-speak"].completed, true);
      assert.deepEqual(afterSkip?.speakSkippedIds, sentences);
      assert.equal(afterSkip?.estimatedStars, 0);
      assert.equal((await repository.listOutbox(10))[0]?.eventId, failed.retryAction.eventId);

      await flow.recordSpeakSkipped(remoteSentence, "MIC_UNAVAILABLE");
      assert.equal((await repository.listOutbox(10)).length, localSentences.length);
      await flow.recordItemCompleted("step-speak", remoteSentence);
      await flow.recordItemCompleted("step-speak", remoteSentence);
      const afterSupplement = await flow.loadProgress();
      assert.deepEqual(afterSupplement?.speakCompletedIds, sentences);
      assert.deepEqual(afterSupplement?.speakSkippedIds, localSentences);
      assert.equal(afterSupplement?.estimatedStars, 1);
      assert.equal((await repository.listOutbox(10)).filter((entry) => entry.eventType === "STEP_FINISHED").length, 1);
    } finally {
      await db.close();
      await deleteIndexedDb(dbName);
    }
  });

  test("录音能力检测覆盖非安全上下文、缺少 API、权限拒绝与 30 秒限制", () => {
    assert.equal(MAX_RECORDING_MS, 30_000);
    assert.equal(ANDROID_AUDIO_DEVICE_VERIFIED, false);

    const insecure = inspectBrowserRecordingCapability({ isSecureContext: false });
    assert.equal(insecure.supported, false);
    assert.equal(insecure.failure?.code, "INSECURE_CONTEXT");
    assert.equal(insecure.failure?.message.includes("HTTPS"), true);

    const unsupported = inspectBrowserRecordingCapability({ isSecureContext: true });
    assert.equal(unsupported.supported, false);
    assert.equal(unsupported.failure?.code, "UNSUPPORTED");

    const deniedError = new Error("Permission denied");
    deniedError.name = "NotAllowedError";
    const mappedDenied = mapGetUserMediaError(deniedError);
    assert.equal(mappedDenied.code, "PERMISSION_DENIED");
    assert.equal(mappedDenied.message.includes("麦克风权限"), true);

    const noMicError = new Error("No mic");
    noMicError.name = "NotFoundError";
    assert.equal(mapGetUserMediaError(noMicError).code, "NO_MICROPHONE");
  });

  test("取消录音请求后，迟到的麦克风流被释放且不影响重试", async () => {
    let receiveFirstStream: (stream: MediaStream) => void = () => assert.fail("麦克风尚未请求");
    let microphoneRequests = 0;
    let tracksStopped = 0;
    const recorder = createVoiceRecorder({
      isSecureContext: true,
      navigator: { mediaDevices: { getUserMedia: () => {
        microphoneRequests += 1;
        if (microphoneRequests === 1) {
          return new Promise((resolve) => { receiveFirstStream = resolve; });
        }
        return Promise.reject(new DOMException("无麦克风", "NotFoundError"));
      } } },
      MediaRecorder: class {
        constructor() { assert.fail("过期的录音请求不应创建录音器"); }
      } as unknown as typeof MediaRecorder,
    });
    const failures: string[] = [];
    const first = recorder.start({ onError: () => assert.fail("已取消的录音不应回调") });
    recorder.cancel();
    await recorder.start({ onError: (failure) => failures.push(failure.code) });
    receiveFirstStream({ getTracks: () => [{ stop: () => { tracksStopped += 1; } }] } as unknown as MediaStream);
    await first;
    recorder.dispose();
    assert.deepEqual(failures, ["NO_MICROPHONE"]);
    assert.equal(tracksStopped, 1);
  });

  test("生产首页不写死儿童身份、不调用测试初始化，认一认不含红色失败文案且选项不写中英文", () => {
    const homeSource = readFileSync(new URL("../src/pages/index/index.vue", import.meta.url), "utf8");
    assert.equal(homeSource.includes("s10-fixture"), false);
    assert.equal(homeSource.includes("writePreparedTodayTask"), false);
    assert.doesNotMatch(homeSource, /childId\s*[:=]\s*\d+/);

    const recognizeSource = readFileSync(
      new URL("../src/pages/learn/recognize.vue", import.meta.url),
      "utf8",
    );
    assert.equal(recognizeSource.includes("失败"), false);
    assert.equal(recognizeSource.includes("再听一次"), true);
    assert.equal(recognizeSource.includes("再试试"), true);
    assert.equal(recognizeSource.includes("wordEn"), false);
    assert.equal(recognizeSource.includes("wordZh"), false);
  });
});
