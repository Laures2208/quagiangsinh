import React, { Component, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { addAfterEffect, Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import { WinterEnvironment } from './WinterEnvironment';
import { ChristmasTree3D } from './ChristmasTree3D';
import { AoiCharacter3D } from './AoiCharacter3D';
import { detectSoftwareWebGL } from './sceneUtils';
import {
  createInitialChoreographyState,
  type GiftChoreographyState,
  type GiftOpeningStage,
} from './sceneTypes';

interface WinterSceneCanvasProps {
  drawPhase: 'idle' | 'opening' | 'revealed';
  selectedGiftId: string | null;
  speechMessage: string;
  onSelectGift: (giftId: string) => void;
  onOpeningStageChange?: (stage: GiftOpeningStage) => void;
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
      }, 120);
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

const CameraAssistController: React.FC<{
  controlsRef: React.RefObject<React.ComponentRef<typeof OrbitControls> | null>;
  choreographyRef: React.MutableRefObject<GiftChoreographyState>;
  isSoftwareGl: boolean;
}> = ({ controlsRef, choreographyRef, isSoftwareGl }) => {
  const { camera } = useThree();

  useFrame((_, delta) => {
    const choreo = choreographyRef.current;
    if (!choreo.cameraAssistActive) return;
    if (choreo.stage !== 'walking' && choreo.stage !== 'picking' && choreo.stage !== 'opening') {
      return;
    }

    const dt = isSoftwareGl ? Math.min(delta, 0.35) : Math.min(delta, 0.1);
    const dampLambda = choreo.stage === 'walking' ? 2.8 : 4.2;

    camera.position.x = THREE.MathUtils.damp(
      camera.position.x,
      choreo.idealCamPos.x,
      dampLambda,
      dt
    );
    camera.position.y = THREE.MathUtils.damp(
      camera.position.y,
      choreo.idealCamPos.y,
      dampLambda,
      dt
    );
    camera.position.z = THREE.MathUtils.damp(
      camera.position.z,
      choreo.idealCamPos.z,
      dampLambda,
      dt
    );

    const controls = controlsRef.current;
    if (controls) {
      controls.target.x = THREE.MathUtils.damp(
        controls.target.x,
        choreo.idealCamTarget.x,
        dampLambda + 0.8,
        dt
      );
      controls.target.y = THREE.MathUtils.damp(
        controls.target.y,
        choreo.idealCamTarget.y,
        dampLambda + 0.8,
        dt
      );
      controls.target.z = THREE.MathUtils.damp(
        controls.target.z,
        choreo.idealCamTarget.z,
        dampLambda + 0.8,
        dt
      );
      if (isSoftwareGl) {
        camera.lookAt(controls.target);
      } else {
        controls.update();
      }
      camera.updateMatrixWorld(true);
      camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    }
  });

  return null;
};

export const WinterSceneCanvas: React.FC<WinterSceneCanvasProps> = ({
  drawPhase,
  selectedGiftId,
  speechMessage,
  onSelectGift,
  onOpeningStageChange,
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
  const orbitControlsRef = useRef<React.ComponentRef<typeof OrbitControls> | null>(null);
  const cameraRef = useRef<THREE.Camera | null>(null);
  const choreographyRef = useRef<GiftChoreographyState>(createInitialChoreographyState());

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

  useEffect(() => {
    if (drawPhase === 'idle') {
      const choreo = choreographyRef.current;
      choreo.stage = 'idle';
      choreo.stageElapsed = 0;
      choreo.selectedGiftId = null;
      choreo.cameraAssistActive = false;
    }
  }, [drawPhase]);

  const handleOrbitStart = () => {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
    choreographyRef.current.cameraAssistActive = false;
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

  const handleSelectGiftFromTree = (
    giftId: string,
    worldPos?: THREE.Vector3,
    treeRotationY = 0
  ) => {
    const choreo = choreographyRef.current;
    const origin = worldPos ?? new THREE.Vector3(1.4, 0.3, 1.4);

    choreo.selectedGiftId = giftId;
    choreo.treeFrozenRotationY = treeRotationY;
    choreo.giftOriginWorld.copy(origin);
    choreo.giftCurrentWorld.copy(origin);

    const radLen = Math.hypot(origin.x, origin.z);
    const dirX = radLen > 0.05 ? origin.x / radLen : 0.707;
    const dirZ = radLen > 0.05 ? origin.z / radLen : 0.707;

    if (origin.y >= 0.75) {
      // Hanging tree gift glides softly outward to the snow edge within Snowman's reach
      choreo.giftRestWorld.set(dirX * 2.18, 0.05, dirZ * 2.18);
      choreo.snowmanTargetWorld.set(dirX * 3.06, 0, dirZ * 3.06);
    } else {
      choreo.giftRestWorld.copy(origin);
      const targetRadius = Math.max(radLen + 0.88, 2.55);
      choreo.snowmanTargetWorld.set(dirX * targetRadius, 0, dirZ * targetRadius);
    }

    const facingRotY = Math.atan2(
      choreo.giftRestWorld.x - choreo.snowmanTargetWorld.x,
      choreo.giftRestWorld.z - choreo.snowmanTargetWorld.z
    );
    choreo.giftFacingRotY = facingRotY;

    choreo.giftHoldWorld.set(
      choreo.snowmanTargetWorld.x + Math.sin(facingRotY) * 0.74,
      1.12,
      choreo.snowmanTargetWorld.z + Math.cos(facingRotY) * 0.74
    );

    choreo.snowmanStartWorld.copy(choreo.snowmanCurrentWorld);

    // Frame Snowman & gift at a 3/4 angle closest to the current camera azimuth
    const midX = (choreo.snowmanTargetWorld.x + choreo.giftHoldWorld.x) * 0.5;
    const midZ = (choreo.snowmanTargetWorld.z + choreo.giftHoldWorld.z) * 0.5;
    choreo.idealCamTarget.set(midX, 1.42, midZ);

    const baseAngle = Math.atan2(dirZ, dirX);
    const camPos = cameraRef.current?.position;
    const curCamAngle = camPos
      ? Math.atan2(camPos.z - midZ, camPos.x - midX)
      : Math.atan2(10.6, 0.85);
    const optA = baseAngle + 1.72;
    const optB = baseAngle - 1.72;
    const diffA = Math.abs(Math.atan2(Math.sin(optA - curCamAngle), Math.cos(optA - curCamAngle)));
    const diffB = Math.abs(Math.atan2(Math.sin(optB - curCamAngle), Math.cos(optB - curCamAngle)));
    const chosenCamAngle = diffA <= diffB ? optA : optB;
    const camDist = isNarrowViewport ? 8.8 : 7.5;
    const camY = isNarrowViewport ? 3.25 : 2.8;

    choreo.idealCamPos.set(
      midX + Math.cos(chosenCamAngle) * camDist,
      camY,
      midZ + Math.sin(chosenCamAngle) * camDist
    );
    choreo.cameraAssistActive = true;
    choreo.stage = 'walking';
    choreo.stageElapsed = 0;

    onOpeningStageChange?.('walking');
    onSelectGift(giftId);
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
          dpr={isSoftwareGl ? 0.65 : [1, 2]}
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
          onCreated={({ gl, camera }) => {
            cameraRef.current = camera;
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
          <CameraAssistController
            controlsRef={orbitControlsRef}
            choreographyRef={choreographyRef}
            isSoftwareGl={isSoftwareGl}
          />

          <WinterEnvironment isSoftwareGl={isSoftwareGl} />

          <ChristmasTree3D
            isSoftwareGl={isSoftwareGl}
            isInteractive={drawPhase === 'idle'}
            isUserInteracting={isUserInteracting}
            selectedGiftId={selectedGiftId}
            drawPhase={drawPhase}
            choreographyRef={choreographyRef}
            onSelectGift={handleSelectGiftFromTree}
            onGiftHoverChange={handleGiftHoverChange}
          />

          <AoiCharacter3D
            isSoftwareGl={isSoftwareGl}
            isCelebrating={drawPhase === 'revealed'}
            bubbleRef={bubbleRef}
            choreographyRef={choreographyRef}
            onStageChange={onOpeningStageChange}
          />

          <OrbitControls
            ref={orbitControlsRef}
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
