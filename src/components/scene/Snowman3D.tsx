import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import {
  createCarrotTextures,
  createContactShadowTexture,
  createKnittedFabricTextures,
  createSnowPBRTextures,
} from './sceneUtils';
import type { GiftChoreographyState, GiftOpeningStage } from './sceneTypes';

interface Snowman3DProps {
  isSoftwareGl: boolean;
  isCelebrating?: boolean;
  bubbleRef?: React.RefObject<HTMLDivElement | null>;
  choreographyRef: React.MutableRefObject<GiftChoreographyState>;
  onStageChange?: (stage: GiftOpeningStage) => void;
}

const WALK_DURATION = 1.25;
const PICK_DURATION = 0.85;
const OPEN_DURATION = 0.95;

const _projVec = new THREE.Vector3();
const _headAnchor = new THREE.Vector3();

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

export const Snowman3D: React.FC<Snowman3DProps> = ({
  isSoftwareGl,
  isCelebrating = false,
  bubbleRef,
  choreographyRef,
  onStageChange,
}) => {
  const worldGroupRef = useRef<THREE.Group | null>(null);
  const rootRef = useRef<THREE.Group | null>(null);
  const leftArmRef = useRef<THREE.Group | null>(null);
  const rightArmRef = useRef<THREE.Group | null>(null);
  const burstLightRef = useRef<THREE.PointLight | null>(null);
  const contactShadowTex = useMemo(() => createContactShadowTexture(), []);
  const snowTex = useMemo(() => createSnowPBRTextures(2, 2), []);
  const scarfTex = useMemo(() => createKnittedFabricTextures('#C81E1E', '#881313'), []);
  const carrotTex = useMemo(() => createCarrotTextures(), []);

  useLayoutEffect(() => {
    if (worldGroupRef.current) {
      worldGroupRef.current.position.copy(choreographyRef.current.snowmanCurrentWorld);
      worldGroupRef.current.rotation.y = choreographyRef.current.snowmanCurrentRotY;
    }
  }, [choreographyRef]);

  useEffect(() => {
    return () => {
      contactShadowTex.dispose();
      snowTex.colorMap.dispose();
      snowTex.bumpMap.dispose();
      snowTex.roughnessMap.dispose();
      scarfTex.colorMap.dispose();
      scarfTex.bumpMap.dispose();
      carrotTex.colorMap.dispose();
      carrotTex.bumpMap.dispose();
    };
  }, [contactShadowTex, snowTex, scarfTex, carrotTex]);

  const { camera, size } = useThree();

  useFrame((state, delta) => {
    const dt = isSoftwareGl ? Math.min(delta, 0.35) : Math.min(delta, 0.1);
    const elapsed = state.clock.elapsedTime;
    const choreo = choreographyRef.current;

    let rootY = 0;
    let rootRotZ = 0;
    let rootRotX = 0;
    let leftArmRotZ = 0.55;
    let rightArmRotZ = -0.55;
    let leftArmRotY = 0;
    let rightArmRotY = 0;

    if (choreo.stage === 'walking') {
      choreo.stageElapsed += dt;
      const p = Math.min(choreo.stageElapsed / WALK_DURATION, 1);
      const eased = easeInOutCubic(p);

      // Walk smoothly along the snow perimeter around the tree center (no clipping)
      const startA = Math.atan2(choreo.snowmanStartWorld.z, choreo.snowmanStartWorld.x);
      const targetA = Math.atan2(choreo.snowmanTargetWorld.z, choreo.snowmanTargetWorld.x);
      const dA = Math.atan2(Math.sin(targetA - startA), Math.cos(targetA - startA));
      const startR = Math.hypot(choreo.snowmanStartWorld.x, choreo.snowmanStartWorld.z);
      const targetR = Math.hypot(choreo.snowmanTargetWorld.x, choreo.snowmanTargetWorld.z);
      const arcBump = Math.sin(p * Math.PI) * (Math.abs(dA) > 0.65 ? 0.85 : 0.35);
      const curR = THREE.MathUtils.lerp(startR, targetR, eased) + arcBump;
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
      rootY = Math.abs(Math.sin(stride)) * 0.09;
      rootRotZ = Math.sin(stride) * 0.068;
      leftArmRotZ = 0.42;
      rightArmRotZ = -0.42;
      leftArmRotY = Math.sin(stride) * 0.52;
      rightArmRotY = Math.sin(stride) * 0.52;

      if (p >= 1) {
        choreo.snowmanCurrentWorld.copy(choreo.snowmanTargetWorld);
        choreo.giftCurrentWorld.copy(choreo.giftRestWorld);
        choreo.stage = 'picking';
        choreo.stageElapsed = 0;
        onStageChange?.('picking');
      }
    } else if (choreo.stage === 'picking') {
      choreo.stageElapsed += dt;
      const p = Math.min(choreo.stageElapsed / PICK_DURATION, 1);
      const eased = easeOutCubic(p);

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

      rootY = Math.sin(liftP * Math.PI) * 0.055;
      leftArmRotY = THREE.MathUtils.lerp(0.55, 0.96, eased);
      rightArmRotY = THREE.MathUtils.lerp(-0.55, -0.96, eased);
      leftArmRotZ = THREE.MathUtils.lerp(0.32, 0.1, eased);
      rightArmRotZ = THREE.MathUtils.lerp(-0.32, -0.1, eased);

      if (p >= 1) {
        choreo.giftCurrentWorld.copy(choreo.giftHoldWorld);
        choreo.stage = 'opening';
        choreo.stageElapsed = 0;
        onStageChange?.('opening');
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

      rootY = Math.abs(Math.sin(p * Math.PI * 3)) * 0.07;
      rootRotX = -0.05 * Math.sin(p * Math.PI);
      leftArmRotY = 0.96 - Math.sin(p * Math.PI) * 0.24;
      rightArmRotY = -0.96 + Math.sin(p * Math.PI) * 0.24;
      leftArmRotZ = 0.1 - Math.sin(p * Math.PI) * 0.28;
      rightArmRotZ = -0.1 + Math.sin(p * Math.PI) * 0.28;

      if (p >= 1) {
        choreo.stage = 'revealed';
        choreo.stageElapsed = 0;
        choreo.cameraAssistActive = false;
        onStageChange?.('revealed');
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

      rootY = Math.max(0, Math.sin(elapsed * 4.2) * 0.065);
      rootRotZ = Math.sin(elapsed * 2.4) * 0.035;
      leftArmRotY = 0.85 + Math.sin(elapsed * 4.5) * 0.12;
      rightArmRotY = -0.85 - Math.sin(elapsed * 4.5) * 0.12;
      leftArmRotZ = 0.05 + Math.sin(elapsed * 5.2) * 0.18;
      rightArmRotZ = -0.05 - Math.sin(elapsed * 5.2) * 0.18;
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

      const bobSpeed = isCelebrating ? 4.2 : 1.7;
      const bobAmp = isCelebrating ? 0.065 : 0.02;
      rootY = Math.max(0, Math.sin(elapsed * bobSpeed) * bobAmp);
      rootRotZ = Math.sin(elapsed * 1.1) * 0.025;
      leftArmRotZ = 0.55 + Math.sin(elapsed * (isCelebrating ? 6 : 2.1)) * 0.14;
      rightArmRotZ = -0.55 - Math.sin(elapsed * (isCelebrating ? 6 : 2.1) + 0.8) * 0.16;
    }

    if (worldGroupRef.current) {
      worldGroupRef.current.position.copy(choreo.snowmanCurrentWorld);
      worldGroupRef.current.rotation.y = choreo.snowmanCurrentRotY;
    }

    if (rootRef.current) {
      rootRef.current.position.y = rootY;
      rootRef.current.rotation.z = rootRotZ;
      rootRef.current.rotation.x = THREE.MathUtils.damp(rootRef.current.rotation.x, rootRotX, 12, dt);
    }
    if (leftArmRef.current) {
      leftArmRef.current.rotation.z = THREE.MathUtils.damp(
        leftArmRef.current.rotation.z,
        leftArmRotZ,
        12,
        dt
      );
      leftArmRef.current.rotation.y = THREE.MathUtils.damp(
        leftArmRef.current.rotation.y,
        leftArmRotY,
        12,
        dt
      );
    }
    if (rightArmRef.current) {
      rightArmRef.current.rotation.z = THREE.MathUtils.damp(
        rightArmRef.current.rotation.z,
        rightArmRotZ,
        12,
        dt
      );
      rightArmRef.current.rotation.y = THREE.MathUtils.damp(
        rightArmRef.current.rotation.y,
        rightArmRotY,
        12,
        dt
      );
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
        rootY + 2.78,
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
      {/* Pre-mounted warm golden glow for the gift held in front of Snowman (zero shader recompile) */}
      <pointLight
        ref={burstLightRef}
        position={[0, 1.48, 0.74]}
        color="#FCD34D"
        intensity={0}
        distance={6}
        decay={1.6}
      />

      {/* Grounded Contact Shadow Disc */}
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.92, 28]} />
        <meshBasicMaterial map={contactShadowTex} transparent opacity={0.65} depthWrite={false} />
      </mesh>

      <group ref={rootRef}>
        {/* 1. Bottom Snowball (Crystalline Packed Snow) */}
        <mesh position={[0, 0.56, 0]} castShadow={!isSoftwareGl} receiveShadow={!isSoftwareGl}>
          <sphereGeometry args={[0.62, 24, 24]} />
          <meshPhysicalMaterial
            map={snowTex.colorMap}
            bumpMap={snowTex.bumpMap}
            bumpScale={0.025}
            roughnessMap={snowTex.roughnessMap}
            roughness={0.78}
            metalness={0.02}
            clearcoat={0.14}
            clearcoatRoughness={0.45}
            sheen={0.35}
            sheenColor="#DBEAFE"
          />
        </mesh>

        {/* 2. Middle Torso Snowball */}
        <mesh position={[0, 1.38, 0]} castShadow={!isSoftwareGl} receiveShadow={!isSoftwareGl}>
          <sphereGeometry args={[0.45, 24, 24]} />
          <meshPhysicalMaterial
            map={snowTex.colorMap}
            bumpMap={snowTex.bumpMap}
            bumpScale={0.022}
            roughnessMap={snowTex.roughnessMap}
            roughness={0.76}
            metalness={0.02}
            clearcoat={0.14}
            clearcoatRoughness={0.45}
            sheen={0.35}
            sheenColor="#DBEAFE"
          />
        </mesh>

        {/* 3. Glossy Anthracite Coal Chest Buttons */}
        {[1.52, 1.36, 1.2].map((y, idx) => (
          <mesh key={idx} position={[0, y, 0.43 - idx * 0.01]}>
            <sphereGeometry args={[0.04, 12, 12]} />
            <meshPhysicalMaterial color="#111827" roughness={0.18} metalness={0.08} clearcoat={0.85} />
          </mesh>
        ))}

        {/* 4. Head Snowball */}
        <mesh position={[0, 2.04, 0]} castShadow={!isSoftwareGl} receiveShadow={!isSoftwareGl}>
          <sphereGeometry args={[0.32, 24, 24]} />
          <meshPhysicalMaterial
            map={snowTex.colorMap}
            bumpMap={snowTex.bumpMap}
            bumpScale={0.02}
            roughnessMap={snowTex.roughnessMap}
            roughness={0.75}
            metalness={0.02}
            clearcoat={0.14}
            sheen={0.35}
            sheenColor="#DBEAFE"
          />
        </mesh>

        {/* 5. Glossy Coal Button Eyes */}
        <mesh position={[-0.1, 2.11, 0.29]}>
          <sphereGeometry args={[0.032, 12, 12]} />
          <meshPhysicalMaterial color="#0F172A" roughness={0.16} clearcoat={0.9} />
        </mesh>
        <mesh position={[0.1, 2.11, 0.29]}>
          <sphereGeometry args={[0.032, 12, 12]} />
          <meshPhysicalMaterial color="#0F172A" roughness={0.16} clearcoat={0.9} />
        </mesh>

        {/* 6. Organic Textured Orange Carrot Nose */}
        <mesh position={[0, 2.03, 0.4]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.045, 0.24, 12]} />
          <meshStandardMaterial
            map={carrotTex.colorMap}
            bumpMap={carrotTex.bumpMap}
            bumpScale={0.018}
            roughness={0.68}
          />
        </mesh>

        {/* 7. Cheerful Smile Pebbles */}
        {[-0.09, -0.045, 0, 0.045, 0.09].map((x, idx) => (
          <mesh
            key={idx}
            position={[x, 1.93 + Math.abs(x) * 0.28, 0.305 - Math.abs(x) * 0.15]}
          >
            <sphereGeometry args={[0.016, 8, 8]} />
            <meshPhysicalMaterial color="#1E293B" roughness={0.22} clearcoat={0.7} />
          </mesh>
        ))}

        {/* 8. Knitted Crimson Wool Scarf Collar & Hanging Tail */}
        <mesh position={[0, 1.76, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.29, 0.068, 12, 24]} />
          <meshPhysicalMaterial
            map={scarfTex.colorMap}
            bumpMap={scarfTex.bumpMap}
            bumpScale={0.028}
            roughness={0.92}
            sheen={0.75}
            sheenRoughness={0.7}
            sheenColor="#FCA5A5"
          />
        </mesh>
        <mesh position={[0.2, 1.56, 0.24]} rotation={[0.25, 0.2, -0.25]}>
          <boxGeometry args={[0.11, 0.38, 0.05]} />
          <meshPhysicalMaterial
            map={scarfTex.colorMap}
            bumpMap={scarfTex.bumpMap}
            bumpScale={0.028}
            roughness={0.92}
            sheen={0.75}
            sheenRoughness={0.7}
            sheenColor="#FCA5A5"
          />
        </mesh>

        {/* 9. Classic Felt Black Top Hat with Knitted Red Band */}
        <group position={[0, 2.31, 0]} rotation={[-0.04, 0, 0.06]}>
          <mesh position={[0, 0, 0]} castShadow={!isSoftwareGl}>
            <cylinderGeometry args={[0.38, 0.38, 0.045, 22]} />
            <meshPhysicalMaterial
              color="#111827"
              roughness={0.86}
              sheen={0.5}
              sheenColor="#94A3B8"
            />
          </mesh>
          <mesh position={[0, 0.055, 0]}>
            <cylinderGeometry args={[0.25, 0.25, 0.065, 22]} />
            <meshPhysicalMaterial
              map={scarfTex.colorMap}
              bumpMap={scarfTex.bumpMap}
              bumpScale={0.02}
              roughness={0.88}
              sheen={0.7}
              sheenColor="#FCA5A5"
            />
          </mesh>
          <mesh position={[0, 0.23, 0]} castShadow={!isSoftwareGl}>
            <cylinderGeometry args={[0.24, 0.24, 0.32, 22]} />
            <meshPhysicalMaterial
              color="#111827"
              roughness={0.86}
              sheen={0.5}
              sheenColor="#94A3B8"
            />
          </mesh>
        </group>

        {/* 10 & 11. Bark-Textured Stick Arms */}
        <group ref={leftArmRef} position={[-0.4, 1.48, 0]} rotation={[0, 0, 0.55]}>
          <mesh position={[-0.24, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.025, 0.032, 0.52, 8]} />
            <meshStandardMaterial color="#4A2D18" roughness={0.94} />
          </mesh>
          <mesh position={[-0.45, 0.07, 0]} rotation={[0, 0, 0.8]}>
            <cylinderGeometry args={[0.014, 0.02, 0.16, 6]} />
            <meshStandardMaterial color="#4A2D18" roughness={0.94} />
          </mesh>
        </group>

        <group ref={rightArmRef} position={[0.4, 1.48, 0]} rotation={[0, 0, -0.55]}>
          <mesh position={[0.24, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.025, 0.032, 0.52, 8]} />
            <meshStandardMaterial color="#4A2D18" roughness={0.94} />
          </mesh>
          <mesh position={[0.45, 0.07, 0]} rotation={[0, 0, -0.8]}>
            <cylinderGeometry args={[0.014, 0.02, 0.16, 6]} />
            <meshStandardMaterial color="#4A2D18" roughness={0.94} />
          </mesh>
        </group>
      </group>
    </group>
  );
};
