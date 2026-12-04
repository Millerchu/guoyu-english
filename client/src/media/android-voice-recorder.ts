import { createUuidV4 } from "../learning/uuid";
import {
  failureForCode,
  MAX_RECORDING_MS,
  type RecordingCallbacks,
  type RecordingFailure,
  type VoiceRecorder,
} from "./voice-recorder";

const MICROPHONE = "android.permission.RECORD_AUDIO";
const RECORDING_PREFIX = "_doc/guoyu-recording-";
const STOP_CALLBACK_TIMEOUT_MS = 3_000;

interface NativeRecorder {
  record(
    options: { filename: string; format: "aac" },
    success: (path: string) => void,
    fail: () => void,
  ): void;
  stop(): void;
}

export interface AndroidRecordingHost {
  requestMicrophone(): Promise<boolean>;
  getRecorder(): NativeRecorder;
  verifyFile(expectedPath: string, recordedPath: string): Promise<boolean>;
  removeFile(path: string): Promise<void>;
}

interface RecordingAttempt {
  readonly callbacks: RecordingCallbacks;
  readonly path: string;
  recorder?: NativeRecorder;
  startedAt: number;
  stoppedAt?: number;
  cancelled: boolean;
  timeout?: ReturnType<typeof setTimeout>;
  tick?: ReturnType<typeof setInterval>;
}

let microphoneOwner: RecordingAttempt | undefined;

const denied: RecordingFailure = {
  code: "PERMISSION_DENIED",
  message: "请在 Android 应用设置中允许果语使用麦克风，然后重试。",
};
const unsupported: RecordingFailure = {
  code: "UNSUPPORTED",
  message: "当前安装包无法调用 Android 录音功能，请家长检查应用版本。",
};

export function createAndroidVoiceRecorder(host: AndroidRecordingHost | null): VoiceRecorder {
  let attempt: RecordingAttempt | undefined;
  const clips = new Set<string>();

  function remove(path: string): void {
    void host?.removeFile(path).catch(() => {});
  }

  function clearTimers(current: RecordingAttempt): void {
    clearInterval(current.tick);
    clearTimeout(current.timeout);
  }

  function finish(current: RecordingAttempt): void {
    clearTimers(current);
    if (attempt === current) attempt = undefined;
    if (microphoneOwner === current) microphoneOwner = undefined;
  }

  function fail(current: RecordingAttempt, failure = failureForCode("RECORDING_ERROR")): void {
    const notify = attempt === current && !current.cancelled;
    finish(current);
    remove(current.path);
    if (notify) current.callbacks.onError?.(failure);
  }

  function stop(current: RecordingAttempt): void {
    if (!current.recorder || current.stoppedAt !== undefined) return;
    clearTimers(current);
    current.stoppedAt = Date.now();
    current.timeout = setTimeout(() => fail(current), STOP_CALLBACK_TIMEOUT_MS);
    try {
      current.recorder.stop();
    } catch {
      fail(current);
    }
  }

  function cancel(): void {
    const current = attempt;
    if (!current) return;
    current.cancelled = true;
    attempt = undefined;
    if (current.recorder) stop(current);
    else finish(current);
  }

  async function accept(current: RecordingAttempt, recordedPath: string): Promise<void> {
    clearTimers(current);
    const stoppedAt = current.stoppedAt ?? Date.now();
    if (microphoneOwner === current) microphoneOwner = undefined;
    if (current.cancelled || attempt !== current) {
      remove(current.path);
      return;
    }
    const durationMs = Math.min(MAX_RECORDING_MS, stoppedAt - current.startedAt);
    const valid = !!recordedPath && durationMs > 0
      && await host!.verifyFile(current.path, recordedPath).catch(() => false);
    if (current.cancelled || attempt !== current) {
      remove(current.path);
      return;
    }
    if (!valid) {
      fail(current);
      return;
    }
    finish(current);
    clips.add(current.path);
    current.callbacks.onComplete?.({ url: current.path, durationMs, mimeType: "audio/aac" });
  }

  return {
    checkCapability: () => host ? { supported: true } : { supported: false, failure: unsupported },
    async start(callbacks): Promise<void> {
      if (!host) {
        callbacks.onError?.(unsupported);
        return;
      }
      if (attempt) return;
      if (microphoneOwner) {
        callbacks.onError?.(failureForCode("RECORDING_ERROR"));
        return;
      }

      const current: RecordingAttempt = {
        callbacks, path: RECORDING_PREFIX + createUuidV4() + ".aac", startedAt: 0, cancelled: false,
      };
      attempt = current;
      microphoneOwner = current;
      try {
        const allowed = await host.requestMicrophone();
        if (attempt !== current) return;
        if (!allowed) {
          fail(current, denied);
          return;
        }
        current.recorder = host.getRecorder();
        current.startedAt = Date.now();
        current.recorder.record({ filename: current.path, format: "aac" },
          (path) => { void accept(current, path); }, () => fail(current));
        if (attempt !== current || microphoneOwner !== current) return;
        current.tick = setInterval(() => {
          callbacks.onTick?.(Math.min(Date.now() - current.startedAt, MAX_RECORDING_MS));
        }, 100);
        current.timeout = setTimeout(() => stop(current), MAX_RECORDING_MS);
        callbacks.onTick?.(0);
      } catch {
        fail(current);
      }
    },
    stop(): void {
      if (attempt) stop(attempt);
    },
    cancel,
    dispose(): void {
      cancel();
      for (const path of clips) remove(path);
      clips.clear();
    },
  };
}

export function readAndroidRecordingHost(): AndroidRecordingHost | null {
  if (typeof plus === "undefined" || typeof plus.audio?.getRecorder !== "function"
      || typeof plus.android?.requestPermissions !== "function" || !plus.io) return null;
  return {
    requestMicrophone: () => new Promise((resolve, reject) => {
      plus.android.requestPermissions([MICROPHONE],
        (result: { granted?: string[] }) => resolve(result.granted?.includes(MICROPHONE) === true), reject);
    }),
    getRecorder: () => plus.audio.getRecorder(),
    verifyFile: (expected, actual) => new Promise((resolve, reject) => {
      const normalize = (file: string) => (
        file.startsWith("_doc/") ? plus.io.convertLocalFileSystemURL(file) : file
      ).replace(/^file:\/\//, "");
      if (normalize(expected) !== normalize(actual)) {
        resolve(false);
        return;
      }
      plus.io.resolveLocalFileSystemURL(expected,
        (entry) => entry.getMetadata((metadata) => resolve(entry.isFile === true && (metadata.size ?? 0) > 0), reject), reject);
    }),
    removeFile: (path) => new Promise((resolve, reject) => {
      plus.io.resolveLocalFileSystemURL(path, (entry) => entry.remove(() => resolve(), reject), reject);
    }),
  };
}
