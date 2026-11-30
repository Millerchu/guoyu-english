import { devicePlatform, nativeServerOrigin } from "../api/device-learning";

export const MEDIA_CACHE_NAME = "guoyu-media-v1";
export const MEDIA_URL_PREFIX = "/media/";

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
 * 预先把课程素材（SVG 图片与 MP3 音频）写入浏览器 Cache Storage，供断网离线学习使用。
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

/**
 * 解析素材播放/展示地址：优先读取 Cache Storage，断网时无需访问服务器。
 */
export async function resolveMediaUrl(storageKey: string): Promise<string> {
  const url = buildMediaRequestUrl(storageKey);
  const existingBlob = sessionBlobUrls.get(storageKey);
  if (existingBlob) {
    return existingBlob;
  }

  const cacheStorage = getCacheStorage();
  if (cacheStorage && canCreateObjectUrl()) {
    try {
      const cache = await cacheStorage.open(MEDIA_CACHE_NAME);
      let matched = await cache.match(url);
      if (!matched && typeof fetch === "function") {
        try {
          const fetched = await fetch(url);
          if (fetched.ok) {
            await cache.put(url, fetched.clone());
            matched = fetched;
          }
        } catch {
          // 离线且尚未缓存时交由页面按回退地址处理。
        }
      }
      if (matched) {
        const blob = await matched.blob();
        const objectUrl = URL.createObjectURL(blob);
        sessionBlobUrls.set(storageKey, objectUrl);
        return objectUrl;
      }
    } catch {
      // Cache Storage 不可用时退回相对地址。
    }
  }

  return url;
}

export async function preloadResolvedMediaUrls(
  storageKeys: readonly string[],
): Promise<Readonly<Record<string, string>>> {
  const entries = await Promise.all(
    storageKeys.map(async (key) => [key, await resolveMediaUrl(key)] as const),
  );
  return Object.fromEntries(entries);
}

export function releaseResolvedMediaUrls(): void {
  if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
    for (const objectUrl of sessionBlobUrls.values()) {
      URL.revokeObjectURL(objectUrl);
    }
  }
  sessionBlobUrls.clear();
}
