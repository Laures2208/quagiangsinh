import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import confetti from 'canvas-confetti';
import {
  Gift,
  LogOut,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GiftBox3D } from './GiftBox3D';
import { fetchTrueRandomIndex, reindexPrizes, selectPrizeByIndex } from '../utils/drawLogic';
import { festiveAudio } from '../utils/sound';
import { recordPlayerWin } from '../firebase';
import type { GiftTheme, Player, Prize, RandomSource } from '../types';

interface GiftDrawArenaProps {
  player: Player;
  prizes: Prize[];
  isMuted: boolean;
  onToggleMute: () => void;
  onPlayerUpdated: (updated: Player) => void;
  onExitArena: () => void;
}

interface FallingBoxMeta {
  id: number;
  theme: GiftTheme;
  xPercent: number;
  startYRatio: number;
  speedPxPerSec: number;
  swayAmp: number;
  swayFreq: number;
  swayPhase: number;
  rotAmp: number;
  scale: number;
}

const THEMES: GiftTheme[] = ['crimson-gold', 'pine-crimson', 'snow-pine'];

const FALLING_BOX_CONFIG: FallingBoxMeta[] = Array.from({ length: 9 }, (_, idx) => ({
  id: idx + 1,
  theme: THEMES[idx % THEMES.length],
  // 9 evenly spaced horizontal lanes so boxes never pile up
  xPercent: 4 + idx * 10.6,
  startYRatio: 0.05 + ((idx * 0.27) % 0.65),
  speedPxPerSec: 38 + (idx % 3) * 14,
  swayAmp: 10 + (idx % 3) * 4,
  swayFreq: 0.85 + (idx % 4) * 0.22,
  swayPhase: idx * 1.15,
  rotAmp: 6 + (idx % 3) * 3,
  scale: 0.92 + (idx % 3) * 0.06,
}));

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
  onToggleMute,
  onPlayerUpdated,
  onExitArena,
}) => {
  const orderedPrizes = useMemo(() => reindexPrizes(prizes), [prizes]);
  const [drawPhase, setDrawPhase] = useState<'falling' | 'opening' | 'revealed'>(
    player.hasPlayed ? 'revealed' : 'falling'
  );
  const [selectedTheme, setSelectedTheme] = useState<GiftTheme>(() => {
    if (typeof window === 'undefined') return 'crimson-gold';
    const saved = window.localStorage.getItem(`xmas_box_theme_${player.id}`);
    return saved === 'crimson-gold' || saved === 'pine-crimson' || saved === 'snow-pine'
      ? saved
      : 'crimson-gold';
  });
  const [wonPrizeName, setWonPrizeName] = useState<string | null>(player.prizeWon);
  const [wonPrizeIndex, setWonPrizeIndex] = useState<number | null>(player.prizeIndex);
  const [wonPrizeIcon, setWonPrizeIcon] = useState<string>('🎁');
  const [randomSource, setRandomSource] = useState<RandomSource>(
    player.randomSource || 'random.org'
  );
  const [drawError, setDrawError] = useState<string | null>(null);

  const arenaRef = useRef<HTMLDivElement | null>(null);
  const boxRefs = useRef<Array<HTMLDivElement | null>>([]);
  const hoveredIdxRef = useRef<number | null>(null);
  const isDrawingRef = useRef(false);

  // Sync if player state updates from Firestore/local reset
  useEffect(() => {
    if (player.hasPlayed && player.prizeWon) {
      setDrawPhase('revealed');
      setWonPrizeName(player.prizeWon);
      setWonPrizeIndex(player.prizeIndex);
      if (player.randomSource) setRandomSource(player.randomSource);
      const matched = orderedPrizes.find(
        (p) => p.index === player.prizeIndex || p.name === player.prizeWon
      );
      if (matched?.icon) setWonPrizeIcon(matched.icon);
    }
  }, [player.hasPlayed, player.prizeWon, player.prizeIndex, player.randomSource, orderedPrizes]);

  // Continuous 60fps falling gift box animation via compositor transform
  useEffect(() => {
    if (drawPhase !== 'falling') return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const arenaEl = arenaRef.current;
    if (!arenaEl) return;

    let animId = 0;
    let lastTime = performance.now();

    const state = FALLING_BOX_CONFIG.map((cfg) => {
      const rect = arenaEl.getBoundingClientRect();
      const width = Math.max(rect.width, 320);
      const height = Math.max(rect.height, 460);
      return {
        ...cfg,
        baseX: (cfg.xPercent / 100) * Math.max(width - 120, 180),
        y: cfg.startYRatio * (height - 140),
        elapsed: cfg.swayPhase,
      };
    });

    if (prefersReducedMotion) {
      state.forEach((item, idx) => {
        const el = boxRefs.current[idx];
        if (el) {
          el.style.transform = `translate3d(${item.baseX}px, ${Math.min(item.y, 320)}px, 0) scale(${item.scale})`;
        }
      });
      return;
    }

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const rect = arenaEl.getBoundingClientRect();
      const width = Math.max(rect.width, 320);
      const height = Math.max(rect.height, 460);

      state.forEach((item, idx) => {
        // Pause hovered box so users and pointers can click reliably
        if (hoveredIdxRef.current !== idx) {
          item.y += item.speedPxPerSec * dt;
          item.elapsed += dt;
        }

        if (item.y > height + 30) {
          item.y = -165;
          const laneSpan = Math.max(width - 130, 200) / 9;
          item.baseX = idx * laneSpan + Math.random() * Math.max(laneSpan * 0.35, 10);
        }

        const swayX = Math.sin(item.elapsed * item.swayFreq) * item.swayAmp;
        const clampedX = Math.max(10, Math.min(item.baseX + swayX, width - 122));
        const rotZ = Math.sin(item.elapsed * item.swayFreq * 0.9) * item.rotAmp;
        const rotY = Math.cos(item.elapsed * 0.7) * 12;

        const el = boxRefs.current[idx];
        if (el) {
          el.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${item.y.toFixed(1)}px, 0) rotateY(${rotY.toFixed(1)}deg) rotateZ(${rotZ.toFixed(1)}deg) scale(${item.scale})`;
        }
      });

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, [drawPhase]);

  const handleGiftClick = async (theme: GiftTheme) => {
    if (isDrawingRef.current || player.hasPlayed || drawPhase !== 'falling') {
      return;
    }
    if (orderedPrizes.length === 0) {
      setDrawError('Hiện chưa có phần quà nào trong hộp. Vui lòng liên hệ Quản trị viên.');
      return;
    }

    isDrawingRef.current = true;
    setDrawError(null);
    setSelectedTheme(theme);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(`xmas_box_theme_${player.id}`, theme);
    }
    setDrawPhase('opening');
    festiveAudio.playBoxSelectSound();

    const minDramaticDelay = new Promise((resolve) => setTimeout(resolve, 1300));

    try {
      const [randomResult] = await Promise.all([
        fetchTrueRandomIndex(orderedPrizes.length),
        minDramaticDelay,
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
      setRandomSource(randomResult.source);
      setDrawPhase('revealed');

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
      isDrawingRef.current = false;
      setDrawPhase('falling');
      setDrawError('Có sự cố khi mở hộp quà. Vui lòng chọn lại một hộp quà khác.');
    }
  };

  return (
    <div className="relative z-10 flex h-screen flex-col overflow-hidden pt-8">
      {/* Compact Top Bar Header (<= 15% mobile height) */}
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 border-b border-white/15 px-4 py-3 sm:px-6">
        <span className="font-display text-base font-semibold text-amber-200 whitespace-nowrap shrink-0 sm:text-lg">
          Giáng Sinh An Lành
        </span>

        <div className="hidden items-center gap-2 text-sm text-emerald-50/90 tabular-nums md:flex">
          <span className="font-medium text-white truncate max-w-[200px]">{player.name}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-xs font-semibold text-amber-300">
            {player.hasPlayed ? '0 Lượt chọn' : '1 Lượt chọn'}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              onToggleMute();
              festiveAudio.playButtonTap();
            }}
            aria-label={isMuted ? 'Bật âm thanh hiệu ứng' : 'Tắt âm thanh hiệu ứng'}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-emerald-50 transition-colors hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            {isMuted ? (
              <VolumeX className="h-4 w-4 text-rose-300" />
            ) : (
              <Volume2 className="h-4 w-4 text-amber-300" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              festiveAudio.playButtonTap();
              onExitArena();
            }}
            className="flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Thoát</span>
          </button>
        </div>
      </header>

      {/* Mobile Player Status Strip */}
      <div className="flex items-center justify-center gap-2 border-b border-white/10 bg-black/15 px-4 py-1.5 text-xs text-emerald-50 tabular-nums md:hidden">
        <span className="font-medium truncate max-w-[180px]">{player.name}</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono font-semibold text-amber-300">
          {player.hasPlayed ? '0 Lượt chọn' : '1 Lượt chọn'}
        </span>
      </div>

      {/* Decorative Banner Prompt */}
      {drawPhase === 'falling' && (
        <div className="mx-auto mt-3 max-w-2xl px-4 text-center">
          <h1
            className="font-display text-2xl font-bold text-white sm:text-3xl"
            style={{ textWrap: 'balance' }}
          >
            Chọn Một Hộp Quà Đang Rơi
          </h1>
          <p className="mt-1 text-sm text-emerald-100/80">
            Chạm vào chiếc hộp mang lại cảm giác may mắn nhất · Quỹ quà hiện có{' '}
            <span className="font-mono font-semibold text-amber-200 tabular-nums">
              {orderedPrizes.length}
            </span>{' '}
            món quà
          </p>
          {drawError && (
            <p role="alert" className="mt-2 text-sm font-medium text-rose-200">
              {drawError}
            </p>
          )}
        </div>
      )}

      {/* Main Falling Arena */}
      <div
        ref={arenaRef}
        data-testid="gift-arena"
        data-phase={drawPhase}
        className="relative flex-1 overflow-hidden"
      >
        {/* Falling Gift Boxes Layer */}
        {drawPhase === 'falling' && orderedPrizes.length > 0 && (
          <div className="absolute inset-0">
            {FALLING_BOX_CONFIG.map((box, idx) => (
              <div
                key={box.id}
                ref={(el) => {
                  boxRefs.current[idx] = el;
                }}
                onPointerEnter={() => {
                  hoveredIdxRef.current = idx;
                }}
                onPointerLeave={() => {
                  if (hoveredIdxRef.current === idx) {
                    hoveredIdxRef.current = null;
                  }
                }}
                className="perspective-1000 absolute top-0 left-0 will-change-transform"
              >
                <GiftBox3D
                  theme={box.theme}
                  size="md"
                  state="idle"
                  testId={`falling-gift-${box.id}`}
                  label={`Mở hộp quà Giáng Sinh số ${box.id}`}
                  onMouseEnter={() => festiveAudio.playHoverChime()}
                  onClick={() => handleGiftClick(box.theme)}
                />
              </div>
            ))}
          </div>
        )}

        {/* Empty Prize Pool Guard */}
        {drawPhase === 'falling' && orderedPrizes.length === 0 && (
          <div className="flex h-full items-center justify-center p-6">
            <div className="max-w-md rounded-2xl border border-white/25 bg-white/15 p-6 text-center backdrop-blur-lg">
              <Gift className="mx-auto h-10 w-10 text-amber-300" />
              <h2 className="font-display mt-3 text-xl font-semibold text-white">
                Kho Quà Tạm Thời Trống
              </h2>
              <p className="mt-2 text-sm text-emerald-100/80">
                Quản trị viên chưa thêm phần quà nào. Vui lòng quay lại sau ít phút.
              </p>
            </div>
          </div>
        )}

        {/* Opening Shaking Sequence & Prize Reveal Modal */}
        <AnimatePresence>
          {(drawPhase === 'opening' || drawPhase === 'revealed') && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-30 flex items-center justify-center p-4"
            >
              <div className="flex w-full max-w-lg flex-col items-center">
                {/* Centered 3D Box Zooming / Shaking / Opening */}
                <motion.div
                  initial={{ scale: 0.55, y: 40, opacity: 0 }}
                  animate={{ scale: 1, y: 0, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                  className="mb-4"
                >
                  <GiftBox3D
                    theme={selectedTheme}
                    size="lg"
                    state={drawPhase === 'opening' ? 'opening' : 'opened'}
                  />
                </motion.div>

                {drawPhase === 'opening' && (
                  <motion.p
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="font-display text-xl font-semibold text-amber-200"
                  >
                    Đang mở hộp quà bí mật...
                  </motion.p>
                )}

                {drawPhase === 'revealed' && (
                  <motion.div
                    data-testid="prize-reveal-card"
                    initial={{ opacity: 0, scale: 0.9, rotateX: 14, y: 20 }}
                    animate={{ opacity: 1, scale: 1, rotateX: 0, y: 0 }}
                    transition={{ type: 'spring', stiffness: 280, damping: 22 }}
                    className="w-full rounded-3xl border border-amber-300/45 bg-white/15 p-6 text-center shadow-2xl backdrop-blur-xl sm:p-8"
                  >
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

                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs text-emerald-100/85">
                      {randomSource === 'random.org' ? (
                        <span className="inline-flex items-center gap-1.5 text-amber-200">
                          <ShieldCheck className="h-4 w-4" />
                          <span>Verified by Random.org</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-emerald-100/80">
                          <Sparkles className="h-4 w-4 text-amber-300" />
                          <span>Ngẫu nhiên bảo mật Crypto</span>
                        </span>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>Bạn đã hoàn thành 1 lượt chọn</span>
                    </div>

                    <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                      <motion.button
                        type="button"
                        onClick={() => {
                          festiveAudio.playButtonTap();
                          onExitArena();
                        }}
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.94, rotateX: 8 }}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/25 bg-white/15 px-5 py-2.5 text-sm font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-white/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                      >
                        <RotateCcw className="h-4 w-4" />
                        <span>Quay lại màn hình chính</span>
                      </motion.button>
                    </div>
                  </motion.div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
