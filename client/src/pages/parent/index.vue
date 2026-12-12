<template>
  <view class="parent-page">
    <!-- PIN 验证门禁：长按只揭示入口，进入必须在线校验 PIN -->
    <view v-if="!parentStore.authenticated" class="parent-card" data-testid="parent-pin-gate">
      <text class="parent-kicker">家长验证</text>
      <text class="parent-title">进入家长中心</text>
      <text class="parent-desc">
        请输入 4–6 位家庭 PIN，验证通过后建立 15 分钟家长会话。离线状态下不能新建家长会话。
      </text>

      <view v-if="offlineNow" class="parent-banner is-warn" data-testid="parent-offline-banner">
        <text>当前设备离线，无法新建家长会话，请连接家庭局域网后再验证。</text>
      </view>

      <view v-if="!devicePaired" class="parent-banner is-warn" data-testid="parent-unpaired-banner">
        <text>当前设备尚未配对，请先用家长端生成的一次性配对码完成连接。</text>
      </view>

      <text class="parent-label">家长 PIN</text>
      <input
        v-model="pinInput"
        class="parent-pin-input"
        data-testid="parent-pin-input"
        aria-label="家长 PIN"
        type="number"
        :password="true"
        :maxlength="6"
        placeholder="输入 4–6 位数字 PIN"
        :disabled="parentStore.unlocking || !devicePaired"
        confirm-type="done"
        @confirm="submitPin"
      />

      <PrimaryCandyButton
        label="验证进入"
        test-id="parent-pin-submit"
        :disabled="!canSubmitPin"
        :loading="parentStore.unlocking"
        loading-label="正在验证…"
        @click="submitPin"
      />

      <PrimaryCandyButton
        v-if="!devicePaired"
        label="前往设备配对"
        variant="soft"
        test-id="parent-go-pair"
        @click="openPairPage"
      />

      <text v-if="parentStore.errorMessage" class="parent-feedback is-error" data-testid="parent-error" aria-live="polite">
        {{ parentStore.errorMessage }}
      </text>
      <text v-if="parentStore.noticeMessage" class="parent-feedback" data-testid="parent-notice" aria-live="polite">
        {{ parentStore.noticeMessage }}
      </text>
    </view>

    <!-- 已验证：家长今日概览 -->
    <view v-else class="parent-dashboard" data-testid="parent-dashboard">
      <view class="parent-card">
        <view class="parent-header">
          <view class="parent-header-text">
            <text class="parent-kicker">家长今日概览</text>
            <text class="parent-title">今日学习与设备</text>
          </view>
          <view class="parent-header-actions">
            <text class="parent-text-btn" data-testid="parent-refresh" @click="refreshAll">刷新</text>
            <text class="parent-text-btn" data-testid="parent-lock" @click="lockCenter">锁定退出</text>
          </view>
        </view>

        <text v-if="parentStore.errorMessage" class="parent-feedback is-error" data-testid="parent-error" aria-live="polite">
          {{ parentStore.errorMessage }}
        </text>
        <text v-if="parentStore.noticeMessage" class="parent-feedback" data-testid="parent-notice" aria-live="polite">
          {{ parentStore.noticeMessage }}
        </text>

        <view v-if="children.length > 1" class="parent-child-tabs" data-testid="parent-child-tabs">
          <view
            v-for="child in children"
            :key="child.childId"
            class="parent-child-tab"
            :class="{ 'is-active': child.childId === activeChild?.childId }"
            @click="parentStore.selectChild(child.childId)"
          >
            <text>{{ child.nickname }}</text>
          </view>
        </view>

        <view v-if="activeChild" class="parent-section" data-testid="parent-today-summary">
          <view class="parent-row">
            <text class="parent-section-title">{{ activeChild.nickname }} · {{ activeChild.learningDay }}</text>
            <text class="parent-pill" :class="{ 'is-done': activeChild.todayCompleted }">
              {{ activeChild.todayCompleted ? "今日已完成" : activeChild.todayTaskIssued ? "学习中" : "今日未领任务" }}
            </text>
          </view>
          <text class="parent-sub">时区：{{ activeChild.timezoneId }} · 贴纸：{{ activeChild.stickerGranted ? "已获得" : "未获得" }}</text>

          <view class="parent-metrics">
            <view class="parent-metric">
              <text class="parent-metric-val">{{ activeChild.confirmedStarsTotal }}</text>
              <text class="parent-metric-label">服务端累计确认星</text>
            </view>
            <view class="parent-metric">
              <text class="parent-metric-val">{{ activeChild.todayConfirmedStars }}</text>
              <text class="parent-metric-label">今日确认星</text>
            </view>
            <view class="parent-metric">
              <text class="parent-metric-val">{{ parentStore.pendingOutboxCount ?? "暂时无法读取" }}</text>
              <text class="parent-metric-label">本机待同步事件</text>
            </view>
          </view>

          <view v-if="activeChild.requiredStepIds.length" class="parent-step-list">
            <view
              v-for="stepId in activeChild.requiredStepIds"
              :key="stepId"
              class="parent-step-item"
              :class="{ 'is-done': activeChild.completedStepIds.includes(stepId) }"
            >
              <text>{{ stepTitle(stepId) }}</text>
              <text>{{ activeChild.completedStepIds.includes(stepId) ? "已完成" : "未完成" }}</text>
            </view>
          </view>

          <view class="parent-inline-actions">
            <PrimaryCandyButton
              label="查看学习报告"
              variant="soft"
              test-id="parent-open-reports"
              @click="openReports(activeChild.childId)"
            />
            <PrimaryCandyButton
              label="查看学习日历"
              variant="soft"
              test-id="parent-open-calendar"
              @click="openCalendar(activeChild.childId)"
            />
            <PrimaryCandyButton
              label="立即同步本机记录"
              variant="soft"
              test-id="parent-sync-now"
              :disabled="connection.syncing"
              @click="syncAndRefresh"
            />
          </view>
        </view>

        <view v-else class="parent-empty">
          <text>当前家庭尚无儿童档案。</text>
        </view>
      </view>

      <view v-if="recoverable.length" class="parent-card" data-testid="parent-recovery">
        <text class="parent-section-title">补回备份后的学习记录</text>
        <text class="parent-sub">{{ activeChild?.nickname }}在本机有 {{ recoverable.length }} 条记录可申请补回。</text>
        <text class="parent-sub">系统会逐条校验，已在服务端的记录只算一次。</text>
        <PrimaryCandyButton label="检查并补回" variant="soft" :loading="restoring"
          :disabled="connection.syncing" @click="confirmReplay" />
        <text v-if="replayMessage" class="parent-sub" role="status">{{ replayMessage }}</text>
      </view>
      <text v-else-if="replayMessage" class="parent-sub" role="status">{{ replayMessage }}</text>

      <!-- S13 跟读跳过录音汇总 -->
      <view v-if="activeChild" class="parent-card" data-testid="parent-speak-skips">
        <text class="parent-section-title">今日跟读录音跳过情况</text>
        <text class="parent-sub">
          共跳过 {{ activeChild.todaySkippedSpeakCount }} 句，待补录 {{ activeChild.todayPendingSpeakSupplementCount }} 句。
        </text>
        <view v-if="activeChild.todaySpeakSkips.length" class="parent-list">
          <view v-for="skip in activeChild.todaySpeakSkips" :key="skip.targetId" class="parent-list-row">
            <view class="parent-list-main">
              <text class="parent-list-title">{{ sentenceLabel(skip.targetId) }}</text>
              <text class="parent-list-sub">原因：{{ skipReasonLabel(skip.reason) }}</text>
            </view>
            <text class="parent-pill" :class="{ 'is-done': skip.supplemented }">
              {{ skip.supplemented ? "已补录" : "待补录" }}
            </text>
          </view>
        </view>
        <text v-else class="parent-sub">今日暂无跳过录音记录。</text>
      </view>

      <!-- 复用 S06 设备列表与撤销 -->
      <view class="parent-card" data-testid="parent-devices">
        <text class="parent-section-title">家庭设备管理</text>
        <text class="parent-sub">撤销后该设备将无法继续同步（服务端返回 DEVICE_REVOKED）。</text>
        <view v-if="devices.length" class="parent-list">
          <view
            v-for="device in devices"
            :key="device.deviceId"
            class="parent-list-row"
            :data-device-id="device.deviceId"
          >
            <view class="parent-list-main">
              <text class="parent-list-title">
                {{ device.deviceName || "未命名设备" }}
                {{ isCurrentDevice(device.deviceId) ? "（本机）" : "" }}
              </text>
              <text class="parent-list-sub">
                {{ device.platform }} · 绑定儿童数 {{ device.childIds.length }} · {{ device.revoked ? "已撤销" : "使用中" }}
              </text>
            </view>
            <text
              v-if="!device.revoked"
              class="parent-revoke-btn"
              :data-testid="`revoke-device-${device.deviceId}`"
              @click="confirmRevoke(device.deviceId, device.deviceName)"
            >
              {{ parentStore.revokingDeviceId === device.deviceId ? "撤销中…" : "撤销" }}
            </text>
            <text v-else class="parent-pill">已撤销</text>
          </view>
        </view>
        <text v-else class="parent-sub">暂无已配对设备。</text>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { onShow } from "@dcloudio/uni-app";
import { isClientOffline, isValidParentPin } from "../../api/parent";
import PrimaryCandyButton from "../../components/PrimaryCandyButton.vue";
import { ANIMALS_LESSON_V1, STEP_TITLES } from "../../learning/animals-lesson";
import { replayApprovedEntries, recoveryTransport } from "../../api/recovery";
import { learningRepository } from "../../repositories/platform";
import type { ReplayEntry } from "../../repositories/types";
import { pullScope } from "../../repositories/task-activity";
import { createSyncRunner } from "../../sync/sync-runner";
import { readDeviceSession } from "../../learning/device-session";
import { useConnectionStore } from "../../stores/connection";
import { useParentStore } from "../../stores/parent";

const parentStore = useParentStore();
const connection = useConnectionStore();
const pinInput = ref("");
const offlineNow = ref(false);
const devicePaired = ref(false);

const children = computed(() => parentStore.dashboard?.children ?? []);
const devices = computed(() => parentStore.dashboard?.devices ?? []);
const activeChild = computed(() => {
  const list = children.value;
  if (!list.length) return null;
  return list.find((item) => item.childId === parentStore.selectedChildId) ?? list[0];
});
const recoverable = ref<readonly ReplayEntry[]>([]);
const restoring = ref(false);
const replayMessage = ref("");

async function refreshReplayCandidates(): Promise<void> {
  const { streamEpoch, binding } = readDeviceSession();
  const child = activeChild.value?.childId;
  const parent = parentStore.activeSession();
  recoverable.value = [];
  if (!parent || !streamEpoch || !child || !binding?.childIds.includes(child)) return;
  try {
    const entries = await learningRepository.listReplayEntries([child], streamEpoch);
    if (parentStore.isCurrentSession(parent) && activeChild.value?.childId === child) recoverable.value = entries;
  } catch {
    if (parentStore.isCurrentSession(parent)) replayMessage.value = "暂时无法读取本机恢复记录";
  }
}

watch(() => [parentStore.authenticated, activeChild.value?.childId, connection.syncing], () => {
  if (!parentStore.authenticated) {
    recoverable.value = [];
    replayMessage.value = "";
  } else if (!connection.syncing) void refreshReplayCandidates();
});

function confirmReplay(): void {
  if (restoring.value || !recoverable.value.length) return;
  uni.showModal({
    title: "补回旧学习记录",
    content: `将校验并补回当前儿童在本机保存的 ${recoverable.value.length} 条记录，原有奖励只记一次。`,
    confirmText: "确认补回",
    success: ({ confirm }) => { if (confirm) void replay(); },
  });
}

async function replay(): Promise<void> {
  const { streamEpoch, binding } = readDeviceSession();
  const parent = parentStore.activeSession();
  const child = activeChild.value?.childId;
  const entries = recoverable.value;
  if (restoring.value || !parent || !streamEpoch || !binding || !child || !entries.length
      || !entries.every((entry) => entry.event.childId === child)) return;
  restoring.value = true;
  replayMessage.value = "";
  try {
    const accepted = await replayApprovedEntries(parent.parentToken, binding.deviceToken, streamEpoch, entries);
    const cursor = await learningRepository.readPullCursor(pullScope(streamEpoch, child));
    const runner = createSyncRunner(learningRepository, recoveryTransport(binding.deviceToken));
    await runner.pull({ childId: String(child), streamEpoch, cursor, limit: 100 });
    for (const row of accepted) await learningRepository.resolveReplay(row.eventId, streamEpoch, row.receipt);
    if (!parentStore.isCurrentSession(parent)) return;
    replayMessage.value = `已核对 ${accepted.length} 条，${entries.length - accepted.length} 条仍保留在本机。`;
    await parentStore.refreshDashboard(child);
    await refreshReplayCandidates();
  } catch {
    if (parentStore.isCurrentSession(parent)) replayMessage.value = "补回尚未完成，记录已保留，可稍后重试";
  } finally {
    restoring.value = false;
  }
}

const canSubmitPin = computed(() => (
  devicePaired.value && !offlineNow.value && isValidParentPin(pinInput.value.trim()) && !parentStore.unlocking
));

onShow(() => {
  offlineNow.value = isClientOffline();
  devicePaired.value = Boolean(readDeviceSession().binding);
  pinInput.value = "";
  if (parentStore.activeSession()) {
    void parentStore.refreshDashboard();
  }
});

async function submitPin(): Promise<void> {
  const candidate = pinInput.value.trim();
  pinInput.value = "";
  offlineNow.value = isClientOffline();
  if (!candidate) return;
  await parentStore.unlockWithPin(candidate);
  devicePaired.value = Boolean(readDeviceSession().binding);
}

async function refreshAll(): Promise<void> {
  offlineNow.value = isClientOffline();
  await parentStore.refreshDashboard();
  devicePaired.value = Boolean(readDeviceSession().binding);
}

async function syncAndRefresh(): Promise<void> {
  await connection.sync();
  await refreshAll();
}

function lockCenter(): void {
  pinInput.value = "";
  parentStore.lock("已锁定退出家长中心");
}

function openPairPage(): void {
  uni.navigateTo({ url: "/pages/device/pair" });
}

function openCalendar(childId: number): void {
  uni.navigateTo({ url: `/pages/calendar/index?childId=${childId}` });
}

function openReports(childId: number): void {
  uni.navigateTo({ url: `/pages/parent/reports?childId=${childId}` });
}

function isCurrentDevice(deviceId: string): boolean {
  const localId = readDeviceSession().binding?.deviceId ?? parentStore.dashboard?.currentDeviceId;
  return Boolean(localId && localId === deviceId);
}

function confirmRevoke(deviceId: string, deviceName: string | null): void {
  if (parentStore.revokingDeviceId !== null) return;
  const label = deviceName ? `「${deviceName}」` : "该设备";
  uni.showModal({
    title: "撤销设备",
    content: `撤销后${label}将立即停止同步，无法再推送学习记录，确认继续吗？`,
    confirmText: "确认撤销",
    cancelText: "取消",
    success: (result) => {
      if (result.confirm) {
        void parentStore.revokeDevice(deviceId).then(() => {
          devicePaired.value = Boolean(readDeviceSession().binding);
        });
      }
    },
  });
}

function stepTitle(stepId: string): string {
  if (stepId in STEP_TITLES) {
    return STEP_TITLES[stepId as keyof typeof STEP_TITLES];
  }
  return stepId;
}

function sentenceLabel(sentenceId: string): string {
  const found = ANIMALS_LESSON_V1.sentences.find((item) => item.sentenceId === sentenceId);
  return found ? found.textEn : sentenceId;
}

function skipReasonLabel(reason: string): string {
  if (reason === "MIC_PERMISSION_DENIED") return "未授予麦克风权限";
  if (reason === "MIC_UNAVAILABLE") return "设备麦克风不可用或当前环境不支持录音";
  return reason;
}
</script>

<style scoped>
.parent-page {
  min-height: 100vh;
  box-sizing: border-box;
  padding: var(--gy-space-page);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
}

.parent-dashboard {
  width: 100%;
  max-width: 520px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.parent-card {
  width: 100%;
  max-width: 520px;
  box-sizing: border-box;
  padding: 22px 20px;
  border-radius: var(--gy-radius-card);
  background: var(--gy-color-surface);
  border: 2px solid var(--gy-color-border);
  box-shadow: var(--gy-shadow-card);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.parent-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.parent-header-text {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.parent-header-actions {
  display: flex;
  gap: 12px;
  align-items: center;
}

.parent-text-btn {
  color: var(--gy-color-primary-deep);
  font-size: 15px;
  font-weight: 700;
}

.parent-kicker {
  color: var(--gy-color-muted);
  font-size: 14px;
  font-weight: 700;
}

.parent-title {
  color: var(--gy-color-ink);
  font-size: 26px;
  font-weight: 700;
  line-height: 1.3;
}

.parent-desc, .parent-sub {
  color: var(--gy-color-muted);
  font-size: 14px;
  line-height: 1.5;
}

.parent-label {
  color: var(--gy-color-ink);
  font-size: 15px;
  font-weight: 700;
}

.parent-pin-input {
  height: 52px;
  padding: 0 14px;
  border: 2px solid var(--gy-color-border);
  border-radius: 16px;
  background: var(--gy-color-canvas);
  color: var(--gy-color-ink);
  font-size: 20px;
  letter-spacing: 6px;
}

.parent-banner {
  padding: 10px 12px;
  border-radius: 14px;
  font-size: 14px;
  line-height: 1.5;
}

.parent-banner.is-warn {
  background: var(--gy-color-warm-tint);
  color: var(--gy-color-ink);
}

.parent-feedback {
  font-size: 14px;
  line-height: 1.5;
  color: var(--gy-color-ink);
}

.parent-feedback.is-error {
  color: var(--gy-color-record-deep);
  font-weight: 700;
}

.parent-child-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.parent-child-tab {
  padding: 8px 14px;
  border-radius: var(--gy-radius-pill);
  border: 2px solid var(--gy-color-border);
  background: var(--gy-color-canvas);
  color: var(--gy-color-ink);
  font-size: 14px;
  font-weight: 700;
}

.parent-child-tab.is-active {
  border-color: var(--gy-color-primary);
  background: var(--gy-color-surface-soft);
}

.parent-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.parent-section-title {
  color: var(--gy-color-ink);
  font-size: 18px;
  font-weight: 700;
}

.parent-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.parent-pill {
  padding: 4px 10px;
  border-radius: var(--gy-radius-pill);
  background: var(--gy-color-canvas);
  color: var(--gy-color-muted);
  font-size: 13px;
  font-weight: 700;
}

.parent-pill.is-done {
  background: var(--gy-color-success-tint);
  color: var(--gy-color-success-deep);
}

.parent-metrics {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
}

.parent-metric {
  padding: 12px 10px;
  border-radius: 16px;
  background: var(--gy-color-canvas);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.parent-metric-val {
  color: var(--gy-color-ink);
  font-size: 22px;
  font-weight: 700;
}

.parent-metric-label {
  color: var(--gy-color-muted);
  font-size: 12px;
  text-align: center;
}

.parent-step-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.parent-step-item {
  padding: 10px 12px;
  border-radius: 14px;
  background: var(--gy-color-canvas);
  display: flex;
  justify-content: space-between;
  font-size: 14px;
  color: var(--gy-color-ink);
}

.parent-step-item.is-done {
  background: var(--gy-color-success-tint);
}

.parent-inline-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 4px;
}

.parent-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.parent-list-row {
  padding: 12px;
  border-radius: 16px;
  background: var(--gy-color-canvas);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.parent-list-main {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1;
}

.parent-list-title {
  color: var(--gy-color-ink);
  font-size: 15px;
  font-weight: 700;
}

.parent-list-sub {
  color: var(--gy-color-muted);
  font-size: 13px;
}

.parent-revoke-btn {
  padding: 8px 14px;
  border-radius: var(--gy-radius-pill);
  background: var(--gy-color-record-tint);
  color: var(--gy-color-record-deep);
  font-size: 14px;
  font-weight: 700;
}

.parent-empty {
  padding: 16px 0;
  color: var(--gy-color-muted);
  font-size: 14px;
}
</style>
