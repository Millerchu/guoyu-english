import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";

import type { ContentPackManifest } from "../src/api/content-packs.ts";
import { encodeQuery } from "../src/api/query.ts";
import { androidContentPackCache, createAndroidContentPackCache } from "../src/media/android-content-pack.ts";
import type { AndroidContentPackHost } from "../src/media/android-content-pack.ts";
import { createAndroidVoiceRecorder } from "../src/media/android-voice-recorder.ts";
import type { AndroidRecordingHost } from "../src/media/android-voice-recorder.ts";
import { MAX_RECORDING_MS, type RecordedClip } from "../src/media/voice-recorder.ts";
import { createPlatformLearningRepository, detectPlatformKind } from "../src/repositories/platform.ts";
import { StorageUnavailableError } from "../src/repositories/errors.ts";
import type { PlusSqliteBridge } from "../src/repositories/android-sqlite.ts";

const origin = "https://family.example.invalid";
const english = Buffer.from("animal audio");
const assetPath = "audio/animals/cat-v1.mp3";
const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
const manifestFor = (version: number, bytes = english): ContentPackManifest => ({
  packId: "animals-l0", version, lessonId: "animals-001", lessonVersion: 1, minAppVersion: "0.0.0",
  assets: [{ path: assetPath, size: bytes.length, mime: "audio/mpeg", sha256: sha256(bytes) }],
});

test("Android 桥缺失时拒绝仓储访问，即使能看到 IndexedDB", async () => {
  const indexedDB = {} as IDBFactory;
  assert.throws(() => detectPlatformKind({ target: "android", indexedDB }), StorageUnavailableError);
  await assert.rejects(createPlatformLearningRepository({ target: "android", indexedDB }).listOutbox(10),
    StorageUnavailableError);
});

test("Android 正常仓储入口经原生桥写入，初始化 BEGIN 失败后可以重开同一库", async () => {
  let db: DatabaseSync | undefined;
  const storage = new DatabaseSync(":memory:");
  storage.exec(`CREATE TABLE outbox (event_id TEXT PRIMARY KEY NOT NULL,
    seq INTEGER NOT NULL UNIQUE, step_id TEXT NOT NULL, target_id TEXT, event_type TEXT NOT NULL,
    status TEXT NOT NULL, created_at TEXT NOT NULL)`);
  const legacyId = "00000000-0000-4000-8000-000000000001";
  const createdAt = "2026-12-04T04:00:00Z";
  storage.prepare("INSERT INTO outbox VALUES (?,1,'step-listen','lexeme-cat','STEP_FINISHED','PENDING',?)")
    .run(legacyId, createdAt);
  let beginFails = true;
  let closes = 0;
  const operations: string[] = [];
  const sqlite: PlusSqliteBridge = {
    openDatabase(options) {
      assert.equal(options.path, "_doc/guoyu-english.db");
      db = storage;
      options.success();
    },
    executeSql(options) { db!.exec(options.sql); options.success(); },
    selectSql(options) { options.success(db!.prepare(options.sql).all()); },
    transaction(options) {
      operations.push(options.operation);
      if (options.operation === "begin" && beginFails) {
        beginFails = false;
        options.fail({ code: 5 });
        return;
      }
      db!.exec(options.operation);
      options.success();
    },
    closeDatabase(options) { closes++; db = undefined; options.success(); },
  };
  try {
    const repo = createPlatformLearningRepository({ target: "android", plus: { sqlite } });
    await assert.rejects(repo.listOutbox(10));
    assert.equal(closes, 1);
    assert.deepEqual(await repo.listOutbox(10), []);
    assert.equal(storage.prepare("SELECT event_id FROM outbox").get()?.event_id, legacyId);
    const id = "00000000-0000-4000-8000-000000000002";
    await repo.saveLearningAction({
      eventId: id, childId: 1, stepId: "step-listen", targetId: "lexeme-dog", occurredAt: createdAt,
    });
    assert.deepEqual((await repo.listOutbox(10)).map(({ eventId }) => eventId), [id]);
    assert.deepEqual(operations.slice(0, 3), ["begin", "begin", "commit"]);
  } finally {
    storage.close();
  }
});

function recordingHarness() {
  const removed: string[] = [];
  const starts: { filename: string; complete(path: string): void }[] = [];
  let stops = 0;
  const host: AndroidRecordingHost = {
    requestMicrophone: async () => true,
    getRecorder: () => ({
      record: (options, success) => {
        assert.equal(options.format, "aac");
        starts.push({ filename: options.filename, complete: success });
      },
      stop: () => { stops++; },
    }),
    verifyFile: async (expected, actual) => expected === actual,
    removeFile: async (path) => { removed.push(path); },
  };
  return { host, starts, removed, stops: () => stops };
}

test("Android 录音权限被拒后可重试，权限回调迟到时不启麦克风", async () => {
  const fake = recordingHarness();
  const errors: string[] = [];
  const recorder = createAndroidVoiceRecorder({ ...fake.host, requestMicrophone: async () => false });
  await recorder.start({ onError: ({ code }) => errors.push(code) });
  assert.deepEqual(errors, ["PERMISSION_DENIED"]);
  assert.equal(fake.starts.length, 0);
  let grant!: (allowed: boolean) => void;
  const pending = createAndroidVoiceRecorder({ ...fake.host, requestMicrophone: () => new Promise(resolve => { grant = resolve; }) });
  const started = pending.start({ onTick: () => assert.fail("已取消的请求启动了麦克风") });
  pending.dispose();
  grant(true);
  await started;
  assert.equal(fake.starts.length, 0);
});

test("录音最多 30 秒，文件校验后才回放，离页清理应用私有 AAC", async (context) => {
  context.mock.timers.enable({ apis: ["Date", "setTimeout", "setInterval"], now: 1_000 });
  const fake = recordingHarness();
  const recorder = createAndroidVoiceRecorder(fake.host);
  const clips: RecordedClip[] = [];
  await recorder.start({ onComplete: (clip) => clips.push(clip) });
  context.mock.timers.tick(MAX_RECORDING_MS);
  assert.equal(fake.stops(), 1);
  const started = fake.starts[0]!;
  started.complete(started.filename);
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.match(started.filename, /^_doc\/guoyu-recording-[a-f0-9-]+\.aac$/);
  assert.deepEqual(clips, [{ url: started.filename, durationMs: 30_000, mimeType: "audio/aac" }]);
  recorder.dispose();
  assert.deepEqual(fake.removed, [started.filename]);
});

test("停止失败或无回调后可重录，旧回调不可变成新录音结果", async (context) => {
  context.mock.timers.enable({ apis: ["Date", "setTimeout", "setInterval"], now: 1_000 });
  const fake = recordingHarness();
  const recorder = createAndroidVoiceRecorder(fake.host);
  const clips: RecordedClip[] = [];
  const errors: string[] = [];
  const callbacks = {
    onComplete: (clip: RecordedClip) => clips.push(clip),
    onError: ({ code }: { code: string }) => errors.push(code),
  };
  await recorder.start(callbacks);
  recorder.stop();
  context.mock.timers.tick(3_100);
  assert.deepEqual(errors, ["RECORDING_ERROR"]);
  await recorder.start(callbacks);
  const previous = fake.starts[0]!;
  previous.complete(previous.filename);
  assert.equal(clips.length, 0);
  context.mock.timers.tick(500);
  recorder.stop();
  const latest = fake.starts[1]!;
  latest.complete(latest.filename);
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.deepEqual(clips.map(clip => clip.url), [latest.filename]);
  recorder.dispose();
  assert.ok(fake.removed.includes(previous.filename));
  assert.ok(fake.removed.includes(latest.filename));
});

function packHarness() {
  let index: string | null = null;
  const paths = new Map<string, Buffer>();
  let bytes = english;
  let quota = 128 * 1024 * 1024;
  let mime = "audio/mpeg";
  let downloads = 0;
  const host: AndroidContentPackHost = {
    readIndex: () => index,
    writeIndex: (next) => { index = next; },
    availableBytes: () => quota,
    async download(url, path, limit) {
      assert.equal(url, origin + "/media/" + assetPath);
      assert.equal(limit, bytes.length);
      paths.set(path, bytes);
      downloads++;
      return mime;
    },
    async fingerprint(path, size) {
      const file = paths.get(path);
      return file?.length === size ? sha256(file) : "";
    },
    async localUrl(path, size) { return paths.get(path)?.length === size ? path : null; },
    async removeDirectory(path) {
      for (const entry of paths.keys()) if (entry.startsWith(path + "/")) paths.delete(entry);
    },
  };
  return {
    host, paths,
    setBytes: (next: Buffer) => { bytes = next; },
    setMime: (next: string) => { mime = next; },
    setQuota: (next: number) => { quota = next; },
    downloads: () => downloads,
  };
}

test("并发安装只下载一次，重启时资源从私有目录读取", async () => {
  const fake = packHarness();
  const cache = createAndroidContentPackCache(fake.host);
  await Promise.all([cache.install(manifestFor(1), origin), cache.install(manifestFor(1), origin)]);
  assert.equal(fake.downloads(), 1);
  const restarted = createAndroidContentPackCache(fake.host);
  assert.match(await restarted.resolve(assetPath) ?? "", /^_doc\/guoyu-packs\//);
});

test("哈希或 MIME 不符、空间不足时保留旧包，成功才切换", async () => {
  const fake = packHarness();
  const cache = createAndroidContentPackCache(fake.host);
  await cache.install(manifestFor(1), origin);
  const before = await cache.resolve(assetPath);
  fake.setBytes(Buffer.alloc(english.length, 4));
  await assert.rejects(cache.install(manifestFor(2), origin), /清单不一致/);
  assert.equal(fake.paths.size, 1);
  fake.setBytes(english);
  fake.setMime("text/html");
  await assert.rejects(cache.install(manifestFor(2), origin), /清单不一致/);
  fake.setMime("audio/mpeg");
  fake.setQuota(49 * 1024 * 1024);
  await assert.rejects(cache.install(manifestFor(2), origin), /空间不足/);
  assert.equal(await cache.resolve(assetPath), before);
  fake.setQuota(128 * 1024 * 1024);
  await cache.install(manifestFor(2), origin);
  assert.notEqual(await cache.resolve(assetPath), before);
});

test("回收上次安装留下的暂存目录，本次只发布完整文件", async () => {
  const fake = packHarness();
  const staging = "_doc/guoyu-packs/12345678-abcd-abcd-abcd-123456789abc";
  fake.host.writeIndex(JSON.stringify({ installed: [], staging }));
  fake.paths.set(staging + "/" + assetPath, english);
  const cache = createAndroidContentPackCache(fake.host);
  assert.equal(await cache.resolve(assetPath), null);
  await cache.install(manifestFor(1), origin);
  assert.ok(!fake.paths.has(staging + "/" + assetPath));
  assert.ok(await cache.resolve(assetPath));
});

test("Android 同版修复接近容量上限仍可替换，清理失效目录可重试", async () => {
  const fake = packHarness();
  const oldPath = "audio/animals/old-v1.mp3";
  const oldSize = 300 * 1024 * 1024 - english.length;
  const oldVersion = { ...manifestFor(1), assets: [{ ...manifestFor(1).assets[0]!, path: oldPath, size: oldSize }] };
  const keptDirectory = "_doc/guoyu-packs/12345678-abcd-abcd-abcd-123456789abc";
  const duplicateDirectory = "_doc/guoyu-packs/12345678-abcd-abcd-abcd-123456789abd";
  const manifest = manifestFor(2);
  let blockedRemoval = false;
  const cache = createAndroidContentPackCache({
    ...fake.host,
    localUrl: (path, size) => path === keptDirectory + "/" + oldPath
      ? Promise.resolve(path) : fake.host.localUrl(path, size),
    removeDirectory: (path) => blockedRemoval && path === duplicateDirectory
      ? Promise.reject(new Error("删除暂时失败")) : fake.host.removeDirectory(path),
  });
  fake.host.writeIndex(JSON.stringify({ installed: [{ directory: keptDirectory, manifest: oldVersion }], staging: null }));
  await cache.install(manifest, origin);
  const firstCopy = await cache.resolve(assetPath);
  assert.ok(firstCopy);
  const legacy = JSON.parse(fake.host.readIndex()!);
  legacy.installed.push({ directory: duplicateDirectory, manifest });
  fake.host.writeIndex(JSON.stringify(legacy));
  fake.paths.delete(firstCopy);

  fake.setMime("text/html");
  await assert.rejects(cache.install(manifest, origin), /清单不一致/);
  assert.deepEqual(JSON.parse(fake.host.readIndex()!).installed, legacy.installed);
  assert.equal(await cache.resolve(oldPath), keptDirectory + "/" + oldPath);

  fake.setMime("audio/mpeg");
  blockedRemoval = true;
  await cache.install(manifest, origin);
  const repaired = await cache.resolve(assetPath);
  assert.ok(repaired && repaired !== firstCopy);
  assert.deepEqual(JSON.parse(fake.host.readIndex()!).retired, [duplicateDirectory]);
  assert.equal(JSON.parse(fake.host.readIndex()!).installed.length, 2);

  blockedRemoval = false;
  fake.paths.delete(repaired);
  await cache.install(manifest, origin);
  const contents = JSON.parse(fake.host.readIndex()!);
  assert.equal(contents.installed.length, 2);
  assert.deepEqual(contents.retired, []);
  assert.equal(contents.staging, null);
  assert.ok(await cache.resolve(assetPath));
  assert.equal(await cache.resolve(oldPath), keptDirectory + "/" + oldPath);
});

test("Android 原生下载与文件适配分块读取并按最终文件计算 SHA-256", async () => {
  const bytes = Buffer.alloc(131_143, 5);
  bytes[131_072] = 82;
  const paths = new Map<string, Buffer>();
  const keys = new Map<string, string>();
  const reads: number[] = [];
  const slice = (buffer: Buffer) => ({ buffer, size: buffer.length, close() {} });
  const native = {
    storage: {
      getItem: (key: string) => keys.get(key) ?? null,
      setItem: (key: string, value: string) => keys.set(key, value),
    },
    android: {
      newObject: () => ({}),
      invoke: (_object: object, method: string) => method === "getUsableSpace" ? 128 * 1024 * 1024 : true,
    },
    downloader: {
      createDownload(_url: string, { filename }: { filename: string }, complete: (task: object, status: number) => void) {
        const task = {
          addEventListener() {},
          getResponseHeader: () => "audio/mpeg",
          start() { paths.set(filename, bytes); complete(task, 200); },
          abort() {},
        };
        return task;
      },
    },
    io: {
      convertLocalFileSystemURL: (path: string) => path,
      resolveLocalFileSystemURL(path: string, success: (entry: object) => void, fail: (error: object) => void) {
        const blob = paths.get(path);
        if (!blob) { fail({ code: 1 }); return; }
        success({
          getMetadata: (callback: (metadata: object) => void) => callback({ size: blob.length }),
          file: (callback: (file: object) => void) => callback({
            ...slice(blob), slice: (first: number, end: number) => slice(blob.subarray(first, end)),
          }),
        });
      },
      FileReader: class {
        result = "";
        onload?: () => void;
        readAsDataURL({ buffer }: { buffer: Buffer }) {
          reads.push(buffer.length);
          this.result = "data:audio/mpeg;base64," + buffer.toString("base64");
          this.onload?.();
        }
      },
    },
  };
  const globals = globalThis as typeof globalThis & { plus?: unknown; uni?: unknown };
  globals.plus = native;
  globals.uni = { base64ToArrayBuffer: (data: string) => Uint8Array.from(Buffer.from(data, "base64")).buffer };
  try {
    const cache = androidContentPackCache()!;
    await cache.install(manifestFor(1, bytes), origin);
    assert.deepEqual(reads, [131_072, 71]);
    assert.ok(await cache.resolve(assetPath));
  } finally {
    delete globals.plus;
    delete globals.uni;
  }
});

test("无浏览器 URLSearchParams 时仍生成相同的同步参数", () => {
  const variables = { childId: "27", streamEpoch: "epoch:a.b", cursor: "abc+/=", info: "果语 !~" };
  assert.equal(encodeQuery(variables), new URLSearchParams(variables).toString());
});
