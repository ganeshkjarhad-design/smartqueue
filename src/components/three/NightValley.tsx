"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

export interface NightValleyProps {
  variant?: "hero" | "token";
  dispersed?: boolean;
  tokenProgress?: number; // 0 (far) -> 1 (called / front)
  onReady?: () => void;
  className?: string;
}

// Deterministic pseudo-random generator for clean reproducible meadow layout
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth procedural valley terrain height
function terrainHeight(x: number, z: number): number {
  const broad =
    Math.sin(x * 0.042) * Math.cos(z * 0.038) * 5.2 +
    Math.sin(x * 0.085 + 1.1) * Math.sin(z * 0.072 + 0.7) * 2.1;
  const micro = Math.cos((x + z) * 0.19) * 0.55;
  return broad + micro;
}

function createValleyCurve(): THREE.CatmullRomCurve3 {
  const waypoints: THREE.Vector3[] = [];
  const count = 16;
  const rx = 56;
  const rz = 46;
  for (let i = 0; i < count; i++) {
    const t = (i / count) * Math.PI * 2;
    const wobbleR = 1 + 0.16 * Math.sin(t * 3.0) + 0.08 * Math.cos(t * 5.0);
    const x = Math.cos(t) * rx * wobbleR;
    const z = Math.sin(t) * rz * wobbleR;
    const y = terrainHeight(x, z) + 3.1 + Math.sin(t * 2.0) * 0.8;
    waypoints.push(new THREE.Vector3(x, y, z));
  }
  return new THREE.CatmullRomCurve3(waypoints, true, "catmullrom", 0.5);
}

const FLOWER_PALETTE = [
  new THREE.Color("#22d3ee"), // cyan
  new THREE.Color("#ec4899"), // magenta
  new THREE.Color("#a855f7"), // violet
  new THREE.Color("#f59e0b"), // amber
  new THREE.Color("#f5efe2"), // cream
];

const LEAF_PALETTE = [
  new THREE.Color("#0f766e"),
  new THREE.Color("#115e59"),
  new THREE.Color("#134e4a"),
];

const FLOWER_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uDisperse;
  uniform vec2 uMouseNDC;
  uniform float uReducedMotion;
  uniform float uNearFog;
  uniform float uFarFog;
  uniform float uPointScale;

  attribute float aScale;
  attribute float aPhase;
  attribute float aPetals;
  attribute vec3 aColor;
  attribute vec3 aDrift;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vPhase;
  varying float vPetals;
  varying float vCursorGlow;
  varying float vDisperse;

  void main() {
    float t = uTime * (1.0 - uReducedMotion * 0.85);
    vec3 pos = position;

    // Gentle breeze sway
    pos.x += sin(t * 0.9 + aPhase) * 0.16;
    pos.y += cos(t * 1.15 + aPhase * 1.3) * 0.12;

    // Hover dispersion: flowers lift and float apart into glowing particles
    vec3 dispersedOffset = aDrift * (4.0 + 3.5 * sin(t * 0.6 + aPhase));
    dispersedOffset.y += (2.5 + sin(t * 0.8 + aPhase) * 1.4);
    pos += dispersedOffset * uDisperse;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    float camDist = max(0.5, -mvPosition.z);

    // Project to NDC for screen-space cursor repulsion + cursor glow
    vec4 clipPos = projectionMatrix * mvPosition;
    vec2 ndc = clipPos.xy / max(0.001, clipPos.w);
    vec2 toPoint = ndc - uMouseNDC;
    toPoint.x *= 1.35;
    float mouseDist = length(toPoint);
    float pushStrength = smoothstep(0.28, 0.0, mouseDist) * (1.0 - uReducedMotion * 0.7);
    vec2 pushDir = mouseDist > 0.0001 ? normalize(toPoint) : vec2(0.0, 1.0);

    // Apply subtle screen-space push directly to clip space
    clipPos.xy += pushDir * pushStrength * 0.09 * clipPos.w;

    // Flowers grow from small buds to full bloom as the camera approaches
    float approachGrowth = mix(0.26, 1.22, smoothstep(42.0, 6.0, camDist));

    // Depth fog via alpha falloff + near-lens fade so points never pop
    float farFade = 1.0 - smoothstep(uNearFog, uFarFog, camDist);
    float nearFade = smoothstep(1.2, 3.8, camDist);

    vColor = aColor;
    vAlpha = farFade * nearFade;
    vPhase = aPhase;
    vPetals = aPetals;
    vCursorGlow = pushStrength;
    vDisperse = uDisperse;

    float baseSize = aScale * approachGrowth * uPointScale * (1.0 + pushStrength * 0.45);
    gl_PointSize = clamp((baseSize * uPixelRatio * 42.0) / camDist, 1.5, 92.0);
    gl_Position = clipPos;
  }
`;

const FLOWER_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vPhase;
  varying float vPetals;
  varying float vCursorGlow;
  varying float vDisperse;

  void main() {
    if (vAlpha <= 0.01) discard;

    vec2 uv = gl_PointCoord - vec2(0.5);
    float r = length(uv) * 2.0;
    if (r > 1.0) discard;

    float angle = atan(uv.y, uv.x) + vPhase + uTime * 0.12;
    float wave = cos(angle * vPetals);
    // Sculpt petal silhouette vs soft glowing orb when dispersed
    float petalEdge = mix(0.62 + 0.32 * pow(max(0.0, wave), 1.4), 0.92, vDisperse);
    float petalMask = 1.0 - smoothstep(petalEdge * 0.65, petalEdge, r);

    // Warm cream core + outer halo
    float core = exp(-r * r * 9.5);
    float halo = exp(-r * r * 3.0) * 0.55;
    float intensity = petalMask * 0.85 + core * 0.9 + halo;

    vec3 col = mix(vColor, vec3(0.96, 0.94, 0.89), core * 0.68);
    col += vColor * vCursorGlow * 0.85;

    float alpha = clamp(intensity * vAlpha * (0.82 - vDisperse * 0.18), 0.0, 1.0);
    gl_FragColor = vec4(col, alpha);
  }
`;

const LEAF_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uDisperse;
  uniform vec2 uMouseNDC;
  uniform float uReducedMotion;
  uniform float uNearFog;
  uniform float uFarFog;

  attribute float aScale;
  attribute float aPhase;
  attribute vec3 aColor;
  attribute vec3 aDrift;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vPhase;

  void main() {
    float t = uTime * (1.0 - uReducedMotion * 0.85);
    vec3 pos = position;
    pos.x += sin(t * 0.75 + aPhase) * 0.1;
    pos += aDrift * (2.6 * uDisperse);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    float camDist = max(0.5, -mvPosition.z);

    vec4 clipPos = projectionMatrix * mvPosition;
    vec2 ndc = clipPos.xy / max(0.001, clipPos.w);
    vec2 toPoint = ndc - uMouseNDC;
    toPoint.x *= 1.35;
    float mouseDist = length(toPoint);
    float pushStrength = smoothstep(0.24, 0.0, mouseDist) * (1.0 - uReducedMotion * 0.7);
    vec2 pushDir = mouseDist > 0.0001 ? normalize(toPoint) : vec2(0.0, 1.0);
    clipPos.xy += pushDir * pushStrength * 0.06 * clipPos.w;

    float farFade = 1.0 - smoothstep(uNearFog, uFarFog, camDist);
    float nearFade = smoothstep(1.2, 3.6, camDist);

    vColor = aColor;
    vAlpha = farFade * nearFade * (1.0 - uDisperse * 0.45);
    vPhase = aPhase;

    gl_PointSize = clamp((aScale * uPixelRatio * 34.0) / camDist, 1.2, 54.0);
    gl_Position = clipPos;
  }
`;

const LEAF_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vPhase;

  void main() {
    if (vAlpha <= 0.01) discard;
    vec2 uv = gl_PointCoord - vec2(0.5);
    float c = cos(vPhase);
    float s = sin(vPhase);
    vec2 rot = vec2(uv.x * c - uv.y * s, uv.x * s + uv.y * c);
    // Elongated leaf silhouette
    vec2 scaled = vec2(rot.x * 1.4, rot.y * 2.8);
    float d = length(scaled);
    if (d > 1.0) discard;
    float mask = 1.0 - smoothstep(0.35, 1.0, d);
    gl_FragColor = vec4(vColor, mask * vAlpha * 0.58);
  }
`;

const DUST_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uReducedMotion;

  attribute float aPhase;
  varying float vAlpha;

  void main() {
    float t = uTime * (1.0 - uReducedMotion * 0.85);
    vec3 pos = position;
    pos.x += sin(t * 0.35 + aPhase) * 1.4;
    pos.y += cos(t * 0.42 + aPhase * 1.7) * 0.9;
    pos.z += sin(t * 0.28 + aPhase * 0.9) * 1.4;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    float camDist = max(0.5, -mvPosition.z);
    float fade = (1.0 - smoothstep(18.0, 56.0, camDist)) * smoothstep(1.0, 4.0, camDist);

    vAlpha = fade * (0.35 + 0.35 * sin(t * 1.5 + aPhase));
    gl_PointSize = clamp((uPixelRatio * 22.0) / camDist, 1.0, 14.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const DUST_FRAGMENT_SHADER = /* glsl */ `
  varying float vAlpha;
  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float r = length(uv) * 2.0;
    if (r > 1.0) discard;
    float glow = exp(-r * r * 4.5);
    gl_FragColor = vec4(0.86, 0.93, 1.0, glow * vAlpha);
  }
`;

export default function NightValley({
  variant = "hero",
  dispersed = false,
  tokenProgress = 0.5,
  onReady,
  className = "",
}: NightValleyProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dispersedRef = useRef(dispersed);
  const tokenProgressRef = useRef(tokenProgress);
  const onReadyRef = useRef(onReady);
  const [webglFailed, setWebglFailed] = useState(false);
  const [speedVignette, setSpeedVignette] = useState(0);

  useEffect(() => {
    dispersedRef.current = dispersed;
  }, [dispersed]);

  useEffect(() => {
    tokenProgressRef.current = tokenProgress;
  }, [tokenProgress]);

  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isMobile = window.innerWidth <= 820;
    const reducedMotionQuery = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    );
    let reducedMotion = reducedMotionQuery.matches ? 1 : 0;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglFailed(true);
      onReadyRef.current?.();
      return;
    }

    const pixelRatio = Math.min(
      window.devicePixelRatio || 1,
      isMobile ? 1.5 : 2
    );
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setClearColor(0x030308, 1);

    const canvas = renderer.domElement;
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    container.appendChild(canvas);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };
    canvas.addEventListener("webglcontextlost", handleContextLost);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      58,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.2,
      140
    );

    const curve = createValleyCurve();
    const rand = mulberry32(42091);

    // Counts: 15k/7k flowers, 8k/3.5k leaves on hero; lighter backdrop on token page
    const flowerCount =
      variant === "token"
        ? isMobile
          ? 2400
          : 4800
        : isMobile
          ? 7000
          : 15000;
    const leafCount =
      variant === "token"
        ? isMobile
          ? 1200
          : 2400
        : isMobile
          ? 3500
          : 8000;
    const dustCount = isMobile ? 450 : 1000;

    const sampledCurvePoints = curve.getPoints(160);

    const sampleValleyPoint = (minOffset: number, maxOffset: number) => {
      const base =
        sampledCurvePoints[Math.floor(rand() * sampledCurvePoints.length)];
      const angle = rand() * Math.PI * 2;
      const dist = minOffset + Math.pow(rand(), 0.72) * (maxOffset - minOffset);
      const x = base.x + Math.cos(angle) * dist;
      const z = base.z + Math.sin(angle) * dist;
      const y = terrainHeight(x, z);
      return { x, y, z };
    };

    // Build flower BufferGeometry
    const flowerPositions = new Float32Array(flowerCount * 3);
    const flowerColors = new Float32Array(flowerCount * 3);
    const flowerScales = new Float32Array(flowerCount);
    const flowerPhases = new Float32Array(flowerCount);
    const flowerPetals = new Float32Array(flowerCount);
    const flowerDrifts = new Float32Array(flowerCount * 3);

    for (let i = 0; i < flowerCount; i++) {
      const { x, y, z } = sampleValleyPoint(1.8, 34);
      const i3 = i * 3;
      flowerPositions[i3] = x;
      flowerPositions[i3 + 1] = y + 0.35 + rand() * 1.1;
      flowerPositions[i3 + 2] = z;

      const c =
        FLOWER_PALETTE[Math.floor(rand() * FLOWER_PALETTE.length)];
      flowerColors[i3] = c.r;
      flowerColors[i3 + 1] = c.g;
      flowerColors[i3 + 2] = c.b;

      flowerScales[i] = 0.65 + rand() * 1.15;
      flowerPhases[i] = rand() * Math.PI * 2;
      flowerPetals[i] = rand() > 0.5 ? 5.0 : 6.0;

      const dTheta = rand() * Math.PI * 2;
      flowerDrifts[i3] = Math.cos(dTheta) * (0.6 + rand() * 1.4);
      flowerDrifts[i3 + 1] = 0.5 + rand() * 1.6;
      flowerDrifts[i3 + 2] = Math.sin(dTheta) * (0.6 + rand() * 1.4);
    }

    const flowerGeom = new THREE.BufferGeometry();
    flowerGeom.setAttribute(
      "position",
      new THREE.BufferAttribute(flowerPositions, 3)
    );
    flowerGeom.setAttribute(
      "aColor",
      new THREE.BufferAttribute(flowerColors, 3)
    );
    flowerGeom.setAttribute(
      "aScale",
      new THREE.BufferAttribute(flowerScales, 1)
    );
    flowerGeom.setAttribute(
      "aPhase",
      new THREE.BufferAttribute(flowerPhases, 1)
    );
    flowerGeom.setAttribute(
      "aPetals",
      new THREE.BufferAttribute(flowerPetals, 1)
    );
    flowerGeom.setAttribute(
      "aDrift",
      new THREE.BufferAttribute(flowerDrifts, 3)
    );

    const flowerMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uDisperse: { value: 0 },
        uMouseNDC: { value: new THREE.Vector2(9, 9) },
        uReducedMotion: { value: reducedMotion },
        uNearFog: { value: 18.0 },
        uFarFog: { value: 64.0 },
        uPointScale: { value: variant === "token" ? 0.72 : 1.0 },
      },
      vertexShader: FLOWER_VERTEX_SHADER,
      fragmentShader: FLOWER_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const flowerPoints = new THREE.Points(flowerGeom, flowerMaterial);
    flowerPoints.frustumCulled = false;
    scene.add(flowerPoints);

    // Build leaf BufferGeometry
    const leafPositions = new Float32Array(leafCount * 3);
    const leafColors = new Float32Array(leafCount * 3);
    const leafScales = new Float32Array(leafCount);
    const leafPhases = new Float32Array(leafCount);
    const leafDrifts = new Float32Array(leafCount * 3);

    for (let i = 0; i < leafCount; i++) {
      const { x, y, z } = sampleValleyPoint(1.2, 36);
      const i3 = i * 3;
      leafPositions[i3] = x;
      leafPositions[i3 + 1] = y + rand() * 0.45;
      leafPositions[i3 + 2] = z;

      const c = LEAF_PALETTE[Math.floor(rand() * LEAF_PALETTE.length)];
      leafColors[i3] = c.r;
      leafColors[i3 + 1] = c.g;
      leafColors[i3 + 2] = c.b;

      leafScales[i] = 0.65 + rand() * 0.95;
      leafPhases[i] = rand() * Math.PI * 2;
      leafDrifts[i3] = (rand() - 0.5) * 2.0;
      leafDrifts[i3 + 1] = rand() * 1.2;
      leafDrifts[i3 + 2] = (rand() - 0.5) * 2.0;
    }

    const leafGeom = new THREE.BufferGeometry();
    leafGeom.setAttribute(
      "position",
      new THREE.BufferAttribute(leafPositions, 3)
    );
    leafGeom.setAttribute("aColor", new THREE.BufferAttribute(leafColors, 3));
    leafGeom.setAttribute("aScale", new THREE.BufferAttribute(leafScales, 1));
    leafGeom.setAttribute("aPhase", new THREE.BufferAttribute(leafPhases, 1));
    leafGeom.setAttribute("aDrift", new THREE.BufferAttribute(leafDrifts, 3));

    const leafMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uDisperse: { value: 0 },
        uMouseNDC: { value: new THREE.Vector2(9, 9) },
        uReducedMotion: { value: reducedMotion },
        uNearFog: { value: 16.0 },
        uFarFog: { value: 58.0 },
      },
      vertexShader: LEAF_VERTEX_SHADER,
      fragmentShader: LEAF_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const leafPoints = new THREE.Points(leafGeom, leafMaterial);
    leafPoints.frustumCulled = false;
    scene.add(leafPoints);

    // Drifting ambient dust
    const dustPositions = new Float32Array(dustCount * 3);
    const dustPhases = new Float32Array(dustCount);
    for (let i = 0; i < dustCount; i++) {
      const { x, y, z } = sampleValleyPoint(0.5, 42);
      const i3 = i * 3;
      dustPositions[i3] = x;
      dustPositions[i3 + 1] = y + 1.5 + rand() * 10.0;
      dustPositions[i3 + 2] = z;
      dustPhases[i] = rand() * Math.PI * 2;
    }

    const dustGeom = new THREE.BufferGeometry();
    dustGeom.setAttribute(
      "position",
      new THREE.BufferAttribute(dustPositions, 3)
    );
    dustGeom.setAttribute("aPhase", new THREE.BufferAttribute(dustPhases, 1));

    const dustMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uReducedMotion: { value: reducedMotion },
      },
      vertexShader: DUST_VERTEX_SHADER,
      fragmentShader: DUST_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const dustPoints = new THREE.Points(dustGeom, dustMaterial);
    dustPoints.frustumCulled = false;
    scene.add(dustPoints);

    // Token hero flower (used only on /token/[id] to bloom as turn approaches)
    let tokenBloomPoints: THREE.Points | null = null;
    let tokenBloomGeom: THREE.BufferGeometry | null = null;
    let tokenBloomMaterial: THREE.ShaderMaterial | null = null;
    const tokenFlowerAnchor = new THREE.Vector3(0, 0, 0);

    if (variant === "token") {
      const bloomCount = 260;
      const bPos = new Float32Array(bloomCount * 3);
      const bCol = new Float32Array(bloomCount * 3);
      const bScale = new Float32Array(bloomCount);
      const bPhase = new Float32Array(bloomCount);
      const bPetals = new Float32Array(bloomCount);
      const bDrift = new Float32Array(bloomCount * 3);

      for (let i = 0; i < bloomCount; i++) {
        const i3 = i * 3;
        const ring = i / bloomCount;
        const theta = i * 2.39996; // golden angle phyllotaxis
        const rad = Math.sqrt(ring) * 1.9;
        bPos[i3] = Math.cos(theta) * rad;
        bPos[i3 + 1] = (1.0 - ring) * 0.45 + Math.sin(ring * Math.PI) * 0.25;
        bPos[i3 + 2] = Math.sin(theta) * rad;

        const c =
          ring < 0.25
            ? FLOWER_PALETTE[4]
            : FLOWER_PALETTE[i % 4];
        bCol[i3] = c.r;
        bCol[i3 + 1] = c.g;
        bCol[i3 + 2] = c.b;

        bScale[i] = 1.4 + (1.0 - ring) * 1.5;
        bPhase[i] = theta;
        bPetals[i] = 6.0;
        bDrift[i3] = 0;
        bDrift[i3 + 1] = 0;
        bDrift[i3 + 2] = 0;
      }

      tokenBloomGeom = new THREE.BufferGeometry();
      tokenBloomGeom.setAttribute("position", new THREE.BufferAttribute(bPos, 3));
      tokenBloomGeom.setAttribute("aColor", new THREE.BufferAttribute(bCol, 3));
      tokenBloomGeom.setAttribute("aScale", new THREE.BufferAttribute(bScale, 1));
      tokenBloomGeom.setAttribute("aPhase", new THREE.BufferAttribute(bPhase, 1));
      tokenBloomGeom.setAttribute("aPetals", new THREE.BufferAttribute(bPetals, 1));
      tokenBloomGeom.setAttribute("aDrift", new THREE.BufferAttribute(bDrift, 3));

      tokenBloomMaterial = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: pixelRatio },
          uDisperse: { value: 0 },
          uMouseNDC: { value: new THREE.Vector2(9, 9) },
          uReducedMotion: { value: reducedMotion },
          uNearFog: { value: 22.0 },
          uFarFog: { value: 50.0 },
          uPointScale: { value: 1.45 },
        },
        vertexShader: FLOWER_VERTEX_SHADER,
        fragmentShader: FLOWER_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });

      tokenBloomPoints = new THREE.Points(tokenBloomGeom, tokenBloomMaterial);
      tokenBloomPoints.frustumCulled = false;
      scene.add(tokenBloomPoints);
    }

    // Flight & interaction state
    let pathT = 0.08;
    let velocity = 0;
    let currentDisperse = 0;
    let smoothedBloom = tokenProgressRef.current;
    const mouseNDC = new THREE.Vector2(9, 9);
    const targetTilt = new THREE.Vector2(0, 0);
    const currentTilt = new THREE.Vector2(0, 0);
    let lastTouchY: number | null = null;
    let isHidden = document.hidden;
    let rafId = 0;
    let firstFrameSent = false;
    let lastTime = performance.now();
    let vignetteThrottle = 0;

    const onMouseMove = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      mouseNDC.set(nx, ny);
      targetTilt.set(nx * 0.16, ny * 0.11);
    };

    const onMouseLeave = () => {
      mouseNDC.set(9, 9);
      targetTilt.set(0, 0);
    };

    const onWheel = (e: WheelEvent) => {
      if (variant !== "hero") return;
      velocity += Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 120) * 0.000018;
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches[0]) {
        lastTouchY = e.touches[0].clientY;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (variant !== "hero" || !e.touches[0]) return;
      const y = e.touches[0].clientY;
      if (lastTouchY !== null) {
        const dy = lastTouchY - y;
        velocity += dy * 0.00003;
      }
      lastTouchY = y;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (variant !== "hero") return;
      if (e.key === "ArrowUp" || e.key === "ArrowRight") {
        velocity += 0.0012;
      } else if (e.key === "ArrowDown" || e.key === "ArrowLeft") {
        velocity -= 0.0012;
      }
    };

    const onResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const onVisibilityChange = () => {
      isHidden = document.hidden;
      if (!isHidden) {
        lastTime = performance.now();
        if (!rafId) {
          rafId = requestAnimationFrame(animate);
        }
      } else if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onReducedMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches ? 1 : 0;
      flowerMaterial.uniforms.uReducedMotion.value = reducedMotion;
      leafMaterial.uniforms.uReducedMotion.value = reducedMotion;
      dustMaterial.uniforms.uReducedMotion.value = reducedMotion;
      if (tokenBloomMaterial) {
        tokenBloomMaterial.uniforms.uReducedMotion.value = reducedMotion;
      }
    };

    window.addEventListener("mousemove", onMouseMove, { passive: true });
    window.addEventListener("mouseleave", onMouseLeave, { passive: true });
    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibilityChange);
    reducedMotionQuery.addEventListener("change", onReducedMotionChange);

    const posVec = new THREE.Vector3();
    const lookVec = new THREE.Vector3();

    const animate = (now: number) => {
      if (isHidden) {
        rafId = 0;
        return;
      }

      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const elapsed = now * 0.001;

      // Smooth disperse transition (arrow hover / focus)
      const targetDisperse = dispersedRef.current ? 1 : 0;
      currentDisperse += (targetDisperse - currentDisperse) * Math.min(1, dt * 4.5);

      // Camera flight along spline
      const idleDrift =
        reducedMotion || currentDisperse > 0.15
          ? 0
          : variant === "hero"
            ? 0.0065
            : 0.0022;

      if (currentDisperse > 0.15) {
        velocity *= Math.pow(0.05, dt);
      } else {
        velocity *= Math.pow(0.18, dt);
      }

      const step = (idleDrift + velocity) * dt;
      pathT = (((pathT + step) % 1) + 1) % 1;

      curve.getPointAt(pathT, posVec);
      curve.getPointAt((pathT + 0.015) % 1, lookVec);

      currentTilt.lerp(targetTilt, Math.min(1, dt * 5.0));

      if (variant === "token" && tokenBloomPoints && tokenBloomMaterial) {
        smoothedBloom +=
          (tokenProgressRef.current - smoothedBloom) * Math.min(1, dt * 3.0);
        // Place token flower 6.5 units ahead of camera along valley direction
        const dir = lookVec.clone().sub(posVec).normalize();
        tokenFlowerAnchor.copy(posVec).addScaledVector(dir, 6.8);
        tokenFlowerAnchor.y -= 0.7;
        tokenBloomPoints.position.copy(tokenFlowerAnchor);
        const bloomScale = 0.28 + smoothedBloom * 1.15;
        tokenBloomPoints.scale.setScalar(bloomScale);
        tokenBloomPoints.rotation.y = elapsed * 0.25 * (1 - reducedMotion * 0.8);
        tokenBloomMaterial.uniforms.uTime.value = elapsed;
        tokenBloomMaterial.uniforms.uPointScale.value =
          0.85 + smoothedBloom * 1.45;
      }

      camera.position.copy(posVec);
      const tiltRight = new THREE.Vector3()
        .subVectors(lookVec, posVec)
        .cross(new THREE.Vector3(0, 1, 0))
        .normalize();
      lookVec.addScaledVector(tiltRight, currentTilt.x * 2.2);
      lookVec.y += currentTilt.y * 1.8;
      camera.lookAt(lookVec);

      // Update shaders
      flowerMaterial.uniforms.uTime.value = elapsed;
      flowerMaterial.uniforms.uDisperse.value = currentDisperse;
      flowerMaterial.uniforms.uMouseNDC.value.copy(mouseNDC);

      leafMaterial.uniforms.uTime.value = elapsed;
      leafMaterial.uniforms.uDisperse.value = currentDisperse;
      leafMaterial.uniforms.uMouseNDC.value.copy(mouseNDC);

      dustMaterial.uniforms.uTime.value = elapsed;

      // Update speed-linked CSS vignette at ~15fps to avoid unnecessary React re-renders
      vignetteThrottle += dt;
      if (vignetteThrottle > 0.066) {
        vignetteThrottle = 0;
        const speedNorm = Math.min(1, Math.abs(velocity) * 280);
        setSpeedVignette(speedNorm);
      }

      renderer.render(scene, camera);

      if (!firstFrameSent) {
        firstFrameSent = true;
        onReadyRef.current?.();
      }

      rafId = requestAnimationFrame(animate);
    };

    if (!isHidden) {
      rafId = requestAnimationFrame(animate);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseleave", onMouseLeave);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      reducedMotionQuery.removeEventListener("change", onReducedMotionChange);
      canvas.removeEventListener("webglcontextlost", handleContextLost);

      flowerGeom.dispose();
      flowerMaterial.dispose();
      leafGeom.dispose();
      leafMaterial.dispose();
      dustGeom.dispose();
      dustMaterial.dispose();
      tokenBloomGeom?.dispose();
      tokenBloomMaterial?.dispose();
      renderer.dispose();
      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    };
  }, [variant]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`relative w-full h-full overflow-hidden ${className}`}
      style={{
        background:
          "radial-gradient(ellipse at 50% 62%, rgba(34, 211, 238, 0.14) 0%, rgba(168, 85, 247, 0.12) 32%, rgba(8, 8, 16, 0.96) 72%, #030307 100%)",
      }}
    >
      {webglFailed && (
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 30% 68%, rgba(34,211,238,0.22), transparent 45%), radial-gradient(circle at 72% 62%, rgba(236,72,153,0.20), transparent 45%), radial-gradient(circle at 50% 50%, rgba(168,85,247,0.18), #04040a 75%)",
          }}
        />
      )}
      {/* Speed-reactive CSS vignette */}
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-200"
        style={{
          background: `radial-gradient(circle at center, transparent ${54 - speedVignette * 22}%, rgba(3, 3, 7, ${0.52 + speedVignette * 0.36}) 100%)`,
        }}
      />
    </div>
  );
}
