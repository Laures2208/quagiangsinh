import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Sparkles } from '@react-three/drei';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  createMoonGlowTexture,
  createMoonSurfaceTexture,
  createPineNeedleTextures,
  createSculptedPineTierGeometry,
  createSnowflakeSpriteTexture,
  createSnowPBRTextures,
} from './sceneUtils';

interface WinterEnvironmentProps {
  isSoftwareGl: boolean;
}

interface BackgroundTreeSpec {
  x: number;
  z: number;
  scale: number;
  rotY: number;
}

const BACKGROUND_TREES: BackgroundTreeSpec[] = [
  { x: -11.5, z: -8.5, scale: 1.15, rotY: 0.3 },
  { x: -8.2, z: -13.0, scale: 1.35, rotY: 1.1 },
  { x: -3.5, z: -14.5, scale: 1.25, rotY: 2.0 },
  { x: 2.8, z: -15.2, scale: 1.4, rotY: 0.7 },
  { x: 8.5, z: -12.5, scale: 1.2, rotY: 1.6 },
  { x: 12.2, z: -8.0, scale: 1.1, rotY: 2.5 },
  { x: -14.2, z: -2.0, scale: 1.3, rotY: 0.9 },
  { x: -13.5, z: 5.5, scale: 1.05, rotY: 1.8 },
  { x: 13.8, z: 1.2, scale: 1.25, rotY: 0.4 },
  { x: 12.6, z: 7.4, scale: 1.0, rotY: 2.2 },
  { x: -9.5, z: 11.8, scale: 1.15, rotY: 1.3 },
  { x: 9.8, z: 12.2, scale: 1.1, rotY: 0.6 },
  { x: -17.5, z: -12.0, scale: 1.5, rotY: 1.4 },
  { x: 17.0, z: -13.5, scale: 1.45, rotY: 2.7 },
];

const SNOW_COUNT = 340;
const STAR_COUNT = 220;

export const WinterEnvironment: React.FC<WinterEnvironmentProps> = ({ isSoftwareGl }) => {
  const { gl, scene } = useThree();
  const snowPointsRef = useRef<THREE.Points | null>(null);

  // Studio RoomEnvironment IBL for reflective ornaments, ribbons, and crystalline snow
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.78;
    return () => {
      scene.environment = null;
      envTarget.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);

  const snowPbr = useMemo(() => createSnowPBRTextures(16, 16), []);
  const pineTex = useMemo(() => createPineNeedleTextures(), []);
  const snowSpriteMap = useMemo(() => createSnowflakeSpriteTexture(), []);
  const moonGlowMap = useMemo(() => createMoonGlowTexture(), []);
  const moonSurfaceMap = useMemo(() => createMoonSurfaceTexture(), []);

  // Shared sculpted geometries for background pine forest
  const bgPineGeoms = useMemo(
    () => ({
      lower: createSculptedPineTierGeometry(1.12, 1.55, 16, 8, 1.1),
      lowerCap: createSculptedPineTierGeometry(0.55, 0.6, 14, 8, 1.1),
      mid: createSculptedPineTierGeometry(0.84, 1.32, 16, 7, 2.3),
      midCap: createSculptedPineTierGeometry(0.42, 0.52, 14, 7, 2.3),
      top: createSculptedPineTierGeometry(0.52, 1.0, 14, 6, 3.5),
      topCap: createSculptedPineTierGeometry(0.26, 0.42, 12, 6, 3.5),
    }),
    []
  );

  useEffect(() => {
    return () => {
      snowPbr.colorMap.dispose();
      snowPbr.bumpMap.dispose();
      snowPbr.roughnessMap.dispose();
      pineTex.colorMap.dispose();
      pineTex.bumpMap.dispose();
      pineTex.roughnessMap.dispose();
      snowSpriteMap.dispose();
      moonGlowMap.dispose();
      moonSurfaceMap.dispose();
      Object.values(bgPineGeoms).forEach((g) => g.dispose());
    };
  }, [snowPbr, pineTex, snowSpriteMap, moonGlowMap, moonSurfaceMap, bgPineGeoms]);

  // Night Sky Dome Gradient Shader
  const skyMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#07132A') },
        midColor: { value: new THREE.Color('#10284F') },
        bottomColor: { value: new THREE.Color('#1D3E70') },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldPos = worldPos.xyz;
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 bottomColor;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          vec3 col = mix(bottomColor, midColor, smoothstep(-0.05, 0.25, h));
          col = mix(col, topColor, smoothstep(0.25, 0.85, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
  }, []);

  useEffect(() => {
    return () => skyMaterial.dispose();
  }, [skyMaterial]);

  // Ground geometry with gentle rolling perimeter snowdrifts
  const groundGeometry = useMemo(() => {
    const geom = new THREE.CircleGeometry(48, 64, 0, Math.PI * 2);
    geom.rotateX(-Math.PI / 2);
    const pos = geom.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const dist = Math.hypot(x, z);
      if (dist > 6.5) {
        const factor = Math.min((dist - 6.5) / 14, 1);
        const drift =
          (Math.sin(x * 0.28) * Math.cos(z * 0.26) * 0.6 +
            Math.sin((x + z) * 0.14) * 0.35) *
          factor;
        pos.setY(i, Math.max(0, drift));
      }
    }
    geom.computeVertexNormals();
    return geom;
  }, []);

  useEffect(() => {
    return () => groundGeometry.dispose();
  }, [groundGeometry]);

  // Falling snow buffer geometry + speeds
  const { snowGeometry, snowMeta } = useMemo(() => {
    const positions = new Float32Array(SNOW_COUNT * 3);
    const speeds = new Float32Array(SNOW_COUNT);
    const phases = new Float32Array(SNOW_COUNT);

    for (let i = 0; i < SNOW_COUNT; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 28;
      positions[i * 3 + 1] = Math.random() * 14;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 28;
      speeds[i] = 1.0 + Math.random() * 1.4;
      phases[i] = Math.random() * Math.PI * 2;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return { snowGeometry: geom, snowMeta: { speeds, phases } };
  }, []);

  useEffect(() => {
    return () => snowGeometry.dispose();
  }, [snowGeometry]);

  // Starfield points in the night sky
  const starsGeometry = useMemo(() => {
    const positions = new Float32Array(STAR_COUNT * 3);
    for (let i = 0; i < STAR_COUNT; i += 1) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.18 + Math.random() * 0.82);
      const r = 42;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geom;
  }, []);

  useEffect(() => {
    return () => starsGeometry.dispose();
  }, [starsGeometry]);

  useFrame((state, delta) => {
    const points = snowPointsRef.current;
    if (!points) return;

    const dt = Math.min(delta, 0.1);
    const elapsed = state.clock.elapsedTime;
    const posAttr = points.geometry.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;

    for (let i = 0; i < SNOW_COUNT; i += 1) {
      const idx = i * 3;
      arr[idx + 1] -= snowMeta.speeds[i] * dt;
      arr[idx] += Math.sin(elapsed * 0.9 + snowMeta.phases[i]) * 0.35 * dt;

      if (arr[idx + 1] < 0) {
        arr[idx + 1] = 13.5 + Math.random() * 1.5;
        arr[idx] = (Math.random() - 0.5) * 28;
        arr[idx + 2] = (Math.random() - 0.5) * 28;
      }
    }
    posAttr.needsUpdate = true;
  });

  return (
    <>
      <color attach="background" args={['#0B1C38']} />
      <fogExp2 attach="fog" args={['#11274B', 0.023]} />

      {/* Night Sky Dome */}
      <mesh material={skyMaterial}>
        <sphereGeometry args={[52, 32, 24]} />
      </mesh>

      {/* Distant Winter Stars */}
      <points geometry={starsGeometry}>
        <pointsMaterial
          color="#E2EEFF"
          size={0.22}
          sizeAttenuation
          transparent
          opacity={0.82}
          depthWrite={false}
        />
      </points>

      {/* Textured Luminous Full Moon in Upper Right Sky */}
      <group position={[12.5, 11.2, -21]}>
        <sprite scale={[12.5, 12.5, 1]}>
          <spriteMaterial
            map={moonGlowMap}
            transparent
            opacity={0.95}
            depthWrite={false}
            fog={false}
          />
        </sprite>
        <mesh>
          <sphereGeometry args={[1.65, 32, 32]} />
          <meshBasicMaterial map={moonSurfaceMap} color="#FFFDF2" toneMapped={false} fog={false} />
        </mesh>
      </group>

      {/* Cinematic Warm / Cool Night Lighting Rig */}
      <hemisphereLight args={['#658FD1', '#16263A', 0.58]} />

      {/* Cool Moonlight Directional Key Light casting soft PCF shadows */}
      <directionalLight
        position={[12, 16, -11]}
        intensity={1.55}
        color="#CFE2FF"
        castShadow={!isSoftwareGl}
        shadow-mapSize={[2048, 2048]}
        shadow-radius={4}
        shadow-camera-left={-11}
        shadow-camera-right={11}
        shadow-camera-top={11}
        shadow-camera-bottom={-11}
        shadow-camera-near={1}
        shadow-camera-far={38}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />

      {/* Warm Golden Rim / Fill Light */}
      <directionalLight position={[-8, 9, 9]} intensity={0.95} color="#FFD28A" />

      {/* Crisp Crystalline Snowy Ground */}
      <mesh geometry={groundGeometry} receiveShadow={!isSoftwareGl}>
        <meshPhysicalMaterial
          map={snowPbr.colorMap}
          bumpMap={snowPbr.bumpMap}
          bumpScale={0.035}
          roughnessMap={snowPbr.roughnessMap}
          roughness={0.72}
          metalness={0.02}
          clearcoat={0.2}
          clearcoatRoughness={0.38}
          sheen={0.35}
          sheenColor="#CFE8FF"
        />
      </mesh>

      {/* Scattered Background Snow-Dusted Sculpted Pine Forest */}
      {BACKGROUND_TREES.map((tree, idx) => (
        <group
          key={idx}
          position={[tree.x, 0, tree.z]}
          scale={tree.scale}
          rotation={[0, tree.rotY, 0]}
        >
          <mesh position={[0, 0.45, 0]} castShadow={!isSoftwareGl}>
            <cylinderGeometry args={[0.14, 0.2, 0.9, 8]} />
            <meshStandardMaterial color="#4A2E1B" roughness={0.94} />
          </mesh>
          <mesh position={[0, 1.35, 0]} geometry={bgPineGeoms.lower} castShadow={!isSoftwareGl}>
            <meshStandardMaterial
              color="#2A583C"
              map={pineTex.colorMap}
              bumpMap={pineTex.bumpMap}
              bumpScale={0.03}
              roughness={0.85}
            />
          </mesh>
          <mesh position={[0, 1.82, 0]} geometry={bgPineGeoms.lowerCap}>
            <meshStandardMaterial color="#DCEBFF" roughness={0.84} />
          </mesh>
          <mesh position={[0, 2.25, 0]} geometry={bgPineGeoms.mid} castShadow={!isSoftwareGl}>
            <meshStandardMaterial
              color="#316645"
              map={pineTex.colorMap}
              bumpMap={pineTex.bumpMap}
              bumpScale={0.03}
              roughness={0.85}
            />
          </mesh>
          <mesh position={[0, 2.66, 0]} geometry={bgPineGeoms.midCap}>
            <meshStandardMaterial color="#E6F1FF" roughness={0.84} />
          </mesh>
          <mesh position={[0, 3.05, 0]} geometry={bgPineGeoms.top}>
            <meshStandardMaterial
              color="#3A7550"
              map={pineTex.colorMap}
              bumpMap={pineTex.bumpMap}
              bumpScale={0.03}
              roughness={0.84}
            />
          </mesh>
          <mesh position={[0, 3.36, 0]} geometry={bgPineGeoms.topCap}>
            <meshStandardMaterial color="#EBF4FF" roughness={0.84} />
          </mesh>
        </group>
      ))}

      {/* Subtle 3D Golden & Ice Sparkles Floating Around Tree & Snowman */}
      <Sparkles
        count={isSoftwareGl ? 36 : 75}
        scale={[9.5, 5.8, 7.5]}
        position={[1.0, 2.8, 0.4]}
        size={isSoftwareGl ? 2.2 : 2.8}
        speed={0.35}
        opacity={0.78}
        color="#FDE68A"
      />

      {/* Gentle Falling 3D Snow Particles */}
      <points ref={snowPointsRef} geometry={snowGeometry} frustumCulled={false}>
        <pointsMaterial
          map={snowSpriteMap}
          color="#FFFFFF"
          size={0.18}
          sizeAttenuation
          transparent
          opacity={0.88}
          depthWrite={false}
        />
      </points>
    </>
  );
};
