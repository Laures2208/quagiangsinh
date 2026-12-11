// Loud, clear Web Audio API festive synthesizer (with DynamicsCompressor mastering)
// + Custom MP3 / Audio URL & `/music.mp3` public folder auto-detection

export type MusicSourceMode = 'auto' | 'custom-file' | 'custom-url' | 'synth';

export interface MusicConfig {
  mode: MusicSourceMode;
  label: string;
  url: string;
}

const LS_MUSIC_CONFIG_KEY = 'xmas_lucky_draw_music_config_v1';
const MUSIC_CHANNEL_NAME = 'xmas_lucky_draw_music_sync';
const MAX_PERSISTED_DATA_URL_BYTES = 3.5 * 1024 * 1024; // ~3.5MB safe localStorage cap

interface MelodyStep {
  note: number | null; // Lead MIDI note (null = rest)
  harmony: number | null; // Warm third/fifth harmony MIDI note
  bass: number | null; // Bass MIDI note
  beats: number;
  shimmer?: boolean;
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Upbeat, rich Jingle Bells chorus arrangement
const HOLIDAY_MELODY: MelodyStep[] = [
  // "Jingle bells, jingle bells, jingle all the way"
  { note: 76, harmony: 72, bass: 48, beats: 1, shimmer: true }, // E5 + C5
  { note: 76, harmony: 72, bass: null, beats: 1 },
  { note: 76, harmony: 72, bass: 55, beats: 2, shimmer: true },
  { note: 76, harmony: 72, bass: 48, beats: 1, shimmer: true },
  { note: 76, harmony: 72, bass: null, beats: 1 },
  { note: 76, harmony: 72, bass: 55, beats: 2, shimmer: true },
  { note: 76, harmony: 72, bass: 48, beats: 1, shimmer: true },
  { note: 79, harmony: 76, bass: null, beats: 1 }, // G5 + E5
  { note: 72, harmony: 67, bass: 52, beats: 1.5, shimmer: true }, // C5 + G4
  { note: 74, harmony: 69, bass: null, beats: 0.5 }, // D5 + A4
  { note: 76, harmony: 72, bass: 48, beats: 4, shimmer: true }, // E5 + C5

  // "Oh what fun it is to ride in a one-horse open sleigh"
  { note: 77, harmony: 72, bass: 53, beats: 1, shimmer: true }, // F5 + C5
  { note: 77, harmony: 72, bass: null, beats: 1 },
  { note: 77, harmony: 72, bass: 53, beats: 1.5 },
  { note: 77, harmony: 72, bass: null, beats: 0.5 },
  { note: 77, harmony: 72, bass: 48, beats: 1, shimmer: true },
  { note: 76, harmony: 72, bass: null, beats: 1 },
  { note: 76, harmony: 72, bass: 48, beats: 1 },
  { note: 76, harmony: 72, bass: null, beats: 0.5 },
  { note: 76, harmony: 72, bass: null, beats: 0.5 },
  { note: 74, harmony: 69, bass: 55, beats: 1, shimmer: true },
  { note: 74, harmony: 69, bass: null, beats: 1 },
  { note: 76, harmony: 71, bass: 50, beats: 1 },
  { note: 74, harmony: 69, bass: null, beats: 1 },
  { note: 79, harmony: 74, bass: 55, beats: 4, shimmer: true },

  // Second half Jingle Bells ending
  { note: 76, harmony: 72, bass: 48, beats: 1, shimmer: true },
  { note: 76, harmony: 72, bass: null, beats: 1 },
  { note: 76, harmony: 72, bass: 55, beats: 2, shimmer: true },
  { note: 76, harmony: 72, bass: 48, beats: 1, shimmer: true },
  { note: 76, harmony: 72, bass: null, beats: 1 },
  { note: 76, harmony: 72, bass: 55, beats: 2, shimmer: true },
  { note: 76, harmony: 72, bass: 48, beats: 1, shimmer: true },
  { note: 79, harmony: 76, bass: null, beats: 1 },
  { note: 72, harmony: 67, bass: 52, beats: 1.5, shimmer: true },
  { note: 74, harmony: 69, bass: null, beats: 0.5 },
  { note: 76, harmony: 72, bass: 48, beats: 4, shimmer: true },

  { note: 77, harmony: 72, bass: 53, beats: 1, shimmer: true },
  { note: 77, harmony: 72, bass: null, beats: 1 },
  { note: 77, harmony: 72, bass: 53, beats: 1.5 },
  { note: 77, harmony: 72, bass: null, beats: 0.5 },
  { note: 77, harmony: 72, bass: 48, beats: 1, shimmer: true },
  { note: 76, harmony: 72, bass: null, beats: 1 },
  { note: 76, harmony: 72, bass: 48, beats: 1 },
  { note: 76, harmony: 72, bass: null, beats: 0.5 },
  { note: 76, harmony: 72, bass: null, beats: 0.5 },
  { note: 79, harmony: 74, bass: 55, beats: 1, shimmer: true },
  { note: 79, harmony: 74, bass: null, beats: 1 },
  { note: 77, harmony: 72, bass: 53, beats: 1 },
  { note: 74, harmony: 71, bass: 55, beats: 1 },
  { note: 72, harmony: 67, bass: 48, beats: 4, shimmer: true },
];

const DEFAULT_CONFIG: MusicConfig = {
  mode: 'auto',
  label: 'Mặc định (/music.mp3 hoặc Nhạc Giáng Sinh)',
  url: '',
};

export function validateAudioUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return 'Vui lòng nhập đường dẫn tệp âm thanh.';
  if (trimmed.startsWith('/')) return null;
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'blob:' ||
      parsed.protocol === 'data:'
    ) {
      return null;
    }
    return 'Đường dẫn phải bắt đầu bằng https://, http:// hoặc /...';
  } catch {
    return 'Đường dẫn âm thanh không hợp lệ.';
  }
}

class FestiveAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private muted = false;
  private volume = 0.92; // Boosted default 92% for clear, loud phone & laptop playback

  private musicPlaying = false;
  private activeSourceType: 'none' | 'audio' | 'synth' = 'none';
  private schedulerId: number | null = null;
  private nextNoteTime = 0;
  private stepIndex = 0;

  private audioEl: HTMLAudioElement | null = null;
  private sessionBlobUrl: string | null = null;
  private publicTrackAvailable: boolean | null = null;
  private publicProbePromise: Promise<boolean> | null = null;

  private config: MusicConfig = { ...DEFAULT_CONFIG };
  private configListeners = new Set<(cfg: MusicConfig) => void>();
  private channel: BroadcastChannel | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      this.config = this.readSavedConfig();
      if (typeof BroadcastChannel !== 'undefined') {
        try {
          this.channel = new BroadcastChannel(MUSIC_CHANNEL_NAME);
          this.channel.onmessage = (e) => {
            if (e?.data?.type === 'music_config_updated') {
              this.config = this.readSavedConfig();
              this.notifyConfigListeners();
              if (this.musicPlaying) {
                void this.restartActiveMusic();
              }
            }
          };
        } catch {
          this.channel = null;
        }
      }
      window.addEventListener('storage', (e) => {
        if (e.key === LS_MUSIC_CONFIG_KEY) {
          this.config = this.readSavedConfig();
          this.notifyConfigListeners();
          if (this.musicPlaying) {
            void this.restartActiveMusic();
          }
        }
      });
    }
  }

  private readSavedConfig(): MusicConfig {
    if (typeof window === 'undefined') return { ...DEFAULT_CONFIG };
    try {
      const raw = window.localStorage.getItem(LS_MUSIC_CONFIG_KEY);
      if (!raw) return { ...DEFAULT_CONFIG };
      const parsed = JSON.parse(raw) as Partial<MusicConfig>;
      if (!parsed.mode) return { ...DEFAULT_CONFIG };
      // Transient blob: URLs cannot survive full page reloads
      if (parsed.mode === 'custom-file' && parsed.url?.startsWith('blob:') && !this.sessionBlobUrl) {
        return { ...DEFAULT_CONFIG };
      }
      return {
        mode: parsed.mode,
        label: parsed.label || DEFAULT_CONFIG.label,
        url: parsed.url || '',
      };
    } catch {
      return { ...DEFAULT_CONFIG };
    }
  }

  private saveConfig(next: MusicConfig, persistToStorage = true): void {
    this.config = next;
    if (typeof window !== 'undefined' && persistToStorage) {
      try {
        window.localStorage.setItem(LS_MUSIC_CONFIG_KEY, JSON.stringify(next));
        this.channel?.postMessage({ type: 'music_config_updated' });
      } catch {
        // Fallback silently if storage quota is full
      }
    }
    this.notifyConfigListeners();
  }

  private notifyConfigListeners(): void {
    this.configListeners.forEach((cb) => cb(this.config));
  }

  public subscribeMusicConfig(cb: (cfg: MusicConfig) => void): () => void {
    this.configListeners.add(cb);
    cb(this.config);
    return () => {
      this.configListeners.delete(cb);
    };
  }

  public getMusicConfig(): MusicConfig {
    return this.config;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getVolume(): number {
    return this.volume;
  }

  public isMusicPlaying(): boolean {
    return this.musicPlaying;
  }

  public hasPublicMusicTrack(): boolean | null {
    return this.publicTrackAvailable;
  }

  public setMuted(next: boolean): void {
    this.muted = next;
    this.syncOutputLevels();
  }

  public setVolume(next: number): void {
    this.volume = Math.max(0, Math.min(1, next));
    if (this.volume > 0 && this.muted) {
      this.muted = false;
    }
    this.syncOutputLevels();
  }

  private syncOutputLevels(): void {
    if (this.ctx && this.masterGain) {
      const synthGain = this.muted ? 0 : this.volume * 1.45;
      this.masterGain.gain.setTargetAtTime(synthGain, this.ctx.currentTime, 0.03);
    }
    if (this.audioEl) {
      this.audioEl.volume = this.muted ? 0 : Math.min(1, this.volume);
      this.audioEl.muted = this.muted;
    }
  }

  private ensureContext(allowWhenMuted = false): AudioContext | null {
    if ((!allowWhenMuted && this.muted) || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.compressor = this.ctx.createDynamicsCompressor();
        // Mastering compressor/limiter prevents clipping while keeping music loud & punchy
        this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
        this.compressor.knee.setValueAtTime(12, this.ctx.currentTime);
        this.compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
        this.compressor.attack.setValueAtTime(0.004, this.ctx.currentTime);
        this.compressor.release.setValueAtTime(0.18, this.ctx.currentTime);

        this.masterGain.gain.value = this.muted ? 0 : this.volume * 1.45;
        this.masterGain.connect(this.compressor);
        this.compressor.connect(this.ctx.destination);
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public async probePublicMusicTrack(): Promise<boolean> {
    if (this.publicTrackAvailable !== null) return this.publicTrackAvailable;
    if (this.publicProbePromise) return this.publicProbePromise;

    this.publicProbePromise = (async () => {
      if (typeof window === 'undefined') return false;
      try {
        const res = await fetch('/music.mp3', { method: 'HEAD', cache: 'no-store' });
        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        const isAudio =
          res.ok &&
          (contentType.startsWith('audio/') ||
            contentType.includes('mpeg') ||
            contentType.includes('ogg') ||
            contentType.includes('octet-stream'));
        this.publicTrackAvailable = isAudio;
        return isAudio;
      } catch {
        this.publicTrackAvailable = false;
        return false;
      }
    })();

    return this.publicProbePromise;
  }

  private playToneAt(
    freq: number,
    startTime: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainLevel = 0.18
  ): void {
    const ctx = this.ctx;
    const dest = this.masterGain;
    if (!ctx || !dest) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(gainLevel, startTime + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(dest);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.03);
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainLevel = 0.18,
    delay = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playToneAt(freq, ctx.currentTime + delay, duration, type, gainLevel);
  }

  private startSynthScheduler(): void {
    const ctx = this.ensureContext(true);
    if (!ctx) return;

    this.stopSynthScheduler();
    this.activeSourceType = 'synth';
    this.nextNoteTime = ctx.currentTime + 0.06;
    this.stepIndex = 0;

    const beatSeconds = 60 / 152;

    const scheduleAhead = () => {
      if (!this.musicPlaying || this.activeSourceType !== 'synth' || !this.ctx) return;

      while (this.nextNoteTime < this.ctx.currentTime + 0.28) {
        const step = HOLIDAY_MELODY[this.stepIndex];
        const durationSec = step.beats * beatSeconds;

        if (!this.muted) {
          if (step.note !== null) {
            const leadFreq = midiToFreq(step.note);
            this.playToneAt(
              leadFreq,
              this.nextNoteTime,
              Math.min(durationSec * 0.94, 0.58),
              'triangle',
              0.22
            );
            this.playToneAt(
              leadFreq * 2,
              this.nextNoteTime,
              Math.min(durationSec * 0.45, 0.24),
              'sine',
              0.075
            );
          }

          if (step.harmony !== null) {
            const harmFreq = midiToFreq(step.harmony);
            this.playToneAt(
              harmFreq,
              this.nextNoteTime,
              Math.min(durationSec * 0.88, 0.5),
              'sine',
              0.11
            );
          }

          if (step.bass !== null) {
            const bassFreq = midiToFreq(step.bass);
            this.playToneAt(
              bassFreq,
              this.nextNoteTime,
              Math.min(durationSec * 1.15, 0.65),
              'sine',
              0.16
            );
          }

          if (step.shimmer) {
            this.playToneAt(2637, this.nextNoteTime, 0.065, 'sine', 0.045);
            this.playToneAt(3136, this.nextNoteTime + 0.02, 0.055, 'sine', 0.036);
          }
        }

        this.nextNoteTime += durationSec;
        this.stepIndex = (this.stepIndex + 1) % HOLIDAY_MELODY.length;
      }
    };

    scheduleAhead();
    this.schedulerId = window.setInterval(scheduleAhead, 90);
  }

  private stopSynthScheduler(): void {
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
  }

  private stopAudioElement(): void {
    if (this.audioEl) {
      try {
        this.audioEl.pause();
        this.audioEl.removeAttribute('src');
        this.audioEl.load();
      } catch {
        // Ignore cleanup errors
      }
      this.audioEl = null;
    }
  }

  private async playAudioUrl(url: string): Promise<boolean> {
    if (typeof window === 'undefined' || !url) return false;
    this.stopSynthScheduler();
    this.stopAudioElement();

    const audio = new Audio(url);
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = this.muted ? 0 : Math.min(1, this.volume);
    audio.muted = this.muted;
    this.audioEl = audio;
    this.activeSourceType = 'audio';

    return new Promise<boolean>((resolve) => {
      let settled = false;

      const handleError = () => {
        if (settled) return;
        settled = true;
        if (this.audioEl === audio) {
          this.stopAudioElement();
        }
        resolve(false);
      };

      audio.addEventListener('error', handleError, { once: true });

      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            if (!settled) {
              settled = true;
              resolve(true);
            }
          })
          .catch(() => {
            handleError();
          });
      } else {
        settled = true;
        resolve(true);
      }
    });
  }

  private async startConfiguredPlayback(): Promise<void> {
    if (!this.musicPlaying) return;

    const cfg = this.config;
    if ((cfg.mode === 'custom-file' || cfg.mode === 'custom-url') && cfg.url) {
      const ok = await this.playAudioUrl(cfg.url);
      if (ok && this.musicPlaying) return;
    }

    if (cfg.mode === 'auto') {
      const hasPublic = await this.probePublicMusicTrack();
      if (hasPublic && this.musicPlaying) {
        const ok = await this.playAudioUrl('/music.mp3');
        if (ok && this.musicPlaying) return;
      }
    }

    if (this.musicPlaying) {
      this.startSynthScheduler();
    }
  }

  private async restartActiveMusic(): Promise<void> {
    this.stopSynthScheduler();
    this.stopAudioElement();
    await this.startConfiguredPlayback();
  }

  public startHolidayMusic(): void {
    this.ensureContext(true);
    if (this.musicPlaying) return;
    this.musicPlaying = true;
    void this.startConfiguredPlayback();
  }

  public stopHolidayMusic(): void {
    this.musicPlaying = false;
    this.activeSourceType = 'none';
    this.stopSynthScheduler();
    this.stopAudioElement();
  }

  public async setCustomMusicFile(file: File): Promise<MusicConfig> {
    if (this.sessionBlobUrl) {
      URL.revokeObjectURL(this.sessionBlobUrl);
      this.sessionBlobUrl = null;
    }

    let url: string;
    let shouldPersist = true;

    if (file.size <= MAX_PERSISTED_DATA_URL_BYTES) {
      url = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Không thể đọc tệp âm thanh.'));
        reader.readAsDataURL(file);
      });
    } else {
      url = URL.createObjectURL(file);
      this.sessionBlobUrl = url;
      shouldPersist = false;
    }

    const next: MusicConfig = {
      mode: 'custom-file',
      label: file.name || 'Tệp nhạc tùy chọn',
      url,
    };

    this.saveConfig(next, shouldPersist);
    if (this.musicPlaying) {
      await this.restartActiveMusic();
    }
    return next;
  }

  public async setCustomMusicUrl(rawUrl: string, label?: string): Promise<MusicConfig> {
    const cleanUrl = rawUrl.trim();
    const next: MusicConfig = {
      mode: 'custom-url',
      label: label?.trim() || cleanUrl.split('/').pop() || 'Nhạc từ đường dẫn URL',
      url: cleanUrl,
    };
    this.saveConfig(next, true);
    if (this.musicPlaying) {
      await this.restartActiveMusic();
    }
    return next;
  }

  public async resetMusicToDefault(): Promise<MusicConfig> {
    if (this.sessionBlobUrl) {
      URL.revokeObjectURL(this.sessionBlobUrl);
      this.sessionBlobUrl = null;
    }
    const next: MusicConfig = { ...DEFAULT_CONFIG };
    this.saveConfig(next, true);
    if (this.musicPlaying) {
      await this.restartActiveMusic();
    }
    return next;
  }

  public async setMusicToSynth(): Promise<MusicConfig> {
    const next: MusicConfig = {
      mode: 'synth',
      label: 'Giai điệu Giáng Sinh tổng hợp',
      url: '',
    };
    this.saveConfig(next, true);
    if (this.musicPlaying) {
      await this.restartActiveMusic();
    }
    return next;
  }

  public playHoverChime(): void {
    this.playTone(1318.5, 0.14, 'triangle', 0.085, 0);
    this.playTone(1760, 0.16, 'sine', 0.06, 0.04);
  }

  public playBoxSelectSound(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      this.playTone(freq, 0.22, 'triangle', 0.16, idx * 0.075);
    });
  }

  public playGiftRevealFanfare(): void {
    const chord = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
    chord.forEach((freq, idx) => {
      this.playTone(freq, 0.52, 'triangle', 0.19, idx * 0.07);
    });
  }

  public playButtonTap(): void {
    this.playTone(880, 0.09, 'sine', 0.11, 0);
  }
}

export const festiveAudio = new FestiveAudioEngine();
