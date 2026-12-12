import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import confetti from 'canvas-confetti';
import {
  Eye,
  Gift,
  LogOut,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { WinterSceneCanvas } from './scene/WinterSceneCanvas';
import type { GiftOpeningStage } from './scene/sceneTypes';
import { GiftBox3D } from './GiftBox3D';
import { fetchTrueRandomIndex, reindexPrizes, selectPrizeByIndex } from '../utils/drawLogic';
import { festiveAudio } from '../utils/sound';
import { recordPlayerWin } from '../firebase';
import type { GiftTheme, Player, Prize } from '../types';

interface GiftDrawArenaProps {
  player: Player;
  prizes: Prize[];
  isMuted: boolean;
  volume: number;
  onToggleMute: () => void;
  onVolumeChange: (volume: number) => void;
  onPlayerUpdated: (updated: Player) => void;
  onExitArena: () => void;
}

const GIFT_THEME_CYCLE: GiftTheme[] = ['crimson-gold', 'pine-crimson', 'snow-pine'];

function getThemeForGiftId(giftId: string | null): GiftTheme {
  if (!giftId) return 'crimson-gold';
  const match = giftId.match(/\d+/);
  const num = match ? Number.parseInt(match[0], 10) : 1;
  return GIFT_THEME_CYCLE[(Math.max(num, 1) - 1) % GIFT_THEME_CYCLE.length];
}

function fireFestiveConfetti(): void {
  const colors = ['#DC2626', '#15803D', '#F59E0B', '#FFFFFF'];
  confetti({
    particleCount: 95,
    spread: 85,
    origin: { y: 0.52 },
    colors,
  });
  setTimeout(() => {
    confetti({
      particleCount: 55,
      angle: 60,
      spread: 65,
      origin: { x: 0.12, y: 0.62 },
      colors,
    });
    confetti({
      particleCount: 55,
      angle: 120,
      spread: 65,
      origin: { x: 0.88, y: 0.62 },
      colors,
    });
  }, 240);
}

export const GiftDrawArena: React.FC<GiftDrawArenaProps> = ({
  player,
  prizes,
  isMuted,
  volume,
  onToggleMute,
  onVolumeChange,
  onPlayerUpdated,
  onExitArena,
}) => {
  const orderedPrizes = useMemo(() => reindexPrizes(prizes), [prizes]);
  const [drawPhase, setDrawPhase] = useState<'idle' | 'opening' | 'revealed'>(
    player.hasPlayed ? 'revealed' : 'idle'
  );
  const [openingStage, setOpeningStage] = useState<GiftOpeningStage>('idle');
  const [selectedGiftId, setSelectedGiftId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(`xmas_box_id_${player.id}`);
  });
  const [showRevealCard, setShowRevealCard] = useState<boolean>(Boolean(player.hasPlayed));
  const [wonPrizeName, setWonPrizeName] = useState<string | null>(player.prizeWon);
  const [wonPrizeIndex, setWonPrizeIndex] = useState<number | null>(player.prizeIndex);
  const [wonPrizeIcon, setWonPrizeIcon] = useState<string>('🎁');
  const [drawError, setDrawError] = useState<string | null>(null);

  const isDrawingRef = useRef(false);
  const choreographyResolverRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      choreographyResolverRef.current?.();
    };
  }, []);

  // Sync if player state updates from Firestore/local reset
  useEffect(() => {
    if (player.hasPlayed && player.prizeWon) {
      setDrawPhase('revealed');
      setShowRevealCard(true);
      setWonPrizeName(player.prizeWon);
      setWonPrizeIndex(player.prizeIndex);
      const matched = orderedPrizes.find(
        (p) => p.index === player.prizeIndex || p.name === player.prizeWon
      );
      if (matched?.icon) setWonPrizeIcon(matched.icon);
    }
  }, [player.hasPlayed, player.prizeWon, player.prizeIndex, orderedPrizes]);

  // If player reloaded directly into Arena, resume/start cheerful music on first pointer interaction
  useEffect(() => {
    if (isMuted || festiveAudio.isMusicPlaying()) return;
    const handleUnlock = () => {
      if (!festiveAudio.isMuted() && !festiveAudio.isMusicPlaying()) {
        festiveAudio.startHolidayMusic();
      }
      window.removeEventListener('pointerdown', handleUnlock);
    };
    window.addEventListener('pointerdown', handleUnlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
    };
  }, [isMuted]);

  const snowmanSpeechMessage = useMemo(() => {
    if (drawPhase === 'opening') {
      if (openingStage === 'picking') {
        return `Hộp quà này đẹp quá ${player.name} ơi! Để mình nhấc lên mở nhé!`;
      }
      if (openingStage === 'opening' || openingStage === 'revealed') {
        return `Chuẩn bị nhé ${player.name}! Hộp quà đang mở ra rồi...`;
      }
      return `Tuyệt quá! Để mình đi lấy hộp quà này cho ${player.name} nhé!`;
    }
    if (drawPhase === 'revealed' && wonPrizeName) {
      return `Chúc mừng ${player.name} đã trúng Quà #${wonPrizeIndex ?? 1}: ${wonPrizeName}! Giáng Sinh an lành!`;
    }
    return `Chúc mừng Giáng Sinh ${player.name}! Vui lòng vuốt chọn 1 phần quà.`;
  }, [drawPhase, openingStage, player.name, wonPrizeIndex, wonPrizeName]);

  const handleOpeningStageChange = (stage: GiftOpeningStage) => {
    setOpeningStage(stage);
    if (stage === 'picking') {
      festiveAudio.playHoverChime();
    } else if (stage === 'opening') {
      festiveAudio.playBoxSelectSound();
    } else if (stage === 'revealed') {
      choreographyResolverRef.current?.();
    }
  };

  const handleSelectGift = async (giftId: string) => {
    if (isDrawingRef.current || player.hasPlayed || drawPhase !== 'idle') {
      return;
    }
    if (orderedPrizes.length === 0) {
      setDrawError('Hiện chưa có phần quà nào trong hộp. Vui lòng liên hệ Quản trị viên.');
      return;
    }

    isDrawingRef.current = true;
    setDrawError(null);
    setSelectedGiftId(giftId);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(`xmas_box_id_${player.id}`, giftId);
    }
    setOpeningStage('walking');
    setDrawPhase('opening');
    festiveAudio.playBoxSelectSound();

    const choreographyDone = new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        choreographyResolverRef.current = null;
        window.clearTimeout(fallbackTimer);
        resolve();
      };
      const fallbackTimer = window.setTimeout(finish, 8500);
      choreographyResolverRef.current = finish;
    });

    try {
      const [randomResult] = await Promise.all([
        fetchTrueRandomIndex(orderedPrizes.length),
        choreographyDone,
      ]);

      const chosenPrize = selectPrizeByIndex(orderedPrizes, randomResult.index);
      if (!chosenPrize) {
        throw new Error('Không tìm thấy phần quà tương ứng.');
      }

      const { wonAt } = await recordPlayerWin(
        player.id,
        chosenPrize.name,
        chosenPrize.index,
        randomResult.source
      );

      setWonPrizeName(chosenPrize.name);
      setWonPrizeIndex(chosenPrize.index);
      setWonPrizeIcon(chosenPrize.icon || '🎁');
      setOpeningStage('revealed');
      setDrawPhase('revealed');
      setShowRevealCard(true);

      onPlayerUpdated({
        ...player,
        hasPlayed: true,
        prizeWon: chosenPrize.name,
        prizeIndex: chosenPrize.index,
        randomSource: randomResult.source,
        wonAt,
      });

      festiveAudio.playGiftRevealFanfare();
      fireFestiveConfetti();
    } catch {
      choreographyResolverRef.current?.();
      isDrawingRef.current = false;
      setOpeningStage('idle');
      setDrawPhase('idle');
      setDrawError('Có sự cố khi mở hộp quà. Vui lòng chọn lại một hộp quà khác.');
    }
  };

  const selectedTheme = getThemeForGiftId(selectedGiftId);

  return (
    <div
      data-testid="gift-arena"
      data-phase={drawPhase}
      data-opening-stage={openingStage}
      className="relative h-screen w-full overflow-hidden bg-[#06152B] text-white"
    >
      {/* Fullscreen Interactive 3D Winter Night Scene */}
      <div className="absolute inset-0 z-0">
        {orderedPrizes.length > 0 ? (
          <WinterSceneCanvas
            drawPhase={drawPhase}
            selectedGiftId={selectedGiftId}
            speechMessage={snowmanSpeechMessage}
            onSelectGift={handleSelectGift}
            onOpeningStageChange={handleOpeningStageChange}
            onGiftHoverSound={() => festiveAudio.playHoverChime()}
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-[#071832] p-6">
            <div className="max-w-md rounded-2xl border border-white/25 bg-[#0D2446] p-6 text-center shadow-2xl">
              <Gift className="mx-auto h-10 w-10 text-amber-300" />
              <h2 className="font-display mt-3 text-xl font-semibold text-white">
                Kho Quà Tạm Thời Trống
              </h2>
              <p className="mt-2 text-sm text-sky-100/85">
                Quản trị viên chưa thêm phần quà nào. Vui lòng quay lại sau ít phút.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Compact Top Bar HUD (Opaque/translucent dark surface, NO backdrop-blur over WebGL) */}
      <header className="pointer-events-none relative z-30 w-full">
        <div className="pointer-events-auto flex w-full items-center justify-between gap-2 border-b border-white/15 bg-[#061628]/90 px-3 py-2 sm:gap-3 sm:px-6 sm:py-2.5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="font-display text-sm font-semibold text-amber-200 whitespace-nowrap shrink-0 sm:text-lg">
              Giáng Sinh An Lành
            </span>
            <span
              className="hidden h-4 w-px bg-white/20 md:inline-block"
              aria-hidden="true"
            />
            <div className="hidden items-center gap-2 text-sm text-sky-100/90 tabular-nums md:flex">
              <span className="font-medium text-white truncate max-w-[180px]">
                {player.name}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-xs font-semibold text-amber-300">
                {player.hasPlayed ? '0 Lượt chọn' : '1 Lượt chọn'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 sm:gap-2.5">
            {/* Music Volume & Mute Controls */}
            <div className="flex items-center gap-1 rounded-xl border border-white/20 bg-[#0D2442] px-1 py-0.5 sm:gap-1.5 sm:px-2 sm:py-1">
              <button
                type="button"
                onClick={() => {
                  onToggleMute();
                  festiveAudio.playButtonTap();
                }}
                aria-label={isMuted ? 'Bật nhạc Giáng Sinh' : 'Tắt nhạc Giáng Sinh'}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-amber-200 transition-colors hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="h-4 w-4 text-rose-300" />
                ) : (
                  <Volume2 className="h-4 w-4 text-amber-300" />
                )}
              </button>
              <label htmlFor="holiday-music-volume" className="sr-only">
                Âm lượng nhạc Giáng Sinh
              </label>
              <input
                id="holiday-music-volume"
                type="range"
                min={0}
                max={100}
                value={isMuted ? 0 : Math.round(volume * 100)}
                onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
                aria-label="Âm lượng nhạc Giáng Sinh"
                className="hidden h-1.5 w-16 cursor-pointer accent-amber-400 sm:block"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                festiveAudio.playButtonTap();
                onExitArena();
              }}
              className="flex cursor-pointer items-center gap-1 rounded-xl border border-white/20 bg-[#0D2442] px-2 py-1.5 text-[11px] font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#14335B] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 sm:gap-1.5 sm:px-3 sm:py-2 sm:text-xs"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Thoát</span>
            </button>
          </div>
        </div>

        {/* Compact Mobile Player Strip */}
        <div className="pointer-events-auto flex items-center justify-center gap-2 border-b border-white/10 bg-[#051222]/85 px-4 py-1 text-xs text-sky-100 tabular-nums md:hidden">
          <span className="font-medium truncate max-w-[180px]">{player.name}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono font-semibold text-amber-300">
            {player.hasPlayed ? '0 Lượt chọn' : '1 Lượt chọn'}
          </span>
        </div>
      </header>

      {/* Error Toast if Draw Failed */}
      {drawError && (
        <div className="pointer-events-none fixed inset-x-0 top-24 z-30 flex justify-center px-4">
          <p
            role="alert"
            className="pointer-events-auto rounded-xl border border-rose-400/50 bg-[#3B0D16]/95 px-4 py-2 text-sm font-medium text-rose-100 shadow-lg"
          >
            {drawError}
          </p>
        </div>
      )}

      {/* Subtle Bottom Guidance Strip while Idle */}
      {drawPhase === 'idle' && orderedPrizes.length > 0 && (
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-20 flex justify-center px-4">
          <div className="rounded-xl border border-amber-300/35 bg-[#061628]/88 px-4 py-2 text-center text-xs font-medium text-amber-100 shadow-lg sm:text-sm">
            Vuốt ngang để xoay 360° quanh cây thông · Chạm vào 1 hộp quà bất kỳ để mở
          </div>
        </div>
      )}

      {/* Dramatic Opening Sequence Indicator */}
      <AnimatePresence>
        {drawPhase === 'opening' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none fixed inset-x-0 bottom-8 z-30 flex justify-center px-4"
          >
            <div className="rounded-2xl border border-amber-300/50 bg-[#061628]/92 px-6 py-3 text-center shadow-2xl">
              <p className="font-display text-lg font-semibold text-amber-200 sm:text-xl">
                {openingStage === 'walking'
                  ? 'Người tuyết đang đi tới lấy hộp quà...'
                  : openingStage === 'picking'
                    ? 'Người tuyết đang nhấc hộp quà lên...'
                    : 'Đang mở hộp quà bí mật...'}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Prize Reveal Card (Solid dark navy panel, NO backdrop-blur over WebGL) */}
      <AnimatePresence>
        {drawPhase === 'revealed' && showRevealCard && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[25] flex items-center justify-center bg-black/45 p-4 pt-16"
          >
            <motion.div
              data-testid="prize-reveal-card"
              initial={{ opacity: 0, scale: 0.9, rotateX: 12, y: 20 }}
              animate={{ opacity: 1, scale: 1, rotateX: 0, y: 0 }}
              transition={{ type: 'spring', stiffness: 280, damping: 22 }}
              className="w-full max-w-md rounded-3xl border border-amber-300/60 bg-[#071A2E]/96 p-6 text-center shadow-2xl sm:p-8"
            >
              <div className="mx-auto mb-3 flex justify-center">
                <GiftBox3D theme={selectedTheme} size="md" state="opened" />
              </div>

              <p className="text-sm font-medium text-amber-200">
                Chúc mừng {player.name} đã trúng thưởng
              </p>

              <div className="mt-3 flex items-center justify-center gap-3">
                <span className="text-4xl" aria-hidden="true">
                  {wonPrizeIcon}
                </span>
                <span className="font-mono text-lg font-semibold text-amber-300 tabular-nums">
                  Quà #{wonPrizeIndex ?? 1}
                </span>
              </div>

              <h2
                className="font-display mt-2 text-2xl font-bold text-white sm:text-3xl"
                style={{ textWrap: 'balance' }}
              >
                {wonPrizeName}
              </h2>

              <div className="mt-3 text-xs text-sky-100/80">
                Bạn đã hoàn thành 1 lượt chọn
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    festiveAudio.playButtonTap();
                    setShowRevealCard(false);
                  }}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/25 bg-[#0F294A] px-4 py-2.5 text-sm font-medium text-sky-100 whitespace-nowrap shrink-0 transition-colors hover:bg-[#163864] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                >
                  <Eye className="h-4 w-4" />
                  <span>Ngắm cây thông 3D</span>
                </button>

                <motion.button
                  type="button"
                  onClick={() => {
                    festiveAudio.playButtonTap();
                    onExitArena();
                  }}
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.94, rotateX: 8 }}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-amber-300/50 bg-gradient-to-r from-[#DC2626] to-[#991B1B] px-5 py-2.5 text-sm font-semibold text-white whitespace-nowrap shrink-0 shadow-lg transition-all hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Quay lại màn hình chính</span>
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Re-open Result Button when user minimizes reveal card to explore 3D scene */}
      {drawPhase === 'revealed' && !showRevealCard && (
        <div className="pointer-events-none fixed inset-x-0 bottom-5 z-20 flex justify-center px-4">
          <button
            type="button"
            onClick={() => {
              festiveAudio.playButtonTap();
              setShowRevealCard(true);
            }}
            className="pointer-events-auto inline-flex cursor-pointer items-center gap-2 rounded-xl border border-amber-300/55 bg-[#071A2E]/95 px-5 py-2.5 text-sm font-semibold text-amber-200 shadow-xl transition-colors hover:bg-[#0D2847] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <Gift className="h-4 w-4" />
            <span>Xem lại phần quà đã trúng</span>
          </button>
        </div>
      )}
    </div>
  );
};
