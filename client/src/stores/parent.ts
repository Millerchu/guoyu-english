import { defineStore } from "pinia";
import { computed, onScopeDispose, ref } from "vue";
import { DeviceRevokedError, NetworkError, SyncRejectedError } from "../api/errors";
import { devicePlatform, platformApiOptions } from "../api/device-learning";
import {
  createParentApi,
  isClientOffline,
  isParentSessionActive,
  isValidParentPin,
  ParentOfflineSessionError,
  type ParentDashboard,
  type ParentSession,
} from "../api/parent";
import { readDeviceSession, saveDeviceSession } from "../learning/device-session";
import { learningRepository } from "../repositories/platform";

/**
 * 家长会话与今日概览状态（仅内存态保存 parentToken，不持久化、不记日志）。
 */
export const useParentStore = defineStore("parent", () => {
  const session = ref<ParentSession | null>(null);
  const dashboard = ref<ParentDashboard | null>(null);
  const selectedChildId = ref<number | null>(null);
  const pendingOutboxCount = ref<number | null>(null);
  const unlocking = ref(false);
  const loading = ref(false);
  const revokingDeviceId = ref<string | null>(null);
  const errorMessage = ref("");
  const noticeMessage = ref("");

  const authenticated = computed(() => session.value !== null);
  let expiryTimer: ReturnType<typeof setTimeout> | undefined;
  let sessionRevision = 0;
  const expiredNotice = "家长会话已过期，请重新输入 PIN 验证";

  function clearExpiryTimer(): void {
    clearTimeout(expiryTimer);
    expiryTimer = undefined;
  }

  function lock(notice = ""): void {
    clearExpiryTimer();
    sessionRevision += 1;
    session.value = null;
    dashboard.value = null;
    selectedChildId.value = null;
    pendingOutboxCount.value = null;
    loading.value = false;
    revokingDeviceId.value = null;
    errorMessage.value = "";
    noticeMessage.value = notice;
  }

  function scheduleExpiry(): void {
    clearExpiryTimer();
    const current = activeSession();
    if (!current) return;
    const remaining = Date.parse(current.expiresAt) - Date.now();
    expiryTimer = setTimeout(scheduleExpiry, Math.min(Math.max(0, remaining), 2_147_483_647));
  }

  function activeSession(): ParentSession | null {
    if (session.value && !isParentSessionActive(session.value)) lock(expiredNotice);
    return session.value;
  }

  function isCurrentSession(expected: ParentSession): boolean {
    return activeSession()?.parentToken === expected.parentToken;
  }

  onScopeDispose(clearExpiryTimer);

  async function refreshLocalOutboxCount(expected: ParentSession): Promise<void> {
    let count: number | null = null;
    try {
      count = await learningRepository.countPendingOutbox();
    } catch {
      // 读取失败时计数未知。
    }
    if (isCurrentSession(expected)) pendingOutboxCount.value = count;
  }

  async function unlockWithPin(pin: string): Promise<boolean> {
    errorMessage.value = "";
    noticeMessage.value = "";
    if (unlocking.value) return false;
    const trimmed = pin.trim();
    if (!isValidParentPin(trimmed)) {
      errorMessage.value = "请输入 4–6 位数字家长 PIN";
      return false;
    }
    if (isClientOffline()) {
      errorMessage.value = new ParentOfflineSessionError().message;
      return false;
    }
    const deviceSession = readDeviceSession();
    if (!deviceSession.binding) {
      errorMessage.value = "当前设备尚未配对，请先完成家庭设备配对";
      return false;
    }

    unlocking.value = true;
    const revision = sessionRevision;
    try {
      const api = createParentApi(platformApiOptions(devicePlatform(), deviceSession.binding.deviceToken));
      const created = await api.openSession(trimmed);
      if (revision !== sessionRevision) return false;
      session.value = created;
      scheduleExpiry();
      if (!authenticated.value) return false;
      await refreshDashboard();
      return isCurrentSession(created);
    } catch (error) {
      if (revision !== sessionRevision) return false;
      lock();
      errorMessage.value = formatUnlockError(error);
      if (error instanceof DeviceRevokedError) {
        clearRevokedDeviceBinding();
      }
      return false;
    } finally {
      unlocking.value = false;
    }
  }

  async function refreshDashboard(childId?: number): Promise<boolean> {
    const current = activeSession();
    if (!current) return false;
    if (isClientOffline()) {
      errorMessage.value = "当前处于离线状态，无法刷新服务端家长概览";
      return false;
    }
    loading.value = true;
    errorMessage.value = "";
    try {
      const api = createParentApi(platformApiOptions(devicePlatform()));
      const result = await api.dashboard(current.parentToken, childId);
      if (!isCurrentSession(current)) return false;
      dashboard.value = result;
      if (selectedChildId.value === null || !result.children.some((c) => c.childId === selectedChildId.value)) {
        selectedChildId.value = result.selectedChildId ?? result.children[0]?.childId ?? null;
      }
      await refreshLocalOutboxCount(current);
      return isCurrentSession(current);
    } catch (error) {
      if (!isCurrentSession(current)) return false;
      if (error instanceof DeviceRevokedError) {
        clearRevokedDeviceBinding();
        lock("该设备已被撤销，请重新配对后再进入家长中心");
      } else if (error instanceof SyncRejectedError && error.reason === "INVALID_ARGUMENT") {
        lock("家长会话已失效，请重新输入 PIN 验证");
      } else if (error instanceof NetworkError) {
        errorMessage.value = "暂时连不上家庭服务，请检查局域网后重试";
      } else {
        errorMessage.value = "加载家长今日概览失败，请稍后重试";
      }
      return false;
    } finally {
      if (isCurrentSession(current)) loading.value = false;
    }
  }

  async function revokeDevice(deviceId: string): Promise<boolean> {
    const current = activeSession();
    if (!current || revokingDeviceId.value !== null) return false;
    if (isClientOffline()) {
      errorMessage.value = "当前处于离线状态，无法撤销设备";
      return false;
    }
    revokingDeviceId.value = deviceId;
    errorMessage.value = "";
    noticeMessage.value = "";
    try {
      const local = readDeviceSession().binding;
      const api = createParentApi(platformApiOptions(devicePlatform()));
      await api.revokeDevice(current.parentToken, deviceId);
      if (local?.deviceId === deviceId) {
        clearRevokedDeviceBinding(local.deviceToken);
        if (isCurrentSession(current)) lock("本机已被撤销，停止同步。如需继续使用请家长重新配对");
        return true;
      }
      if (!isCurrentSession(current)) return true;
      noticeMessage.value = "设备已撤销，该设备将无法继续同步";
      await refreshDashboard();
      return true;
    } catch (error) {
      if (!isCurrentSession(current)) return false;
      if (error instanceof DeviceRevokedError) {
        clearRevokedDeviceBinding();
        lock("当前设备会话已失效，请重新配对");
      } else if (error instanceof NetworkError) {
        errorMessage.value = "暂时连不上家庭服务，设备撤销未完成";
      } else {
        errorMessage.value = "撤销设备失败，请稍后重试";
      }
      return false;
    } finally {
      if (isCurrentSession(current)) revokingDeviceId.value = null;
    }
  }

  function selectChild(childId: number): void {
    selectedChildId.value = childId;
  }

  return {
    session,
    dashboard,
    selectedChildId,
    pendingOutboxCount,
    unlocking,
    loading,
    revokingDeviceId,
    errorMessage,
    noticeMessage,
    authenticated,
    activeSession,
    isCurrentSession,
    lock,
    unlockWithPin,
    refreshDashboard,
    revokeDevice,
    selectChild,
  };
});

function clearRevokedDeviceBinding(expectedDeviceToken?: string): void {
  try {
    const current = readDeviceSession();
    if (expectedDeviceToken && current.binding?.deviceToken !== expectedDeviceToken) return;
    saveDeviceSession({ ...current, binding: null, selectedChildId: null, task: null });
  } catch {
    // 存储异常时由页面错误提示兜底
  }
}

function formatUnlockError(error: unknown): string {
  if (error instanceof ParentOfflineSessionError) {
    return error.message;
  }
  if (error instanceof DeviceRevokedError) {
    return "当前设备已被撤销，请家长重新配对后再验证";
  }
  if (error instanceof NetworkError) {
    return "暂时连不上家庭服务，离线不能新建家长会话";
  }
  if (error instanceof SyncRejectedError && error.reason === "INVALID_ARGUMENT") {
    return "PIN 不正确，或连续尝试过多已临时锁定，请稍后再试";
  }
  return "验证未通过，请稍后重试";
}
