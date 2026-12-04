import { devicePlatform, nativeServerOrigin } from "../api/device-learning";
import { listInstalledContentPacks, MEDIA_URL_PREFIX, type InstalledContentPack } from "./content-pack-cache";
// #ifdef APP-PLUS
import { androidContentPackCache } from "./android-content-pack";
// #endif

export const MEDIA_CACHE_NAME = "guoyu-media-v1";
export { MEDIA_URL_PREFIX };

const sessionBlobUrls = new Map<string, string>();

export function buildMediaRequestUrl(storageKey: string): string {
  const normalized = storageKey.replace(/^\/+/, "");
  return `${nativeServerOrigin(devicePlatform())}${MEDIA_URL_PREFIX}${normalized}`;
}

function getCacheStorage(): CacheStorage | null {
  if (typeof globalThis.caches === "undefined") {
    return null;
  }
  return globalThis.caches;
}

function canCreateObjectUrl(): boolean {
  return typeof URL !== "undefined" && typeof URL.createObjectURL === "function";
}

export interface PrepareMediaResult {
  readonly cachedKeys: readonly string[];
  readonly failedKeys: readonly string[];
  readonly cacheSupported: boolean;
}

/**
 * S10 演示入口使用的旧缓存，保留对已有离线素材的兼容。
 */
export async function prepareMediaAssets(storageKeys: readonly string[]): Promise<PrepareMediaResult> {
  const cacheStorage = getCacheStorage();
  if (!cacheStorage || typeof fetch !== "function") {
    return {
      cachedKeys: [],
      failedKeys: [...storageKeys],
      cacheSupported: false,
    };
  }
  const cache = await cacheStorage.open(MEDIA_CACHE_NAME);
  const cachedKeys: string[] = [];
  const failedKeys: string[] = [];

  for (const key of storageKeys) {
    const url = buildMediaRequestUrl(key);
    try {
      const existing = await cache.match(url);
      if (existing) {
        cachedKeys.push(key);
        continue;
      }
      const response = await fetch(url, { cache: "no-cache", signal: AbortSignal.timeout(8_000) });
      if (!response.ok) {
        failedKeys.push(key);
        continue;
      }
      await cache.put(url, response.clone());
      cachedKeys.push(key);
    } catch {
      failedKeys.push(key);
    }
  }

  return {
    cachedKeys,
    failedKeys,
    cacheSupported: true,
  };
}

async function objectUrl(cacheName: string, storageKey: string, response: Response): Promise<string> {
  const key = cacheName + ":" + storageKey;
  const existing = sessionBlobUrls.get(key);
  if (existing) return existing;
  const blob = await response.blob();
  const resolved = sessionBlobUrls.get(key);
  if (resolved) return resolved;
  const created = URL.createObjectURL(blob);
  sessionBlobUrls.set(key, created);
  return created;
}

async function resolveFromCache(
  storageKey: string, storage: CacheStorage | null, packs: readonly InstalledContentPack[],
): Promise<string> {
  const url = buildMediaRequestUrl(storageKey);
  if (!storage || !canCreateObjectUrl()) return url;

  try {
    for (const pack of packs) {
      if (!pack.manifest.assets.some((asset) => asset.path === storageKey)) continue;
      const response = await storage.match(url, { cacheName: pack.cacheName });
      if (response) return await objectUrl(pack.cacheName, storageKey, response);
    }
    const legacy = await storage.match(url, { cacheName: MEDIA_CACHE_NAME });
    if (legacy) return await objectUrl(MEDIA_CACHE_NAME, storageKey, legacy);
  } catch {
    // 缓存不可用时，媒体组件仍可使用在线地址。
  }
  return url;
}

export async function resolveMediaUrl(storageKey: string): Promise<string> {
  // #ifdef APP-PLUS
  if (typeof plus !== "undefined") {
    const cache = androidContentPackCache();
    return await cache?.resolve(storageKey).catch(() => null) ?? buildMediaRequestUrl(storageKey);
  }
  // #endif
  // #ifndef APP-PLUS
  const storage = getCacheStorage();
  const packs = storage ? await listInstalledContentPacks(storage).catch(() => []) : [];
  return resolveFromCache(storageKey, storage, packs);
  // #endif
  return buildMediaRequestUrl(storageKey);
}

export async function preloadResolvedMediaUrls(
  storageKeys: readonly string[],
): Promise<Readonly<Record<string, string>>> {
  // #ifdef APP-PLUS
  if (typeof plus !== "undefined") {
    const local = await Promise.all(storageKeys.map(async (key) => [key, await resolveMediaUrl(key)] as const));
    return Object.fromEntries(local);
  }
  // #endif
  // #ifndef APP-PLUS
  const storage = getCacheStorage();
  const packs = storage ? await listInstalledContentPacks(storage).catch(() => []) : [];
  const entries = await Promise.all(
    storageKeys.map(async (key) => [key, await resolveFromCache(key, storage, packs)] as const),
  );
  return Object.fromEntries(entries);
  // #endif
  return Object.fromEntries(storageKeys.map((key) => [key, buildMediaRequestUrl(key)]));
}

export function releaseResolvedMediaUrls(): void {
  if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
    for (const objectUrl of sessionBlobUrls.values()) {
      URL.revokeObjectURL(objectUrl);
    }
  }
  sessionBlobUrls.clear();
}
