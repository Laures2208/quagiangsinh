import React, { Component, Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { clone as cloneSkinnedScene } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { createContactShadowTexture } from './sceneUtils';
import type { GiftChoreographyState, GiftOpeningStage } from './sceneTypes';

const AOI_MODEL_URL = '/model/AoiT3.glb';

const WALK_DURATION = 1.25;
const PICK_DURATION = 0.85;
const OPEN_DURATION = 0.95;

const _projVec = new THREE.Vector3();
const _headAnchor = new THREE.Vector3();
const _box = new THREE.Box3();
const _meshBox = new THREE.Box3();
const _size = new THREE.Vector3();
const _center = new THREE.Vector3();

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function lerpAngle(current: number, target: number, alpha: number): number {
  const diff = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + diff * alpha;
}

interface AoiCharacter3DProps {
  isSoftwareGl: boolean;
  isCelebrating?: boolean;
  bubbleRef?: React.RefObject<HTMLDivElement | null>;
  choreographyRef: React.MutableRefObject<GiftChoreographyState>;
  onStageChange?: (stage: GiftOpeningStage) => void;
}

interface AoiModelErrorBoundaryState {
  hasError: boolean;
}

class AoiModelErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  AoiModelErrorBoundaryState
> {
  state: AoiModelErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): AoiModelErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

const AoiFallbackSilhouette: React.FC = () => (
  <group>
    <mesh position={[0, 0.95, 0]}>
      <capsuleGeometry args={[0.26, 1.0, 6, 12]} />
      <meshStandardMaterial color="#38BDF8" roughness={0.55} />
    </mesh>
    <mesh position={[0, 1.82, 0]}>
      <sphereGeometry args={[0.22, 16, 16]} />
      <meshStandardMaterial color="#FDE68A" roughness={0.55} />
    </mesh>
  </group>
);

interface AoiGLBContentProps {
  isSoftwareGl: boolean;
  isCelebrating: boolean;
  choreographyRef: React.MutableRefObject<GiftChoreographyState>;
  headAnchorHeightRef: React.MutableRefObject<number>;
}

const AoiGLBContent: React.FC<AoiGLBContentProps> = ({
  isSoftwareGl,
  isCelebrating,
  choreographyRef,
  headAnchorHeightRef,
}) => {
  const gltf = useGLTF(AOI_MODEL_URL);
  const normGroupRef = useRef<THREE.Group | null>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const standbyActionRef = useRef<THREE.AnimationAction | null>(null);
  const idleShowActionRef = useRef<THREE.AnimationAction | null>(null);
  const activeClipModeRef = useRef<'standby' | 'idleshow'>('standby');

  const clonedScene = useMemo(() => {
    const clone = cloneSkinnedScene(gltf.scene);

    clone.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = !isSoftwareGl;
        obj.receiveShadow = !isSoftwareGl;
        // SkinnedMesh bind-pose bounds can be tiny before bone matrices apply
        obj.frustumCulled = false;

        const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
        materials.forEach((mat) => {
          if (!mat) return;
          const name = mat.name || '';
          const isVfx = /Touming|liuguang/i.test(name);
          const isHair = /Hair/i.test(name);

          if (mat instanceof THREE.MeshStandardMaterial) {
            if (isVfx) {
              mat.transparent = true;
              mat.depthWrite = false;
              if (/liuguang/i.test(name)) {
                mat.emissive = new THREE.Color('#38BDF8');
                mat.emissiveIntensity = 0.85;
              }
            } else if (isHair) {
              mat.transparent = false;
              mat.alphaTest = 0.35;
              mat.depthWrite = true;
            } else {
              // Opaque body/skin/face/weapon materials exported with BLEND alphaMode
              mat.transparent = false;
              mat.alphaTest = 0.25;
              mat.depthWrite = true;
            }
            mat.roughness = Math.max(mat.roughness ?? 0.45, 0.42);
            mat.envMapIntensity = 0.9;
            mat.needsUpdate = true;
          }
        });
      }
    });

    return clone;
  }, [gltf.scene, isSoftwareGl]);

  // Bind embedded GLTF skeletal animations + normalize scale & ground offset
  useLayoutEffect(() => {
    const mixer = new THREE.AnimationMixer(clonedScene);
    mixerRef.current = mixer;

    const clips = gltf.animations || [];
    const idleShowClip =
      clips.find((c) => /Idleshow/i.test(c.name) && c.tracks.length > 20) ??
      clips.find((c) => /Standby/i.test(c.name) && c.tracks.length > 20) ??
      clips.find((c) => c.tracks.length > 20) ??
      clips[0];
    const standbyClip = clips.find((c) => /Standby/i.test(c.name) && c.tracks.length > 20);

    if (idleShowClip) {
      const action = mixer.clipAction(idleShowClip);
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.play();
      standbyActionRef.current = action;
    }
    if (standbyClip && standbyClip !== idleShowClip) {
      const action = mixer.clipAction(standbyClip);
      action.setLoop(THREE.LoopRepeat, Infinity);
      idleShowActionRef.current = action;
    }

    // Reset normalization transform before measuring posed world bounds
    const normGroup = normGroupRef.current;
    if (normGroup) {
      normGroup.scale.setScalar(1);
      normGroup.position.set(0, 0, 0);
      normGroup.updateMatrixWorld(true);
    }

    // Advance one tiny step so bone matrices reflect the posed stance before measuring bounds
    mixer.update(0.06);
    clonedScene.updateMatrixWorld(true);

    _box.makeEmpty();
    clonedScene.traverse((obj) => {
      if (obj instanceof THREE.SkinnedMesh) {
        obj.computeBoundingBox();
        if (obj.boundingBox) {
          _meshBox.copy(obj.boundingBox).applyMatrix4(obj.matrixWorld);
          _box.union(_meshBox);
        }
      } else if (obj instanceof THREE.Mesh && obj.geometry) {
        obj.geometry.computeBoundingBox();
        if (obj.geometry.boundingBox) {
          _meshBox.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);
          _box.union(_meshBox);
        }
      }
    });

    if (normGroup && !_box.isEmpty()) {
      _box.getSize(_size);
      _box.getCenter(_center);
      const rawHeight = Math.max(_size.y, 0.0001);
      const targetHeight = 2.55;
      const scale = targetHeight / rawHeight;

      normGroup.scale.setScalar(scale);
      normGroup.position.set(
        -_center.x * scale,
        -_box.min.y * scale,
        -_center.z * scale
      );
      headAnchorHeightRef.current = targetHeight + 0.28;
    }

    return () => {
      mixer.stopAllAction();
      mixerRef.current = null;
      standbyActionRef.current = null;
      idleShowActionRef.current = null;
    };
  }, [clonedScene, gltf.animations, headAnchorHeightRef]);

  // Smoothly crossfade if celebrating when a distinct secondary clip is needed
  useEffect(() => {
    const primary = standbyActionRef.current;
    if (!primary) return;
    activeClipModeRef.current = isCelebrating ? 'idleshow' : 'standby';
  }, [choreographyRef, isCelebrating]);

  useFrame((_, delta) => {
    const dt = isSoftwareGl ? Math.min(delta, 0.35) : Math.min(delta, 0.1);
    mixerRef.current?.update(dt);
  });

  return (
    <group ref={normGroupRef}>
      <primitive object={clonedScene} />
    </group>
  );
};

export const AoiCharacter3D: React.FC<AoiCharacter3DProps> = ({
  isSoftwareGl,
  isCelebrating = false,
  bubbleRef,
  choreographyRef,
  onStageChange,
}) => {
  const worldGroupRef = useRef<THREE.Group | null>(null);
  const rootRef = useRef<THREE.Group | null>(null);
  const burstLightRef = useRef<THREE.PointLight | null>(null);
  const headAnchorHeightRef = useRef(2.45);
  const onStageChangeRef = useRef(onStageChange);
  onStageChangeRef.current = onStageChange;
  const contactShadowTex = useMemo(() => createContactShadowTexture(), []);

  useLayoutEffect(() => {
    if (worldGroupRef.current) {
      worldGroupRef.current.position.copy(choreographyRef.current.snowmanCurrentWorld);
      worldGroupRef.current.rotation.y = choreographyRef.current.snowmanCurrentRotY;
    }
  }, [choreographyRef]);

  useEffect(() => {
    return () => {
      contactShadowTex.dispose();
    };
  }, [contactShadowTex]);

  const { camera, size } = useThree();

  useFrame((state, delta) => {
    const dt = isSoftwareGl ? Math.min(delta, 0.35) : Math.min(delta, 0.1);
    const elapsed = state.clock.elapsedTime;
    const choreo = choreographyRef.current;

    let rootY = 0;
    let rootRotZ = 0;
    let rootRotX = 0;

    if (choreo.stage === 'walking') {
      choreo.stageElapsed += dt;
      const p = Math.min(choreo.stageElapsed / WALK_DURATION, 1);
      const eased = easeInOutCubic(p);

      // Walk smoothly along the snow perimeter around the tree center (zero clipping)
      const startA = Math.atan2(choreo.snowmanStartWorld.z, choreo.snowmanStartWorld.x);
      const targetA = Math.atan2(choreo.snowmanTargetWorld.z, choreo.snowmanTargetWorld.x);
      const dA = Math.atan2(Math.sin(targetA - startA), Math.cos(targetA - startA));
      const startR = Math.hypot(choreo.snowmanStartWorld.x, choreo.snowmanStartWorld.z);
      const targetR = Math.hypot(choreo.snowmanTargetWorld.x, choreo.snowmanTargetWorld.z);
      const arcBump = Math.sin(p * Math.PI) * (Math.abs(dA) > 0.65 ? 1.45 : 0.75);
      const curR = Math.max(THREE.MathUtils.lerp(startR, targetR, eased) + arcBump, 3.05);
      const curA = startA + dA * eased;
      const nextX = Math.cos(curA) * curR;
      const nextZ = Math.sin(curA) * curR;

      const vx = nextX - choreo.snowmanCurrentWorld.x;
      const vz = nextZ - choreo.snowmanCurrentWorld.z;
      if (p < 0.82 && Math.hypot(vx, vz) > 0.002) {
        const travelYaw = Math.atan2(vx, vz);
        choreo.snowmanCurrentRotY = lerpAngle(
          choreo.snowmanCurrentRotY,
          travelYaw,
          Math.min(1, dt * 11)
        );
      } else {
        choreo.snowmanCurrentRotY = lerpAngle(
          choreo.snowmanCurrentRotY,
          choreo.giftFacingRotY,
          Math.min(1, dt * 13)
        );
      }

      choreo.snowmanCurrentWorld.set(nextX, 0, nextZ);
      choreo.giftCurrentWorld.lerpVectors(choreo.giftOriginWorld, choreo.giftRestWorld, eased);

      const stride = p * Math.PI * 6;
      rootY = Math.abs(Math.sin(stride)) * 0.075;
      rootRotZ = Math.sin(stride) * 0.038;
      rootRotX = 0.08;

      if (p >= 1) {
        choreo.snowmanCurrentWorld.copy(choreo.snowmanTargetWorld);
        choreo.giftCurrentWorld.copy(choreo.giftRestWorld);
        choreo.stage = 'picking';
        choreo.stageElapsed = 0;
        onStageChangeRef.current?.('picking');
      }
    } else if (choreo.stage === 'picking') {
      choreo.stageElapsed += dt;
      const p = Math.min(choreo.stageElapsed / PICK_DURATION, 1);

      choreo.snowmanCurrentRotY = lerpAngle(
        choreo.snowmanCurrentRotY,
        choreo.giftFacingRotY,
        Math.min(1, dt * 14)
      );

      const reachFactor = Math.sin(Math.min(p / 0.45, 1) * Math.PI);
      rootRotX = reachFactor * 0.14;

      const liftP = THREE.MathUtils.clamp((p - 0.18) / 0.82, 0, 1);
      const liftEased = easeOutCubic(liftP);
      choreo.giftCurrentWorld.lerpVectors(choreo.giftRestWorld, choreo.giftHoldWorld, liftEased);
      choreo.giftCurrentWorld.y += Math.sin(liftP * Math.PI) * 0.16;
      rootY = Math.sin(liftP * Math.PI) * 0.045;

      if (p >= 1) {
        choreo.giftCurrentWorld.copy(choreo.giftHoldWorld);
        choreo.stage = 'opening';
        choreo.stageElapsed = 0;
        onStageChangeRef.current?.('opening');
      }
    } else if (choreo.stage === 'opening') {
      choreo.stageElapsed += dt;
      const p = Math.min(choreo.stageElapsed / OPEN_DURATION, 1);

      choreo.snowmanCurrentRotY = lerpAngle(
        choreo.snowmanCurrentRotY,
        choreo.giftFacingRotY,
        Math.min(1, dt * 14)
      );
      choreo.giftCurrentWorld.copy(choreo.giftHoldWorld);

      rootY = Math.abs(Math.sin(p * Math.PI * 3)) * 0.055;
      rootRotX = -0.04 * Math.sin(p * Math.PI);

      if (p >= 1) {
        choreo.stage = 'revealed';
        choreo.stageElapsed = 0;
        choreo.cameraAssistActive = false;
        onStageChangeRef.current?.('revealed');
      }
    } else if (choreo.stage === 'revealed') {
      choreo.snowmanCurrentRotY = lerpAngle(
        choreo.snowmanCurrentRotY,
        choreo.giftFacingRotY,
        Math.min(1, dt * 8)
      );
      if (choreo.selectedGiftId) {
        choreo.giftCurrentWorld.copy(choreo.giftHoldWorld);
      }

      rootY = Math.max(0, Math.sin(elapsed * 3.8) * 0.045);
      rootRotZ = Math.sin(elapsed * 2.1) * 0.02;
    } else {
      choreo.snowmanCurrentWorld.x = THREE.MathUtils.damp(
        choreo.snowmanCurrentWorld.x,
        3.05,
        6,
        dt
      );
      choreo.snowmanCurrentWorld.z = THREE.MathUtils.damp(
        choreo.snowmanCurrentWorld.z,
        0.72,
        6,
        dt
      );
      choreo.snowmanCurrentRotY = lerpAngle(
        choreo.snowmanCurrentRotY,
        -0.45,
        Math.min(1, dt * 6)
      );

      const bobSpeed = isCelebrating ? 3.8 : 1.7;
      const bobAmp = isCelebrating ? 0.045 : 0.015;
      rootY = Math.max(0, Math.sin(elapsed * bobSpeed) * bobAmp);
      rootRotZ = Math.sin(elapsed * 1.1) * 0.014;
    }

    if (worldGroupRef.current) {
      worldGroupRef.current.position.copy(choreo.snowmanCurrentWorld);
      worldGroupRef.current.rotation.y = choreo.snowmanCurrentRotY;
    }

    if (rootRef.current) {
      rootRef.current.position.y = rootY;
      rootRef.current.rotation.z = THREE.MathUtils.damp(rootRef.current.rotation.z, rootRotZ, 12, dt);
      rootRef.current.rotation.x = THREE.MathUtils.damp(rootRef.current.rotation.x, rootRotX, 12, dt);
    }

    if (burstLightRef.current) {
      const targetLight =
        choreo.stage === 'opening'
          ? 5.2
          : choreo.stage === 'revealed'
            ? 2.8
            : choreo.stage === 'picking'
              ? 1.4
              : 0;
      burstLightRef.current.intensity = THREE.MathUtils.damp(
        burstLightRef.current.intensity,
        targetLight,
        10,
        dt
      );
    }

    const bubbleEl = bubbleRef?.current;
    if (bubbleEl) {
      _headAnchor.set(
        choreo.snowmanCurrentWorld.x,
        rootY + headAnchorHeightRef.current,
        choreo.snowmanCurrentWorld.z
      );
      _projVec.copy(_headAnchor).project(camera);
      const isInFront = _projVec.z <= 1;
      const bubbleW = bubbleEl.offsetWidth || 240;
      const bubbleH = bubbleEl.offsetHeight || 72;

      if (!isInFront) {
        bubbleEl.style.opacity = '0';
      } else {
        const rawX = (_projVec.x * 0.5 + 0.5) * size.width;
        const rawY = (-_projVec.y * 0.5 + 0.5) * size.height;

        const minX = bubbleW / 2 + 12;
        const maxX = Math.max(minX, size.width - bubbleW / 2 - 12);
        const clampedX = Math.min(Math.max(rawX, minX), maxX);

        const minY = bubbleH + 74;
        const maxY = Math.max(minY, size.height - 84);
        const clampedY = Math.min(Math.max(rawY, minY), maxY);

        bubbleEl.style.opacity = '1';
        bubbleEl.style.transform = `translate3d(${(clampedX - bubbleW / 2).toFixed(1)}px, ${(
          clampedY - bubbleH
        ).toFixed(1)}px, 0)`;
      }
    }
  });

  return (
    <group ref={worldGroupRef}>
      {/* Dedicated soft key light so Aoi's face & outfit shine brightly under winter night sky */}
      <pointLight
        position={[0.45, 2.25, 1.45]}
        color="#FFF5E6"
        intensity={2.1}
        distance={5.8}
        decay={1.5}
      />

      {/* Pre-mounted warm golden glow for the gift held in front of Aoi */}
      <pointLight
        ref={burstLightRef}
        position={[0, 1.48, 0.74]}
        color="#FCD34D"
        intensity={0}
        distance={6}
        decay={1.6}
      />

      {/* Grounded Contact Shadow Disc */}
      <mesh position={[0, 0.036, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.85, 28]} />
        <meshBasicMaterial
          map={contactShadowTex}
          transparent
          opacity={0.65}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-3}
          polygonOffsetUnits={-3}
        />
      </mesh>

      <group ref={rootRef}>
        <AoiModelErrorBoundary fallback={<AoiFallbackSilhouette />}>
          <Suspense fallback={<AoiFallbackSilhouette />}>
            <AoiGLBContent
              isSoftwareGl={isSoftwareGl}
              isCelebrating={isCelebrating}
              choreographyRef={choreographyRef}
              headAnchorHeightRef={headAnchorHeightRef}
            />
          </Suspense>
        </AoiModelErrorBoundary>
      </group>
    </group>
  );
};

useGLTF.preload(AOI_MODEL_URL);
