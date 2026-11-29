<template>
  <button
    class="gy-candy-btn"
    :class="[`variant-${variant}`, { 'is-disabled': disabled || loading }]"
    :disabled="disabled || loading"
    :data-testid="testId"
    @click="$emit('click')"
  >
    <text class="gy-candy-btn-text">{{ loading ? loadingLabel : label }}</text>
  </button>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    label: string;
    variant?: "primary" | "audio" | "record" | "success" | "soft";
    disabled?: boolean;
    loading?: boolean;
    loadingLabel?: string;
    testId?: string;
  }>(),
  {
    variant: "primary",
    disabled: false,
    loading: false,
    loadingLabel: "正在保存...",
    testId: undefined,
  },
);

defineEmits<{
  (event: "click"): void;
}>();
</script>

<style scoped>
.gy-candy-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: 100%;
  height: var(--gy-button-height);
  min-height: 56px;
  margin: 0;
  padding: 0 24px;
  border: 0;
  border-radius: var(--gy-radius-button);
  color: var(--gy-color-on-primary);
  font-size: var(--gy-font-button);
  font-weight: 700;
  line-height: 1;
  transition: transform 0.12s ease, opacity 0.12s ease;
}

.gy-candy-btn::after {
  border: none;
}

.gy-candy-btn:active {
  transform: translateY(3px);
}

.gy-candy-btn.variant-primary {
  background: linear-gradient(180deg, var(--gy-color-primary-soft) 0%, var(--gy-color-primary) 100%);
  box-shadow: var(--gy-shadow-button);
}

.gy-candy-btn.variant-audio {
  background: linear-gradient(180deg, var(--gy-color-audio-soft) 0%, var(--gy-color-audio) 100%);
  box-shadow: var(--gy-shadow-audio);
}

.gy-candy-btn.variant-record {
  background: linear-gradient(180deg, var(--gy-color-record-soft) 0%, var(--gy-color-record) 100%);
  box-shadow: var(--gy-shadow-record);
}

.gy-candy-btn.variant-success {
  background: linear-gradient(180deg, var(--gy-color-success-soft) 0%, var(--gy-color-success) 100%);
  box-shadow: var(--gy-shadow-success);
}

.gy-candy-btn.variant-soft {
  background-color: var(--gy-color-surface);
  border: 2px solid var(--gy-color-border);
  box-shadow: 0 4px 0 var(--gy-color-border);
  color: var(--gy-color-ink);
}

.gy-candy-btn.is-disabled {
  opacity: 0.6;
}

.gy-candy-btn-text {
  font-size: var(--gy-font-button);
  font-weight: 700;
}
</style>
