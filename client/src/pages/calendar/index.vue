<template>
  <view class="calendar-page">
    <view class="calendar-card" data-testid="learning-calendar">
      <text class="calendar-kicker">学习日历</text>
      <view class="calendar-nav">
        <text class="calendar-nav-btn" data-testid="calendar-prev-month" @click="changeMonth(-1)">上一月</text>
        <text class="calendar-month-title" data-testid="calendar-month-label">{{ monthLabel }}</text>
        <text class="calendar-nav-btn" data-testid="calendar-next-month" @click="changeMonth(1)">下一月</text>
      </view>

      <view class="calendar-summary" data-testid="calendar-summary">
        <text class="calendar-summary-count">本月已完成 {{ completedDayCount }} 天</text>
        <text class="calendar-summary-zone">归属时区：{{ timezoneId }}</text>
      </view>

      <view class="calendar-weekdays">
        <text v-for="dayName in WEEKDAYS" :key="dayName" class="calendar-weekday">{{ dayName }}</text>
      </view>

      <view class="calendar-grid" data-testid="calendar-grid">
        <view
          v-for="cell in gridCells"
          :key="cell.key"
          class="calendar-cell"
          :class="{ 'is-blank': cell.dayNumber === null, 'is-completed': cell.completed }"
          :data-day="cell.learningDay ?? ''"
        >
          <text v-if="cell.dayNumber !== null" class="calendar-cell-num">{{ cell.dayNumber }}</text>
          <text v-if="cell.completed" class="calendar-cell-mark">✓</text>
        </view>
      </view>

      <text class="calendar-footnote">
        完成当日全部必做学习步骤后自动记录，不设独立签到按钮。
      </text>

      <text v-if="loading" class="calendar-status" data-testid="calendar-loading">正在加载本月学习日历…</text>
      <view v-else-if="errorMessage" class="calendar-error" data-testid="calendar-error">
        <text class="calendar-error-text">{{ errorMessage }}</text>
        <PrimaryCandyButton label="重新加载" variant="soft" test-id="calendar-retry" @click="loadMonth" />
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { onHide, onLoad, onShow } from "@dcloudio/uni-app";
import {
  buildCalendarMonthGrid,
  createLearningCalendarApi,
  formatCalendarMonth,
  formatCalendarMonthLabel,
  shiftCalendarMonth,
  type LearningCalendarMonth,
} from "../../api/calendar";
import { devicePlatform, platformApiOptions } from "../../api/device-learning";
import { DeviceRevokedError, NetworkError } from "../../api/errors";
import PrimaryCandyButton from "../../components/PrimaryCandyButton.vue";
import { readDeviceSession } from "../../learning/device-session";
import { useParentStore } from "../../stores/parent";

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"] as const;
const DEFAULT_TIMEZONE = "Asia/Shanghai";

const parentStore = useParentStore();
const routeChildId = ref<number | null>(null);
const activeMonth = ref(formatCalendarMonth(new Date(), DEFAULT_TIMEZONE));
const calendarData = ref<LearningCalendarMonth | null>(null);
const loading = ref(false);
const errorMessage = ref("");
let active = false;
let requestId = 0;
let usedParentSession = false;

const monthLabel = computed(() => formatCalendarMonthLabel(activeMonth.value));
const timezoneId = computed(() => calendarData.value?.timezoneId ?? DEFAULT_TIMEZONE);
const completedDayCount = computed(() => calendarData.value?.completedDayCount ?? 0);
const gridCells = computed(() => buildCalendarMonthGrid(activeMonth.value, calendarData.value?.completedDays ?? []));

onLoad((query) => {
  const raw = query?.childId;
  const parsed = typeof raw === "string" ? Number(raw) : NaN;
  if (Number.isSafeInteger(parsed) && parsed >= 1) {
    routeChildId.value = parsed;
  }
});

onShow(() => {
  active = true;
  void loadMonth();
});
onHide(() => {
  active = false;
  requestId += 1;
  calendarData.value = null;
});
watch(() => parentStore.authenticated, (authenticated) => {
  if (!authenticated && usedParentSession) {
    calendarData.value = null;
    requestId += 1;
    if (active) void loadMonth();
  }
});

function changeMonth(delta: number): void {
  activeMonth.value = shiftCalendarMonth(activeMonth.value, delta);
  void loadMonth();
}

async function loadMonth(): Promise<void> {
  const id = ++requestId;
  errorMessage.value = "";
  const session = readDeviceSession();
  const childId = routeChildId.value ?? session.selectedChildId;
  const parent = parentStore.activeSession();
  const bearerToken = parent?.parentToken ?? session.binding?.deviceToken;
  usedParentSession = parent !== null;
  const current = (): boolean => id === requestId && (!parent || parentStore.isCurrentSession(parent));

  if (!bearerToken || childId === null || (!parent && !session.binding?.childIds.includes(childId))) {
    loading.value = false;
    calendarData.value = null;
    errorMessage.value = bearerToken && childId !== null
      ? "请在家长中心重新验证 PIN 后查看该儿童的日历"
      : "当前设备尚未配对或未选择儿童，请先连接家庭设备";
    return;
  }

  loading.value = true;
  try {
    const api = createLearningCalendarApi(platformApiOptions(devicePlatform(), bearerToken));
    const data = await api.getMonth(childId, activeMonth.value);
    if (current()) calendarData.value = data;
  } catch (error) {
    if (!current()) return;
    calendarData.value = null;
    if (error instanceof DeviceRevokedError) {
      errorMessage.value = "当前设备配对已失效，请家长重新配对后查看日历";
    } else if (error instanceof NetworkError) {
      errorMessage.value = "暂时连不上家庭服务，联网后可查看服务端学习日历";
    } else {
      errorMessage.value = "加载学习日历失败，请稍后重试";
    }
  } finally {
    if (current()) loading.value = false;
  }
}
</script>

<style scoped>
.calendar-page {
  min-height: 100vh;
  box-sizing: border-box;
  padding: var(--gy-space-page);
  display: flex;
  flex-direction: column;
  align-items: center;
}

.calendar-card {
  width: 100%;
  max-width: 440px;
  box-sizing: border-box;
  padding: 24px 20px;
  border-radius: var(--gy-radius-card);
  background: var(--gy-color-surface);
  border: 2px solid var(--gy-color-border);
  box-shadow: var(--gy-shadow-card);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.calendar-kicker {
  color: var(--gy-color-muted);
  font-size: 14px;
  font-weight: 700;
  text-align: center;
}

.calendar-nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.calendar-nav-btn {
  padding: 8px 12px;
  border-radius: var(--gy-radius-pill);
  background: var(--gy-color-canvas);
  color: var(--gy-color-ink);
  font-size: 14px;
  font-weight: 700;
}

.calendar-month-title {
  color: var(--gy-color-ink);
  font-size: 22px;
  font-weight: 700;
}

.calendar-summary {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 12px;
  border-radius: 18px;
  background: var(--gy-color-canvas);
}

.calendar-summary-count {
  color: var(--gy-color-ink);
  font-size: 18px;
  font-weight: 700;
}

.calendar-summary-zone {
  color: var(--gy-color-muted);
  font-size: 13px;
}

.calendar-weekdays {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 6px;
}

.calendar-weekday {
  text-align: center;
  color: var(--gy-color-muted);
  font-size: 13px;
  font-weight: 700;
}

.calendar-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 6px;
}

.calendar-cell {
  aspect-ratio: 1;
  min-height: 44px;
  border-radius: 14px;
  background: var(--gy-color-canvas);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
}

.calendar-cell.is-blank {
  background: transparent;
}

.calendar-cell.is-completed {
  background: var(--gy-color-success-tint);
  border: 2px solid var(--gy-color-success);
}

.calendar-cell-num {
  color: var(--gy-color-ink);
  font-size: 15px;
  font-weight: 700;
}

.calendar-cell-mark {
  color: var(--gy-color-success-deep);
  font-size: 12px;
  font-weight: 700;
  line-height: 1;
}

.calendar-footnote {
  color: var(--gy-color-muted);
  font-size: 13px;
  line-height: 1.5;
  text-align: center;
}

.calendar-status {
  color: var(--gy-color-muted);
  font-size: 14px;
  text-align: center;
}

.calendar-error {
  display: flex;
  flex-direction: column;
  gap: 10px;
  align-items: center;
}

.calendar-error-text {
  color: var(--gy-color-ink);
  font-size: 14px;
  text-align: center;
  line-height: 1.5;
}
</style>
