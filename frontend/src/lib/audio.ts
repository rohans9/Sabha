/** One reused audio element, unlocked inside a user gesture, so browsers allow playback later. */

function silentWavUrl(): string {
  const rate = 8000;
  const samples = 400; // 50 ms
  const buffer = new ArrayBuffer(44 + samples * 2);
  const view = new DataView(buffer);
  const write = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  write(0, 'RIFF');
  view.setUint32(4, 36 + samples * 2, true);
  write(8, 'WAVE');
  write(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, 'data');
  view.setUint32(40, samples * 2, true);
  return URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }));
}

class Player {
  private el: HTMLAudioElement | null = null;
  private key: string | null = null;
  private unlocked = false;
  private listeners = new Set<(key: string | null) => void>();

  private element(): HTMLAudioElement {
    if (!this.el) this.el = new Audio();
    return this.el;
  }

  /** Must be called from inside a tap/click handler. */
  unlock(): void {
    if (this.unlocked) return;
    try {
      const el = this.element();
      el.src = silentWavUrl();
      el.volume = 0.01;
      void el.play().then(
        () => {
          this.unlocked = true;
        },
        () => {},
      );
    } catch {
      /* audio unsupported */
    }
  }

  get current(): string | null {
    return this.key;
  }

  /** Normalized playback progress [0..1] for the currently playing clip, or null if idle/unknown. */
  progress(key: string): number | null {
    if (!this.el || this.key !== key) return null;
    const dur = this.el.duration;
    if (!Number.isFinite(dur) || dur <= 0) return 0;
    return Math.max(0, Math.min(1, this.el.currentTime / dur));
  }

  onStopped(listener: (key: string | null) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Play `url` under `key`; `onEnded` fires only when it finishes naturally. */
  play(key: string, url: string, onEnded?: () => void): void {
    const el = this.element();
    this.key = key;
    el.onended = () => {
      if (this.key !== key) return;
      this.key = null;
      this.emit();
      onEnded?.();
    };
    el.onerror = () => {
      if (this.key !== key) return;
      this.key = null;
      this.emit();
    };
    el.src = url;
    el.volume = 1;
    el.currentTime = 0;
    void el.play().catch(() => {
      if (this.key !== key) return;
      this.key = null;
      this.emit();
    });
    this.emit();
  }

  stop(): void {
    if (!this.el || !this.key) return;
    this.key = null;
    this.el.onended = null;
    this.el.onerror = null;
    this.el.pause();
    this.emit();
  }

  private emit(): void {
    this.listeners.forEach((fn) => fn(this.key));
  }
}

export const player = new Player();
