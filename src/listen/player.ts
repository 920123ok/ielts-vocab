const HOST = 'https://www.youtube-nocookie.com';
export const embedUrl = (id: string) => `${HOST}/embed/${id}?${new URLSearchParams({ enablejsapi: '1', playsinline: '1', rel: '0', cc_load_policy: '0', origin: location.origin })}`;

interface Info {
  currentTime?: number;
  playerState?: number;
  videoData?: { title?: string };
}
export interface PlayerEvents {
  onTime: (time: number) => void;
  onPlaying: (playing: boolean) => void;
  onTitle: (title: string) => void;
  onError: (code: number) => void;
}

/** 用官方嵌入播放器的訊息控制影片，不載入 YouTube 的程式。 */
export class Player {
  readonly #frame: HTMLIFrameElement;
  readonly #events: PlayerEvents;
  /** 播到 to 就暫停，loop 則回到 from。 */
  #range: { from: number; to: number; loop: boolean } | null = null;
  /** 跳秒數後，舊位置的回報還會來一兩次。 */
  #ignoreUntil = 0;

  constructor(frame: HTMLIFrameElement, events: PlayerEvents) {
    this.#frame = frame;
    this.#events = events;
    window.addEventListener('message', this.#receive);
    frame.addEventListener('load', this.#listen);
  }
  destroy(): void {
    window.removeEventListener('message', this.#receive);
    this.#frame.removeEventListener('load', this.#listen);
  }

  play(from: number, to: number | null = null, loop = false): void {
    this.#range = to === null ? null : { from, to, loop };
    this.#seek(from);
    this.#send('playVideo');
  }
  pause(): void {
    this.#send('pauseVideo');
  }
  resume(): void {
    this.#range = null;
    this.#send('playVideo');
  }
  rate(rate: number): void {
    this.#send('setPlaybackRate', rate);
  }

  #seek(to: number): void {
    this.#ignoreUntil = Date.now() + 400;
    this.#send('seekTo', to, true);
  }
  #post(message: object): void {
    this.#frame.contentWindow?.postMessage(JSON.stringify({ ...message, id: 1, channel: 'widget' }), HOST);
  }
  #send(func: string, ...args: unknown[]): void {
    this.#post({ event: 'command', func, args });
  }
  #listen = () => this.#post({ event: 'listening' });
  #receive = ({ origin, source, data }: MessageEvent) => {
    if (origin !== HOST || source !== this.#frame.contentWindow || typeof data !== 'string') return;
    let message: { event?: string; info?: unknown };
    try {
      message = JSON.parse(data) as typeof message;
    } catch {
      return;
    }
    if (message.event === 'onError') return this.#events.onError(Number(message.info));
    if (message.event !== 'infoDelivery' && message.event !== 'initialDelivery') return;
    const info = (message.info ?? {}) as Info;
    if (info.videoData?.title) this.#events.onTitle(info.videoData.title);
    if (info.playerState !== undefined) this.#events.onPlaying(info.playerState === 1 || info.playerState === 3);
    if (info.currentTime === undefined || Date.now() < this.#ignoreUntil) return;
    this.#events.onTime(info.currentTime);
    const range = this.#range;
    if (!range || info.currentTime < range.to) return;
    if (range.loop) this.#seek(range.from);
    else {
      this.#range = null;
      this.pause();
    }
  };
}
