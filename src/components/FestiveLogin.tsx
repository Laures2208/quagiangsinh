import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, KeyRound, Volume2, VolumeX } from 'lucide-react';
import { GiftBox3D } from './GiftBox3D';
import { validatePlayerName } from '../utils/drawLogic';
import { festiveAudio } from '../utils/sound';

interface FestiveLoginProps {
  prizeCount: number;
  isMuted: boolean;
  onToggleMute: () => void;
  onPlayerStart: (name: string) => Promise<void>;
  onOpenAdmin: () => void;
}

export const FestiveLogin: React.FC<FestiveLoginProps> = ({
  prizeCount,
  isMuted,
  onToggleMute,
  onPlayerStart,
  onOpenAdmin,
}) => {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    festiveAudio.playButtonTap();

    const validationError = validatePlayerName(name);
    if (validationError) {
      setError(validationError);
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onPlayerStart(name);
    } catch {
      setError('Không thể kết nối phiên bốc thăm. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative z-10 flex min-h-screen flex-col justify-between px-4 pt-12 pb-6 sm:px-8">
      {/* Minimal Top Bar */}
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4">
        <span className="font-display text-lg font-semibold tracking-tight text-amber-200 whitespace-nowrap shrink-0 sm:text-xl">
          Giáng Sinh An Lành
        </span>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              onToggleMute();
              festiveAudio.playButtonTap();
            }}
            aria-label={isMuted ? 'Bật âm thanh hiệu ứng' : 'Tắt âm thanh hiệu ứng'}
            className="flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-medium text-emerald-50 backdrop-blur-md whitespace-nowrap shrink-0 transition-colors hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            {isMuted ? <VolumeX className="h-4 w-4 text-rose-300" /> : <Volume2 className="h-4 w-4 text-amber-300" />}
            <span className="hidden sm:inline">{isMuted ? 'Đang tắt âm' : 'Âm thanh'}</span>
          </button>
        </div>
      </header>

      {/* Centerpiece 3D Frosted Glass Card */}
      <main className="mx-auto my-auto flex w-full max-w-4xl items-center justify-center py-8">
        <motion.div
          initial={{ opacity: 0, y: 24, rotateX: 8 }}
          animate={{ opacity: 1, y: 0, rotateX: 0 }}
          transition={{ type: 'spring', stiffness: 220, damping: 22 }}
          className="perspective-1000 relative w-full overflow-hidden rounded-3xl border border-white/30 bg-white/15 p-6 shadow-2xl backdrop-blur-lg sm:p-10"
          style={{
            boxShadow:
              '0 28px 70px -15px rgba(0, 0, 0, 0.65), inset 0 1px 1px rgba(255, 255, 255, 0.35)',
          }}
        >
          {/* Discreet Admin Gateway Trigger in Card Corner */}
          <button
            type="button"
            onClick={() => {
              festiveAudio.playButtonTap();
              onOpenAdmin();
            }}
            aria-label="Mở khu vực Quản trị"
            className="absolute top-4 right-4 z-20 flex items-center gap-1.5 rounded-lg border border-amber-300/30 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-200 whitespace-nowrap shrink-0 transition-all hover:border-amber-300/60 hover:bg-amber-500/25 hover:text-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>Admin</span>
          </button>

          <div className="grid items-center gap-8 md:grid-cols-12">
            {/* Visual Focal Anchor: 3D Tactile Gift Box */}
            <div className="flex flex-col items-center justify-center md:col-span-5">
              <motion.div
                animate={{ y: [0, -8, 0], rotateY: [-6, 6, -6] }}
                transition={{ duration: 4.8, repeat: Infinity, ease: 'easeInOut' }}
                className="relative flex items-center justify-center py-4"
              >
                <div
                  className="pointer-events-none absolute h-44 w-44 rounded-full blur-2xl"
                  style={{
                    background:
                      'radial-gradient(circle, rgba(245, 158, 11, 0.28) 0%, rgba(220, 38, 38, 0.16) 60%, transparent 75%)',
                  }}
                />
                <GiftBox3D theme="crimson-gold" size="lg" state="idle" />
              </motion.div>
            </div>

            {/* Player Entry Form */}
            <div className="md:col-span-7">
              <h1
                className="font-display text-3xl leading-tight font-bold tracking-tight text-white sm:text-4xl"
                style={{ textWrap: 'balance' }}
              >
                Bốc Thăm Trúng Thưởng Giáng Sinh
              </h1>

              <p className="mt-3 text-base leading-relaxed text-emerald-50/85">
                Nhập tên của bạn để nhận quà Giáng Sinh bí mật từ những hộp quà đang rơi. Mỗi người chơi có một lượt chọn may mắn duy nhất.
              </p>

              <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
                <div>
                  <label
                    htmlFor="player-name-input"
                    className="mb-2 block text-sm font-semibold text-amber-100"
                  >
                    Họ và tên hoặc Biệt danh
                  </label>
                  <input
                    id="player-name-input"
                    type="text"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Ví dụ: Nguyễn Minh Anh"
                    maxLength={60}
                    autoComplete="name"
                    className="w-full rounded-xl border border-white/30 bg-white/15 px-4 py-3.5 text-base text-white placeholder:text-emerald-100/50 transition-colors focus:border-amber-300 focus:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/60"
                  />
                  {error && (
                    <p role="alert" className="mt-2 text-sm font-medium text-rose-200">
                      {error}
                    </p>
                  )}
                </div>

                <motion.button
                  type="submit"
                  disabled={submitting}
                  whileHover={{ scale: 1.02, y: -2 }}
                  whileTap={{ scale: 0.92, rotateX: 10 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 20 }}
                  className="flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-amber-300/45 bg-gradient-to-r from-[#DC2626] via-[#B91C1C] to-[#991B1B] px-6 py-3.5 text-base font-semibold text-white shadow-xl shadow-red-950/50 transition-all hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span>{submitting ? 'Đang chuẩn bị hộp quà...' : 'Bắt đầu nhận quà'}</span>
                  <ArrowRight className="h-5 w-5" />
                </motion.button>
              </form>

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-white/15 pt-4 text-xs text-emerald-100/75 tabular-nums">
                <span>{prizeCount} phần quà đang chờ</span>
                <span aria-hidden="true">·</span>
                <span>1 lượt chọn mỗi người</span>
                <span aria-hidden="true">·</span>
                <span>Ngẫu nhiên công bằng Random.org</span>
              </div>
            </div>
          </div>
        </motion.div>
      </main>

      <footer className="mx-auto w-full max-w-6xl text-center text-xs text-emerald-100/55">
        Chúc bạn một mùa Giáng Sinh ấm áp và tràn ngập niềm vui
      </footer>
    </div>
  );
};
