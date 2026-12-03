<template>
  <view class="report-page">
    <view class="report-sheet">
      <view v-if="allowed" class="report-tabs" aria-label="报告周期">
        <button class="report-control" :class="{ active: period === 'weekly' }" :aria-pressed="period === 'weekly'"
          data-testid="report-weekly" @click="selectPeriod('weekly')">周报</button>
        <button class="report-control" :class="{ active: period === 'monthly' }" :aria-pressed="period === 'monthly'"
          data-testid="report-monthly" @click="selectPeriod('monthly')">月报</button>
      </view>

      <view v-if="report" class="report-overview" data-testid="parent-report">
        <view class="report-period">
          <button class="report-control report-arrow" aria-label="上一个周期" data-testid="report-previous"
            :disabled="previous === null" @click="moveTo(previous)">‹</button>
          <view class="report-period-center">
            <text v-if="nickname" class="report-child">{{ nickname }}</text>
            <text class="report-dates" data-testid="report-window">{{ windowLabel }}</text>
          </view>
          <button class="report-control report-arrow" aria-label="下一个周期" data-testid="report-next"
            :disabled="next === null" @click="moveTo(next)">›</button>
        </view>

        <view class="report-days-header">
          <text class="report-progress" data-testid="report-completed">{{ report.completedDayCount }} / {{ report.days.length }} 天</text>
          <text>已完成学习</text>
        </view>
        <view class="report-grid" data-testid="report-days">
          <text v-for="day in weekdays" :key="day" class="report-weekday">{{ day }}</text>
          <view v-for="index in leadingBlanks" :key="`blank-${index}`" aria-hidden="true" />
          <view v-for="day in report.days" :key="day.learningDay" class="report-day" :class="{ done: day.completed }"
            :aria-label="`${day.learningDay} ${day.completed ? '已完成' : '未打卡'}`"
            :data-day="day.learningDay" :data-completed="String(day.completed)">
            <text>{{ Number(day.learningDay.slice(-2)) }}</text>
            <text v-if="day.completed" aria-hidden="true">✓</text>
          </view>
        </view>
      </view>

      <template v-if="report">
        <view class="report-card">
          <text class="report-heading">学习摘要</text>
          <view class="report-metrics">
            <view v-for="metric in metrics" :key="metric.label" class="report-stat">
              <text class="report-value" :data-testid="metric.testId">{{ metric.value }}</text>
              <text>{{ metric.label }}</text>
            </view>
          </view>
          <text class="report-note">连续学习截至 {{ report.streakAsOfDay }}</text>
        </view>

        <view class="report-card" data-testid="report-skips">
          <text class="report-heading">跟我说</text>
          <view class="report-skip-title">
            <text>跳过 {{ report.speakSkips.skippedCount }} 次</text>
            <text>待补录 {{ report.speakSkips.pendingSupplementCount }} 次</text>
          </view>
          <view v-if="report.speakSkips.skippedCount" class="report-reasons">
            <text>麦克风未授权 {{ report.speakSkips.microphonePermissionDeniedCount }} 次</text>
            <text>麦克风不可用 {{ report.speakSkips.microphoneUnavailableCount }} 次</text>
          </view>
        </view>
      </template>

      <view v-else class="report-card report-status" data-testid="report-status" aria-live="polite">
        <text>{{ loading ? "正在加载学习报告…" : message }}</text>
        <PrimaryCandyButton v-if="!loading" :label="allowed ? '重试' : '返回家长中心'" variant="soft"
          test-id="report-retry" @click="allowed ? load() : openParent()" />
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef, watch } from "vue";
import { onHide, onLoad, onShow, onUnload } from "@dcloudio/uni-app";
import { formatCalendarMonthLabel } from "../../api/calendar";
import { devicePlatform, platformApiOptions } from "../../api/device-learning";
import { DeviceRevokedError, NetworkError, SyncRejectedError } from "../../api/errors";
import { isClientOffline, isParentSessionActive } from "../../api/parent";
import { adjacentReportPeriod, fetchParentReport, type ParentLearningReport, type ReportPeriod } from "../../api/parent-reports";
import PrimaryCandyButton from "../../components/PrimaryCandyButton.vue";
import { useParentStore } from "../../stores/parent";

const weekdays = ["一", "二", "三", "四", "五", "六", "日"] as const;
const parent = useParentStore();
const childId = ref<number | null>(null);
const period = ref<ReportPeriod>("weekly");
const selection = ref<string | null>(null);
const report = shallowRef<ParentLearningReport | null>(null);
const allowed = ref(false);
const loading = ref(false);
const message = ref("请先在家长中心验证 PIN");
const nickname = computed(() => parent.dashboard?.children.find((child) => child.childId === childId.value)?.nickname);
const previous = computed(() => report.value && adjacentReportPeriod(period.value, report.value.periodStart, -1));
const next = computed(() => report.value && adjacentReportPeriod(period.value, report.value.periodStart, 1));
const windowLabel = computed(() => {
  if (!report.value) return "";
  const { periodStart, periodEnd } = report.value;
  return period.value === "weekly" ? `${periodStart} 至 ${periodEnd}` : formatCalendarMonthLabel(periodStart.slice(0, 7));
});
const leadingBlanks = computed(() => report.value
  ? (new Date(`${report.value.periodStart}T00:00:00Z`).getUTCDay() + 6) % 7 : 0);

const metrics = computed(() => {
  const data = report.value;
  if (!data) return [];
  return [
    { label: "完成课程", value: `${data.completedCourseCount} 节`, testId: "report-courses" },
    { label: "首次读完绘本", value: `${data.firstReadBookCount} 本`, testId: "report-books" },
    { label: "连续学习", value: `${data.consecutiveDays} 天`, testId: "report-streak" },
    { label: "当前熟悉词汇", value: `${data.currentFamiliarWordCount} 个`, testId: "report-words" },
    { label: "有效学习时长", value: formatDuration(data.activeDurationSec), testId: "report-duration" },
  ];
});

let active = false;
let generation = 0;
let expiryTimer: ReturnType<typeof setTimeout> | undefined;

function formatDuration(seconds: number | null): string {
  if (seconds === null) return "暂无数据";
  return seconds < 60 ? `${seconds} 秒` : `${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒`;
}

function deny(text: string): void {
  generation += 1;
  report.value = null;
  allowed.value = false;
  loading.value = false;
  message.value = text;
}

async function load(): Promise<void> {
  const requestId = ++generation;
  const session = parent.session;
  const target = childId.value;
  report.value = null;
  if (!session || !isParentSessionActive(session)) {
    deny("请先在家长中心验证 PIN");
    return;
  }
  if (target === null) {
    deny("请从家长中心选择儿童");
    return;
  }
  allowed.value = true;
  message.value = "";
  if (isClientOffline()) {
    loading.value = false;
    message.value = "连接家庭服务后可查看学习报告";
    return;
  }
  const current = (): boolean => active && requestId === generation && parent.session?.parentToken === session.parentToken;
  loading.value = true;
  try {
    const data = await fetchParentReport(target, period.value, selection.value,
      platformApiOptions(devicePlatform(), session.parentToken));
    if (current() && isParentSessionActive(session)) report.value = data;
  } catch (error) {
    if (!current()) return;
    if (error instanceof DeviceRevokedError
        || (error instanceof SyncRejectedError && error.reason === "INVALID_ARGUMENT")) {
      deny("请返回家长中心重新验证并选择儿童");
      parent.lock();
    } else {
      message.value = error instanceof NetworkError ? "暂时连不上家庭服务" : "暂时无法加载学习报告";
    }
  } finally {
    if (current()) loading.value = false;
  }
}

function selectPeriod(nextPeriod: ReportPeriod): void {
  if (period.value === nextPeriod) return;
  period.value = nextPeriod;
  selection.value = null;
  void load();
}

function moveTo(nextSelection: string | null): void {
  if (nextSelection === null) return;
  selection.value = nextSelection;
  void load();
}

function openParent(): void {
  const stack = getCurrentPages();
  if (stack[stack.length - 2]?.route === "pages/parent/index") {
    uni.navigateBack();
  } else {
    uni.redirectTo({ url: "/pages/parent/index" });
  }
}

function hide(): void {
  active = false;
  generation += 1;
  report.value = null;
  clearTimeout(expiryTimer);
}

onLoad((query) => {
  const raw = query?.childId;
  const id = typeof raw === "string" && /^\d+$/.test(raw) ? Number(raw) : NaN;
  childId.value = Number.isSafeInteger(id) && id > 0 ? id : null;
});
onShow(() => {
  active = true;
  clearTimeout(expiryTimer);
  if (parent.session && isParentSessionActive(parent.session)) {
    expiryTimer = setTimeout(() => {
      deny("家长会话已过期，请重新验证 PIN");
      parent.lock();
    }, Date.parse(parent.session.expiresAt) - Date.now());
  }
  void load();
});
watch(() => parent.session?.parentToken, () => {
  if (active && allowed.value) deny("请先在家长中心验证 PIN");
});
onHide(hide);
onUnload(hide);
</script>

<style scoped>
.report-page { box-sizing: border-box; min-height: 100vh; padding: 16px clamp(12px, 4vw, 28px) 28px; color: var(--gy-color-ink); }
.report-sheet { display: grid; gap: 14px; max-width: 600px; margin-inline: auto; }
.report-tabs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; padding: 4px; background: var(--gy-color-surface-soft); border-radius: 18px; }
.report-control { min-height: 48px; margin: 0; padding: 0 6px; border: 0; border-radius: 14px; font: 700 16px/1.25 var(--gy-font-family); color: var(--gy-color-ink); background: transparent; }
.report-control::after { border: 0; }
.report-control.active { background: var(--gy-color-surface); box-shadow: 0 2px 5px #3d2c2915; }
.report-overview, .report-card { padding: clamp(12px, 4vw, 22px); border: 1px solid var(--gy-color-border); border-radius: 22px; background: var(--gy-color-surface); }
.report-period { display: grid; grid-template-columns: 48px minmax(0, 1fr) 48px; gap: 6px; align-items: center; }
.report-arrow { font-size: 28px; background: var(--gy-color-surface-soft); }
.report-period-center { display: flex; flex-direction: column; gap: 4px; text-align: center; }
.report-child, .report-note, .report-weekday { color: #70564d; font-size: 13px; }
.report-dates { font-size: clamp(12px, 3.7vw, 17px); font-weight: 750; }
.report-days-header { display: flex; align-items: baseline; gap: 10px; margin: 18px 0 10px; color: #4b4038; font-size: 14px; }
.report-progress { color: #204e3c; font-size: 24px; font-weight: 800; font-variant-numeric: tabular-nums; }
.report-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 5px; text-align: center; }
.report-weekday { padding-block: 4px; }
.report-day { display: flex; align-items: center; justify-content: center; gap: 2px; min-height: 34px; border-radius: 10px; background: #fbf6f2; font-size: 13px; }
.report-day.done { background: #dff3e7; color: #20583c; font-weight: 750; }
.report-heading { display: block; margin-bottom: 12px; font-size: 18px; font-weight: 800; }
.report-metrics { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 12px; }
.report-stat { display: grid; gap: 3px; padding-block: 8px; border-bottom: 1px solid #f4e7da; color: #70564d; font-size: 13px; }
.report-value { font-size: 18px; font-weight: 750; color: var(--gy-color-ink); }
.report-note { display: block; margin-top: 12px; }
.report-skip-title { display: flex; gap: 10px 20px; flex-wrap: wrap; font-size: 15px; font-weight: 700; }
.report-reasons { display: grid; gap: 5px; margin-top: 10px; color: #70564d; font-size: 13px; }
.report-status { display: grid; gap: 12px; }
</style>
