import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test, type TestContext } from "node:test";

import { createContentPackApi, parseContentPackManifest, type ContentPackManifest } from "../src/api/content-packs.ts";
import { ApiResponseError } from "../src/api/errors.ts";
import { ANIMALS_LESSON_V1, ANIMALS_LESSON_V2, findAnimalsLessonContent, listAnimalsMediaKeys, tokenizeSentenceForRead } from "../src/learning/animals-lesson.ts";
import { cachedFreePracticeMedia, resolveCachedFreePractice } from "../src/learning/free-practice.ts";
import { installContentPack, listInstalledContentPacks, openInstalledPackMedia } from "../src/media/content-pack-cache.ts";
import { MEDIA_CACHE_NAME, releaseResolvedMediaUrls, resolveMediaUrl } from "../src/media/media-assets.ts";

const AUDIO = "audio/animals/cat-v1.mp3";
const IMAGE = "image/animals/cat.svg";
const MIME_BY_PATH = new Map([[AUDIO, "audio/mpeg"], [IMAGE, "image/svg+xml"]]);

class MemoryCacheStorage {
  readonly entries = new Map<string, Map<string, Response>>();
  failWrite: string | null = null;

  async keys(): Promise<string[]> {
    return Array.from(this.entries.keys());
  }

  async match(url: string, options: { cacheName: string }): Promise<Response | undefined> {
    return this.entries.get(options.cacheName)?.get(url)?.clone();
  }

  async delete(name: string): Promise<boolean> {
    return this.entries.delete(name);
  }

  async open(name: string) {
    const entries = this.entries.get(name) ?? new Map<string, Response>();
    this.entries.set(name, entries);
    return {
      put: async (url: string, value: Response) => {
        if (url === this.failWrite) throw new DOMException("storage quota", "QuotaExceededError");
        entries.set(url, value.clone());
      },
    };
  }

  asCacheStorage(): CacheStorage {
    return this as unknown as CacheStorage;
  }
}

function setup(t: TestContext): MemoryCacheStorage {
  const storage = new MemoryCacheStorage();
  const previous = Object.getOwnPropertyDescriptor(globalThis, "caches");
  Object.defineProperty(globalThis, "caches", { configurable: true, value: storage.asCacheStorage() });
  t.after(() => {
    releaseResolvedMediaUrls();
    if (previous) Object.defineProperty(globalThis, "caches", previous);
    else Reflect.deleteProperty(globalThis, "caches");
  });
  return storage;
}

function contents(version: number): ReadonlyMap<string, string> {
  return new Map([[AUDIO, "cat-v" + version], [IMAGE, "<svg><title>v" + version + "</title></svg>"]]);
}

function manifest(version: number): ContentPackManifest {
  return {
    packId: "animals-l0", version, lessonId: "animals-001", lessonVersion: 1, minAppVersion: "0.0.0",
    assets: Array.from(contents(version), ([path, body]) => ({
      path, size: Buffer.byteLength(body), sha256: createHash("sha256").update(body).digest("hex"),
      mime: MIME_BY_PATH.get(path)!,
    })),
  };
}

function download(version: number, overrides: ReadonlyMap<string, string> = new Map()): typeof fetch {
  const files = contents(version);
  return async (url) => {
    const path = String(url).slice("/media/".length);
    assert.ok(files.has(path));
    return new Response(overrides.get(path) ?? files.get(path), {
      headers: { "Content-Type": MIME_BY_PATH.get(path) + (path === IMAGE ? "; charset=utf-8" : "") },
    });
  };
}

async function installVersion(storage: MemoryCacheStorage, version: number): Promise<void> {
  await installContentPack(manifest(version), storage.asCacheStorage(), download(version));
}

async function playableAudio(): Promise<string> {
  const url = await resolveMediaUrl(AUDIO);
  assert.match(url, /^blob:/);
  const response = await fetch(url);
  assert.equal(response.headers.get("Content-Type"), "audio/mpeg");
  return response.text();
}

async function installedVersions(storage: MemoryCacheStorage): Promise<number[]> {
  const packs = await listInstalledContentPacks(storage.asCacheStorage());
  return packs.map((pack) => pack.manifest.version);
}

test("坏一个字节的包不能被激活，读取入口继续播放旧包", async (t) => {
  const storage = setup(t);
  await installVersion(storage, 1);
  await assert.rejects(installContentPack(manifest(2), storage.asCacheStorage(),
    download(2, new Map([[IMAGE, "<svg><title>x2</title></svg>"]]))), /SHA-256/);
  assert.deepEqual(await installedVersions(storage), [1]);
  assert.equal(await playableAudio(), "cat-v1");
  assert.equal((await storage.keys()).length, 1);
});

test("中断下载和缓存写满都保留已安装资源并清除临时缓存", async (t) => {
  const storage = setup(t);
  await installVersion(storage, 1);
  const updated = download(2);
  await assert.rejects(installContentPack(manifest(2), storage.asCacheStorage(), async (url, init) => {
    if (url === "/media/" + IMAGE) {
      assert.equal(await playableAudio(), "cat-v1");
      throw new Error("下载中断");
    }
    return updated(url, init);
  }), /下载中断/);

  storage.failWrite = "/media/" + IMAGE;
  await assert.rejects(installVersion(storage, 2), { name: "QuotaExceededError" });
  assert.deepEqual(await installedVersions(storage), [1]);
  assert.equal(await playableAudio(), "cat-v1");
  assert.equal((await storage.keys()).length, 1);
});

test("MIME、大小和部分响应不匹配时旧缓存仍可读取", async (t) => {
  const storage = setup(t);
  const legacy = await storage.open(MEDIA_CACHE_NAME);
  await legacy.put("/media/" + AUDIO, new Response("legacy", { headers: { "Content-Type": "audio/mpeg" } }));

  for (const [status, mime, bytes, error] of [
    [200, "text/html", "cat-v1", /MIME/],
    [200, "audio/mpeg", "short", /大小/],
    [200, "audio/mpeg", "cat-v1-extra", /大小/],
    [206, "audio/mpeg", "cat-v1", /请求失败/],
  ] as const) {
    await assert.rejects(installContentPack(manifest(1), storage.asCacheStorage(), async () =>
      new Response(bytes, { status, headers: { "Content-Type": mime } })), error);
  }
  assert.deepEqual(await installedVersions(storage), []);
  assert.equal(await playableAudio(), "legacy");
  assert.deepEqual(await storage.keys(), [MEDIA_CACHE_NAME]);
});

test("完整版本才可读取，完成较慢的旧下载不会回退当前版本", { timeout: 5_000 }, async (t) => {
  // 这个用例模拟不支持 Web Locks 的环境，允许两个安装流程同时推进。
  if (globalThis.navigator?.locks) {
    const original = Object.getOwnPropertyDescriptor(globalThis.navigator, "locks");
    Object.defineProperty(globalThis.navigator, "locks", { configurable: true, value: undefined });
    t.after(() => {
      if (original) Object.defineProperty(globalThis.navigator, "locks", original);
      else Reflect.deleteProperty(globalThis.navigator, "locks");
    });
  }
  const storage = setup(t);
  await installVersion(storage, 1);
  await playableAudio();

  let resume = () => {};
  let reached = () => {};
  const waitForLastFile = new Promise<void>((resolve) => { reached = resolve; });
  const resumeLastFile = new Promise<void>((resolve) => { resume = resolve; });
  const older = download(2);
  const installation = installContentPack(manifest(2), storage.asCacheStorage(), async (url, init) => {
    if (url === "/media/" + IMAGE) {
      reached();
      await resumeLastFile;
    }
    return older(url, init);
  });
  try {
    await waitForLastFile;
    assert.deepEqual(await installedVersions(storage), [1]);
    assert.equal(await playableAudio(), "cat-v1");
    await installVersion(storage, 3);
    assert.equal(await playableAudio(), "cat-v3");
  } finally {
    resume();
    await installation;
  }
  assert.deepEqual(await installedVersions(storage), [3, 2, 1]);
  assert.equal(await playableAudio(), "cat-v3");
});

test("重复领取同一清单不会重新下载，已发布版本拒绝换内容", async (t) => {
  const storage = setup(t);
  await installVersion(storage, 1);
  const fetchFile = t.mock.fn(download(1));
  await installContentPack(manifest(1), storage.asCacheStorage(), fetchFile);
  assert.equal(fetchFile.mock.callCount(), 0);

  const changed = { ...manifest(2), version: 1 };
  await assert.rejects(installContentPack(changed, storage.asCacheStorage(), fetchFile), /版本/);
  assert.equal(fetchFile.mock.callCount(), 0);
  assert.equal(await playableAudio(), "cat-v1");
});

test("清单拒绝路径穿越、伪装 MIME、重复文件和超额资源", () => {
  const expected = manifest(1);
  const [asset] = expected.assets;
  for (const unsafe of ["../cat.mp3", "audio/%2e%2e/cat.mp3", "/audio/cat.mp3", "audio/cat.mp3?x=1"]) {
    assert.equal(parseContentPackManifest({ ...expected, assets: [{ ...asset, path: unsafe }] }), null);
  }
  assert.equal(parseContentPackManifest({ ...expected, assets: [asset, asset] }), null);
  assert.equal(parseContentPackManifest({ ...expected, assets: [{ ...asset, mime: "text/html" }] }), null);
  assert.equal(parseContentPackManifest({ ...expected, assets: [{ ...asset, size: 301 * 1024 * 1024 }] }), null);
});

test("目录翻页选择兼容课程版本，过期的清单不换成其他版本", async () => {
  const pack = manifest(2);
  const { assets, ...descriptor } = pack;
  const paths: string[] = [];
  const api = createContentPackApi({
    deviceToken: "test-device-token",
    fetchImpl: async (url, init) => {
      assert.equal(init.headers.Authorization, "Bearer test-device-token");
      paths.push(url);
      const expired = url.includes("/manifest");
      const data = url.includes("cursor=")
        ? { packs: [descriptor], nextCursor: null }
        : { packs: [{ ...descriptor, version: 3, minAppVersion: "1.0.0" }], nextCursor: "animals-l0:3" };
      return new Response(JSON.stringify({
        requestId: "test-request", serverTime: "2026-12-02T00:00:00Z", message: "test",
        code: expired ? "PACK_VERSION_EXPIRED" : "OK", data: expired ? null : data,
      }), { status: expired ? 409 : 200 });
    },
  });
  const selected = await api.findForLesson(1, "animals-001", 1, "0.0.0");
  assert.deepEqual(selected, descriptor);
  await assert.rejects(api.manifest(selected!), (error) =>
    error instanceof ApiResponseError && error.apiCode === "PACK_VERSION_EXPIRED");
  assert.deepEqual(paths, [
    "/api/v1/content/packs?childId=1",
    "/api/v1/content/packs?childId=1&cursor=animals-l0%3A3",
    "/api/v1/content/packs/animals-l0/manifest?version=2",
  ]);
  assert.equal(assets.length, 2);
});

test("自由复习要求同一已安装版本实际包含配对需要的全部素材", async (t) => {
  const storage = setup(t);
  const assets = ANIMALS_LESSON_V1.lexemes.flatMap((lexeme) => [
    { path: lexeme.audioKey, mime: "audio/mpeg" },
    { path: lexeme.imageKey, mime: "image/svg+xml" },
  ]).map((asset) => ({
    ...asset, size: Buffer.byteLength(asset.path), sha256: createHash("sha256").update(asset.path).digest("hex"),
  }));
  const byPath = new Map(assets.map((asset) => [asset.path, asset]));
  await installContentPack({ ...manifest(1), assets }, storage.asCacheStorage(), async (input) => {
    const asset = byPath.get(String(input).slice("/media/".length))!;
    return new Response(asset.path, { headers: { "Content-Type": asset.mime } });
  });
  const pack = (await listInstalledContentPacks(storage.asCacheStorage()))[0]!;
  assert.equal((await cachedFreePracticeMedia(storage.asCacheStorage()))?.size, assets.length);
  storage.entries.get(pack.cacheName)?.delete("/media/" + assets[0]!.path);
  assert.equal(await cachedFreePracticeMedia(storage.asCacheStorage()), null);
});

test("独立练习只打开所请求的完整资源版本，离页可释放该次媒体地址", async (t) => {
  const storage = setup(t);
  await installVersion(storage, 1);
  await installVersion(storage, 2);
  const opened = await openInstalledPackMedia(manifest(1), storage.asCacheStorage());
  assert.ok(opened);
  assert.equal(await (await fetch(opened.urls[AUDIO]!)).text(), "cat-v1");
  opened.release();
  await assert.rejects(fetch(opened.urls[AUDIO]!));

  const oldPack = (await listInstalledContentPacks(storage.asCacheStorage()))
    .find((pack) => pack.manifest.version === 1)!;
  storage.entries.get(oldPack.cacheName)?.delete("/media/" + IMAGE);
  assert.equal(await openInstalledPackMedia(manifest(1), storage.asCacheStorage()), null);
});

test("动物课 v2 神经语音包优先于 v1，且未下载 v2 时回退已安装的 v1 包", async (t) => {
  const storage = setup(t);
  assert.equal(findAnimalsLessonContent("animals-001", 2)?.version, 2);
  assert.equal(findAnimalsLessonContent("animals-001", 1)?.version, 1);

  const v2MediaKeys = new Set(listAnimalsMediaKeys(2));
  for (const sentence of ANIMALS_LESSON_V2.sentences) {
    for (const token of tokenizeSentenceForRead(sentence)) {
      assert.ok(v2MediaKeys.has(token.audioKey));
      assert.ok(token.audioKey.startsWith("audio/animals/v2/"));
    }
  }

  const buildPackAssets = (lesson: typeof ANIMALS_LESSON_V1) =>
    lesson.lexemes.flatMap((lexeme) => [
      { path: lexeme.audioKey, mime: "audio/mpeg" },
      { path: lexeme.imageKey, mime: "image/svg+xml" },
    ]).map((asset) => ({
      ...asset, size: Buffer.byteLength(asset.path), sha256: createHash("sha256").update(asset.path).digest("hex"),
    }));

  const v1Assets = buildPackAssets(ANIMALS_LESSON_V1);
  const v1Map = new Map(v1Assets.map((a) => [a.path, a]));
  await installContentPack({ ...manifest(1), version: 1, lessonVersion: 1, assets: v1Assets },
    storage.asCacheStorage(),
    async (input) => {
      const asset = v1Map.get(String(input).slice("/media/".length))!;
      return new Response(asset.path, { headers: { "Content-Type": asset.mime } });
    });

  const fallback = await resolveCachedFreePractice(storage.asCacheStorage());
  assert.equal(fallback?.lesson.version, 1);

  const v2Assets = buildPackAssets(ANIMALS_LESSON_V2);
  const v2Map = new Map(v2Assets.map((a) => [a.path, a]));
  await installContentPack({ ...manifest(2), version: 2, lessonVersion: 2, assets: v2Assets },
    storage.asCacheStorage(),
    async (input) => {
      const asset = v2Map.get(String(input).slice("/media/".length))!;
      return new Response(asset.path, { headers: { "Content-Type": asset.mime } });
    });

  const upgraded = await resolveCachedFreePractice(storage.asCacheStorage());
  assert.equal(upgraded?.lesson.version, 2);
  assert.ok(upgraded?.media.has("audio/animals/v2/cat-v2.mp3"));
});
