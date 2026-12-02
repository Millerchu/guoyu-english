import { defineStore } from "pinia";
import { ref, computed } from "vue";
import { learningRepository } from "../repositories/platform";
import type { LearningStepId, MicrophoneSkipReason } from "../repositories/types";
import { readCurrentDayTask } from "../learning/device-session";
import {
  createLearningFlowController,
  nextRouteAfterStep,
  nextRouteForProgress,
  nextStepAfter as resolveNextStepAfter,
  type LessonProgressState,
  type SaveActionOutcome,
} from "../learning/learning-flow";

const controller = createLearningFlowController({
  repository: learningRepository,
  getTask: readCurrentDayTask,
});

export const useLearningStore = defineStore("learning", () => {
  const progress = ref<LessonProgressState | null>(null);
  const loading = ref(false);
  const loadError = ref<string | null>(null);
  const savingTargetId = ref<string | null>(null);
  const saveErrorMessage = ref<string | null>(null);

  const hasPreparedTask = computed(() => progress.value !== null);
  const nextRoute = computed(() => (progress.value ? nextRouteForProgress(progress.value) : null));

  async function refresh(): Promise<LessonProgressState | null> {
    loading.value = true;
    loadError.value = null;
    try {
      const state = await controller.loadProgress();
      progress.value = state;
      return state;
    } catch (error) {
      progress.value = null;
      loadError.value = error instanceof Error ? error.message : "无法读取本地学习进度";
      return null;
    } finally {
      loading.value = false;
    }
  }

  async function saveTarget(
    targetId: string,
    save: (taskId: string) => Promise<SaveActionOutcome>,
  ): Promise<SaveActionOutcome> {
    savingTargetId.value = targetId;
    saveErrorMessage.value = null;
    try {
      const outcome = await save(progress.value?.task.taskId ?? "");
      if (outcome.saved) {
        progress.value = outcome.progress;
      } else {
        saveErrorMessage.value = outcome.message;
      }
      return outcome;
    } finally {
      savingTargetId.value = null;
    }
  }

  function saveItem(stepId: Exclude<LearningStepId, "step-game">, targetId: string): Promise<SaveActionOutcome> {
    return saveTarget(targetId, (taskId) => controller.recordItemCompleted(stepId, targetId, taskId));
  }

  function saveQuestionAnswer(questionId: string, optionId: string, sessionId: string): Promise<SaveActionOutcome> {
    return saveTarget(questionId, (taskId) => controller.recordQuestionAnswer(questionId, optionId, sessionId, taskId));
  }

  function skipSpeakSentence(targetId: string, reason: MicrophoneSkipReason): Promise<SaveActionOutcome> {
    return saveTarget(targetId, (taskId) => controller.recordSpeakSkipped(targetId, reason, taskId));
  }

  function saveCourseGame(): Promise<SaveActionOutcome> {
    const targetId = progress.value?.lesson.lessonId ?? "animals-001";
    return saveTarget(targetId, controller.recordCourseGameCompleted);
  }

  function clearSaveError(): void {
    saveErrorMessage.value = null;
  }

  function routeAfter(stepId: LearningStepId): string {
    if (!progress.value) {
      return "/pages/index/index";
    }
    return nextRouteAfterStep(progress.value, stepId);
  }

  function nextStepAfter(stepId: LearningStepId): LearningStepId | null {
    if (!progress.value) {
      return null;
    }
    return resolveNextStepAfter(progress.value, stepId);
  }

  return {
    progress,
    loading,
    loadError,
    savingTargetId,
    saveErrorMessage,
    hasPreparedTask,
    nextRoute,
    refresh,
    saveItem,
    saveQuestionAnswer,
    skipSpeakSentence,
    saveCourseGame,
    clearSaveError,
    routeAfter,
    nextStepAfter,
  };
});
