import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export interface DevPathController {
  setProgress: (p: number) => void;
  setActiveEpoch: (idx: number) => void;
  destroy: () => void;
}

interface EpochPalette {
  primary: THREE.Color;
  secondary: THREE.Color;
  accent: THREE.Color;
  bgTint: THREE.Color;
}

const EPOCH_PALETTES: EpochPalette[] = [
  // 2020: Molten Amber + Coral Rose + Warm Gold
  {
    primary: new THREE.Color('#f59e0b'),
    secondary: new THREE.Color('#fb7185'),
    accent: new THREE.Color('#fde68a'),
    bgTint: new THREE.Color('#160c08'),
  },
  // 2022: Electric Cyan + Cobalt Violet + Neon Magenta
  {
    primary: new THREE.Color('#38bdf8'),
    secondary: new THREE.Color('#818cf8'),
    accent: new THREE.Color('#e879f9'),
    bgTint: new THREE.Color('#080d1a'),
  },
  // 2024: Emerald Jade + Teal Aurora + Solar Amber
  {
    primary: new THREE.Color('#10b981'),
    secondary: new THREE.Color('#22d3ee'),
    accent: new THREE.Color('#fbbf24'),
    bgTint: new THREE.Color('#061412'),
  },
  // 2026: Prismatic Sovereign (Solar Gold + Crimson Rose + Cyan)
  {
    primary: new THREE.Color('#f59e0b'),
    secondary: new THREE.Color('#ec4899'),
    accent: new THREE.Color('#22d3ee'),
    bgTint: new THREE.Color('#140814'),
  },
];

// ============================================================================
// 1. IRIDESCENT THIN-FILM CRYSTAL SHADER
// ============================================================================
const CRYSTAL_VERT = `
  varying vec3 vNormalW;
  varying vec3 vViewDirW;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = position;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vViewDirW = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const CRYSTAL_FRAG = `
  uniform float uTime;
  uniform float uFocus;
  uniform vec3  uColorA;
  uniform vec3  uColorB;
  uniform vec3  uColorC;

  varying vec3 vNormalW;
  varying vec3 vViewDirW;
  varying vec3 vLocalPos;

  // Smooth cosine spectrum for thin-film iridescence
  vec3 thinFilm(float t) {
    return 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
  }

  void main() {
    vec3 N = normalize(vNormalW);
    vec3 V = normalize(vViewDirW);
    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 2.4);

    // Animated internal energy veins
    float wave = sin(vLocalPos.y * 4.2 - uTime * 2.1 + vLocalPos.x * 2.5) * 0.5 + 0.5;
    float shimmer = thinFilm(ndotv * 1.15 + uTime * 0.08 + vLocalPos.z * 0.25).r;

    vec3 baseCol = mix(uColorA * 0.32, uColorB * 0.58, wave);
    vec3 iriCol = mix(uColorB, uColorC, shimmer);
    vec3 rimCol = mix(uColorA, iriCol, 0.65) * (0.95 + 0.35 * uFocus);

    vec3 finalCol = mix(baseCol, rimCol, fresnel * 0.82 + 0.16 * wave);
    // Specular highlight
    vec3 H = normalize(V + normalize(vec3(0.4, 0.8, 0.5)));
    float spec = pow(max(dot(N, H), 0.0), 42.0);
    finalCol += uColorC * spec * 0.65;

    gl_FragColor = vec4(finalCol, 0.94);
  }
`;

// ============================================================================
// 2. FLOWING PRISMATIC RIBBON SHADER (Valid GLSL, rich multi-band energy)
// ============================================================================
const RIBBON_VERT = `
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vViewDirW;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vViewDirW = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const RIBBON_FRAG = `
  uniform float uTime;
  uniform float uProgress;
  uniform vec3  uColorA;
  uniform vec3  uColorB;
  uniform vec3  uColorC;

  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vViewDirW;

  void main() {
    vec3 N = normalize(vNormalW);
    vec3 V = normalize(vViewDirW);
    float rim = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 1.8);

    float flow1 = fract(vUv.x * 4.0 - uTime * 0.26);
    float pulse1 = exp(-pow((flow1 - 0.5) * 5.2, 2.0));

    float flow2 = fract(vUv.x * 7.0 - uTime * 0.42 + 0.35);
    float pulse2 = exp(-pow((flow2 - 0.5) * 6.5, 2.0));

    float band = sin(vUv.y * 12.566 + uTime * 1.6) * 0.5 + 0.5;
    vec3 spectrum = mix(uColorA, uColorB, smoothstep(0.0, 0.65, vUv.x));
    spectrum = mix(spectrum, uColorC, band * 0.45 + pulse2 * 0.55);

    float trailMask = smoothstep(uProgress + 0.22, uProgress - 0.06, vUv.x);
    float brightness = 0.28 + 0.72 * trailMask;

    vec3 col = spectrum * (0.55 + 0.9 * pulse1 + 0.65 * rim) * brightness;
    float alpha = clamp(0.28 + 0.55 * pulse1 + 0.35 * rim, 0.15, 0.95) * (0.4 + 0.6 * trailMask);

    gl_FragColor = vec4(col, alpha);
  }
`;

// ============================================================================
// 3. CAUSTIC LIQUID-GLASS TERRAIN FLOOR SHADER
// ============================================================================
const FLOOR_VERT = `
  uniform float uTime;
  varying vec2 vWorldXZ;
  varying float vElev;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    float waveA = sin(worldPos.x * 0.28 + uTime * 0.7) * cos(worldPos.z * 0.22 - uTime * 0.55);
    float waveB = sin((worldPos.x + worldPos.z) * 0.18 - uTime * 0.45);
    float elev = waveA * 0.42 + waveB * 0.25;
    worldPos.y += elev;

    vWorldXZ = worldPos.xz;
    vElev = elev;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const FLOOR_FRAG = `
  uniform float uTime;
  uniform vec3  uColorA;
  uniform vec3  uColorB;
  uniform vec3  uCamPos;

  varying vec2 vWorldXZ;
  varying float vElev;

  void main() {
    // Caustic interference pattern
    vec2 p = vWorldXZ * 0.26;
    float c1 = sin(p.x * 2.1 + uTime * 0.8 + sin(p.y * 1.7 - uTime * 0.6));
    float c2 = cos(p.y * 2.3 - uTime * 0.7 + cos(p.x * 1.9 + uTime * 0.5));
    float caustic = pow(clamp(1.0 - abs(c1 + c2) * 0.5, 0.0, 1.0), 4.0);

    // Subtle architectural coordinate grid
    vec2 gridUv = abs(fract(vWorldXZ * 0.35 - 0.5) - 0.5) / fwidth(vWorldXZ * 0.35);
    float gridLine = 1.0 - min(min(gridUv.x, gridUv.y), 1.0);

    float dist = length(vWorldXZ - uCamPos.xz);
    float fade = smoothstep(52.0, 6.0, dist);

    vec3 baseCol = mix(uColorA, uColorB, clamp(vElev * 0.8 + 0.5, 0.0, 1.0));
    vec3 col = baseCol * (caustic * 0.65 + gridLine * 0.16);
    float alpha = clamp((caustic * 0.42 + gridLine * 0.12) * fade, 0.0, 0.75);

    gl_FragColor = vec4(col, alpha);
  }
`;

// ============================================================================
// 4. CHROMATIC BOKEH PARTICLE SHADER
// ============================================================================
const BOKEH_VERT = `
  attribute float aSize;
  attribute float aPhase;
  attribute vec3  aColor;

  uniform float uTime;
  uniform float uPixelRatio;

  varying vec3  vColor;
  varying float vAlpha;

  void main() {
    vColor = aColor;
    vec3 pos = position;
    pos.y += sin(uTime * 0.6 + aPhase) * 0.45;
    pos.x += cos(uTime * 0.45 + aPhase * 1.3) * 0.35;

    vAlpha = 0.42 + 0.58 * (0.5 + 0.5 * sin(uTime * 1.4 + aPhase));

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    float dist = max(1.5, -mvPos.z);
    gl_PointSize = clamp(aSize * uPixelRatio * (38.0 / dist), 2.0, 34.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const BOKEH_FRAG = `
  varying vec3  vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    // Soft bokeh ring + glowing core
    float core = exp(-d * d * 22.0);
    float ring = smoothstep(0.48, 0.36, d) * smoothstep(0.18, 0.34, d) * 0.45;
    float alpha = (core + ring) * vAlpha;

    gl_FragColor = vec4(mix(vColor, vec3(1.0), core * 0.45), clamp(alpha, 0.0, 0.95));
  }
`;

// ============================================================================
// 5. VOLUMETRIC LIGHT BEAM TEXTURE (Pre-baked gradient)
// ============================================================================
function createBeamTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.22)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.45)');
  grad.addColorStop(0.75, 'rgba(255,255,255,0.18)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);

  // Horizontal soft falloff
  ctx.globalCompositeOperation = 'destination-in';
  const hGrad = ctx.createLinearGradient(0, 0, 128, 0);
  hGrad.addColorStop(0, 'rgba(255,255,255,0)');
  hGrad.addColorStop(0.5, 'rgba(255,255,255,1)');
  hGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, 0, 128, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

// ============================================================================
// 6. ARCHITECTURAL EPOCH SCULPTURES (Rich PBR + Iridescent Shaders)
// ============================================================================
interface MonumentHandle {
  group: THREE.Group;
  crystalMat: THREE.ShaderMaterial;
  spinParts: { obj: THREE.Object3D; speedX: number; speedY: number; speedZ: number }[];
  beamMat: THREE.MeshBasicMaterial;
}

function buildEpochMonument(
  idx: number,
  palette: EpochPalette,
  beamTex: THREE.CanvasTexture,
  geos: THREE.BufferGeometry[],
  mats: THREE.Material[]
): MonumentHandle {
  const group = new THREE.Group();
  const spinParts: MonumentHandle['spinParts'] = [];

  const crystalMat = new THREE.ShaderMaterial({
    vertexShader: CRYSTAL_VERT,
    fragmentShader: CRYSTAL_FRAG,
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uFocus: { value: idx === 0 ? 1 : 0 },
      uColorA: { value: palette.primary.clone() },
      uColorB: { value: palette.secondary.clone() },
      uColorC: { value: palette.accent.clone() },
    },
  });
  mats.push(crystalMat);

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd6d3d1,
    metalness: 0.92,
    roughness: 0.14,
    envMapIntensity: 1.6,
  });
  const tintedGlassMat = new THREE.MeshPhysicalMaterial({
    color: palette.secondary,
    metalness: 0.22,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.75,
    emissive: palette.primary,
    emissiveIntensity: 0.24,
    transparent: true,
    opacity: 0.82,
  });
  const glowRingMat = new THREE.MeshStandardMaterial({
    color: palette.primary,
    emissive: palette.primary,
    emissiveIntensity: 0.72,
    metalness: 0.65,
    roughness: 0.22,
  });
  const accentRingMat = new THREE.MeshStandardMaterial({
    color: palette.secondary,
    emissive: palette.secondary,
    emissiveIntensity: 0.68,
    metalness: 0.65,
    roughness: 0.22,
  });
  mats.push(chromeMat, tintedGlassMat, glowRingMat, accentRingMat);

  if (idx === 0) {
    // 2020: THE FOUNDATION FORGE — Faceted Amber/Rose Crystal + Chrome Gyro Rings + Orbiting Shards
    const coreGeo = new THREE.IcosahedronGeometry(1.35, 1);
    geos.push(coreGeo);
    const core = new THREE.Mesh(coreGeo, crystalMat);
    group.add(core);
    spinParts.push({ obj: core, speedX: 0.15, speedY: 0.35, speedZ: 0.05 });

    const ringGeo1 = new THREE.TorusGeometry(2.15, 0.048, 14, 64);
    const ringGeo2 = new THREE.TorusGeometry(2.55, 0.036, 12, 64);
    geos.push(ringGeo1, ringGeo2);

    const ring1 = new THREE.Mesh(ringGeo1, chromeMat);
    ring1.rotation.x = Math.PI * 0.35;
    group.add(ring1);
    spinParts.push({ obj: ring1, speedX: 0.25, speedY: 0.4, speedZ: 0.1 });

    const ring2 = new THREE.Mesh(ringGeo2, glowRingMat);
    ring2.rotation.y = Math.PI * 0.4;
    group.add(ring2);
    spinParts.push({ obj: ring2, speedX: -0.2, speedY: 0.3, speedZ: -0.25 });

    // Orbiting crystal shards batched into 2 InstancedMeshes (2 draw calls instead of 10)
    const shardGeo = new THREE.OctahedronGeometry(0.24, 0);
    geos.push(shardGeo);
    const shardCluster = new THREE.Group();
    const shardInstA = new THREE.InstancedMesh(shardGeo, tintedGlassMat, 5);
    const shardInstB = new THREE.InstancedMesh(shardGeo, glowRingMat, 5);
    const dummy = new THREE.Object3D();
    for (let s = 0; s < 10; s++) {
      const a = (s / 10) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * 3.3, Math.sin(a * 2) * 0.55, Math.sin(a) * 3.3);
      dummy.scale.set(0.8, 1.8, 0.8);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      if (s % 2 === 0) {
        shardInstA.setMatrixAt(s >> 1, dummy.matrix);
      } else {
        shardInstB.setMatrixAt(s >> 1, dummy.matrix);
      }
    }
    shardInstA.instanceMatrix.needsUpdate = true;
    shardInstB.instanceMatrix.needsUpdate = true;
    shardCluster.add(shardInstA, shardInstB);
    group.add(shardCluster);
    spinParts.push({ obj: shardCluster, speedX: 0, speedY: 0.38, speedZ: 0.08 });
  } else if (idx === 1) {
    // 2022: THE MODULAR MATRIX — Floating Cyan/Violet Glass Polyhedra + Fiber Halos
    const centerGeo = new THREE.OctahedronGeometry(1.28, 0);
    geos.push(centerGeo);
    const center = new THREE.Mesh(centerGeo, crystalMat);
    group.add(center);
    spinParts.push({ obj: center, speedX: 0.2, speedY: 0.45, speedZ: 0.15 });

    const satGeo = new THREE.BoxGeometry(0.62, 0.62, 0.62);
    geos.push(satGeo);
    const satGroup = new THREE.Group();
    const offsets = [
      [2.1, 0.9, 0.6],
      [-2.0, -0.7, 0.9],
      [0.8, -1.8, -1.3],
      [-1.1, 1.7, -1.1],
    ];
    offsets.forEach(([x, y, z], k) => {
      const sat = new THREE.Mesh(satGeo, k % 2 === 0 ? tintedGlassMat : chromeMat);
      sat.position.set(x, y, z);
      sat.rotation.set(k * 0.7, k * 1.1, 0);
      satGroup.add(sat);
    });
    group.add(satGroup);
    spinParts.push({ obj: satGroup, speedX: 0.12, speedY: -0.32, speedZ: 0.18 });

    const arcGeo = new THREE.TorusGeometry(2.7, 0.045, 12, 64);
    geos.push(arcGeo);
    const arc1 = new THREE.Mesh(arcGeo, glowRingMat);
    arc1.rotation.set(0.9, 0.4, 0);
    group.add(arc1);
    spinParts.push({ obj: arc1, speedX: 0.35, speedY: 0.25, speedZ: 0.1 });

    const arc2 = new THREE.Mesh(arcGeo, accentRingMat);
    arc2.scale.setScalar(1.16);
    arc2.rotation.set(-0.7, 1.1, 0.3);
    group.add(arc2);
    spinParts.push({ obj: arc2, speedX: -0.22, speedY: 0.35, speedZ: -0.28 });
  } else if (idx === 2) {
    // 2024: THE PRECISION LOOM — Double-Helix Iridescent Fins + Levitating Diamond Core
    const diamondGeo = new THREE.ConeGeometry(1.1, 2.2, 6);
    geos.push(diamondGeo);
    const topCone = new THREE.Mesh(diamondGeo, crystalMat);
    topCone.position.y = 1.1;
    const botCone = new THREE.Mesh(diamondGeo, crystalMat);
    botCone.position.y = -1.1;
    botCone.rotation.x = Math.PI;
    const diamond = new THREE.Group();
    diamond.add(topCone, botCone);
    diamond.scale.setScalar(0.82);
    group.add(diamond);
    spinParts.push({ obj: diamond, speedX: 0, speedY: 0.5, speedZ: 0.06 });

    const finGeo = new THREE.BoxGeometry(0.18, 0.85, 0.52);
    geos.push(finGeo);
    const helix = new THREE.Group();
    // Batch 32 helix fins into 3 InstancedMeshes (3 draw calls instead of 32)
    const finInstGlass = new THREE.InstancedMesh(finGeo, tintedGlassMat, 8);
    const finInstChrome = new THREE.InstancedMesh(finGeo, chromeMat, 8);
    const finInstGlow = new THREE.InstancedMesh(finGeo, glowRingMat, 16);
    const finDummy = new THREE.Object3D();
    for (let i = 0; i < 16; i++) {
      const t = i / 16;
      const a = t * Math.PI * 2;
      const y = (t - 0.5) * 3.6;
      finDummy.position.set(Math.cos(a) * 2.25, y, Math.sin(a) * 2.25);
      finDummy.lookAt(0, y, 0);
      finDummy.updateMatrix();
      if (i % 2 === 0) {
        finInstGlass.setMatrixAt(i >> 1, finDummy.matrix);
      } else {
        finInstChrome.setMatrixAt(i >> 1, finDummy.matrix);
      }

      finDummy.position.set(Math.cos(a + Math.PI) * 2.25, y, Math.sin(a + Math.PI) * 2.25);
      finDummy.lookAt(0, y, 0);
      finDummy.updateMatrix();
      finInstGlow.setMatrixAt(i, finDummy.matrix);
    }
    finInstGlass.instanceMatrix.needsUpdate = true;
    finInstChrome.instanceMatrix.needsUpdate = true;
    finInstGlow.instanceMatrix.needsUpdate = true;
    helix.add(finInstGlass, finInstChrome, finInstGlow);
    group.add(helix);
    spinParts.push({ obj: helix, speedX: 0.08, speedY: -0.35, speedZ: 0.05 });
  } else {
    // 2026: THE SOVEREIGN ENGINE — Iridescent TorusKnot + Triple Chromatic Harmonics
    const knotGeo = new THREE.TorusKnotGeometry(1.38, 0.34, 112, 20, 3, 5);
    geos.push(knotGeo);
    const knot = new THREE.Mesh(knotGeo, crystalMat);
    group.add(knot);
    spinParts.push({ obj: knot, speedX: 0.16, speedY: 0.32, speedZ: 0.08 });

    const haloGeo = new THREE.TorusGeometry(2.75, 0.055, 14, 72);
    geos.push(haloGeo);

    const halo1 = new THREE.Mesh(haloGeo, glowRingMat);
    halo1.rotation.set(0.55, 0.2, 0);
    group.add(halo1);
    spinParts.push({ obj: halo1, speedX: 0.28, speedY: 0.42, speedZ: -0.15 });

    const halo2 = new THREE.Mesh(haloGeo, accentRingMat);
    halo2.scale.setScalar(1.18);
    halo2.rotation.set(-0.65, 0.85, 0.2);
    group.add(halo2);
    spinParts.push({ obj: halo2, speedX: -0.25, speedY: 0.32, speedZ: 0.26 });

    const halo3 = new THREE.Mesh(haloGeo, chromeMat);
    halo3.scale.setScalar(1.35);
    halo3.rotation.set(1.2, -0.4, 0.5);
    group.add(halo3);
    spinParts.push({ obj: halo3, speedX: 0.14, speedY: -0.22, speedZ: 0.32 });
  }

  // Soft vertical volumetric light shaft behind monument
  const beamGeo = new THREE.PlaneGeometry(4.8, 12.0);
  geos.push(beamGeo);
  const beamMat = new THREE.MeshBasicMaterial({
    map: beamTex,
    color: palette.primary,
    transparent: true,
    opacity: 0.11,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  mats.push(beamMat);
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.set(0, 0.6, -1.4);
  group.add(beam);

  return { group, crystalMat, spinParts, beamMat };
}

// ============================================================================
// 7. MAIN CONTROLLER
// ============================================================================
export function initDevPath(canvas: HTMLCanvasElement): DevPathController {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false, // Post-processing composer handles final pass; avoids costly MSAA resolve
    alpha: false,
    powerPreference: 'high-performance',
    stencil: false,
  });
  const basePixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
  let activePixelRatio = basePixelRatio;
  renderer.setPixelRatio(activePixelRatio);
  renderer.shadowMap.enabled = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  const bgColor = EPOCH_PALETTES[0].bgTint.clone();
  scene.background = bgColor;
  scene.fog = new THREE.FogExp2(bgColor.getHex(), 0.022);

  // Studio environment reflections so metals & glass never look flat black
  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envTarget = pmrem.fromScene(roomEnv, 0.04);
  scene.environment = envTarget.texture;
  roomEnv.dispose();

  const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 140);
  camera.position.set(0, 1.4, 9.5);

  // Post-processing with Half-Resolution UnrealBloom (75% less fill-rate, identical soft glow)
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(window.innerWidth * 0.5)), Math.max(1, Math.floor(window.innerHeight * 0.5))),
    0.34, // strength (controlled so colors stay saturated)
    0.38, // radius
    0.76  // threshold
  );
  const outputPass = new OutputPass();
  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(outputPass);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const beamTex = createBeamTexture();

  // Dynamic Lighting Rig
  const hemiLight = new THREE.HemisphereLight(0xffe8d6, 0x0f172a, 0.9);
  const keyLight = new THREE.DirectionalLight(0xffffff, 1.6);
  keyLight.position.set(8, 12, 10);
  const primaryLight = new THREE.PointLight(EPOCH_PALETTES[0].primary, 18, 42, 1.4);
  const secondaryLight = new THREE.PointLight(EPOCH_PALETTES[0].secondary, 14, 38, 1.4);
  scene.add(hemiLight, keyLight, primaryLight, secondaryLight);

  // Epoch anchors along sweeping S-curve (well-spaced so monuments never overlap the camera)
  const epochAnchors = [
    new THREE.Vector3(0.4, 0.2, 0),
    new THREE.Vector3(-4.5, 0.6, -19),
    new THREE.Vector3(4.5, 0.1, -38),
    new THREE.Vector3(0.0, 0.5, -57),
  ];

  // Sweeping prismatic energy ribbon
  const ribbonCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.5, -1.2, 6),
    ...epochAnchors,
    new THREE.Vector3(0.0, 1.2, -66),
  ]);
  const ribbonGeo = new THREE.TubeGeometry(ribbonCurve, 128, 0.16, 12, false);
  geos.push(ribbonGeo);

  const ribbonMat = new THREE.ShaderMaterial({
    vertexShader: RIBBON_VERT,
    fragmentShader: RIBBON_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uColorA: { value: EPOCH_PALETTES[0].primary.clone() },
      uColorB: { value: EPOCH_PALETTES[1].primary.clone() },
      uColorC: { value: EPOCH_PALETTES[3].secondary.clone() },
    },
  });
  mats.push(ribbonMat);
  scene.add(new THREE.Mesh(ribbonGeo, ribbonMat));

  // Secondary parallel harmonic ribbon
  const subRibbonGeo = new THREE.TubeGeometry(ribbonCurve, 96, 0.045, 8, false);
  geos.push(subRibbonGeo);
  const subRibbonMesh = new THREE.Mesh(subRibbonGeo, ribbonMat);
  subRibbonMesh.position.set(0, -0.45, 0);
  scene.add(subRibbonMesh);

  // Caustic Liquid-Glass Terrain Floor (56x56 segments: 3x fewer vertices, identical smooth wave)
  const floorGeo = new THREE.PlaneGeometry(110, 110, 56, 56);
  floorGeo.rotateX(-Math.PI / 2);
  geos.push(floorGeo);

  const floorMat = new THREE.ShaderMaterial({
    vertexShader: FLOOR_VERT,
    fragmentShader: FLOOR_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: EPOCH_PALETTES[0].primary.clone() },
      uColorB: { value: EPOCH_PALETTES[0].secondary.clone() },
      uCamPos: { value: camera.position.clone() },
    },
  });
  mats.push(floorMat);
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.set(0, -3.7, -24);
  scene.add(floorMesh);

  // Build 4 Epoch Monuments
  const monuments: MonumentHandle[] = epochAnchors.map((pos, idx) => {
    const handle = buildEpochMonument(idx, EPOCH_PALETTES[idx], beamTex, geos, mats);
    handle.group.position.copy(pos);
    scene.add(handle.group);
    return handle;
  });

  // Multi-Chromatic Bokeh Particles
  const particleCount = 650;
  const pPos = new Float32Array(particleCount * 3);
  const pCol = new Float32Array(particleCount * 3);
  const pSize = new Float32Array(particleCount);
  const pPhase = new Float32Array(particleCount);
  const swatch = [
    new THREE.Color('#f59e0b'),
    new THREE.Color('#fb7185'),
    new THREE.Color('#38bdf8'),
    new THREE.Color('#a78bfa'),
    new THREE.Color('#10b981'),
    new THREE.Color('#fde68a'),
  ];

  for (let i = 0; i < particleCount; i++) {
    pPos[i * 3] = (Math.random() - 0.5) * 38;
    pPos[i * 3 + 1] = (Math.random() - 0.5) * 20;
    pPos[i * 3 + 2] = 10 - Math.random() * 72;
    const c = swatch[i % swatch.length];
    pCol[i * 3] = c.r;
    pCol[i * 3 + 1] = c.g;
    pCol[i * 3 + 2] = c.b;
    pSize[i] = 1.6 + Math.random() * 3.8;
    pPhase[i] = Math.random() * Math.PI * 2;
  }

  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  particleGeo.setAttribute('aColor', new THREE.BufferAttribute(pCol, 3));
  particleGeo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1));
  particleGeo.setAttribute('aPhase', new THREE.BufferAttribute(pPhase, 1));
  geos.push(particleGeo);

  const particleMat = new THREE.ShaderMaterial({
    vertexShader: BOKEH_VERT,
    fragmentShader: BOKEH_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: activePixelRatio },
    },
  });
  mats.push(particleMat);
  scene.add(new THREE.Points(particleGeo, particleMat));

  // Camera flight curve: each control point frames its corresponding monument at ~12.5 units distance
  const camCurve = new THREE.CatmullRomCurve3(
    epochAnchors.map((a) => new THREE.Vector3(a.x * 0.65, a.y + 1.15, a.z + 12.5))
  );
  const lookCurve = new THREE.CatmullRomCurve3(
    epochAnchors.map((a) => new THREE.Vector3(a.x, a.y - 0.15, a.z))
  );

  let targetProgress = 0;
  let smoothProgress = 0;
  let activeEpoch = 0;
  let mouseX = 0;
  let mouseY = 0;
  let smoothMouseX = 0;
  let smoothMouseY = 0;

  const onPointerMove = (e: PointerEvent) => {
    mouseX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
    mouseY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
  };
  window.addEventListener('pointermove', onPointerMove, { passive: true });

  const resize = () => {
    const parent = canvas.parentElement;
    const w = parent ? parent.clientWidth : window.innerWidth;
    const h = parent ? parent.clientHeight : window.innerHeight;
    if (w === 0 || h === 0) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(activePixelRatio);
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    bloomPass.resolution.set(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
  };
  resize();
  window.addEventListener('resize', resize);

  // Pre-compile all shaders once at init to eliminate first-scroll hitching
  renderer.compile(scene, camera);

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clock = new THREE.Clock();
  const tmpCamPos = new THREE.Vector3();
  const tmpLook = new THREE.Vector3();
  const tmpScaleVec = new THREE.Vector3();
  let rafId = 0;
  let isInViewport = true;
  let isTabVisible = !document.hidden;
  let slowFrameCount = 0;

  const startLoop = () => {
    if (!rafId && isInViewport && isTabVisible) {
      clock.getDelta(); // Reset delta so pausing doesn't cause a jump
      rafId = requestAnimationFrame(animate);
    }
  };

  const stopLoop = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  // Pause rendering completely when scrolled off-screen or tab is hidden
  const observer = new IntersectionObserver(
    (entries) => {
      const entry = entries[0];
      isInViewport = Boolean(entry?.isIntersecting);
      if (isInViewport) {
        startLoop();
      } else {
        stopLoop();
      }
    },
    { rootMargin: '220px 0px' }
  );
  observer.observe(canvas.parentElement || canvas);

  const onVisibilityChange = () => {
    isTabVisible = !document.hidden;
    if (isTabVisible) {
      startLoop();
    } else {
      stopLoop();
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  const animate = () => {
    if (!isInViewport || !isTabVisible) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(animate);
    const rawDt = clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    const elapsed = clock.elapsedTime;

    // Adaptive DPR Governor: step down pixelRatio smoothly if GPU sustains > 24ms frames
    if (activePixelRatio > 1.0 && rawDt > 0.024) {
      slowFrameCount++;
      if (slowFrameCount > 18) {
        activePixelRatio = 1.0;
        particleMat.uniforms.uPixelRatio.value = 1.0;
        resize();
      }
    } else {
      slowFrameCount = Math.max(0, slowFrameCount - 1);
    }

    smoothProgress += (targetProgress - smoothProgress) * 0.085;
    smoothMouseX += (mouseX - smoothMouseX) * 0.06;
    smoothMouseY += (mouseY - smoothMouseY) * 0.06;

    // Map scroll progress [0.08 .. 0.88] -> [0 .. 1] so each waypoint frames its monument squarely
    const camT = THREE.MathUtils.clamp((smoothProgress - 0.08) / 0.78, 0, 1);
    camCurve.getPointAt(camT, tmpCamPos);
    tmpCamPos.x += smoothMouseX * 0.85;
    tmpCamPos.y += -smoothMouseY * 0.45;
    camera.position.copy(tmpCamPos);

    lookCurve.getPointAt(camT, tmpLook);
    camera.lookAt(tmpLook);

    // Smoothly morph background, fog, floor, and lights to active epoch palette
    const pal = EPOCH_PALETTES[activeEpoch] || EPOCH_PALETTES[0];
    bgColor.lerp(pal.bgTint, 0.045);
    scene.background = bgColor;
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(bgColor);
    }

    primaryLight.color.lerp(pal.primary, 0.06);
    secondaryLight.color.lerp(pal.secondary, 0.06);
    primaryLight.position.set(
      tmpLook.x + Math.cos(elapsed * 0.7) * 5.0,
      tmpLook.y + 3.2,
      tmpLook.z + 4.5
    );
    secondaryLight.position.set(
      tmpLook.x - Math.sin(elapsed * 0.55) * 5.5,
      tmpLook.y - 1.5,
      tmpLook.z + 2.5
    );

    floorMat.uniforms.uTime.value = elapsed;
    floorMat.uniforms.uColorA.value.lerp(pal.primary, 0.05);
    floorMat.uniforms.uColorB.value.lerp(pal.secondary, 0.05);
    floorMat.uniforms.uCamPos.value.copy(camera.position);

    ribbonMat.uniforms.uTime.value = elapsed;
    ribbonMat.uniforms.uProgress.value = smoothProgress;
    particleMat.uniforms.uTime.value = elapsed;

    // Animate monuments
    monuments.forEach((m, idx) => {
      const isFocused = idx === activeEpoch ? 1.0 : 0.15;
      m.crystalMat.uniforms.uTime.value = elapsed;
      m.crystalMat.uniforms.uFocus.value += (isFocused - m.crystalMat.uniforms.uFocus.value) * 0.08;

      const targetScale = idx === activeEpoch ? 1.0 : 0.82;
      tmpScaleVec.setScalar(targetScale);
      m.group.scale.lerp(tmpScaleVec, 0.06);
      m.beamMat.opacity += ((idx === activeEpoch ? 0.12 : 0.04) - m.beamMat.opacity) * 0.06;

      if (!reducedMotion) {
        m.group.position.y = epochAnchors[idx].y + Math.sin(elapsed * 0.9 + idx * 1.4) * 0.22;
        m.spinParts.forEach((p) => {
          p.obj.rotation.x += p.speedX * dt;
          p.obj.rotation.y += p.speedY * dt;
          p.obj.rotation.z += p.speedZ * dt;
        });
      }
    });

    composer.render();
  };

  startLoop();

  return {
    setProgress: (p: number) => {
      targetProgress = THREE.MathUtils.clamp(p, 0, 1);
    },
    setActiveEpoch: (idx: number) => {
      activeEpoch = THREE.MathUtils.clamp(idx, 0, EPOCH_PALETTES.length - 1);
    },
    destroy: () => {
      stopLoop();
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      beamTex.dispose();
      envTarget.dispose();
      pmrem.dispose();
      composer.dispose();
      renderer.dispose();
    },
  };
}
