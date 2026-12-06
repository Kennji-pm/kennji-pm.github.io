import * as THREE from 'three';

export interface CosmicPathController {
  setProgress: (p: number) => void;
  setActiveEpoch: (idx: number) => void;
  destroy: () => void;
}

// ============================================================================
// 1. PRE-BAKED PROCEDURAL NEBULA & GLOW TEXTURES (Zero per-frame FBM lag!)
// ============================================================================
function createNebulaTexture(
  primaryHex: string,
  secondaryHex: string,
  coreHex: string,
  seed: number
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  // Soft layered radial gas puffs (fast, organic, Hubble-like cosmic clouds)
  for (let i = 0; i < 24; i++) {
    const angle = (i * 2.39996 + seed) % (Math.PI * 2);
    const dist = ((i * 17 + seed * 31) % 58) * (size / 256);
    const cx = size * 0.5 + Math.cos(angle) * dist;
    const cy = size * 0.5 + Math.sin(angle) * dist * 0.72;
    const r = (45 + ((i * 23 + seed * 13) % 65)) * (size / 256);

    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    const col = i % 5 === 0 ? coreHex : i % 2 === 0 ? primaryHex : secondaryHex;
    grad.addColorStop(0, col);
    grad.addColorStop(0.45, `${col}44`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');

    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = i % 5 === 0 ? 0.14 : 0.11;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mask edges smoothly so planes never show square borders
  ctx.globalCompositeOperation = 'destination-in';
  ctx.globalAlpha = 1;
  const mask = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.49);
  mask.addColorStop(0, 'rgba(255,255,255,1)');
  mask.addColorStop(0.65, 'rgba(255,255,255,0.45)');
  mask.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

// ============================================================================
// 2. LIGHTWEIGHT TWINKLING STARFIELD SHADER (Zero loops, 60fps locked)
// ============================================================================
const STAR_VERT = `
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  attribute vec3  aColor;

  uniform float uTime;
  uniform float uPixelRatio;

  varying vec3  vColor;
  varying float vTwinkle;
  varying float vSpike;

  void main() {
    vColor = aColor;
    vTwinkle = 0.45 + 0.55 * sin(uTime * aSpeed + aPhase);
    vSpike = step(2.8, aSize);

    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    float dist = max(1.0, -mvPos.z);
    gl_PointSize = clamp(aSize * uPixelRatio * (34.0 / dist) * (0.85 + 0.2 * vTwinkle), 1.2, 28.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const STAR_FRAG = `
  varying vec3  vColor;
  varying float vTwinkle;
  varying float vSpike;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    float core = exp(-d * d * 36.0);
    float spike = (exp(-abs(uv.y) * 28.0) + exp(-abs(uv.x) * 28.0)) * 0.35 * vSpike;
    float alpha = (core + spike) * vTwinkle;

    gl_FragColor = vec4(mix(vColor, vec3(1.0, 0.98, 0.94), core * 0.7), clamp(alpha, 0.0, 1.0));
  }
`;

// ============================================================================
// 3. LIGHTWEIGHT ENERGY STREAM SHADER
// ============================================================================
const STREAM_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const STREAM_FRAG = `
  uniform float uTime;
  uniform float uProgress;
  uniform vec3  uColorA;
  uniform vec3  uColorB;

  varying vec2 vUv;

  void main() {
    float pulse = fract(vUv.x * 5.0 - uTime * 0.28);
    float glow = exp(-pow((pulse - 0.5) * 4.5, 2.0));
    float active = smoothstep(uProgress + 0.12, uProgress - 0.05, vUv.x);
    vec3 col = mix(uColorA, uColorB, glow);
    gl_FragColor = vec4(col, (0.14 + 0.48 * glow) * (0.35 + 0.65 * active));
  }
`;

// ============================================================================
// 4. FUTURISTIC SCI-FI STARGATE MONUMENTS (No literal planets!)
// ============================================================================
function buildStargateMonument(
  idx: number,
  geos: THREE.BufferGeometry[],
  mats: THREE.Material[]
): THREE.Group {
  const grp = new THREE.Group();

  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x1c1917,
    metalness: 0.88,
    roughness: 0.24,
  });
  const emberMat = new THREE.MeshBasicMaterial({
    color: idx === 3 ? 0xfbbf24 : 0xf59e0b,
    transparent: true,
    opacity: 0.85,
  });
  const tealMat = new THREE.MeshBasicMaterial({
    color: 0x14b8a6,
    transparent: true,
    opacity: 0.7,
  });

  // Outer Precision Portal Ring
  const outerGeo = new THREE.TorusGeometry(2.55, 0.065, 12, 72);
  const outerRing = new THREE.Mesh(outerGeo, metalMat);
  grp.add(outerRing);

  // Inner Luminous Energy Halo
  const innerGeo = new THREE.TorusGeometry(2.25, 0.022, 8, 72);
  const innerRing = new THREE.Mesh(innerGeo, emberMat);
  grp.add(innerRing);

  // Tilted Secondary Gyroscopic Arc
  const gyroGeo = new THREE.TorusGeometry(1.75, 0.032, 8, 56, Math.PI * 1.35);
  const gyro = new THREE.Mesh(gyroGeo, idx === 3 ? tealMat : emberMat);
  gyro.rotation.x = 0.65;
  gyro.rotation.y = 0.4;
  grp.add(gyro);

  // Floating Crystalline Core Artifact (unique per epoch)
  let coreGeo: THREE.BufferGeometry;
  if (idx === 0) coreGeo = new THREE.OctahedronGeometry(0.62, 0);
  else if (idx === 1) coreGeo = new THREE.IcosahedronGeometry(0.65, 0);
  else if (idx === 2) coreGeo = new THREE.DodecahedronGeometry(0.68, 0);
  else coreGeo = new THREE.TorusKnotGeometry(0.55, 0.14, 64, 8);

  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x292524,
    emissive: idx === 3 ? 0xfbbf24 : 0xea580c,
    emissiveIntensity: 0.65,
    metalness: 0.9,
    roughness: 0.15,
  });
  const core = new THREE.Mesh(coreGeo, coreMat);
  grp.add(core);

  // 4 Orbiting Monolith Pylons
  const pylonGeo = new THREE.BoxGeometry(0.14, 0.72, 0.14);
  const pylonPivot = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const pylon = new THREE.Mesh(pylonGeo, metalMat);
    pylon.position.set(Math.cos(a) * 2.55, Math.sin(a) * 2.55, 0);
    pylon.rotation.z = a + Math.PI * 0.5;
    pylonPivot.add(pylon);
  }
  grp.add(pylonPivot);

  geos.push(outerGeo, innerGeo, gyroGeo, coreGeo, pylonGeo);
  mats.push(metalMat, emberMat, tealMat, coreMat);
  return grp;
}

// ============================================================================
// 5. MAIN INITIALIZER
// ============================================================================
export function initCosmicPath(canvas: HTMLCanvasElement): CosmicPathController | null {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const container = canvas.parentElement;
  if (!container) return null;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance',
    });
  } catch {
    return null;
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x030307, 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x030307, 0.012);

  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 200);

  // Lighting
  const ambient = new THREE.AmbientLight(0x28222e, 1.5);
  const keyLight = new THREE.DirectionalLight(0xffedd5, 2.4);
  keyLight.position.set(12, 10, 14);
  const emberLight = new THREE.PointLight(0xf59e0b, 3.2, 80);
  emberLight.position.set(-8, 2, -35);
  scene.add(ambient, keyLight, emberLight);

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTexs: THREE.Texture[] = [];

  // 1. Pre-baked Volumetric Nebula Clouds (60fps!)
  const nebTexA = createNebulaTexture('#312e81', '#9a3412', '#f59e0b', 1.2);
  const nebTexB = createNebulaTexture('#0f172a', '#0f766e', '#fde68a', 4.7);
  const nebTexC = createNebulaTexture('#1e1b4b', '#7c2d12', '#fbbf24', 8.3);
  disposableTexs.push(nebTexA, nebTexB, nebTexC);

  const nebPlaneGeo = new THREE.PlaneGeometry(1, 1);
  disposableGeos.push(nebPlaneGeo);

  const nebSpecs = [
    { tex: nebTexA, pos: [-12, 5, -16], scale: 36, op: 0.72 },
    { tex: nebTexB, pos: [14, -4, -26], scale: 40, op: 0.65 },
    { tex: nebTexC, pos: [-8, -6, -42], scale: 44, op: 0.7 },
    { tex: nebTexA, pos: [12, 7, -56], scale: 46, op: 0.68 },
    { tex: nebTexB, pos: [-14, 3, -72], scale: 50, op: 0.7 },
    { tex: nebTexC, pos: [2, 2, -96], scale: 62, op: 0.8 },
  ];

  const nebulaMeshes: THREE.Mesh[] = [];
  nebSpecs.forEach((s, idx) => {
    const mat = new THREE.MeshBasicMaterial({
      map: s.tex,
      transparent: true,
      opacity: s.op,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const m = new THREE.Mesh(nebPlaneGeo, mat);
    m.position.set(s.pos[0], s.pos[1], s.pos[2]);
    m.scale.set(s.scale, s.scale * 0.75, 1);
    m.rotation.z = idx * 0.6;
    disposableMats.push(mat);
    scene.add(m);
    nebulaMeshes.push(m);
  });

  // 2. Twinkling Starfield
  const starCount = window.innerWidth < 768 ? 900 : 1600;
  const starGeo = new THREE.BufferGeometry();
  const sPos = new Float32Array(starCount * 3);
  const sSize = new Float32Array(starCount);
  const sPhase = new Float32Array(starCount);
  const sSpeed = new Float32Array(starCount);
  const sCol = new Float32Array(starCount * 3);

  const cIvory = new THREE.Color(0xf8f4ef);
  const cEmber = new THREE.Color(0xf59e0b);
  const cBlue = new THREE.Color(0x93c5fd);

  for (let i = 0; i < starCount; i++) {
    sPos[i * 3 + 0] = (Math.random() - 0.5) * 110;
    sPos[i * 3 + 1] = (Math.random() - 0.5) * 68;
    sPos[i * 3 + 2] = -Math.random() * 130 + 20;

    sSize[i] = Math.random() < 0.07 ? 3.2 + Math.random() * 3.5 : 1.0 + Math.random() * 1.7;
    sPhase[i] = Math.random() * Math.PI * 2;
    sSpeed[i] = 1.4 + Math.random() * 3.0;

    const r = Math.random();
    const col = r < 0.18 ? cEmber : r < 0.36 ? cBlue : cIvory;
    sCol[i * 3 + 0] = col.r;
    sCol[i * 3 + 1] = col.g;
    sCol[i * 3 + 2] = col.b;
  }

  starGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(sPhase, 1));
  starGeo.setAttribute('aSpeed', new THREE.BufferAttribute(sSpeed, 1));
  starGeo.setAttribute('aColor', new THREE.BufferAttribute(sCol, 3));

  const starMat = new THREE.ShaderMaterial({
    vertexShader: STAR_VERT,
    fragmentShader: STAR_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: dpr },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  scene.add(new THREE.Points(starGeo, starMat));
  disposableGeos.push(starGeo);
  disposableMats.push(starMat);

  // 3. Futuristic Stargates (No planets!) + Energy Stream
  const gatePositions = [
    new THREE.Vector3(3.8, 1.0, -10),
    new THREE.Vector3(-3.0, 0.5, -34),
    new THREE.Vector3(3.6, 1.2, -58),
    new THREE.Vector3(0.4, 0.5, -82),
  ];

  const gates = gatePositions.map((pos, idx) => {
    const g = buildStargateMonument(idx, disposableGeos, disposableMats);
    g.position.copy(pos);
    scene.add(g);
    return g;
  });

  const streamCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -1.2, 12),
    ...gatePositions,
  ]);
  const streamGeo = new THREE.TubeGeometry(streamCurve, 140, 0.055, 8, false);
  const streamMat = new THREE.ShaderMaterial({
    vertexShader: STREAM_VERT,
    fragmentShader: STREAM_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uColorA: { value: new THREE.Color(0xea580c) },
      uColorB: { value: new THREE.Color(0xfef3c7) },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  scene.add(new THREE.Mesh(streamGeo, streamMat));
  disposableGeos.push(streamGeo);
  disposableMats.push(streamMat);

  const camCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.0, 0.7, 14),
    new THREE.Vector3(1.8, 1.1, -2),
    new THREE.Vector3(-2.0, -0.2, -25),
    new THREE.Vector3(1.8, 1.0, -49),
    new THREE.Vector3(0.0, 0.6, -71),
  ]);

  const lookCurve = new THREE.CatmullRomCurve3([
    gatePositions[0],
    gatePositions[0].clone().lerp(gatePositions[1], 0.45),
    gatePositions[1],
    gatePositions[2],
    gatePositions[3],
  ]);

  const resize = () => {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener('resize', resize);

  const pointer = { tx: 0, ty: 0, sx: 0, sy: 0 };
  const onPointerMove = (e: PointerEvent) => {
    pointer.tx = (e.clientX / window.innerWidth - 0.5) * 1.4;
    pointer.ty = (e.clientY / window.innerHeight - 0.5) * -0.9;
  };
  window.addEventListener('pointermove', onPointerMove, { passive: true });

  let progressGoal = 0;
  let progressSmooth = 0;
  let activeEpoch = 0;
  let isVisible = false;
  let rafId = 0;

  const camPos = new THREE.Vector3();
  const lookPos = new THREE.Vector3();
  const targetScale = new THREE.Vector3();

  const renderFrame = (timeMs: number) => {
    const t = timeMs * 0.001;
    progressSmooth += (progressGoal - progressSmooth) * 0.075;
    pointer.sx += (pointer.tx - pointer.sx) * 0.06;
    pointer.sy += (pointer.ty - pointer.sy) * 0.06;

    const u = Math.max(0.001, Math.min(0.999, progressSmooth));
    camCurve.getPointAt(u, camPos);
    lookCurve.getPointAt(u, lookTargetVec(lookPos));

    camera.position.set(camPos.x + pointer.sx, camPos.y + pointer.sy, camPos.z);
    camera.lookAt(lookPos);

    starMat.uniforms.uTime.value = t;
    streamMat.uniforms.uTime.value = t;
    streamMat.uniforms.uProgress.value = progressSmooth;

    nebulaMeshes.forEach((m, idx) => {
      m.rotation.z = idx * 0.6 + t * 0.012 * (idx % 2 === 0 ? 1 : -1);
    });

    gates.forEach((g, idx) => {
      const s = idx === activeEpoch ? 1.12 : 0.9;
      targetScale.set(s, s, s);
      g.scale.lerp(targetScale, 0.07);
      if (g.children[2]) g.children[2].rotation.z = t * (0.35 + idx * 0.08);
      if (g.children[3]) {
        g.children[3].rotation.y = t * 0.45;
        g.children[3].rotation.x = t * 0.25;
      }
      if (g.children[4]) g.children[4].rotation.z = -t * 0.18;
    });

    renderer.render(scene, camera);

    if (isVisible && !reducedMotion && !document.hidden) {
      rafId = requestAnimationFrame(renderFrame);
    } else {
      rafId = 0;
    }
  };

  function lookTargetVec(v: THREE.Vector3) {
    return v;
  }

  const io = new IntersectionObserver(
    ([entry]) => {
      isVisible = entry.isIntersecting;
      if (isVisible && !rafId) {
        rafId = requestAnimationFrame(renderFrame);
      } else if (!isVisible && rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    },
    { threshold: 0.01 }
  );
  io.observe(container);

  renderFrame(0);

  return {
    setProgress(p: number) {
      progressGoal = Math.max(0, Math.min(1, p));
      if (reducedMotion) renderFrame(0);
    },
    setActiveEpoch(idx: number) {
      activeEpoch = idx;
    },
    destroy() {
      cancelAnimationFrame(rafId);
      io.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      disposableTexs.forEach((tx) => tx.dispose());
      renderer.dispose();
    },
  };
}
