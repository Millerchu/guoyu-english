<template>
  <view class="book-screen">
    <view v-if="book && page.length" class="book-spread">
      <view class="book-heading">
        <text class="book-title">{{ book.titleZh }}</text>
        <text class="book-progress" data-testid="book-progress">{{ readCount }} / {{ book.items.length }} 句已读</text>
      </view>
      <image class="book-scene" :src="urls[page[0].image]" mode="aspectFit" />
      <view class="book-text">
        <button v-for="item in page" :key="item.itemId" class="book-line" data-testid="book-play"
          :disabled="saving" @click="play(item)">
          <text>{{ item.text }}</text>
          <text class="book-sound" aria-hidden="true">{{ active === item.itemId ? "♪" : read.has(item.itemId) ? "✓" : "▶" }}</text>
        </button>
      </view>
      <view class="book-turn">
        <button class="book-turn-button" :disabled="pageIndex === 0" @click="turn(-1)">上一页</button>
        <text data-testid="book-page">{{ pageIndex + 1 }} / {{ pages.length }}</text>
        <button class="book-turn-button" data-testid="book-next" :disabled="pageIndex + 1 >= pages.length" @click="turn(1)">下一页</button>
      </view>
      <view v-if="complete" class="book-finish" data-testid="book-complete">
        <text>{{ cycle ? "这一遍也读完了" : "这本读完了" }}</text>
        <button class="book-turn-button" @click="reread">再读一遍</button>
      </view>
      <text v-if="serverCompleted" class="book-status" data-testid="book-confirmed">已读完 1 本{{ rereadCount ? `，重读 ${rereadCount} 遍` : "" }}</text>
    </view>
    <text v-if="status" class="book-status" aria-live="polite">{{ status }}</text>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef } from "vue";
import { onHide, onShow, onUnload } from "@dcloudio/uni-app";
import { cachedPictureBook, cachePictureBook, fetchPictureBook, type PictureBook } from "../../api/books";
import { devicePlatform, platformApiOptions } from "../../api/device-learning";
import { readDeviceSession } from "../../learning/device-session";
import { createDefaultStorage } from "../../learning/prepared-task";
import { createUuidV4 } from "../../learning/uuid";
import { createAudioPlayer } from "../../media/audio-player";
import { installContentPack, supportsContentPackCache } from "../../media/content-pack-cache";
import { preloadResolvedMediaUrls, releaseResolvedMediaUrls } from "../../media/media-assets";
import { learningRepository } from "../../repositories/platform";
import { useConnectionStore } from "../../stores/connection";

const connection = useConnectionStore();
const audio = createAudioPlayer();
const book = shallowRef<PictureBook | null>(null);
const urls = shallowRef<Readonly<Record<string, string>>>({});
const pageIndex = ref(0);
const pages = computed(() => [...new Set(book.value?.items.map((item) => item.pageNumber) ?? [])]);
const page = computed(() => book.value?.items.filter((item) => item.pageNumber === pages.value[pageIndex.value]) ?? []);
const read = shallowRef(new Set<string>());
const readCount = computed(() => book.value?.items.filter((item) => read.value.has(item.itemId)).length ?? 0);
const complete = computed(() => book.value !== null && readCount.value === book.value.items.length);
const active = ref("");
const saving = ref(false);
const status = ref("正在打开绘本…");
const cycle = ref<string>();
const serverCompleted = ref(false);
const rereadCount = ref(0);
let visible = false;
let sessionId = "";
let opening = 0;

function boundContext() {
  const session = readDeviceSession();
  if (!session.binding || session.selectedChildId === null || !session.streamEpoch) return null;
  const { deviceToken, deviceId } = session.binding;
  return { deviceToken, deviceId, child: session.selectedChildId, epoch: session.streamEpoch };
}

function cycleKey(current: PictureBook): string | null {
  const context = boundContext();
  return context ? `guoyu.book.cycle:${context.deviceId}:${context.epoch}:${context.child}:${current.pack.packId}:${current.pack.version}` : null;
}

async function refresh(): Promise<void> {
  const context = boundContext();
  const current = book.value;
  if (!context || !current) return;
  const activeCycle = cycle.value;
  const progress = await learningRepository.readBookProgress(context.child, context.epoch,
    current.pack.packId, current.pack.version, activeCycle);
  if (!visible || current !== book.value || activeCycle !== cycle.value) return;
  read.value = new Set(progress.items);
  serverCompleted.value = progress.completed;
  rereadCount.value = progress.rereadCount;
}

async function display(current: PictureBook, generation: number): Promise<void> {
  const sources = await preloadResolvedMediaUrls(current.pack.assets.map((entry) => entry.path));
  if (generation !== opening) return;
  if (book.value?.pack.version !== current.pack.version) {
    stop();
    pageIndex.value = 0;
    const key = cycleKey(current);
    cycle.value = key ? createDefaultStorage()?.getItem(key) ?? undefined : undefined;
  }
  book.value = current;
  urls.value = sources;
  await refresh();
  status.value = "";
}

onShow(async () => {
  visible = true;
  sessionId = createUuidV4();
  const generation = ++opening;
  const context = boundContext();
  if (!context) {
    status.value = "请先连接家庭设备";
    return;
  }
  try {
    const cached = cachedPictureBook();
    if (cached) await display(cached, generation);
    const current = await fetchPictureBook(platformApiOptions(devicePlatform(), context.deviceToken));
    if (generation !== opening) return;
    if (!cached || cached.pack.version !== current.pack.version) await display(current, generation);
    if (supportsContentPackCache()) {
      await installContentPack(current.pack);
      await cachePictureBook(current);
      if (generation === opening) await display(current, generation);
    }
  } catch {
    if (generation === opening && !book.value) status.value = "还没能打开绘本，请连接家庭服务后再试";
  }
});

function stop(): void {
  audio.stop();
  active.value = "";
}

function turn(delta: number): void {
  stop();
  pageIndex.value += delta;
  status.value = "";
}

function reread(): void {
  stop();
  if (!book.value || saving.value) return;
  const next = createUuidV4();
  const key = cycleKey(book.value);
  try {
    if (key) createDefaultStorage()?.setItem(key, next);
  } catch {
    status.value = "暂时无法开始新的重读";
    return;
  }
  cycle.value = next;
  read.value = new Set();
  pageIndex.value = 0;
}

function play(item: (typeof page.value)[number]): void {
  const current = book.value;
  const context = boundContext();
  const url = urls.value[item.audio];
  if (!current || !context || !url || saving.value || !visible) return;
  const playbackId = createUuidV4();
  const visitId = sessionId;
  const readingCycleId = cycle.value;
  let startedAt: string | undefined;
  status.value = "";
  active.value = item.itemId;
  void audio.play(url, {
    onPlay: () => { startedAt = new Date().toISOString(); },
    onError: (message) => { active.value = ""; status.value = message; },
    onEnded: () => {
      active.value = "";
      if (!startedAt || !visible || !page.value.some((entry) => entry.itemId === item.itemId) || read.value.has(item.itemId)) return;
      void save();
    },
  }).catch(() => { active.value = ""; status.value = "暂时无法播放，请再试一次"; });

  async function save(): Promise<void> {
    const actual = boundContext();
    if (!startedAt || !actual || !context || !current || actual.deviceId !== context.deviceId
        || actual.child !== context.child || actual.epoch !== context.epoch) return;
    saving.value = true;
    try {
      await learningRepository.saveLearningAction({
        childId: context.child, eventId: playbackId, targetId: item.itemId, occurredAt: new Date().toISOString(),
        stepId: "step-book", eventType: "BOOK_PAGE_READ", context: "FREE", bookRead: {
          bookId: current.pack.packId, bookVersion: current.pack.version, pageId: item.pageId, itemId: item.itemId,
          playbackId, playbackResult: "ended", startedAt, sessionId: visitId, readingCycleId,
        },
      });
      await refresh();
      await connection.sync();
      await refresh();
    } catch {
      status.value = "这一句暂未保存，请再听一次";
    } finally {
      saving.value = false;
    }
  }
}

onHide(() => {
  visible = false;
  opening += 1;
  stop();
});
onUnload(() => {
  visible = false;
  opening += 1;
  audio.dispose();
  releaseResolvedMediaUrls();
});
</script>

<style scoped>
.book-screen {
  min-height: 100vh;
  padding: 20px 16px 38px;
  background: #f6eddd;
  color: #412e29;
  box-sizing: border-box;
}
.book-spread { max-width: 672px; margin: 0 auto; }
.book-heading, .book-turn, .book-finish {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
}
.book-heading { margin: 0 0 14px; align-items: baseline; }
.book-title { font-family: Georgia, "Songti SC", serif; font-size: 28px; font-weight: 700; }
.book-progress, .book-status { color: #6b5145; font-size: 15px; }
.book-scene { display: block; width: 100%; height: auto; aspect-ratio: 900 / 560; border-radius: 20px 20px 3px 3px; }
.book-text { padding: 8px 14px; background: #fff9ea; border-radius: 3px 3px 20px 20px; }
.book-line {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  min-height: 64px; width: 100%; padding: 6px 4px;
  text-align: left; font-family: Georgia, serif; font-size: clamp(22px, 5vw, 36px);
  line-height: 1.2; color: #412e29; background: transparent;
}
.book-line::after, .book-turn-button::after { border: 0; }
.book-sound { color: #8f402a; font-size: 20px; }
.book-turn { margin: 16px 0; }
.book-turn-button {
  min-height: 48px; margin: 0; padding: 0 14px; line-height: 48px;
  background: #ead8bd; border-radius: 24px; color: #412e29; font-size: 16px;
}
.book-turn-button[disabled] { color: #795e50; background: #eee3d1; }
.book-finish { margin: 12px 0; padding: 8px 12px; background: #f3ddac; border-radius: 15px; }
.book-status { display: block; max-width: 672px; margin: 12px auto; }
</style>
