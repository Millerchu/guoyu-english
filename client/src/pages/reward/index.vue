<template>
  <view class="reward-page">
    <view v-if="activity" class="reward-sheet">
      <view class="reward-stars">
        <view class="reward-stars-top">
          <view class="reward-star-medallion" aria-hidden="true">★</view>
          <view class="reward-stars-main">
            <text class="reward-label">累计星星</text>
            <text class="reward-total" data-testid="reward-total" aria-live="polite">{{ total }} 颗</text>
          </view>
        </view>
        <view class="reward-breakdown">
          <view class="reward-stat">
            <text>已确认</text>
            <text class="reward-stat-value" data-testid="reward-confirmed">{{ activity.confirmedStars }}</text>
          </view>
          <view class="reward-stat">
            <text>待确认</text>
            <text class="reward-stat-value" data-testid="reward-estimated">{{ activity.estimatedStars }}</text>
          </view>
        </view>
      </view>

      <view class="reward-badges">
        <view class="reward-heading">
          <text class="reward-section-title">连续学习徽章</text>
          <text v-if="streak" class="reward-streak" data-testid="reward-streak">
            连续 {{ streak.consecutiveDays }} 天
          </text>
        </view>
        <view class="reward-grid">
          <view
            v-for="badge in badges" :key="badge.milestone" class="reward-badge"
            :class="{ 'is-awarded': badge.awarded }" :data-milestone="badge.milestone" data-testid="reward-badge"
          >
            <view class="reward-medal" aria-hidden="true"><text>{{ badge.awarded ? "✓" : "☆" }}</text></view>
            <text class="reward-milestone">{{ badge.milestone }} 天</text>
            <text class="reward-badge-status">{{ badge.label }}</text>
          </view>
        </view>
        <text v-if="streak" class="reward-date">截至 {{ streak.asOfLearningDay }}</text>
        <text v-else class="reward-date">连接家庭服务后可查看徽章进度</text>
      </view>
    </view>
    <view v-else class="reward-sheet reward-empty">
      <text class="reward-section-title">我的奖励</text>
      <text class="reward-date" aria-live="polite">{{ status || "正在读取奖励…" }}</text>
      <PrimaryCandyButton v-if="status" label="再试一次" variant="soft" test-id="reward-retry" @click="load" />
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef, watch } from "vue";
import { onHide, onShow, onUnload } from "@dcloudio/uni-app";
import { devicePlatform, platformApiOptions } from "../../api/device-learning";
import { DeviceRevokedError } from "../../api/errors";
import {
  cacheStreak, fetchStreakSnapshot, newestStreak, readCachedStreak, STREAK_MILESTONES, type StreakSnapshot,
} from "../../api/rewards";
import PrimaryCandyButton from "../../components/PrimaryCandyButton.vue";
import { readDeviceSession } from "../../learning/device-session";
import { learningRepository } from "../../repositories/platform";
import type { RewardActivity } from "../../repositories/types";
import { useConnectionStore } from "../../stores/connection";

interface RewardScope {
  readonly childId: number;
  readonly streamEpoch: string | null;
  readonly deviceToken: string;
}

const connection = useConnectionStore();
const activity = shallowRef<RewardActivity | null>(null);
const directStreak = shallowRef<StreakSnapshot | null>(null);
const status = ref("");
const total = computed(() => (activity.value?.confirmedStars ?? 0) + (activity.value?.estimatedStars ?? 0));
const streak = computed(() => newestStreak(activity.value?.streak ?? null, directStreak.value));
const badges = computed(() => STREAK_MILESTONES.map((milestone) => {
  const awarded = streak.value?.awards.some((award) => award.milestone === milestone) ?? false;
  const remaining = milestone - (streak.value?.consecutiveDays ?? 0);
  const label = awarded ? "已获得" : streak.value && remaining > 0 ? `再学 ${remaining} 天解锁` : "待解锁";
  return { milestone, awarded, label };
}));

let visible = false;
let reading = 0;
let opening = 0;
let loading = false;
let displayedScope: RewardScope | null = null;

function readScope(): RewardScope | null {
  const { binding, selectedChildId, streamEpoch } = readDeviceSession();
  return binding && selectedChildId !== null
    ? { childId: selectedChildId, streamEpoch, deviceToken: binding.deviceToken } : null;
}

function sameScope(first: RewardScope | null, second: RewardScope | null): boolean {
  return first?.childId === second?.childId && first?.streamEpoch === second?.streamEpoch
    && first?.deviceToken === second?.deviceToken;
}

async function readLocal(): Promise<RewardScope | null> {
  const generation = ++reading;
  try {
    const scope = readScope();
    if (!sameScope(scope, displayedScope)) {
      activity.value = null;
      directStreak.value = scope?.streamEpoch ? readCachedStreak(scope.childId, scope.streamEpoch) : null;
      displayedScope = scope;
    }
    if (!scope) {
      status.value = "请先连接家庭设备";
      return null;
    }
    const result = await learningRepository.readRewards(scope.childId, scope.streamEpoch ?? undefined);
    if (!visible || generation !== reading || !sameScope(scope, readScope())) return null;
    activity.value = result;
    status.value = "";
    return scope;
  } catch {
    if (visible && generation === reading) {
      activity.value = null;
      directStreak.value = null;
      displayedScope = null;
      status.value = "暂时无法读取奖励，请再试一次";
    }
    return null;
  }
}

async function load(syncBeforeRead = true): Promise<void> {
  const generation = ++opening;
  const active = (): boolean => visible && generation === opening;
  status.value = "";
  loading = true;
  try {
    let scope = await readLocal();
    if (!active() || !scope) return;
    if (syncBeforeRead) {
      await connection.sync();
      if (!active()) return;
      scope = await readLocal();
    }
    if (!active() || !scope?.streamEpoch) return;
    try {
      const current = await fetchStreakSnapshot(scope.childId, scope.streamEpoch,
        platformApiOptions(devicePlatform(), scope.deviceToken));
      if (!active() || !sameScope(scope, readScope())) return;
      directStreak.value = newestStreak(directStreak.value, current);
      cacheStreak(scope.childId, scope.streamEpoch, current);
    } catch (error) {
      // 连续天数取最近一次权威快照，离线也保留已确认的徽章。
      if (active() && error instanceof DeviceRevokedError && sameScope(scope, displayedScope)) {
        activity.value = null;
        directStreak.value = null;
        displayedScope = null;
        status.value = "请家长重新连接家庭设备";
      }
    }
  } finally {
    if (generation === opening) loading = false;
  }
}

watch(() => [connection.selectedChildId, connection.syncing] as const, ([child, syncing], [priorChild, wasSyncing]) => {
  if (!visible) return;
  if (child !== priorChild) {
    void load();
  } else if (!syncing && wasSyncing && !loading) {
    void load(false);
  }
});

function hide(): void {
  visible = false;
  loading = false;
  reading += 1;
  opening += 1;
}

onShow(() => {
  visible = true;
  void load();
});
onHide(hide);
onUnload(hide);
</script>

<style scoped>
.reward-page {
  min-height: 100vh;
  padding: 20px clamp(12px, 4vw, 24px) 32px;
  box-sizing: border-box;
  background: var(--gy-color-canvas);
  color: var(--gy-color-ink);
}

.reward-sheet {
  max-width: 500px;
  margin: 0 auto;
}

.reward-stars {
  padding: clamp(16px, 5vw, 24px);
  border: 1px solid #ebc786;
  border-radius: var(--gy-radius-card);
  background: #fff1ce;
  box-shadow: 0 5px #f2deaf;
}

.reward-stars-top, .reward-heading, .reward-stat {
  display: flex;
  align-items: center;
  gap: 12px;
}

.reward-star-medallion, .reward-medal {
  flex: none;
  display: grid;
  place-items: center;
  border-radius: 50%;
  font-weight: 800;
}

.reward-star-medallion {
  width: clamp(68px, 22vw, 100px);
  aspect-ratio: 1;
  box-sizing: border-box;
  border: 4px solid #ffdf8d;
  background: #ffd065;
  box-shadow: inset 0 -4px #ecaa45;
  color: #71351c;
  font-size: clamp(42px, 13vw, 62px);
  line-height: 1;
}

.reward-stars-main { display: grid; gap: 3px; min-width: 0; }
.reward-label { font-size: var(--gy-font-caption); font-weight: 700; }
.reward-total { font-size: clamp(28px, 9vw, 48px); font-weight: 800; line-height: 1.08; overflow-wrap: anywhere; }

.reward-breakdown, .reward-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.reward-breakdown { margin-top: 16px; }

.reward-stat {
  justify-content: space-between;
  flex-wrap: wrap;
  padding: 8px 12px;
  border-radius: 14px;
  background: #fff9e9;
  color: #694a37;
  font-size: 15px;
}

.reward-stat-value { color: var(--gy-color-ink); font-size: 18px; font-weight: 800; overflow-wrap: anywhere; }
.reward-badges { margin-top: 25px; }
.reward-heading { justify-content: space-between; flex-wrap: wrap; margin-bottom: 12px; }
.reward-section-title { font-size: var(--gy-font-subtitle); font-weight: 800; }
.reward-streak { font-size: 16px; font-weight: 700; }

.reward-badge {
  min-height: 132px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  box-sizing: border-box;
  padding: 9px 5px;
  border: 2px solid var(--gy-color-border);
  border-radius: 18px;
  background: var(--gy-color-surface);
}

.reward-medal {
  width: 45px;
  height: 45px;
  border: 2px solid #e7d4c8;
  background: #fcf2e9;
  color: #765d53;
  font-size: 29px;
}

.reward-badge.is-awarded { border-color: #dcb067; background: #fff8e0; }
.reward-badge.is-awarded .reward-medal { border-color: #ecad42; background: #ffdf82; color: #71351c; }
.reward-milestone { font-weight: 800; font-size: 19px; }
.reward-badge-status, .reward-date { color: #71554b; font-size: 15px; }
.reward-date { display: block; margin-top: 10px; }

.reward-empty {
  display: grid;
  gap: 12px;
  padding: 20px;
  border: 2px solid var(--gy-color-border);
  border-radius: var(--gy-radius-card);
  background: var(--gy-color-surface);
}
</style>
