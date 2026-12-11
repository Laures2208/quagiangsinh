import React, { Component, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { addAfterEffect, Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import { WinterEnvironment } from './WinterEnvironment';
import { ChristmasTree3D } from './ChristmasTree3D';
import { Snowman3D } from './Snowman3D';
import { detectSoftwareWebGL } from './sceneUtils';

interface WinterSceneCanvasProps {
  drawPhase: 'idle' | 'opening' | 'revealed';
  selectedGiftId: string | null;
  speechMessage: string;
  onSelectGift: (giftId: string) => void;
  onGiftHoverSound?: () => void;
}

interface CanvasErrorBoundaryState {
  hasError: boolean;
}

class CanvasErrorBoundary extends Component<
  { children: React.ReactNode },
  CanvasErrorBoundaryState
> {
  state: CanvasErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): CanvasErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full w-full items-center justify-center bg-[#081933] p-6 text-center text-white">
          <div className="max-w-md rounded-2xl border border-white/20 bg-[#0D2547] p-6 shadow-xl">
            <h2 className="font-display text-xl font-bold text-amber-200">
              Không thể khởi tạo khung cảnh 3D
            </h2>
            <p className="mt-2 text-sm text-sky-100/85">
              Trình duyệt của bạn đang tạm hạn chế tăng tốc đồ họa WebGL. Vui lòng tải lại trang hoặc thử trình duyệt khác.
            </p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

/**
 * In headless / SwiftShader software WebGL environments, an unpaced 60fps
 * requestAnimationFrame loop starves the main thread. Using frameloop="demand"
 * paired with after-draw pacing keeps animations smooth at ~11fps while
 * ensuring UI clicks and screenshots remain instantaneous.
 */
const SoftwareLoopPacer: React.FC<{ enabled: boolean }> = ({ enabled }) => {
  const { gl, invalidate } = useThree();

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let timerId: number | null = null;

    const scheduleNext = () => {
      if (!active || timerId !== null) return;
      timerId = window.setTimeout(() => {
        timerId = null;
        if (active) {
          invalidate();
        }
      }, 85);
    };

    const unsubAfter = addAfterEffect(() => {
      const ctx = gl.getContext() as WebGL2RenderingContext | WebGLRenderingContext | null;
      if (ctx && 'fenceSync' in ctx && typeof ctx.fenceSync === 'function') {
        const sync = ctx.fenceSync(ctx.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (sync) {
          ctx.flush();
          ctx.deleteSync(sync);
        }
      }
      scheduleNext();
    });

    scheduleNext();

    return () => {
      active = false;
      unsubAfter();
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
    };
  }, [enabled, gl, invalidate]);

  return null;
};

const ResponsiveCameraSync: React.FC<{
  position: [number, number, number];
  fov: number;
  isNarrow: boolean;
}> = ({ position, fov, isNarrow }) => {
  const { camera, invalidate } = useThree();
  const prevNarrowRef = useRef(isNarrow);

  useEffect(() => {
    if (prevNarrowRef.current === isNarrow) return;
    prevNarrowRef.current = isNarrow;
    camera.position.set(position[0], position[1], position[2]);
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    invalidate();
  }, [camera, fov, invalidate, isNarrow, position]);

  return null;
};

export const WinterSceneCanvas: React.FC<WinterSceneCanvasProps> = ({
  drawPhase,
  selectedGiftId,
  speechMessage,
  onSelectGift,
  onGiftHoverSound,
}) => {
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);
  const [contextLost, setContextLost] = useState(false);
  const [isNarrowViewport, setIsNarrowViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const [isUserInteracting, setIsUserInteracting] = useState(false);
  const cleanupListenersRef = useRef<(() => void) | null>(null);
  const resumeTimerRef = useRef<number | null>(null);
  const bubbleRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleResize = () => {
      setIsNarrowViewport(window.innerWidth < 640);
    };
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      cleanupListenersRef.current?.();
      if (resumeTimerRef.current !== null) {
        window.clearTimeout(resumeTimerRef.current);
      }
    };
  }, []);

  const handleOrbitStart = () => {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
    setIsUserInteracting(true);
  };

  const handleOrbitEnd = () => {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
    }
    resumeTimerRef.current = window.setTimeout(() => {
      resumeTimerRef.current = null;
      setIsUserInteracting(false);
    }, 1100);
  };

  const initialCamera = useMemo<{
    position: [number, number, number];
    fov: number;
    target: [number, number, number];
  }>(() => {
    if (isNarrowViewport) {
      return {
        position: [1.05, 3.3, 14.6],
        fov: 54,
        target: [1.05, 2.3, 0],
      };
    }
    return {
      position: [0.85, 3.15, 10.6],
      fov: 46,
      target: [0.85, 2.25, 0],
    };
  }, [isNarrowViewport]);

  const handleGiftHoverChange = (hovered: boolean) => {
    if (hovered) {
      onGiftHoverSound?.();
    }
  };

  if (contextLost) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#081933] p-6 text-center text-white">
        <div className="max-w-md rounded-2xl border border-white/20 bg-[#0D2547] p-6 shadow-xl">
          <h2 className="font-display text-xl font-bold text-amber-200">
            Ngữ cảnh đồ họa 3D đã tạm ngắt
          </h2>
          <p className="mt-2 text-sm text-sky-100/85">
            Đang khôi phục khu rừng Giáng Sinh 3D, hoặc bạn có thể tải lại trang nếu khung hình không tự hiện lại.
          </p>
        </div>
      </div>
    );
  }

  return (
    <CanvasErrorBoundary>
      <div className="relative h-full w-full touch-none select-none overflow-hidden">
        <Canvas
          dpr={isSoftwareGl ? 1 : [1, 2]}
          shadows={isSoftwareGl ? false : 'soft'}
          frameloop={isSoftwareGl ? 'demand' : 'always'}
          camera={{
            position: initialCamera.position,
            fov: initialCamera.fov,
            near: 0.2,
            far: 120,
          }}
          gl={{
            antialias: !isSoftwareGl,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.12,
          }}
          onCreated={({ gl }) => {
            const canvas = gl.domElement;
            const onLost = (e: Event) => {
              e.preventDefault();
              setContextLost(true);
            };
            const onRestored = () => {
              setContextLost(false);
            };
            canvas.addEventListener('webglcontextlost', onLost);
            canvas.addEventListener('webglcontextrestored', onRestored);
            cleanupListenersRef.current?.();
            cleanupListenersRef.current = () => {
              canvas.removeEventListener('webglcontextlost', onLost);
              canvas.removeEventListener('webglcontextrestored', onRestored);
            };
          }}
        >
          <SoftwareLoopPacer enabled={isSoftwareGl} />
          <ResponsiveCameraSync
            position={initialCamera.position}
            fov={initialCamera.fov}
            isNarrow={isNarrowViewport}
          />

          <WinterEnvironment isSoftwareGl={isSoftwareGl} />

          <ChristmasTree3D
            isSoftwareGl={isSoftwareGl}
            isInteractive={drawPhase === 'idle'}
            isUserInteracting={isUserInteracting}
            selectedGiftId={selectedGiftId}
            drawPhase={drawPhase}
            onSelectGift={onSelectGift}
            onGiftHoverChange={handleGiftHoverChange}
          />

          <Snowman3D
            isSoftwareGl={isSoftwareGl}
            isCelebrating={drawPhase === 'revealed'}
            bubbleRef={bubbleRef}
          />

          <OrbitControls
            makeDefault
            target={initialCamera.target}
            enablePan={false}
            enableDamping={!isSoftwareGl}
            dampingFactor={0.06}
            rotateSpeed={0.85}
            minDistance={5.2}
            maxDistance={19}
            minPolarAngle={0.35}
            maxPolarAngle={Math.PI / 2 - 0.08}
            onStart={handleOrbitStart}
            onEnd={handleOrbitEnd}
          />

          {!isSoftwareGl && (
            <EffectComposer multisampling={0}>
              <Bloom
                mipmapBlur
                luminanceThreshold={1.06}
                intensity={0.85}
                radius={0.68}
              />
            </EffectComposer>
          )}
        </Canvas>

        {/* Sleek Frosted-Glass Snowman Greeting Bubble */}
        <div
          ref={bubbleRef}
          data-testid="snowman-speech-bubble"
          role="status"
          aria-live="polite"
          style={{
            transform: isNarrowViewport
              ? 'translate3d(130px, 190px, 0)'
              : 'translate3d(780px, 210px, 0)',
          }}
          className={`pointer-events-none absolute top-0 left-0 z-10 w-48 rounded-2xl border border-amber-200/50 px-3.5 py-2.5 text-center text-xs leading-snug font-medium text-white shadow-[0_18px_42px_rgba(2,8,24,0.65)] ring-1 ring-inset ring-white/20 transition-opacity duration-200 will-change-transform sm:w-64 sm:px-4 sm:py-3 sm:text-sm ${
            isSoftwareGl ? 'bg-[#0C213E]/94' : 'bg-[#0C213E]/72 backdrop-blur-md'
          }`}
        >
          <span>{speechMessage}</span>
          <div
            aria-hidden="true"
            className={`absolute -bottom-2 left-1/2 h-3.5 w-3.5 -translate-x-1/2 rotate-45 border-r border-b border-amber-200/50 ${
              isSoftwareGl ? 'bg-[#0C213E]/94' : 'bg-[#0C213E]/80'
            }`}
          />
        </div>
      </div>
    </CanvasErrorBoundary>
  );
};
