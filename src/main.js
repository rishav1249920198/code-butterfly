import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(778899);

const TOTAL_LOOP = 30.0;

// --- Authentic Python Code in VS Code ---
const CODE_LINES = [
  'import numpy as np',
  'from swarm_engine import ParticleGarden, MorphoSwarm',
  '',
  'class ButterflyGarden:',
  '    def __init__(self, flowers=14, butterfly_pts=24000):',
  '        self.garden = ParticleGarden(blooms=flowers)',
  '        self.butterfly = MorphoSwarm(count=butterfly_pts)',
  '        self.fireflies = 600',
  '',
  '    def build_meadow(self):',
  '        self.garden.grow_grass(blades=5500, color="#10b981")',
  '        self.garden.bloom_flowers(',
  '            palette=["#ff4d9e", "#a855f7", "#38bdf8"],',
  '            glow_centers="#fbbf24"',
  '        )',
  '',
  '    def flight_spline(self, t):',
  '        # Figure-8 glide weaving between 3D flowers',
  '        x = 2.4 * np.sin(t * 0.42)',
  '        z = 1.8 * np.sin(t * 0.84) * 0.5',
  '        y = 0.85 + 0.55 * np.sin(t * 0.31) + 0.12 * np.sin(t * 3.1)',
  '        return np.array([x, y, z])',
  '',
  '    def update_scene(self, t, camera):',
  '        pos = self.flight_spline(t)',
  '        self.butterfly.beat_wings(t, phase_lag=0.42)',
  '        self.garden.emit_pollen(near=pos, color="#fbbf24")',
  '        camera.cinematic_track(target=pos, orbit=t * 0.21)',
  '',
  'if __name__ == "__main__":',
  '    world = ButterflyGarden(flowers=14)',
  '    world.build_meadow()',
  '    world.update_scene(t=30.0, camera=scene.cam)'
];

const STATIC_PREFIX = CODE_LINES.slice(0, 16).join('\n') + '\n';
const TYPED_SUFFIX = CODE_LINES.slice(16).join('\n');

function highlightPython(raw) {
  const esc = raw.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const tokenRe = /(#[^\n]*)|("[^"]*")|\b(import|from|as|class|def|return|if|else|not)\b|\b(ButterflyGarden|ParticleGarden|MorphoSwarm)\b|\b(build_meadow|grow_grass|bloom_flowers|flight_spline|update_scene|beat_wings|emit_pollen|cinematic_track|sin|array)\b|\b(\d+(?:\.\d+)?)\b/g;
  return esc.replace(tokenRe, (m, cm, str, kw, cls, fn, num) => {
    if (cm) return `<span class="tok-cm">${cm}</span>`;
    if (str) return `<span class="tok-str">${str}</span>`;
    if (kw) return `<span class="tok-kw">${kw}</span>`;
    if (cls) return `<span class="tok-cls">${cls}</span>`;
    if (fn) return `<span class="tok-fn">${fn}</span>`;
    if (num) return `<span class="tok-num">${num}</span>`;
    return m;
  });
}

const codeOut = document.getElementById('code-output');
const linesEl = document.getElementById('vsc-lines');
const sbPos = document.getElementById('sb-pos');
const minimapEl = document.getElementById('vsc-minimap');

for (let i = 0; i < 32; i++) {
  const bar = document.createElement('div');
  bar.className = 'mm-bar';
  bar.style.width = `${28 + ((i * 37) % 66)}%`;
  if (i >= 16) bar.style.background = '#38bdf8';
  minimapEl.appendChild(bar);
}

let lastChars = -1;
function updateCode(t) {
  const p = Math.min(1, t / 24.0);
  const typedCount = Math.floor(p * TYPED_SUFFIX.length);
  if (typedCount !== lastChars) {
    lastChars = typedCount;
    const full = STATIC_PREFIX + TYPED_SUFFIX.slice(0, typedCount);
    const lines = full.split('\n');
    const startLine = Math.max(0, lines.length - 16);
    const visibleLines = lines.slice(startLine);
    codeOut.innerHTML = highlightPython(visibleLines.join('\n'));
    linesEl.innerHTML = visibleLines.map((_, idx) => startLine + idx + 1).join('<br/>');
    const lastLine = visibleLines[visibleLines.length - 1] || '';
    sbPos.textContent = `Ln ${lines.length}, Col ${lastLine.length + 1}`;
  }
}

// --- Three.js Setup ---
const canvas = document.getElementById('butterfly-canvas');
const wrap = canvas.parentElement;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setClearColor(0x000000, 1);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x010208, 0.042);

const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
camera.position.set(0, 1.5, 6.5);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(new THREE.Vector2(540, 540), 0.50, 0.40, 0.16);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

function resize() {
  const w = wrap.clientWidth || 540;
  const h = wrap.clientHeight || 540;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  bloomPass.setSize(w, h);
}
window.addEventListener('resize', resize);
resize();

// Shared soft-glow circular particle fragment shader
const glowFragment = `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;
    float glow = pow(1.0 - d * 2.0, 1.75);
    gl_FragColor = vec4(vColor, glow * vAlpha);
  }
`;

// =========================================================
// 1. 3D PARTICLE FLOWER GARDEN (~21,000 swaying particles)
// =========================================================
const gPos = [];
const gCol = [];
const gSz = [];
const gPhase = [];
const gSway = []; // sway amplitude (0 at ground root, higher at flower heads)

function pushGardenPt(x, y, z, r, g, b, sz, sway) {
  gPos.push(x, y, z);
  gCol.push(r, g, b);
  gSz.push(sz);
  gPhase.push(x * 0.7 + z * 0.5 + rand() * 1.5);
  gSway.push(sway);
}

// 1A. Rolling Meadow Ground + Grass Blades (~6,000 pts)
const GROUND_Y = -1.65;
for (let i = 0; i < 4200; i++) {
  const ang = rand() * Math.PI * 2;
  const rad = Math.sqrt(rand()) * 6.2;
  const x = Math.cos(ang) * rad;
  const z = Math.sin(ang) * rad;
  const hill = Math.sin(x * 0.6) * 0.12 + Math.cos(z * 0.5) * 0.10;
  const bladeH = rand() * 0.36;
  const y = GROUND_Y + hill + bladeH;
  const tip = bladeH / 0.36;
  const fade = Math.max(0.15, 1.0 - rad / 6.5);
  pushGardenPt(
    x + (rand() - 0.5) * 0.05 * tip,
    y,
    z + (rand() - 0.5) * 0.05 * tip,
    0.03 * fade,
    (0.35 + tip * 0.55) * fade,
    (0.22 + tip * 0.25) * fade,
    0.022 + tip * 0.012,
    tip * 0.045
  );
}

// 1B. 14 Sculpted 3D Particle Flowers (Lotus, Rose & Starry Blooms)
const FLOWER_SPOTS = [
  // Hero central-right pink lotus where butterfly hovers
  { x: 0.65, z: 0.25, h: 1.55, scale: 0.78, palette: 'pink', tiltX: -0.08, tiltZ: 0.06 },
  // Left foreground violet-blue bloom
  { x: -1.45, z: 1.15, h: 1.25, scale: 0.66, palette: 'violet', tiltX: 0.10, tiltZ: -0.08 },
  // Right foreground rose-gold bloom
  { x: 1.75, z: 1.20, h: 1.10, scale: 0.60, palette: 'rose', tiltX: 0.05, tiltZ: 0.10 },
  // Left midground sakura pink
  { x: -1.85, z: -0.55, h: 1.65, scale: 0.74, palette: 'pink', tiltX: -0.06, tiltZ: -0.10 },
  // Center-back tall cyan-lavender
  { x: -0.25, z: -1.55, h: 1.85, scale: 0.80, palette: 'cyan', tiltX: 0.08, tiltZ: 0.04 },
  // Right-back crimson rose
  { x: 1.65, z: -1.25, h: 1.50, scale: 0.70, palette: 'rose', tiltX: -0.10, tiltZ: 0.08 },
  // Outer ring smaller blooms for lush depth
  { x: -2.85, z: 0.35, h: 1.15, scale: 0.56, palette: 'cyan', tiltX: 0.05, tiltZ: -0.12 },
  { x: 2.75, z: -0.15, h: 1.20, scale: 0.58, palette: 'violet', tiltX: -0.05, tiltZ: 0.11 },
  { x: -0.95, z: -2.45, h: 1.45, scale: 0.64, palette: 'pink', tiltX: 0.10, tiltZ: -0.04 },
  { x: 0.95, z: -2.35, h: 1.38, scale: 0.62, palette: 'rose', tiltX: 0.06, tiltZ: 0.08 },
  { x: -2.45, z: -1.75, h: 1.30, scale: 0.58, palette: 'violet', tiltX: 0.08, tiltZ: -0.08 },
  { x: 2.55, z: 1.85, h: 0.98, scale: 0.52, palette: 'pink', tiltX: -0.04, tiltZ: 0.10 },
  { x: -0.45, z: 2.15, h: 0.95, scale: 0.54, palette: 'cyan', tiltX: 0.12, tiltZ: 0.02 },
  { x: 0.25, z: -0.55, h: 1.22, scale: 0.62, palette: 'violet', tiltX: -0.06, tiltZ: -0.06 }
];

const PALETTES = {
  pink: { inner: [0.65, 0.08, 0.35], rim: [1.0, 0.45, 0.78] },
  rose: { inner: [0.55, 0.03, 0.12], rim: [1.0, 0.22, 0.38] },
  violet: { inner: [0.28, 0.08, 0.65], rim: [0.75, 0.45, 1.0] },
  cyan: { inner: [0.06, 0.35, 0.72], rim: [0.35, 0.92, 1.0] }
};

FLOWER_SPOTS.forEach((fl) => {
  const hill = Math.sin(fl.x * 0.6) * 0.12 + Math.cos(fl.z * 0.5) * 0.10;
  const baseY = GROUND_Y + hill;
  const pal = PALETTES[fl.palette];

  // Stem (~220 particles)
  for (let i = 0; i < 220; i++) {
    const s = i / 220;
    const sy = baseY + s * fl.h;
    const sx = fl.x + fl.tiltZ * s * s * 0.9 + Math.sin(s * 3.0) * 0.03;
    const sz = fl.z + fl.tiltX * s * s * 0.9;
    const ang = rand() * Math.PI * 2;
    const rad = 0.022 * (1.0 - s * 0.3);
    pushGardenPt(
      sx + Math.cos(ang) * rad,
      sy,
      sz + Math.sin(ang) * rad,
      0.06, 0.85, 0.35,
      0.024,
      s * 0.06
    );
  }

  // 2 Stem Leaves (~140 particles)
  for (const side of [-1, 1]) {
    const ly = baseY + fl.h * (side < 0 ? 0.35 : 0.52);
    const lx0 = fl.x + fl.tiltZ * 0.25;
    const lz0 = fl.z + fl.tiltX * 0.25;
    for (let i = 0; i < 75; i++) {
      const v = rand();
      const u = rand() * 2 - 1;
      const w = Math.sin(v * Math.PI) * 0.12 * fl.scale;
      const along = v * 0.42 * fl.scale;
      const px = lx0 + side * along;
      const py = ly + v * 0.14 - v * v * 0.08;
      const pz = lz0 + u * w;
      pushGardenPt(px, py, pz, 0.08, 0.92, 0.38, 0.022, 0.03);
    }
  }

  // Flower Head Center Position
  const hx = fl.x + fl.tiltZ * 0.9;
  const hy = baseY + fl.h;
  const hz = fl.z + fl.tiltX * 0.9;

  // Golden Glowing Stamen Core (~110 particles)
  for (let i = 0; i < 110; i++) {
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * 0.14 * fl.scale;
    const yOff = (rand() * 0.12 + 0.04) * fl.scale;
    pushGardenPt(
      hx + Math.cos(a) * r,
      hy + yOff,
      hz + Math.sin(a) * r,
      1.0, 0.86, 0.32,
      0.030,
      0.06
    );
  }

  // 3D Cupped Flower Petals (10 overlapping petals per flower)
  const PETALS = 10;
  for (let p = 0; p < PETALS; p++) {
    const layer = p < 5 ? 0 : 1;
    const baseA = (p / 5) * Math.PI * 2 + layer * 0.62;
    const U_S = 11;
    const V_S = 10;
    for (let vi = 0; vi < V_S; vi++) {
      const v = (vi + rand() * 0.4) / V_S;
      for (let ui = 0; ui < U_S; ui++) {
        const u = ((ui + rand() * 0.4) / U_S) * 2 - 1;
        const wMask = Math.sin(v * Math.PI * 0.8 + 0.15);
        const theta = baseA + u * (0.48 + layer * 0.14) * wMask;
        const r = (0.06 + (0.34 + layer * 0.18) * Math.pow(v, 0.72)) * fl.scale;
        const cupY = (Math.sin(v * Math.PI * 0.65) * (0.42 - layer * 0.08) - Math.pow(v, 2.5) * 0.08) * fl.scale;
        const rim = Math.pow(Math.max(v, Math.abs(u) * 0.88), 2.0);
        const cr = pal.inner[0] + (pal.rim[0] - pal.inner[0]) * rim;
        const cg = pal.inner[1] + (pal.rim[1] - pal.inner[1]) * rim;
        const cb = pal.inner[2] + (pal.rim[2] - pal.inner[2]) * rim;
        pushGardenPt(
          hx + Math.cos(theta) * r,
          hy + cupY,
          hz + Math.sin(theta) * r,
          cr, cg, cb,
          0.021 + rim * 0.015,
          0.06
        );
      }
    }
  }
});

const gardenGeo = new THREE.BufferGeometry();
gardenGeo.setAttribute('position', new THREE.Float32BufferAttribute(gPos, 3));
gardenGeo.setAttribute('color', new THREE.Float32BufferAttribute(gCol, 3));
gardenGeo.setAttribute('aSize', new THREE.Float32BufferAttribute(gSz, 1));
gardenGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(gPhase, 1));
gardenGeo.setAttribute('aSway', new THREE.Float32BufferAttribute(gSway, 1));

const gardenVertex = `
  attribute float aSize;
  attribute float aPhase;
  attribute float aSway;
  varying vec3 vColor;
  varying float vAlpha;
  uniform float uTime;
  uniform float uPixelRatio;

  void main() {
    vColor = color;
    vAlpha = 0.78 + 0.22 * sin(uTime * 2.4 + aPhase);
    vec3 p = position;
    p.x += sin(uTime * 1.4 + aPhase) * aSway;
    p.z += cos(uTime * 1.1 + aPhase) * aSway * 0.7;
    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = aSize * uPixelRatio * (340.0 / -mvPos.z);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const gardenMat = new THREE.ShaderMaterial({
  vertexShader: gardenVertex,
  fragmentShader: glowFragment,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexColors: true,
  uniforms: {
    uTime: { value: 0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }
  }
});
scene.add(new THREE.Points(gardenGeo, gardenMat));

// =========================================================
// 2. 3D MORPHO BUTTERFLY (~22,000 particles + GPU flight)
// =========================================================
const butterflyGroup = new THREE.Group();
scene.add(butterflyGroup);

const bPos = [];
const bVortex = [];
const bCol = [];
const bSide = [];
const bPart = [];
const bSz = [];
const bPhase = [];

function pushButterflyPt(x, y, z, r, g, b, side, part, sz) {
  bPos.push(x, y, z);
  bCol.push(r, g, b);
  bSide.push(side);
  bPart.push(part);
  bSz.push(sz);
  bPhase.push(rand() * Math.PI * 2);

  const va = rand() * Math.PI * 2;
  const vr = 0.5 + rand() * 2.2;
  bVortex.push(Math.cos(va) * vr, (rand() - 0.5) * 2.4, Math.sin(va) * vr);
}

// Forewings
for (const side of [-1, 1]) {
  const U = 86, V = 68;
  for (let vi = 0; vi < V; vi++) {
    const v = (vi + rand() * 0.45) / V;
    for (let ui = 0; ui < U; ui++) {
      const u = (ui + rand() * 0.45) / U;
      const theta = -0.22 + u * 1.28;
      const apex = Math.pow(Math.sin(u * Math.PI * 0.88 + 0.15), 0.62);
      const scallop = 1.0 + 0.045 * Math.sin(u * Math.PI * 10.0);
      const maxR = (1.62 + 0.40 * Math.sin(u * 2.4)) * apex * scallop;
      const r = 0.06 + Math.pow(v, 0.88) * maxR;

      const x = side * (0.055 + r * Math.cos(theta));
      const z = -0.15 - r * Math.sin(theta) * 0.88;
      const camber = 0.12 * Math.sin(v * Math.PI) * Math.sin(u * Math.PI);

      const vein = Math.abs(Math.sin(u * Math.PI * 7.0)) < 0.09 && v > 0.18 && v < 0.94;
      const border = v > 0.92;
      const spot = v > 0.84 && v < 0.90 && Math.sin(u * Math.PI * 9.0) > 0.72;

      let cr, cg, cb, sz;
      if (border) {
        cr = 0.18; cg = 0.36; cb = 1.0; sz = 0.028;
      } else if (spot || vein) {
        cr = 1.0; cg = 0.84; cb = 0.32; sz = 0.027;
      } else {
        const grad = 0.35 + 0.65 * Math.sin(v * Math.PI * 0.85);
        cr = 0.02 + 0.18 * (1.0 - v);
        cg = 0.58 * grad + 0.28;
        cb = 1.0;
        sz = 0.020 + 0.008 * grad;
      }
      pushButterflyPt(x, camber, z, cr, cg, cb, side, 0.0, sz);
    }
  }
}

// Hindwings
for (const side of [-1, 1]) {
  const U = 66, V = 52;
  for (let vi = 0; vi < V; vi++) {
    const v = (vi + rand() * 0.45) / V;
    for (let ui = 0; ui < U; ui++) {
      const u = (ui + rand() * 0.45) / U;
      const theta = -0.15 - u * 1.38;
      const bodyShape = Math.pow(Math.sin(u * Math.PI * 0.92 + 0.12), 0.68);
      const scallop = 1.0 + 0.055 * Math.sin(u * Math.PI * 8.0);
      const tail = 0.40 * Math.exp(-Math.pow((u - 0.68) * 7.5, 2.0));
      const maxR = (1.25 * bodyShape * scallop) + tail;
      const r = 0.05 + Math.pow(v, 0.88) * maxR;

      const x = side * (0.055 + r * Math.cos(theta));
      const z = 0.05 - r * Math.sin(theta) * 0.92;
      const camber = 0.08 * Math.sin(v * Math.PI) * Math.sin(u * Math.PI);

      const vein = Math.abs(Math.sin(u * Math.PI * 6.0)) < 0.09 && v > 0.2 && v < 0.92;
      const border = v > 0.91;

      let cr, cg, cb, sz;
      if (border) {
        cr = 0.28; cg = 0.45; cb = 1.0; sz = 0.026;
      } else if (vein) {
        cr = 1.0; cg = 0.78; cb = 0.28; sz = 0.025;
      } else {
        const grad = 0.3 + 0.7 * Math.sin(v * Math.PI * 0.85);
        cr = 0.04; cg = 0.50 * grad + 0.25; cb = 0.98;
        sz = 0.019 + 0.008 * grad;
      }
      pushButterflyPt(x, camber - 0.02, z, cr, cg, cb, side, 1.0, sz);
    }
  }
}

// Body + Antennae
for (let i = 0; i < 950; i++) {
  const s = rand();
  const z = -0.58 + s * 1.38;
  const prof = s < 0.14 ? 0.055 : s < 0.38 ? 0.085 : 0.068 * (1.0 - (s - 0.38) * 0.72);
  const ang = rand() * Math.PI * 2;
  const rad = prof * Math.sqrt(rand());
  pushButterflyPt(Math.cos(ang) * rad, Math.sin(ang) * rad * 0.85, z, 1.0, 0.84, 0.45, 0.0, 0.0, 0.026);
}
for (const side of [-1, 1]) {
  for (let i = 0; i < 160; i++) {
    const s = i / 160;
    pushButterflyPt(
      side * (0.02 + Math.pow(s, 1.35) * 0.36),
      0.03 + s * 0.28,
      -0.58 - s * 0.52,
      1.0, 0.88, 0.52, 0.0, 0.0, s > 0.92 ? 0.034 : 0.020
    );
  }
}

const butterflyVertex = `
  attribute vec3 aVortex;
  attribute float aSide;
  attribute float aPart;
  attribute float aSize;
  attribute float aPhase;
  varying vec3 vColor;
  varying float vAlpha;
  uniform float uTime;
  uniform float uMorph;
  uniform float uPixelRatio;

  void main() {
    vColor = color;
    vAlpha = 0.82 + 0.18 * sin(uTime * 3.8 + aPhase);

    float swirl = (1.0 - uMorph) * 3.2;
    float cs = cos(swirl);
    float sn = sin(swirl);
    vec3 vPos = vec3(
      aVortex.x * cs - aVortex.z * sn,
      aVortex.y + sin(uTime * 1.6 + aPhase) * 0.14 * (1.0 - uMorph),
      aVortex.x * sn + aVortex.z * cs
    );

    vec3 bPos = position;
    if (abs(aSide) > 0.5) {
      float beat = sin(uTime * 3.6 - aPart * 0.42) * 0.72 + 0.14;
      float flex = abs(bPos.x) * 0.15 * cos(uTime * 3.6 - aPart * 0.42);
      float ang = aSide * (beat * uMorph) + aSide * flex * uMorph;
      float hingeX = aSide * 0.055;
      float dx = bPos.x - hingeX;
      float dy = bPos.y;
      float ca = cos(ang);
      float sa = sin(ang);
      bPos.x = hingeX + dx * ca - dy * sa;
      bPos.y = dx * sa + dy * ca;
    }

    vec3 finalPos = mix(vPos, bPos, uMorph);
    vec4 mvPos = modelViewMatrix * vec4(finalPos, 1.0);
    gl_PointSize = aSize * uPixelRatio * (340.0 / -mvPos.z);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const bGeo = new THREE.BufferGeometry();
bGeo.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3));
bGeo.setAttribute('aVortex', new THREE.Float32BufferAttribute(bVortex, 3));
bGeo.setAttribute('color', new THREE.Float32BufferAttribute(bCol, 3));
bGeo.setAttribute('aSide', new THREE.Float32BufferAttribute(bSide, 1));
bGeo.setAttribute('aPart', new THREE.Float32BufferAttribute(bPart, 1));
bGeo.setAttribute('aSize', new THREE.Float32BufferAttribute(bSz, 1));
bGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(bPhase, 1));

const bMat = new THREE.ShaderMaterial({
  vertexShader: butterflyVertex,
  fragmentShader: glowFragment,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexColors: true,
  uniforms: {
    uTime: { value: 0 },
    uMorph: { value: 0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }
  }
});
const butterflyMesh = new THREE.Points(bGeo, bMat);
butterflyMesh.scale.setScalar(0.56); // Proportionate to the 3D flowers in the garden!
butterflyGroup.add(butterflyMesh);

// =========================================================
// 3. FLOATING FIREFLIES & BUTTERFLY STARDUST TRAIL
// =========================================================
const TRAIL_COUNT = 650;
const tPos = new Float32Array(TRAIL_COUNT * 3);
const tCol = new Float32Array(TRAIL_COUNT * 3);
const tSz = new Float32Array(TRAIL_COUNT);
const tPhase = new Float32Array(TRAIL_COUNT);
const trailSeeds = [];
for (let i = 0; i < TRAIL_COUNT; i++) {
  const isGold = rand() < 0.65;
  trailSeeds.push({
    ox: (rand() - 0.5) * 4.5,
    oy: -1.3 + rand() * 2.8,
    oz: (rand() - 0.5) * 4.5,
    driftX: (rand() - 0.5) * 0.4,
    driftY: 0.25 + rand() * 0.45,
    driftZ: (rand() - 0.5) * 0.4,
    sz: 0.022 + rand() * 0.032,
    off: rand()
  });
  if (isGold) {
    tCol[i * 3 + 0] = 1.0; tCol[i * 3 + 1] = 0.86; tCol[i * 3 + 2] = 0.32;
  } else {
    tCol[i * 3 + 0] = 0.25; tCol[i * 3 + 1] = 0.88; tCol[i * 3 + 2] = 1.0;
  }
  tPhase[i] = rand() * Math.PI * 2;
}
const trailGeo = new THREE.BufferGeometry();
trailGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
trailGeo.setAttribute('color', new THREE.BufferAttribute(tCol, 3));
trailGeo.setAttribute('aSize', new THREE.BufferAttribute(tSz, 1));
trailGeo.setAttribute('aPhase', new THREE.BufferAttribute(tPhase, 1));
const trailVertex = `
  attribute float aSize;
  attribute float aPhase;
  varying vec3 vColor;
  varying float vAlpha;
  uniform float uTime;
  uniform float uPixelRatio;
  void main() {
    vColor = color;
    vAlpha = 0.65 + 0.35 * sin(uTime * 3.5 + aPhase);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uPixelRatio * (340.0 / -mvPos.z);
    gl_Position = projectionMatrix * mvPos;
  }
`;
const trailMat = new THREE.ShaderMaterial({
  vertexShader: trailVertex,
  fragmentShader: glowFragment,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexColors: true,
  uniforms: {
    uTime: { value: 0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }
  }
});
scene.add(new THREE.Points(trailGeo, trailMat));

// --- 3D Flight Path through the Garden ---
function getButterflyPos(t) {
  // Smooth figure-8 weaving past flowers, slowing slightly near hero flower (0.65, 0.25) around t=16s
  const x = 1.55 * Math.sin(t * 0.36) + 0.45 * Math.cos(t * 0.18);
  const z = 1.25 * Math.sin(t * 0.72) * 0.55;
  const y = 0.35 + 0.48 * Math.sin(t * 0.28) + 0.08 * Math.sin(t * 3.6);
  return new THREE.Vector3(x, y, z);
}

function renderAtTime(t) {
  updateCode(t);
  gardenMat.uniforms.uTime.value = t;
  bMat.uniforms.uTime.value = t;
  trailMat.uniforms.uTime.value = t;

  // Smooth morph: 0 -> 1 between t=1.0s and t=4.5s
  const rawMorph = Math.min(1.0, Math.max(0.0, (t - 1.0) / 3.5));
  const easeMorph = rawMorph * rawMorph * (3.0 - 2.0 * rawMorph);
  bMat.uniforms.uMorph.value = easeMorph;

  // Position & orient butterfly along 3D flight spline
  const pos = getButterflyPos(t);
  const nextPos = getButterflyPos(t + 0.08);
  butterflyGroup.position.copy(pos);

  const dir = new THREE.Vector3().subVectors(nextPos, pos).normalize();
  const yaw = Math.atan2(-dir.x, -dir.z);
  const pitch = Math.asin(Math.max(-0.5, Math.min(0.5, dir.y)));
  butterflyGroup.rotation.set(pitch * 0.7, yaw, Math.sin(t * 0.4) * 0.18);

  // Cinematic 30s Camera Choreography tracking the butterfly across the garden
  const p = (t % TOTAL_LOOP) / TOTAL_LOOP; // 0..1
  const camOrbit = -0.35 + p * Math.PI * 2.2;
  const camDist = 4.6 + Math.sin(p * Math.PI * 2.0) * 1.15;
  const camHeight = 0.95 + Math.sin(p * Math.PI * 2.0 - 0.6) * 0.95;

  const focus = new THREE.Vector3(pos.x * 0.65, pos.y * 0.45 - 0.25, pos.z * 0.65);
  camera.position.set(
    focus.x + Math.sin(camOrbit) * camDist,
    camHeight,
    focus.z + Math.cos(camOrbit) * camDist
  );
  camera.lookAt(focus);

  // Update fireflies & stardust
  const trPos = trailGeo.attributes.position.array;
  const trSz = trailGeo.attributes.aSize.array;
  for (let i = 0; i < TRAIL_COUNT; i++) {
    const s = trailSeeds[i];
    const life = ((t * 0.14 + s.off) % 1.0);
    trPos[i * 3 + 0] = s.ox + s.driftX * life * 2.0;
    trPos[i * 3 + 1] = s.oy + s.driftY * life * 1.6;
    trPos[i * 3 + 2] = s.oz + s.driftZ * life * 2.0;
    trSz[i] = s.sz * Math.sin(life * Math.PI);
  }
  trailGeo.attributes.position.needsUpdate = true;
  trailGeo.attributes.aSize.needsUpdate = true;

  composer.render();
}

let manualMode = false;
window.__setButterflyTime = (sec) => {
  manualMode = true;
  renderAtTime(sec);
};

const startMs = performance.now();
function animate(now) {
  if (!manualMode) {
    renderAtTime((now - startMs) / 1000);
  }
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);
