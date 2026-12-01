<template>
  <view class="learn-page">
    <view v-if="store.loading && !store.progress" class="learn-center-card">
      <text class="learn-notice-text">正在准备跟我说...</text>
    </view>

    <view v-else-if="!store.progress" class="learn-center-card" data-testid="missing-task-card">
      <text class="learn-notice-title">还没有准备今日任务</text>
      <text class="learn-notice-text">{{ store.loadError ?? "请返回首页，完成配对并获取今日任务后再开始学习。" }}</text>
      <PrimaryCandyButton label="回到首页" test-id="missing-back-home" @click="goHome" />
    </view>

    <view v-else class="learn-shell">
      <LessonProgressHeader
        step-badge="第 2 步 · 跟我说"
        :items="progressDots"
        :current-index="currentIndex"
        :completed-count="completedIds.length"
        :total-items="sentences.length"
        @back="goHome"
        @select="selectIndex"
      />

      <view v-if="currentSentence" class="speak-card" :class="{ 'is-recording': isRecording }" data-testid="speak-card">
        <view class="speak-visual">
          <image
            v-if="currentImageUrl"
            class="speak-image"
            :src="currentImageUrl"
            mode="aspectFit"
          />
          <view v-else class="speak-mystery">
            <text class="speak-mystery-mark">?</text>
          </view>
        </view>

        <text class="speak-en" data-testid="speak-sentence-en">{{ currentSentence.textEn }}</text>
        <text class="speak-zh" data-testid="speak-sentence-zh">{{ currentSentence.textZh }}</text>

        <view
          class="demo-pill"
          role="button"
          tabindex="0"
          data-testid="speak-demo-btn"
          @click="onPlayDemo"
        >
          <text class="demo-pill-text">{{ isPlayingDemo ? "正在听示范..." : "听示范" }}</text>
        </view>

        <view v-if="isRecording" class="record-meter" data-testid="record-status-active">
          <view class="record-meter-top">
            <text class="record-live-dot">● 正在录音</text>
            <text class="record-timer" data-testid="record-timer">{{ formattedElapsed }} / 00:30</text>
          </view>
          <view class="record-bar-bg">
            <view class="record-bar-fill" :style="{ width: `${recordingPercent}%` }" />
          </view>
        </view>

        <view v-else-if="currentClip" class="playback-box" data-testid="speak-playback-box">
          <view
            class="playback-pill"
            role="button"
            tabindex="0"
            data-testid="speak-replay-btn"
            @click="onTogglePlayback"
          >
            <text class="playback-pill-text">
              {{ isPlayingClip ? "停止回放" : `回放我的录音 (${formattedClipDuration})` }}
            </text>
          </view>
          <view
            class="rerecord-pill"
            role="button"
            tabindex="0"
            data-testid="speak-rerecord-btn"
            @click="onStartRecording"
          >
            <text class="rerecord-pill-text">重新录音</text>
          </view>
        </view>

        <view v-else-if="isCurrentCompleted" class="completed-row" data-testid="speak-done-badge">
          <text class="completed-text">{{ isCurrentSkipped ? "已听完示范" : "已完成本句跟读" }}</text>
          <view
            class="rerecord-pill"
            role="button"
            tabindex="0"
            data-testid="speak-rerecord-btn"
            @click="onStartRecording"
          >
            <text class="rerecord-pill-text">{{ isCurrentSkipped ? "补录这一句" : "再录一次" }}</text>
          </view>
        </view>

        <text v-else-if="!recorderFailure" class="record-limit-hint">点下面按钮开启录音，单次最多 {{ maxSeconds }} 秒</text>
      </view>

      <view
        v-if="recorderFailure"
        class="recorder-alert"
        :data-error-code="recorderFailure.code"
        data-testid="recorder-error-banner"
      >
        <text class="recorder-alert-title">{{ failureTitle }}</text>
        <text class="recorder-alert-text">{{ failureMessage }}</text>
        <button
          v-if="skipReason"
          class="record-skip-btn"
          :disabled="isSaving"
          data-testid="speak-skip-btn"
          @click="onSkipRecording"
        >这次先听一听</button>
        <text v-else-if="!isCurrentCompleted && !currentClip" class="recorder-alert-text">
          听完这句示范，就可以继续学习。
        </text>
      </view>

      <view v-if="audioError" class="audio-warning" data-testid="speak-audio-error">
        <text class="audio-warning-text">{{ audioError }}</text>
      </view>

      <SaveStatusBanner
        :saving="isSaving"
        :error-message="store.saveErrorMessage"
        @retry="onRetrySave"
      />

      <view class="learn-footer">
        <PrimaryCandyButton
          v-if="isRecording"
          label="停止录音"
          variant="record"
          test-id="speak-stop-btn"
          @click="onStopRecording"
        />
        <PrimaryCandyButton
          v-else-if="isCurrentCompleted"
          :label="nextButtonLabel"
          :variant="allSpeakDone ? 'success' : 'primary'"
          :disabled="isSaving || isRequestingMicrophone"
          test-id="speak-next-btn"
          @click="onAdvance"
        />
        <PrimaryCandyButton
          v-else
          :label="isRequestingMicrophone ? '正在开启麦克风…' : recorderFailure ? '重试录音' : '开始录音'"
          variant="primary"
          :disabled="isSaving || isRequestingMicrophone"
          :loading="isSaving"
          test-id="speak-record-btn"
          @click="onStartRecording"
        />
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { onHide, onShow, onUnload } from "@dcloudio/uni-app";
import LessonProgressHeader from "../../components/LessonProgressHeader.vue";
import PrimaryCandyButton from "../../components/PrimaryCandyButton.vue";
import SaveStatusBanner from "../../components/SaveStatusBanner.vue";
import { HOME_ROUTE, getLexemeById } from "../../learning/animals-lesson";
import {
  MAX_RECORDING_MS,
  MAX_RECORDING_SECONDS,
  createAudioPlayer,
  createVoiceRecorder,
  failureForCode,
  preloadResolvedMediaUrls,
  resolveMediaUrl,
  type RecordedClip,
  type RecordingFailure,
} from "../../media";
import type { MicrophoneSkipReason } from "../../repositories/types";
import { useLearningStore } from "../../stores/learning";

const store = useLearningStore();
const player = createAudioPlayer();
const recorder = createVoiceRecorder();

const maxSeconds = MAX_RECORDING_SECONDS;
const currentIndex = ref(0);
const mediaUrls = ref<Readonly<Record<string, string>>>({});
const isPlayingDemo = ref(false);
const isPlayingClip = ref(false);
const isRequestingMicrophone = ref(false);
const isRecording = ref(false);
const elapsedMs = ref(0);
const audioError = ref<string | null>(null);
const recorderFailure = ref<RecordingFailure | null>(null);
const clipsBySentence = ref<Record<string, RecordedClip>>({});
const heardDemoKeys = ref(new Set<string>());
const pendingSave = ref<{ taskId: string; sentenceId: string; reason?: MicrophoneSkipReason } | null>(null);
let playbackAttempt = 0;
let recordingAttempt = 0;

const sentences = computed(() => store.progress?.lesson.sentences ?? []);
const completedIds = computed(() => store.progress?.speakCompletedIds ?? []);
const currentSentence = computed(() => sentences.value[currentIndex.value] ?? null);
const currentClip = computed(() => {
  const item = currentSentence.value;
  return item ? clipsBySentence.value[item.sentenceId] ?? null : null;
});

const currentImageUrl = computed(() => {
  const item = currentSentence.value;
  if (!item?.illustrationLexemeId) {
    return "";
  }
  const lexeme = getLexemeById(item.illustrationLexemeId);
  if (!lexeme) {
    return "";
  }
  return mediaUrls.value[lexeme.imageKey] ?? `/media/${lexeme.imageKey}`;
});

const isCurrentCompleted = computed(() => {
  const item = currentSentence.value;
  return item ? completedIds.value.includes(item.sentenceId) : false;
});
const isCurrentSkipped = computed(() => {
  const item = currentSentence.value;
  return item ? store.progress?.speakSkippedIds.includes(item.sentenceId) ?? false : false;
});

const currentDemoKey = computed(() => {
  const task = store.progress?.task;
  const item = currentSentence.value;
  return task && item ? `${task.taskId}:${item.sentenceId}` : null;
});

const skipReason = computed<MicrophoneSkipReason | null>(() => {
  const failure = recorderFailure.value;
  const demoKey = currentDemoKey.value;
  if (!failure || isCurrentCompleted.value || currentClip.value || isRecording.value
      || isRequestingMicrophone.value || demoKey === null || !heardDemoKeys.value.has(demoKey)) {
    return null;
  }
  return failure.code === "PERMISSION_DENIED" ? "MIC_PERMISSION_DENIED" : "MIC_UNAVAILABLE";
});

const allSpeakDone = computed(() => store.progress?.steps["step-speak"].completed ?? false);
const isSaving = computed(() => store.savingTargetId !== null);

const progressDots = computed(() =>
  sentences.value.map((item) => ({
    id: item.sentenceId,
    completed: completedIds.value.includes(item.sentenceId),
  })),
);

const recordingPercent = computed(() =>
  Math.min(100, Math.round((elapsedMs.value / MAX_RECORDING_MS) * 100)),
);

const formattedElapsed = computed(() => formatSeconds(elapsedMs.value));
const formattedClipDuration = computed(() =>
  formatSeconds(Math.max(1000, currentClip.value?.durationMs ?? 1000)),
);

const failureTitle = computed(() => {
  const code = recorderFailure.value?.code;
  if (code === "INSECURE_CONTEXT") {
    return "需要 HTTPS 安全连接";
  }
  if (code === "PERMISSION_DENIED") {
    return "未获得麦克风权限";
  }
  if (code === "NO_MICROPHONE") {
    return "未检测到麦克风";
  }
  return "暂时无法录音";
});
const failureMessage = computed(() => recorderFailure.value?.code === "PERMISSION_DENIED"
  ? "请在设置中允许使用麦克风，然后重试。"
  : recorderFailure.value?.message);

const nextButtonLabel = computed(() => {
  if (allSpeakDone.value) {
    return "进入认一认";
  }
  return currentIndex.value < sentences.value.length - 1 ? "下一句" : "去未完成的句子";
});

function formatSeconds(ms: number): string {
  const totalSeconds = Math.min(MAX_RECORDING_SECONDS, Math.floor(ms / 1000));
  return `00:${String(totalSeconds).padStart(2, "0")}`;
}

function stopPlayback(): void {
  playbackAttempt += 1;
  isPlayingDemo.value = false;
  isPlayingClip.value = false;
  player.stop();
}

function releaseAllResources(): void {
  stopPlayback();
  recordingAttempt += 1;
  isRequestingMicrophone.value = false;
  isRecording.value = false;
  elapsedMs.value = 0;
  player.dispose();
  recorder.dispose();
  clipsBySentence.value = {};
  heardDemoKeys.value.clear();
  recorderFailure.value = null;
}

function handlePageHide(): void {
  releaseAllResources();
}

function inspectCapabilityNotice(): void {
  const capability = recorder.checkCapability();
  if (!capability.supported && capability.failure) {
    recorderFailure.value = capability.failure;
  }
}

async function initPage(): Promise<void> {
  store.clearSaveError();
  audioError.value = null;
  inspectCapabilityNotice();

  const state = await store.refresh();
  if (!state) {
    return;
  }
  const keys = new Set<string>();
  for (const sentence of state.lesson.sentences) {
    keys.add(sentence.audioKey);
    if (sentence.illustrationLexemeId) {
      const lexeme = getLexemeById(sentence.illustrationLexemeId);
      if (lexeme) {
        keys.add(lexeme.imageKey);
      }
    }
  }
  mediaUrls.value = await preloadResolvedMediaUrls(Array.from(keys));
}

watch(() => store.progress?.task.taskId, () => {
  const state = store.progress;
  if (!state) {
    return;
  }
  const firstPending = state.lesson.sentences.findIndex((item) => !state.speakCompletedIds.includes(item.sentenceId));
  const firstSkipped = state.lesson.sentences.findIndex((item) => item.sentenceId === state.speakSkippedIds[0]);
  currentIndex.value = firstPending >= 0 ? firstPending : Math.max(0, firstSkipped);
}, { immediate: true });

onMounted(() => {
  if (typeof window !== "undefined") {
    window.addEventListener("pagehide", handlePageHide);
  }
  void initPage();
});

onShow(() => {
  void initPage();
});

onHide(() => {
  releaseAllResources();
});

onUnload(() => {
  releaseAllResources();
});

onBeforeUnmount(() => {
  if (typeof window !== "undefined") {
    window.removeEventListener("pagehide", handlePageHide);
  }
  releaseAllResources();
});

function selectIndex(index: number): void {
  if (index < 0 || index >= sentences.value.length || isSaving.value || isRequestingMicrophone.value) {
    return;
  }
  stopPlayback();
  if (isRecording.value) {
    recordingAttempt += 1;
    recorder.cancel();
    isRecording.value = false;
    elapsedMs.value = 0;
  }
  audioError.value = null;
  pendingSave.value = null;
  store.clearSaveError();
  currentIndex.value = index;
}

async function onPlayDemo(): Promise<void> {
  const item = currentSentence.value;
  const demoKey = currentDemoKey.value;
  if (!item || demoKey === null || isRecording.value || isRequestingMicrophone.value) {
    return;
  }
  if (isPlayingDemo.value) {
    stopPlayback();
    return;
  }
  stopPlayback();
  const attempt = playbackAttempt;
  audioError.value = null;
  const audioUrl = mediaUrls.value[item.audioKey] ?? (await resolveMediaUrl(item.audioKey));
  if (attempt !== playbackAttempt || demoKey !== currentDemoKey.value) {
    return;
  }
  await player.play(audioUrl, {
    onPlay: () => {
      isPlayingDemo.value = true;
    },
    onEnded: () => {
      isPlayingDemo.value = false;
      if (!audioError.value && demoKey === currentDemoKey.value) {
        heardDemoKeys.value.add(demoKey);
      }
    },
    onError: (message) => {
      isPlayingDemo.value = false;
      audioError.value = message;
    },
  });
}

async function onTogglePlayback(): Promise<void> {
  const clip = currentClip.value;
  if (!clip || isRecording.value || isRequestingMicrophone.value) {
    return;
  }
  if (isPlayingClip.value) {
    stopPlayback();
    return;
  }
  stopPlayback();
  audioError.value = null;
  await player.play(clip.url, {
    onPlay: () => {
      isPlayingClip.value = true;
    },
    onEnded: () => {
      isPlayingClip.value = false;
    },
    onError: (message) => {
      isPlayingClip.value = false;
      audioError.value = message;
    },
  });
}

async function persistSentence(sentenceId: string, reason?: MicrophoneSkipReason): Promise<void> {
  const taskId = store.progress?.task.taskId;
  if (!taskId) {
    return;
  }
  pendingSave.value = { taskId, sentenceId, reason };
  const outcome = reason
    ? await store.skipSpeakSentence(sentenceId, reason)
    : await store.saveItem("step-speak", sentenceId);
  if (outcome.saved) {
    pendingSave.value = null;
  }
}

async function onSkipRecording(): Promise<void> {
  const item = currentSentence.value;
  const reason = skipReason.value;
  if (!item || !reason || isSaving.value) {
    return;
  }
  stopPlayback();
  await persistSentence(item.sentenceId, reason);
}

async function onStartRecording(): Promise<void> {
  const item = currentSentence.value;
  if (!item || isRecording.value || isRequestingMicrophone.value || isSaving.value) {
    return;
  }
  stopPlayback();
  audioError.value = null;
  pendingSave.value = null;
  store.clearSaveError();
  recorderFailure.value = null;

  const capability = recorder.checkCapability();
  if (!capability.supported && capability.failure) {
    recorderFailure.value = capability.failure;
    return;
  }

  elapsedMs.value = 0;
  isRequestingMicrophone.value = true;
  const attempt = ++recordingAttempt;
  const demoKey = currentDemoKey.value;
  const isCurrentAttempt = () => attempt === recordingAttempt && demoKey === currentDemoKey.value;
  const onError = (failure: RecordingFailure) => {
    if (!isCurrentAttempt()) {
      return;
    }
    isRecording.value = false;
    elapsedMs.value = 0;
    recorderFailure.value = failure;
  };
  try {
    await recorder.start({
      onTick: (ms) => {
        if (isCurrentAttempt() && !recorderFailure.value) {
          isRecording.value = true;
          elapsedMs.value = ms;
        }
      },
      onComplete: (clip) => {
        if (!isCurrentAttempt() || recorderFailure.value) {
          return;
        }
        if (!clip.url) {
          onError(failureForCode("RECORDING_ERROR"));
          return;
        }
        isRecording.value = false;
        elapsedMs.value = clip.durationMs;
        clipsBySentence.value = { ...clipsBySentence.value, [item.sentenceId]: clip };
        void persistSentence(item.sentenceId);
      },
      onError,
    });
  } catch {
    onError(failureForCode("RECORDING_ERROR"));
  } finally {
    if (attempt === recordingAttempt) {
      isRequestingMicrophone.value = false;
    }
  }
}

function onStopRecording(): void {
  if (!isRecording.value) {
    return;
  }
  recorder.stop();
}

async function onRetrySave(): Promise<void> {
  const draft = pendingSave.value;
  if (!draft || draft.taskId !== store.progress?.task.taskId
      || draft.sentenceId !== currentSentence.value?.sentenceId || isSaving.value) {
    return;
  }
  await persistSentence(draft.sentenceId, draft.reason);
}

function onAdvance(): void {
  stopPlayback();
  audioError.value = null;
  store.clearSaveError();
  pendingSave.value = null;

  if (allSpeakDone.value) {
    releaseAllResources();
    uni.redirectTo({
      url: store.routeAfter("step-speak"),
    });
    return;
  }

  const nextPending = sentences.value.findIndex(
    (item, idx) => idx > currentIndex.value && !completedIds.value.includes(item.sentenceId),
  );
  if (nextPending >= 0) {
    currentIndex.value = nextPending;
    return;
  }
  const firstPending = sentences.value.findIndex((item) => !completedIds.value.includes(item.sentenceId));
  if (firstPending >= 0) {
    currentIndex.value = firstPending;
  }
}

function goHome(): void {
  releaseAllResources();
  uni.reLaunch({
    url: HOME_ROUTE,
  });
}
</script>

<style scoped>
.learn-page {
  box-sizing: border-box;
  min-height: 100vh;
  padding: 20px var(--gy-space-page) 32px;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.learn-shell {
  width: 100%;
  max-width: 440px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.learn-center-card {
  width: 100%;
  max-width: 360px;
  margin-top: 64px;
  padding: 28px 24px;
  box-sizing: border-box;
  border-radius: var(--gy-radius-card);
  background-color: var(--gy-color-surface);
  border: 2px solid var(--gy-color-border);
  box-shadow: var(--gy-shadow-card);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
}

.learn-notice-title {
  color: var(--gy-color-ink);
  font-size: var(--gy-font-subtitle);
  font-weight: 700;
}

.learn-notice-text {
  color: var(--gy-color-muted);
  font-size: 16px;
  line-height: 1.5;
  text-align: center;
}

.speak-card {
  width: 100%;
  box-sizing: border-box;
  padding: 22px 20px;
  border-radius: var(--gy-radius-card);
  background-color: var(--gy-color-surface);
  border: 3px solid var(--gy-color-border);
  box-shadow: var(--gy-shadow-card);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.speak-card.is-recording {
  border-color: var(--gy-color-record);
}

.speak-visual {
  width: 132px;
  height: 132px;
  border-radius: 26px;
  background-color: var(--gy-color-canvas);
  display: flex;
  align-items: center;
  justify-content: center;
}

.speak-image {
  width: 116px;
  height: 116px;
}

.speak-mystery {
  width: 92px;
  height: 92px;
  border-radius: 50%;
  background-color: var(--gy-color-surface-soft);
  border: 3px dashed var(--gy-color-primary-soft);
  display: flex;
  align-items: center;
  justify-content: center;
}

.speak-mystery-mark {
  color: var(--gy-color-primary);
  font-size: 46px;
  font-weight: 800;
}

.speak-en {
  color: var(--gy-color-ink);
  font-size: 28px;
  font-weight: 800;
  line-height: 1.25;
  text-align: center;
}

.speak-zh {
  color: var(--gy-color-muted);
  font-size: 19px;
  font-weight: 600;
  text-align: center;
}

.demo-pill {
  min-height: 48px;
  padding: 0 22px;
  border-radius: var(--gy-radius-pill);
  background-color: var(--gy-color-audio-tint);
  border: 2px solid var(--gy-color-audio-soft);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.demo-pill-text {
  color: var(--gy-color-audio-deep);
  font-size: 17px;
  font-weight: 700;
}

.record-meter {
  width: 100%;
  margin-top: 6px;
  padding: 14px 16px;
  box-sizing: border-box;
  border-radius: 20px;
  background-color: var(--gy-color-record-tint);
  border: 2px solid var(--gy-color-record-soft);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.record-meter-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.record-live-dot {
  color: var(--gy-color-record-deep);
  font-size: 16px;
  font-weight: 700;
}

.record-timer {
  color: var(--gy-color-ink);
  font-size: 16px;
  font-weight: 700;
}

.record-bar-bg {
  width: 100%;
  height: 10px;
  border-radius: var(--gy-radius-pill);
  background-color: rgba(220, 70, 82, 0.16);
  overflow: hidden;
}

.record-bar-fill {
  height: 100%;
  border-radius: var(--gy-radius-pill);
  background-color: var(--gy-color-record);
  transition: width 0.1s linear;
}

.playback-box,
.completed-row {
  width: 100%;
  margin-top: 4px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 10px;
}

.playback-pill {
  min-height: 48px;
  padding: 0 20px;
  border-radius: var(--gy-radius-pill);
  background-color: var(--gy-color-success-tint);
  border: 2px solid var(--gy-color-success);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.playback-pill-text {
  color: var(--gy-color-success-deep);
  font-size: 16px;
  font-weight: 700;
}

.rerecord-pill {
  min-height: 48px;
  padding: 0 18px;
  border-radius: var(--gy-radius-pill);
  background-color: var(--gy-color-canvas);
  border: 2px solid var(--gy-color-border);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.rerecord-pill-text {
  color: var(--gy-color-ink);
  font-size: 16px;
  font-weight: 700;
}

.completed-text {
  padding: 8px 16px;
  border-radius: var(--gy-radius-pill);
  background-color: var(--gy-color-success-tint);
  color: var(--gy-color-success-deep);
  font-size: 16px;
  font-weight: 700;
}

.record-limit-hint {
  color: var(--gy-color-muted);
  font-size: 15px;
  text-align: center;
}

.recorder-alert {
  width: 100%;
  box-sizing: border-box;
  padding: 16px 18px;
  border-radius: 22px;
  background-color: var(--gy-color-warm-tint);
  border: 2px solid var(--gy-color-warm);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.recorder-alert-title {
  color: var(--gy-color-ink);
  font-size: 17px;
  font-weight: 700;
}

.recorder-alert-text {
  color: var(--gy-color-ink);
  font-size: 15px;
  line-height: 1.5;
}

.record-skip-btn {
  align-self: flex-start;
  min-height: 48px;
  margin: 4px 0 0;
  padding: 0 18px;
  border: 1px solid var(--gy-color-border);
  border-radius: var(--gy-radius-pill);
  background: var(--gy-color-surface);
  color: var(--gy-color-ink);
  font-size: 16px;
  font-weight: 700;
  line-height: 46px;
}

.record-skip-btn::after {
  border: none;
}

.audio-warning {
  width: 100%;
  box-sizing: border-box;
  padding: 14px 18px;
  border-radius: 20px;
  background-color: var(--gy-color-warm-tint);
  border: 2px solid var(--gy-color-warm);
}

.audio-warning-text {
  color: var(--gy-color-ink);
  font-size: 16px;
  font-weight: 600;
}

.learn-footer {
  width: 100%;
}
</style>
