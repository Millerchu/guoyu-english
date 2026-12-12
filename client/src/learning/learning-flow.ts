import { feedbackForSaveFailure, type SaveFailureFeedback } from "../repositories/save-feedback";
import type {
  ConnectedLearningRepository,
  LearningAction,
  LearningRepository,
  LearningStepId,
  LessonSnapshot,
  MicrophoneSkipReason,
  OutboxEntry,
  TaskActivity,
} from "../repositories/types";
import {
  ANIMALS_LESSON_V1,
  COMPLETE_ROUTE,
  STEP_ROUTES,
  findAnimalsLessonContent,
  type AnimalsLessonContent,
} from "./animals-lesson";
import { readPreparedTodayTask, type KeyValueStorage, type PreparedTodayTask } from "./prepared-task";
import { createUuidV4, shanghaiLearningDay } from "./uuid";

const OUTBOX_RESTORE_LIMIT = 500;
const SERVER_GRADED_RECOGNIZE = 3;

type SessionTask = PreparedTodayTask & { readonly streamEpoch?: string };

export interface StepProgressSummary {
  readonly stepId: LearningStepId;
  readonly completedTargetIds: readonly string[];
  readonly totalItems: number;
  readonly completed: boolean;
}

export interface LessonProgressState {
  readonly task: SessionTask;
  readonly lesson: AnimalsLessonContent;
  readonly lessonSnapshot: LessonSnapshot;
  readonly listenCompletedIds: readonly string[];
  readonly speakCompletedIds: readonly string[];
  readonly speakSkippedIds: readonly string[];
  readonly recognizeCompletedIds: readonly string[];
  readonly readCompletedIds: readonly string[];
  readonly gameCompleted: boolean;
  readonly steps: Readonly<Record<LearningStepId, StepProgressSummary>>;
  readonly allRequiredCompleted: boolean;
  readonly pendingOutboxCount: number;
  readonly rejectedOutboxCount: number;
  readonly confirmedStars: number;
  readonly estimatedStars: number;
  readonly stickerGranted: boolean;
}

export interface PendingActionDraft {
  readonly action: LearningAction;
}

export type SaveActionOutcome =
  | { readonly saved: true; readonly progress: LessonProgressState }
  | (SaveFailureFeedback & { readonly retryAction: LearningAction });

export interface LearningFlowControllerOptions {
  readonly repository: LearningRepository & Partial<Pick<ConnectedLearningRepository, "readTaskActivity">>;
  readonly taskStorage?: KeyValueStorage | null;
  readonly getTask?: () => SessionTask | null;
  readonly now?: () => Date;
  readonly createEventId?: () => string;
}

export function deriveLessonProgress(
  task: SessionTask,
  lesson: AnimalsLessonContent,
  lessonSnapshot: LessonSnapshot,
  outboxEntries: readonly OutboxEntry[],
  activity?: TaskActivity,
): LessonProgressState {
  const validLexemes = new Set(lesson.lexemes.map((item) => item.lexemeId));
  const validSentences = new Set(lesson.sentences.map((item) => item.sentenceId));
  const validQuestions = new Set(lesson.questions.map((item) => item.questionId));

  const listenSet = new Set<string>();
  const speakSet = new Set<string>();
  const speakSkipSet = new Set<string>();
  const recognizeSet = new Set<string>();
  const readSet = new Set<string>();
  let listenWholeDone = false;
  let speakWholeDone = false;
  let recognizeWholeDone = false;
  let readWholeDone = false;
  let gameDone = false;

  const items = activity?.items ?? outboxEntries.filter((entry) => entry.context !== "FREE" && entry.childId === task.childId
    && shanghaiLearningDay(entry.occurredAt) === task.learningDay);
  const pendingForTask = activity?.pendingOutboxCount ?? items.length;
  for (const entry of items) {
    if (entry.stepId === "step-listen") {
      if (!entry.targetId) {
        listenWholeDone = true;
      } else if (validLexemes.has(entry.targetId)) {
        listenSet.add(entry.targetId);
      }
    } else if (entry.stepId === "step-speak") {
      if (!entry.targetId) {
        speakWholeDone = true;
      } else if (validSentences.has(entry.targetId)) {
        const handled = entry.eventType === "STEP_SKIPPED" ? speakSkipSet : speakSet;
        handled.add(entry.targetId);
      }
    } else if (entry.stepId === "step-recognize") {
      if ("payload" in entry && entry.payload) {
        const answer = entry.payload;
        const question = lesson.questions.find((item) => item.questionId === answer.questionId);
        if (!question?.options.some((option) => option.optionId === answer.selectedOptionIds[0]
            && option.lexemeId === question.correctLexemeId)) continue;
      }
      if (!entry.targetId) {
        recognizeWholeDone = true;
      } else if (validQuestions.has(entry.targetId)) {
        recognizeSet.add(entry.targetId);
      }
    } else if (entry.stepId === "step-read") {
      if (!entry.targetId) {
        readWholeDone = true;
      } else if (validSentences.has(entry.targetId)) {
        readSet.add(entry.targetId);
      }
    } else if (entry.stepId === "step-game") {
      if (!entry.targetId || entry.targetId === lesson.lessonId) {
        gameDone = true;
      }
    }
  }

  const listenCompletedIds = listenWholeDone
    ? lesson.lexemes.map((item) => item.lexemeId)
    : lesson.lexemes.map((item) => item.lexemeId).filter((id) => listenSet.has(id));
  const sentenceIds = lesson.sentences.map((item) => item.sentenceId);
  const speakCompletedIds = sentenceIds.filter((id) => speakWholeDone || speakSet.has(id) || speakSkipSet.has(id));
  const speakSkippedIds = sentenceIds.filter((id) => speakSkipSet.has(id) && !speakSet.has(id));
  const recognizeCompletedIds = recognizeWholeDone
    ? lesson.questions.map((item) => item.questionId)
    : lesson.questions.map((item) => item.questionId).filter((id) => recognizeSet.has(id));
  const readCompletedIds = lesson.sentences
    .map((item) => item.sentenceId)
    .filter((id) => readWholeDone || readSet.has(id));

  const listenSummary: StepProgressSummary = {
    stepId: "step-listen",
    completedTargetIds: listenCompletedIds,
    totalItems: lesson.lexemes.length,
    completed: listenCompletedIds.length >= lesson.lexemes.length,
  };
  const speakSummary: StepProgressSummary = {
    stepId: "step-speak",
    completedTargetIds: speakCompletedIds,
    totalItems: lesson.sentences.length,
    completed: speakCompletedIds.length >= lesson.sentences.length,
  };
  const recognizeSummary: StepProgressSummary = {
    stepId: "step-recognize",
    completedTargetIds: recognizeCompletedIds,
    totalItems: lesson.questions.length,
    completed: recognizeCompletedIds.length >= lesson.questions.length,
  };
  const readSummary: StepProgressSummary = {
    stepId: "step-read",
    completedTargetIds: readCompletedIds,
    totalItems: lesson.sentences.length,
    completed: readCompletedIds.length >= lesson.sentences.length,
  };
  const gameSummary: StepProgressSummary = {
    stepId: "step-game",
    completedTargetIds: gameDone ? [lesson.lessonId] : [],
    totalItems: 1,
    completed: gameDone,
  };

  const steps: LessonProgressState["steps"] = {
    "step-listen": listenSummary,
    "step-speak": speakSummary,
    "step-recognize": recognizeSummary,
    "step-read": readSummary,
    "step-game": gameSummary,
  };

  const allRequiredCompleted = task.requiredStepIds.every((stepId) => steps[stepId].completed);

  return {
    task,
    lesson,
    lessonSnapshot,
    listenCompletedIds,
    speakCompletedIds,
    speakSkippedIds,
    recognizeCompletedIds,
    readCompletedIds,
    gameCompleted: gameDone,
    steps,
    allRequiredCompleted,
    pendingOutboxCount: pendingForTask,
    rejectedOutboxCount: activity?.rejectedOutboxCount ?? 0,
    confirmedStars: activity?.confirmedStars ?? 0,
    estimatedStars: activity?.estimatedStars ?? 0,
    stickerGranted: activity?.stickerGranted ?? false,
  };
}

export function nextRouteForProgress(progress: LessonProgressState): string {
  for (const stepId of progress.task.requiredStepIds) {
    if (!progress.steps[stepId].completed) {
      return STEP_ROUTES[stepId];
    }
  }
  return COMPLETE_ROUTE;
}

export function nextStepAfter(
  progress: LessonProgressState,
  currentStepId: LearningStepId,
): LearningStepId | null {
  const order = progress.task.requiredStepIds;
  const currentIndex = order.indexOf(currentStepId);
  if (currentIndex >= 0 && currentIndex + 1 < order.length) {
    return order[currentIndex + 1] ?? null;
  }
  return null;
}

export function nextRouteAfterStep(
  progress: LessonProgressState,
  currentStepId: LearningStepId,
): string {
  const nextStep = nextStepAfter(progress, currentStepId);
  return nextStep ? STEP_ROUTES[nextStep] : COMPLETE_ROUTE;
}

export function createLearningFlowController(options: LearningFlowControllerOptions) {
  const { repository, taskStorage } = options;
  const now = options.now ?? (() => new Date());
  const createEventId = options.createEventId ?? createUuidV4;
  const retryDrafts = new Map<string, LearningAction>();

  function draftKey(task: SessionTask, stepId: LearningStepId, targetId: string): string {
    return JSON.stringify([task.streamEpoch, task.taskId, task.childId, task.learningDay, stepId, targetId]);
  }

  function isCurrentTask(task: SessionTask): boolean {
    if (!options.getTask) return true;
    const current = options.getTask();
    return !!current && current.taskId === task.taskId && current.childId === task.childId
      && current.streamEpoch === task.streamEpoch && current.learningDay === task.learningDay;
  }

  async function loadProgress(): Promise<LessonProgressState | null> {
    const task: SessionTask | null = options.getTask
      ? options.getTask()
      : readPreparedTodayTask(taskStorage);
    if (!task) {
      return null;
    }
    const content = findAnimalsLessonContent(task.lessonId, task.lessonVersion);
    if (!content) {
      throw new Error(`暂不支持课程 ${task.lessonId} v${task.lessonVersion}`);
    }
    const lessonSnapshot = await repository.getLesson(task.lessonId, task.lessonVersion);
    if (repository.readTaskActivity) {
      const activity = await repository.readTaskActivity(task.childId, task.learningDay, task.streamEpoch);
      return isCurrentTask(task) ? deriveLessonProgress(task, content, lessonSnapshot, [], activity) : null;
    }
    const outbox = await repository.listOutbox(OUTBOX_RESTORE_LIMIT);
    return isCurrentTask(task) ? deriveLessonProgress(task, content, lessonSnapshot, outbox) : null;
  }

  async function persistAction(action: LearningAction, key: string): Promise<SaveActionOutcome> {
    retryDrafts.set(key, action);
    try {
      await repository.saveLearningAction(action);
      const updated = await loadProgress();
      if (!updated) {
        return {
          saved: false,
          message: "还没有保存",
          retryAction: action,
        };
      }
      retryDrafts.delete(key);
      return { saved: true, progress: updated };
    } catch (error) {
      const feedback = feedbackForSaveFailure(error);
      return {
        ...feedback,
        retryAction: action,
      };
    }
  }

  async function recordItem(
    stepId: Exclude<LearningStepId, "step-game">,
    targetId: string,
    expectedTaskId?: string,
    reason?: MicrophoneSkipReason,
    answer?: { readonly optionId: string; readonly sessionId: string },
  ): Promise<SaveActionOutcome> {
    const current = await loadProgress();
    const occurredAt = now().toISOString();
    const details = {
      stepId,
      targetId,
      eventType: reason ? "STEP_SKIPPED" : "STEP_FINISHED",
      ...(reason ? { reason } : {}),
    } as const;
    if (!current || !isCurrentTask(current.task) || (expectedTaskId !== undefined && current.task.taskId !== expectedTaskId)
        || (options.getTask && shanghaiLearningDay(occurredAt) !== current.task.learningDay)) {
      return {
        saved: false,
        message: "还没有准备好今日任务，没有保存",
        retryAction: {
          childId: 0,
          occurredAt,
          eventId: createEventId(),
          ...details,
        },
      };
    }

    const question = answer ? current.lesson.questions.find((item) => item.questionId === targetId) : undefined;
    const selected = answer && question?.options.find((option) => option.optionId === answer.optionId);
    if (answer && (!question || !selected)) {
      return {
        saved: false,
        message: "这道题的选项无效，没有保存",
        retryAction: { childId: current.task.childId, occurredAt, eventId: createEventId(), ...details },
      };
    }
    const selection = answer && question && selected ? {
      taskId: current.task.taskId,
      questionId: question.questionId,
      questionVersion: current.task.lessonVersion,
      lexemeId: question.correctLexemeId,
      selectedOptionIds: [selected.optionId] as const,
      sessionId: answer.sessionId,
      correct: selected.lexemeId === question.correctLexemeId,
    } : undefined;
    const graded = selection && (current.task.completionRuleVersion ?? 0) >= SERVER_GRADED_RECOGNIZE;
    if (selection && !graded && !selection.correct) {
      return { saved: true, progress: current };
    }

    const alreadyDone = current.steps[stepId].completedTargetIds.includes(targetId);
    const needsSupplement = !reason && stepId === "step-speak" && current.speakSkippedIds.includes(targetId);
    if (alreadyDone && !needsSupplement) {
      return { saved: true, progress: current };
    }

    const key = `${draftKey(current.task, stepId, targetId)}:${graded ? selection.selectedOptionIds[0] : reason ?? details.eventType}`;
    const action: LearningAction = retryDrafts.get(key) ?? {
      childId: current.task.childId,
      occurredAt,
      eventId: createEventId(),
      streamEpoch: current.task.streamEpoch,
      ...details,
      ...(graded ? { eventType: "QUESTION_ANSWERED", context: "COURSE", selection } as const : {}),
    };
    return persistAction(action, key);
  }

  function recordItemCompleted(
    stepId: Exclude<LearningStepId, "step-game">, targetId: string, expectedTaskId?: string,
  ): Promise<SaveActionOutcome> {
    return recordItem(stepId, targetId, expectedTaskId);
  }

  function recordQuestionAnswer(
    questionId: string, optionId: string, sessionId: string, expectedTaskId: string,
  ): Promise<SaveActionOutcome> {
    return recordItem("step-recognize", questionId, expectedTaskId, undefined, { optionId, sessionId });
  }

  function recordSpeakSkipped(
    targetId: string, reason: MicrophoneSkipReason, expectedTaskId?: string,
  ): Promise<SaveActionOutcome> {
    return recordItem("step-speak", targetId, expectedTaskId, reason);
  }

  async function recordCourseGameCompleted(expectedTaskId?: string): Promise<SaveActionOutcome> {
    const current = await loadProgress();
    const occurredAt = now().toISOString();
    const targetId = current?.lesson.lessonId ?? ANIMALS_LESSON_V1.lessonId;
    if (!current || !isCurrentTask(current.task) || (expectedTaskId !== undefined && current.task.taskId !== expectedTaskId)
        || (options.getTask && shanghaiLearningDay(occurredAt) !== current.task.learningDay)) {
      return {
        saved: false,
        message: "还没有准备好今日任务，没有保存",
        retryAction: {
          childId: 0,
          occurredAt,
          eventId: createEventId(),
          eventType: "GAME_FINISHED",
          stepId: "step-game",
          targetId,
          context: "COURSE",
        },
      };
    }

    if (current.gameCompleted) {
      return { saved: true, progress: current };
    }

    const key = draftKey(current.task, "step-game", targetId);
    const action: LearningAction = retryDrafts.get(key) ?? {
      childId: current.task.childId,
      occurredAt,
      eventId: createEventId(),
      eventType: "GAME_FINISHED",
      stepId: "step-game",
      targetId,
      context: "COURSE",
    };
    return persistAction(action, key);
  }

  function clearPendingDrafts(): void {
    retryDrafts.clear();
  }

  function expectedTargetOrder(stepId: LearningStepId): readonly string[] {
    if (stepId === "step-listen") {
      return ANIMALS_LESSON_V1.lexemes.map((item) => item.lexemeId);
    }
    if (stepId === "step-speak" || stepId === "step-read") {
      return ANIMALS_LESSON_V1.sentences.map((item) => item.sentenceId);
    }
    if (stepId === "step-game") {
      return [ANIMALS_LESSON_V1.lessonId];
    }
    return ANIMALS_LESSON_V1.questions.map((item) => item.questionId);
  }

  return {
    loadProgress,
    recordItemCompleted,
    recordQuestionAnswer,
    recordSpeakSkipped,
    recordCourseGameCompleted,
    clearPendingDrafts,
    expectedTargetOrder,
  };
}
