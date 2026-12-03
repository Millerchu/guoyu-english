<template>
  <view class="home-screen">
    <view class="home-task">
      <view
        class="home-kicker-zone"
        data-testid="parent-entry-trigger"
        @longpress="revealParentEntry"
        @touchstart="startParentHold"
        @touchend="cancelParentHold"
        @touchcancel="cancelParentHold"
        @mousedown="startParentHold"
        @mouseup="cancelParentHold"
        @mouseleave="cancelParentHold"
      >
        <text class="home-kicker">{{ kickerText }}</text>
      </view>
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

      <view v-if="store.progress" class="home-rewards" data-testid="home-rewards" aria-live="polite">
        <text class="home-star-count">★ {{ store.progress.confirmedStars + store.progress.estimatedStars }} 颗星</text>
        <text v-if="store.progress.estimatedStars">含 {{ store.progress.estimatedStars }} 颗待确认</text>
        <text v-if="store.progress.stickerGranted" class="home-sticker">今日贴纸已获得</text>
      </view>

      <button class="home-start" data-testid="home-start-btn" :disabled="startDisabled" @click="onStart">
        {{ buttonLabel }}
      </button>

      <text v-if="hintText" class="home-hint" data-testid="home-hint" aria-live="polite">{{ hintText }}</text>
      <view v-if="connection.paired" class="home-actions">
        <PrimaryCandyButton label="点读绘本" variant="soft" test-id="home-book" @click="openBook" />
        <PrimaryCandyButton label="自然拼读" variant="soft" test-id="home-phonics" @click="openPhonics" />
        <PrimaryCandyButton label="我的奖励" variant="soft" test-id="home-rewards-entry" @click="openRewards" />
        <PrimaryCandyButton
          v-if="freePracticeAvailable && (!store.progress || store.progress.allRequiredCompleted)"
          label="自由复习"
          variant="soft"
          test-id="home-free-practice"
          @click="openFreePractice"
        />
        <picker
          v-if="connection.childIds.length > 1"
          :range="childLabels"
          :value="selectedChildIndex"
          :disabled="connection.syncing"
          @change="onSelectChild"
        >
          <text class="home-action">{{ childLabels[selectedChildIndex] }} · 切换</text>
        </picker>
        <PrimaryCandyButton
          v-if="store.progress?.steps['step-speak'].completed && store.progress.speakSkippedIds.length"
          label="补录跟读"
          variant="soft"
          test-id="home-speak-supplement"
          @click="openSpeakSupplement"
        />
        <PrimaryCandyButton
          v-if="store.progress"
          class="home-sync-action"
          label="同步学习记录"
          variant="soft"
          test-id="home-sync"
          :disabled="connection.syncing"
          @click="syncHome"
        />
        <view
          class="home-calendar-link"
          data-testid="home-calendar-link"
          @click="openCalendar"
        >
          <text class="home-calendar-text">查看本月学习日历</text>
        </view>
      </view>

      <view
        v-if="parentEntryVisible"
        class="home-parent-reveal"
        data-testid="parent-entry-reveal"
      >
        <text class="home-parent-reveal-link" data-testid="parent-entry-go" @click="openParentCenter">
          进入家长中心（需 PIN 验证）
        </text>
        <text class="home-parent-reveal-hide" @click="hideParentEntry">收起</text>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { onHide, onShow } from "@dcloudio/uni-app";
import PrimaryCandyButton from "../../components/PrimaryCandyButton.vue";
import { STEP_ROUTES, STEP_TITLES } from "../../learning/animals-lesson";
import { cachedFreePracticeMedia, currentFreePracticeScope, FREE_PRACTICE_ROUTE } from "../../learning/free-practice";
import { useConnectionStore } from "../../stores/connection";
import { useLearningStore } from "../../stores/learning";

const PARENT_LONG_PRESS_MS = 800;

const store = useLearningStore();
const connection = useConnectionStore();
const parentEntryVisible = ref(false);
const freePracticeAvailable = ref(false);
let practiceCheck = 0;

async function refreshFreePractice(): Promise<void> {
  const check = ++practiceCheck;
  freePracticeAvailable.value = false;
  try {
    const scope = currentFreePracticeScope();
    if (scope && await cachedFreePracticeMedia() && check === practiceCheck
        && currentFreePracticeScope()?.storageKey === scope.storageKey) {
      freePracticeAvailable.value = true;
    }
  } catch {
    // 浏览器可能清理了缓存，下次回首页再检查。
  }
}

watch(() => [connection.paired, connection.selectedChildId, connection.mediaReady], () => {
  void refreshFreePractice();
});
let parentHoldTimer: ReturnType<typeof setTimeout> | undefined;
const childLabels = computed(() => connection.childIds.map((_, index) => `儿童 ${index + 1}`));
const selectedChildIndex = computed(() => Math.max(0, connection.childIds.findIndex((id) => id === connection.selectedChildId)));
const startDisabled = computed(() => !store.progress && connection.syncing);
const hintText = computed(() => {
  if (store.loadError) return store.loadError;
  if (connection.syncing) return "正在同步学习记录…";
  if (connection.status) return connection.status;
  if (store.progress?.rejectedOutboxCount) return "有学习记录暂未获得服务确认，已保留在本机";
  if (!connection.paired) return "请家长使用配对码连接这台设备";
  return "";
});

const kickerText = computed(() => {
  if (!store.progress) {
    return "今日英语";
  }
  return `今日主题 · ${store.progress.lesson.themeNameZh} ${store.progress.lesson.themeNameEn}`;
});

const titleText = computed(() => {
  const state = store.progress;
  if (!state) {
    return connection.paired ? "动物课" : "欢迎来到果语";
  }
  if (state.allRequiredCompleted) {
    return "今日任务已完成";
  }
  for (const stepId of state.task.requiredStepIds) {
    if (!state.steps[stepId].completed) {
      return STEP_TITLES[stepId];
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
  return state.task.requiredStepIds.map((stepId, index) => {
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
    if (connection.syncing) return "正在准备";
    return connection.paired ? "获取今日任务" : "连接家庭设备";
  }
  if (state.allRequiredCompleted) {
    return "查看完成页";
  }
  const anyProgress =
    state.listenCompletedIds.length > 0 ||
    state.speakCompletedIds.length > 0 ||
    state.recognizeCompletedIds.length > 0 ||
    state.readCompletedIds.length > 0 ||
    state.gameCompleted;
  return anyProgress ? "继续学习" : "开始学习";
});

onShow(() => {
  parentEntryVisible.value = false;
  cancelParentHold();
  void store.refresh();
  void refreshFreePractice();
  connection.start();
});

onHide(() => {
  parentEntryVisible.value = false;
  cancelParentHold();
});

function startParentHold(): void {
  cancelParentHold();
  parentHoldTimer = setTimeout(() => {
    parentHoldTimer = undefined;
    revealParentEntry();
  }, PARENT_LONG_PRESS_MS);
}

function cancelParentHold(): void {
  if (parentHoldTimer !== undefined) {
    clearTimeout(parentHoldTimer);
    parentHoldTimer = undefined;
  }
}

function revealParentEntry(): void {
  cancelParentHold();
  parentEntryVisible.value = true;
}

function hideParentEntry(): void {
  parentEntryVisible.value = false;
}

function openParentCenter(): void {
  parentEntryVisible.value = false;
  uni.navigateTo({ url: "/pages/parent/index" });
}

function openFreePractice(): void {
  uni.navigateTo({ url: FREE_PRACTICE_ROUTE });
}

function openCalendar(): void {
  const childId = connection.selectedChildId;
  const query = childId !== null ? `?childId=${childId}` : "";
  uni.navigateTo({ url: `/pages/calendar/index${query}` });
}

async function onStart(): Promise<void> {
  if (!connection.paired) {
    uni.navigateTo({ url: "/pages/device/pair" });
    return;
  }
  if (!await store.refresh()) await connection.sync();
  if (store.nextRoute) uni.navigateTo({ url: store.nextRoute });
}

function openBook(): void {
  uni.navigateTo({ url: "/pages/book/index" });
}

function openPhonics(): void {
  uni.navigateTo({ url: "/pages/phonics/index" });
}

function openRewards(): void {
  uni.navigateTo({ url: "/pages/reward/index" });
}

function syncHome(): void {
  void connection.sync();
}

function openSpeakSupplement(): void {
  uni.navigateTo({ url: STEP_ROUTES["step-speak"] });
}

function onSelectChild(event: { detail: { value: string | number } }): void {
  const childId = connection.childIds[Number(event.detail.value)];
  if (childId !== undefined) void connection.selectChild(childId);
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

.home-kicker-zone {
  padding: 4px 10px;
  user-select: none;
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

.home-rewards {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 6px 10px;
  margin-top: 18px;
  color: var(--gy-color-muted);
  font-size: 14px;
}

.home-star-count, .home-sticker {
  padding: 6px 10px;
  border-radius: var(--gy-radius-pill);
  font-weight: 700;
}

.home-star-count {
  color: var(--gy-color-ink);
  background: var(--gy-color-warm-tint);
}

.home-sticker {
  color: var(--gy-color-ink);
  background: var(--gy-color-success-tint);
}

.home-actions {
  display: flex;
  width: 100%;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
}

.home-action {
  display: flex;
  min-height: 48px;
  align-items: center;
  color: var(--gy-color-ink);
  font-size: 15px;
  text-decoration: underline;
}

.home-sync-action {
  width: 100%;
}

.home-calendar-link {
  display: flex;
  min-height: 44px;
  align-items: center;
  justify-content: center;
  padding: 0 12px;
}

.home-calendar-text {
  color: var(--gy-color-muted);
  font-size: 15px;
  font-weight: 700;
  text-decoration: underline;
}

.home-parent-reveal {
  width: 100%;
  margin-top: 14px;
  padding: 10px 14px;
  box-sizing: border-box;
  border-radius: 16px;
  background: var(--gy-color-surface-soft);
  border: 1px dashed var(--gy-color-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.home-parent-reveal-link {
  color: var(--gy-color-ink);
  font-size: 14px;
  font-weight: 700;
  text-decoration: underline;
}

.home-parent-reveal-hide {
  color: var(--gy-color-muted);
  font-size: 13px;
}
</style>
