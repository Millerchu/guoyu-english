<template>
  <view class="learn-page">
    <view v-if="store.loading && !store.progress" class="learn-center-card">
      <text class="learn-notice-text">正在准备认一认...</text>
    </view>

    <view v-else-if="!store.progress" class="learn-center-card" data-testid="missing-task-card">
      <text class="learn-notice-title">还没有准备今日任务</text>
      <text class="learn-notice-text">{{ store.loadError ?? "请返回首页，完成配对并获取今日任务后再开始学习。" }}</text>
      <PrimaryCandyButton label="回到首页" test-id="missing-back-home" @click="goHome" />
    </view>

    <view v-else class="learn-shell">
      <LessonProgressHeader
        step-badge="第 3 步 · 认一认"
        :items="progressDots"
        :current-index="currentIndex"
        :completed-count="completedIds.length"
        :total-items="questions.length"
        @back="goHome"
        @select="selectIndex"
      />

      <view v-if="currentQuestion" class="recognize-prompt-card" data-testid="recognize-question" :data-question-id="currentQuestion.questionId">
        <text class="recognize-instruction">听一听，选出对应的动物</text>
        <view
          class="prompt-audio-btn"
          :class="{ 'is-playing': isPlaying }"
          role="button"
          tabindex="0"
          data-testid="recognize-play-btn"
          @click="onPlayPrompt"
        >
          <text class="prompt-audio-text">{{ isPlaying ? "正在播放读音..." : "点我听单词" }}</text>
        </view>
      </view>

      <view
        v-if="currentQuestion"
        class="options-grid"
        :class="currentQuestion.options.length === 3 ? 'cols-3' : 'cols-2'"
        data-testid="recognize-options"
      >
        <view
          v-for="option in currentQuestion.options"
          :key="option.optionId"
          class="option-card"
          :class="{
            'is-correct': isCurrentCompleted && option.lexemeId === currentQuestion.correctLexemeId,
            'is-try-again': lastWrongOptionId === option.optionId,
          }"
          role="button"
          tabindex="0"
          :data-option-id="option.optionId"
          :data-lexeme-id="option.lexemeId"
          @click="onSelectOption(option.optionId)"
        >
          <image
            class="option-image"
            :src="imageUrlFor(option.imageKey)"
            mode="aspectFit"
          />
        </view>
      </view>

      <view v-if="feedbackState === 'try-again'" class="try-again-banner" data-testid="recognize-try-again">
        <text class="try-again-text">再试试，再听一次选出正确动物吧</text>
      </view>

      <view v-else-if="isCurrentCompleted" class="correct-banner" data-testid="recognize-correct-banner">
        <text class="correct-banner-text">选对啦，真棒！</text>
      </view>

      <view v-if="audioError" class="audio-warning" data-testid="recognize-audio-error">
        <text class="audio-warning-text">{{ audioError }}</text>
      </view>

      <SaveStatusBanner
        :saving="isSaving"
        :error-message="store.saveErrorMessage"
        @retry="onRetrySave"
      />

      <view class="learn-footer">
        <PrimaryCandyButton
          v-if="isCurrentCompleted"
          :label="nextButtonLabel"
          :variant="allRecognizeDone ? 'success' : 'primary'"
          :disabled="isSaving"
          test-id="recognize-next-btn"
          @click="onAdvance"
        />
        <PrimaryCandyButton
          v-else
          :label="isPlaying ? '正在播放...' : '再听一次'"
          variant="audio"
          :disabled="isSaving"
          :loading="isSaving"
          test-id="recognize-primary-audio-btn"
          @click="onPlayPrompt"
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
import { HOME_ROUTE, STEP_TITLES } from "../../learning/animals-lesson";
import { createUuidV4 } from "../../learning/uuid";
import { createAudioPlayer, preloadResolvedMediaUrls, resolveMediaUrl } from "../../media";
import { useLearningStore } from "../../stores/learning";

const store = useLearningStore();
const player = createAudioPlayer();
const sessionId = createUuidV4();

const currentIndex = ref(0);
const initializedIndex = ref(false);
const isPlaying = ref(false);
const audioError = ref<string | null>(null);
const feedbackState = ref<"idle" | "try-again" | "correct">("idle");
const lastWrongOptionId = ref<string | null>(null);
const pendingOptionId = ref<string | null>(null);
const mediaUrls = ref<Readonly<Record<string, string>>>({});

const questions = computed(() => store.progress?.lesson.questions ?? []);
const completedIds = computed(() => store.progress?.recognizeCompletedIds ?? []);
const currentQuestion = computed(() => questions.value[currentIndex.value] ?? null);

const isCurrentCompleted = computed(() => {
  const q = currentQuestion.value;
  return q ? completedIds.value.includes(q.questionId) : false;
});

const allRecognizeDone = computed(() => store.progress?.steps["step-recognize"].completed ?? false);
const isSaving = computed(() => store.savingTargetId !== null);

const progressDots = computed(() =>
  questions.value.map((q) => ({
    id: q.questionId,
    completed: completedIds.value.includes(q.questionId),
  })),
);

const nextButtonLabel = computed(() => {
  if (allRecognizeDone.value) {
    const nextStep = store.nextStepAfter("step-recognize");
    return nextStep ? `进入${STEP_TITLES[nextStep]}` : "完成今日学习";
  }
  return currentIndex.value < questions.value.length - 1 ? "下一题" : "去未完成的题目";
});

function imageUrlFor(imageKey: string): string {
  return mediaUrls.value[imageKey] ?? `/media/${imageKey}`;
}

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
  const keys = new Set<string>();
  for (const question of state.lesson.questions) {
    keys.add(question.audioKey);
    for (const option of question.options) {
      keys.add(option.imageKey);
    }
  }
  mediaUrls.value = await preloadResolvedMediaUrls(Array.from(keys));

  if (!initializedIndex.value) {
    const firstPending = state.lesson.questions.findIndex(
      (q) => !state.recognizeCompletedIds.includes(q.questionId),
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
  if (index < 0 || index >= questions.value.length || isSaving.value || pendingOptionId.value) {
    return;
  }
  player.stop();
  isPlaying.value = false;
  audioError.value = null;
  feedbackState.value = "idle";
  lastWrongOptionId.value = null;
  store.clearSaveError();
  currentIndex.value = index;
}

async function onPlayPrompt(): Promise<void> {
  const q = currentQuestion.value;
  if (!q) {
    return;
  }
  audioError.value = null;
  const audioUrl = mediaUrls.value[q.audioKey] ?? (await resolveMediaUrl(q.audioKey));
  await player.play(audioUrl, {
    onPlay: () => {
      isPlaying.value = true;
    },
    onEnded: () => {
      isPlaying.value = false;
    },
    onError: (message) => {
      isPlaying.value = false;
      audioError.value = message;
    },
  });
}

async function onSelectOption(optionId: string): Promise<void> {
  if (pendingOptionId.value || isSaving.value || isCurrentCompleted.value) return;
  pendingOptionId.value = optionId;
  await onRetrySave();
}

async function onRetrySave(): Promise<void> {
  const question = currentQuestion.value;
  const option = question?.options.find((item) => item.optionId === pendingOptionId.value);
  if (!question || !option || isSaving.value || isCurrentCompleted.value) return;
  const outcome = await store.saveQuestionAnswer(question.questionId, option.optionId, sessionId);
  if (!outcome.saved) return;

  const completed = outcome.progress.recognizeCompletedIds.includes(question.questionId);
  const wrong = !completed && option.lexemeId !== question.correctLexemeId;
  feedbackState.value = completed ? "correct" : wrong ? "try-again" : "idle";
  lastWrongOptionId.value = wrong ? option.optionId : null;
  pendingOptionId.value = null;
}

function onAdvance(): void {
  player.stop();
  isPlaying.value = false;
  audioError.value = null;
  feedbackState.value = "idle";
  lastWrongOptionId.value = null;
  store.clearSaveError();

  if (allRecognizeDone.value) {
    uni.redirectTo({
      url: store.routeAfter("step-recognize"),
    });
    return;
  }

  const nextPending = questions.value.findIndex(
    (q, idx) => idx > currentIndex.value && !completedIds.value.includes(q.questionId),
  );
  if (nextPending >= 0) {
    currentIndex.value = nextPending;
    return;
  }
  const firstPending = questions.value.findIndex((q) => !completedIds.value.includes(q.questionId));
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
  max-width: 460px;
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

.recognize-prompt-card {
  width: 100%;
  box-sizing: border-box;
  padding: 20px;
  border-radius: var(--gy-radius-card);
  background-color: var(--gy-color-surface);
  border: 2px solid var(--gy-color-border);
  box-shadow: var(--gy-shadow-card);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
}

.recognize-instruction {
  color: var(--gy-color-ink);
  font-size: 20px;
  font-weight: 700;
}

.prompt-audio-btn {
  min-height: 52px;
  padding: 0 26px;
  border-radius: var(--gy-radius-pill);
  background-color: var(--gy-color-audio-tint);
  border: 2px solid var(--gy-color-audio);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.prompt-audio-btn.is-playing {
  background-color: var(--gy-color-audio);
}

.prompt-audio-text {
  color: var(--gy-color-audio-deep);
  font-size: 18px;
  font-weight: 700;
}

.prompt-audio-btn.is-playing .prompt-audio-text {
  color: var(--gy-color-on-primary);
}

.options-grid {
  width: 100%;
  display: grid;
  gap: 14px;
}

.options-grid.cols-2 {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.options-grid.cols-3 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.option-card {
  aspect-ratio: 1 / 1;
  min-height: 120px;
  padding: 12px;
  box-sizing: border-box;
  border-radius: 26px;
  background-color: var(--gy-color-surface);
  border: 4px solid var(--gy-color-border);
  box-shadow: var(--gy-shadow-card);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.14s ease, border-color 0.14s ease, background-color 0.14s ease;
  cursor: pointer;
}

.option-card:active {
  transform: scale(0.97);
}

.option-card.is-correct {
  border-color: var(--gy-color-success);
  background-color: var(--gy-color-success-tint);
}

.option-card.is-try-again {
  border-color: var(--gy-color-warm);
  background-color: var(--gy-color-warm-tint);
}

.option-image {
  width: 100%;
  height: 100%;
}

.try-again-banner {
  width: 100%;
  box-sizing: border-box;
  padding: 14px 18px;
  border-radius: 22px;
  background-color: var(--gy-color-warm-tint);
  border: 2px solid var(--gy-color-warm);
  text-align: center;
}

.try-again-text {
  color: var(--gy-color-ink);
  font-size: 17px;
  font-weight: 700;
}

.correct-banner {
  width: 100%;
  box-sizing: border-box;
  padding: 14px 18px;
  border-radius: 22px;
  background-color: var(--gy-color-success-tint);
  border: 2px solid var(--gy-color-success);
  text-align: center;
}

.correct-banner-text {
  color: var(--gy-color-success-deep);
  font-size: 18px;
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
