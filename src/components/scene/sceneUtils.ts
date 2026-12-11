import * as THREE from 'three';

export function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const rendererStr = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return false;
  }
}

export interface SnowPBRTextures {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export function createSnowPBRTextures(repeatX = 14, repeatY = 14): SnowPBRTextures {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  [colorCanvas, bumpCanvas, roughCanvas].forEach((c) => {
    c.width = size;
    c.height = size;
  });

  const cCtx = colorCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');

  if (cCtx && bCtx && rCtx) {
    cCtx.fillStyle = '#EEF5FF';
    cCtx.fillRect(0, 0, size, size);

    bCtx.fillStyle = '#828282';
    bCtx.fillRect(0, 0, size, size);

    rCtx.fillStyle = '#D8D8D8'; // ~0.85 baseline snow roughness
    rCtx.fillRect(0, 0, size, size);

    // Soft packed drift undulations
    for (let i = 0; i < 420; i += 1) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const radius = 6 + Math.random() * 18;
      const tone = 228 + Math.floor(Math.random() * 27);
      cCtx.fillStyle = `rgba(${tone - 8}, ${tone - 2}, ${Math.min(255, tone + 5)}, 0.14)`;
      cCtx.beginPath();
      cCtx.arc(x, y, radius, 0, Math.PI * 2);
      cCtx.fill();

      const bTone = 95 + Math.floor(Math.random() * 75);
      bCtx.fillStyle = `rgba(${bTone}, ${bTone}, ${bTone}, 0.25)`;
      bCtx.beginPath();
      bCtx.arc(x, y, radius * 0.75, 0, Math.PI * 2);
      bCtx.fill();
    }

    // Fine crystalline ice sparkles (low-roughness glints + sharp bump grains)
    for (let i = 0; i < 2600; i += 1) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = 0.5 + Math.random() * 1.4;
      const isSparkle = i % 7 === 0;
      const bShade = isSparkle ? 235 : 105 + Math.floor(Math.random() * 110);
      bCtx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
      bCtx.fillRect(x, y, r, r);

      const rShade = isSparkle ? 72 + Math.floor(Math.random() * 45) : 185 + Math.floor(Math.random() * 55);
      rCtx.fillStyle = `rgb(${rShade},${rShade},${rShade})`;
      rCtx.fillRect(x, y, r, r);
    }
  }

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;

  [colorMap, bumpMap, roughnessMap].forEach((tex) => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  });

  return { colorMap, bumpMap, roughnessMap };
}

export interface PineNeedleTextures {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export function createPineNeedleTextures(): PineNeedleTextures {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  [colorCanvas, bumpCanvas, roughCanvas].forEach((c) => {
    c.width = size;
    c.height = size;
  });

  const cCtx = colorCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');

  if (cCtx && bCtx && rCtx) {
    const grad = cCtx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#4EE365');
    grad.addColorStop(0.5, '#2BB943');
    grad.addColorStop(1, '#1B8230');
    cCtx.fillStyle = grad;
    cCtx.fillRect(0, 0, size, size);

    bCtx.fillStyle = '#747474';
    bCtx.fillRect(0, 0, size, size);

    rCtx.fillStyle = '#9C9C9C';
    rCtx.fillRect(0, 0, size, size);

    const greens = ['#1B7A2C', '#228B22', '#28A83B', '#32CD32', '#52E064'];
    // Dense layered pine needle strokes
    for (let i = 0; i < 4000; i += 1) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const len = 6 + Math.random() * 11;
      const angle = Math.PI / 2 + (Math.random() - 0.5) * 1.1;
      const dx = Math.cos(angle) * len;
      const dy = Math.sin(angle) * len;

      const isFrostTip = i % 24 === 0 && y < size * 0.35;
      cCtx.strokeStyle = isFrostTip
        ? 'rgba(232, 248, 255, 0.5)'
        : greens[i % greens.length];
      cCtx.lineWidth = 1.2 + Math.random() * 1.2;
      cCtx.beginPath();
      cCtx.moveTo(x, y);
      cCtx.lineTo(x + dx, y + dy);
      cCtx.stroke();

      const bVal = isFrostTip ? 235 : 120 + (i % 95);
      bCtx.strokeStyle = `rgb(${bVal},${bVal},${bVal})`;
      bCtx.lineWidth = 1.3;
      bCtx.beginPath();
      bCtx.moveTo(x, y);
      bCtx.lineTo(x + dx, y + dy);
      bCtx.stroke();

      const rVal = 110 + (i % 85);
      rCtx.strokeStyle = `rgb(${rVal},${rVal},${rVal})`;
      rCtx.lineWidth = 1.2;
      rCtx.beginPath();
      rCtx.moveTo(x, y);
      rCtx.lineTo(x + dx, y + dy);
      rCtx.stroke();
    }
  }

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;

  [colorMap, bumpMap, roughnessMap].forEach((tex) => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 2);
  });

  return { colorMap, bumpMap, roughnessMap };
}

/**
 * Sculpts an organic ruffled pine-bough tier instead of a rigid geometric cone.
 */
export function createSculptedPineTierGeometry(
  radius: number,
  height: number,
  radialSegments = 24,
  boughCount = 9,
  seed = 0
): THREE.BufferGeometry {
  const geom = new THREE.ConeGeometry(radius, height, radialSegments, 6, false);
  const pos = geom.attributes.position;

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const radialDist = Math.hypot(x, z);

    if (radialDist > 0.04) {
      const angle = Math.atan2(z, x);
      const rNorm = Math.min(radialDist / radius, 1.15);
      const boughWave = Math.sin(angle * boughCount + seed * 1.7 + y * 1.4);
      const fineNoise = Math.cos(angle * (boughCount * 2 + 1) - seed) * 0.5;
      const radialScale = 1 + (boughWave * 0.14 + fineNoise * 0.06) * rNorm;
      const sag = (0.12 + Math.max(0, boughWave) * 0.09) * rNorm * rNorm;

      pos.setX(i, x * radialScale);
      pos.setZ(i, z * radialScale);
      pos.setY(i, y - sag);
    }
  }

  geom.computeVertexNormals();
  return geom;
}

export interface KnittedTextures {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

export function createKnittedFabricTextures(
  baseHex = '#C81E1E',
  ribHex = '#991B1B'
): KnittedTextures {
  const size = 128;
  const colorCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  colorCanvas.width = bumpCanvas.width = size;
  colorCanvas.height = bumpCanvas.height = size;

  const cCtx = colorCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');

  if (cCtx && bCtx) {
    cCtx.fillStyle = baseHex;
    cCtx.fillRect(0, 0, size, size);

    bCtx.fillStyle = '#7A7A7A';
    bCtx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y += 8) {
      for (let x = 0; x < size; x += 8) {
        cCtx.strokeStyle = ribHex;
        cCtx.lineWidth = 2;
        cCtx.beginPath();
        cCtx.moveTo(x, y);
        cCtx.lineTo(x + 4, y + 6);
        cCtx.lineTo(x + 8, y);
        cCtx.stroke();

        bCtx.strokeStyle = '#DCDCDC';
        bCtx.lineWidth = 2.2;
        bCtx.beginPath();
        bCtx.moveTo(x, y + 1);
        bCtx.lineTo(x + 4, y + 7);
        bCtx.lineTo(x + 8, y + 1);
        bCtx.stroke();
      }
    }
  }

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;

  [colorMap, bumpMap].forEach((tex) => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 2);
  });

  return { colorMap, bumpMap };
}

export function createCarrotTextures(): KnittedTextures {
  const size = 128;
  const colorCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  colorCanvas.width = bumpCanvas.width = size;
  colorCanvas.height = bumpCanvas.height = size;

  const cCtx = colorCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');

  if (cCtx && bCtx) {
    cCtx.fillStyle = '#F97316';
    cCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#909090';
    bCtx.fillRect(0, 0, size, size);

    for (let y = 6; y < size; y += 11) {
      cCtx.strokeStyle = '#C2410C';
      cCtx.lineWidth = 2;
      cCtx.beginPath();
      cCtx.moveTo(0, y);
      cCtx.lineTo(size, y + (Math.random() - 0.5) * 3);
      cCtx.stroke();

      bCtx.strokeStyle = '#383838';
      bCtx.lineWidth = 2;
      bCtx.beginPath();
      bCtx.moveTo(0, y);
      bCtx.lineTo(size, y);
      bCtx.stroke();
    }
  }

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;

  return { colorMap, bumpMap };
}

export function createVelvetGiftTextures(): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 128;
  const bumpCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  bumpCanvas.width = roughCanvas.width = size;
  bumpCanvas.height = roughCanvas.height = size;

  const bCtx = bumpCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');

  if (bCtx && rCtx) {
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#9E9E9E';
    rCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < size; i += 4) {
      bCtx.strokeStyle = i % 8 === 0 ? '#A0A0A0' : '#686868';
      bCtx.lineWidth = 1;
      bCtx.beginPath();
      bCtx.moveTo(i, 0);
      bCtx.lineTo(0, i);
      bCtx.moveTo(size, i);
      bCtx.lineTo(i, size);
      bCtx.stroke();

      const rTone = i % 8 === 0 ? '#B8B8B8' : '#858585';
      rCtx.strokeStyle = rTone;
      rCtx.beginPath();
      rCtx.moveTo(i, 0);
      rCtx.lineTo(0, i);
      rCtx.stroke();
    }
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;

  [bumpMap, roughnessMap].forEach((tex) => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
  });

  return { bumpMap, roughnessMap };
}

export function createMoonSurfaceTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#FFFBEB';
    ctx.fillRect(0, 0, size, size);

    // Subtle soft lunar maria shading
    const maria = [
      { x: 95, y: 85, r: 42, a: 0.14 },
      { x: 145, y: 120, r: 34, a: 0.12 },
      { x: 75, y: 145, r: 28, a: 0.1 },
      { x: 165, y: 78, r: 24, a: 0.09 },
      { x: 120, y: 165, r: 22, a: 0.11 },
    ];
    maria.forEach((m) => {
      const grad = ctx.createRadialGradient(m.x, m.y, 4, m.x, m.y, m.r);
      grad.addColorStop(0, `rgba(148, 163, 184, ${m.a})`);
      grad.addColorStop(1, 'rgba(148, 163, 184, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSnowflakeSpriteTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      1,
      size / 2,
      size / 2,
      size / 2
    );
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.45, 'rgba(235, 246, 255, 0.85)');
    grad.addColorStop(1, 'rgba(235, 246, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      4,
      size / 2,
      size / 2,
      size / 2
    );
    grad.addColorStop(0, 'rgba(7, 20, 42, 0.62)');
    grad.addColorStop(0.6, 'rgba(10, 26, 52, 0.25)');
    grad.addColorStop(1, 'rgba(10, 26, 52, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createMoonGlowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      10,
      size / 2,
      size / 2,
      size / 2
    );
    grad.addColorStop(0, 'rgba(255, 251, 235, 0.65)');
    grad.addColorStop(0.28, 'rgba(219, 234, 254, 0.28)');
    grad.addColorStop(0.62, 'rgba(147, 197, 253, 0.09)');
    grad.addColorStop(1, 'rgba(147, 197, 253, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createStarGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      2,
      size / 2,
      size / 2,
      size / 2
    );
    grad.addColorStop(0, 'rgba(255, 248, 175, 0.96)');
    grad.addColorStop(0.28, 'rgba(255, 243, 128, 0.62)');
    grad.addColorStop(0.62, 'rgba(251, 191, 36, 0.22)');
    grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createPolaroidCardTexture(variant: number): THREE.CanvasTexture {
  const w = 128;
  const h = 156;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Classic Polaroid cream-white paper frame
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, w - 3, h - 3);

    // Photo window
    const px = 11;
    const py = 11;
    const pw = w - 22;
    const ph = 104;

    const v = variant % 4;
    if (v === 0) {
      // Cozy crimson backdrop with golden star & mini pine tree
      ctx.fillStyle = '#991B1B';
      ctx.fillRect(px, py, pw, ph);
      ctx.fillStyle = '#228B22';
      ctx.beginPath();
      ctx.moveTo(w / 2, py + 20);
      ctx.lineTo(w / 2 + 28, py + 84);
      ctx.lineTo(w / 2 - 28, py + 84);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFF380';
      ctx.beginPath();
      ctx.arc(w / 2, py + 20, 7, 0, Math.PI * 2);
      ctx.fill();
    } else if (v === 1) {
      // Starry midnight sky with miniature smiling snowman
      ctx.fillStyle = '#1E3A8A';
      ctx.fillRect(px, py, pw, ph);
      ctx.fillStyle = '#E0F2FE';
      ctx.fillRect(px, py + 76, pw, ph - 76);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(w / 2, py + 68, 17, 0, Math.PI * 2);
      ctx.arc(w / 2, py + 44, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(w / 2 - 12, py + 52, 24, 5);
    } else if (v === 2) {
      // Emerald holiday card with gold-wrapped gift silhouette
      ctx.fillStyle = '#065F46';
      ctx.fillRect(px, py, pw, ph);
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(w / 2 - 20, py + 38, 40, 38);
      ctx.fillStyle = '#FCD34D';
      ctx.fillRect(w / 2 - 4, py + 38, 8, 38);
      ctx.fillRect(w / 2 - 20, py + 52, 40, 8);
    } else {
      // Warm amber hearth with golden sleigh bell & snowflakes
      ctx.fillStyle = '#7C2D12';
      ctx.fillRect(px, py, pw, ph);
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(w / 2, py + 48, 18, Math.PI, 0);
      ctx.lineTo(w / 2 + 24, py + 72);
      ctx.lineTo(w / 2 - 24, py + 72);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(px + 18, py + 20, 3, 0, Math.PI * 2);
      ctx.arc(px + pw - 16, py + 26, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle handwritten caption lines on bottom white margin
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(26, 134);
    ctx.lineTo(68, 134);
    ctx.moveTo(76, 134);
    ctx.lineTo(100, 134);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createStarGeometry(
  outerRadius = 0.42,
  innerRadius = 0.18,
  depth = 0.12
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const points = 5;
  for (let i = 0; i < points * 2; i += 1) {
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const radius = i % 2 === 0 ? outerRadius : innerRadius;
    const x = Math.cos(angle) * radius;
    const y = -Math.sin(angle) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  geom.center();
  return geom;
}
