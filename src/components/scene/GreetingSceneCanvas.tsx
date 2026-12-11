import React, { Component, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { addAfterEffect, Canvas, useFrame, useThree } from '@react-three/fiber';
import { Sparkles } from '@react-three/drei';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  createSnowflakeSpriteTexture,
  createStarGeometry,
  createStarGlowTexture,
  detectSoftwareWebGL,
} from './sceneUtils';

interface GreetingSceneCanvasProps {
  isExiting: boolean;
}

class GreetingErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return <div className="h-full w-full bg-[#06142B]" />;
    }
    return this.props.children;
  }
}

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
        if (active) invalidate();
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
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [enabled, gl, invalidate]);

  return null;
};

const GreetingEnvironmentAndSky: React.FC = () => {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.65;
    return () => {
      scene.environment = null;
      envTarget.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);

  const skyMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#030B1B') },
        midColor: { value: new THREE.Color('#0A1F42') },
        bottomColor: { value: new THREE.Color('#16386B') },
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
          vec3 col = mix(bottomColor, midColor, smoothstep(-0.2, 0.2, h));
          col = mix(col, topColor, smoothstep(0.2, 0.85, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
  }, []);

  // 280 twinkling stars in deep 3D space
  const starCount = 280;
  const { starGeo, starPhases } = useMemo(() => {
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const phases = new Float32Array(starCount);
    for (let i = 0; i < starCount; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 44;
      positions[i * 3 + 1] = (Math.random() - 0.35) * 24;
      positions[i * 3 + 2] = -10 - Math.random() * 24;
      const warm = i % 4 === 0;
      colors[i * 3] = warm ? 1.0 : 0.86;
      colors[i * 3 + 1] = warm ? 0.94 : 0.92;
      colors[i * 3 + 2] = warm ? 0.72 : 1.0;
      phases[i] = Math.random() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return { starGeo: geo, starPhases: phases };
  }, []);

  const starsRef = useRef<THREE.Points | null>(null);

  // 320 multi-depth 3D falling snowflakes
  const snowCount = 320;
  const snowSprite = useMemo(() => createSnowflakeSpriteTexture(), []);
  const { snowGeo, snowMeta } = useMemo(() => {
    const positions = new Float32Array(snowCount * 3);
    const speeds = new Float32Array(snowCount);
    const drifts = new Float32Array(snowCount);
    for (let i = 0; i < snowCount; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 22;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 14;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 14;
      speeds[i] = 0.9 + Math.random() * 1.4;
      drifts[i] = Math.random() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return { snowGeo: geo, snowMeta: { speeds, drifts } };
  }, []);

  const snowRef = useRef<THREE.Points | null>(null);

  useEffect(() => {
    return () => {
      skyMaterial.dispose();
      starGeo.dispose();
      snowGeo.dispose();
      snowSprite.dispose();
    };
  }, [skyMaterial, starGeo, snowGeo, snowSprite]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.1);
    const elapsed = state.clock.elapsedTime;

    if (starsRef.current) {
      const colAttr = starsRef.current.geometry.attributes.color as THREE.BufferAttribute;
      const arr = colAttr.array as Float32Array;
      for (let i = 0; i < starCount; i += 1) {
        const twinkle = 0.55 + 0.45 * Math.sin(elapsed * 2.6 + starPhases[i]);
        const warm = i % 4 === 0;
        arr[i * 3] = (warm ? 1.0 : 0.85) * twinkle;
        arr[i * 3 + 1] = (warm ? 0.94 : 0.92) * twinkle;
        arr[i * 3 + 2] = (warm ? 0.7 : 1.0) * twinkle;
      }
      colAttr.needsUpdate = true;
    }

    if (snowRef.current) {
      const posAttr = snowRef.current.geometry.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < snowCount; i += 1) {
        const idx = i * 3;
        arr[idx + 1] -= snowMeta.speeds[i] * dt;
        arr[idx] += Math.sin(elapsed * 0.95 + snowMeta.drifts[i]) * 0.35 * dt;
        if (arr[idx + 1] < -7) {
          arr[idx + 1] = 7.2;
          arr[idx] = (Math.random() - 0.5) * 22;
        }
      }
      posAttr.needsUpdate = true;
    }
  });

  return (
    <>
      <color attach="background" args={['#051126']} />
      <mesh material={skyMaterial}>
        <sphereGeometry args={[48, 28, 20]} />
      </mesh>
      <points ref={starsRef} geometry={starGeo} frustumCulled={false}>
        <pointsMaterial
          map={snowSprite}
          size={0.28}
          vertexColors
          sizeAttenuation
          transparent
          opacity={0.95}
          depthWrite={false}
        />
      </points>
      <points ref={snowRef} geometry={snowGeo} frustumCulled={false}>
        <pointsMaterial
          map={snowSprite}
          color="#FFFFFF"
          size={0.18}
          sizeAttenuation
          transparent
          opacity={0.86}
          depthWrite={false}
        />
      </points>
    </>
  );
};

const GoldenHeroStar: React.FC<{ isExiting: boolean }> = ({ isExiting }) => {
  const starGroupRef = useRef<THREE.Group | null>(null);
  const starMeshRef = useRef<THREE.Mesh | null>(null);
  const starGeometry = useMemo(() => createStarGeometry(0.55, 0.24, 0.14), []);
  const starGlowTex = useMemo(() => createStarGlowTexture(), []);

  useEffect(() => {
    return () => {
      starGeometry.dispose();
      starGlowTex.dispose();
    };
  }, [starGeometry, starGlowTex]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.1);
    const elapsed = state.clock.elapsedTime;
    if (starMeshRef.current) {
      starMeshRef.current.rotation.y += dt * (isExiting ? 3.2 : 0.9);
    }
    if (starGroupRef.current) {
      const targetScale = isExiting ? 2.6 : 1 + Math.sin(elapsed * 2.2) * 0.06;
      const next = THREE.MathUtils.damp(starGroupRef.current.scale.x, targetScale, 5, dt);
      starGroupRef.current.scale.setScalar(next);
    }
  });

  return (
    <group ref={starGroupRef} position={[0, 2.35, -1.2]}>
      <pointLight color="#FFF380" intensity={4.5} distance={14} decay={1.6} />
      <sprite scale={[3.4, 3.4, 1]}>
        <spriteMaterial
          map={starGlowTex}
          transparent
          opacity={0.95}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </sprite>
      <mesh ref={starMeshRef} geometry={starGeometry}>
        <meshStandardMaterial
          color="#FFF380"
          emissive="#FDE047"
          emissiveIntensity={2.4}
          toneMapped={false}
          roughness={0.12}
          metalness={0.85}
        />
      </mesh>
    </group>
  );
};

/**
 * 3D Santa Claus, Crimson Sleigh, Gift Sack, and Galloping Reindeer flying across the sky.
 */
const SantaSleigh3D: React.FC = () => {
  const sleighRootRef = useRef<THREE.Group | null>(null);
  const leadLegsRef = useRef<THREE.Group | null>(null);
  const rearLegsRef = useRef<THREE.Group | null>(null);
  const santaArmRef = useRef<THREE.Mesh | null>(null);
  const trailRef = useRef<THREE.Points | null>(null);
  const trailSprite = useMemo(() => createSnowflakeSpriteTexture(), []);

  const runnerGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.75, -0.25, 0),
      new THREE.Vector3(-0.3, -0.32, 0),
      new THREE.Vector3(0.45, -0.32, 0),
      new THREE.Vector3(0.82, -0.1, 0),
      new THREE.Vector3(0.92, 0.08, 0),
    ]);
    return new THREE.TubeGeometry(curve, 24, 0.025, 6, false);
  }, []);

  const trailCount = 36;
  const trailGeo = useMemo(() => {
    const positions = new Float32Array(trailCount * 3);
    for (let i = 0; i < trailCount; i += 1) {
      positions[i * 3] = -0.7 - (i / trailCount) * 3.8;
      positions[i * 3 + 1] = Math.sin(i * 1.4) * 0.18;
      positions[i * 3 + 2] = Math.cos(i * 1.7) * 0.22;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      runnerGeo.dispose();
      trailGeo.dispose();
      trailSprite.dispose();
    };
  }, [runnerGeo, trailGeo, trailSprite]);

  useFrame((state) => {
    const elapsed = state.clock.elapsedTime;
    // Glide smoothly from left (-8.5) to right (+8.5) over a 4.0s loop
    const cycle = (elapsed * 0.25) % 1;
    const x = -8.5 + cycle * 17.0;
    const y = 1.65 + Math.sin(cycle * Math.PI) * 1.05 + Math.sin(elapsed * 4.5) * 0.08;
    const z = -2.2 + Math.cos(cycle * Math.PI) * 0.6;

    if (sleighRootRef.current) {
      sleighRootRef.current.position.set(x, y, z);
      sleighRootRef.current.rotation.z = Math.cos(cycle * Math.PI) * 0.14 + Math.sin(elapsed * 4.5) * 0.03;
      sleighRootRef.current.rotation.y = 0.08;
    }

    const gallop = Math.sin(elapsed * 11);
    if (leadLegsRef.current) {
      leadLegsRef.current.rotation.z = gallop * 0.35;
    }
    if (rearLegsRef.current) {
      rearLegsRef.current.rotation.z = -gallop * 0.35;
    }
    if (santaArmRef.current) {
      santaArmRef.current.rotation.z = 0.75 + Math.sin(elapsed * 7) * 0.35;
    }

    if (trailRef.current) {
      const posAttr = trailRef.current.geometry.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < trailCount; i += 1) {
        const t = i / trailCount;
        arr[i * 3] = -0.65 - t * 4.0;
        arr[i * 3 + 1] = Math.sin(elapsed * 5 + i * 0.8) * (0.08 + t * 0.28);
        arr[i * 3 + 2] = Math.cos(elapsed * 4.2 + i * 1.1) * (0.06 + t * 0.22);
      }
      posAttr.needsUpdate = true;
    }
  });

  return (
    <group ref={sleighRootRef} scale={0.92}>
      <pointLight position={[0.4, 0.6, 0.8]} color="#FDE68A" intensity={3.2} distance={8} />

      {/* Sparkle Stardust Trail Behind Sleigh */}
      <points ref={trailRef} geometry={trailGeo}>
        <pointsMaterial
          map={trailSprite}
          color="#FFF380"
          size={0.18}
          sizeAttenuation
          transparent
          opacity={0.92}
          depthWrite={false}
        />
      </points>

      {/* Crimson & Gold Sleigh */}
      <group position={[-0.35, 0, 0]}>
        <mesh position={[0, -0.02, 0.28]} geometry={runnerGeo}>
          <meshStandardMaterial color="#FCD34D" metalness={0.88} roughness={0.18} />
        </mesh>
        <mesh position={[0, -0.02, -0.28]} geometry={runnerGeo}>
          <meshStandardMaterial color="#FCD34D" metalness={0.88} roughness={0.18} />
        </mesh>
        <mesh position={[0, 0.04, 0]}>
          <boxGeometry args={[1.25, 0.36, 0.62]} />
          <meshStandardMaterial color="#DC2626" roughness={0.35} metalness={0.15} />
        </mesh>
        <mesh position={[-0.45, 0.24, 0]} rotation={[0, 0, 0.25]}>
          <boxGeometry args={[0.38, 0.42, 0.62]} />
          <meshStandardMaterial color="#B91C1C" roughness={0.38} />
        </mesh>
        {/* Golden Sleigh Trim */}
        <mesh position={[0, 0.23, 0.315]}>
          <boxGeometry args={[1.28, 0.05, 0.03]} />
          <meshStandardMaterial color="#FCD34D" metalness={0.88} roughness={0.18} />
        </mesh>
        <mesh position={[0, 0.23, -0.315]}>
          <boxGeometry args={[1.28, 0.05, 0.03]} />
          <meshStandardMaterial color="#FCD34D" metalness={0.88} roughness={0.18} />
        </mesh>

        {/* Toy Sack & Wrapped Mini Gifts */}
        <mesh position={[-0.3, 0.34, 0]}>
          <sphereGeometry args={[0.25, 14, 14]} />
          <meshStandardMaterial color="#92400E" roughness={0.85} />
        </mesh>
        <mesh position={[-0.18, 0.48, 0.14]} rotation={[0.2, 0.3, 0]}>
          <boxGeometry args={[0.16, 0.16, 0.16]} />
          <meshStandardMaterial color="#15803D" roughness={0.45} />
        </mesh>
        <mesh position={[-0.36, 0.52, -0.12]} rotation={[-0.1, 0.4, 0.2]}>
          <boxGeometry args={[0.15, 0.15, 0.15]} />
          <meshStandardMaterial color="#2563EB" roughness={0.45} />
        </mesh>

        {/* Santa Claus Seated in Sleigh */}
        <group position={[0.18, 0.32, 0]}>
          {/* Red Coat Torso */}
          <mesh position={[0, 0.05, 0]}>
            <sphereGeometry args={[0.21, 14, 14]} />
            <meshStandardMaterial color="#DC2626" roughness={0.55} />
          </mesh>
          {/* Black Belt */}
          <mesh position={[0, 0.01, 0]}>
            <cylinderGeometry args={[0.205, 0.205, 0.06, 14]} />
            <meshStandardMaterial color="#111827" roughness={0.4} />
          </mesh>
          {/* Head & Rosy Face */}
          <mesh position={[0.02, 0.28, 0]}>
            <sphereGeometry args={[0.13, 14, 14]} />
            <meshStandardMaterial color="#FED7AA" roughness={0.65} />
          </mesh>
          {/* Fluffy White Beard */}
          <mesh position={[0.08, 0.22, 0]}>
            <sphereGeometry args={[0.11, 12, 12]} />
            <meshStandardMaterial color="#F8FAFC" roughness={0.85} />
          </mesh>
          {/* Santa Hat + White Brim + Pom-Pom */}
          <mesh position={[0, 0.38, 0]}>
            <cylinderGeometry args={[0.135, 0.135, 0.05, 12]} />
            <meshStandardMaterial color="#FFFFFF" roughness={0.85} />
          </mesh>
          <mesh position={[-0.03, 0.5, 0]} rotation={[0, 0, 0.35]}>
            <coneGeometry args={[0.12, 0.26, 12]} />
            <meshStandardMaterial color="#DC2626" roughness={0.6} />
          </mesh>
          <mesh position={[-0.11, 0.62, 0]}>
            <sphereGeometry args={[0.045, 10, 10]} />
            <meshStandardMaterial color="#FFFFFF" roughness={0.85} />
          </mesh>
          {/* Waving Arm */}
          <mesh ref={santaArmRef} position={[0.08, 0.18, 0.18]} rotation={[0.2, 0, 0.75]}>
            <cylinderGeometry args={[0.045, 0.05, 0.26, 8]} />
            <meshStandardMaterial color="#DC2626" roughness={0.55} />
          </mesh>
        </group>
      </group>

      {/* Golden Reins Connecting Sleigh to Reindeer */}
      <mesh position={[0.8, 0.16, 0.14]} rotation={[0, 0, 0.06]}>
        <boxGeometry args={[1.55, 0.015, 0.015]} />
        <meshStandardMaterial color="#FCD34D" metalness={0.8} roughness={0.25} />
      </mesh>
      <mesh position={[0.8, 0.16, -0.14]} rotation={[0, 0, 0.06]}>
        <boxGeometry args={[1.55, 0.015, 0.015]} />
        <meshStandardMaterial color="#FCD34D" metalness={0.8} roughness={0.25} />
      </mesh>

      {/* Two Galloping Reindeer (Lead Reindeer with Glowing Red Nose) */}
      {[
        { x: 1.55, z: 0.2, isRudolph: true },
        { x: 1.25, z: -0.22, isRudolph: false },
      ].map((deer, idx) => (
        <group key={idx} position={[deer.x, 0.06, deer.z]}>
          {/* Body */}
          <mesh position={[0, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <capsuleGeometry args={[0.13, 0.34, 6, 10]} />
            <meshStandardMaterial color="#78350F" roughness={0.8} />
          </mesh>
          {/* Neck & Head */}
          <mesh position={[0.22, 0.16, 0]} rotation={[0, 0, -0.5]}>
            <cylinderGeometry args={[0.065, 0.085, 0.24, 8]} />
            <meshStandardMaterial color="#78350F" roughness={0.8} />
          </mesh>
          <mesh position={[0.31, 0.27, 0]}>
            <sphereGeometry args={[0.095, 10, 10]} />
            <meshStandardMaterial color="#92400E" roughness={0.78} />
          </mesh>
          {/* Antlers */}
          <mesh position={[0.28, 0.4, 0.05]} rotation={[0.25, 0, -0.2]}>
            <cylinderGeometry args={[0.012, 0.016, 0.18, 6]} />
            <meshStandardMaterial color="#D97706" roughness={0.7} />
          </mesh>
          <mesh position={[0.28, 0.4, -0.05]} rotation={[-0.25, 0, -0.2]}>
            <cylinderGeometry args={[0.012, 0.016, 0.18, 6]} />
            <meshStandardMaterial color="#D97706" roughness={0.7} />
          </mesh>
          {/* Glowing Red Rudolph Nose */}
          {deer.isRudolph && (
            <mesh position={[0.41, 0.26, 0]}>
              <sphereGeometry args={[0.036, 10, 10]} />
              <meshStandardMaterial
                color="#EF4444"
                emissive="#EF4444"
                emissiveIntensity={2.5}
                toneMapped={false}
              />
            </mesh>
          )}
          {/* Animated Legs */}
          <group ref={idx === 0 ? leadLegsRef : undefined} position={[0.14, -0.12, 0]}>
            <mesh position={[0, -0.1, 0.06]}>
              <cylinderGeometry args={[0.025, 0.02, 0.22, 6]} />
              <meshStandardMaterial color="#5C280A" roughness={0.85} />
            </mesh>
            <mesh position={[0, -0.1, -0.06]}>
              <cylinderGeometry args={[0.025, 0.02, 0.22, 6]} />
              <meshStandardMaterial color="#5C280A" roughness={0.85} />
            </mesh>
          </group>
          <group ref={idx === 0 ? rearLegsRef : undefined} position={[-0.16, -0.12, 0]}>
            <mesh position={[0, -0.1, 0.06]}>
              <cylinderGeometry args={[0.025, 0.02, 0.22, 6]} />
              <meshStandardMaterial color="#5C280A" roughness={0.85} />
            </mesh>
            <mesh position={[0, -0.1, -0.06]}>
              <cylinderGeometry args={[0.025, 0.02, 0.22, 6]} />
              <meshStandardMaterial color="#5C280A" roughness={0.85} />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  );
};

export const GreetingSceneCanvas: React.FC<GreetingSceneCanvasProps> = ({ isExiting }) => {
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);
  const [contextLost, setContextLost] = useState(false);

  if (contextLost) {
    return <div className="h-full w-full bg-[#06142B]" />;
  }

  return (
    <GreetingErrorBoundary>
      <div className="h-full w-full">
        <Canvas
          dpr={isSoftwareGl ? 1 : [1, 2]}
          frameloop={isSoftwareGl ? 'demand' : 'always'}
          camera={{ position: [0, 0.6, 8.2], fov: 48, near: 0.2, far: 100 }}
          gl={{
            antialias: !isSoftwareGl,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.1,
          }}
          onCreated={({ gl }) => {
            gl.domElement.addEventListener('webglcontextlost', (e) => {
              e.preventDefault();
              setContextLost(true);
            });
            gl.domElement.addEventListener('webglcontextrestored', () => {
              setContextLost(false);
            });
          }}
        >
          <SoftwareLoopPacer enabled={isSoftwareGl} />
          <hemisphereLight args={['#7AA7E8', '#152742', 0.75]} />
          <directionalLight position={[6, 8, 6]} intensity={1.3} color="#FFF3D1" />

          <GreetingEnvironmentAndSky />
          <GoldenHeroStar isExiting={isExiting} />
          <SantaSleigh3D />

          <Sparkles
            count={isSoftwareGl ? 32 : 70}
            scale={[14, 7.5, 6]}
            position={[0, 0.5, 0]}
            size={2.6}
            speed={0.45}
            opacity={0.82}
            color="#FDE68A"
          />

          {!isSoftwareGl && (
            <EffectComposer multisampling={0}>
              <Bloom
                mipmapBlur
                luminanceThreshold={1.06}
                intensity={0.9}
                radius={0.68}
              />
            </EffectComposer>
          )}
        </Canvas>
      </div>
    </GreetingErrorBoundary>
  );
};
