import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { createContentPackApi } from "../api/content-packs";
import { ApiResponseError, DeviceRevokedError, NetworkError, RetryAfterError, SyncRejectedError } from "../api/errors";
import { createDeviceLearningApi, devicePlatform, platformApiOptions } from "../api/device-learning";
import { createSyncHttpTransport, type SyncHttpTransportOptions } from "../api/sync-transport";
import { findAnimalsLessonContent, listAnimalsMediaKeys } from "../learning/animals-lesson";
import { getOrCreateDeviceId, readDeviceSession, saveDeviceSession, type DeviceSession } from "../learning/device-session";
import type { PreparedTodayTask } from "../learning/prepared-task";
// #ifdef APP-PLUS
import { androidContentPackCache } from "../media/android-content-pack";
// #endif
// #ifndef APP-PLUS
import { installContentPack, supportsContentPackCache } from "../media/content-pack-cache";
// #endif
import { learningRepository } from "../repositories/platform";
import { pullScope } from "../repositories/task-activity";
import { backoffDelayMs } from "../sync/backoff";
import { SyncRetryError } from "../sync/errors";
import { createSyncRunner } from "../sync/sync-runner";
import { useLearningStore } from "./learning";

export const useConnectionStore = defineStore("connection", () => {
  const learning = useLearningStore();
  const childIds = ref<readonly number[]>([]);
  const selectedChildId = ref<number | null>(null);
  const paired = computed(() => childIds.value.length > 0);
  const syncing = ref(false);
  const pairing = ref(false);
  const status = ref("");
  const mediaReady = ref(false);
  let listening = false;
  let attempt = 0;
  let retryAt = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let inFlight: Promise<void> | null = null;
  let mediaPreparation: Promise<void> | null = null;

  function publish(session: DeviceSession): void {
    childIds.value = session.binding?.childIds ?? [];
    selectedChildId.value = session.selectedChildId;
  }

  function stopRetry(): void {
    if (retryTimer !== undefined) clearTimeout(retryTimer);
    retryTimer = undefined;
    retryAt = 0;
  }

  async function pair(code: string): Promise<boolean> {
    if (pairing.value || syncing.value) return false;
    const pairCode = code.trim().toUpperCase();
    if (!/^[A-HJ-NP-Z2-9]{8}$/.test(pairCode)) {
      status.value = "请输入家长提供的 8 位配对码";
      return false;
    }
    pairing.value = true;
    status.value = "";
    try {
      const current = readDeviceSession();
      if (current.binding) return true;
      const platform = devicePlatform();
      const binding = await createDeviceLearningApi(platformApiOptions(platform))
        .pair(pairCode, getOrCreateDeviceId(), platform);
      const session: DeviceSession = {
        binding, streamEpoch: current.streamEpoch, selectedChildId: binding.childIds[0] ?? null, task: null,
      };
      saveDeviceSession(session);
      publish(session);
      stopRetry();
      attempt = 0;
      return true;
    } catch (error) {
      status.value = error instanceof SyncRejectedError && error.reason === "INVALID_ARGUMENT"
        ? "配对码无效、已过期或已使用，请家长重新生成"
        : "配对失败，请家长检查网络和设备设置后重试";
      return false;
    } finally {
      pairing.value = false;
    }
  }

  async function selectChild(childId: number): Promise<void> {
    if (syncing.value || pairing.value || childId === selectedChildId.value) return;
    try {
      const session = readDeviceSession();
      if (!session.binding?.childIds.includes(childId)) return;
      const selected = { ...session, selectedChildId: childId, task: null };
      saveDeviceSession(selected);
      publish(selected);
      await learning.refresh();
      await sync();
    } catch {
      status.value = "无法切换儿童，请检查本机存储后重试";
    }
  }

  function scheduleRetry(delayMs: number): void {
    stopRetry();
    retryAt = Date.now() + delayMs;
    retryTimer = setTimeout(() => { void sync(); }, delayMs);
  }

  function prepareMedia(task: PreparedTodayTask, options: SyncHttpTransportOptions): void {
    if (mediaPreparation) return;
    // #ifdef APP-PLUS
    const cache = androidContentPackCache();
    const origin = options.baseUrl;
    if (!cache || !origin) return;
    // #endif
    // #ifndef APP-PLUS
    if (!supportsContentPackCache()) return;
    // #endif
    mediaPreparation = (async () => {
      const api = createContentPackApi(options);
      const appVersion = uni.getAppBaseInfo?.()?.appVersion ?? "0.0.0";
      const pack = await api.findForLesson(task.childId, task.lessonId, task.lessonVersion, appVersion);
      if (!pack) return;
      const manifest = await api.manifest(pack);
      const paths = new Set(manifest.assets.map((asset) => asset.path));
      if (!listAnimalsMediaKeys(task.lessonVersion).every((path) => paths.has(path))) return;
      // #ifdef APP-PLUS
      await cache.install(manifest, origin);
      // #endif
      // #ifndef APP-PLUS
      await installContentPack(manifest);
      // #endif
      mediaReady.value = true;
    })()
      .catch(() => {
        // 资源更新在下一次在线同步时重试，播放入口继续使用已安装包。
      })
      .finally(() => { mediaPreparation = null; });
  }

  async function syncSession(): Promise<void> {
    const session = readDeviceSession();
    publish(session);
    if (!session.binding || session.selectedChildId === null) return;
    const options = platformApiOptions(devicePlatform(), session.binding.deviceToken);
    const transport = createSyncHttpTransport(options);
    const epoch = await transport.status();
    const current = readDeviceSession();
    if (current.binding?.deviceToken !== session.binding.deviceToken || current.selectedChildId !== session.selectedChildId
        || current.streamEpoch !== session.streamEpoch) return;
    const epochChanged = !!session.streamEpoch && session.streamEpoch !== epoch;
    const bound = { ...current, streamEpoch: epoch, task: epochChanged ? null : current.task };
    if (epochChanged) {
      // 暂挂旧队列成功之前保留旧代次，重启后仍可继续这次切换。
      saveDeviceSession({ ...current, task: null });
      await learning.refresh();
      await learningRepository.holdBeforeRecovery(epoch);
      const isolated = readDeviceSession();
      if (isolated.binding?.deviceToken !== session.binding.deviceToken || isolated.streamEpoch !== session.streamEpoch
          || isolated.selectedChildId !== session.selectedChildId) return;
    }
    if (!session.streamEpoch || epochChanged) saveDeviceSession(bound);

    const runner = createSyncRunner(learningRepository, transport);
    if (!epochChanged) await runner.push(epoch, session.binding.childIds);

    const task = await createDeviceLearningApi(options).today(session.selectedChildId);
    if (!findAnimalsLessonContent(task.lessonId, task.lessonVersion)) throw new SyncRejectedError("UNSUPPORTED_LESSON");
    const active = readDeviceSession();
    if (active.binding?.deviceToken !== session.binding.deviceToken || active.selectedChildId !== task.childId
        || active.streamEpoch !== epoch) return;
    saveDeviceSession({ ...active, task });
    await learning.refresh();

    const childId = String(session.selectedChildId);
    const cursor = await learningRepository.readPullCursor(pullScope(epoch, childId));
    await runner.pull({ childId, streamEpoch: epoch, cursor, limit: 100 });
    prepareMedia(task, options);
    status.value = epochChanged ? "家庭服务已恢复，家长可在家长中心检查待补回的学习记录" : "";
    attempt = 0;
  }

  async function handleSyncError(error: unknown): Promise<void> {
    if (error instanceof DeviceRevokedError) {
      const current = readDeviceSession();
      const revoked = { ...current, binding: null, selectedChildId: null, task: null };
      saveDeviceSession(revoked);
      publish(revoked);
      status.value = "设备配对已失效，请家长重新配对";
    } else if (error instanceof SyncRejectedError && error.reason === "STREAM_EPOCH_CHANGED") {
      const current = readDeviceSession();
      saveDeviceSession({ ...current, task: null });
      status.value = "家庭同步环境已变化，请家长检查服务";
    } else if (error instanceof NetworkError || error instanceof SyncRetryError || error instanceof RetryAfterError
        || (error instanceof ApiResponseError && error.status >= 500)) {
      const cause = error instanceof SyncRetryError ? error.cause : error;
      const delayMs = cause instanceof RetryAfterError ? cause.delayMs : backoffDelayMs(attempt++, Math.random());
      scheduleRetry(Math.max(1_000, delayMs));
      status.value = "暂时连不上家庭服务，学习记录会保留并重试同步";
    } else {
      status.value = "同步暂未完成，学习记录仍在本机";
    }
  }

  function sync(): Promise<void> {
    if (inFlight) return inFlight;
    if (pairing.value || Date.now() < retryAt) return Promise.resolve();
    stopRetry();
    syncing.value = true;
    inFlight = syncSession()
      .catch(handleSyncError)
      .catch(() => { status.value = "无法读取或保存配对信息，请家长检查本机存储"; })
      .finally(async () => {
        await learning.refresh();
        syncing.value = false;
        inFlight = null;
      });
    return inFlight;
  }

  function start(): void {
    if (!listening) {
      listening = true;
      uni.onNetworkStatusChange?.((result) => {
        if (result.isConnected) void sync();
      });
    }
    void sync();
  }

  return { childIds, selectedChildId, paired, pairing, syncing, status, mediaReady, pair, selectChild, sync, start };
});
