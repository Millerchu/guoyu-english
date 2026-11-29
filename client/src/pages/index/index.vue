<template>
  <view class="home-screen">
    <view class="home-task">
      <text class="home-kicker">{{ kickerText }}</text>
      <text class="home-title">{{ titleText }}</text>

      <view v-if="store.progress" class="home-steps" data-testid="home-step-list">
        <view
          v-for="step in stepCards"
          :key="step.stepId"
          class="home-step-chip"
          :class="{ 'is-done': step.completed, 'is-next': step.isNext }"
          :data-step-id="step.stepId"
        >
          <text class="home-step-mark">{{ step.completed ? "✓" : step.order }}</text>
          <text class="home-step-name">{{ step.title }}</text>
          <text class="home-step-count">{{ step.doneCount }}/{{ step.totalCount }}</text>
        </view>
      </view>

      <button class="home-start" data-testid="home-start-btn" @click="onStart">
        {{ buttonLabel }}
      </button>

      <text v-if="hint.length > 0" class="home-hint" data-testid="home-hint">{{ hint }}</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { onShow } from "@dcloudio/uni-app";
import { STEP_TITLES } from "../../learning/animals-lesson";
import { useLearningStore } from "../../stores/learning";

const store = useLearningStore();
const hint = ref("");

const kickerText = computed(() => {
  if (!store.progress) {
    return "今日英语";
  }
  return `今日主题 · ${store.progress.lesson.themeNameZh} ${store.progress.lesson.themeNameEn}`;
});

const titleText = computed(() => {
  const state = store.progress;
  if (!state) {
    return "动物课";
  }
  if (state.allRequiredCompleted) {
    return "今日任务已完成";
  }
  for (const stepId of state.task.requiredStepIds) {
    if (stepId === "step-listen" || stepId === "step-speak" || stepId === "step-recognize") {
      if (!state.steps[stepId].completed) {
        return STEP_TITLES[stepId];
      }
    }
  }
  return "听一听";
});

const stepCards = computed(() => {
  const state = store.progress;
  if (!state) {
    return [];
  }
  let assignedNext = false;
  return state.task.requiredStepIds
    .filter(
      (stepId): stepId is "step-listen" | "step-speak" | "step-recognize" =>
        stepId === "step-listen" || stepId === "step-speak" || stepId === "step-recognize",
    )
    .map((stepId, index) => {
      const summary = state.steps[stepId];
      const isNext = !summary.completed && !assignedNext;
      if (isNext) {
        assignedNext = true;
      }
      return {
        stepId,
        order: index + 1,
        title: STEP_TITLES[stepId],
        doneCount: summary.completedTargetIds.length,
        totalCount: summary.totalItems,
        completed: summary.completed,
        isNext,
      };
    });
});

const buttonLabel = computed(() => {
  const state = store.progress;
  if (!state) {
    return "开始学习";
  }
  if (state.allRequiredCompleted) {
    return "查看完成页";
  }
  const anyProgress =
    state.listenCompletedIds.length > 0 ||
    state.speakCompletedIds.length > 0 ||
    state.recognizeCompletedIds.length > 0;
  return anyProgress ? "继续学习" : "开始学习";
});

async function refreshHome(): Promise<void> {
  hint.value = "";
  const state = await store.refresh();
  if (store.loadError) {
    hint.value = store.loadError;
    return;
  }
  if (!state) {
    hint.value = "";
  }
}

onMounted(() => {
  void refreshHome();
});

onShow(() => {
  void refreshHome();
});

async function onStart(): Promise<void> {
  hint.value = "";
  const state = await store.refresh();
  if (store.loadError) {
    hint.value = store.loadError;
    return;
  }
  if (!state || !store.nextRoute) {
    hint.value = "还没有可学习的今日任务，请先完成设备配对并获取今日任务。";
    return;
  }
  uni.navigateTo({
    url: store.nextRoute,
  });
}
</script>

<style>
.home-screen {
  box-sizing: border-box;
  min-height: 100vh;
  padding: 48px var(--gy-space-page) 32px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.home-task {
  width: 100%;
  max-width: 360px;
  padding: 28px 24px;
  box-sizing: border-box;
  border-radius: var(--gy-radius-card);
  background-color: var(--gy-color-surface);
  border: 2px solid var(--gy-color-border);
  box-shadow: var(--gy-shadow-card);
  display: flex;
  flex-direction: column;
  align-items: center;
}

.home-kicker {
  color: var(--gy-color-muted);
  font-size: var(--gy-font-caption);
  font-weight: 700;
  line-height: 1.4;
}

.home-title {
  margin-top: 8px;
  color: var(--gy-color-ink);
  font-size: var(--gy-font-title);
  font-weight: 700;
  line-height: 1.3;
  text-align: center;
}

.home-steps {
  width: 100%;
  margin-top: 20px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.home-step-chip {
  width: 100%;
  box-sizing: border-box;
  padding: 12px 16px;
  border-radius: 20px;
  background-color: var(--gy-color-canvas);
  border: 2px solid var(--gy-color-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.home-step-chip.is-next {
  border-color: var(--gy-color-primary);
  background-color: var(--gy-color-surface-soft);
}

.home-step-chip.is-done {
  border-color: var(--gy-color-success);
  background-color: var(--gy-color-success-tint);
}

.home-step-mark {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background-color: var(--gy-color-surface);
  color: var(--gy-color-ink);
  font-size: 15px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.home-step-chip.is-done .home-step-mark {
  background-color: var(--gy-color-success);
  color: var(--gy-color-on-primary);
}

.home-step-name {
  flex: 1;
  color: var(--gy-color-ink);
  font-size: 18px;
  font-weight: 700;
}

.home-step-count {
  color: var(--gy-color-muted);
  font-size: 16px;
  font-weight: 700;
}

.home-start {
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: 100%;
  height: var(--gy-button-height);
  min-height: 56px;
  margin: var(--gy-space-block) 0 0;
  padding: 0 24px;
  border: 0;
  border-radius: var(--gy-radius-button);
  background: linear-gradient(180deg, var(--gy-color-primary-soft) 0%, var(--gy-color-primary) 100%);
  box-shadow: var(--gy-shadow-button);
  color: var(--gy-color-on-primary);
  font-size: var(--gy-font-button);
  font-weight: 700;
  line-height: 1;
}

.home-start::after {
  border: none;
}

.home-hint {
  margin-top: 16px;
  color: var(--gy-color-muted);
  font-size: 16px;
  line-height: 1.5;
  text-align: center;
}
</style>
