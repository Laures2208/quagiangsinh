import React from 'react';
import { motion } from 'motion/react';
import type { GiftTheme } from '../types';

interface GiftBox3DProps {
  theme?: GiftTheme;
  size?: 'sm' | 'md' | 'lg';
  state?: 'idle' | 'opening' | 'opened';
  label?: string;
  onClick?: () => void;
  onMouseEnter?: () => void;
  disabled?: boolean;
  className?: string;
  testId?: string;
}

const THEME_PALETTES: Record<
  GiftTheme,
  {
    boxGradient: string;
    lidGradient: string;
    ribbonBg: string;
    ribbonHighlight: string;
    bowColor: string;
    borderColor: string;
    glowColor: string;
  }
> = {
  'crimson-gold': {
    boxGradient: 'linear-gradient(145deg, #EF4444 0%, #DC2626 48%, #991B1B 100%)',
    lidGradient: 'linear-gradient(145deg, #F87171 0%, #DC2626 55%, #991B1B 100%)',
    ribbonBg: 'linear-gradient(180deg, #FDE68A 0%, #F59E0B 60%, #D97706 100%)',
    ribbonHighlight: 'rgba(253, 230, 138, 0.7)',
    bowColor: '#F59E0B',
    borderColor: 'rgba(254, 240, 138, 0.45)',
    glowColor: 'rgba(245, 158, 11, 0.45)',
  },
  'pine-crimson': {
    boxGradient: 'linear-gradient(145deg, #22C55E 0%, #15803D 48%, #064E3B 100%)',
    lidGradient: 'linear-gradient(145deg, #4ADE80 0%, #15803D 55%, #064E3B 100%)',
    ribbonBg: 'linear-gradient(180deg, #FCA5A5 0%, #DC2626 60%, #991B1B 100%)',
    ribbonHighlight: 'rgba(254, 202, 202, 0.65)',
    bowColor: '#DC2626',
    borderColor: 'rgba(254, 202, 202, 0.35)',
    glowColor: 'rgba(34, 197, 94, 0.42)',
  },
  'snow-pine': {
    boxGradient: 'linear-gradient(145deg, #FFFFFF 0%, #F1F5F9 52%, #CBD5E1 100%)',
    lidGradient: 'linear-gradient(145deg, #FFFFFF 0%, #F8FAFC 60%, #E2E8F0 100%)',
    ribbonBg: 'linear-gradient(180deg, #4ADE80 0%, #15803D 65%, #064E3B 100%)',
    ribbonHighlight: 'rgba(134, 239, 172, 0.7)',
    bowColor: '#15803D',
    borderColor: 'rgba(255, 255, 255, 0.7)',
    glowColor: 'rgba(255, 255, 255, 0.4)',
  },
};

const SIZE_DIMENSIONS = {
  sm: { boxW: 68, boxH: 54, lidW: 76, lidH: 18, ribbonW: 13 },
  md: { boxW: 88, boxH: 72, lidW: 98, lidH: 22, ribbonW: 16 },
  lg: { boxW: 138, boxH: 112, lidW: 152, lidH: 32, ribbonW: 24 },
};

export const GiftBox3D: React.FC<GiftBox3DProps> = ({
  theme = 'crimson-gold',
  size = 'md',
  state = 'idle',
  label,
  onClick,
  onMouseEnter,
  disabled = false,
  className = '',
  testId,
}) => {
  const palette = THEME_PALETTES[theme];
  const dims = SIZE_DIMENSIONS[size];

  const isInteractive = Boolean(onClick) && !disabled;

  const boxContent = (
    <div
      className="perspective-1000 relative flex flex-col items-center justify-end select-none"
      style={{ width: dims.lidW + 12, height: dims.boxH + dims.lidH + 26 }}
    >
      {/* Golden burst halo when opening or opened */}
      {(state === 'opening' || state === 'opened') && (
        <motion.div
          initial={{ opacity: 0, scale: 0.5 }}
          animate={{
            opacity: state === 'opened' ? [0.7, 1, 0.85] : [0.4, 0.9, 0.4],
            scale: state === 'opened' ? 1.45 : [0.9, 1.25, 0.95],
          }}
          transition={{
            duration: state === 'opened' ? 1.4 : 0.45,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
          className="pointer-events-none absolute inset-0 -z-10 rounded-full blur-2xl"
          style={{
            background:
              'radial-gradient(circle, rgba(251, 191, 36, 0.75) 0%, rgba(220, 38, 38, 0.35) 55%, transparent 75%)',
          }}
        />
      )}

      {/* 3D Animated Gift Assembly */}
      <motion.div
        className="preserve-3d relative flex flex-col items-center"
        animate={
          state === 'opening'
            ? {
                rotateZ: [-6, 7, -8, 8, -5, 6, 0],
                rotateY: [-10, 12, -12, 10, 0],
                scale: [1, 1.06, 0.98, 1.08, 1.02],
              }
            : { rotateZ: 0, rotateY: 0, scale: 1 }
        }
        transition={
          state === 'opening'
            ? { duration: 0.45, repeat: Infinity, ease: 'easeInOut' }
            : { duration: 0.25 }
        }
      >
        {/* 3D Gift Lid + Bow */}
        <motion.div
          className="preserve-3d relative z-20 flex flex-col items-center"
          style={{ transformOrigin: 'bottom center' }}
          animate={
            state === 'opened'
              ? {
                  y: -dims.lidH * 1.45,
                  x: -10,
                  rotateX: -38,
                  rotateZ: -26,
                  opacity: 0.95,
                }
              : state === 'opening'
                ? {
                    y: [-1, -5, -1],
                    rotateZ: [-2, 3, -2],
                  }
                : { y: 0, x: 0, rotateX: 0, rotateZ: 0, opacity: 1 }
          }
          transition={
            state === 'opened'
              ? { type: 'spring', stiffness: 220, damping: 14 }
              : { duration: 0.28, repeat: state === 'opening' ? Infinity : 0 }
          }
        >
          {/* Decorative Ribbon Bow */}
          <div className="relative mb-[-4px] flex items-end justify-center">
            <div
              className="h-4 w-5 -rotate-24 rounded-full border-2 shadow-sm"
              style={{
                borderColor: palette.bowColor,
                backgroundColor: `${palette.bowColor}33`,
                boxShadow: `inset 0 2px 4px ${palette.ribbonHighlight}`,
              }}
            />
            <div
              className="z-10 mx-[-4px] h-3 w-3 rounded-full shadow-sm"
              style={{ background: palette.ribbonBg }}
            />
            <div
              className="h-4 w-5 rotate-24 rounded-full border-2 shadow-sm"
              style={{
                borderColor: palette.bowColor,
                backgroundColor: `${palette.bowColor}33`,
                boxShadow: `inset 0 2px 4px ${palette.ribbonHighlight}`,
              }}
            />
          </div>

          {/* Lid Cap */}
          <div
            className="relative overflow-hidden rounded-lg border shadow-lg"
            style={{
              width: dims.lidW,
              height: dims.lidH,
              background: palette.lidGradient,
              borderColor: palette.borderColor,
              boxShadow: `0 6px 14px -3px rgba(0, 0, 0, 0.45), inset 0 1px 2px rgba(255,255,255,0.45)`,
            }}
          >
            {/* Vertical Ribbon on Lid */}
            <div
              className="absolute inset-y-0 left-1/2 -translate-x-1/2"
              style={{ width: dims.ribbonW, background: palette.ribbonBg }}
            />
          </div>
        </motion.div>

        {/* Inner Golden Light Beam when Lid Pops Open */}
        {state === 'opened' && (
          <motion.div
            initial={{ opacity: 0, scaleY: 0.2 }}
            animate={{ opacity: 0.9, scaleY: 1 }}
            className="pointer-events-none absolute top-2 z-10 h-16 w-24 rounded-t-full blur-md"
            style={{
              background:
                'linear-gradient(to top, rgba(251,191,36,0.95), rgba(254,243,199,0.5), transparent)',
            }}
          />
        )}

        {/* 3D Gift Body */}
        <div
          className="relative -mt-1 overflow-hidden rounded-b-xl rounded-t-xs border"
          style={{
            width: dims.boxW,
            height: dims.boxH,
            background: palette.boxGradient,
            borderColor: palette.borderColor,
            boxShadow: `0 16px 28px -8px rgba(0, 0, 0, 0.55), 0 0 18px -2px ${palette.glowColor}, inset 0 2px 4px rgba(255,255,255,0.28)`,
          }}
        >
          {/* Vertical Ribbon */}
          <div
            className="absolute inset-y-0 left-1/2 -translate-x-1/2 shadow-xs"
            style={{ width: dims.ribbonW, background: palette.ribbonBg }}
          />
          {/* Horizontal Ribbon */}
          <div
            className="absolute inset-x-0 top-1/2 -translate-y-1/2 shadow-xs"
            style={{ height: Math.max(10, dims.ribbonW - 2), background: palette.ribbonBg }}
          />
          {/* Glossy 3D Highlight Sheen */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(115deg, rgba(255,255,255,0.26) 0%, transparent 42%, rgba(0,0,0,0.18) 100%)',
            }}
          />
        </div>
      </motion.div>
    </div>
  );

  if (!isInteractive) {
    return (
      <div className={`inline-flex items-center justify-center ${className}`} data-testid={testId}>
        {boxContent}
      </div>
    );
  }

  return (
    <motion.button
      type="button"
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      aria-label={label || 'Mở hộp quà Giáng Sinh'}
      data-testid={testId}
      whileHover={{ scale: 1.09, rotateY: 10 }}
      whileTap={{ scale: 0.92, rotateX: 10 }}
      transition={{ type: 'spring', stiffness: 360, damping: 20 }}
      className={`group relative inline-flex cursor-pointer items-center justify-center rounded-2xl p-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-emerald-950 ${className}`}
    >
      {boxContent}
    </motion.button>
  );
};
