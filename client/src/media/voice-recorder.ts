export const MAX_RECORDING_MS = 30_000;
export const MAX_RECORDING_SECONDS = 30;

/**
 * Android 原生录音未在真机或模拟器验收，保持 false。
 */
export const ANDROID_AUDIO_DEVICE_VERIFIED = false;

export type RecordingFailureCode =
  | "INSECURE_CONTEXT"
  | "UNSUPPORTED"
  | "PERMISSION_DENIED"
  | "NO_MICROPHONE"
  | "RECORDING_ERROR";

export interface RecordingFailure {
  readonly code: RecordingFailureCode;
  readonly message: string;
}

export interface RecordingCapability {
  readonly supported: boolean;
  readonly failure?: RecordingFailure;
}

export interface RecordedClip {
  readonly url: string;
  readonly durationMs: number;
  readonly mimeType: string;
}

export interface RecordingCallbacks {
  readonly onTick?: (elapsedMs: number) => void;
  readonly onComplete?: (clip: RecordedClip) => void;
  readonly onError?: (failure: RecordingFailure) => void;
}

export interface VoiceRecorder {
  checkCapability(): RecordingCapability;
  start(callbacks: RecordingCallbacks): Promise<void>;
  stop(): void;
  cancel(): void;
  dispose(): void;
}

export interface BrowserRecordingHost {
  readonly isSecureContext?: boolean;
  readonly location?: { readonly protocol?: string; readonly hostname?: string };
  readonly navigator?: {
    readonly mediaDevices?: {
      readonly getUserMedia?: (constraints: MediaStreamConstraints) => Promise<MediaStream>;
    };
  };
  readonly MediaRecorder?: typeof MediaRecorder;
}

interface UniRecorderManagerLike {
  start(options: { duration: number; format?: string }): void;
  stop(): void;
  onStop(cb: (res: { tempFilePath: string; duration?: number }) => void): void;
  onError(cb: (res: { errMsg?: string }) => void): void;
}

interface UniRecorderHost {
  readonly uni?: {
    readonly getRecorderManager?: () => UniRecorderManagerLike;
  };
}

export function failureForCode(code: RecordingFailureCode): RecordingFailure {
  switch (code) {
    case "INSECURE_CONTEXT":
      return {
        code,
        message: "当前页面不是 HTTPS 安全连接，浏览器无法开启麦克风。请通过 HTTPS 地址打开后再跟读。",
      };
    case "UNSUPPORTED":
      return {
        code,
        message: "当前浏览器不支持网页录音功能，请更换支持的浏览器后重试。",
      };
    case "PERMISSION_DENIED":
      return {
        code,
        message: "没有获得麦克风权限。请在浏览器设置中允许使用麦克风，然后点击重试。",
      };
    case "NO_MICROPHONE":
      return {
        code,
        message: "没有检测到可用麦克风，请检查设备麦克风后再试。",
      };
    case "RECORDING_ERROR":
      return {
        code,
        message: "麦克风暂时无法启动或录音中断，请关闭其他占用麦克风的应用后再试。",
      };
  }
}

export function mapGetUserMediaError(error: unknown): RecordingFailure {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
    return failureForCode("PERMISSION_DENIED");
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError" || name === "OverconstrainedError") {
    return failureForCode("NO_MICROPHONE");
  }
  return failureForCode("RECORDING_ERROR");
}

export function inspectBrowserRecordingCapability(host: BrowserRecordingHost = globalThis as unknown as BrowserRecordingHost): RecordingCapability {
  if (host.isSecureContext === false) {
    return {
      supported: false,
      failure: failureForCode("INSECURE_CONTEXT"),
    };
  }
  const hasGetUserMedia = typeof host.navigator?.mediaDevices?.getUserMedia === "function";
  const hasMediaRecorder = typeof host.MediaRecorder === "function";
  if (!hasGetUserMedia || !hasMediaRecorder) {
    return {
      supported: false,
      failure: failureForCode("UNSUPPORTED"),
    };
  }
  return { supported: true };
}

function pickSupportedMimeType(MediaRecorderCtor: typeof MediaRecorder): string {
  if (typeof MediaRecorderCtor.isTypeSupported !== "function") {
    return "";
  }
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  for (const mime of candidates) {
    if (MediaRecorderCtor.isTypeSupported(mime)) {
      return mime;
    }
  }
  return "";
}

export function createVoiceRecorder(host: BrowserRecordingHost = globalThis as unknown as BrowserRecordingHost): VoiceRecorder {
  if (typeof host.location !== "undefined" || typeof host.isSecureContext !== "undefined") {
    return createBrowserVoiceRecorder(host);
  }
  const uniHost = globalThis as unknown as UniRecorderHost;
  if (uniHost.uni && typeof uniHost.uni.getRecorderManager === "function") {
    return createUniVoiceRecorder(uniHost.uni.getRecorderManager.bind(uniHost.uni));
  }
  return createBrowserVoiceRecorder(host);
}

function createBrowserVoiceRecorder(host: BrowserRecordingHost): VoiceRecorder {
  let stream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let chunks: Blob[] = [];
  let startedAt = 0;
  let tickTimer: ReturnType<typeof setInterval> | null = null;
  let maxTimer: ReturnType<typeof setTimeout> | null = null;
  let cancelled = false;
  let activeCallbacks: RecordingCallbacks | null = null;
  const ownedUrls = new Set<string>();

  function clearTimers(): void {
    if (tickTimer !== null) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
    if (maxTimer !== null) {
      clearTimeout(maxTimer);
      maxTimer = null;
    }
  }

  function releaseStream(): void {
    if (!stream) {
      return;
    }
    for (const track of stream.getTracks()) {
      try {
        track.stop();
      } catch {
        // 忽略音轨停止异常。
      }
    }
    stream = null;
  }

  function releaseRecorder(): void {
    clearTimers();
    const current = recorder;
    recorder = null;
    if (current && current.state !== "inactive") {
      try {
        current.stop();
      } catch {
        // 忽略已停止异常。
      }
    }
    releaseStream();
    chunks = [];
  }

  return {
    checkCapability(): RecordingCapability {
      return inspectBrowserRecordingCapability(host);
    },

    async start(callbacks: RecordingCallbacks): Promise<void> {
      const capability = inspectBrowserRecordingCapability(host);
      if (!capability.supported) {
        callbacks.onError?.(capability.failure ?? failureForCode("UNSUPPORTED"));
        return;
      }

      cancelled = true;
      releaseRecorder();
      cancelled = false;
      activeCallbacks = callbacks;

      const getUserMedia = host.navigator?.mediaDevices?.getUserMedia;
      const MediaRecorderCtor = host.MediaRecorder;
      if (!getUserMedia || !MediaRecorderCtor) {
        callbacks.onError?.(failureForCode("UNSUPPORTED"));
        return;
      }

      let acquired: MediaStream;
      try {
        acquired = await getUserMedia.call(host.navigator!.mediaDevices, { audio: true });
      } catch (error) {
        if (!cancelled) {
          callbacks.onError?.(mapGetUserMediaError(error));
        }
        return;
      }

      if (cancelled) {
        for (const track of acquired.getTracks()) {
          track.stop();
        }
        return;
      }

      stream = acquired;
      chunks = [];
      const mimeType = pickSupportedMimeType(MediaRecorderCtor);
      let mediaRecorder: MediaRecorder;
      try {
        mediaRecorder = mimeType
          ? new MediaRecorderCtor(acquired, { mimeType })
          : new MediaRecorderCtor(acquired);
      } catch {
        releaseStream();
        callbacks.onError?.(failureForCode("RECORDING_ERROR"));
        return;
      }

      recorder = mediaRecorder;
      startedAt = Date.now();

      mediaRecorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          chunks.push(event.data);
        }
      };

      mediaRecorder.onerror = () => {
        clearTimers();
        releaseStream();
        recorder = null;
        if (!cancelled) {
          activeCallbacks?.onError?.(failureForCode("RECORDING_ERROR"));
        }
      };

      mediaRecorder.onstop = () => {
        clearTimers();
        releaseStream();
        recorder = null;
        if (cancelled) {
          chunks = [];
          return;
        }
        const elapsedMs = Math.min(MAX_RECORDING_MS, Math.max(0, Date.now() - startedAt));
        const finalMime = mediaRecorder.mimeType || mimeType || "audio/webm";
        const blob = new Blob(chunks, { type: finalMime });
        chunks = [];
        if (blob.size === 0) {
          activeCallbacks?.onError?.(failureForCode("RECORDING_ERROR"));
          return;
        }
        const url = URL.createObjectURL(blob);
        ownedUrls.add(url);
        activeCallbacks?.onComplete?.({
          url,
          durationMs: elapsedMs,
          mimeType: finalMime,
        });
      };

      try {
        mediaRecorder.start(250);
      } catch {
        releaseRecorder();
        callbacks.onError?.(failureForCode("RECORDING_ERROR"));
        return;
      }

      callbacks.onTick?.(0);
      tickTimer = setInterval(() => {
        const elapsed = Math.min(MAX_RECORDING_MS, Math.max(0, Date.now() - startedAt));
        activeCallbacks?.onTick?.(elapsed);
      }, 100);

      maxTimer = setTimeout(() => {
        if (recorder && recorder.state !== "inactive") {
          recorder.stop();
        }
      }, MAX_RECORDING_MS);
    },

    stop(): void {
      clearTimers();
      if (recorder && recorder.state !== "inactive") {
        try {
          recorder.stop();
        } catch {
          releaseStream();
          activeCallbacks?.onError?.(failureForCode("RECORDING_ERROR"));
        }
      }
    },

    cancel(): void {
      cancelled = true;
      activeCallbacks = null;
      releaseRecorder();
    },

    dispose(): void {
      cancelled = true;
      activeCallbacks = null;
      releaseRecorder();
      if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
        for (const url of ownedUrls) {
          URL.revokeObjectURL(url);
        }
      }
      ownedUrls.clear();
    },
  };
}

function createUniVoiceRecorder(factory: () => UniRecorderManagerLike): VoiceRecorder {
  let manager: UniRecorderManagerLike | null = null;
  let tickTimer: ReturnType<typeof setInterval> | null = null;
  let startedAt = 0;
  let cancelled = false;

  function clearTick(): void {
    if (tickTimer !== null) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
  }

  return {
    checkCapability(): RecordingCapability {
      return { supported: true };
    },
    async start(callbacks: RecordingCallbacks): Promise<void> {
      cancelled = false;
      clearTick();
      manager = factory();
      startedAt = Date.now();
      manager.onStop((res) => {
        clearTick();
        if (cancelled) {
          return;
        }
        const durationMs = Math.min(MAX_RECORDING_MS, res.duration ?? Math.max(0, Date.now() - startedAt));
        callbacks.onComplete?.({
          url: res.tempFilePath,
          durationMs,
          mimeType: "audio/mpeg",
        });
      });
      manager.onError((res) => {
        clearTick();
        if (cancelled) {
          return;
        }
        const msg = (res.errMsg ?? "").toLowerCase();
        if (msg.includes("auth") || msg.includes("deny") || msg.includes("permission")) {
          callbacks.onError?.(failureForCode("PERMISSION_DENIED"));
        } else {
          callbacks.onError?.(failureForCode("RECORDING_ERROR"));
        }
      });
      manager.start({ duration: MAX_RECORDING_MS, format: "mp3" });
      callbacks.onTick?.(0);
      tickTimer = setInterval(() => {
        callbacks.onTick?.(Math.min(MAX_RECORDING_MS, Date.now() - startedAt));
      }, 100);
    },
    stop(): void {
      clearTick();
      manager?.stop();
    },
    cancel(): void {
      cancelled = true;
      clearTick();
      try {
        manager?.stop();
      } catch {
        // 忽略停止异常。
      }
    },
    dispose(): void {
      cancelled = true;
      clearTick();
      try {
        manager?.stop();
      } catch {
        // 忽略停止异常。
      }
      manager = null;
    },
  };
}
