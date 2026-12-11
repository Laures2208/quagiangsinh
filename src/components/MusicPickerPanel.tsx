import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Link2,
  Music,
  RotateCcw,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { festiveAudio, validateAudioUrl, type MusicConfig } from '../utils/sound';

interface MusicPickerPanelProps {
  volume?: number;
  isMuted?: boolean;
  onVolumeChange?: (volume: number) => void;
  onToggleMute?: () => void;
  onTrackApplied?: () => void;
}

export const MusicPickerPanel: React.FC<MusicPickerPanelProps> = ({
  volume,
  isMuted,
  onVolumeChange,
  onToggleMute,
  onTrackApplied,
}) => {
  const [config, setConfig] = useState<MusicConfig>(() => festiveAudio.getMusicConfig());
  const [publicAvailable, setPublicAvailable] = useState<boolean | null>(() =>
    festiveAudio.hasPublicMusicTrack()
  );
  const [urlInput, setUrlInput] = useState<string>(() =>
    config.mode === 'custom-url' ? config.url : ''
  );
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const unsub = festiveAudio.subscribeMusicConfig((next) => {
      setConfig(next);
      if (next.mode === 'custom-url') {
        setUrlInput(next.url);
      }
    });
    festiveAudio.probePublicMusicTrack().then((found) => {
      setPublicAvailable(found);
    });
    return unsub;
  }, []);

  const currentVolume = volume ?? festiveAudio.getVolume();
  const currentMuted = isMuted ?? festiveAudio.isMuted();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setLoadingFile(true);

    try {
      const updated = await festiveAudio.setCustomMusicFile(file);
      festiveAudio.startHolidayMusic();
      setStatusMsg(
        file.size > 3.5 * 1024 * 1024
          ? `Đã phát "${updated.label}" cho phiên hiện tại.`
          : `Đã lưu và phát "${updated.label}".`
      );
      onTrackApplied?.();
    } catch {
      setErrorMsg('Không thể đọc tệp âm thanh này. Vui lòng thử định dạng MP3, WAV, OGG hoặc M4A.');
    } finally {
      setLoadingFile(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleApplyUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validateAudioUrl(urlInput);
    if (validationError) {
      setErrorMsg(validationError);
      setStatusMsg(null);
      return;
    }

    setErrorMsg(null);
    festiveAudio.playButtonTap();
    await festiveAudio.setCustomMusicUrl(urlInput);
    festiveAudio.startHolidayMusic();
    setStatusMsg('Đã áp dụng đường dẫn nhạc nền mới.');
    onTrackApplied?.();
  };

  const handleResetDefault = async () => {
    setErrorMsg(null);
    festiveAudio.playButtonTap();
    await festiveAudio.resetMusicToDefault();
    setUrlInput('');
    setStatusMsg(
      publicAvailable
        ? 'Đã chuyển về tệp /music.mp3 mặc định.'
        : 'Đã chuyển về giai điệu Giáng Sinh mặc định.'
    );
    onTrackApplied?.();
  };

  return (
    <div className="space-y-5 text-left">
      {/* Current Track Banner */}
      <div className="rounded-2xl border border-amber-300/35 bg-[#0A203A] p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-amber-200/85">Nhạc nền đang chọn</p>
            <p className="mt-1 truncate text-sm font-semibold text-white">
              {config.label}
            </p>
            <p className="mt-1 text-xs text-sky-100/75">
              {publicAvailable
                ? 'Đã phát hiện tệp /music.mp3 trong thư mục public/.'
                : 'Hỗ trợ tự động phát /music.mp3 trong public/ hoặc giai điệu Giáng Sinh khuếch đại rõ nét.'}
            </p>
          </div>
          <Music className="h-5 w-5 shrink-0 text-amber-300" aria-hidden="true" />
        </div>

        {/* Optional Volume Bar inside Picker */}
        <div className="mt-3 flex items-center gap-3 border-t border-white/10 pt-3">
          <button
            type="button"
            onClick={() => {
              if (onToggleMute) {
                onToggleMute();
              } else {
                festiveAudio.setMuted(!currentMuted);
              }
              festiveAudio.playButtonTap();
            }}
            aria-label={currentMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/10 text-amber-200 transition-colors hover:bg-white/20"
          >
            {currentMuted || currentVolume === 0 ? (
              <VolumeX className="h-4 w-4 text-rose-300" />
            ) : (
              <Volume2 className="h-4 w-4 text-amber-300" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={100}
            value={currentMuted ? 0 : Math.round(currentVolume * 100)}
            onChange={(e) => {
              const next = Number(e.target.value) / 100;
              if (onVolumeChange) {
                onVolumeChange(next);
              } else {
                festiveAudio.setVolume(next);
              }
            }}
            aria-label="Điều chỉnh âm lượng nhạc nền"
            className="h-1.5 flex-1 cursor-pointer accent-amber-400"
          />
          <span className="w-10 text-right font-mono text-xs font-semibold text-amber-200 tabular-nums">
            {currentMuted ? '0%' : `${Math.round(currentVolume * 100)}%`}
          </span>
        </div>
      </div>

      {/* Upload Local Audio File */}
      <div className="space-y-2">
        <p className="text-xs font-semibold text-sky-100/90">
          1. Tải lên tệp nhạc từ thiết bị (.mp3, .wav, .ogg, .m4a)
        </p>
        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-amber-300/45 bg-[#0B2340] px-4 py-3 text-sm font-medium text-amber-100 transition-colors hover:border-amber-300 hover:bg-[#113056]">
          <Upload className="h-4 w-4 text-amber-300" />
          <span>{loadingFile ? 'Đang tải tệp nhạc...' : 'Chọn tệp âm thanh từ máy'}</span>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.ogg,.m4a"
            onChange={handleFileChange}
            className="sr-only"
          />
        </label>
      </div>

      {/* Paste Direct Audio URL */}
      <form onSubmit={handleApplyUrl} className="space-y-2">
        <label
          htmlFor="custom-audio-url-input"
          className="block text-xs font-semibold text-sky-100/90"
        >
          2. Hoặc dán đường dẫn tệp nhạc trực tiếp (URL)
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Link2 className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-sky-200/60" />
            <input
              id="custom-audio-url-input"
              type="text"
              value={urlInput}
              onChange={(e) => {
                setUrlInput(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="https://example.com/music.mp3 hoặc /music.mp3"
              className="h-10 w-full rounded-xl border border-white/25 bg-[#0B2340] pr-3 pl-9 text-sm text-white placeholder:text-sky-100/45 focus:border-amber-300 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="flex h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 px-4 text-xs font-semibold text-slate-950 whitespace-nowrap shadow-md transition-all hover:brightness-110"
          >
            <Check className="h-4 w-4" />
            <span>Áp dụng URL</span>
          </button>
        </div>
      </form>

      {errorMsg && (
        <p role="alert" className="text-xs font-medium text-rose-300">
          {errorMsg}
        </p>
      )}
      {statusMsg && (
        <p role="status" className="text-xs font-medium text-emerald-300">
          {statusMsg}
        </p>
      )}

      {/* Restore Default */}
      <div className="flex items-center justify-between gap-3 border-t border-white/15 pt-3">
        <button
          type="button"
          onClick={handleResetDefault}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-medium text-sky-100 transition-colors hover:bg-white/20"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Khôi phục nhạc mặc định</span>
        </button>
      </div>
    </div>
  );
};
