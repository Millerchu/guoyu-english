<template>
  <view class="learn-page">
    <view v-if="(freeMode ? freeLoading : store.loading) && !ready" class="learn-center-card">
      <text class="learn-notice-text">正在准备小游戏...</text>
    </view>

    <view v-else-if="!ready" class="learn-center-card" data-testid="missing-task-card">
      <text class="learn-notice-title">{{ freeMode ? "动物课还没下载好" : "还没有准备今日任务" }}</text>
      <text class="learn-notice-text">{{ freeMode ? "动物课下载完成后，就可以在这里复习。" : (store.loadError ?? "请返回首页，完成配对并获取今日任务后再开始学习。") }}</text>
      <PrimaryCandyButton label="回到首页" test-id="missing-back-home" @click="goHome" />
    </view>

    <view v-else class="learn-shell">
      <LessonProgressHeader
        :step-badge="freeMode ? '自由复习' : '第 5 步 · 小游戏'"
        :items="progressDots"
        :current-index="activeHeaderIndex"
        :completed-count="matchedIds.length"
        :total-items="board.images.length"
        @back="goHome"
        @select="onSelectHeaderDot"
      />

      <view class="game-intro-card" data-testid="game-intro-card">
        <text class="game-title">{{ freeMode ? "动物找朋友" : "动物找朋友 · 课程小游戏" }}</text>
        <text class="game-subtitle">点一只动物图片，再点对应的英文单词（共 {{ board.images.length }} 组）</text>
      </view>

      <view class="game-board" data-testid="game-board">
        <view class="game-column">
          <view
            v-for="item in board.images"
            :key="`img-${item.lexemeId}`"
            class="game-card game-image-card"
            :class="{
              'is-matched': isMatched(item.lexemeId),
              'is-selected': selectedImageId === item.lexemeId,
              'is-try-again': mismatchPair?.imageId === item.lexemeId,
            }"
            role="button"
            tabindex="0"
            data-testid="game-image-card"
            :data-lexeme-id="item.lexemeId"
            @click="onSelectImage(item.lexemeId)"
          >
            <image
              class="game-animal-image"
              :src="imageUrlFor(item.imageKey)"
              mode="aspectFit"
            />
            <text v-if="isMatched(item.lexemeId)" class="game-match-badge">✓</text>
          </view>
        </view>

        <view class="game-column">
          <view
            v-for="item in board.words"
            :key="`word-${item.lexemeId}`"
            class="game-card game-word-card"
            :class="{
              'is-matched': isMatched(item.lexemeId),
              'is-selected': selectedWordId === item.lexemeId,
              'is-try-again': mismatchPair?.wordId === item.lexemeId,
            }"
            role="button"
            tabindex="0"
            data-testid="game-word-card"
            :data-lexeme-id="item.lexemeId"
            @click="onSelectWord(item)"
          >
            <text class="game-word-text">{{ item.wordEn }}</text>
            <text v-if="isMatched(item.lexemeId)" class="game-word-zh">{{ item.wordZh }}</text>
            <text v-else class="game-word-audio-hint">听一听</text>
          </view>
        </view>
      </view>

      <view
        v-if="allMatched && roundSaved"
        class="game-celebration-banner"
        data-testid="game-celebration-banner"
      >
        <text class="game-celebration-text">{{ celebrationText }}</text>
        <view
          class="replay-game-pill"
          role="button"
          tabindex="0"
          data-testid="game-replay-btn"
          @click="onPlayAgain"
        >
          <text class="replay-game-text">再玩一局</text>
        </view>
      </view>

      <view v-else-if="feedbackState === 'try-again'" class="try-again-banner" data-testid="game-try-again">
        <text class="try-again-text">{{ feedbackMessage }}</text>
      </view>

      <view v-else-if="feedbackState === 'matched'" class="correct-banner" data-testid="game-matched-banner">
        <text class="correct-banner-text">{{ feedbackMessage }}</text>
      </view>

      <view v-if="audioError" class="audio-warning" data-testid="game-audio-error">
        <text class="audio-warning-text">{{ audioError }}</text>
      </view>

      <SaveStatusBanner
        :saving="isSaving"
        :error-message="freeMode ? freeSaveError : store.saveErrorMessage"
        @retry="onRetrySave"
      />

      <view class="learn-footer">
        <PrimaryCandyButton
          v-if="allMatched && roundSaved"
          :label="freeMode ? '回到首页' : '完成今日学习'"
          variant="success"
          :disabled="isSaving"
          test-id="game-complete-btn"
          @click="onFinish"
        />
        <PrimaryCandyButton
          v-else-if="allMatched"
          :label="isSaving ? '正在保存成绩...' : '保存本局成绩'"
          variant="primary"
          :disabled="isSaving"
          :loading="isSaving"
          test-id="game-save-btn"
          @click="onRetrySave"
        />
        <PrimaryCandyButton
          v-else
          :label="listenButtonLabel"
          variant="audio"
          :disabled="!activePromptLexeme || isSaving"
          test-id="game-listen-btn"
          @click="onPlaySelectedPrompt"
        />
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { onHide, onLoad, onShow, onUnload } from "@dcloudio/uni-app";
import LessonProgressHeader from "../../components/LessonProgressHeader.vue";
import PrimaryCandyButton from "../../components/PrimaryCandyButton.vue";
import SaveStatusBanner from "../../components/SaveStatusBanner.vue";
import {
  ANIMALS_LESSON_V2,
  HOME_ROUTE,
  buildCourseGameBoard,
  getLexemeById,
  type AnimalLexeme,
  type AnimalsLessonContent,
} from "../../learning/animals-lesson";
import { createAudioPlayer, preloadResolvedMediaUrls, resolveMediaUrl } from "../../media";
import { useLearningStore } from "../../stores/learning";
import { learningRepository } from "../../repositories/platform";
import {
  FREE_PRACTICE_LESSON,
  completeFreePracticeAction,
  currentFreePracticeScope,
  newFreePracticeRound,
  readFreePracticeRound,
  resolveCachedFreePractice,
  writeFreePracticeRound,
  type FreePracticeRound,
  type FreePracticeScope,
} from "../../learning/free-practice";

const store = useLearningStore();
const player = createAudioPlayer();

const mediaUrls = ref<Readonly<Record<string, string>>>({});
const matchedIds = ref<string[]>([]);
const selectedImageId = ref<string | null>(null);
const selectedWordId = ref<string | null>(null);
const mismatchPair = ref<{ readonly imageId: string; readonly wordId: string } | null>(null);
const feedbackState = ref<"idle" | "matched" | "try-again">("idle");
const feedbackMessage = ref("");
const audioError = ref<string | null>(null);
const isPlaying = ref(false);
const replaying = ref(false);
const grantedThisRound = ref(false);
const freeMode = ref(false);
const freeLoading = ref(false);
const freeReady = ref(false);
const freeSaving = ref(false);
const freeSaved = ref(false);
const freeSaveError = ref<string | null>(null);
const freeLesson = ref<AnimalsLessonContent>(FREE_PRACTICE_LESSON);
let freeScope: FreePracticeScope | null = null;
let freeRound: FreePracticeRound | null = null;
let pendingFreeMatch: string | null = null;
let freeLoadVersion = 0;

const ready = computed(() => freeMode.value ? freeReady.value : store.progress !== null);
const roundSaved = computed(() => freeMode.value ? freeSaved.value : store.progress?.gameCompleted === true);

const lesson = computed(() => freeMode.value ? freeLesson.value : store.progress?.lesson ?? ANIMALS_LESSON_V2);
const board = computed(() => buildCourseGameBoard(lesson.value));
const isSaving = computed(() => freeMode.value ? freeSaving.value : store.savingTargetId !== null);
const allMatched = computed(() =>
  board.value.images.length > 0 && matchedIds.value.length >= board.value.images.length,
);

const progressDots = computed(() =>
  board.value.images.map((item) => ({
    id: item.lexemeId,
    completed: matchedIds.value.includes(item.lexemeId),
  })),
);

const activeHeaderIndex = computed(() => {
  const pendingIndex = board.value.images.findIndex((item) => !matchedIds.value.includes(item.lexemeId));
  return pendingIndex >= 0 ? pendingIndex : Math.max(0, board.value.images.length - 1);
});

const activePromptLexeme = computed(() => {
  const id = selectedWordId.value ?? selectedImageId.value;
  return id ? getLexemeById(id, lesson.value.version) : null;
});

const listenButtonLabel = computed(() => {
  if (isPlaying.value) {
    return "正在播放单词...";
  }
  if (activePromptLexeme.value) {
    return "再听一次当前读音";
  }
  return "点卡片开始配对";
});

const celebrationText = computed(() => {
  if (freeMode.value) return "全部配对成功！";
  return grantedThisRound.value
    ? "全部配对成功！获得 1 颗小游戏星！"
    : "全部配对成功！今天的小游戏星已记入本机。";
});

function isMatched(lexemeId: string): boolean {
  return matchedIds.value.includes(lexemeId);
}

function imageUrlFor(imageKey: string): string {
  return mediaUrls.value[imageKey] ?? (freeMode.value ? "" : `/media/${imageKey}`);
}

function releaseResources(): void {
  isPlaying.value = false;
  player.dispose();
}

function handlePageHide(): void {
  releaseResources();
}

async function initFreePractice(): Promise<void> {
  const version = ++freeLoadVersion;
  freeLoading.value = true;
  freeReady.value = false;
  try {
    const scope = currentFreePracticeScope();
    const resolved = scope ? await resolveCachedFreePractice() : null;
    if (!scope || !resolved || version !== freeLoadVersion) return;

    const blobs = await Promise.all(
      Array.from(resolved.media, async ([key, response]) => [key, await response.blob()] as const),
    );
    if (version !== freeLoadVersion || currentFreePracticeScope()?.storageKey !== scope.storageKey) return;
    const round = readFreePracticeRound(scope) ?? newFreePracticeRound();
    clearFreeMedia();
    freeLesson.value = resolved.lesson;
    mediaUrls.value = Object.fromEntries(blobs.map(([key, blob]) => [key, URL.createObjectURL(blob)]));
    freeScope = scope;
    freeRound = round;
    matchedIds.value = [...round.matchedIds];
    freeSaveError.value = null;
    pendingFreeMatch = null;
    freeSaved.value = false;
    freeReady.value = true;
    if (round.completedAt) await persistGameCompletion();
  } catch {
    freeReady.value = false;
  } finally {
    if (version === freeLoadVersion) freeLoading.value = false;
  }
}

function clearFreeMedia(): void {
  if (!freeMode.value) return;
  for (const url of Object.values(mediaUrls.value)) URL.revokeObjectURL(url);
  mediaUrls.value = {};
}

async function initPage(): Promise<void> {
  if (freeMode.value) {
    await initFreePractice();
    return;
  }
  store.clearSaveError();
  audioError.value = null;
  const state = await store.refresh();
  if (!state) {
    return;
  }
  const keys = state.lesson.lexemes.flatMap((item) => [item.imageKey, item.audioKey]);
  mediaUrls.value = await preloadResolvedMediaUrls(keys);

  if (state.gameCompleted && !replaying.value && matchedIds.value.length === 0) {
    matchedIds.value = state.lesson.lexemes.map((item) => item.lexemeId);
  }
}

onMounted(() => {
  if (typeof window !== "undefined") {
    window.addEventListener("pagehide", handlePageHide);
  }
});

onLoad((options) => {
  freeMode.value = options?.context === "FREE";
});

onShow(() => {
  void initPage();
});

onHide(() => {
  freeLoadVersion += 1;
  releaseResources();
});

onUnload(() => {
  freeLoadVersion += 1;
  releaseResources();
  clearFreeMedia();
});

onBeforeUnmount(() => {
  if (typeof window !== "undefined") {
    window.removeEventListener("pagehide", handlePageHide);
  }
  releaseResources();
  clearFreeMedia();
});

async function playLexemeAudio(audioKey: string): Promise<void> {
  audioError.value = null;
  const audioUrl = mediaUrls.value[audioKey] ?? (freeMode.value ? null : await resolveMediaUrl(audioKey));
  if (!audioUrl) return;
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

function onSelectHeaderDot(index: number): void {
  const item = board.value.images[index];
  if (!item) {
    return;
  }
  void playLexemeAudio(item.audioKey);
}

async function evaluatePairIfReady(): Promise<void> {
  const imageId = selectedImageId.value;
  const wordId = selectedWordId.value;
  if (!imageId || !wordId) {
    return;
  }
  if (imageId === wordId) {
    const lexeme = getLexemeById(imageId, lesson.value.version);
    selectedImageId.value = null;
    selectedWordId.value = null;
    mismatchPair.value = null;
    if (freeMode.value) {
      pendingFreeMatch = imageId;
      if (!saveFreeMatch()) return;
    } else if (!matchedIds.value.includes(imageId)) {
      matchedIds.value = [...matchedIds.value, imageId];
    }
    feedbackState.value = "matched";
    feedbackMessage.value = lexeme
      ? `配对成功！${lexeme.wordEn} · ${lexeme.wordZh}`
      : "配对成功，真棒！";

    if (matchedIds.value.length >= board.value.images.length) {
      await persistGameCompletion();
    }
    return;
  }

  mismatchPair.value = { imageId, wordId };
  selectedImageId.value = null;
  selectedWordId.value = null;
  feedbackState.value = "try-again";
  feedbackMessage.value = "再试试，再听一次找到它的英文名字吧";
}

function onSelectImage(lexemeId: string): void {
  if (isMatched(lexemeId) || isSaving.value || pendingFreeMatch) {
    return;
  }
  store.clearSaveError();
  mismatchPair.value = null;
  selectedImageId.value = selectedImageId.value === lexemeId ? null : lexemeId;
  void evaluatePairIfReady();
}

function onSelectWord(item: AnimalLexeme): void {
  if (isMatched(item.lexemeId) || isSaving.value || pendingFreeMatch) {
    return;
  }
  store.clearSaveError();
  mismatchPair.value = null;
  void playLexemeAudio(item.audioKey);
  selectedWordId.value = selectedWordId.value === item.lexemeId ? null : item.lexemeId;
  void evaluatePairIfReady();
}

async function onPlaySelectedPrompt(): Promise<void> {
  const item = activePromptLexeme.value;
  if (!item || isSaving.value) {
    return;
  }
  await playLexemeAudio(item.audioKey);
}

function saveFreeMatch(): boolean {
  if (!freeScope || !freeRound || !pendingFreeMatch) return false;
  const ids = [...freeRound.matchedIds, pendingFreeMatch];
  const next: FreePracticeRound = {
    ...freeRound,
    matchedIds: ids,
    ...(ids.length === board.value.images.length ? { completedAt: new Date().toISOString() } : {}),
  };
  try {
    writeFreePracticeRound(freeScope, next);
    freeRound = next;
    matchedIds.value = ids;
    pendingFreeMatch = null;
    freeSaveError.value = null;
    return true;
  } catch {
    freeSaveError.value = "复习进度还没保存，请再试一次";
    return false;
  }
}

async function persistGameCompletion(): Promise<void> {
  if (freeMode.value) {
    if (!freeScope || !freeRound || freeSaving.value) return;
    freeSaving.value = true;
    freeSaveError.value = null;
    try {
      await learningRepository.saveLearningAction(completeFreePracticeAction(freeScope, freeRound));
      freeSaved.value = true;
    } catch {
      freeSaveError.value = "复习记录还没保存，请再试一次";
    } finally {
      freeSaving.value = false;
    }
    return;
  }
  const alreadyCompleted = store.progress?.gameCompleted ?? false;
  const outcome = await store.saveCourseGame();
  if (outcome.saved && !alreadyCompleted) {
    grantedThisRound.value = true;
  }
}

async function onRetrySave(): Promise<void> {
  if (pendingFreeMatch && !saveFreeMatch()) return;
  if (!allMatched.value || isSaving.value) {
    return;
  }
  await persistGameCompletion();
}

function onPlayAgain(): void {
  if (isSaving.value) {
    return;
  }
  if (freeMode.value && freeScope) {
    const next = newFreePracticeRound();
    try {
      writeFreePracticeRound(freeScope, next);
    } catch {
      freeSaveError.value = "暂时开不了新一局，请再试一次";
      return;
    }
    freeRound = next;
    freeSaved.value = false;
    freeSaveError.value = null;
  }
  player.stop();
  isPlaying.value = false;
  audioError.value = null;
  store.clearSaveError();
  replaying.value = true;
  matchedIds.value = [];
  selectedImageId.value = null;
  selectedWordId.value = null;
  mismatchPair.value = null;
  feedbackState.value = "idle";
  feedbackMessage.value = "";
}

function onFinish(): void {
  if (freeMode.value) {
    goHome();
    return;
  }
  releaseResources();
  uni.redirectTo({
    url: store.routeAfter("step-game"),
  });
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
  gap: 16px;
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

.game-intro-card {
  width: 100%;
  box-sizing: border-box;
  padding: 16px 18px;
  border-radius: var(--gy-radius-card);
  background-color: var(--gy-color-surface);
  border: 2px solid var(--gy-color-border);
  box-shadow: var(--gy-shadow-card);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.game-title {
  color: var(--gy-color-ink);
  font-size: 21px;
  font-weight: 800;
}

.game-subtitle {
  color: var(--gy-color-muted);
  font-size: 15px;
  text-align: center;
}

.game-board {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.game-column {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.game-card {
  position: relative;
  min-height: 76px;
  padding: 10px 12px;
  box-sizing: border-box;
  border-radius: 22px;
  background-color: var(--gy-color-surface);
  border: 3px solid var(--gy-color-border);
  box-shadow: var(--gy-shadow-card);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: transform 0.14s ease, border-color 0.14s ease, background-color 0.14s ease;
}

.game-card:active {
  transform: scale(0.97);
}

.game-card.is-selected {
  border-color: var(--gy-color-primary);
  background-color: var(--gy-color-surface-soft);
}

.game-card.is-matched {
  border-color: var(--gy-color-success);
  background-color: var(--gy-color-success-tint);
}

.game-card.is-try-again {
  border-color: var(--gy-color-warm);
  background-color: var(--gy-color-warm-tint);
}

.game-animal-image {
  width: 58px;
  height: 58px;
}

.game-match-badge {
  position: absolute;
  top: 6px;
  right: 8px;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background-color: var(--gy-color-success);
  color: var(--gy-color-on-primary);
  font-size: 13px;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
}

.game-word-text {
  color: var(--gy-color-ink);
  font-size: 22px;
  font-weight: 800;
  line-height: 1.2;
}

.game-word-zh {
  margin-top: 2px;
  color: var(--gy-color-success-deep);
  font-size: 14px;
  font-weight: 700;
}

.game-word-audio-hint {
  margin-top: 2px;
  color: var(--gy-color-audio-deep);
  font-size: 13px;
  font-weight: 700;
}

.game-celebration-banner {
  width: 100%;
  box-sizing: border-box;
  padding: 16px 18px;
  border-radius: 22px;
  background-color: var(--gy-color-success-tint);
  border: 2px solid var(--gy-color-success);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.game-celebration-text {
  color: var(--gy-color-success-deep);
  font-size: 18px;
  font-weight: 800;
  text-align: center;
}

.replay-game-pill {
  min-height: 44px;
  padding: 0 20px;
  border-radius: var(--gy-radius-pill);
  background-color: var(--gy-color-surface);
  border: 2px solid var(--gy-color-success);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.replay-game-text {
  color: var(--gy-color-success-deep);
  font-size: 15px;
  font-weight: 700;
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
