<template>
  <view class="recovery-page">
    <view class="recovery-card">
      <text class="recovery-title">恢复家长权限</text>
      <template v-if="!session">
        <text>输入 NAS 本地终端生成的恢复码，再设置新 PIN。恢复后需要重新配对设备。</text>
        <input v-model="code" class="recovery-input" :password="true" :maxlength="32"
          aria-label="恢复码" placeholder="32 位恢复码" />
        <input v-model="pin" class="recovery-input" :password="true" :maxlength="6"
          type="number" aria-label="新 PIN" placeholder="4–6 位新 PIN" />
        <PrimaryCandyButton label="恢复家长权限" :loading="busy" :disabled="!valid" @click="redeem" />
      </template>
      <template v-else>
        <text>选择这台设备可使用的儿童档案。</text>
        <checkbox-group @change="select">
          <label v-for="child in children" :key="child.id" class="recovery-child">
            <checkbox :value="String(child.id)" :checked="selected.includes(child.id)" />{{ child.nickname }}
          </label>
        </checkbox-group>
        <PrimaryCandyButton label="重新配对本机" :loading="busy" :disabled="!selected.length" @click="pair" />
        <PrimaryCandyButton v-if="!children.length" label="重新加载儿童档案" variant="soft"
          :loading="busy" @click="loadChildren" />
      </template>
      <text v-if="status" role="status">{{ status }}</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { onHide, onUnload } from "@dcloudio/uni-app";
import { isValidParentPin, type ParentSession } from "../../api/parent";
import { issueRecoveryPairCode, listRecoveryChildren, redeemRecoveryCode } from "../../api/recovery";
import PrimaryCandyButton from "../../components/PrimaryCandyButton.vue";
import { HOME_ROUTE } from "../../learning/animals-lesson";
import { readDeviceSession, saveDeviceSession } from "../../learning/device-session";
import { useConnectionStore } from "../../stores/connection";

const connection = useConnectionStore();
const code = ref("");
const pin = ref("");
const status = ref("");
const busy = ref(false);
const session = ref<ParentSession | null>(null);
const children = ref<readonly { id: number; nickname: string }[]>([]);
const selected = ref<number[]>([]);
const valid = computed(() => /^[a-f0-9]{32}$/.test(code.value.trim().toLowerCase()) && isValidParentPin(pin.value));

async function redeem(): Promise<void> {
  if (busy.value || !valid.value) return;
  busy.value = true;
  status.value = "";
  try {
    session.value = await redeemRecoveryCode(code.value.trim().toLowerCase(), pin.value);
    const previous = readDeviceSession();
    saveDeviceSession({ ...previous, binding: null, selectedChildId: null, task: null });
  } catch {
    status.value = "恢复码无效、已过期，或暂时连不上家庭服务";
  } finally {
    code.value = "";
    pin.value = "";
    busy.value = false;
  }
  if (session.value) await loadChildren();
}

async function loadChildren(): Promise<void> {
  if (!session.value || busy.value) return;
  busy.value = true;
  try {
    children.value = await listRecoveryChildren(session.value.parentToken);
    selected.value = children.value.length === 1 ? [children.value[0].id] : [];
    status.value = children.value.length ? "" : "还没有儿童档案。请在恢复会话过期前通过家长接口建档。";
  } catch {
    status.value = "暂时读不到儿童档案，或家长会话已过期";
  } finally {
    busy.value = false;
  }
}

function select(event: { detail: { value: string[] } }): void {
  selected.value = event.detail.value.map(Number);
}

async function pair(): Promise<void> {
  if (!session.value || !selected.value.length || busy.value) return;
  busy.value = true;
  try {
    const pairCode = await issueRecoveryPairCode(session.value.parentToken, selected.value);
    if (!await connection.pair(pairCode)) throw new Error("Pairing failed");
    session.value = null;
    uni.reLaunch({ url: HOME_ROUTE });
  } catch {
    status.value = "暂时无法重新配对。若会话已过期，请在本地终端重新生成恢复码。";
  } finally {
    busy.value = false;
  }
}

onHide(() => { code.value = ""; pin.value = ""; });
onUnload(() => { session.value = null; });
</script>

<style scoped>
.recovery-page { min-height: 100vh; padding: var(--gy-space-page); box-sizing: border-box; }
.recovery-card {
  display: flex; flex-direction: column; gap: 16px; max-width: 420px; margin: 20px auto;
  padding: 24px; border-radius: var(--gy-radius-card); background: var(--gy-color-surface);
}
.recovery-title { font-weight: 700; font-size: 26px; }
.recovery-input, .recovery-child {
  display: flex; align-items: center; min-height: 48px; padding: 0 12px;
  border: 1px solid var(--gy-color-border); border-radius: 12px;
}
.recovery-child { margin-bottom: 8px; }
</style>
