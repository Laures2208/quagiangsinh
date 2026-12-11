import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import {
  createCarrotTextures,
  createContactShadowTexture,
  createKnittedFabricTextures,
  createSnowPBRTextures,
} from './sceneUtils';

interface Snowman3DProps {
  isSoftwareGl: boolean;
  isCelebrating?: boolean;
  bubbleRef?: React.RefObject<HTMLDivElement | null>;
}

const SNOWMAN_ANCHOR = new THREE.Vector3(3.05, 2.75, 0.72);

export const Snowman3D: React.FC<Snowman3DProps> = ({
  isSoftwareGl,
  isCelebrating = false,
  bubbleRef,
}) => {
  const rootRef = useRef<THREE.Group | null>(null);
  const leftArmRef = useRef<THREE.Group | null>(null);
  const rightArmRef = useRef<THREE.Group | null>(null);
  const contactShadowTex = useMemo(() => createContactShadowTexture(), []);
  const snowTex = useMemo(() => createSnowPBRTextures(2, 2), []);
  const scarfTex = useMemo(() => createKnittedFabricTextures('#C81E1E', '#881313'), []);
  const carrotTex = useMemo(() => createCarrotTextures(), []);
  const projVec = useMemo(() => new THREE.Vector3(), []);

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

  useFrame((state) => {
    const elapsed = state.clock.elapsedTime;
    const bobSpeed = isCelebrating ? 4.2 : 1.7;
    const bobAmp = isCelebrating ? 0.065 : 0.02;

    if (rootRef.current) {
      rootRef.current.position.y = Math.max(0, Math.sin(elapsed * bobSpeed) * bobAmp);
      rootRef.current.rotation.z = Math.sin(elapsed * 1.1) * 0.025;
    }
    if (leftArmRef.current) {
      leftArmRef.current.rotation.z = 0.55 + Math.sin(elapsed * (isCelebrating ? 6 : 2.1)) * 0.14;
    }
    if (rightArmRef.current) {
      rightArmRef.current.rotation.z =
        -0.55 - Math.sin(elapsed * (isCelebrating ? 6 : 2.1) + 0.8) * 0.16;
    }

    const bubbleEl = bubbleRef?.current;
    if (bubbleEl) {
      projVec.copy(SNOWMAN_ANCHOR).project(camera);
      const isInFront = projVec.z <= 1;
      const bubbleW = bubbleEl.offsetWidth || 240;
      const bubbleH = bubbleEl.offsetHeight || 72;

      if (!isInFront) {
        bubbleEl.style.opacity = '0';
      } else {
        const rawX = (projVec.x * 0.5 + 0.5) * size.width;
        const rawY = (-projVec.y * 0.5 + 0.5) * size.height;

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
    <group position={[3.05, 0, 0.72]} rotation={[0, -0.45, 0]}>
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
