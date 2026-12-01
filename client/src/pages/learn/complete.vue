<template>
  <view class="complete-page">
    <view v-if="store.loading && !store.progress" class="complete-card">
      <text class="complete-desc">正在确认学习进度...</text>
    </view>

    <view v-else-if="!store.progress" class="complete-card" data-testid="complete-missing-task">
      <text class="complete-title">还没有准备今日任务</text>
      <text class="complete-desc">{{ store.loadError ?? "请回到首页确认今日任务后再继续学习。" }}</text>
      <PrimaryCandyButton label="回到首页" test-id="complete-back-home" @click="goHome" />
    </view>

    <view v-else-if="!store.progress.allRequiredCompleted" class="complete-card" data-testid="complete-incomplete">
      <text class="complete-kicker">还差一点点</text>
      <text class="complete-title">今日任务还没全部完成</text>
      <text class="complete-desc">先完成剩下的学习步骤，再回来领取完成页面吧。</text>

      <view class="summary-list">
        <view v-for="step in stepSummary" :key="step.stepId" class="summary-row" :class="{ 'is-done': step.completed }">
          <text class="summary-mark">{{ step.completed ? "✓" : "…" }}</text>
          <text class="summary-name">{{ step.title }}</text>
          <text class="summary-count">{{ step.done }}/{{ step.total }}</text>
        </view>
      </view>

      <PrimaryCandyButton label="继续学习" variant="primary" test-id="complete-continue-btn" @click="continueLearning" />
    </view>

    <view v-else class="complete-card is-celebration" data-testid="complete-success-card">
      <view class="celebration-badge">
        <text class="celebration-badge-text">✓</text>
      </view>
      <text class="complete-kicker">{{ store.progress.lesson.themeNameZh }} · {{ store.progress.lesson.themeNameEn }}</text>
      <text class="complete-title" data-testid="complete-title">今日学习完成啦</text>
      <text class="complete-desc">{{ completionDescription }}</text>

      <view class="summary-list" data-testid="complete-summary-list">
        <view v-for="step in stepSummary" :key="step.stepId" class="summary-row is-done">
          <text class="summary-mark">✓</text>
          <text class="summary-name">{{ step.title }}</text>
          <text class="summary-count">{{ step.done }}/{{ step.total }}</text>
        </view>
      </view>

      <view class="local-note" data-testid="complete-local-note">
        <text v-if="store.progress.pendingOutboxCount" class="local-note-text">
          本机已记录 {{ store.progress.pendingOutboxCount }} 条待同步学习记录，联网同步后会更新最终星星与贴纸。
        </text>
        <text v-else-if="store.progress.stickerGranted" class="local-note-text">今日贴纸已获得。</text>
        <text v-else-if="store.progress.rejectedOutboxCount" class="local-note-text">有学习记录待核对，已保留在本机。</text>
        <text v-else class="local-note-text">正在确认今日奖励。</text>
      </view>

      <PrimaryCandyButton label="回到首页" variant="success" test-id="complete-home-btn" @click="goHome" />
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, onMounted } from "vue";
import { onShow } from "@dcloudio/uni-app";
import PrimaryCandyButton from "../../components/PrimaryCandyButton.vue";
import { HOME_ROUTE, STEP_TITLES } from "../../learning/animals-lesson";
import { useConnectionStore } from "../../stores/connection";
import { useLearningStore } from "../../stores/learning";

const store = useLearningStore();
const connection = useConnectionStore();

const completionDescription = computed(() => {
  const count = store.progress?.task.requiredStepIds.length ?? 0;
  if (count >= 5) {
    return "已完成今天动物课的听、说、认、读、玩五步！";
  }
  return "已完成今天动物课的听、说、认三步！";
});

const stepSummary = computed(() => {
  const state = store.progress;
  if (!state) {
    return [];
  }
  return state.task.requiredStepIds.map((stepId) => {
    const summary = state.steps[stepId];
    return {
      stepId,
      title: STEP_TITLES[stepId],
      done: summary.completedTargetIds.length,
      total: summary.totalItems,
      completed: summary.completed,
    };
  });
});

onMounted(() => {
  void store.refresh();
});

onShow(() => {
  void store.refresh();
  void connection.sync();
});

function continueLearning(): void {
  const route = store.nextRoute ?? HOME_ROUTE;
  uni.redirectTo({ url: route });
}

function goHome(): void {
  uni.reLaunch({ url: HOME_ROUTE });
}
</script>

<style scoped>
.complete-page {
  box-sizing: border-box;
  min-height: 100vh;
  padding: 36px var(--gy-space-page);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.complete-card {
  width: 100%;
  max-width: 400px;
  padding: 30px 24px;
  box-sizing: border-box;
  border-radius: var(--gy-radius-card);
  background-color: var(--gy-color-surface);
  border: 3px solid var(--gy-color-border);
  box-shadow: var(--gy-shadow-card);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
}

.complete-card.is-celebration {
  border-color: var(--gy-color-success);
}

.celebration-badge {
  width: 76px;
  height: 76px;
  border-radius: 50%;
  background: linear-gradient(180deg, var(--gy-color-success-soft) 0%, var(--gy-color-success) 100%);
  box-shadow: 0 6px 0 var(--gy-color-success-deep);
  display: flex;
  align-items: center;
  justify-content: center;
}

.celebration-badge-text {
  color: var(--gy-color-on-primary);
  font-size: 40px;
  font-weight: 800;
}

.complete-kicker {
  color: var(--gy-color-muted);
  font-size: 16px;
  font-weight: 700;
}

.complete-title {
  color: var(--gy-color-ink);
  font-size: var(--gy-font-title);
  font-weight: 800;
  text-align: center;
}

.complete-desc {
  color: var(--gy-color-muted);
  font-size: 17px;
  line-height: 1.5;
  text-align: center;
}

.summary-list {
  width: 100%;
  margin: 6px 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.summary-row {
  width: 100%;
  box-sizing: border-box;
  padding: 12px 16px;
  border-radius: 18px;
  background-color: var(--gy-color-canvas);
  border: 2px solid var(--gy-color-border);
  display: flex;
  align-items: center;
  gap: 12px;
}

.summary-row.is-done {
  background-color: var(--gy-color-success-tint);
  border-color: var(--gy-color-success);
}

.summary-mark {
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

.summary-row.is-done .summary-mark {
  background-color: var(--gy-color-success);
  color: var(--gy-color-on-primary);
}

.summary-name {
  flex: 1;
  color: var(--gy-color-ink);
  font-size: 18px;
  font-weight: 700;
}

.summary-count {
  color: var(--gy-color-success-deep);
  font-size: 16px;
  font-weight: 700;
}

.local-note {
  width: 100%;
  box-sizing: border-box;
  padding: 12px 14px;
  border-radius: 16px;
  background-color: var(--gy-color-surface-soft);
}

.local-note-text {
  color: var(--gy-color-muted);
  font-size: 14px;
  line-height: 1.5;
  text-align: center;
}
</style>
