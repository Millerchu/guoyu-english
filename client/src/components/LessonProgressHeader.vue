<template>
  <view class="gy-header">
    <view class="gy-header-top">
      <view
        class="gy-back-pill"
        role="button"
        tabindex="0"
        data-testid="back-home"
        @click="$emit('back')"
      >
        <text class="gy-back-text">← 首页</text>
      </view>
      <view class="gy-step-badge">
        <text class="gy-step-badge-text">{{ stepBadge }}</text>
      </view>
      <text class="gy-counter">{{ completedCount }}/{{ totalItems }}</text>
    </view>

    <view class="gy-progress-track" aria-label="本步进度">
      <view
        v-for="(item, index) in items"
        :key="item.id"
        class="gy-progress-dot"
        :class="{
          'is-done': item.completed,
          'is-current': index === currentIndex,
        }"
        :data-item-id="item.id"
        @click="$emit('select', index)"
      >
        <text class="gy-progress-dot-label">{{ item.completed ? "✓" : index + 1 }}</text>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
export interface ProgressDotItem {
  readonly id: string;
  readonly completed: boolean;
}

defineProps<{
  stepBadge: string;
  items: readonly ProgressDotItem[];
  currentIndex: number;
  completedCount: number;
  totalItems: number;
}>();

defineEmits<{
  (event: "back"): void;
  (event: "select", index: number): void;
}>();
</script>

<style scoped>
.gy-header {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.gy-header-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.gy-back-pill {
  min-height: 48px;
  padding: 0 18px;
  border-radius: var(--gy-radius-pill);
  background-color: var(--gy-color-surface);
  border: 2px solid var(--gy-color-border);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.gy-back-text {
  color: var(--gy-color-ink);
  font-size: 16px;
  font-weight: 700;
}

.gy-step-badge {
  padding: 8px 18px;
  border-radius: var(--gy-radius-pill);
  background-color: var(--gy-color-surface-soft);
}

.gy-step-badge-text {
  color: var(--gy-color-primary-deep);
  font-size: 16px;
  font-weight: 700;
}

.gy-counter {
  min-width: 48px;
  text-align: right;
  color: var(--gy-color-muted);
  font-size: 18px;
  font-weight: 700;
}

.gy-progress-track {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
}

.gy-progress-dot {
  flex: 1;
  max-width: 56px;
  height: 36px;
  border-radius: var(--gy-radius-pill);
  background-color: var(--gy-color-surface);
  border: 2px solid var(--gy-color-border);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.16s ease, background-color 0.16s ease, border-color 0.16s ease;
  cursor: pointer;
}

.gy-progress-dot.is-done {
  background-color: var(--gy-color-success);
  border-color: var(--gy-color-success-deep);
}

.gy-progress-dot.is-current {
  border-color: var(--gy-color-primary);
  transform: scale(1.06);
}

.gy-progress-dot.is-done.is-current {
  border-color: var(--gy-color-ink);
}

.gy-progress-dot-label {
  color: var(--gy-color-muted);
  font-size: 15px;
  font-weight: 700;
}

.gy-progress-dot.is-current .gy-progress-dot-label {
  color: var(--gy-color-primary-deep);
}

.gy-progress-dot.is-done .gy-progress-dot-label {
  color: var(--gy-color-on-primary);
}
</style>
