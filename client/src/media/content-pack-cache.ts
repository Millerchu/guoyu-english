import { MAX_CONTENT_PACK_BYTES, parseContentPackManifest, type ContentPackAsset, type ContentPackManifest } from "../api/content-packs";
import { createUuidV4 } from "../learning/uuid";

export const MEDIA_URL_PREFIX = "/media/";

const PACK_CACHE_PREFIX = "guoyu-content-pack-v1:";
const MANIFEST_MARKER = "/.guoyu/content-pack-manifest";
const INSTALL_LOCK = "guoyu-content-pack-install";
const STORAGE_RESERVE_BYTES = 50 * 1024 * 1024;
const DOWNLOAD_TIMEOUT_MS = 8_000;

export interface InstalledContentPack {
  readonly cacheName: string;
  readonly manifest: ContentPackManifest;
}

export interface InstalledPackMedia {
  readonly urls: Readonly<Record<string, string>>;
  release(): void;
}

export function supportsContentPackCache(): boolean {
  return typeof globalThis.caches !== "undefined" && typeof globalThis.fetch === "function"
    && typeof globalThis.crypto?.subtle?.digest === "function";
}

export async function listInstalledContentPacks(storage: CacheStorage): Promise<readonly InstalledContentPack[]> {
  const names = (await storage.keys()).filter((name) => name.startsWith(PACK_CACHE_PREFIX)).reverse();
  const packs = await Promise.all(names.map(async (cacheName): Promise<InstalledContentPack | null> => {
    const marker = await storage.match(MANIFEST_MARKER, { cacheName });
    if (!marker) return null;
    const manifest = parseContentPackManifest(await marker.json().catch(() => null));
    return manifest ? { cacheName, manifest } : null;
  }));
  return packs.filter((pack): pack is InstalledContentPack => pack !== null)
    .sort((left, right) => right.manifest.version - left.manifest.version);
}

export async function openInstalledPackMedia(
  manifest: ContentPackManifest, storage: CacheStorage | undefined = globalThis.caches,
): Promise<InstalledPackMedia | null> {
  if (!storage || typeof URL.createObjectURL !== "function") return null;
  const packs = await listInstalledContentPacks(storage);
  const installed = packs.find((pack) => JSON.stringify(pack.manifest) === JSON.stringify(manifest));
  if (!installed) return null;
  const assets = await Promise.all(manifest.assets.map(async ({ path }) => [
    path, await storage.match(MEDIA_URL_PREFIX + path, { cacheName: installed.cacheName }),
  ] as const));
  if (assets.some(([, response]) => !response?.ok)) return null;

  const urls: Record<string, string> = {};
  const release = (): void => {
    for (const url of Object.values(urls)) URL.revokeObjectURL(url);
  };
  try {
    for (const [path, response] of assets) {
      if (response) urls[path] = URL.createObjectURL(await response.blob());
    }
    return { urls, release };
  } catch (error) {
    release();
    throw error;
  }
}

async function checkSpace(installed: readonly InstalledContentPack[], manifest: ContentPackManifest): Promise<void> {
  const bytes = (pack: ContentPackManifest): number => pack.assets.reduce((total, asset) => total + asset.size, 0);
  const installedBytes = installed.reduce((total, pack) => total + bytes(pack.manifest), 0);
  const downloadBytes = bytes(manifest);
  if (installedBytes + downloadBytes > MAX_CONTENT_PACK_BYTES) throw new Error("资源包超过本机容量上限");

  const estimate = await globalThis.navigator?.storage?.estimate?.().catch(() => undefined);
  if (estimate?.quota !== undefined && estimate.usage !== undefined
      && estimate.quota - estimate.usage < downloadBytes + STORAGE_RESERVE_BYTES) {
    throw new Error("本机可用空间不足以下载资源包");
  }
}

async function readAssetBytes(response: Response, size: number): Promise<Uint8Array> {
  if (!response.body) throw new Error("资源文件缺少响应内容");
  const buffer = new Uint8Array(size);
  const reader = response.body.getReader();
  let offset = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.byteLength > size) throw new Error("资源文件大小超出清单");
      buffer.set(value, offset);
      offset += value.byteLength;
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
  if (offset !== size) throw new Error("资源文件大小与清单不一致");
  return buffer;
}

async function downloadAsset(fetchAsset: typeof fetch, asset: ContentPackAsset): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);
  try {
    const response = await fetchAsset(MEDIA_URL_PREFIX + asset.path,
      { cache: "no-store", redirect: "error", signal: controller.signal });
    const mime = response.headers.get("Content-Type")?.split(";", 1)[0]?.trim().toLowerCase();
    if (response.status !== 200 || mime !== asset.mime) {
      await response.body?.cancel().catch(() => {});
      throw new Error("资源文件请求失败或 MIME 与清单不一致");
    }

    const bytes = await readAssetBytes(response, asset.size);
    const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
    const sha256 = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
    if (sha256 !== asset.sha256) throw new Error("资源文件 SHA-256 与清单不一致");
    return new Response(bytes, { headers: { "Content-Type": asset.mime } });
  } finally {
    clearTimeout(timeout);
  }
}

async function install(
  storage: CacheStorage, manifest: ContentPackManifest, fetchAsset: typeof fetch, exclusive: boolean,
): Promise<void> {
  const installed = await listInstalledContentPacks(storage);
  if (exclusive) {
    const complete = new Set(installed.map((pack) => pack.cacheName));
    for (const name of await storage.keys()) {
      if (name.startsWith(PACK_CACHE_PREFIX) && !complete.has(name)) await storage.delete(name);
    }
  }

  const current = installed.find((pack) => pack.manifest.packId === manifest.packId
    && pack.manifest.lessonId === manifest.lessonId && pack.manifest.lessonVersion === manifest.lessonVersion);
  if (current && current.manifest.version === manifest.version) {
    if (JSON.stringify(current.manifest) !== JSON.stringify(manifest)) {
      throw new Error("同一资源包版本的清单发生变化");
    }
    const files = await Promise.all(manifest.assets.map((asset) =>
      storage.match(MEDIA_URL_PREFIX + asset.path, { cacheName: current.cacheName })));
    if (files.every((file) => file !== undefined)) return;
  }
  if (current && current.manifest.version > manifest.version) return;

  await checkSpace(installed, manifest);
  const cacheName = PACK_CACHE_PREFIX + createUuidV4();
  try {
    const staging = await storage.open(cacheName);
    for (const asset of manifest.assets) {
      const response = await downloadAsset(fetchAsset, asset);
      await staging.put(MEDIA_URL_PREFIX + asset.path, response);
    }
    // 播放入口只枚举已写入清单的包。写入清单前，临时文件对播放器不可见。
    await staging.put(MANIFEST_MARKER, new Response(JSON.stringify(manifest)));
  } catch (error) {
    await storage.delete(cacheName).catch(() => {});
    throw error;
  }
}

export async function installContentPack(
  input: ContentPackManifest, storage: CacheStorage = globalThis.caches, fetchAsset: typeof fetch = globalThis.fetch,
): Promise<void> {
  const manifest = parseContentPackManifest(input);
  if (!manifest) throw new Error("资源包清单无效");

  const locks = globalThis.navigator?.locks;
  if (locks) {
    await locks.request(INSTALL_LOCK, () => install(storage, manifest, fetchAsset, true));
  } else {
    // 每次下载使用独立缓存，缺少跨页面锁时仍只发布完整版本。
    await install(storage, manifest, fetchAsset, false);
  }
}
