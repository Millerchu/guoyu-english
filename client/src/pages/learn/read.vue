<template>
  <view class="learn-page">
    <view v-if="store.loading && !store.progress" class="learn-center-card">
      <text class="learn-notice-text">正在准备读一句...</text>
    </view>

    <view v-else-if="!store.progress" class="learn-center-card" data-testid="missing-task-card">
      <text class="learn-notice-title">还没有准备今日任务</text>
      <text class="learn-notice-text">{{ store.loadError ?? "请返回首页，完成配对并获取今日任务后再开始学习。" }}</text>
      <PrimaryCandyButton label="回到首页" test-id="missing-back-home" @click="goHome" />
    </view>

    <view v-else class="learn-shell">
      <LessonProgressHeader
        step-badge="第 4 步 · 读一句"
        :items="progressDots"
        :current-index="currentIndex"
        :completed-count="completedIds.length"
        :total-items="sentences.length"
        @back="goHome"
        @select="selectIndex"
      />

      <view v-if="currentSentence" class="read-card" :class="{ 'is-recording': isRecording }" data-testid="read-card">
        <view class="read-visual">
          <image
            v-if="currentImageUrl"
            class="read-image"
            :src="currentImageUrl"
            mode="aspectFit"
          />
          <view v-else class="read-mystery">
            <text class="read-mystery-mark">?</text>
          </view>
        </view>

        <view class="read-word-row" data-testid="read-word-chips">
          <view
            v-for="token in wordTokens"
            :key="token.key"
            class="read-word-chip"
            :class="{
              'is-keyword': token.isKeyword,
              'is-playing': playingTokenKey === token.key,
            }"
            role="button"
            tabindex="0"
            data-testid="read-word-chip"
            :data-audio-key="token.audioKey"
            @click="onPlayWordToken(token)"
          >
            <text class="read-word-chip-text">{{ token.displayText }}</text>
          </view>
        </view>
        <text class="read-tap-tip">点单词听单读，点下面听整句</text>
        <text class="read-zh" data-testid="read-sentence-zh">{{ currentSentence.textZh }}</text>

        <view
          class="demo-pill"
          role="button"
          tabindex="0"
          data-testid="read-demo-btn"
          @click="onPlayDemo"
        >
          <text class="demo-pill-text">{{ isPlayingDemo ? "正在听整句..." : "听整句示范" }}</text>
        </view>

        <view v-if="isRecording" class="record-meter" data-testid="read-record-status">
          <view class="record-meter-top">
            <text class="record-live-dot">● 正在录音</text>
            <text class="record-timer" data-testid="read-record-timer">{{ formattedElapsed }} / 00:30</text>
          </view>
          <view class="record-bar-bg">
            <view class="record-bar-fill" :style="{ width: `${recordingPercent}%` }" />
          </view>
        </view>

        <view v-else-if="currentClip" class="playback-box" data-testid="read-playback-box">
          <view
            class="playback-pill"
            role="button"
            tabindex="0"
            data-testid="read-replay-btn"
            @click="onTogglePlayback"
          >
            <text class="playback-pill-text">
              {{ isPlayingClip ? "停止回放" : `回放我的朗读 (${formattedClipDuration})` }}
            </text>
          </view>
          <view
            class="rerecord-pill"
            role="button"
            tabindex="0"
            data-testid="read-rerecord-btn"
            @click="onStartRecording"
          >
            <text class="rerecord-pill-text">再读一次</text>
          </view>
        </view>

        <view v-else-if="isCurrentCompleted" class="completed-row" data-testid="read-done-badge">
          <text class="completed-text">已完成本句朗读</text>
          <view
            class="rerecord-pill"
            role="button"
            tabindex="0"
            data-testid="read-rerecord-btn"
            @click="onStartRecording"
          >
            <text class="rerecord-pill-text">再读一次</text>
          </view>
        </view>

        <text v-else class="record-limit-hint">点下面按钮大声读一句，单次最多 {{ maxSeconds }} 秒</text>
      </view>

      <view
        v-if="recorderFailure"
        class="recorder-alert"
        :data-error-code="recorderFailure.code"
        data-testid="recorder-error-banner"
      >
        <text class="recorder-alert-title">{{ failureTitle }}</text>
        <text class="recorder-alert-text">{{ recorderFailure.message }}</text>
      </view>

      <view v-if="audioError" class="audio-warning" data-testid="read-audio-error">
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
          test-id="read-stop-btn"
          @click="onStopRecording"
        />
        <PrimaryCandyButton
          v-else-if="isCurrentCompleted"
          :label="nextButtonLabel"
          :variant="allReadDone ? 'success' : 'primary'"
          :disabled="isSaving"
          test-id="read-next-btn"
          @click="onAdvance"
        />
        <PrimaryCandyButton
          v-else
          :label="recorderFailure ? '重试录音' : '开始读一句'"
          variant="primary"
          :disabled="isSaving"
          :loading="isSaving"
          test-id="read-record-btn"
          @click="onStartRecording"
        />
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { onHide, onShow, onUnload } from "@dcloudio/uni-app";
import LessonProgressHeader from "../../components/LessonProgressHeader.vue";
import PrimaryCandyButton from "../../components/PrimaryCandyButton.vue";
import SaveStatusBanner from "../../components/SaveStatusBanner.vue";
import {
  HOME_ROUTE,
  STEP_TITLES,
  getLexemeById,
  tokenizeSentenceForRead,
  type ReadWordToken,
} from "../../learning/animals-lesson";
import {
  MAX_RECORDING_MS,
  MAX_RECORDING_SECONDS,
  createAudioPlayer,
  createVoiceRecorder,
  preloadResolvedMediaUrls,
  resolveMediaUrl,
  type RecordedClip,
  type RecordingFailure,
} from "../../media";
import { useLearningStore } from "../../stores/learning";

const store = useLearningStore();
const player = createAudioPlayer();
const recorder = createVoiceRecorder();

const maxSeconds = MAX_RECORDING_SECONDS;
const currentIndex = ref(0);
const initializedIndex = ref(false);
const mediaUrls = ref<Readonly<Record<string, string>>>({});
const isPlayingDemo = ref(false);
const playingTokenKey = ref<string | null>(null);
const isPlayingClip = ref(false);
const isRecording = ref(false);
const elapsedMs = ref(0);
const audioError = ref<string | null>(null);
const recorderFailure = ref<RecordingFailure | null>(null);
const clipsBySentence = ref<Record<string, RecordedClip>>({});

const sentences = computed(() => store.progress?.lesson.sentences ?? []);
const completedIds = computed(() => store.progress?.readCompletedIds ?? []);
const currentSentence = computed(() => sentences.value[currentIndex.value] ?? null);
const wordTokens = computed(() =>
  currentSentence.value ? tokenizeSentenceForRead(currentSentence.value) : [],
);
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

const allReadDone = computed(() => store.progress?.steps["step-read"].completed ?? false);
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

const nextButtonLabel = computed(() => {
  if (allReadDone.value) {
    const nextStep = store.nextStepAfter("step-read");
    return nextStep ? `进入${STEP_TITLES[nextStep]}` : "完成今日学习";
  }
  return currentIndex.value < sentences.value.length - 1 ? "下一句" : "去未完成的句子";
});

function formatSeconds(ms: number): string {
  const totalSeconds = Math.min(MAX_RECORDING_SECONDS, Math.floor(ms / 1000));
  return `00:${String(totalSeconds).padStart(2, "0")}`;
}

function stopPlayback(): void {
  isPlayingDemo.value = false;
  playingTokenKey.value = null;
  isPlayingClip.value = false;
  player.stop();
}

function releaseAllResources(): void {
  stopPlayback();
  isRecording.value = false;
  elapsedMs.value = 0;
  player.dispose();
  recorder.dispose();
  clipsBySentence.value = {};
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
  for (const lexeme of state.lesson.lexemes) {
    keys.add(lexeme.imageKey);
    keys.add(lexeme.audioKey);
  }
  for (const sentence of state.lesson.sentences) {
    keys.add(sentence.audioKey);
  }
  mediaUrls.value = await preloadResolvedMediaUrls(Array.from(keys));

  if (!initializedIndex.value) {
    const firstPending = state.lesson.sentences.findIndex(
      (item) => !state.readCompletedIds.includes(item.sentenceId),
    );
    currentIndex.value = firstPending >= 0 ? firstPending : 0;
    initializedIndex.value = true;
  }
}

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
  if (index < 0 || index >= sentences.value.length || isSaving.value) {
    return;
  }
  stopPlayback();
  if (isRecording.value) {
    recorder.cancel();
    isRecording.value = false;
    elapsedMs.value = 0;
  }
  // #ifdef APP-PLUS
  else {
    // 切句时也撤销仍在等待系统权限的原生请求。
    recorder.cancel();
  }
  // #endif
  audioError.value = null;
  store.clearSaveError();
  currentIndex.value = index;
}

async function onPlayWordToken(token: ReadWordToken): Promise<void> {
  if (isRecording.value) {
    return;
  }
  if (playingTokenKey.value === token.key) {
    stopPlayback();
    return;
  }
  stopPlayback();
  audioError.value = null;
  const audioUrl = mediaUrls.value[token.audioKey] ?? (await resolveMediaUrl(token.audioKey));
  await player.play(audioUrl, {
    onPlay: () => {
      playingTokenKey.value = token.key;
    },
    onEnded: () => {
      playingTokenKey.value = null;
    },
    onError: (message) => {
      playingTokenKey.value = null;
      audioError.value = message;
    },
  });
}

async function onPlayDemo(): Promise<void> {
  const item = currentSentence.value;
  if (!item || isRecording.value) {
    return;
  }
  if (isPlayingDemo.value) {
    stopPlayback();
    return;
  }
  stopPlayback();
  audioError.value = null;
  const audioUrl = mediaUrls.value[item.audioKey] ?? (await resolveMediaUrl(item.audioKey));
  await player.play(audioUrl, {
    onPlay: () => {
      isPlayingDemo.value = true;
    },
    onEnded: () => {
      isPlayingDemo.value = false;
    },
    onError: (message) => {
      isPlayingDemo.value = false;
      audioError.value = message;
    },
  });
}

async function onTogglePlayback(): Promise<void> {
  const clip = currentClip.value;
  if (!clip || isRecording.value) {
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

async function persistSentence(sentenceId: string): Promise<void> {
  await store.saveItem("step-read", sentenceId);
}

async function onStartRecording(): Promise<void> {
  const item = currentSentence.value;
  if (!item || isRecording.value || isSaving.value) {
    return;
  }
  stopPlayback();
  audioError.value = null;
  store.clearSaveError();
  recorderFailure.value = null;

  const capability = recorder.checkCapability();
  if (!capability.supported && capability.failure) {
    recorderFailure.value = capability.failure;
    return;
  }

  elapsedMs.value = 0;
  const targetSentenceId = item.sentenceId;
  await recorder.start({
    onTick: (ms) => {
      isRecording.value = true;
      elapsedMs.value = ms;
    },
    onComplete: (clip) => {
      isRecording.value = false;
      elapsedMs.value = clip.durationMs;
      clipsBySentence.value = {
        ...clipsBySentence.value,
        [targetSentenceId]: clip,
      };
      void persistSentence(targetSentenceId);
    },
    onError: (failure) => {
      isRecording.value = false;
      elapsedMs.value = 0;
      recorderFailure.value = failure;
    },
  });
}

function onStopRecording(): void {
  if (!isRecording.value) {
    return;
  }
  recorder.stop();
}

async function onRetrySave(): Promise<void> {
  const item = currentSentence.value;
  if (!item || isSaving.value) {
    return;
  }
  await persistSentence(item.sentenceId);
}

function onAdvance(): void {
  stopPlayback();
  audioError.value = null;
  store.clearSaveError();

  if (allReadDone.value) {
    releaseAllResources();
    uni.redirectTo({
      url: store.routeAfter("step-read"),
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

.read-card {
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

.read-card.is-recording {
  border-color: var(--gy-color-record);
}

.read-visual {
  width: 124px;
  height: 124px;
  border-radius: 26px;
  background-color: var(--gy-color-canvas);
  display: flex;
  align-items: center;
  justify-content: center;
}

.read-image {
  width: 108px;
  height: 108px;
}

.read-mystery {
  width: 86px;
  height: 86px;
  border-radius: 50%;
  background-color: var(--gy-color-surface-soft);
  border: 3px dashed var(--gy-color-primary-soft);
  display: flex;
  align-items: center;
  justify-content: center;
}

.read-mystery-mark {
  color: var(--gy-color-primary);
  font-size: 42px;
  font-weight: 800;
}

.read-word-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  width: 100%;
}

.read-word-chip {
  min-height: 44px;
  padding: 6px 14px;
  border-radius: 16px;
  background-color: var(--gy-color-canvas);
  border: 2px solid var(--gy-color-border);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: transform 0.12s ease, background-color 0.12s ease, border-color 0.12s ease;
}

.read-word-chip:active {
  transform: scale(0.96);
}

.read-word-chip.is-keyword {
  background-color: var(--gy-color-warm-tint);
  border-color: var(--gy-color-warm);
}

.read-word-chip.is-playing {
  background-color: var(--gy-color-audio-tint);
  border-color: var(--gy-color-audio);
}

.read-word-chip-text {
  color: var(--gy-color-ink);
  font-size: 24px;
  font-weight: 800;
  line-height: 1.2;
}

.read-tap-tip {
  color: var(--gy-color-muted);
  font-size: 13px;
  text-align: center;
}

.read-zh {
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
