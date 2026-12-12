import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex } from "@noble/hashes/utils";
import { isNativeServerOrigin } from "../api/device-learning";
import {
  MAX_CONTENT_PACK_BYTES, parseContentPackManifest, type ContentPackManifest,
} from "../api/content-packs";
import { createUuidV4 } from "../learning/uuid";
import { isRecord } from "../repositories/record-parse";
import { MEDIA_URL_PREFIX } from "./content-pack-cache";

const PACK_ROOT = "_doc/guoyu-packs/";
const INDEX_KEY = "guoyu.androidContentPacks.v1";
const RESERVE_BYTES = 50 * 1024 * 1024;
const CHUNK_BYTES = 128 * 1024;
const DOWNLOAD_TIMEOUT_MS = 8_000;

interface InstalledPack {
  readonly directory: string;
  readonly manifest: ContentPackManifest;
}

interface PackIndex {
  readonly installed: readonly InstalledPack[];
  readonly staging: string | null;
  readonly retired: readonly string[];
}

export interface AndroidContentPackHost {
  readIndex(): string | null;
  writeIndex(index: string): void;
  availableBytes(): number;
  download(url: string, destination: string, maxBytes: number): Promise<string>;
  fingerprint(path: string, expectedSize: number): Promise<string>;
  localUrl(path: string, expectedSize: number): Promise<string | null>;
  removeDirectory(path: string): Promise<void>;
}

function isPackDirectory(value: unknown): value is string {
  return typeof value === "string" && /^_doc\/guoyu-packs\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/.test(value);
}

function readIndex(host: AndroidContentPackHost): PackIndex {
  const serialized = host.readIndex();
  if (serialized === null) return { installed: [], staging: null, retired: [] };
  const index: unknown = JSON.parse(serialized);
  if (!isRecord(index) || !Array.isArray(index.installed)
      || (index.staging !== null && !isPackDirectory(index.staging))) throw new Error("Android 资源包索引无效");
  const directories = new Set<string>();
  const installed = index.installed.map((entry: unknown): InstalledPack => {
    if (!isRecord(entry) || !isPackDirectory(entry.directory) || directories.has(entry.directory)
        || entry.directory === index.staging) throw new Error("Android 资源包目录无效");
    const manifest = parseContentPackManifest(entry.manifest);
    if (!manifest) throw new Error("Android 已安装资源包清单无效");
    directories.add(entry.directory);
    return { directory: entry.directory, manifest };
  });
  const retired = index.retired === undefined ? [] : index.retired;
  if (!Array.isArray(retired) || !retired.every(isPackDirectory)
      || new Set(retired).size !== retired.length
      || retired.some((directory) => directories.has(directory) || directory === index.staging)) {
    throw new Error("Android 待清理资源包目录无效");
  }
  return { installed, staging: index.staging, retired };
}

function writeIndex(host: AndroidContentPackHost, index: PackIndex): void {
  const serialized = JSON.stringify(index);
  host.writeIndex(serialized);
  if (host.readIndex() !== serialized) throw new Error("Android 资源包索引保存失败");
}

function packBytes(pack: ContentPackManifest): number {
  return pack.assets.reduce((total, asset) => total + asset.size, 0);
}

export function createAndroidContentPackCache(host: AndroidContentPackHost) {
  let installTail = Promise.resolve();

  async function cleanupRetired(index: PackIndex): Promise<PackIndex> {
    const retired: string[] = [];
    for (const directory of index.retired) {
      try {
        await host.removeDirectory(directory);
      } catch {
        retired.push(directory);
      }
    }
    if (retired.length === index.retired.length) return index;
    const cleaned = { ...index, retired };
    try {
      writeIndex(host, cleaned);
      return cleaned;
    } catch {
      // 删除可重试，保留索引中的待清理记录。
      return index;
    }
  }

  async function install(input: ContentPackManifest, origin: string): Promise<void> {
    const manifest = parseContentPackManifest(input);
    if (!manifest || !isNativeServerOrigin(origin)) throw new Error("Android 资源包或服务地址无效");
    let index = readIndex(host);
    if (index.staging) {
      index = { ...index, staging: null, retired: [...index.retired, index.staging] };
      writeIndex(host, index);
    }
    index = await cleanupRetired(index);

    const sameLesson = (pack: InstalledPack): boolean => pack.manifest.packId === manifest.packId
      && pack.manifest.lessonId === manifest.lessonId && pack.manifest.lessonVersion === manifest.lessonVersion;
    if (index.installed.some((pack) => sameLesson(pack) && pack.manifest.version > manifest.version)) return;
    const sameVersion = (pack: InstalledPack): boolean => sameLesson(pack) && pack.manifest.version === manifest.version;
    const copies = index.installed.filter(sameVersion).reverse();
    const retained = index.installed.filter((pack) => !sameVersion(pack));
    const publish = async (pack: InstalledPack): Promise<void> => {
      const published = {
        installed: [...retained, pack],
        staging: null,
        retired: [...index.retired, ...copies.filter((copy) => copy.directory !== pack.directory).map((copy) => copy.directory)],
      };
      writeIndex(host, published);
      await cleanupRetired(published);
    };
    for (const copy of copies) {
      if (JSON.stringify(copy.manifest) !== JSON.stringify(manifest)) throw new Error("同一资源包版本的清单发生变化");
      const files = await Promise.all(manifest.assets.map(({ path, size }) =>
        host.localUrl(`${copy.directory}/${path}`, size)));
      if (files.every((file) => file !== null)) {
        if (copies.length > 1) await publish(copy);
        return;
      }
    }

    const bytes = packBytes(manifest);
    const installedBytes = retained.reduce((total, pack) => total + packBytes(pack.manifest), 0);
    if (installedBytes + bytes > MAX_CONTENT_PACK_BYTES || host.availableBytes() < bytes + RESERVE_BYTES) {
      throw new Error("本机可用空间不足以下载资源包");
    }

    const directory = PACK_ROOT + createUuidV4();
    writeIndex(host, { ...index, staging: directory });
    try {
      for (const asset of manifest.assets) {
        const path = `${directory}/${asset.path}`;
        const mime = await host.download(origin + MEDIA_URL_PREFIX + asset.path, path, asset.size);
        if (mime.split(";", 1)[0]?.trim().toLowerCase() !== asset.mime
            || await host.fingerprint(path, asset.size) !== asset.sha256) {
          throw new Error("资源文件与清单不一致");
        }
      }
      await publish({ directory, manifest });
    } catch (error) {
      // 失败后只清理仍处于暂存状态的目录，已发布目录由索引继续引用。
      try {
        const current = readIndex(host);
        if (current.staging === directory) {
          await host.removeDirectory(directory);
          writeIndex(host, { ...current, staging: null });
        }
      } catch {
        // 下次安装会优先清理遗留的暂存目录。
      }
      throw error;
    }
  }

  return {
    install(input: ContentPackManifest, origin: string): Promise<void> {
      const result = installTail.then(() => install(input, origin));
      installTail = result.catch(() => {});
      return result;
    },
    async resolve(storageKey: string): Promise<string | null> {
      const { installed } = readIndex(host);
      const packs = [...installed].reverse().sort((left, right) => right.manifest.version - left.manifest.version);
      for (const pack of packs) {
        const asset = pack.manifest.assets.find(({ path }) => path === storageKey);
        if (!asset) continue;
        const url = await host.localUrl(`${pack.directory}/${asset.path}`, asset.size);
        if (url) return url;
      }
      return null;
    },
  };
}

function nativeFile(path: string): Promise<PlusIoFileEntry> {
  return new Promise((resolve, reject) => plus.io.resolveLocalFileSystemURL(path, (entry: PlusIoFileEntry | PlusIoDirectoryEntry) => {
    if ("file" in entry) resolve(entry);
    else reject(new Error("Android 本地资源文件无效"));
  }, reject));
}

function readBytes(file: PlusIoFile): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new plus.io.FileReader();
    reader.onerror = () => reject(new Error("Android 资源读取失败"));
    reader.onload = () => {
      const dataUrl = reader.result;
      if (typeof dataUrl !== "string" || !/^data:[^,]*;base64,/.test(dataUrl)) {
        reject(new Error("Android 资源读取格式无效"));
        return;
      }
      try {
        resolve(new Uint8Array(uni.base64ToArrayBuffer(dataUrl.slice(dataUrl.indexOf(",") + 1))));
      } catch (error) {
        reject(error);
      }
    };
    reader.readAsDataURL(file);
  });
}

async function fingerprint(path: string, size: number): Promise<string> {
  const entry = await nativeFile(path);
  const file = await new Promise<PlusIoFile>((resolve, reject) => entry.file(resolve, reject));
  try {
    if (file.size !== size) throw new Error("资源文件大小与清单不一致");
    const hash = sha256.create();
    for (let offset = 0; offset < size; offset += CHUNK_BYTES) {
      const end = Math.min(offset + CHUNK_BYTES, size);
      const slice = file.slice(offset, end);
      try {
        const bytes = await readBytes(slice);
        if (bytes.length !== end - offset) throw new Error("资源文件读取不完整");
        hash.update(bytes);
      } finally {
        slice.close();
      }
    }
    return bytesToHex(hash.digest());
  } finally {
    file.close();
  }
}

function download(url: string, path: string, size: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const parent = path.slice(0, path.lastIndexOf("/"));
    const directory = plus.android.newObject("java.io.File", plus.io.convertLocalFileSystemURL(parent));
    if (plus.android.invoke(directory, "isDirectory") !== true
        && plus.android.invoke(directory, "mkdirs") !== true) {
      reject(new Error("Android 资源下载目录无法创建"));
      return;
    }
    let finished = false;
    const settle = (error: Error | null, mime = ""): void => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (error) {
        try { task.abort(); } finally { reject(error); }
      } else resolve(mime);
    };
    const task = plus.downloader.createDownload(url, { filename: path, timeout: 8, retry: 0 }, (file, status) => {
      if (status !== 200) settle(new Error("Android 资源下载失败"));
      else settle(null, file.getResponseHeader("Content-Type"));
    });
    const timer = setTimeout(() => settle(new Error("Android 资源下载超时")), DOWNLOAD_TIMEOUT_MS);
    try {
      task.addEventListener("statechanged", (file) => {
        if ((file.totalSize ?? 0) > size || (file.downloadedSize ?? 0) > size) {
          settle(new Error("资源文件大小超出清单"));
        }
      });
      task.start();
    } catch {
      settle(new Error("Android 资源下载无法启动"));
    }
  });
}

let cache: ReturnType<typeof createAndroidContentPackCache> | undefined;

export function androidContentPackCache(): typeof cache {
  if (typeof plus === "undefined" || !plus.downloader || !plus.io || !plus.storage || !plus.android) return undefined;
  return cache ??= createAndroidContentPackCache({
    readIndex: () => plus.storage.getItem(INDEX_KEY),
    writeIndex: (serialized) => plus.storage.setItem(INDEX_KEY, serialized),
    availableBytes: () => {
      const directory = plus.android.newObject("java.io.File", plus.io.convertLocalFileSystemURL("_doc/"));
      const available: unknown = plus.android.invoke(directory, "getUsableSpace");
      return typeof available === "number" && Number.isFinite(available) ? available : 0;
    },
    download,
    fingerprint,
    async localUrl(path, size) {
      try {
        const entry = await nativeFile(path);
        const metadata = await new Promise<PlusIoMetadata>((resolve, reject) => entry.getMetadata(resolve, reject));
        return metadata.size === size ? path : null;
      } catch {
        return null;
      }
    },
    removeDirectory: (path) => new Promise((resolve, reject) => {
      plus.io.resolveLocalFileSystemURL(path, (entry) => {
        if ("removeRecursively" in entry) entry.removeRecursively(() => resolve(), reject);
        else reject(new Error("Android 暂存目录无效"));
      }, (error: { code?: number }) => {
        if (error.code === 1) resolve(); // 文件或目录尚未创建。
        else reject(error);
      });
    }),
  });
}
