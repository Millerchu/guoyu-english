<template>
  <view class="learn-page">
    <view v-if="store.loading && !store.progress" class="learn-center-card">
      <text class="learn-notice-text">正在准备动物课...</text>
    </view>

    <view v-else-if="!store.progress" class="learn-center-card" data-testid="missing-task-card">
      <text class="learn-notice-title">还没有准备今日任务</text>
      <text class="learn-notice-text">{{ store.loadError ?? "请返回首页，完成配对并获取今日任务后再开始学习。" }}</text>
      <PrimaryCandyButton label="回到首页" test-id="missing-back-home" @click="goHome" />
    </view>

    <view v-else class="learn-shell">
      <LessonProgressHeader
        step-badge="第 1 步 · 听一听"
        :items="progressDots"
        :current-index="currentIndex"
        :completed-count="completedIds.length"
        :total-items="lexemes.length"
        @back="goHome"
        @select="selectIndex"
      />

      <view v-if="currentLexeme" class="listen-card" :class="{ 'is-playing': isPlaying }" data-testid="listen-card">
        <view class="listen-image-wrap" role="button" tabindex="0" @click="onPlayCurrent">
          <image
            v-if="currentImageUrl"
            class="listen-image"
            :src="currentImageUrl"
            mode="aspectFit"
          />
        </view>

        <text class="listen-word-en" data-testid="listen-word-en">{{ currentLexeme.wordEn }}</text>
        <text class="listen-word-zh" data-testid="listen-word-zh">{{ currentLexeme.wordZh }}</text>

        <view class="listen-status-row">
          <view v-if="isPlaying" class="status-pill is-playing" data-testid="listen-playing-badge">
            <text class="status-pill-text">正在播放读音...</text>
          </view>
          <view v-else-if="isCurrentCompleted" class="status-pill is-done" data-testid="listen-done-badge">
            <text class="status-pill-text">已听完</text>
          </view>
          <view v-else class="status-pill is-idle">
            <text class="status-pill-text">点下面按钮听读音</text>
          </view>
        </view>

        <view
          v-if="isCurrentCompleted"
          class="replay-chip"
          role="button"
          tabindex="0"
          data-testid="listen-replay-btn"
          @click="onPlayCurrent"
        >
          <text class="replay-chip-text">再听一遍</text>
        </view>
      </view>

      <view v-if="audioError" class="audio-warning" data-testid="listen-audio-error">
        <text class="audio-warning-text">{{ audioError }}</text>
      </view>

      <SaveStatusBanner
        :saving="isSaving"
        :error-message="store.saveErrorMessage"
        @retry="onRetrySave"
      />

      <view class="learn-footer">
        <PrimaryCandyButton
          v-if="!isCurrentCompleted"
          :label="isPlaying ? '正在播放...' : '听一听'"
          variant="audio"
          :disabled="isSaving"
          :loading="isSaving"
          test-id="listen-primary-btn"
          @click="onPlayCurrent"
        />
        <PrimaryCandyButton
          v-else
          :label="nextButtonLabel"
          :variant="allListenDone ? 'success' : 'primary'"
          :disabled="isSaving"
          test-id="listen-next-btn"
          @click="onAdvance"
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
import { HOME_ROUTE } from "../../learning/animals-lesson";
import { createAudioPlayer, preloadResolvedMediaUrls, resolveMediaUrl } from "../../media";
import { useLearningStore } from "../../stores/learning";

const store = useLearningStore();
const player = createAudioPlayer();

const currentIndex = ref(0);
const isPlaying = ref(false);
const audioError = ref<string | null>(null);
const mediaUrls = ref<Readonly<Record<string, string>>>({});
const initializedIndex = ref(false);

const lexemes = computed(() => store.progress?.lesson.lexemes ?? []);
const completedIds = computed(() => store.progress?.listenCompletedIds ?? []);
const currentLexeme = computed(() => lexemes.value[currentIndex.value] ?? null);
const currentImageUrl = computed(() => {
  const item = currentLexeme.value;
  if (!item) {
    return "";
  }
  return mediaUrls.value[item.imageKey] ?? `/media/${item.imageKey}`;
});

const isCurrentCompleted = computed(() => {
  const item = currentLexeme.value;
  return item ? completedIds.value.includes(item.lexemeId) : false;
});

const allListenDone = computed(() => store.progress?.steps["step-listen"].completed ?? false);
const isSaving = computed(() => store.savingTargetId !== null);

const progressDots = computed(() =>
  lexemes.value.map((item) => ({
    id: item.lexemeId,
    completed: completedIds.value.includes(item.lexemeId),
  })),
);

const nextButtonLabel = computed(() => {
  if (allListenDone.value) {
    return "进入跟我说";
  }
  return currentIndex.value < lexemes.value.length - 1 ? "下一个单词" : "去未听的单词";
});

function releaseResources(): void {
  isPlaying.value = false;
  player.dispose();
}

function handlePageHide(): void {
  releaseResources();
}

async function initPage(): Promise<void> {
  store.clearSaveError();
  audioError.value = null;
  const state = await store.refresh();
  if (!state) {
    return;
  }
  const keys = state.lesson.lexemes.flatMap((item) => [item.imageKey, item.audioKey]);
  mediaUrls.value = await preloadResolvedMediaUrls(keys);

  if (!initializedIndex.value) {
    const firstPending = state.lesson.lexemes.findIndex(
      (item) => !state.listenCompletedIds.includes(item.lexemeId),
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
  releaseResources();
});

onUnload(() => {
  releaseResources();
});

onBeforeUnmount(() => {
  if (typeof window !== "undefined") {
    window.removeEventListener("pagehide", handlePageHide);
  }
  releaseResources();
});

function selectIndex(index: number): void {
  if (index < 0 || index >= lexemes.value.length) {
    return;
  }
  player.stop();
  isPlaying.value = false;
  audioError.value = null;
  store.clearSaveError();
  currentIndex.value = index;
}

async function persistCurrentWord(lexemeId: string): Promise<void> {
  if (completedIds.value.includes(lexemeId)) {
    return;
  }
  await store.saveItem("step-listen", lexemeId);
}

async function onPlayCurrent(): Promise<void> {
  const item = currentLexeme.value;
  if (!item || isSaving.value) {
    return;
  }
  audioError.value = null;
  store.clearSaveError();
  const audioUrl = mediaUrls.value[item.audioKey] ?? (await resolveMediaUrl(item.audioKey));
  await player.play(audioUrl, {
    onPlay: () => {
      isPlaying.value = true;
    },
    onEnded: () => {
      isPlaying.value = false;
      void persistCurrentWord(item.lexemeId);
    },
    onError: (message) => {
      isPlaying.value = false;
      audioError.value = message;
    },
  });
}

async function onRetrySave(): Promise<void> {
  const item = currentLexeme.value;
  if (!item || isSaving.value) {
    return;
  }
  await persistCurrentWord(item.lexemeId);
}

function onAdvance(): void {
  player.stop();
  isPlaying.value = false;
  audioError.value = null;
  store.clearSaveError();

  if (allListenDone.value) {
    uni.redirectTo({
      url: store.routeAfter("step-listen"),
    });
    return;
  }

  const nextPending = lexemes.value.findIndex(
    (item, idx) => idx > currentIndex.value && !completedIds.value.includes(item.lexemeId),
  );
  if (nextPending >= 0) {
    currentIndex.value = nextPending;
    return;
  }
  const firstPending = lexemes.value.findIndex((item) => !completedIds.value.includes(item.lexemeId));
  if (firstPending >= 0) {
    currentIndex.value = firstPending;
  }
}

function goHome(): void {
  releaseResources();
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
  gap: 20px;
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

.listen-card {
  width: 100%;
  box-sizing: border-box;
  padding: 24px 20px;
  border-radius: var(--gy-radius-card);
  background-color: var(--gy-color-surface);
  border: 3px solid var(--gy-color-border);
  box-shadow: var(--gy-shadow-card);
  display: flex;
  flex-direction: column;
  align-items: center;
  transition: border-color 0.2s ease;
}

.listen-card.is-playing {
  border-color: var(--gy-color-audio);
}

.listen-image-wrap {
  width: 210px;
  height: 210px;
  border-radius: 32px;
  background-color: var(--gy-color-canvas);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.listen-image {
  width: 184px;
  height: 184px;
}

.listen-word-en {
  margin-top: 18px;
  color: var(--gy-color-ink);
  font-size: 38px;
  font-weight: 800;
  line-height: 1.15;
}

.listen-word-zh {
  margin-top: 6px;
  color: var(--gy-color-muted);
  font-size: 22px;
  font-weight: 600;
}

.listen-status-row {
  margin-top: 16px;
}

.status-pill {
  padding: 8px 18px;
  border-radius: var(--gy-radius-pill);
}

.status-pill.is-idle {
  background-color: var(--gy-color-surface-soft);
}

.status-pill.is-playing {
  background-color: var(--gy-color-audio-tint);
}

.status-pill.is-done {
  background-color: var(--gy-color-success-tint);
}

.status-pill-text {
  color: var(--gy-color-ink);
  font-size: 16px;
  font-weight: 700;
}

.replay-chip {
  margin-top: 14px;
  min-height: 44px;
  padding: 0 20px;
  border-radius: var(--gy-radius-pill);
  background-color: var(--gy-color-audio-tint);
  border: 2px solid var(--gy-color-audio-soft);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.replay-chip-text {
  color: var(--gy-color-audio-deep);
  font-size: 16px;
  font-weight: 700;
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
