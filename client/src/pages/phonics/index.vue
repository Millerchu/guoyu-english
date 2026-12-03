<template>
  <view class="phonics-screen">
    <view class="phonics-sheet">
      <template v-if="practice">
        <view class="phonics-heading">
          <text class="phonics-title">{{ item ? "听音选词" : "这一组练完啦" }}</text>
          <text v-if="item" class="phonics-count" data-testid="phonics-progress">
            {{ questionIndex + 1 }} / {{ practice.items.length }}
          </text>
        </view>

        <template v-if="item">
          <view class="phonics-meter" aria-hidden="true">
            <view
              v-for="(entry, index) in practice.items" :key="entry.itemId" class="phonics-meter-mark"
              :class="{ 'is-solved': index < questionIndex || (index === questionIndex && correct),
                        'is-current': index === questionIndex && !correct }"
            />
          </view>
          <view class="phonics-cue">
            <button class="phonics-listen" data-testid="phonics-play" :disabled="!!playing" @click="play(item.audio, 'cue')">
              <text class="phonics-note" aria-hidden="true">♪</text>
              <text>{{ playing === "cue" ? "正在播放" : heard ? "再听一次" : "听字母音" }}</text>
            </button>
          </view>
          <text class="phonics-question" data-testid="phonics-question">
            {{ item.position === "FINAL" ? "哪个单词以这个音结尾？" : "哪个单词以这个音开头？" }}
          </text>
          <view class="phonics-options">
            <button
              v-for="option in item.options" :key="option.optionId" class="phonics-option"
              :class="{ 'is-correct': correct && selected === option.optionId,
                        'is-retry': !correct && selected === option.optionId }"
              :data-option-id="option.optionId" :disabled="!heard || correct" data-testid="phonics-option"
              @click="answer(option)"
            >
              <image class="phonics-picture" :src="sources[option.image]" mode="aspectFit" aria-hidden="true" />
              <text class="phonics-word">{{ option.word }}</text>
            </button>
          </view>
          <view v-if="correct && correctOption" class="phonics-feedback" data-testid="phonics-correct" aria-live="polite">
            <view class="phonics-result">
              <text class="phonics-symbol">{{ item.letter }}{{ item.letter.toLowerCase() }}</text>
              <text class="phonics-sound">{{ item.phoneme }}</text>
            </view>
            <button
              class="phonics-word-audio" :disabled="!!playing" data-testid="phonics-word-play"
              @click="play(correctOption.audio, 'word')"
            >
              <text aria-hidden="true">♪</text>
              <text>{{ playing === "word" ? "正在播放" : `听 ${correctOption.word}` }}</text>
            </button>
          </view>
          <text v-else-if="selected" class="phonics-message" data-testid="phonics-try-again" aria-live="polite">
            再听一次，试试另一张图
          </text>
          <button v-if="correct" class="phonics-continue" data-testid="phonics-next" @click="next">
            {{ questionIndex + 1 === practice.items.length ? "完成练习" : "下一题" }}
          </button>
        </template>
        <view v-else class="phonics-complete" data-testid="phonics-complete">
          <text class="phonics-summary">你听辨了 {{ practice.items.length }} 个字母音</text>
          <button class="phonics-continue" data-testid="phonics-restart" @click="restart">再练一遍</button>
        </view>
      </template>
      <view v-else class="phonics-empty">
        <text class="phonics-title">自然拼读</text>
        <text class="phonics-message" data-testid="phonics-load-status" aria-live="polite">{{ loadStatus }}</text>
        <button v-if="!loading" class="phonics-continue" data-testid="phonics-retry" @click="load">再试一次</button>
      </view>
      <text v-if="audioStatus" class="phonics-message" aria-live="polite">{{ audioStatus }}</text>
      <text v-if="downloadStatus" class="phonics-message" aria-live="polite">{{ downloadStatus }}</text>
      <text v-if="saveStatus" class="phonics-message" aria-live="polite">{{ saveStatus }}</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef } from "vue";
import { onHide, onShow, onUnload } from "@dcloudio/uni-app";
import { devicePlatform, platformApiOptions } from "../../api/device-learning";
import { DeviceRevokedError } from "../../api/errors";
import {
  cachePhonicsPractice, fetchPhonicsPractice, readCachedPhonicsPractice,
  type PhonicsOption, type PhonicsPractice,
} from "../../api/phonics";
import {
  currentPhonicsScope, isCurrentPhonicsScope, readPhonicsProgress, savePhonicsProgress, type PhonicsScope,
} from "../../learning/phonics-practice";
import { createAudioPlayer } from "../../media/audio-player";
import {
  installContentPack, openInstalledPackMedia, supportsContentPackCache, type InstalledPackMedia,
} from "../../media/content-pack-cache";
import { buildMediaRequestUrl } from "../../media/media-assets";

const practice = shallowRef<PhonicsPractice | null>(null);
const sources = shallowRef<Readonly<Record<string, string>>>({});
const questionIndex = ref(0);
const selected = ref("");
const heard = ref(false);
const playing = ref<"cue" | "word" | "">("");
const loadStatus = ref("正在准备字母音…");
const audioStatus = ref("");
const downloadStatus = ref("");
const saveStatus = ref("");
const loading = ref(true);
const item = computed(() => practice.value?.items[questionIndex.value]);
const correct = computed(() => selected.value !== "" && selected.value === item.value?.correctOptionId);
const correctOption = computed(() => item.value?.options.find((option) => option.optionId === item.value?.correctOptionId));
const audio = createAudioPlayer();
const OFFLINE_PENDING = "离线素材还没准备好，下次联网打开时会重试";
let scope: PhonicsScope | null = null;
let installedMedia: InstalledPackMedia | null = null;
let opening = 0;

function resetQuestion(): void {
  audio.stop();
  heard.value = false;
  playing.value = "";
  selected.value = "";
  audioStatus.value = "";
}

function clearPractice(): void {
  resetQuestion();
  installedMedia?.release();
  installedMedia = null;
  sources.value = {};
  downloadStatus.value = "";
  saveStatus.value = "";
  practice.value = null;
}

function isDisplayed(current: PhonicsPractice): boolean {
  return practice.value?.pack.packId === current.pack.packId && practice.value.pack.version === current.pack.version;
}

function show(current: PhonicsPractice, currentScope: PhonicsScope, cached: InstalledPackMedia | null): void {
  if (!isDisplayed(current)) {
    clearPractice();
    questionIndex.value = readPhonicsProgress(currentScope, current);
    practice.value = current;
    sources.value = Object.fromEntries(current.pack.assets.map(({ path }) => [path, buildMediaRequestUrl(path)]));
  }
  if (cached) {
    installedMedia?.release();
    installedMedia = cached;
    sources.value = cached.urls;
  }
}

async function load(): Promise<void> {
  const generation = ++opening;
  const currentScope = currentPhonicsScope();
  if (!scope || !isCurrentPhonicsScope(scope)) clearPractice();
  scope = currentScope;
  if (!currentScope) {
    loading.value = false;
    loadStatus.value = "请先连接家庭设备";
    return;
  }

  const isActive = (): boolean => generation === opening && isCurrentPhonicsScope(currentScope);
  const platform = devicePlatform();
  const canCache = platform === "H5" && supportsContentPackCache();
  let preparingOffline = false;
  loading.value = true;
  loadStatus.value = "正在准备字母音…";
  try {
    if (!practice.value && canCache) {
      const cached = readCachedPhonicsPractice();
      const media = cached ? await openInstalledPackMedia(cached.pack).catch(() => null) : null;
      if (!isActive()) {
        media?.release();
        return;
      }
      if (cached && media) show(cached, currentScope, media);
    }
    const current = await fetchPhonicsPractice(currentScope.childId,
      platformApiOptions(platform, currentScope.deviceToken));
    if (!isActive()) return;
    if (!practice.value || !canCache) show(current, currentScope, null);
    if (!canCache) return;
    if (installedMedia && practice.value && isDisplayed(current)) {
      downloadStatus.value = cachePhonicsPractice(practice.value) ? "" : OFFLINE_PENDING;
      return;
    }

    preparingOffline = true;
    await installContentPack(current.pack);
    if (!isActive()) return;
    const media = await openInstalledPackMedia(current.pack);
    if (!isActive()) {
      media?.release();
      return;
    }
    if (media) {
      show(current, currentScope, media);
      downloadStatus.value = cachePhonicsPractice(current) ? "" : OFFLINE_PENDING;
    } else if (!installedMedia) {
      downloadStatus.value = OFFLINE_PENDING;
    }
  } catch (error) {
    if (!isActive()) return;
    if (error instanceof DeviceRevokedError) {
      clearPractice();
      loadStatus.value = "请家长重新连接家庭设备";
    } else if (!practice.value) {
      loadStatus.value = "还没下载这组练习，连接家庭服务后再试";
    } else if (preparingOffline && !installedMedia) {
      downloadStatus.value = OFFLINE_PENDING;
    }
  } finally {
    if (generation === opening) loading.value = false;
  }
}

function canPractice(): boolean {
  if (scope && isCurrentPhonicsScope(scope)) return true;
  clearPractice();
  loadStatus.value = "学习对象已更改，请重新打开练习";
  return false;
}

function play(path: string, kind: "cue" | "word"): void {
  const url = sources.value[path];
  if (!url || playing.value || !canPractice()) return;
  playing.value = kind;
  audioStatus.value = "";
  const failed = (): void => {
    playing.value = "";
    audioStatus.value = "暂时听不到声音，请再试一次";
  };
  void audio.play(url, {
    onEnded: () => {
      playing.value = "";
      if (kind === "cue") heard.value = true;
    },
    onError: failed,
  }).catch(failed);
}

function recordProgress(answered: number): void {
  if (scope && practice.value && savePhonicsProgress(scope, practice.value, answered)) {
    saveStatus.value = "";
  } else {
    saveStatus.value = "练习进度暂时无法保存在这台设备";
  }
}

function answer(option: PhonicsOption): void {
  if (!heard.value || correct.value || !canPractice()) return;
  selected.value = option.optionId;
  if (correct.value) recordProgress(questionIndex.value + 1);
}

function next(): void {
  if (!correct.value || !canPractice()) return;
  resetQuestion();
  questionIndex.value += 1;
}

function restart(): void {
  if (!canPractice()) return;
  resetQuestion();
  questionIndex.value = 0;
  recordProgress(0);
}

onShow(() => { void load(); });
onHide(() => {
  opening += 1;
  audio.stop();
  playing.value = "";
});
onUnload(() => {
  opening += 1;
  audio.dispose();
  installedMedia?.release();
});
</script>

<style scoped>
.phonics-screen {
  min-height: 100vh;
  min-height: 100dvh;
  padding: 20px clamp(12px, 4vw, 24px) 32px;
  box-sizing: border-box;
  background: var(--gy-color-canvas);
  color: var(--gy-color-ink);
}

.phonics-sheet {
  width: 100%;
  max-width: 540px;
  margin: 0 auto;
}

.phonics-heading, .phonics-feedback, .phonics-result {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.phonics-title {
  font-size: var(--gy-font-title);
  font-weight: 800;
  line-height: 1.2;
}

.phonics-count {
  color: #71554b;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.phonics-meter {
  display: flex;
  gap: 5px;
  margin: 12px 0 20px;
}

.phonics-meter-mark {
  flex: 1;
  height: 6px;
  border-radius: var(--gy-radius-pill);
  background: var(--gy-color-border);
}

.phonics-meter-mark.is-solved { background: var(--gy-color-success-deep); }
.phonics-meter-mark.is-current { background: var(--gy-color-primary-deep); }

.phonics-cue {
  display: grid;
  place-items: center;
  min-height: 132px;
  padding: 12px;
  box-sizing: border-box;
  border-radius: var(--gy-radius-card);
  background: var(--gy-color-audio-tint);
}

.phonics-listen, .phonics-continue, .phonics-word-audio {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 56px;
  margin: 0;
  padding: 6px 20px;
  border: 0;
  border-radius: var(--gy-radius-button);
  font-weight: 750;
  line-height: 1.2;
}

.phonics-listen {
  width: min(100%, 254px);
  min-height: 64px;
  background: #c4e5ff;
  color: #12456c;
  font-size: var(--gy-font-button);
  box-shadow: 0 5px #78b7ea;
}

.phonics-note { font-size: 31px; }

.phonics-question {
  display: block;
  margin: 20px 0 12px;
  font-size: var(--gy-font-body);
  font-weight: 750;
}

.phonics-options {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: clamp(6px, 2vw, 12px);
}

.phonics-option {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  min-height: 96px;
  margin: 0;
  padding: 6px 3px 10px;
  box-sizing: border-box;
  border: 2px solid var(--gy-color-border);
  border-radius: 18px;
  background: var(--gy-color-surface);
  color: var(--gy-color-ink);
  line-height: 1.2;
}

.phonics-option[disabled] { color: #71554b; background: #fffdfa; }
.phonics-option.is-retry { border-color: var(--gy-color-warm-deep); background: var(--gy-color-warm-tint); }
.phonics-option.is-correct { border-color: var(--gy-color-success-deep); background: var(--gy-color-success-tint); }
.phonics-option::after, .phonics-listen::after, .phonics-word-audio::after, .phonics-continue::after { border: 0; }

.phonics-picture { display: block; width: 100%; max-width: 112px; height: clamp(52px, 16vw, 94px); }
.phonics-word { font: 700 clamp(17px, 5vw, 25px)/1.2 Georgia, serif; }

.phonics-feedback {
  margin-top: 14px;
  padding: 8px 12px 8px 16px;
  border-radius: 18px;
  background: var(--gy-color-success-tint);
}

.phonics-symbol { font: 700 36px/1.1 Georgia, serif; }
.phonics-sound { color: #276048; font-size: 20px; }

.phonics-word-audio {
  min-height: 48px;
  padding-inline: 12px;
  background: #ccefdc;
  color: #234d3b;
  font-size: 16px;
}

.phonics-continue {
  width: 100%;
  margin-top: 16px;
  background: #fbb478;
  color: var(--gy-color-ink);
  font-size: var(--gy-font-button);
}

.phonics-empty, .phonics-complete {
  padding: 22px;
  margin-top: 20px;
  border-radius: var(--gy-radius-card);
  background: var(--gy-color-surface);
  box-shadow: var(--gy-shadow-card);
}

.phonics-message, .phonics-summary {
  display: block;
  margin-top: 12px;
  color: #71554b;
  font-size: var(--gy-font-caption);
  line-height: 1.45;
}

.phonics-summary { margin: 0; color: var(--gy-color-ink); font-size: var(--gy-font-body); }
</style>
