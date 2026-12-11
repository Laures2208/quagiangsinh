import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Sparkles as SparklesIcon, Volume2, VolumeX } from 'lucide-react';
import { GreetingSceneCanvas } from './scene/GreetingSceneCanvas';
import { festiveAudio } from '../utils/sound';

interface ChristmasGreetingScreenProps {
  playerName: string;
  isMuted: boolean;
  onToggleMute: () => void;
  onContinue: () => void;
}

const AUTO_ADVANCE_MS = 4000;
const DISSOLVE_MS = 600;

export const ChristmasGreetingScreen: React.FC<ChristmasGreetingScreenProps> = ({
  playerName,
  isMuted,
  onToggleMute,
  onContinue,
}) => {
  const [isExiting, setIsExiting] = useState(false);
  const completedRef = useRef(false);
  const autoTimerRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);

  const triggerExit = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
    setIsExiting(true);
    exitTimerRef.current = window.setTimeout(() => {
      onContinue();
    }, DISSOLVE_MS);
  }, [onContinue]);

  useEffect(() => {
    autoTimerRef.current = window.setTimeout(() => {
      triggerExit();
    }, AUTO_ADVANCE_MS);

    return () => {
      if (autoTimerRef.current !== null) {
        window.clearTimeout(autoTimerRef.current);
      }
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
    };
  }, [triggerExit]);

  return (
    <motion.div
      data-testid="christmas-greeting-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: isExiting ? 0 : 1, scale: isExiting ? 1.04 : 1 }}
      transition={{ duration: isExiting ? 0.6 : 0.55, ease: [0.16, 1, 0.3, 1] }}
      className="relative h-screen w-full overflow-hidden bg-[#051126] text-white"
    >
      {/* Fullscreen 3D Starry Night Sky, Snow, Golden Star & Flying 3D Santa Sleigh */}
      <div className="absolute inset-0 z-0">
        <GreetingSceneCanvas isExiting={isExiting} />
      </div>

      {/* Golden Starlight Dissolve Flash during Transition to 3D Tree */}
      <motion.div
        aria-hidden="true"
        initial={{ opacity: 0 }}
        animate={{ opacity: isExiting ? 0.65 : 0 }}
        transition={{ duration: 0.55, ease: 'easeInOut' }}
        className="pointer-events-none absolute inset-0 z-20 bg-[radial-gradient(circle_at_center,rgba(255,243,128,0.85)_0%,rgba(253,224,71,0.28)_45%,transparent_80%)]"
      />

      {/* Minimal Top Bar Control (Audio Mute Toggle) */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-end p-4 sm:p-6">
        <button
          type="button"
          onClick={() => {
            onToggleMute();
            festiveAudio.playButtonTap();
          }}
          aria-label={isMuted ? 'Bật nhạc Giáng Sinh' : 'Tắt nhạc Giáng Sinh'}
          className="pointer-events-auto flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-white/20 bg-[#071A34]/88 text-amber-200 transition-colors hover:bg-[#0E294D] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          {isMuted ? (
            <VolumeX className="h-4 w-4 text-rose-300" />
          ) : (
            <Volume2 className="h-4 w-4 text-amber-300" />
          )}
        </button>
      </div>

      {/* Personalized Festive Greeting Typography (Positioned in lower-center so Santa & Star shine clearly above) */}
      <main className="pointer-events-none relative z-10 flex h-full w-full flex-col items-center justify-end px-4 pb-12 text-center sm:pb-16">
        <motion.div
          initial={{ opacity: 0, y: 26, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-2xl rounded-3xl border border-amber-300/35 bg-[#06162D]/82 px-6 py-7 shadow-[0_24px_60px_rgba(2,8,24,0.72)] sm:px-10 sm:py-9"
        >
          <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.22em] text-amber-200 sm:text-sm">
            <SparklesIcon className="h-4 w-4 text-amber-300" aria-hidden="true" />
            <span>MERRY CHRISTMAS</span>
            <SparklesIcon className="h-4 w-4 text-amber-300" aria-hidden="true" />
          </div>

          <motion.h1
            initial={{ opacity: 0, scale: 0.9, y: 12 }}
            animate={{
              opacity: 1,
              scale: 1,
              y: [0, -4, 0],
            }}
            transition={{
              opacity: { duration: 0.6, delay: 0.15 },
              scale: { duration: 0.65, delay: 0.15, ease: [0.16, 1, 0.3, 1] },
              y: { duration: 3.4, repeat: Infinity, ease: 'easeInOut', delay: 0.8 },
            }}
            className="font-display mt-3 text-3xl font-bold text-[#FFF380] drop-shadow-[0_0_24px_rgba(253,224,71,0.55)] sm:text-5xl"
            style={{ textWrap: 'balance' }}
          >
            {playerName}
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.28 }}
            className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-sky-50/95 sm:text-lg"
            style={{ textWrap: 'balance' }}
          >
            Chúc {playerName} một mùa Giáng Sinh an lành, rực rỡ và ngập tràn may mắn!
          </motion.p>

          {/* Subtle Auto-Advance Progress Bar (Compositor-only scaleX) */}
          <div
            aria-hidden="true"
            className="mx-auto mt-6 h-1 w-48 overflow-hidden rounded-full bg-white/15 sm:w-64"
          >
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: AUTO_ADVANCE_MS / 1000, ease: 'linear' }}
              className="h-full w-full origin-left rounded-full bg-gradient-to-r from-amber-400 via-[#FFF380] to-amber-300"
            />
          </div>
        </motion.div>
      </main>
    </motion.div>
  );
};
