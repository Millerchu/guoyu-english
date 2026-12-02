<template>
  <view class="pair-page">
    <view class="pair-card">
      <text class="pair-kicker">家长操作</text>
      <text class="pair-title">连接家庭设备</text>
      <text class="pair-description">输入家长端生成的 8 位一次性配对码。</text>
      <text class="pair-label">配对码</text>
      <input
        v-model="code"
        class="pair-input"
        data-testid="device-pair-code"
        aria-label="配对码"
        placeholder="输入数字或字母"
        :maxlength="8"
        :disabled="connection.pairing"
        confirm-type="done"
        @confirm="submit"
      />
      <PrimaryCandyButton
        label="连接设备"
        test-id="device-pair-submit"
        :disabled="code.trim().length !== 8"
        :loading="connection.pairing"
        loading-label="正在连接…"
        @click="submit"
      />
      <PrimaryCandyButton label="使用本地恢复码" variant="soft" @click="openRecovery" />
      <text v-if="connection.status" class="pair-feedback" data-testid="device-pair-status" aria-live="polite">
        {{ connection.status }}
      </text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref } from "vue";
import PrimaryCandyButton from "../../components/PrimaryCandyButton.vue";
import { HOME_ROUTE } from "../../learning/animals-lesson";
import { useConnectionStore } from "../../stores/connection";

const connection = useConnectionStore();
const code = ref("");

function openRecovery(): void {
  uni.navigateTo({ url: "/pages/device/recovery" });
}

async function submit(): Promise<void> {
  if (code.value.trim().length !== 8 || !await connection.pair(code.value)) return;
  code.value = "";
  uni.reLaunch({ url: HOME_ROUTE });
}
</script>

<style scoped>
.pair-page {
  display: grid;
  min-height: 100vh;
  box-sizing: border-box;
  place-items: center;
  padding: var(--gy-space-page);
}

.pair-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
  max-width: 360px;
  box-sizing: border-box;
  padding: 26px 24px 32px;
  border: 2px solid var(--gy-color-border);
  border-radius: var(--gy-radius-card);
  background: var(--gy-color-surface);
  box-shadow: var(--gy-shadow-card);
}

.pair-kicker, .pair-description {
  color: var(--gy-color-muted);
  font-size: 16px;
}

.pair-title {
  color: var(--gy-color-ink);
  font-size: var(--gy-font-title);
  font-weight: 700;
}

.pair-label {
  margin-top: 10px;
  color: var(--gy-color-ink);
  font-weight: 700;
}

.pair-input {
  height: 52px;
  margin-bottom: 8px;
  padding: 0 14px;
  border: 2px solid var(--gy-color-border);
  border-radius: 16px;
  background: var(--gy-color-canvas);
  color: var(--gy-color-ink);
  font-size: 19px;
  text-transform: uppercase;
}

.pair-input:focus-within {
  border-color: var(--gy-color-primary-deep);
}

.pair-feedback {
  margin-top: 10px;
  color: var(--gy-color-ink);
  font-size: 15px;
  line-height: 1.5;
}
</style>
