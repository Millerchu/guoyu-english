export type AudioPlayCallbacks = {
  readonly onPlay?: () => void;
  readonly onEnded?: () => void;
  readonly onError?: (message: string) => void;
};

export interface AudioPlayer {
  play(url: string, callbacks?: AudioPlayCallbacks): Promise<void>;
  stop(): void;
  dispose(): void;
}

interface UniInnerAudioContextLike {
  src: string;
  autoplay: boolean;
  playbackRate?: number;
  play(): void;
  stop(): void;
  destroy(): void;
  onPlay(cb: () => void): void;
  onEnded(cb: () => void): void;
  onError(cb: () => void): void;
}

interface UniAudioHost {
  readonly uni?: {
    readonly createInnerAudioContext?: () => UniInnerAudioContextLike;
  };
}

/**
 * 音频播放适配层：
 * - 严格按用户点按触发，不自动播放。
 * - S05 音频本身已是 0.80 语速并含词间停顿，此处保持 playbackRate = 1.0。
 * - 离页或切换条目时立刻停止并释放资源。
 */
export function createAudioPlayer(): AudioPlayer {
  if (typeof globalThis.Audio === "function") {
    return createHtmlAudioPlayer();
  }
  const uniHost = globalThis as unknown as UniAudioHost;
  if (uniHost.uni && typeof uniHost.uni.createInnerAudioContext === "function") {
    return createUniAudioPlayer(uniHost.uni.createInnerAudioContext.bind(uniHost.uni));
  }
  return createUnavailableAudioPlayer();
}

function createHtmlAudioPlayer(): AudioPlayer {
  let audio: HTMLAudioElement | null = null;
  let playToken = 0;

  function cleanupAudio(): void {
    if (!audio) {
      return;
    }
    const target = audio;
    audio = null;
    target.onplay = null;
    target.onended = null;
    target.onerror = null;
    try {
      target.pause();
      target.currentTime = 0;
      target.removeAttribute("src");
      target.load();
    } catch {
      // 忽略已卸载节点的清理异常。
    }
  }

  return {
    async play(url: string, callbacks: AudioPlayCallbacks = {}): Promise<void> {
      playToken += 1;
      const token = playToken;
      cleanupAudio();

      const element = new globalThis.Audio();
      element.preload = "auto";
      element.playbackRate = 1.0;
      element.src = url;
      audio = element;

      element.onplay = () => {
        if (token === playToken) {
          callbacks.onPlay?.();
        }
      };
      element.onended = () => {
        if (token === playToken) {
          callbacks.onEnded?.();
        }
      };
      element.onerror = () => {
        if (token === playToken) {
          callbacks.onError?.("音频播放失败，请再点一次试试");
        }
      };

      try {
        await element.play();
      } catch {
        if (token === playToken) {
          cleanupAudio();
          callbacks.onError?.("暂时无法播放音频，请再点一次试试");
        }
      }
    },
    stop(): void {
      playToken += 1;
      cleanupAudio();
    },
    dispose(): void {
      playToken += 1;
      cleanupAudio();
    },
  };
}

function createUniAudioPlayer(factory: () => UniInnerAudioContextLike): AudioPlayer {
  let ctx: UniInnerAudioContextLike | null = null;
  let playToken = 0;

  function cleanup(): void {
    if (!ctx) {
      return;
    }
    const target = ctx;
    ctx = null;
    try {
      target.stop();
      target.destroy();
    } catch {
      // 忽略销毁异常。
    }
  }

  return {
    async play(url: string, callbacks: AudioPlayCallbacks = {}): Promise<void> {
      playToken += 1;
      const token = playToken;
      cleanup();

      const nextCtx = factory();
      nextCtx.autoplay = false;
      if (typeof nextCtx.playbackRate === "number") {
        nextCtx.playbackRate = 1.0;
      }
      nextCtx.src = url;
      nextCtx.onPlay(() => {
        if (token === playToken) {
          callbacks.onPlay?.();
        }
      });
      nextCtx.onEnded(() => {
        if (token === playToken) {
          callbacks.onEnded?.();
        }
      });
      nextCtx.onError(() => {
        if (token === playToken) {
          callbacks.onError?.("音频播放失败，请再点一次试试");
        }
      });
      ctx = nextCtx;
      nextCtx.play();
    },
    stop(): void {
      playToken += 1;
      cleanup();
    },
    dispose(): void {
      playToken += 1;
      cleanup();
    },
  };
}

function createUnavailableAudioPlayer(): AudioPlayer {
  return {
    async play(_url: string, callbacks: AudioPlayCallbacks = {}): Promise<void> {
      callbacks.onError?.("当前环境不支持音频播放");
    },
    stop(): void {
      // no-op
    },
    dispose(): void {
      // no-op
    },
  };
}
