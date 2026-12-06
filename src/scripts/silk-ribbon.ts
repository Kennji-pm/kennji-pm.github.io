export interface SilkRibbonController {
  setRouteMorph: (ns: string) => void;
  setThreadAnchors: (anchors: { x: number; y: number }[] | null) => void;
  setZoneBounds: (rect: DOMRect | null) => void;
  setHourOfDay: (hour: number) => void;
  triggerShockwave: (clientX: number, clientY: number) => void;
  setScrollOut: (v: number) => void;
  setFooterMode: (v: number) => void;
  setBellows: (active: boolean) => void;
  triggerEmberBurst: () => void;
  setPaused: (paused: boolean) => void;
  destroy: () => void;
}

const VERT_SRC = `
  precision highp float;
  attribute float aT;
  attribute float aW;
  attribute float aHalo;
  attribute float aSeed;

  uniform float uTime;
  uniform float uDpr;
  uniform float uAspect;
  uniform float uScrollOut;
  uniform float uRouteTwist;
  uniform float uZoneOffsetY;
  uniform float uZoneScale;
  uniform float uFloorY;
  uniform float uReducedMotion;
  uniform float uFooterMode;
  uniform float uBellows;
  uniform float uBurstTime;

  uniform vec2  uThread0;
  uniform vec2  uThread1;
  uniform vec2  uThread2;
  uniform float uThreadActive;

  uniform vec3  uPointer;
  uniform vec2  uShockOrigin;
  uniform float uShockTime;

  varying float vSheen;
  varying float vT;
  varying float vHalo;
  varying float vSpark;
  varying float vEmber;
  varying float vEmberAlpha;
  varying float vScrollFade;
  varying float vFooterMode;

  vec3 spine(float t) {
    // Base flowing Nightfall stream
    float rightScale = mix(0.32, 1.75, smoothstep(0.15, 0.88, t));
    float x = mix(-9.5, 13.5, t);
    float y = (sin(t * 5.2 + uTime * 0.32) * 1.15 + cos(t * 2.6 - uTime * 0.2) * 0.55) * rightScale * uZoneScale;
    float z = cos(t * 4.8 + uTime * 0.26) * 1.45;
    y += sin(t * 7.2 + uRouteTwist) * 0.24 * uZoneScale + uZoneOffsetY;

    vec3 basePos = vec3(x, y, z);

    // When on Home Hero, thread the spine smoothly left-to-right through Hayakawa -> Kennji -> Hayakawa
    if (uThreadActive > 0.01) {
      float tx;
      float ty;
      if (t < 0.16) {
        float k = smoothstep(0.0, 0.16, t);
        tx = mix(uThread0.x - 5.2, uThread0.x, k);
        ty = mix(uThread0.y + 0.9, uThread0.y, k);
      } else if (t < 0.34) {
        float k = smoothstep(0.16, 0.34, t);
        tx = mix(uThread0.x, uThread1.x, k);
        ty = mix(uThread0.y, uThread1.y, k);
      } else if (t < 0.54) {
        float k = smoothstep(0.34, 0.54, t);
        tx = mix(uThread1.x, uThread2.x, k);
        ty = mix(uThread1.y, uThread2.y, k);
      } else {
        float k = smoothstep(0.54, 1.0, t);
        tx = mix(uThread2.x, 14.5, k);
        ty = uThread2.y + sin(k * 4.6 - uTime * 0.32) * 1.9 * smoothstep(0.0, 0.65, k);
      }
      // Gentle breathing wave
      ty += sin(t * 7.5 + uTime * 0.42) * 0.18;
      float tz = sin(t * 8.0 + uTime * 0.35) * 1.25;
      vec3 threadPos = vec3(tx, ty, tz);
      basePos = mix(basePos, threadPos, uThreadActive);
    }

    // Morph to a calm, razor-clean Ember Horizon line at bottom of screen (zero tangled knots)
    if (uFooterMode > 0.001) {
      float spanX = 16.5 * max(1.0, uAspect * 0.72);
      float fx = mix(-spanX, spanX, t);
      float fy = -11.75 + sin(t * 3.0 + uTime * 0.25) * 0.08;
      basePos = mix(basePos, vec3(fx, fy, 0.0), uFooterMode);
    }

    return basePos;
  }

  void main() {
    float t = fract(aT + uTime * 0.018);
    vT = t;
    vHalo = aHalo;
    vSpark = step(0.972, aSeed);
    vScrollFade = 1.0 - smoothstep(0.18, 0.96, uScrollOut);

    // Falling embers in Hero; sparse calm sparks rising from Footer Ember Horizon
    float emberChance = mix(0.89, 0.93 - uBellows * 0.14, uFooterMode);
    float isEmber = step(emberChance, aSeed) * (1.0 - uReducedMotion);
    vEmber = isEmber;
    vEmberAlpha = 1.0;
    vFooterMode = uFooterMode;

    vec3 p = spine(t);
    vec3 pNext = spine(min(0.999, t + 0.004));
    vec3 tng = normalize(pNext - p + vec3(0.0001, 0.0, 0.0));
    vec3 up = vec3(0.0, 1.0, 0.0);
    vec3 nor = normalize(cross(tng, up));
    vec3 bin = cross(tng, nor);

    float tw = t * (6.8 + uRouteTwist * 1.2) + uTime * 0.22;
    vec3 side = nor * cos(tw) + bin * sin(tw);

    // Tighter waist where it threads through text; calm thin horizon in footer
    float threadPinch = mix(1.0, mix(0.45, 2.25, smoothstep(0.25, 0.88, t)), uThreadActive * (1.0 - uFooterMode));
    float asymProfile = mix(0.24, 2.35, pow(smoothstep(0.0, 0.88, t), 1.05)) * uZoneScale * threadPinch;
    asymProfile = mix(asymProfile, 0.14 + uBellows * 0.18, uFooterMode);
    float taper = pow(sin(3.14159265 * t), mix(0.75, 0.15, uFooterMode));
    vec3 flatOffset = vec3(0.0, aW * (0.12 + uBellows * 0.16), 0.0);
    vec3 finalPos = p + mix(side * aW * asymProfile * taper, flatOffset, uFooterMode);

    // Falling / Rising ember physics (100% GPU)
    if (isEmber > 0.5) {
      float speed = 0.16 + fract(aSeed * 19.3) * 0.18 + uBellows * 0.22 * uFooterMode;
      float life = fract(uTime * speed + aSeed * 13.7);
      if (uFooterMode > 0.5) {
        // Rise upward from the ember bed
        float riseDist = (3.8 + uBellows * 6.5) * life;
        finalPos.y += riseDist;
        finalPos.x += sin(life * 8.0 + aSeed * 29.0) * (0.45 + uBellows * 0.4);
        vEmberAlpha = smoothstep(0.0, 0.1, life) * (1.0 - smoothstep(0.55, 1.0, life)) * (0.7 + uBellows * 0.45);
      } else {
        float fallDist = 0.5 * 7.2 * life * life;
        finalPos.y -= fallDist;
        finalPos.x += sin(life * 7.0 + aSeed * 31.0) * 0.35 + (aSeed - 0.945) * 4.5 * life;
        if (finalPos.y <= uFloorY) {
          finalPos.y = uFloorY + abs(sin(life * 28.0 + aSeed * 40.0)) * 0.12;
          vEmberAlpha = (1.0 - smoothstep(0.65, 1.0, life)) * (0.45 + 0.55 * sin(uTime * 18.0 + aSeed * 50.0));
        } else {
          vEmberAlpha = smoothstep(0.0, 0.08, life) * (1.0 - smoothstep(0.72, 1.0, life));
        }
      }
    }

    // Message-sent ember burst from command line
    if (uBurstTime > 0.0 && uBurstTime < 1.6) {
      float bLife = uBurstTime / 1.6;
      finalPos.y += (aSeed * 8.5 + 1.5) * bLife;
      finalPos.x += (fract(aSeed * 41.0) - 0.5) * 6.0 * bLife;
      vEmber = 1.0;
      vEmberAlpha = (1.0 - bLife);
    }

    // Scroll disperse (suppressed when morphing to Footer Ember Bed)
    if (uScrollOut > 0.001 && uFooterMode < 0.01) {
      float lift = pow(uScrollOut, 1.35);
      finalPos.y += lift * (4.2 + aSeed * 4.5);
      finalPos.x += lift * (aSeed - 0.5) * 5.0;
    }

    vec3 camPos = vec3(0.0, 0.0, 8.2);
    vec3 faceNorm = normalize(cross(tng, side) + vec3(0.0, 0.0, 0.001));
    float rawSheen = pow(abs(dot(faceNorm, normalize(camPos - finalPos))), 1.85);
    vSheen = rawSheen * mix(0.35, 1.0, smoothstep(0.12, 0.78, t));

    // Gentle pointer repulsion
    vec3 d = finalPos - uPointer;
    float distSq = dot(d, d);
    finalPos += normalize(d + vec3(0.0001)) * exp(-distSq * 0.6) * 0.65;

    // Click shockwave
    if (uShockTime > 0.0 && uShockTime < 1.2) {
      vec2 sd = finalPos.xy - uShockOrigin;
      float sDist = length(sd);
      float ring = exp(-pow((sDist - uShockTime * 7.5) * 2.4, 2.0));
      finalPos.xy += normalize(sd + vec2(0.001)) * ring * 0.85 * (1.0 - uShockTime / 1.2);
    }

    float fov = 1.65;
    float zView = camPos.z - finalPos.z;
    vec2 proj = vec2(finalPos.x / (zView * fov * uAspect), finalPos.y / (zView * fov));

    float baseSize = mix(1.4, 5.2, vSheen) * mix(0.65, 1.28, smoothstep(0.2, 0.85, t));
    if (vHalo > 0.5) baseSize *= 2.2;
    if (vSpark > 0.5) baseSize *= 1.4;
    if (isEmber > 0.5) baseSize = 2.2 + fract(aSeed * 7.1) * 2.0;

    gl_PointSize = clamp(baseSize * (7.5 / max(1.0, zView)) * uDpr, 1.0, 22.0);
    gl_Position = vec4(proj, 0.0, 1.0);
  }
`;

const FRAG_SRC = `
  precision mediump float;
  uniform vec3 uColStart;
  uniform vec3 uColMid;
  uniform vec3 uColEnd;

  varying float vSheen;
  varying float vT;
  varying float vHalo;
  varying float vSpark;
  varying float vEmber;
  varying float vEmberAlpha;
  varying float vScrollFade;
  varying float vFooterMode;

  void main() {
    if (vScrollFade <= 0.01) discard;
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    float soft = smoothstep(0.5, 0.05, d);
    if (vHalo > 0.5) soft = pow(smoothstep(0.5, 0.0, d), 2.2) * 0.22;

    vec3 col = mix(uColStart, uColMid, smoothstep(0.1, 0.55, vT));
    col = mix(col, uColEnd, smoothstep(0.55, 0.95, vT));
    col = mix(col, vec3(1.0, 0.9, 0.74), vSheen * 0.14 + vSpark * 0.18);

    float alpha = soft * (0.11 + 0.23 * vSheen + vSpark * 0.14) * mix(0.45, 1.0, smoothstep(0.04, 0.6, vT));
    alpha *= mix(1.0, 0.42, vFooterMode);

    if (vEmber > 0.5) {
      col = mix(vec3(0.98, 0.42, 0.08), vec3(1.0, 0.78, 0.28), vSpark);
      alpha = soft * mix(0.72, 0.48, vFooterMode) * vEmberAlpha;
    }

    gl_FragColor = vec4(col, alpha * vScrollFade);
  }
`;

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function getHourPalette(hour: number): {
  start: [number, number, number];
  mid: [number, number, number];
  end: [number, number, number];
} {
  const h = ((hour % 24) + 24) % 24;
  // Dawn 5..8
  if (h >= 5 && h < 9) {
    return {
      start: [0.98, 0.68, 0.18],
      mid: [0.95, 0.45, 0.12],
      end: [0.85, 0.32, 0.18],
    };
  }
  // Noon 9..15
  if (h >= 9 && h < 16) {
    return {
      start: [1.0, 0.86, 0.62],
      mid: [0.95, 0.62, 0.24],
      end: [0.72, 0.66, 0.58],
    };
  }
  // Dusk 16..19
  if (h >= 16 && h < 20) {
    return {
      start: [0.98, 0.42, 0.12],
      mid: [0.9, 0.22, 0.1],
      end: [0.65, 0.16, 0.14],
    };
  }
  // Night 20..4
  return {
    start: [0.96, 0.58, 0.08],
    mid: [0.9, 0.34, 0.08],
    end: [0.28, 0.38, 0.62],
  };
}

export function initSilkRibbon(canvas: HTMLCanvasElement): SilkRibbonController | null {
  const gl = canvas.getContext('webgl', {
    alpha: true,
    antialias: false,
    depth: false,
    powerPreference: 'high-performance',
  });

  if (!gl) return null;

  const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
  if (!vs || !fs) return null;

  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  const isMobile = window.innerWidth < 768;
  const maxParticles = isMobile ? 11000 : 32000;
  let drawCount = maxParticles;
  const strandCount = 180;

  const aT = new Float32Array(maxParticles);
  const aW = new Float32Array(maxParticles);
  const aHalo = new Float32Array(maxParticles);
  const aSeed = new Float32Array(maxParticles);

  for (let i = 0; i < maxParticles; i++) {
    const strandIdx = i % strandCount;
    const strandW = (strandIdx / (strandCount - 1)) * 2 - 1;
    const edgeBias = Math.sign(strandW) * Math.pow(Math.abs(strandW), 0.75);
    // Continuous distribution along t (eliminates vertical rib striping!)
    aT[i] = (i / maxParticles) + (Math.random() - 0.5) * 0.012;
    aW[i] = edgeBias + (Math.random() - 0.5) * 0.035;
    aHalo[i] = Math.random() < 0.04 ? 1.0 : 0.0;
    aSeed[i] = Math.random();
  }

  const bindAttr = (name: string, data: Float32Array, size = 1) => {
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  };

  bindAttr('aT', aT, 1);
  bindAttr('aW', aW, 1);
  bindAttr('aHalo', aHalo, 1);
  bindAttr('aSeed', aSeed, 1);

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
  gl.disable(gl.DEPTH_TEST);

  const uTime = gl.getUniformLocation(program, 'uTime');
  const uDpr = gl.getUniformLocation(program, 'uDpr');
  const uAspect = gl.getUniformLocation(program, 'uAspect');
  const uScrollOut = gl.getUniformLocation(program, 'uScrollOut');
  const uRouteTwist = gl.getUniformLocation(program, 'uRouteTwist');
  const uZoneOffsetY = gl.getUniformLocation(program, 'uZoneOffsetY');
  const uZoneScale = gl.getUniformLocation(program, 'uZoneScale');
  const uFloorY = gl.getUniformLocation(program, 'uFloorY');
  const uReducedMotion = gl.getUniformLocation(program, 'uReducedMotion');
  const uFooterMode = gl.getUniformLocation(program, 'uFooterMode');
  const uBellows = gl.getUniformLocation(program, 'uBellows');
  const uBurstTime = gl.getUniformLocation(program, 'uBurstTime');

  const uThread0 = gl.getUniformLocation(program, 'uThread0');
  const uThread1 = gl.getUniformLocation(program, 'uThread1');
  const uThread2 = gl.getUniformLocation(program, 'uThread2');
  const uThreadActive = gl.getUniformLocation(program, 'uThreadActive');

  const uPointer = gl.getUniformLocation(program, 'uPointer');
  const uShockOrigin = gl.getUniformLocation(program, 'uShockOrigin');
  const uShockTime = gl.getUniformLocation(program, 'uShockTime');

  const uColStart = gl.getUniformLocation(program, 'uColStart');
  const uColMid = gl.getUniformLocation(program, 'uColMid');
  const uColEnd = gl.getUniformLocation(program, 'uColEnd');

  let width = window.innerWidth;
  let height = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 1.5);

  const resize = () => {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  resize();
  window.addEventListener('resize', resize);

  const pointerTarget = { x: 0, y: 0 };
  const pointerSmooth = { x: 0, y: 0 };
  let scrollOutVal = 0;
  let scrollOutGoal = 0;
  let isSubpageMode = false;
  let isPaused = false;
  let routeTwist = 0;
  let routeTwistGoal = 0;
  let zoneOffsetY = 0;
  let zoneScale = 1;
  let floorY = -12.5;
  let footerModeVal = 0;
  let footerModeGoal = 0;
  let bellowsVal = 0;
  let bellowsGoal = 0;
  let burstTime = -1;
  let shockOrigin = { x: 0, y: 0 };
  let shockTime = -1;

  let threadAnchorsWorld: [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }] = [
    { x: -5.5, y: 0.4 },
    { x: -1.8, y: 0.1 },
    { x: 1.5, y: -0.6 },
  ];
  let threadActive = 0;
  let currentHour = 21;

  const screenToWorld = (sx: number, sy: number) => {
    const cH = Math.max(1, height - 62);
    const ndcX = (sx / width) * 2 - 1;
    const ndcY = 1 - ((sy - 62) / cH) * 2;
    const aspect = width / Math.max(1, height);
    return {
      x: ndcX * 8.2 * 1.65 * aspect,
      y: ndcY * 8.2 * 1.65,
    };
  };

  const onPointerMove = (e: PointerEvent) => {
    const w = screenToWorld(e.clientX, e.clientY);
    pointerTarget.x = w.x;
    pointerTarget.y = w.y;
  };
  window.addEventListener('pointermove', onPointerMove, { passive: true });

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let rafId = 0;
  let lastTime = performance.now();
  let slowFrames = 0;
  const startTime = lastTime;

  const evalSpineJS = (t: number, timeSec: number) => {
    const rightScale = 0.32 + 1.43 * Math.min(1, Math.max(0, (t - 0.15) / 0.73));
    const bx = -9.5 + 23.0 * t;
    let by =
      (Math.sin(t * 5.2 + timeSec * 0.32) * 1.15 + Math.cos(t * 2.6 - timeSec * 0.2) * 0.55) *
        rightScale *
        zoneScale +
      Math.sin(t * 7.2 + routeTwist) * 0.24 * zoneScale +
      zoneOffsetY;

    if (threadActive > 0.01) {
      let tx = bx;
      let ty = by;
      const [a0, a1, a2] = threadAnchorsWorld;
      if (t < 0.16) {
        const k = Math.min(1, Math.max(0, t / 0.16));
        const s = k * k * (3 - 2 * k);
        tx = a0.x - 5.2 + 5.2 * s;
        ty = a0.y + 0.9 - 0.9 * s;
      } else if (t < 0.34) {
        const k = Math.min(1, Math.max(0, (t - 0.16) / 0.18));
        const s = k * k * (3 - 2 * k);
        tx = a0.x + (a1.x - a0.x) * s;
        ty = a0.y + (a1.y - a0.y) * s;
      } else if (t < 0.54) {
        const k = Math.min(1, Math.max(0, (t - 0.34) / 0.2));
        const s = k * k * (3 - 2 * k);
        tx = a1.x + (a2.x - a1.x) * s;
        ty = a1.y + (a2.y - a1.y) * s;
      } else {
        const k = Math.min(1, Math.max(0, (t - 0.54) / 0.46));
        const s = k * k * (3 - 2 * k);
        const sWave = Math.min(1, Math.max(0, s / 0.65));
        const sw = sWave * sWave * (3 - 2 * sWave);
        tx = a2.x + (14.5 - a2.x) * s;
        ty = a2.y + Math.sin(s * 4.6 - timeSec * 0.32) * 1.9 * sw;
      }
      ty += Math.sin(t * 7.5 + timeSec * 0.42) * 0.18;
      return {
        x: bx + (tx - bx) * threadActive,
        y: by + (ty - by) * threadActive,
      };
    }
    return { x: bx, y: by };
  };

  const updateHeroLettersAndAmbient = (timeSec: number) => {
    const aspect = width / Math.max(1, height);
    const cH = Math.max(1, height - 62);
    const screenPts: { x: number; y: number }[] = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const w = evalSpineJS(t, timeSec);
      const sx = ((w.x / (8.2 * 1.65 * aspect)) * 0.5 + 0.5) * width;
      const sy = 62 + (0.5 - (w.y / (8.2 * 1.65)) * 0.5) * cH;
      screenPts.push({ x: sx, y: sy });
    }

    const head = screenPts[5];
    document.documentElement.style.setProperty('--silk-x', `${((head.x / width) * 100).toFixed(1)}%`);
    document.documentElement.style.setProperty('--silk-y', `${((head.y / height) * 100).toFixed(1)}%`);

    if (scrollOutVal < 0.65) {
      const chars = document.querySelectorAll<HTMLElement>('.js-silk-char');
      for (let i = 0; i < chars.length; i++) {
        const ch = chars[i];
        const rect = ch.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        let minD = 9999;
        for (const pt of screenPts) {
          const d = Math.hypot(cx - pt.x, cy - pt.y);
          if (d < minD) minD = d;
        }
        const near = Math.max(0, 1 - minD / 135);
        ch.style.setProperty('--near', near.toFixed(3));
      }
    }
  };

  let frameCounter = 0;
  const render = (now: number) => {
    const dt = now - lastTime;
    lastTime = now;

    if (dt > 28) {
      slowFrames++;
      if (slowFrames > 15 && drawCount > 8000) {
        drawCount = Math.floor(drawCount * 0.8);
        slowFrames = 0;
      }
    } else {
      slowFrames = Math.max(0, slowFrames - 1);
    }

    const timeSec = reducedMotion ? 2.4 : (now - startTime) * 0.001;
    pointerSmooth.x += (pointerTarget.x - pointerSmooth.x) * 0.12;
    pointerSmooth.y += (pointerTarget.y - pointerSmooth.y) * 0.12;
    scrollOutVal += (scrollOutGoal - scrollOutVal) * 0.14;
    routeTwist += (routeTwistGoal - routeTwist) * 0.06;
    footerModeVal += (footerModeGoal - footerModeVal) * 0.12;
    bellowsVal += (bellowsGoal - bellowsVal) * 0.1;

    if (shockTime >= 0) {
      shockTime += dt * 0.001;
      if (shockTime > 1.2) shockTime = -1;
    }
    if (burstTime >= 0) {
      burstTime += dt * 0.001;
      if (burstTime > 1.6) burstTime = -1;
    }

    const pal = getHourPalette(currentHour);

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.uniform1f(uTime, timeSec);
    gl.uniform1f(uDpr, dpr);
    gl.uniform1f(uAspect, width / Math.max(1, height));
    gl.uniform1f(uScrollOut, scrollOutVal);
    gl.uniform1f(uRouteTwist, routeTwist);
    gl.uniform1f(uZoneOffsetY, zoneOffsetY);
    gl.uniform1f(uZoneScale, zoneScale);
    gl.uniform1f(uFloorY, floorY);
    gl.uniform1f(uReducedMotion, reducedMotion ? 1.0 : 0.0);
    gl.uniform1f(uFooterMode, footerModeVal);
    gl.uniform1f(uBellows, bellowsVal);
    gl.uniform1f(uBurstTime, burstTime);

    gl.uniform2f(uThread0, threadAnchorsWorld[0].x, threadAnchorsWorld[0].y);
    gl.uniform2f(uThread1, threadAnchorsWorld[1].x, threadAnchorsWorld[1].y);
    gl.uniform2f(uThread2, threadAnchorsWorld[2].x, threadAnchorsWorld[2].y);
    gl.uniform1f(uThreadActive, threadActive);

    gl.uniform3f(uPointer, pointerSmooth.x, pointerSmooth.y, 0.4);
    gl.uniform2f(uShockOrigin, shockOrigin.x, shockOrigin.y);
    gl.uniform1f(uShockTime, shockTime);

    gl.uniform3f(uColStart, pal.start[0], pal.start[1], pal.start[2]);
    gl.uniform3f(uColMid, pal.mid[0], pal.mid[1], pal.mid[2]);
    gl.uniform3f(uColEnd, pal.end[0], pal.end[1], pal.end[2]);

    gl.drawArrays(gl.POINTS, 0, drawCount);

    frameCounter++;
    if (frameCounter % 3 === 0 || reducedMotion) {
      updateHeroLettersAndAmbient(timeSec);
    }

    if (!reducedMotion && !document.hidden && !isPaused) {
      rafId = requestAnimationFrame(render);
    } else {
      rafId = 0;
    }
  };

  const ensureRunning = () => {
    if (!rafId && !reducedMotion && !document.hidden && !isPaused) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(render);
    }
  };

  const onVisibility = () => {
    if (!document.hidden) ensureRunning();
  };
  document.addEventListener('visibilitychange', onVisibility);

  rafId = requestAnimationFrame(render);

  return {
    setRouteMorph(ns: string) {
      const map: Record<string, number> = {
        home: 0,
        projects: 1.4,
        'project-detail': 2.2,
        about: 3.1,
        contact: 4.0,
      };
      routeTwistGoal = map[ns] ?? 0.8;
      isSubpageMode = ns !== 'home';
      if (reducedMotion) requestAnimationFrame(render);
    },
    setThreadAnchors(anchors: { x: number; y: number }[] | null) {
      if (!anchors || anchors.length < 3) {
        threadActive = 0;
        return;
      }
      threadAnchorsWorld = [
        screenToWorld(anchors[0].x, anchors[0].y),
        screenToWorld(anchors[1].x, anchors[1].y),
        screenToWorld(anchors[2].x, anchors[2].y),
      ];
      threadActive = 1;
    },
    setZoneBounds(rect: DOMRect | null) {
      if (!rect) return;
      const bottomWorld = screenToWorld(rect.left + rect.width / 2, rect.bottom - 14);
      floorY = bottomWorld.y;

      if (!isSubpageMode) {
        zoneOffsetY = 0;
        zoneScale = 1;
        return;
      }
      const center = screenToWorld(rect.left + rect.width / 2, rect.top + rect.height / 2);
      zoneOffsetY = center.y;
      zoneScale = Math.max(0.78, Math.min(1.0, rect.height / Math.max(1, height - 62)));
    },
    setHourOfDay(hour: number) {
      currentHour = hour;
      if (reducedMotion) requestAnimationFrame(render);
    },
    triggerShockwave(clientX: number, clientY: number) {
      shockOrigin = screenToWorld(clientX, clientY);
      shockTime = 0.01;
    },
    setScrollOut(v: number) {
      scrollOutGoal = Math.max(0, Math.min(1, v));
    },
    setFooterMode(v: number) {
      footerModeGoal = Math.max(0, Math.min(1, v));
      if (footerModeGoal > 0.01) {
        scrollOutGoal = 0;
        scrollOutVal = 0;
      }
      if (reducedMotion) requestAnimationFrame(render);
    },
    setBellows(active: boolean) {
      bellowsGoal = active ? 1 : 0;
    },
    triggerEmberBurst() {
      burstTime = 0.01;
    },
    setPaused(paused: boolean) {
      isPaused = paused;
      if (!paused) ensureRunning();
    },
    destroy() {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('visibilitychange', onVisibility);
    },
  };
}
