import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { createVelvetGiftTextures } from './sceneUtils';
import type { GiftChoreographyState } from './sceneTypes';

const _yAxis = new THREE.Vector3(0, 1, 0);
const _tmpLocalPos = new THREE.Vector3();
const _tmpWorldPos = new THREE.Vector3();

export interface GiftColorScheme {
  box: string;
  sheen: string;
  ribbon: string;
  bow: string;
}

export const GIFT_PALETTES: GiftColorScheme[] = [
  { box: '#DC2626', sheen: '#FECACA', ribbon: '#FBBF24', bow: '#FDE68A' }, // Crimson Red & Gold
  { box: '#15803D', sheen: '#BBF7D0', ribbon: '#EF4444', bow: '#FCA5A5' }, // Emerald Green & Crimson
  { box: '#1D4ED8', sheen: '#BFDBFE', ribbon: '#FBBF24', bow: '#FEF08A' }, // Royal Blue & Gold
  { box: '#F8FAFC', sheen: '#FFFFFF', ribbon: '#DC2626', bow: '#F87171' }, // Pearl White & Crimson
  { box: '#D97706', sheen: '#FEF08A', ribbon: '#B91C1C', bow: '#EF4444' }, // Bright Gold & Red
];

interface GiftBoxMesh3DProps {
  id: string;
  position: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  paletteIndex: number;
  isOnTree?: boolean;
  isInteractive: boolean;
  isSelected: boolean;
  drawPhase: 'idle' | 'opening' | 'revealed';
  choreographyRef?: React.MutableRefObject<GiftChoreographyState>;
  onSelect: (id: string, worldPos?: THREE.Vector3) => void;
  onHoverChange?: (hovered: boolean) => void;
}

export const GiftBoxMesh3D: React.FC<GiftBoxMesh3DProps> = ({
  id,
  position,
  rotation = [0, 0, 0],
  scale = 1,
  paletteIndex,
  isOnTree = false,
  isInteractive,
  isSelected,
  drawPhase,
  choreographyRef,
  onSelect,
  onHoverChange,
}) => {
  const palette = GIFT_PALETTES[paletteIndex % GIFT_PALETTES.length];
  const groupRef = useRef<THREE.Group | null>(null);
  const lidGroupRef = useRef<THREE.Group | null>(null);
  const boxMatRef = useRef<THREE.MeshPhysicalMaterial | null>(null);
  const [hovered, setHovered] = useState(false);

  const velvetTextures = useMemo(() => createVelvetGiftTextures(), []);

  useEffect(() => {
    return () => {
      velvetTextures.bumpMap.dispose();
      velvetTextures.roughnessMap.dispose();
    };
  }, [velvetTextures]);

  const confettiParticles = useMemo(() => {
    return Array.from({ length: 18 }, (_, i) => {
      const angle = (i / 18) * Math.PI * 2;
      const speed = 0.9 + (i % 4) * 0.35;
      return {
        vx: Math.cos(angle) * speed,
        vy: 1.5 + (i % 3) * 0.7,
        vz: Math.sin(angle) * speed,
        color: i % 3 === 0 ? '#EF4444' : i % 3 === 1 ? '#F59E0B' : '#22C55E',
      };
    });
  }, []);

  const confettiGroupRef = useRef<THREE.Group | null>(null);
  const revealElapsedRef = useRef(0);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.1);
    const group = groupRef.current;
    const lid = lidGroupRef.current;
    const boxMat = boxMatRef.current;
    if (!group || !lid || !boxMat) return;

    const elapsed = state.clock.elapsedTime;
    const choreo = choreographyRef?.current;
    const isActiveChoreo =
      isSelected && choreo && choreo.selectedGiftId === id && choreo.stage !== 'idle';
    const stage = choreo?.stage ?? 'idle';

    let targetScale = scale;
    let targetEmissive = 0.03;
    let targetX = position[0];
    let targetY = position[1];
    let targetZ = position[2];
    let targetRotZ = rotation[2];
    let targetRotY = rotation[1];

    if (isActiveChoreo) {
      _tmpLocalPos
        .copy(choreo.giftCurrentWorld)
        .applyAxisAngle(_yAxis, -choreo.treeFrozenRotationY);
      targetX = _tmpLocalPos.x;
      targetY = _tmpLocalPos.y;
      targetZ = _tmpLocalPos.z;

      if (stage === 'walking') {
        targetScale = scale * 1.15;
        targetEmissive = 0.48;
      } else if (stage === 'picking') {
        targetScale = Math.max(scale * 1.18, 0.92);
        targetEmissive = 0.78;
        targetRotY = choreo.giftFacingRotY + Math.PI - choreo.treeFrozenRotationY;
        targetRotZ = 0;
      } else if (stage === 'opening') {
        targetScale = Math.max(scale * 1.24, 0.98);
        targetEmissive = 0.92;
        targetY += Math.sin(elapsed * 10) * 0.04;
        targetRotY = choreo.giftFacingRotY + Math.PI - choreo.treeFrozenRotationY;
        targetRotZ = 0;
      } else if (stage === 'revealed') {
        targetScale = Math.max(scale * 1.22, 0.96);
        targetEmissive = 0.65;
        targetY += Math.sin(elapsed * 2.2) * 0.035;
        targetRotY =
          choreo.giftFacingRotY +
          Math.PI -
          choreo.treeFrozenRotationY +
          Math.sin(elapsed * 1.4) * 0.14;
        targetRotZ = 0;
      }
    } else if (isSelected && drawPhase === 'opening') {
      targetScale = scale * 1.45;
      targetEmissive = 0.95;
      targetY = position[1] + 0.45 + Math.sin(elapsed * 22) * 0.08;
      targetRotZ = rotation[2] + Math.sin(elapsed * 28) * 0.16;
      targetRotY = rotation[1] + elapsed * 3.2;
    } else if (isSelected && drawPhase === 'revealed') {
      targetScale = scale * 1.38;
      targetEmissive = 0.55;
      targetY = position[1] + 0.32;
      targetRotY = rotation[1] + Math.sin(elapsed * 1.4) * 0.25;
    } else if (hovered && isInteractive) {
      targetScale = scale * 1.18;
      targetEmissive = 0.55;
      targetY = position[1] + 0.08;
    } else if (isOnTree && drawPhase === 'idle') {
      targetRotZ = rotation[2] + Math.sin(elapsed * 1.8 + paletteIndex) * 0.045;
    }

    group.scale.x = THREE.MathUtils.damp(group.scale.x, targetScale, 10, dt);
    group.scale.y = THREE.MathUtils.damp(group.scale.y, targetScale, 10, dt);
    group.scale.z = THREE.MathUtils.damp(group.scale.z, targetScale, 10, dt);
    group.position.x = THREE.MathUtils.damp(group.position.x, targetX, isActiveChoreo ? 18 : 10, dt);
    group.position.y = THREE.MathUtils.damp(group.position.y, targetY, isActiveChoreo ? 18 : 10, dt);
    group.position.z = THREE.MathUtils.damp(group.position.z, targetZ, isActiveChoreo ? 18 : 10, dt);
    group.rotation.z = THREE.MathUtils.damp(group.rotation.z, targetRotZ, 12, dt);
    group.rotation.y = THREE.MathUtils.damp(group.rotation.y, targetRotY, 10, dt);

    boxMat.emissiveIntensity = THREE.MathUtils.damp(
      boxMat.emissiveIntensity,
      targetEmissive,
      10,
      dt
    );

    const isLidOpen =
      isSelected &&
      (drawPhase === 'revealed' || (isActiveChoreo && (stage === 'opening' || stage === 'revealed')));
    const targetLidRotX = isLidOpen ? -1.24 : 0;
    const targetLidY = isLidOpen ? 0.56 : 0.43;
    const targetLidZ = isLidOpen ? -0.18 : 0;

    lid.rotation.x = THREE.MathUtils.damp(lid.rotation.x, targetLidRotX, 10, dt);
    lid.position.y = THREE.MathUtils.damp(lid.position.y, targetLidY, 10, dt);
    lid.position.z = THREE.MathUtils.damp(lid.position.z, targetLidZ, 10, dt);

    if (isLidOpen && confettiGroupRef.current) {
      revealElapsedRef.current += dt;
      const t = revealElapsedRef.current;
      confettiGroupRef.current.children.forEach((child, idx) => {
        const p = confettiParticles[idx];
        if (!p) return;
        child.position.set(
          p.vx * t * 0.65,
          0.35 + p.vy * t * 0.6 - 2.4 * t * t * 0.45,
          p.vz * t * 0.65
        );
        child.rotation.x += dt * 4;
        child.rotation.y += dt * 5;
        const fade = Math.max(0, 1 - t / 2.6);
        child.scale.setScalar(fade);
      });
    } else {
      revealElapsedRef.current = 0;
    }
  });

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    if (!isInteractive) return;
    e.stopPropagation();
    setHovered(true);
    onHoverChange?.(true);
    document.body.style.cursor = 'pointer';
  };

  const handlePointerOut = () => {
    if (hovered) {
      setHovered(false);
      onHoverChange?.(false);
      document.body.style.cursor = 'auto';
    }
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (!isInteractive) return;
    if (e.delta > 8) return;
    e.stopPropagation();
    setHovered(false);
    document.body.style.cursor = 'auto';
    if (groupRef.current) {
      groupRef.current.getWorldPosition(_tmpWorldPos);
      onSelect(id, _tmpWorldPos.clone());
    } else {
      onSelect(id);
    }
  };

  return (
    <group
      ref={groupRef}
      name={`gift-box-${id}`}
      position={position}
      rotation={rotation}
      scale={scale}
      onPointerOver={handlePointerOver}
      onPointerOut={handlePointerOut}
      onClick={handleClick}
    >
      {/* Hanging golden hook wire for gifts on tree branches (hidden once lifted by Snowman) */}
      {isOnTree && !(isSelected && drawPhase !== 'idle') && (
        <mesh position={[0, 0.56, 0]}>
          <cylinderGeometry args={[0.012, 0.012, 0.22, 6]} />
          <meshStandardMaterial color="#FCD34D" metalness={0.88} roughness={0.18} />
        </mesh>
      )}

      {/* 1. Satin / Velvet Primary Box Base */}
      <mesh position={[0, 0.21, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.48, 0.42, 0.48]} />
        <meshPhysicalMaterial
          ref={boxMatRef}
          color={palette.box}
          bumpMap={velvetTextures.bumpMap}
          bumpScale={0.008}
          roughnessMap={velvetTextures.roughnessMap}
          roughness={0.5}
          metalness={0.08}
          sheen={0.85}
          sheenRoughness={0.42}
          sheenColor={palette.sheen}
          emissive="#FBBF24"
          emissiveIntensity={0.03}
        />
      </mesh>

      {/* 2. Metallic Satin Ribbons along X & Z */}
      <mesh position={[0, 0.21, 0]}>
        <boxGeometry args={[0.5, 0.425, 0.1]} />
        <meshPhysicalMaterial
          color={palette.ribbon}
          roughness={0.18}
          metalness={0.86}
          clearcoat={0.55}
          envMapIntensity={1.4}
        />
      </mesh>
      <mesh position={[0, 0.21, 0]}>
        <boxGeometry args={[0.1, 0.425, 0.5]} />
        <meshPhysicalMaterial
          color={palette.ribbon}
          roughness={0.18}
          metalness={0.86}
          clearcoat={0.55}
          envMapIntensity={1.4}
        />
      </mesh>

      {/* 3. Animated 3D Velvet Lid + Metallic Bow */}
      <group ref={lidGroupRef} position={[0, 0.43, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.53, 0.1, 0.53]} />
          <meshPhysicalMaterial
            color={palette.box}
            bumpMap={velvetTextures.bumpMap}
            bumpScale={0.008}
            roughness={0.48}
            metalness={0.08}
            sheen={0.85}
            sheenColor={palette.sheen}
          />
        </mesh>
        <mesh position={[0, 0.005, 0]}>
          <boxGeometry args={[0.545, 0.105, 0.105]} />
          <meshPhysicalMaterial
            color={palette.ribbon}
            roughness={0.18}
            metalness={0.86}
            clearcoat={0.55}
            envMapIntensity={1.4}
          />
        </mesh>
        <mesh position={[0, 0.005, 0]}>
          <boxGeometry args={[0.105, 0.105, 0.545]} />
          <meshPhysicalMaterial
            color={palette.ribbon}
            roughness={0.18}
            metalness={0.86}
            clearcoat={0.55}
            envMapIntensity={1.4}
          />
        </mesh>

        {/* Metallic Ribbon Bow Loops & Center Knot */}
        <mesh position={[-0.08, 0.09, 0]} rotation={[0, 0, 0.45]}>
          <torusGeometry args={[0.075, 0.022, 8, 16]} />
          <meshPhysicalMaterial
            color={palette.bow}
            roughness={0.16}
            metalness={0.88}
            clearcoat={0.6}
          />
        </mesh>
        <mesh position={[0.08, 0.09, 0]} rotation={[0, 0, -0.45]}>
          <torusGeometry args={[0.075, 0.022, 8, 16]} />
          <meshPhysicalMaterial
            color={palette.bow}
            roughness={0.16}
            metalness={0.88}
            clearcoat={0.6}
          />
        </mesh>
        <mesh position={[0, 0.08, 0]}>
          <sphereGeometry args={[0.042, 10, 10]} />
          <meshPhysicalMaterial
            color={palette.bow}
            roughness={0.14}
            metalness={0.9}
            clearcoat={0.7}
          />
        </mesh>
      </group>

      {/* 3D Confetti Burst on Opening / Reveal */}
      {isSelected &&
        (drawPhase === 'revealed' ||
          (choreographyRef?.current?.selectedGiftId === id &&
            (choreographyRef.current.stage === 'opening' ||
              choreographyRef.current.stage === 'revealed'))) && (
          <group ref={confettiGroupRef}>
            {confettiParticles.map((p, idx) => (
              <mesh key={idx}>
                <boxGeometry args={[0.06, 0.04, 0.015]} />
                <meshStandardMaterial
                  color={p.color}
                  emissive={p.color}
                  emissiveIntensity={0.65}
                  roughness={0.3}
                />
              </mesh>
            ))}
          </group>
        )}

      {/* Golden Selection Ring on Hover */}
      {hovered && isInteractive && (
        <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.34, 0.42, 24]} />
          <meshBasicMaterial color="#FCD34D" transparent opacity={0.85} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
};
