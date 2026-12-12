import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { GiftBoxMesh3D } from './GiftBoxMesh3D';
import {
  createContactShadowTexture,
  createPineNeedleTextures,
  createPolaroidCardTexture,
  createSculptedPineTierGeometry,
  createStarGeometry,
  createStarGlowTexture,
} from './sceneUtils';
import type { GiftChoreographyState } from './sceneTypes';

interface ChristmasTree3DProps {
  isSoftwareGl: boolean;
  isInteractive: boolean;
  isUserInteracting?: boolean;
  selectedGiftId: string | null;
  drawPhase: 'idle' | 'opening' | 'revealed';
  choreographyRef?: React.MutableRefObject<GiftChoreographyState>;
  onSelectGift: (giftId: string, worldPos?: THREE.Vector3, treeRotationY?: number) => void;
  onGiftHoverChange?: (hovered: boolean) => void;
}

interface TreeGiftSlot {
  id: string;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
  paletteIndex: number;
  isOnTree: boolean;
}

const TREE_GIFTS: TreeGiftSlot[] = [
  // 7 clickable gifts nestled among the branches around 360 degrees
  { id: 'tree-1', position: [0.95, 1.52, 0.92], rotation: [0, 0.72, 0.04], scale: 0.74, paletteIndex: 0, isOnTree: true },
  { id: 'tree-2', position: [-0.98, 1.48, 0.74], rotation: [0, -0.82, -0.05], scale: 0.72, paletteIndex: 2, isOnTree: true },
  { id: 'tree-3', position: [0.16, 2.48, 0.88], rotation: [0, 0.18, 0.03], scale: 0.68, paletteIndex: 1, isOnTree: true },
  { id: 'tree-4', position: [-0.72, 2.55, -0.62], rotation: [0, 2.35, 0], scale: 0.68, paletteIndex: 4, isOnTree: true },
  { id: 'tree-5', position: [0.84, 2.15, -0.68], rotation: [0, -2.15, 0.04], scale: 0.7, paletteIndex: 3, isOnTree: true },
  { id: 'tree-6', position: [-0.14, 3.36, -0.54], rotation: [0, 3.0, -0.04], scale: 0.64, paletteIndex: 0, isOnTree: true },
  { id: 'tree-7', position: [-0.48, 3.12, 0.56], rotation: [0, -0.55, 0.03], scale: 0.62, paletteIndex: 2, isOnTree: true },

  // 10 clickable gifts stacked richly around the snow base (including 2 stacked upper gifts)
  { id: 'base-1', position: [-1.45, 0, 1.38], rotation: [0, 0.4, 0], scale: 1.08, paletteIndex: 0, isOnTree: false },
  { id: 'base-2', position: [-0.38, 0, 1.88], rotation: [0, -0.25, 0], scale: 0.96, paletteIndex: 1, isOnTree: false },
  { id: 'base-3', position: [0.96, 0, 1.66], rotation: [0, 0.7, 0], scale: 1.15, paletteIndex: 2, isOnTree: false },
  { id: 'base-4', position: [1.76, 0, 0.54], rotation: [0, -0.55, 0], scale: 0.98, paletteIndex: 3, isOnTree: false },
  { id: 'base-5', position: [1.42, 0, -1.26], rotation: [0, 0.85, 0], scale: 1.06, paletteIndex: 4, isOnTree: false },
  { id: 'base-6', position: [0.08, 0, -1.86], rotation: [0, 0.15, 0], scale: 1.0, paletteIndex: 0, isOnTree: false },
  { id: 'base-7', position: [-1.36, 0, -1.36], rotation: [0, -0.7, 0], scale: 1.1, paletteIndex: 1, isOnTree: false },
  { id: 'base-8', position: [-1.92, 0, 0.08], rotation: [0, 0.35, 0], scale: 0.96, paletteIndex: 2, isOnTree: false },
  { id: 'base-9', position: [0.96, 0.54, 1.66], rotation: [0, 0.25, 0], scale: 0.72, paletteIndex: 0, isOnTree: false },
  { id: 'base-10', position: [-1.45, 0.5, 1.38], rotation: [0, -0.35, 0], scale: 0.68, paletteIndex: 1, isOnTree: false },
];

const BULB_PALETTE = ['#FFFBEB', '#FDE047', '#FB7185', '#4ADE80'];

// Rich saturated emerald-green gradient (#228B22 -> #32CD32) over pine needle texture
const TIER_SPECS = [
  { y: 1.3, radius: 1.84, height: 1.46, boughs: 11, seed: 0.3, color: '#249428' },
  { y: 1.98, radius: 1.58, height: 1.35, boughs: 10, seed: 1.4, color: '#28A12C' },
  { y: 2.62, radius: 1.34, height: 1.24, boughs: 9, seed: 2.5, color: '#2CAD30' },
  { y: 3.22, radius: 1.1, height: 1.12, boughs: 8, seed: 3.6, color: '#30B934' },
  { y: 3.78, radius: 0.87, height: 1.0, boughs: 7, seed: 4.7, color: '#34C438' },
  { y: 4.3, radius: 0.64, height: 0.88, boughs: 7, seed: 5.8, color: '#38CE3C' },
  { y: 4.78, radius: 0.42, height: 0.78, boughs: 6, seed: 6.9, color: '#3CD840' },
];

const BAUBLE_GROUPS = [
  { name: 'crimson', color: '#DC2626' },
  { name: 'antique-gold', color: '#D97706' },
  { name: 'royal-blue', color: '#2563EB' },
  { name: 'silver', color: '#E2E8F0' },
] as const;

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

export const ChristmasTree3D: React.FC<ChristmasTree3DProps> = ({
  isSoftwareGl,
  isInteractive,
  isUserInteracting = false,
  selectedGiftId,
  drawPhase,
  choreographyRef,
  onSelectGift,
  onGiftHoverChange,
}) => {
  const treeRootRef = useRef<THREE.Group | null>(null);
  const starRef = useRef<THREE.Mesh | null>(null);
  const lightsInstancedRef = useRef<THREE.InstancedMesh | null>(null);
  const baubleRefs = useRef<Array<THREE.InstancedMesh | null>>([]);
  const polaroidGroupRef = useRef<THREE.Group | null>(null);

  const [hoveredGiftCount, setHoveredGiftCount] = useState(0);
  const rotSpeedRef = useRef(0.58);

  const contactShadowTex = useMemo(() => createContactShadowTexture(), []);
  const starGlowTex = useMemo(() => createStarGlowTexture(), []);
  const starGeometry = useMemo(() => createStarGeometry(0.47, 0.2, 0.13), []);
  const pineTextures = useMemo(() => createPineNeedleTextures(), []);
  const polaroidTextures = useMemo(
    () => [0, 1, 2, 3].map((v) => createPolaroidCardTexture(v)),
    []
  );

  const tierGeometries = useMemo(() => {
    return TIER_SPECS.map((spec) => ({
      foliage: createSculptedPineTierGeometry(spec.radius, spec.height, 26, spec.boughs, spec.seed),
      snowCap: createSculptedPineTierGeometry(
        spec.radius * 0.42,
        spec.height * 0.32,
        18,
        spec.boughs,
        spec.seed
      ),
    }));
  }, []);

  // Wavy metallic gold + silver tinsel garlands, 88 multicolor fairy lights, 64 4-color baubles, 10 Polaroids
  const {
    goldGarlandGeometry,
    silverGarlandGeometry,
    fairyLights,
    baublesByColor,
    polaroids,
  } = useMemo(() => {
    const goldPts: THREE.Vector3[] = [];
    const silverPts: THREE.Vector3[] = [];
    const lightPoints: Array<{ pos: [number, number, number]; baseColor: THREE.Color; phase: number }> = [];

    const goldTurns = 6.2;
    const silverTurns = 5.6;
    const steps = 140;

    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const baseY = 0.84 + t * 4.14;
      const baseRadius = (1 - t) * 1.44 + 0.12;

      // Undulating gold swag curve hugging sculpted boughs
      const goldAngle = t * goldTurns * Math.PI * 2;
      const goldSwag = Math.sin(t * goldTurns * Math.PI * 2 * 5) * 0.06;
      const goldRad = baseRadius + Math.cos(t * goldTurns * Math.PI * 2 * 5) * 0.02;
      goldPts.push(
        new THREE.Vector3(
          Math.cos(goldAngle) * goldRad,
          baseY + goldSwag,
          Math.sin(goldAngle) * goldRad
        )
      );

      // Offset undulating silver tinsel curve
      const silverAngle = t * silverTurns * Math.PI * 2 + Math.PI;
      const silverSwag = Math.sin(t * silverTurns * Math.PI * 2 * 4 + 1.2) * 0.05;
      const silverRad = baseRadius * 0.98 + 0.015;
      silverPts.push(
        new THREE.Vector3(
          Math.cos(silverAngle) * silverRad,
          baseY + 0.05 + silverSwag,
          Math.sin(silverAngle) * silverRad
        )
      );
    }

    // 88 dense spiraling fairy light bulbs across the foliage
    const lightCount = 88;
    for (let i = 0; i < lightCount; i += 1) {
      const t = 0.03 + (i / lightCount) * 0.92;
      const y = 0.88 + t * 4.12;
      const radius = (1 - t) * 1.44 + 0.13;
      const angle = i * 0.72;
      lightPoints.push({
        pos: [Math.cos(angle) * radius, y, Math.sin(angle) * radius],
        baseColor: new THREE.Color(BULB_PALETTE[i % BULB_PALETTE.length]),
        phase: i * 0.55,
      });
    }

    const goldCurve = new THREE.CatmullRomCurve3(goldPts);
    const goldTube = new THREE.TubeGeometry(goldCurve, 130, 0.034, 7, false);

    const silverCurve = new THREE.CatmullRomCurve3(silverPts);
    const silverTube = new THREE.TubeGeometry(silverCurve, 120, 0.024, 6, false);

    // 64 glossy metallic baubles split evenly across crimson, antique gold, royal blue, silver
    const grouped: Array<Array<{ pos: [number, number, number]; size: number }>> = [[], [], [], []];
    for (let i = 0; i < 64; i += 1) {
      const t = 0.05 + (i / 64) * 0.85;
      const y = 0.9 + t * 4.02;
      const radius = (1 - t) * 1.42 + 0.12;
      const angle = i * 2.39996;
      grouped[i % 4].push({
        pos: [Math.cos(angle) * radius, y, Math.sin(angle) * radius],
        size: 0.072 + (i % 3) * 0.015,
      });
    }

    // 10 decorative Polaroid photo cards clipped onto branches around 360 degrees
    const polaroidList: Array<{
      pos: [number, number, number];
      rotY: number;
      tiltZ: number;
      variant: number;
    }> = [];
    for (let i = 0; i < 10; i += 1) {
      const t = 0.14 + (i / 10) * 0.62;
      const y = 1.15 + t * 3.55;
      const radius = (1 - t) * 1.46 + 0.15;
      const angle = (i / 10) * Math.PI * 2 + 0.35;
      polaroidList.push({
        pos: [Math.cos(angle) * radius, y, Math.sin(angle) * radius],
        rotY: Math.atan2(Math.cos(angle), Math.sin(angle)),
        tiltZ: (i % 2 === 0 ? 1 : -1) * 0.12,
        variant: i % 4,
      });
    }

    return {
      goldGarlandGeometry: goldTube,
      silverGarlandGeometry: silverTube,
      fairyLights: lightPoints,
      baublesByColor: grouped,
      polaroids: polaroidList,
    };
  }, []);

  // Populate InstancedMesh transforms once and compute bounding spheres
  useLayoutEffect(() => {
    const lightsMesh = lightsInstancedRef.current;
    if (lightsMesh) {
      fairyLights.forEach((b, idx) => {
        _dummy.position.set(b.pos[0], b.pos[1], b.pos[2]);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(1);
        _dummy.updateMatrix();
        lightsMesh.setMatrixAt(idx, _dummy.matrix);
        _color.copy(b.baseColor).multiplyScalar(1.65);
        lightsMesh.setColorAt(idx, _color);
      });
      lightsMesh.instanceMatrix.needsUpdate = true;
      if (lightsMesh.instanceColor) lightsMesh.instanceColor.needsUpdate = true;
      if (lightsMesh.material && !Array.isArray(lightsMesh.material)) {
        lightsMesh.material.needsUpdate = true;
      }
      lightsMesh.computeBoundingSphere();
    }

    baublesByColor.forEach((group, groupIdx) => {
      const mesh = baubleRefs.current[groupIdx];
      if (!mesh) return;
      group.forEach((item, idx) => {
        _dummy.position.set(item.pos[0], item.pos[1], item.pos[2]);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(item.size);
        _dummy.updateMatrix();
        mesh.setMatrixAt(idx, _dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    });
  }, [fairyLights, baublesByColor]);

  useEffect(() => {
    return () => {
      contactShadowTex.dispose();
      starGlowTex.dispose();
      starGeometry.dispose();
      goldGarlandGeometry.dispose();
      silverGarlandGeometry.dispose();
      pineTextures.colorMap.dispose();
      pineTextures.bumpMap.dispose();
      pineTextures.roughnessMap.dispose();
      polaroidTextures.forEach((t) => t.dispose());
      tierGeometries.forEach((t) => {
        t.foliage.dispose();
        t.snowCap.dispose();
      });
    };
  }, [
    contactShadowTex,
    starGlowTex,
    starGeometry,
    goldGarlandGeometry,
    silverGarlandGeometry,
    pineTextures,
    polaroidTextures,
    tierGeometries,
  ]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.1);
    const elapsed = state.clock.elapsedTime;

    // Smooth auto-rotation (~0.58 rad/s) when idle; immediately freezes during selection/opening
    if (drawPhase !== 'idle') {
      rotSpeedRef.current = 0;
    } else {
      const shouldAutoRotate = !isUserInteracting && hoveredGiftCount === 0;
      const targetSpeed = shouldAutoRotate ? 0.58 : 0;
      rotSpeedRef.current = THREE.MathUtils.damp(rotSpeedRef.current, targetSpeed, 6, dt);
    }

    if (treeRootRef.current) {
      treeRootRef.current.rotation.y += rotSpeedRef.current * dt;
    }

    if (starRef.current) {
      starRef.current.rotation.y += dt * 0.7;
    }

    // Twinkling multicolor LED lights
    const lightsMesh = lightsInstancedRef.current;
    if (lightsMesh) {
      for (let i = 0; i < fairyLights.length; i += 1) {
        const b = fairyLights[i];
        const intensity = 1.45 + Math.sin(elapsed * 3.8 + b.phase) * 0.75;
        _color.copy(b.baseColor).multiplyScalar(intensity);
        lightsMesh.setColorAt(i, _color);
      }
      if (lightsMesh.instanceColor) {
        lightsMesh.instanceColor.needsUpdate = true;
      }
    }

    // Gentle sway on clipped Polaroid cards
    if (polaroidGroupRef.current) {
      polaroidGroupRef.current.children.forEach((child, idx) => {
        child.rotation.z =
          polaroids[idx].tiltZ + Math.sin(elapsed * 1.9 + idx * 1.1) * 0.04;
      });
    }
  });

  const handleGiftHover = (hovered: boolean) => {
    setHoveredGiftCount((prev) => Math.max(0, prev + (hovered ? 1 : -1)));
    onGiftHoverChange?.(hovered);
  };

  return (
    <group position={[0, 0, 0]}>
      {/* Warm Front & Side Illumination Around Tree so Foliage & Ornaments Stay Vivid */}
      <pointLight
        position={[0, 2.55, 0.45]}
        color="#FFCF70"
        intensity={4.2}
        distance={16}
        decay={1.5}
      />
      <pointLight
        position={[2.4, 2.4, 2.8]}
        color="#FFE0A3"
        intensity={3.1}
        distance={14}
        decay={1.6}
      />
      <pointLight
        position={[-2.4, 2.7, 2.6]}
        color="#FFE0A3"
        intensity={3.1}
        distance={14}
        decay={1.6}
      />
      <pointLight
        position={[0, 1.05, 2.4]}
        color="#FFD98E"
        intensity={2.4}
        distance={9}
        decay={1.6}
      />

      {/* Grounded Contact Shadow beneath Tree */}
      <mesh position={[0, 0.028, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[2.85, 32]} />
        <meshBasicMaterial
          map={contactShadowTex}
          transparent
          opacity={0.6}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </mesh>

      {/* Auto-Rotating Christmas Tree Assembly */}
      <group ref={treeRootRef}>
        {/* Bark Tree Trunk */}
        <mesh position={[0, 0.52, 0]} castShadow={!isSoftwareGl} receiveShadow>
          <cylinderGeometry args={[0.25, 0.36, 1.05, 14]} />
          <meshStandardMaterial color="#5C3A21" roughness={0.92} metalness={0.02} />
        </mesh>

        {/* 7 Sculpted Vibrant Emerald-Green Foliage Tiers + Light Snow Dusting */}
        {TIER_SPECS.map((tier, idx) => (
          <group key={idx} position={[0, tier.y, 0]}>
            <mesh
              geometry={tierGeometries[idx].foliage}
              castShadow={!isSoftwareGl}
              receiveShadow={!isSoftwareGl}
            >
              <meshStandardMaterial
                color={tier.color}
                map={pineTextures.colorMap}
                bumpMap={pineTextures.bumpMap}
                bumpScale={0.04}
                roughnessMap={pineTextures.roughnessMap}
                roughness={0.68}
                metalness={0.04}
                emissive="#125C1F"
                emissiveIntensity={0.08}
              />
            </mesh>
            <mesh geometry={tierGeometries[idx].snowCap} position={[0, tier.height * 0.33, 0]}>
              <meshPhysicalMaterial
                color="#F1F7FF"
                roughness={0.78}
                metalness={0.02}
                sheen={0.35}
                sheenColor="#E0F2FE"
              />
            </mesh>
          </group>
        ))}

        {/* Radiant 5-Pointed Golden Star at the Apex (#FFF380 + Strong Bloom Halo) */}
        <group position={[0, 5.44, 0]}>
          <pointLight color="#FFF380" intensity={5.8} distance={11} decay={1.5} />
          <sprite scale={[2.9, 2.9, 1]}>
            <spriteMaterial
              map={starGlowTex}
              transparent
              opacity={0.94}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </sprite>
          <mesh ref={starRef} geometry={starGeometry} castShadow={!isSoftwareGl}>
            <meshStandardMaterial
              color="#FFF380"
              emissive="#FFF380"
              emissiveIntensity={2.6}
              toneMapped={false}
              roughness={0.12}
              metalness={0.85}
            />
          </mesh>
        </group>

        {/* Wavy Metallic Gold & Silver Tinsel Garlands */}
        <mesh geometry={goldGarlandGeometry}>
          <meshPhysicalMaterial
            color="#FCD34D"
            metalness={0.9}
            roughness={0.16}
            clearcoat={0.7}
            emissive="#F59E0B"
            emissiveIntensity={0.22}
          />
        </mesh>
        <mesh geometry={silverGarlandGeometry}>
          <meshPhysicalMaterial
            color="#F1F5F9"
            metalness={0.92}
            roughness={0.14}
            clearcoat={0.75}
            emissive="#E2E8F0"
            emissiveIntensity={0.14}
          />
        </mesh>

        {/* 88 Dense Twinkling Multicolor Fairy Light Bulbs */}
        <instancedMesh
          ref={lightsInstancedRef}
          args={[undefined, undefined, fairyLights.length]}
          frustumCulled={false}
        >
          <sphereGeometry args={[0.052, 10, 10]} />
          <meshBasicMaterial toneMapped={false} />
        </instancedMesh>

        {/* 64 Glossy 4-Color Metallic Baubles (Crimson, Antique Gold, Royal Blue, Silver) */}
        {BAUBLE_GROUPS.map((group, groupIdx) => (
          <instancedMesh
            key={group.name}
            ref={(el) => {
              baubleRefs.current[groupIdx] = el;
            }}
            args={[undefined, undefined, baublesByColor[groupIdx].length]}
            castShadow={!isSoftwareGl}
            frustumCulled={false}
          >
            <sphereGeometry args={[1, 14, 14]} />
            <meshPhysicalMaterial
              color={group.color}
              roughness={0.12}
              metalness={0.85}
              clearcoat={1.0}
              clearcoatRoughness={0.06}
              envMapIntensity={1.65}
            />
          </instancedMesh>
        ))}

        {/* 10 Hanging Polaroid Holiday Cards Clipped onto Branches */}
        <group ref={polaroidGroupRef}>
          {polaroids.map((card, idx) => (
            <group
              key={idx}
              position={card.pos}
              rotation={[0.14, card.rotY, card.tiltZ]}
            >
              {/* Tiny golden clip */}
              <mesh position={[0, 0.145, 0]}>
                <boxGeometry args={[0.038, 0.045, 0.025]} />
                <meshStandardMaterial color="#FCD34D" metalness={0.85} roughness={0.2} />
              </mesh>
              {/* Polaroid card backing */}
              <mesh castShadow={!isSoftwareGl}>
                <boxGeometry args={[0.22, 0.27, 0.014]} />
                <meshStandardMaterial color="#F8FAFC" roughness={0.6} />
              </mesh>
              {/* Front printed photo */}
              <mesh position={[0, 0, 0.0085]}>
                <planeGeometry args={[0.21, 0.256]} />
                <meshStandardMaterial map={polaroidTextures[card.variant]} roughness={0.45} />
              </mesh>
            </group>
          ))}
        </group>

        {/* 17 Interactive 3D Gift Boxes (7 on Tree Branches + 10 Stacked Around Base) */}
        {TREE_GIFTS.map((gift) => (
          <GiftBoxMesh3D
            key={gift.id}
            id={gift.id}
            position={gift.position}
            rotation={gift.rotation}
            scale={gift.scale}
            paletteIndex={gift.paletteIndex}
            isOnTree={gift.isOnTree}
            isInteractive={isInteractive}
            isSelected={selectedGiftId === gift.id}
            drawPhase={drawPhase}
            choreographyRef={choreographyRef}
            onSelect={(gid, worldPos) => {
              const frozenY = treeRootRef.current?.rotation.y ?? 0;
              onSelectGift(gid, worldPos, frozenY);
            }}
            onHoverChange={handleGiftHover}
          />
        ))}
      </group>
    </group>
  );
};
