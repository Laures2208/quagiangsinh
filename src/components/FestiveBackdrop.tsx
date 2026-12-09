import React from 'react';

interface SnowflakeSpec {
  id: number;
  left: string;
  size: number;
  opacity: number;
  duration: string;
  delay: string;
  drift: string;
}

const SNOWFLAKES: SnowflakeSpec[] = Array.from({ length: 20 }, (_, idx) => {
  const seed = idx * 137.5;
  return {
    id: idx,
    left: `${(seed % 96) + 2}%`,
    size: 3 + (idx % 4) * 1.5,
    opacity: 0.4 + (idx % 4) * 0.15,
    duration: `${10 + (idx % 6) * 2.2}s`,
    delay: `${-((idx * 1.9) % 14)}s`,
    drift: `${(idx % 2 === 0 ? 1 : -1) * (16 + (idx % 4) * 8)}px`,
  };
});

const FAIRY_BULB_COLORS = [
  { fill: '#F59E0B', glow: 'rgba(245, 158, 11, 0.75)' },
  { fill: '#EF4444', glow: 'rgba(239, 68, 68, 0.75)' },
  { fill: '#22C55E', glow: 'rgba(34, 197, 94, 0.7)' },
  { fill: '#FEF3C7', glow: 'rgba(254, 243, 199, 0.8)' },
];

const FAIRY_BULBS = Array.from({ length: 16 }, (_, idx) => ({
  id: idx,
  leftPercent: 3 + idx * 6.25,
  dropPx: 10 + Math.sin(idx * 0.85) * 6,
  color: FAIRY_BULB_COLORS[idx % FAIRY_BULB_COLORS.length],
  duration: `${2.0 + (idx % 4) * 0.5}s`,
  delay: `${(idx * 0.25).toFixed(2)}s`,
}));

export const FestiveBackdrop: React.FC = () => {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Deep Winter Wonderland Gradient */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 85% 60% at 50% 0%, rgba(21, 128, 61, 0.32) 0%, transparent 62%), radial-gradient(ellipse 70% 45% at 50% 100%, rgba(153, 27, 27, 0.28) 0%, transparent 65%), linear-gradient(175deg, #031A13 0%, #063729 48%, #071921 100%)',
        }}
      />

      {/* Subtle warm starlight horizon shimmer */}
      <div
        className="absolute inset-x-0 top-0 h-56 opacity-45"
        style={{
          background:
            'radial-gradient(circle at 50% 0%, rgba(245, 158, 11, 0.16), transparent 68%)',
        }}
      />

      {/* Top Edge Twinkling Christmas Fairy Lights */}
      <div className="absolute inset-x-0 top-0 h-14 overflow-hidden">
        <svg
          className="h-8 w-full text-emerald-950/80"
          preserveAspectRatio="none"
          viewBox="0 0 1200 40"
          fill="none"
        >
          <path
            d="M0 4 Q 150 28, 300 8 T 600 10 T 900 10 T 1200 6"
            stroke="rgba(255,255,255,0.2)"
            strokeWidth="1.5"
          />
        </svg>
        {FAIRY_BULBS.map((bulb) => (
          <div
            key={bulb.id}
            className="animate-twinkle absolute top-0 flex flex-col items-center"
            style={
              {
                left: `${bulb.leftPercent}%`,
                transform: `translateY(${bulb.dropPx}px)`,
                '--twinkle-duration': bulb.duration,
                '--twinkle-delay': bulb.delay,
              } as React.CSSProperties
            }
          >
            <div className="h-1.5 w-1 rounded-t-xs bg-emerald-950/90" />
            <div
              className="h-3 w-2.5 rounded-full"
              style={{
                backgroundColor: bulb.color.fill,
                boxShadow: `0 0 10px 2px ${bulb.color.glow}`,
              }}
            />
          </div>
        ))}
      </div>

      {/* Continuous Falling Snowflakes */}
      {SNOWFLAKES.map((flake) => (
        <div
          key={flake.id}
          className="animate-snowfall absolute -top-4 rounded-full bg-white"
          style={
            {
              left: flake.left,
              width: `${flake.size}px`,
              height: `${flake.size}px`,
              boxShadow: '0 0 6px rgba(255, 255, 255, 0.6)',
              '--snow-opacity': flake.opacity,
              '--snow-duration': flake.duration,
              '--snow-delay': flake.delay,
              '--snow-drift': flake.drift,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
};
