<template>
  <view v-if="saving" class="gy-save-banner is-saving" data-testid="save-status">
    <text class="gy-save-text">正在把学习记录保存到本机...</text>
  </view>
  <view v-else-if="errorMessage" class="gy-save-banner is-error" data-testid="save-error">
    <text class="gy-save-text">{{ errorMessage }}，请重试保存。</text>
    <view
      v-if="showRetry"
      class="gy-save-retry"
      role="button"
      tabindex="0"
      data-testid="retry-save"
      @click="$emit('retry')"
    >
      <text class="gy-save-retry-text">重试保存</text>
    </view>
  </view>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    saving: boolean;
    errorMessage: string | null;
    showRetry?: boolean;
  }>(),
  {
    showRetry: true,
  },
);

defineEmits<{
  (event: "retry"): void;
}>();
</script>

<style scoped>
.gy-save-banner {
  width: 100%;
  box-sizing: border-box;
  padding: 14px 18px;
  border-radius: 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.gy-save-banner.is-saving {
  background-color: var(--gy-color-audio-tint);
  border: 2px solid var(--gy-color-audio-soft);
}

.gy-save-banner.is-error {
  background-color: var(--gy-color-warm-tint);
  border: 2px solid var(--gy-color-warm);
}

.gy-save-text {
  color: var(--gy-color-ink);
  font-size: 16px;
  font-weight: 600;
  line-height: 1.4;
}

.gy-save-retry {
  min-height: 40px;
  padding: 0 16px;
  border-radius: var(--gy-radius-pill);
  background-color: var(--gy-color-primary);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  cursor: pointer;
}

.gy-save-retry-text {
  color: var(--gy-color-on-primary);
  font-size: 15px;
  font-weight: 700;
}
</style>
