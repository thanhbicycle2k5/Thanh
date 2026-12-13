import * as React from 'react';
import * as THREE from 'three';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Orbit,
  Pause,
  Play,
  Plus,
  Sparkles,
  X,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
  Timer,
  RotateCcw,
  SkipForward,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getStarName, getTaskStarPosition, getTaskStarSizeScale, MAX_COSMIC_STARS } from '../lib/cosmicProgress';
import { getLevelStar, getLevelStarPosition, type LevelStar } from '../lib/levelStars';
import { getLevelStarConstellationShape } from './LevelStarConstellation';
import { playStarSparkleSound } from '../lib/sounds';
import type { Language } from '../types';

type CosmicPomodoroMode = 'work' | 'short' | 'long';

interface CosmicJourneyProps {
  unlockedStars: number;
  unlockedLevelStars: number;
  starProgressKey: string;
  catLevel: number;
  levelProgress: number;
  language: Language;
  pomodoroRunning: boolean;
  pomodoroHasStarted: boolean;
  pomodoroSecondsLeft: number;
  pomodoroMode: CosmicPomodoroMode;
  onTogglePomodoro: () => void;
  onResetPomodoro: () => void;
  onSwitchPomodoroMode: (mode: CosmicPomodoroMode) => void;
  onClose: () => void;
}

interface HoveredStar {
  id: number;
  name: string;
  unlocked: boolean;
  x: number;
  y: number;
}

interface ShootingStarEffect {
  trail: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  glow: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  start: THREE.Vector3;
  velocity: THREE.Vector3;
  width: THREE.Vector3;
  head: THREE.Vector3;
  tail: THREE.Vector3;
  startedAt: number;
  lifetime: number;
  trailDuration: number;
  active: boolean;
}

const getRandom = (seed: number) => {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
};

type PlanetKind = 'earth' | 'rocky' | 'gas' | 'ice' | 'sun';

interface PlanetConfig {
  id: string;
  nameVi: string;
  nameEn: string;
  radius: number;
  size: number;
  color: string;
  speed: number;
  spin: number;
  tilt: number;
  phase: number;
  kind: PlanetKind;
  ring?: boolean;
}

const SOLAR_BODIES: PlanetConfig[] = [
  { id: 'mercury', nameVi: 'Sao Thủy', nameEn: 'Mercury', radius: 88, size: 5, color: '#aaa69c', speed: 0.34, spin: 0.35, tilt: 0.08, phase: 0.3, kind: 'rocky' },
  { id: 'venus', nameVi: 'Sao Kim', nameEn: 'Venus', radius: 132, size: 8, color: '#dfb679', speed: 0.25, spin: 0.22, tilt: -0.12, phase: 1.8, kind: 'rocky' },
  { id: 'earth', nameVi: 'Trái Đất', nameEn: 'Earth', radius: 184, size: 10, color: '#58aee8', speed: 0.18, spin: 0.62, tilt: 0.04, phase: 3.2, kind: 'earth' },
  { id: 'mars', nameVi: 'Sao Hỏa', nameEn: 'Mars', radius: 244, size: 7, color: '#d97455', speed: 0.14, spin: 0.48, tilt: 0.17, phase: 4.5, kind: 'rocky' },
  { id: 'jupiter', nameVi: 'Sao Mộc', nameEn: 'Jupiter', radius: 334, size: 26, color: '#d5a77e', speed: 0.095, spin: 0.78, tilt: -0.08, phase: 2.4, kind: 'gas' },
  { id: 'saturn', nameVi: 'Sao Thổ', nameEn: 'Saturn', radius: 430, size: 21, color: '#e5c994', speed: 0.072, spin: 0.65, tilt: 0.13, phase: 5.2, kind: 'gas', ring: true },
  { id: 'uranus', nameVi: 'Sao Thiên Vương', nameEn: 'Uranus', radius: 526, size: 16, color: '#8dd8d8', speed: 0.054, spin: 0.38, tilt: -0.25, phase: 0.95, kind: 'ice' },
  { id: 'neptune', nameVi: 'Sao Hải Vương', nameEn: 'Neptune', radius: 620, size: 16, color: '#5579e8', speed: 0.041, spin: 0.42, tilt: 0.22, phase: 3.8, kind: 'ice' },
];
const SUN_BODY: PlanetConfig = {
  id: 'sun', nameVi: 'Mặt Trời', nameEn: 'Sun', radius: 0, size: 42, color: '#ffb52e',
  speed: 0, spin: 0.12, tilt: 0, phase: 0, kind: 'sun',
};

const COSMIC_MUSIC_TRACKS = [
  '/music/hypnotic-focus.mp3',
  '/music/a-new-day-in-a-new-sector.ogg',
  '/music/meditation-piano.ogg',
  '/music/memory-slow-ambient.ogg',
  '/music/placid-ambient.ogg',
  '/music/sleep.oga',
  '/music/spiritual-ambient.ogg',
];

const LEVEL_STAR_COLORS: Record<LevelStar['themeId'], string> = {
  start: '#67e8f9',
  focus: '#a5b4fc',
  completion: '#fbbf24',
  discipline: '#c4b5fd',
  persistence: '#86efac',
  streak: '#fb923c',
  goal: '#f472b6',
  breakthrough: '#fda4af',
  inspiration: '#c4b5fd',
  guidance: '#fde68a',
  task2goal: '#fcd34d',
};

const TASK_STAR_INSTANCE_CHUNK_SIZE = 8_192;
const TASK_STAR_INSTANCE_COLORS = [
  new THREE.Color('#fff4e6'),
  new THREE.Color('#cceeff'),
  new THREE.Color('#b9f4e3'),
  new THREE.Color('#ffe4ad'),
  new THREE.Color('#d5c7ff'),
  new THREE.Color('#ffd1e1'),
  new THREE.Color('#c6d6ff'),
];

const getTaskStarInstanceColor = (starId: number) => {
  let seed = Math.imul(starId, 0x9e3779b1);
  seed ^= seed >>> 16;
  seed = Math.imul(seed, 0x85ebca6b);
  seed ^= seed >>> 13;
  return TASK_STAR_INSTANCE_COLORS[(seed >>> 0) % TASK_STAR_INSTANCE_COLORS.length];
};

const createTaskStarInstanceChunk = (
  geometry: THREE.SphereGeometry,
  material: THREE.MeshStandardMaterial,
  arm: number,
  chunkIndex: number,
) => {
  const mesh = new THREE.InstancedMesh(geometry, material, TASK_STAR_INSTANCE_CHUNK_SIZE);
  mesh.count = 0;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.userData.taskStarArm = arm;
  mesh.userData.taskStarChunkIndex = chunkIndex;
  return mesh;
};

const setTaskStarInstance = (
  mesh: THREE.InstancedMesh,
  instanceIndex: number,
  starId: number,
  transform: THREE.Object3D,
) => {
  const [x, y, z] = getTaskStarPosition(starId);
  const sizeScale = getTaskStarSizeScale(starId);
  transform.position.set(x, y, z);
  transform.scale.setScalar(3.6 * sizeScale);
  transform.updateMatrix();
  mesh.setMatrixAt(instanceIndex, transform.matrix);
  mesh.setColorAt(instanceIndex, getTaskStarInstanceColor(starId));
  return [x, y, z] as const;
};

const createLevelStarConstellation = (star: LevelStar) => {
  const shape = getLevelStarConstellationShape(star.level);
  const group = new THREE.Group();
  const glowTexture = createStarGlowTexture();
  const scale = 2.4;
  const toWorldPoint = ([x, y]: [number, number]) => [
    (x - 150) * scale,
    (130 - y) * scale,
    0,
  ];
  const linePositions = new Float32Array(shape.edges.length * 6);
  shape.edges.forEach(([from, to], index) => {
    const start = toWorldPoint(shape.points[from]);
    const end = toWorldPoint(shape.points[to]);
    linePositions.set([...start, ...end], index * 6);
  });
  const lineGeometry = new THREE.BufferGeometry();
  lineGeometry.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
  const lineMaterial = new THREE.LineBasicMaterial({
    color: shape.color,
    transparent: true,
    opacity: 0.78,
    depthTest: false,
    depthWrite: false,
  });
  lineMaterial.userData.baseOpacity = lineMaterial.opacity;
  group.add(new THREE.LineSegments(lineGeometry, lineMaterial));

  const pointPositions = new Float32Array((shape.points.length + 1) * 3);
  pointPositions.set([0, 0, 0], 0);
  shape.points.forEach((point, index) => {
    pointPositions.set(toWorldPoint(point), (index + 1) * 3);
  });
  const pointGeometry = new THREE.BufferGeometry();
  pointGeometry.setAttribute('position', new THREE.BufferAttribute(pointPositions, 3));
  const glowMaterial = new THREE.PointsMaterial({
    color: shape.color,
    map: glowTexture,
    size: 44,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
  });
  glowMaterial.userData.baseOpacity = glowMaterial.opacity;
  glowMaterial.userData.baseSize = glowMaterial.size;
  const glowPoints = new THREE.Points(pointGeometry, glowMaterial);
  group.add(glowPoints);

  const coreMaterial = new THREE.PointsMaterial({
    color: '#ffffff',
    map: glowTexture,
    size: 8,
    sizeAttenuation: false,
    transparent: true,
    opacity: 1,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
  });
  coreMaterial.userData.baseOpacity = coreMaterial.opacity;
  coreMaterial.userData.baseSize = coreMaterial.size;
  group.add(new THREE.Points(pointGeometry, coreMaterial));
  group.userData.glowPoints = glowPoints;
  group.userData.glowTexture = glowTexture;
  group.visible = false;
  return group;
};

const disposeLevelStarConstellation = (group: THREE.Group) => {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  group.traverse((object) => {
    if (object instanceof THREE.LineSegments || object instanceof THREE.Points) {
      geometries.add(object.geometry);
      const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
      objectMaterials.forEach((material) => {
        materials.add(material);
        if (material instanceof THREE.PointsMaterial && material.map) textures.add(material.map);
      });
    }
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
  textures.forEach((texture) => texture.dispose());
};

const createBodyTexture = (body: PlanetConfig) => {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  if (!context) return null;

  const { width, height } = canvas;
  const random = getRandom(body.id.split('').reduce((seed, character) => seed + character.charCodeAt(0), 0));
  const background = context.createLinearGradient(0, 0, 0, height);

  if (body.kind === 'earth') {
    background.addColorStop(0, '#125a82');
    background.addColorStop(0.5, '#087e9d');
    background.addColorStop(1, '#073d68');
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);
    const continents = [
      [[0.08, 0.24], [0.12, 0.17], [0.2, 0.18], [0.27, 0.24], [0.25, 0.31], [0.3, 0.37], [0.23, 0.43], [0.19, 0.38], [0.17, 0.31], [0.11, 0.3]],
      [[0.27, 0.48], [0.32, 0.49], [0.35, 0.56], [0.33, 0.65], [0.3, 0.74], [0.27, 0.68], [0.26, 0.57]],
      [[0.45, 0.21], [0.52, 0.19], [0.56, 0.24], [0.54, 0.31], [0.5, 0.34], [0.48, 0.29]],
      [[0.51, 0.32], [0.6, 0.28], [0.69, 0.3], [0.73, 0.37], [0.7, 0.44], [0.64, 0.46], [0.61, 0.54], [0.56, 0.51], [0.54, 0.43], [0.49, 0.39]],
      [[0.72, 0.59], [0.79, 0.58], [0.82, 0.63], [0.79, 0.69], [0.74, 0.68]],
      [[0.87, 0.3], [0.92, 0.33], [0.9, 0.39], [0.86, 0.37]],
    ];
    context.fillStyle = '#43865c';
    context.strokeStyle = '#80a66d';
    context.lineWidth = 3;
    continents.forEach((shape) => {
      context.beginPath();
      shape.forEach(([x, y], index) => {
        if (index === 0) context.moveTo(x * width, y * height);
        else context.lineTo(x * width, y * height);
      });
      context.closePath();
      context.fill();
      context.stroke();
    });
    context.fillStyle = 'rgba(230,246,247,0.24)';
    for (let index = 0; index < 48; index++) {
      const x = random() * width;
      const y = random() * height;
      context.beginPath();
      context.ellipse(x, y, 14 + random() * 36, 3 + random() * 8, random() * 0.35, 0, Math.PI * 2);
      context.fill();
    }
  } else if (body.kind === 'gas' || body.kind === 'ice') {
    background.addColorStop(0, body.color);
    background.addColorStop(0.5, body.kind === 'gas' ? '#e5c69b' : '#74bedb');
    background.addColorStop(1, body.color);
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);
    const bands = body.kind === 'gas'
      ? ['rgba(100,67,54,.36)', 'rgba(248,225,184,.65)', 'rgba(155,102,77,.4)', 'rgba(255,239,205,.7)', 'rgba(135,82,63,.32)']
      : ['rgba(30,74,151,.25)', 'rgba(220,250,255,.3)', 'rgba(35,102,166,.2)', 'rgba(230,255,255,.32)'];
    let y = 0;
    while (y < height) {
      const bandHeight = 12 + random() * 38;
      context.fillStyle = bands[Math.floor(random() * bands.length)];
      context.fillRect(0, y, width, bandHeight);
      y += bandHeight;
    }
    for (let index = 0; index < 90; index++) {
      context.beginPath();
      context.moveTo(0, random() * height);
      context.bezierCurveTo(width * 0.3, random() * height, width * 0.7, random() * height, width, random() * height);
      context.strokeStyle = `rgba(255,245,225,${0.025 + random() * 0.07})`;
      context.lineWidth = 1 + random() * 5;
      context.stroke();
    }
    if (body.id === 'jupiter') {
      context.beginPath();
      context.ellipse(width * 0.72, height * 0.64, 45, 22, -0.1, 0, Math.PI * 2);
      context.fillStyle = '#b85f48';
      context.fill();
      context.beginPath();
      context.ellipse(width * 0.72, height * 0.64, 29, 11, -0.1, 0, Math.PI * 2);
      context.fillStyle = 'rgba(244,178,134,0.58)';
      context.fill();
    }
  } else if (body.id === 'venus') {
    background.addColorStop(0, '#f2d4a0');
    background.addColorStop(0.5, '#d89a64');
    background.addColorStop(1, '#f5d6a5');
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);
    for (let index = 0; index < 130; index++) {
      const y = random() * height;
      context.beginPath();
      context.moveTo(0, y);
      context.bezierCurveTo(width * 0.28, y - 28 + random() * 56, width * 0.68, y - 24 + random() * 48, width, y);
      context.strokeStyle = `rgba(255,244,208,${0.04 + random() * 0.16})`;
      context.lineWidth = 2 + random() * 14;
      context.stroke();
    }
  } else if (body.kind === 'sun') {
    background.addColorStop(0, '#ffef9a');
    background.addColorStop(0.42, '#ffae36');
    background.addColorStop(1, '#df4d1f');
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);
    for (let index = 0; index < 160; index++) {
      context.beginPath();
      const y = random() * height;
      context.moveTo(0, y);
      context.bezierCurveTo(width * 0.3, y - 22 + random() * 44, width * 0.7, y - 18 + random() * 36, width, y);
      context.strokeStyle = `rgba(255,246,169,${0.04 + random() * 0.2})`;
      context.lineWidth = 1 + random() * 9;
      context.stroke();
    }
  } else {
    background.addColorStop(0, '#554d49');
    background.addColorStop(0.48, body.color);
    background.addColorStop(1, '#282b32');
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);
    for (let index = 0; index < 170; index++) {
      const x = random() * width;
      const y = random() * height;
      const craterRadius = 2 + random() * (body.id === 'mars' ? 17 : 12);
      context.beginPath();
      context.ellipse(x, y, craterRadius * 1.4, craterRadius, random() * 0.5, 0, Math.PI * 2);
      context.fillStyle = `rgba(24,22,22,${0.07 + random() * 0.23})`;
      context.fill();
      context.strokeStyle = 'rgba(255,219,182,0.15)';
      context.lineWidth = 2;
      context.stroke();
    }
    if (body.id === 'mars') {
      context.fillStyle = 'rgba(242,229,210,0.8)';
      context.fillRect(0, 0, width, 15);
      context.fillRect(0, height - 15, width, 15);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
};

const createStarGlowTexture = () => {
  const dimension = 32;
  const data = new Uint8Array(dimension * dimension * 4);
  for (let y = 0; y < dimension; y++) {
    for (let x = 0; x < dimension; x++) {
      const dx = (x + 0.5 - dimension / 2) / (dimension / 2);
      const dy = (y + 0.5 - dimension / 2) / (dimension / 2);
      const alpha = Math.round(Math.max(0, 1 - Math.hypot(dx, dy)) ** 2 * 255);
      const offset = (y * dimension + x) * 4;
      data[offset] = 255;
      data[offset + 1] = 255;
      data[offset + 2] = 255;
      data[offset + 3] = alpha;
    }
  }
  const texture = new THREE.DataTexture(data, dimension, dimension, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
};

const nebulaVertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
  }
`;

const nebulaFragmentShader = `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uStarScale;
  uniform float uGalaxyReveal;
  uniform float uGalaxyProgress;
  uniform float uAspect;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  float fbm(vec2 p) {
    float value = 0.0;
    float amplitude = 0.5;
    for (int octave = 0; octave < 3; octave++) {
      value += noise(p) * amplitude;
      p = p * 2.03 + vec2(13.7, 7.1);
      amplitude *= 0.5;
    }
    return value;
  }

  float starLayer(vec2 uv, vec2 scale, float seed) {
    vec2 grid = uv * scale;
    vec2 cell = floor(grid);
    vec2 local = fract(grid);
    float randomValue = hash(cell + seed);
    vec2 offset = vec2(
      hash(cell + vec2(2.7, seed)),
      hash(cell + vec2(seed, 8.3))
    );
    vec2 delta = local - offset;
    float distanceToStar = length(delta);
    float threshold = smoothstep(0.985, 1.0, randomValue);
    float star = threshold * smoothstep(0.055, 0.012, distanceToStar / uStarScale);
    float sparkle = 0.72 + 0.28 * sin(uTime * (0.7 + randomValue) + randomValue * 31.0);
    return star * sparkle;
  }

  void main() {
    vec2 p = vUv * vec2(4.0, 2.5);
    p += vec2(uTime * 0.008, -uTime * 0.004);
    float cloud = fbm(p);
    float veil = fbm(p * 1.8 + vec2(4.2, 1.7));
    vec3 color = vec3(0.004, 0.012, 0.055);
    color = mix(color, vec3(0.12, 0.11, 0.43), smoothstep(0.34, 0.78, cloud) * 0.82);
    color = mix(color, vec3(0.015, 0.39, 0.48), smoothstep(0.5, 0.88, veil) * 0.62);
    color = mix(color, vec3(0.39, 0.36, 0.78), smoothstep(0.65, 0.94, cloud) * 0.3);

    float stars = starLayer(vUv, vec2(180.0, 100.0), 17.4);
    stars += starLayer(vUv, vec2(280.0, 155.0), 43.1) * 0.72;
    vec3 starColor = mix(vec3(0.62, 0.78, 1.0), vec3(1.0, 0.86, 0.58), hash(floor(vUv * 180.0)));
    color += starColor * stars * 0.86;

    vec2 galaxyPosition = (vUv - 0.5) * vec2(uAspect, 1.0);
    float galaxyExtent = mix(0.1, 0.46, uGalaxyProgress);
    float galaxyRadius = length(galaxyPosition) / galaxyExtent;
    float galaxyDisk = 1.0 - smoothstep(0.68, 1.08, galaxyRadius);
    float galaxyAngle = atan(galaxyPosition.y, galaxyPosition.x);
    float galaxyArms = pow(max(0.0, 0.5 + 0.5 * cos(galaxyAngle * 3.0 - galaxyRadius * 6.5)), 5.0);
    float galaxyCore = exp(-galaxyRadius * galaxyRadius * 5.0);
    float galaxyDust = mix(cloud, veil, 0.5);
    float galaxyMottling = 0.58 + smoothstep(0.25, 0.82, galaxyDust) * 0.42;
    float galaxyGlow = galaxyDisk * (0.08 + galaxyArms * 0.3 + galaxyCore * 0.48) * galaxyMottling;
    vec3 galaxyColor = mix(vec3(0.16, 0.22, 0.78), vec3(0.08, 0.72, 0.76), galaxyDust);
    color += galaxyColor * galaxyGlow * uGalaxyReveal * uGalaxyProgress * (0.14 + uGalaxyProgress * 0.5);

    float vignette = 1.0 - smoothstep(0.15, 0.9, distance(vUv, vec2(0.5)));
    color = color * (0.52 + vignette * 0.48);
    gl_FragColor = vec4(color, 1.0);
  }
`;

export function CosmicJourney({ unlockedStars, unlockedLevelStars, starProgressKey, catLevel, levelProgress, language, pomodoroRunning, pomodoroHasStarted, pomodoroSecondsLeft, pomodoroMode, onTogglePomodoro, onResetPomodoro, onSwitchPomodoroMode, onClose }: CosmicJourneyProps) {
  const isVietnamese = language === 'vi';
  const labels = isVietnamese
    ? {
        title: 'Vũ trụ Task2Goal',
        level: 'Cấp mèo',
        stars: 'Bộ sưu tập sao',
        levelStars: 'Sao cấp độ',
        earnedLevelStars: 'sao cấp độ đã nhận',
        noLevelStars: 'Lên cấp để nhận sao chòm sao',
        viewConstellation: 'Xem chòm sao',
        openTaskStarCollection: 'Mở bộ sưu tập sao task',
        loadMoreTaskStars: 'Xem thêm 50 sao',
        taskStarsEarned: 'sao task đã nhận',
        auto: 'Tự lái',
        manual: 'Điều khiển',
        empty: 'Hoàn thành task để mở khóa sao',
        catalog: 'Danh mục',
        unlocked: 'Đã mở khóa',
        locked: 'Chưa mở khóa',
        close: 'Trở về lịch',
        moveForward: 'Bay tới',
        moveBack: 'Bay lùi',
        moveLeft: 'Sang trái',
        moveRight: 'Sang phải',
        moveUp: 'Lên cao',
        moveDown: 'Xuống thấp',
        zoomIn: 'Phóng to',
        zoomOut: 'Thu nhỏ',
        ambientSound: 'Âm thanh vũ trụ',
        pomodoro: 'Pomodoro',
        reset: 'Đặt lại',
        work: 'Tập trung',
        short: 'Nghỉ ngắn',
        long: 'Nghỉ dài',
        start: 'Bắt đầu',
        pause: 'Tạm dừng',
        resume: 'Tiếp tục',
        loading: 'Đang khởi tạo vũ trụ',
        sceneError: 'Không thể khởi tạo chế độ 3D trên thiết bị này.',
        reverseOrbit: 'Đảo chiều quay',
        nextTrack: 'Nhạc vũ trụ tiếp theo',
      }
    : {
        title: 'Task2Goal Universe',
        level: 'Cat level',
        stars: 'Star collection',
        levelStars: 'Level stars',
        earnedLevelStars: 'level stars earned',
        noLevelStars: 'Level up to earn constellation stars',
        viewConstellation: 'View constellation',
        openTaskStarCollection: 'Open task star collection',
        loadMoreTaskStars: 'Show 50 more stars',
        taskStarsEarned: 'task stars earned',
        auto: 'Auto-pilot',
        manual: 'Manual',
        empty: 'Complete tasks to unlock stars',
        catalog: 'Catalog',
        unlocked: 'Unlocked',
        locked: 'Locked',
        close: 'Return to schedule',
        moveForward: 'Fly forward',
        moveBack: 'Fly back',
        moveLeft: 'Move left',
        moveRight: 'Move right',
        moveUp: 'Move up',
        moveDown: 'Move down',
        zoomIn: 'Zoom in',
        zoomOut: 'Zoom out',
        ambientSound: 'Ambient space sound',
        pomodoro: 'Pomodoro',
        reset: 'Reset',
        work: 'Focus',
        short: 'Short break',
        long: 'Long break',
        start: 'Start',
        pause: 'Pause',
        resume: 'Resume',
        loading: 'Preparing the universe',
        sceneError: '3D mode could not start on this device.',
        reverseOrbit: 'Reverse orbit',
        nextTrack: 'Next cosmic track',
      };

  const viewportRef = React.useRef<HTMLDivElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const taskStarPointsRef = React.useRef<THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial> | null>(null);
  const taskStarInstanceChunksRef = React.useRef(new Map<string, THREE.InstancedMesh>());
  const taskStarSphereGeometryRef = React.useRef<THREE.SphereGeometry | null>(null);
  const taskStarSphereMaterialRef = React.useRef<THREE.MeshStandardMaterial | null>(null);
  const newStarGlowRef = React.useRef<THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial> | null>(null);
  const newStarGlowStartedAtRef = React.useRef<number | null>(null);
  const cameraRef = React.useRef<THREE.PerspectiveCamera | null>(null);
  const levelStarPointsRef = React.useRef<THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial> | null>(null);
  const starSceneRef = React.useRef<THREE.Scene | null>(null);
  const levelStarConstellationRef = React.useRef<THREE.Group | null>(null);
  const constellationRevealStartedAtRef = React.useRef(0);
  const unlockedLevelStarsRef = React.useRef(unlockedLevelStars);
  const planetLabelRefs = React.useRef(new Map<string, HTMLDivElement>());
  const sunLabelRef = React.useRef<HTMLDivElement>(null);
  const audioContextRef = React.useRef<AudioContext | null>(null);
  const ambientGainRef = React.useRef<GainNode | null>(null);
  const ambientSourcesRef = React.useRef<AudioScheduledSourceNode[]>([]);
  const audioSuspendTimeoutRef = React.useRef<number | null>(null);
  const cosmicMusicRef = React.useRef<HTMLAudioElement | null>(null);
  const cosmicTrackIndexRef = React.useRef(0);
  const unlockedStarsRef = React.useRef(unlockedStars);
  const pointerRef = React.useRef({ x: 0, y: 0, down: false, lastX: 0, lastY: 0, moved: false });
  const hoveredRef = React.useRef<HoveredStar | null>(null);
  const hoveredLevelStarRef = React.useRef<number | null>(null);
  const keysRef = React.useRef(new Set<string>());
  const autoPilotRef = React.useRef(true);
  const autoPilotRecenterRef = React.useRef(true);
  const orbitDirectionRef = React.useRef(1);
  const constellationRevealActiveRef = React.useRef(false);
  const constellationRevealStartTimerRef = React.useRef<number | null>(null);
  const constellationRevealResumeTimerRef = React.useRef<number | null>(null);
  const [autoPilot, setAutoPilot] = React.useState(true);
  const [orbitReversed, setOrbitReversed] = React.useState(false);
  const [selectedStar, setSelectedStar] = React.useState<HoveredStar | null>(null);
  const [selectedLevelStar, setSelectedLevelStar] = React.useState<LevelStar | null>(null);
  const [newlyUnlockedStarId, setNewlyUnlockedStarId] = React.useState<number | null>(null);
  const [isTaskStarCollectionOpen, setIsTaskStarCollectionOpen] = React.useState(false);
  const [visibleTaskStarCount, setVisibleTaskStarCount] = React.useState(50);
  const [hoveredStar, setHoveredStar] = React.useState<HoveredStar | null>(null);
  const [sceneReady, setSceneReady] = React.useState(false);
  const [sceneError, setSceneError] = React.useState(false);
  const [ambientEnabled, setAmbientEnabled] = React.useState(true);
  const [ambientAudioError, setAmbientAudioError] = React.useState(false);
  const [pomodoroPanelOpen, setPomodoroPanelOpen] = React.useState(false);
  const ambientEnabledRef = React.useRef(true);

  React.useEffect(() => {
    const lastSeenStarsKey = `scheduly_cosmic_stars_seen_${starProgressKey}_v1`;
    let previousStarCount = 0;
    try {
      const savedStarCount = Number(window.localStorage.getItem(lastSeenStarsKey));
      if (Number.isInteger(savedStarCount) && savedStarCount >= 0) {
        previousStarCount = savedStarCount;
      }
    } catch (error) {
      console.error('Unable to read the last-seen cosmic star count:', error);
    }

    if (unlockedStars > previousStarCount) {
      setNewlyUnlockedStarId(Math.min(MAX_COSMIC_STARS, Math.floor(unlockedStars)));
    }

    try {
      window.localStorage.setItem(lastSeenStarsKey, String(unlockedStars));
    } catch (error) {
      console.error('Unable to save the last-seen cosmic star count:', error);
    }
  }, [starProgressKey, unlockedStars]);

  const showLevelStar = React.useCallback((star: LevelStar) => {
    if (constellationRevealStartTimerRef.current !== null) {
      window.clearTimeout(constellationRevealStartTimerRef.current);
    }
    if (constellationRevealResumeTimerRef.current !== null) {
      window.clearTimeout(constellationRevealResumeTimerRef.current);
    }
    constellationRevealActiveRef.current = true;
    constellationRevealStartedAtRef.current = performance.now();
    keysRef.current.clear();
    setSelectedLevelStar(star);
    void playStarSparkleSound();
    constellationRevealStartTimerRef.current = window.setTimeout(() => {
      constellationRevealStartTimerRef.current = null;
      setSelectedLevelStar(null);
    }, 4000);
    constellationRevealResumeTimerRef.current = window.setTimeout(() => {
      constellationRevealResumeTimerRef.current = null;
      constellationRevealActiveRef.current = false;
      if (levelStarConstellationRef.current) {
        levelStarConstellationRef.current.visible = false;
      }
    }, 5000);
  }, []);

  React.useEffect(() => () => {
    if (constellationRevealStartTimerRef.current !== null) {
      window.clearTimeout(constellationRevealStartTimerRef.current);
    }
    if (constellationRevealResumeTimerRef.current !== null) {
      window.clearTimeout(constellationRevealResumeTimerRef.current);
    }
    constellationRevealActiveRef.current = false;
  }, []);

  React.useEffect(() => {
    if (!selectedLevelStar || !sceneReady) return;
    const scene = starSceneRef.current;
    const camera = cameraRef.current;
    if (!scene || !camera) return;

    const previousConstellation = levelStarConstellationRef.current;
    if (previousConstellation) {
      scene.remove(previousConstellation);
      disposeLevelStarConstellation(previousConstellation);
    }

    const constellation = createLevelStarConstellation(selectedLevelStar);
    constellation.position.set(...getLevelStarPosition(selectedLevelStar.level));
    constellation.quaternion.copy(camera.quaternion);
    constellation.visible = true;
    scene.add(constellation);
    levelStarConstellationRef.current = constellation;
  }, [sceneReady, selectedLevelStar]);

  React.useEffect(() => {
    ambientEnabledRef.current = ambientEnabled;
    const audioContext = audioContextRef.current;
    const masterGain = ambientGainRef.current;
    if (!audioContext || !masterGain) return;
    masterGain.gain.cancelScheduledValues(audioContext.currentTime);
    masterGain.gain.setTargetAtTime(ambientEnabled ? 0.1 : 0, audioContext.currentTime, 0.55);
  }, [ambientEnabled]);

  const startAmbientAudio = React.useCallback(async () => {
    if (!cosmicMusicRef.current) {
      const cosmicMusic = new Audio(COSMIC_MUSIC_TRACKS[cosmicTrackIndexRef.current]);
      cosmicMusic.loop = false;
      cosmicMusic.preload = 'auto';
      cosmicMusic.volume = 0.24;
      cosmicMusic.addEventListener('ended', () => {
        if (!ambientEnabledRef.current) return;
        cosmicTrackIndexRef.current = (cosmicTrackIndexRef.current + 1) % COSMIC_MUSIC_TRACKS.length;
        cosmicMusic.src = COSMIC_MUSIC_TRACKS[cosmicTrackIndexRef.current];
        cosmicMusic.load();
        void cosmicMusic.play().catch(() => {
          setAmbientEnabled(false);
          setAmbientAudioError(true);
        });
      });
      cosmicMusicRef.current = cosmicMusic;
    }

    let audioContext = audioContextRef.current;
    if (!audioContext) {
      const AudioContextConstructor = window.AudioContext
        ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextConstructor) {
        setAmbientEnabled(false);
        setAmbientAudioError(true);
        return;
      }

      try {
        audioContext = new AudioContextConstructor();
      } catch {
        setAmbientEnabled(false);
        setAmbientAudioError(true);
        return;
      }
      audioContextRef.current = audioContext;
      const masterGain = audioContext.createGain();
      masterGain.gain.value = 0;
      masterGain.connect(audioContext.destination);
      ambientGainRef.current = masterGain;

      const createDrone = (frequency: number, volume: number, pan: number, type: OscillatorType) => {
        const oscillator = audioContext!.createOscillator();
        const gain = audioContext!.createGain();
        oscillator.type = type;
        oscillator.frequency.value = frequency;
        gain.gain.value = volume;
        oscillator.connect(gain);
        if (typeof audioContext!.createStereoPanner === 'function') {
          const panner = audioContext!.createStereoPanner();
          panner.pan.value = pan;
          gain.connect(panner);
          panner.connect(masterGain);
        } else {
          gain.connect(masterGain);
        }
        oscillator.start();
        ambientSourcesRef.current.push(oscillator);
      };

      createDrone(55, 0.16, -0.3, 'sine');
      createDrone(82.41, 0.055, 0.3, 'triangle');
      createDrone(110, 0.025, 0, 'sine');

      const noiseBuffer = audioContext.createBuffer(1, audioContext.sampleRate * 2, audioContext.sampleRate);
      const noiseData = noiseBuffer.getChannelData(0);
      let brownNoise = 0;
      for (let index = 0; index < noiseData.length; index++) {
        brownNoise = (brownNoise + (Math.random() * 2 - 1) * 0.018) / 1.018;
        noiseData[index] = brownNoise * 3.5;
      }
      const noiseSource = audioContext.createBufferSource();
      const noiseFilter = audioContext.createBiquadFilter();
      const noiseGain = audioContext.createGain();
      const filterLfo = audioContext.createOscillator();
      const filterLfoGain = audioContext.createGain();
      noiseSource.buffer = noiseBuffer;
      noiseSource.loop = true;
      noiseFilter.type = 'lowpass';
      noiseFilter.frequency.value = 460;
      noiseFilter.Q.value = 0.45;
      noiseGain.gain.value = 0.16;
      filterLfo.frequency.value = 0.055;
      filterLfoGain.gain.value = 115;
      filterLfo.connect(filterLfoGain);
      filterLfoGain.connect(noiseFilter.frequency);
      noiseSource.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(masterGain);
      noiseSource.start();
      filterLfo.start();
      ambientSourcesRef.current.push(noiseSource, filterLfo);
    }

    if (audioSuspendTimeoutRef.current !== null) {
      window.clearTimeout(audioSuspendTimeoutRef.current);
      audioSuspendTimeoutRef.current = null;
    }
    try {
      await audioContext.resume();
      if (audioContext.state !== 'running') {
        setAmbientEnabled(false);
        setAmbientAudioError(true);
        return;
      }
      const masterGain = ambientGainRef.current;
      if (masterGain) {
        masterGain.gain.cancelScheduledValues(audioContext.currentTime);
        masterGain.gain.setTargetAtTime(0.1, audioContext.currentTime, 0.7);
      }
      const cosmicMusic = cosmicMusicRef.current;
      if (cosmicMusic) {
        try {
          await cosmicMusic.play();
          setAmbientAudioError(false);
        } catch {
          setAmbientEnabled(false);
          setAmbientAudioError(true);
        }
      }
    } catch {
      setAmbientEnabled(false);
      setAmbientAudioError(true);
    }
  }, []);

  React.useEffect(() => {
    if (ambientEnabled) {
      void startAmbientAudio().catch(() => setAmbientEnabled(false));
      return;
    }
    const audioContext = audioContextRef.current;
    const masterGain = ambientGainRef.current;
    cosmicMusicRef.current?.pause();
    if (!audioContext || !masterGain) return;
    masterGain.gain.setTargetAtTime(0, audioContext.currentTime, 0.35);
    audioSuspendTimeoutRef.current = window.setTimeout(() => {
      void audioContext.suspend();
      audioSuspendTimeoutRef.current = null;
    }, 1800);
  }, [ambientEnabled, startAmbientAudio]);

  React.useEffect(() => () => {
    if (audioSuspendTimeoutRef.current !== null) window.clearTimeout(audioSuspendTimeoutRef.current);
    if (cosmicMusicRef.current) {
      cosmicMusicRef.current.pause();
      cosmicMusicRef.current.currentTime = 0;
      cosmicMusicRef.current = null;
    }
    ambientSourcesRef.current.forEach((source) => {
      try { source.stop(); } catch { /* Source may already have stopped. */ }
    });
    void audioContextRef.current?.close();
    audioContextRef.current = null;
    ambientSourcesRef.current = [];
  }, []);

  React.useEffect(() => {
    unlockedStarsRef.current = unlockedStars;
    const points = taskStarPointsRef.current;
    const starScene = starSceneRef.current;
    const sphereGeometry = taskStarSphereGeometryRef.current;
    const sphereMaterial = taskStarSphereMaterialRef.current;
    if (!points || !starScene || !sphereGeometry || !sphereMaterial) return;

    const count = Math.min(MAX_COSMIC_STARS, Math.max(0, Math.floor(unlockedStars)));
    const geometry = points.geometry;
    const previousCount = geometry.drawRange.count;
    const positionAttribute = geometry.getAttribute('position') as THREE.BufferAttribute;
    const colorAttribute = geometry.getAttribute('color') as THREE.BufferAttribute;

    if (count > positionAttribute.count) {
      const capacity = Math.max(1, 2 ** Math.ceil(Math.log2(count)));
      const positions = new Float32Array(capacity * 3);
      const colors = new Uint8Array(capacity * 3);
      positions.set((positionAttribute.array as Float32Array).subarray(0, Math.min(previousCount, count) * 3));
      colors.set((colorAttribute.array as Uint8Array).subarray(0, Math.min(previousCount, count) * 3));
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('color', new THREE.Uint8BufferAttribute(colors, 3, true));
    }

    const positions = geometry.getAttribute('position') as THREE.BufferAttribute;
    const colors = geometry.getAttribute('color') as THREE.BufferAttribute;
    const positionArray = positions.array as Float32Array;
    const colorArray = colors.array as Uint8Array;
    const updatedChunks = new Set<THREE.InstancedMesh>();
    const transform = new THREE.Object3D();
    for (let index = Math.min(previousCount, count); index < count; index++) {
      const starId = index + 1;
      const zeroBasedId = index;
      const arm = zeroBasedId % 3;
      const armStarIndex = Math.floor(zeroBasedId / 3);
      const chunkIndex = Math.floor(armStarIndex / TASK_STAR_INSTANCE_CHUNK_SIZE);
      const instanceIndex = armStarIndex % TASK_STAR_INSTANCE_CHUNK_SIZE;
      const chunkKey = `${arm}:${chunkIndex}`;
      let chunk = taskStarInstanceChunksRef.current.get(chunkKey);
      if (!chunk) {
        chunk = createTaskStarInstanceChunk(sphereGeometry, sphereMaterial, arm, chunkIndex);
        taskStarInstanceChunksRef.current.set(chunkKey, chunk);
        starScene.add(chunk);
      }

      const [x, y, z] = setTaskStarInstance(chunk, instanceIndex, starId, transform);
      positionArray.set([x, y, z], index * 3);
      const color = getTaskStarInstanceColor(starId);
      colorArray[index * 3] = Math.round(color.r * 255);
      colorArray[index * 3 + 1] = Math.round(color.g * 255);
      colorArray[index * 3 + 2] = Math.round(color.b * 255);
      chunk.count = Math.max(chunk.count, instanceIndex + 1);
      updatedChunks.add(chunk);
    }
    geometry.setDrawRange(0, count);
    if (count !== previousCount) {
      positions.needsUpdate = true;
      colors.needsUpdate = true;
      taskStarInstanceChunksRef.current.forEach((chunk) => {
        const arm = Number(chunk.userData.taskStarArm);
        const chunkIndex = Number(chunk.userData.taskStarChunkIndex);
        const starsInArm = count > arm ? Math.floor((count - 1 - arm) / 3) + 1 : 0;
        const chunkStart = chunkIndex * TASK_STAR_INSTANCE_CHUNK_SIZE;
        const chunkCount = THREE.MathUtils.clamp(
          starsInArm - chunkStart,
          0,
          TASK_STAR_INSTANCE_CHUNK_SIZE,
        );
        if (chunk.count !== chunkCount) {
          chunk.count = chunkCount;
          updatedChunks.add(chunk);
        }
      });
      updatedChunks.forEach((chunk) => {
        chunk.instanceMatrix.needsUpdate = true;
        if (chunk.instanceColor) chunk.instanceColor.needsUpdate = true;
        chunk.computeBoundingSphere();
      });
    }
  }, [sceneReady, unlockedStars]);

  React.useEffect(() => {
    unlockedLevelStarsRef.current = unlockedLevelStars;
    const points = levelStarPointsRef.current;
    if (!points) return;

    const colors = points.geometry.getAttribute('color') as THREE.BufferAttribute;
    const colorArray = colors.array as Float32Array;
    for (let level = 1; level <= 100; level++) {
      const color = level <= unlockedLevelStars
        ? new THREE.Color(LEVEL_STAR_COLORS[getLevelStar(level).themeId])
        : new THREE.Color('#000000');
      color.toArray(colorArray, (level - 1) * 3);
    }
    points.geometry.setDrawRange(0, Math.min(100, Math.max(0, Math.floor(unlockedLevelStars))));
    colors.needsUpdate = true;
  }, [sceneReady, unlockedLevelStars]);

  React.useEffect(() => {
    const points = newStarGlowRef.current;
    if (!points || newlyUnlockedStarId === null) return;
    const [x, y, z] = getTaskStarPosition(newlyUnlockedStarId);
    const position = points.geometry.getAttribute('position') as THREE.BufferAttribute;
    position.setXYZ(0, x, y, z);
    position.needsUpdate = true;
    points.visible = true;
    newStarGlowStartedAtRef.current = performance.now();
  }, [newlyUnlockedStarId, sceneReady]);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    const viewport = viewportRef.current;
    if (!canvas || !viewport) return;

    let renderer: THREE.WebGLRenderer;
    let animationFrame = 0;
    let previousFrameTime = 0;
    let lastRenderTime = 0;
    let elapsed = 0;
    let dragStartX = 0;
    let dragStartY = 0;
    let autoPilotInitialized = false;
    let autoPilotAngle = 0.35;
    let pointerRaycastFrame = 0;
    let lastPointerRaycastTime = 0;
    let latestPointerEvent: PointerEvent | null = null;
    let activeShootingStar: ShootingStarEffect | null = null;
    let nextShootingStarAt = performance.now() + 8_000 + Math.random() * 10_000;
    const shootingStarPool: ShootingStarEffect[] = [];
    const starScene = new THREE.Scene();
    starSceneRef.current = starScene;
    const starCamera = new THREE.PerspectiveCamera(68, 1, 0.1, 5000);
    starCamera.position.set(0, 0, 1050);
    starCamera.lookAt(0, 0, 0);
    cameraRef.current = starCamera;
    const orbitalBodies: Array<{ id: string; pivot: THREE.Group; planet: THREE.Mesh; speed: number; spin: number; phase: number }> = [];
    const solarGeometries: THREE.BufferGeometry[] = [];
    const solarMaterials: THREE.Material[] = [];
    const solarTextures: THREE.Texture[] = [];
    const planetMeshes = new Map<string, THREE.Mesh>();

    const backgroundScene = new THREE.Scene();
    const backgroundCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const backgroundMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uStarScale: { value: 1 },
        uGalaxyReveal: { value: 0 },
        uGalaxyProgress: { value: 0 },
        uAspect: { value: 1 },
      },
      vertexShader: nebulaVertexShader,
      fragmentShader: nebulaFragmentShader,
      depthWrite: false,
      depthTest: false,
    });
    const backgroundQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), backgroundMaterial);
    backgroundScene.add(backgroundQuad);

    try {
      const compact = window.matchMedia('(max-width: 700px)').matches;
      const deviceMemory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
      const lowEnd = compact || navigator.hardwareConcurrency <= 4 || deviceMemory <= 4;
      const renderInterval = compact ? 1000 / 30 : lowEnd ? 1000 / 40 : 0;
      const pointerRaycastInterval = compact ? 180 : 90;
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: false,
        alpha: false,
        powerPreference: 'low-power',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, compact ? 0.9 : lowEnd ? 1 : 1.25));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.autoClear = false;

      const solarSystem = new THREE.Group();
      const taskStarKeyLight = new THREE.DirectionalLight('#e9f4ff', 0.52);
      taskStarKeyLight.position.set(-900, 1_300, 1_000);
      starScene.add(taskStarKeyLight);
      const sunGeometry = new THREE.SphereGeometry(SUN_BODY.size, 32, 24);
      const sunTexture = createBodyTexture(SUN_BODY);
      if (sunTexture) solarTextures.push(sunTexture);
      const sunMaterial = new THREE.MeshBasicMaterial({ map: sunTexture ?? undefined, color: '#fff3ce' });
      const sun = new THREE.Mesh(sunGeometry, sunMaterial);
      const glowGeometry = new THREE.SphereGeometry(62, 20, 14);
      const glowMaterial = new THREE.MeshBasicMaterial({
        color: '#ffac50',
        transparent: true,
        opacity: 0.13,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      solarGeometries.push(sunGeometry, glowGeometry);
      solarMaterials.push(sunMaterial, glowMaterial);
      solarSystem.add(new THREE.Mesh(glowGeometry, glowMaterial), sun, new THREE.PointLight('#ffd18a', 1800, 1400, 1.7));

      SOLAR_BODIES.forEach((config) => {
        const orbitalPlane = new THREE.Group();
        orbitalPlane.rotation.set(config.tilt, config.tilt * 0.6, 0);
        const trackGeometry = new THREE.RingGeometry(config.radius - 0.65, config.radius + 0.65, 96);
        const trackMaterial = new THREE.MeshBasicMaterial({
          color: config.color,
          transparent: true,
          opacity: 0.2,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const track = new THREE.Mesh(trackGeometry, trackMaterial);
        orbitalPlane.add(track);

        const pivot = new THREE.Group();
        pivot.rotation.z = config.phase;
        const planetGeometry = new THREE.SphereGeometry(config.size, 18, 12);
        const planetTexture = createBodyTexture(config);
        if (planetTexture) solarTextures.push(planetTexture);
        const planetMaterial = new THREE.MeshStandardMaterial({
          map: planetTexture ?? undefined,
          roughness: config.kind === 'gas' ? 0.82 : 0.68,
          metalness: 0.02,
          emissive: config.color,
          emissiveIntensity: 0.045,
        });
        const planet = new THREE.Mesh(planetGeometry, planetMaterial);
        planet.position.x = config.radius;
        pivot.add(planet);
        planetMeshes.set(config.id, planet);
        solarGeometries.push(trackGeometry, planetGeometry);
        solarMaterials.push(trackMaterial, planetMaterial);

        if (config.ring) {
          const planetRingGeometry = new THREE.RingGeometry(config.size * 1.35, config.size * 1.9, 48);
          const planetRingMaterial = new THREE.MeshBasicMaterial({
            color: '#f1d7ad',
            transparent: true,
            opacity: 0.72,
            side: THREE.DoubleSide,
            depthWrite: false,
          });
          const planetRing = new THREE.Mesh(planetRingGeometry, planetRingMaterial);
          planetRing.position.x = config.radius;
          planetRing.rotation.x = 0.12;
          pivot.add(planetRing);
          solarGeometries.push(planetRingGeometry);
          solarMaterials.push(planetRingMaterial);
        }

        orbitalPlane.add(pivot);
        solarSystem.add(orbitalPlane);
        orbitalBodies.push({ id: config.id, pivot, planet, speed: config.speed, spin: config.spin, phase: config.phase });
      });

      starScene.add(solarSystem);
      const starGlowTexture = createStarGlowTexture();
      solarTextures.push(starGlowTexture);

      const levelStarPositions = new Float32Array(100 * 3);
      const levelStarColors = new Float32Array(100 * 3);
      for (let index = 0; index < 100; index++) {
        const [x, y, z] = getLevelStarPosition(index + 1);
        levelStarPositions.set([x, y, z], index * 3);
        const level = index + 1;
        const color = level <= unlockedLevelStarsRef.current
          ? new THREE.Color(LEVEL_STAR_COLORS[getLevelStar(level).themeId])
          : new THREE.Color('#000000');
        color.toArray(levelStarColors, index * 3);
      }

      const levelStarGeometry = new THREE.BufferGeometry();
      levelStarGeometry.setAttribute('position', new THREE.BufferAttribute(levelStarPositions, 3));
      levelStarGeometry.setAttribute('color', new THREE.BufferAttribute(levelStarColors, 3));
      levelStarGeometry.setDrawRange(0, Math.min(100, Math.max(0, Math.floor(unlockedLevelStarsRef.current))));
      const levelStarMaterial = new THREE.PointsMaterial({
        map: starGlowTexture,
        size: 12,
        sizeAttenuation: true,
        vertexColors: true,
        transparent: true,
        opacity: 1,
        alphaTest: 0.035,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const levelStarPoints = new THREE.Points(levelStarGeometry, levelStarMaterial);
      levelStarPoints.userData.isLevelStar = true;
      starScene.add(levelStarPoints);
      levelStarPointsRef.current = levelStarPoints;
      solarGeometries.push(levelStarGeometry);
      solarMaterials.push(levelStarMaterial);

      const taskStarCount = Math.min(MAX_COSMIC_STARS, Math.max(0, Math.floor(unlockedStarsRef.current)));
      const taskStarPositions = new Float32Array(taskStarCount * 3);
      const taskStarColors = new Uint8Array(taskStarCount * 3);
      const taskStarSphereGeometry = new THREE.SphereGeometry(1, 8, 6);
      const taskStarSphereMaterial = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        emissive: '#ffffff',
        emissiveIntensity: 0.3,
        roughness: 0.3,
        metalness: 0.01,
      });
      const taskStarPulseTimeUniform = { value: 0 };
      taskStarSphereMaterial.onBeforeCompile = (shader) => {
        shader.uniforms.uStarTime = taskStarPulseTimeUniform;
        shader.vertexShader = shader.vertexShader.replace(
          '#include <common>',
          `#include <common>
uniform float uStarTime;
#ifdef USE_INSTANCING_COLOR
varying vec3 vTaskStarColor;
#endif`,
        );
        shader.vertexShader = shader.vertexShader.replace(
          '#include <color_vertex>',
          `#include <color_vertex>
#ifdef USE_INSTANCING_COLOR
  float starPulsePhase = dot(instanceMatrix[3].xyz, vec3(0.013, 0.017, 0.021));
  float starPulse = 0.97 + 0.03 * sin(uStarTime * 1.65 + starPulsePhase);
  vColor.rgb *= starPulse;
  vTaskStarColor = instanceColor.rgb * starPulse;
#endif`,
        );
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <common>',
          `#include <common>
#ifdef USE_INSTANCING_COLOR
varying vec3 vTaskStarColor;
#endif`,
        );
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
#ifdef USE_INSTANCING_COLOR
  totalEmissiveRadiance *= vTaskStarColor;
#endif`,
        );
      };
      taskStarSphereMaterial.customProgramCacheKey = () => 'task-star-soft-pulse-v1';
      const taskStarInstanceChunks = new Map<string, THREE.InstancedMesh>();
      const taskStarTransform = new THREE.Object3D();
      for (let index = 0; index < taskStarCount; index++) {
        const zeroBasedId = index;
        const arm = zeroBasedId % 3;
        const armStarIndex = Math.floor(zeroBasedId / 3);
        const chunkIndex = Math.floor(armStarIndex / TASK_STAR_INSTANCE_CHUNK_SIZE);
        const instanceIndex = armStarIndex % TASK_STAR_INSTANCE_CHUNK_SIZE;
        const chunkKey = `${arm}:${chunkIndex}`;
        let chunk = taskStarInstanceChunks.get(chunkKey);
        if (!chunk) {
          chunk = createTaskStarInstanceChunk(taskStarSphereGeometry, taskStarSphereMaterial, arm, chunkIndex);
          taskStarInstanceChunks.set(chunkKey, chunk);
          starScene.add(chunk);
        }
        const [x, y, z] = setTaskStarInstance(chunk, instanceIndex, index + 1, taskStarTransform);
        taskStarPositions.set([x, y, z], index * 3);
        const color = getTaskStarInstanceColor(index + 1);
        taskStarColors[index * 3] = Math.round(color.r * 255);
        taskStarColors[index * 3 + 1] = Math.round(color.g * 255);
        taskStarColors[index * 3 + 2] = Math.round(color.b * 255);
        chunk.count = instanceIndex + 1;
      }
      const taskStarGeometry = new THREE.BufferGeometry();
      taskStarGeometry.setAttribute('position', new THREE.BufferAttribute(taskStarPositions, 3));
      taskStarGeometry.setAttribute('color', new THREE.Uint8BufferAttribute(taskStarColors, 3, true));
      taskStarGeometry.setDrawRange(0, taskStarCount);
      taskStarGeometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2_200);
      const taskStarHaloMaterial = new THREE.PointsMaterial({
        map: starGlowTexture,
        color: '#ffffff',
        size: 14,
        sizeAttenuation: false,
        vertexColors: true,
        transparent: true,
        opacity: 0.08,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const taskStarPoints = new THREE.Points(taskStarGeometry, taskStarHaloMaterial);
      taskStarPointsRef.current = taskStarPoints;
      starScene.add(taskStarPoints);
      taskStarInstanceChunks.forEach((chunk) => {
        chunk.instanceMatrix.needsUpdate = true;
        if (chunk.instanceColor) chunk.instanceColor.needsUpdate = true;
        chunk.computeBoundingSphere();
      });
      taskStarInstanceChunksRef.current = taskStarInstanceChunks;
      taskStarSphereGeometryRef.current = taskStarSphereGeometry;
      taskStarSphereMaterialRef.current = taskStarSphereMaterial;
      solarGeometries.push(taskStarGeometry, taskStarSphereGeometry);
      solarMaterials.push(taskStarHaloMaterial, taskStarSphereMaterial);

      const newStarGlowGeometry = new THREE.BufferGeometry();
      newStarGlowGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
      const newStarGlowMaterial = new THREE.PointsMaterial({
        map: starGlowTexture,
        color: '#ffe9a8',
        size: 18,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const newStarGlow = new THREE.Points(newStarGlowGeometry, newStarGlowMaterial);
      newStarGlow.visible = false;
      newStarGlowRef.current = newStarGlow;
      starScene.add(newStarGlow);
      solarGeometries.push(newStarGlowGeometry);
      solarMaterials.push(newStarGlowMaterial);

      const resize = () => {
        const width = Math.max(1, viewport.clientWidth);
        const height = Math.max(1, viewport.clientHeight);
        starCamera.aspect = width / height;
        starCamera.updateProjectionMatrix();
        backgroundMaterial.uniforms.uAspect.value = width / height;
        renderer.setSize(width, height, false);
      };
      const resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(viewport);
      resize();

      const raycaster = new THREE.Raycaster();
      raycaster.params.Points!.threshold = 8;
      const updatePointer = (event: PointerEvent) => {
        const rect = canvas.getBoundingClientRect();
        const ndcX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        const ndcY = -((event.clientY - rect.top) / rect.height) * 2 + 1;
        pointerRef.current.x = ndcX;
        pointerRef.current.y = ndcY;
        raycaster.setFromCamera({ x: ndcX, y: ndcY }, starCamera);
        const hit = raycaster
          .intersectObjects([taskStarPoints, levelStarPoints], false)
          .find((intersection) => intersection.object !== levelStarPoints
            || (intersection.index !== undefined && intersection.index + 1 <= unlockedLevelStarsRef.current));
        if (!hit || hit.index === undefined) {
          hoveredLevelStarRef.current = null;
          hoveredRef.current = null;
          setHoveredStar(null);
          canvas.style.cursor = '';
          return;
        }

        if (hit.object === levelStarPoints) {
          const level = hit.index + 1;
          hoveredRef.current = null;
          setHoveredStar(null);
          hoveredLevelStarRef.current = level <= unlockedLevelStarsRef.current ? level : null;
          canvas.style.cursor = hoveredLevelStarRef.current ? 'pointer' : '';
          return;
        }

        hoveredLevelStarRef.current = null;
        const id = hit.index + 1;
        const nextStar = {
          id,
          name: getStarName(id),
          unlocked: true,
          x: event.clientX,
          y: event.clientY,
        };
        hoveredRef.current = nextStar;
        canvas.style.cursor = nextStar.unlocked ? 'pointer' : '';
        setHoveredStar((current) => current?.id === id ? current : nextStar);
      };

      const onPointerDown = (event: PointerEvent) => {
        updatePointer(event);
        pointerRef.current.down = true;
        pointerRef.current.moved = false;
        pointerRef.current.lastX = event.clientX;
        pointerRef.current.lastY = event.clientY;
        dragStartX = event.clientX;
        dragStartY = event.clientY;
        canvas.setPointerCapture(event.pointerId);
      };
      const onPointerMove = (event: PointerEvent) => {
        latestPointerEvent = event;
        if (!pointerRaycastFrame) {
          pointerRaycastFrame = window.requestAnimationFrame(() => {
            pointerRaycastFrame = 0;
            const now = performance.now();
            if (!pointerRef.current.down && latestPointerEvent && now - lastPointerRaycastTime >= pointerRaycastInterval) {
              lastPointerRaycastTime = now;
              updatePointer(latestPointerEvent);
            }
          });
        }
        if (constellationRevealActiveRef.current) {
          if (pointerRef.current.down) {
            pointerRef.current.lastX = event.clientX;
            pointerRef.current.lastY = event.clientY;
          }
          return;
        }
        if (!pointerRef.current.down || autoPilotRef.current) return;
        const deltaX = event.clientX - pointerRef.current.lastX;
        const deltaY = event.clientY - pointerRef.current.lastY;
        if (Math.abs(event.clientX - dragStartX) + Math.abs(event.clientY - dragStartY) > 5) {
          pointerRef.current.moved = true;
        }
        starCamera.rotation.order = 'YXZ';
        starCamera.rotation.y -= deltaX * 0.003;
        starCamera.rotation.x = THREE.MathUtils.clamp(starCamera.rotation.x - deltaY * 0.003, -1.35, 1.35);
        pointerRef.current.lastX = event.clientX;
        pointerRef.current.lastY = event.clientY;
      };
      const onPointerUp = (event: PointerEvent) => {
        if (!constellationRevealActiveRef.current
          && !pointerRef.current.moved
          && hoveredLevelStarRef.current !== null) {
          showLevelStar(getLevelStar(hoveredLevelStarRef.current));
        } else if (!constellationRevealActiveRef.current && !pointerRef.current.moved && hoveredRef.current) {
          setSelectedStar(hoveredRef.current);
        }
        pointerRef.current.down = false;
        if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
      };
      const onPointerLeave = () => {
        if (!pointerRef.current.down) {
          hoveredLevelStarRef.current = null;
          hoveredRef.current = null;
          setHoveredStar(null);
          canvas.style.cursor = '';
        }
      };
      const onWheel = (event: WheelEvent) => {
        event.preventDefault();
        starCamera.fov = THREE.MathUtils.clamp(starCamera.fov + Math.sign(event.deltaY) * 2, 38, 92);
        starCamera.updateProjectionMatrix();
      };
      const createShootingStarEffect = (): ShootingStarEffect => {
        const trailGeometry = new THREE.BufferGeometry();
        trailGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(18), 3));
        const tailColor = new THREE.Color('#62cfff');
        const headColor = new THREE.Color('#fff5d5');
        const colors = new Float32Array(18);
        tailColor.toArray(colors, 0);
        tailColor.toArray(colors, 3);
        headColor.toArray(colors, 6);
        tailColor.toArray(colors, 9);
        headColor.toArray(colors, 12);
        headColor.toArray(colors, 15);
        trailGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        const trailMaterial = new THREE.MeshBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const trail = new THREE.Mesh(trailGeometry, trailMaterial);
        const glowGeometry = new THREE.BufferGeometry();
        glowGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
        const glowMaterial = new THREE.PointsMaterial({
          map: starGlowTexture,
          color: '#e8faff',
          size: 18,
          sizeAttenuation: false,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const glow = new THREE.Points(glowGeometry, glowMaterial);
        trail.visible = false;
        glow.visible = false;
        starScene.add(trail, glow);
        return {
          trail,
          glow,
          start: new THREE.Vector3(),
          velocity: new THREE.Vector3(),
          width: new THREE.Vector3(),
          head: new THREE.Vector3(),
          tail: new THREE.Vector3(),
          startedAt: 0,
          lifetime: 0,
          trailDuration: 0.18,
          active: false,
        };
      };
      const activateShootingStar = (effect: ShootingStarEffect, startedAt: number) => {
        starCamera.updateMatrixWorld();
        const depth = 450 + Math.random() * 800;
        const halfHeight = depth * Math.tan(THREE.MathUtils.degToRad(starCamera.fov / 2));
        const halfWidth = halfHeight * starCamera.aspect;
        const startsOnRight = Math.random() < 0.5;
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(starCamera.quaternion);
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(starCamera.quaternion);
        const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(starCamera.quaternion);
        effect.start.copy(starCamera.position)
          .addScaledVector(right, (startsOnRight ? 0.15 + Math.random() * 0.8 : -0.15 - Math.random() * 0.8) * halfWidth)
          .addScaledVector(up, (0.2 + Math.random() * 0.75) * halfHeight)
          .addScaledVector(forward, depth);
        const direction = right
          .multiplyScalar(startsOnRight ? -0.78 : 0.78)
          .addScaledVector(up, -0.62)
          .normalize();
        effect.lifetime = 0.6 + Math.random() * 0.6;
        const speed = halfWidth * (1.25 + Math.random() * 0.45) / effect.lifetime;
        effect.velocity.copy(direction).multiplyScalar(speed);
        effect.width.copy(direction).cross(forward).normalize().multiplyScalar(2.4);
        effect.startedAt = startedAt;
        effect.active = true;
        effect.trail.visible = true;
        effect.glow.visible = true;
      };
      const deactivateShootingStar = (effect: ShootingStarEffect) => {
        effect.active = false;
        effect.trail.visible = false;
        effect.glow.visible = false;
        effect.trail.material.opacity = 0;
        effect.glow.material.opacity = 0;
      };
      const disposeShootingStarEffect = (effect: ShootingStarEffect) => {
        starScene.remove(effect.trail, effect.glow);
        effect.trail.geometry.dispose();
        effect.trail.material.dispose();
        effect.glow.geometry.dispose();
        effect.glow.material.dispose();
      };
      shootingStarPool.push(createShootingStarEffect(), createShootingStarEffect());
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') onClose();
        if (constellationRevealActiveRef.current) return;
        if (['w', 'a', 's', 'd', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
          event.preventDefault();
          autoPilotRef.current = false;
          setAutoPilot(false);
          keysRef.current.add(event.key.toLowerCase());
        }
      };
      const onKeyUp = (event: KeyboardEvent) => keysRef.current.delete(event.key.toLowerCase());
      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('pointerup', onPointerUp);
      canvas.addEventListener('pointercancel', onPointerUp);
      canvas.addEventListener('pointerleave', onPointerLeave);
      canvas.addEventListener('wheel', onWheel, { passive: false });
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);

      const projectedPosition = new THREE.Vector3();
      const updateBodyLabel = (element: HTMLDivElement | null, body: THREE.Object3D) => {
        if (!element) return;
        body.getWorldPosition(projectedPosition);
        projectedPosition.project(starCamera);
        const visible = projectedPosition.z > -1
          && projectedPosition.z < 1
          && Math.abs(projectedPosition.x) < 0.96
          && Math.abs(projectedPosition.y) < 0.96;
        element.style.opacity = visible ? '1' : '0';
        if (visible) {
          const x = (projectedPosition.x * 0.5 + 0.5) * canvas.clientWidth;
          const y = (-projectedPosition.y * 0.5 + 0.5) * canvas.clientHeight;
          element.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -145%)`;
        }
      };

      const animate = (frameTime: number) => {
        animationFrame = window.requestAnimationFrame(animate);
        const delta = previousFrameTime ? Math.min((frameTime - previousFrameTime) / 1000, 0.05) : 0;
        previousFrameTime = frameTime;
        if (document.hidden) return;
        elapsed += delta;
        if (renderInterval > 0 && frameTime - lastRenderTime < renderInterval) return;
        lastRenderTime = frameTime;
        backgroundMaterial.uniforms.uTime.value = elapsed;
        backgroundMaterial.uniforms.uStarScale.value = THREE.MathUtils.clamp(68 / starCamera.fov, 0.75, 1.7);
        const zoomOut = THREE.MathUtils.smoothstep(starCamera.fov, 68, 92);
        const galaxyProgress = Math.log1p(unlockedStarsRef.current) / Math.log1p(MAX_COSMIC_STARS);
        backgroundMaterial.uniforms.uGalaxyReveal.value = zoomOut;
        backgroundMaterial.uniforms.uGalaxyProgress.value = galaxyProgress;
        taskStarPulseTimeUniform.value = elapsed;
        taskStarSphereMaterial.emissiveIntensity = THREE.MathUtils.lerp(0.28, 0.38, zoomOut)
          + Math.sin(elapsed * 1.15) * 0.018;
        taskStarHaloMaterial.size = THREE.MathUtils.lerp(14, 7, Math.max(zoomOut, galaxyProgress));
        taskStarHaloMaterial.opacity = THREE.MathUtils.lerp(0.085, 0.018, galaxyProgress)
          * THREE.MathUtils.lerp(1, 0.75, zoomOut);
        if (!activeShootingStar && frameTime >= nextShootingStarAt) {
          const availableShootingStar = shootingStarPool.find((effect) => !effect.active);
          if (availableShootingStar) {
            activateShootingStar(availableShootingStar, frameTime);
            activeShootingStar = availableShootingStar;
          }
          nextShootingStarAt = frameTime + 8_000 + Math.random() * 10_000;
        }
        if (activeShootingStar) {
          const effect = activeShootingStar;
          const age = (frameTime - effect.startedAt) / 1000;
          const progress = Math.min(1, age / effect.lifetime);
          if (progress >= 1) {
            deactivateShootingStar(effect);
            activeShootingStar = null;
          } else {
            const head = effect.head.copy(effect.start).addScaledVector(effect.velocity, age);
            const tail = effect.tail.copy(head).addScaledVector(effect.velocity, -effect.trailDuration);
            const halfWidth = effect.width;
            const positions = effect.trail.geometry.getAttribute('position') as THREE.BufferAttribute;
            positions.setXYZ(0, tail.x - halfWidth.x * 0.18, tail.y - halfWidth.y * 0.18, tail.z - halfWidth.z * 0.18);
            positions.setXYZ(1, tail.x + halfWidth.x * 0.18, tail.y + halfWidth.y * 0.18, tail.z + halfWidth.z * 0.18);
            positions.setXYZ(2, head.x + halfWidth.x, head.y + halfWidth.y, head.z + halfWidth.z);
            positions.setXYZ(3, tail.x - halfWidth.x * 0.18, tail.y - halfWidth.y * 0.18, tail.z - halfWidth.z * 0.18);
            positions.setXYZ(4, head.x + halfWidth.x, head.y + halfWidth.y, head.z + halfWidth.z);
            positions.setXYZ(5, head.x - halfWidth.x, head.y - halfWidth.y, head.z - halfWidth.z);
            positions.needsUpdate = true;
            effect.trail.geometry.computeBoundingSphere();
            effect.trail.material.opacity = Math.sin(Math.PI * progress) ** 0.7;
            const glowPosition = effect.glow.geometry.getAttribute('position') as THREE.BufferAttribute;
            glowPosition.setXYZ(0, head.x, head.y, head.z);
            glowPosition.needsUpdate = true;
            effect.glow.geometry.computeBoundingSphere();
            effect.glow.material.opacity = Math.min(1, progress * 8) * (1 - progress) ** 0.6;
          }
        }
        sun.rotation.y = elapsed * 0.12;
        orbitalBodies.forEach(({ id, pivot, planet, speed, spin, phase }) => {
          pivot.rotation.z = phase + elapsed * speed;
          planet.rotation.y = elapsed * spin;
        });

        if (!constellationRevealActiveRef.current) {
          if (autoPilotRef.current) {
            if (!autoPilotInitialized || autoPilotRecenterRef.current) {
              autoPilotAngle = Math.atan2(starCamera.position.x, starCamera.position.z);
              autoPilotInitialized = true;
              autoPilotRecenterRef.current = false;
            }
            autoPilotAngle += delta * 0.045 * orbitDirectionRef.current;
            const orbitRadius = 1050;
            const targetX = Math.sin(autoPilotAngle) * orbitRadius;
            const targetZ = Math.cos(autoPilotAngle) * orbitRadius;
            const targetY = Math.sin(autoPilotAngle * 0.55) * 56;
            const orbitSmoothing = 1 - Math.exp(-delta * 2.5);
            starCamera.position.x = THREE.MathUtils.lerp(starCamera.position.x, targetX, orbitSmoothing);
            starCamera.position.y = THREE.MathUtils.lerp(starCamera.position.y, targetY, orbitSmoothing);
            starCamera.position.z = THREE.MathUtils.lerp(starCamera.position.z, targetZ, orbitSmoothing);
            const neededFarPlane = 4200;
            if (neededFarPlane > starCamera.far) {
              starCamera.far = neededFarPlane;
              starCamera.updateProjectionMatrix();
            }
            starCamera.lookAt(0, 0, 0);
          } else {
            const keys = keysRef.current;
            const move = delta * 34;
            if (keys.has('w') || keys.has('arrowup')) starCamera.translateZ(-move);
            if (keys.has('s') || keys.has('arrowdown')) starCamera.translateZ(move);
            if (keys.has('a') || keys.has('arrowleft')) starCamera.translateX(-move);
            if (keys.has('d') || keys.has('arrowright')) starCamera.translateX(move);
            if (keys.has(' ')) starCamera.translateY(move);
          }
        }

        orbitalBodies.forEach(({ id, planet }) => {
          updateBodyLabel(planetLabelRefs.current.get(id) ?? null, planet);
        });
        updateBodyLabel(sunLabelRef.current, sun);

        const newStarGlow = newStarGlowRef.current;
        const glowStartedAt = newStarGlowStartedAtRef.current;
        if (newStarGlow && glowStartedAt !== null) {
          const revealSeconds = (frameTime - glowStartedAt) / 1000;
          if (revealSeconds >= 2.8) {
            newStarGlow.visible = false;
            newStarGlowStartedAtRef.current = null;
          } else {
            newStarGlow.material.opacity = Math.sin(Math.PI * revealSeconds / 2.8) * 0.85;
            newStarGlow.material.size = 18 + Math.sin(revealSeconds * 9) * 5;
          }
        }

        const constellation = levelStarConstellationRef.current;
        if (constellation?.visible) {
          const revealSeconds = Math.max(0, (frameTime - constellationRevealStartedAtRef.current) / 1000);
          const fadeIn = Math.min(1, revealSeconds / 0.55);
          const fadeOut = Math.min(1, Math.max(0, 5 - revealSeconds));
          constellation.quaternion.copy(starCamera.quaternion);
          constellation.children.forEach((object) => {
            if (object instanceof THREE.LineSegments) {
              const baseOpacity = Number(object.material.userData.baseOpacity);
              object.material.opacity = baseOpacity * fadeIn * fadeOut;
            } else if (object instanceof THREE.Points) {
              const baseOpacity = Number(object.material.userData.baseOpacity);
              object.material.opacity = baseOpacity * fadeIn * fadeOut;
              const baseSize = Number(object.material.userData.baseSize);
              object.material.size = object === constellation.userData.glowPoints
                ? baseSize * (1 + Math.sin(revealSeconds * 7) * 0.18)
                : baseSize;
            }
          });
        }

        renderer.clear();
        renderer.render(backgroundScene, backgroundCamera);
        renderer.clearDepth();
        renderer.render(starScene, starCamera);
      };
      animationFrame = window.requestAnimationFrame(animate);
      setSceneReady(true);

      return () => {
        window.cancelAnimationFrame(animationFrame);
        if (pointerRaycastFrame) window.cancelAnimationFrame(pointerRaycastFrame);
        resizeObserver.disconnect();
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerup', onPointerUp);
        canvas.removeEventListener('pointercancel', onPointerUp);
        canvas.removeEventListener('pointerleave', onPointerLeave);
        canvas.removeEventListener('wheel', onWheel);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        solarGeometries.forEach((geometry) => geometry.dispose());
        solarMaterials.forEach((material) => material.dispose());
        solarTextures.forEach((texture) => texture.dispose());
        backgroundQuad.geometry.dispose();
        backgroundMaterial.dispose();
        const constellation = levelStarConstellationRef.current;
        if (constellation) {
          disposeLevelStarConstellation(constellation);
        }
        shootingStarPool.forEach(disposeShootingStarEffect);
        activeShootingStar = null;
        renderer.dispose();
        taskStarPointsRef.current = null;
        taskStarInstanceChunksRef.current.clear();
        taskStarSphereGeometryRef.current = null;
        taskStarSphereMaterialRef.current = null;
        newStarGlowRef.current = null;
        levelStarPointsRef.current = null;
        levelStarConstellationRef.current = null;
        starSceneRef.current = null;
        cameraRef.current = null;
      };
    } catch (error) {
      console.error('Unable to initialize the cosmic scene:', error);
      setSceneError(true);
      solarGeometries.forEach((geometry) => geometry.dispose());
      solarMaterials.forEach((material) => material.dispose());
      solarTextures.forEach((texture) => texture.dispose());
      backgroundQuad.geometry.dispose();
      backgroundMaterial.dispose();
      taskStarPointsRef.current = null;
      taskStarInstanceChunksRef.current.clear();
      taskStarSphereGeometryRef.current = null;
      taskStarSphereMaterialRef.current = null;
      newStarGlowRef.current = null;
      levelStarPointsRef.current = null;
      starSceneRef.current = null;
    }
  }, [onClose, showLevelStar]);

  const setFlightMode = (enabled: boolean) => {
    if (enabled) autoPilotRecenterRef.current = true;
    autoPilotRef.current = enabled;
    setAutoPilot(enabled);
    keysRef.current.clear();
  };

  const playNextCosmicTrack = React.useCallback(async () => {
    const cosmicMusic = cosmicMusicRef.current;
    if (!cosmicMusic) return;
    cosmicTrackIndexRef.current = (cosmicTrackIndexRef.current + 1) % COSMIC_MUSIC_TRACKS.length;
    cosmicMusic.src = COSMIC_MUSIC_TRACKS[cosmicTrackIndexRef.current];
    cosmicMusic.load();
    if (ambientEnabledRef.current) {
      try {
        await cosmicMusic.play();
      } catch {
        setAmbientEnabled(false);
        setAmbientAudioError(true);
      }
    }
  }, []);

  const toggleOrbitDirection = () => {
    orbitDirectionRef.current *= -1;
    setOrbitReversed((reversed) => !reversed);
  };

  const moveCamera = (direction: 'forward' | 'back' | 'left' | 'right' | 'up' | 'down') => {
    if (constellationRevealActiveRef.current) return;
    const camera = cameraRef.current;
    if (!camera) return;
    if (autoPilotRef.current) setFlightMode(false);
    const distance = 28;
    if (direction === 'forward') camera.translateZ(-distance);
    if (direction === 'back') camera.translateZ(distance);
    if (direction === 'left') camera.translateX(-distance);
    if (direction === 'right') camera.translateX(distance);
    if (direction === 'up') camera.translateY(distance);
    if (direction === 'down') camera.translateY(-distance);
  };

  const zoom = (amount: number) => {
    const camera = cameraRef.current;
    if (!camera) return;
    camera.fov = THREE.MathUtils.clamp(camera.fov + amount, 38, 92);
    camera.updateProjectionMatrix();
  };

  const pomodoroTime = `${String(Math.floor(pomodoroSecondsLeft / 60)).padStart(2, '0')}:${String(pomodoroSecondsLeft % 60).padStart(2, '0')}`;
  const pomodoroModeLabel = pomodoroMode === 'short'
    ? labels.short
    : pomodoroMode === 'long'
      ? labels.long
      : labels.work;

  const taskStarCount = Math.min(MAX_COSMIC_STARS, Math.max(0, Math.floor(unlockedStars)));
  const displayedTaskStars = Array.from(
    { length: Math.min(taskStarCount, visibleTaskStarCount) },
    (_, index) => taskStarCount - index,
  );
  const unlockedLevelStarCount = Math.min(100, Math.max(0, Math.floor(unlockedLevelStars)));
  const displayedLevelStars = Array.from(
    { length: unlockedLevelStarCount },
    (_, index) => getLevelStar(unlockedLevelStarCount - index),
  );

  return (
    <div
      ref={viewportRef}
      className="fixed inset-0 z-[200] overflow-hidden bg-[#030615] text-white"
      role="dialog"
      aria-modal="true"
      aria-label={labels.title}
    >
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full touch-none" aria-label={labels.title} />
      <div className="pointer-events-none absolute inset-0 z-[5] overflow-hidden" aria-hidden="true">
        <div
          ref={sunLabelRef}
          className="absolute left-0 top-0 rounded-md border border-amber-200/30 bg-[#080d25]/75 px-2 py-1 text-[10px] font-bold text-amber-100 shadow backdrop-blur-sm"
          style={{ opacity: 0 }}
        >
          {isVietnamese ? SUN_BODY.nameVi : SUN_BODY.nameEn}
        </div>
        {SOLAR_BODIES.map((body) => (
          <div
            key={body.id}
            ref={(element) => {
              if (element) planetLabelRefs.current.set(body.id, element);
              else planetLabelRefs.current.delete(body.id);
            }}
            className="absolute left-0 top-0 rounded-md border border-white/15 bg-[#080d25]/75 px-2 py-1 text-[10px] font-semibold text-white shadow backdrop-blur-sm"
            style={{ opacity: 0, borderColor: `${body.color}88` }}
          >
            {isVietnamese ? body.nameVi : body.nameEn}
          </div>
        ))}
      </div>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_42%,rgba(1,4,18,0.42)_100%)]" />

      <header className="absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-3 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:p-5">
        <div className="pointer-events-auto min-w-0 rounded-xl border border-white/15 bg-[#080d25]/75 px-3 py-2.5 shadow-lg shadow-black/20 backdrop-blur-md sm:px-4">
          <div className="flex items-center gap-2">
            <Orbit className="h-4 w-4 shrink-0 text-cyan-200" />
            <h1 className="truncate text-sm font-bold sm:text-base">{labels.title}</h1>
            <span className="rounded-full border border-amber-200/30 bg-amber-200/10 px-2 py-0.5 text-[10px] font-bold text-amber-100">
              Lv. {catLevel}
            </span>
          </div>
          <div className="mt-2 flex items-center gap-2 text-[10px] text-slate-300 sm:text-xs">
            <span>{unlockedStars.toLocaleString()} / {MAX_COSMIC_STARS.toLocaleString()} ✦</span>
            <div className="h-1 w-16 overflow-hidden rounded-full bg-white/15 sm:w-24" aria-label={labels.level}>
              <div className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-amber-200" style={{ width: `${Math.min(100, levelProgress * 100)}%` }} />
            </div>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="pointer-events-auto h-10 w-10 shrink-0 border-white/20 bg-[#080d25]/75 text-white backdrop-blur-md hover:bg-white/15 hover:text-white"
          onClick={onClose}
          aria-label={labels.close}
          title={labels.close}
        >
          <X className="h-5 w-5" />
        </Button>
      </header>

      <aside className="absolute right-3 top-24 z-10 max-h-[45vh] w-56 overflow-y-auto rounded-xl border border-white/15 bg-[#080d25]/80 p-3 backdrop-blur-md">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold">{labels.levelStars}</h2>
          <span className="text-[10px] text-cyan-100">{unlockedLevelStarCount} / 100</span>
        </div>
        {displayedLevelStars.length ? (
          <ul className="space-y-1">
            {displayedLevelStars.map((star) => (
              <li key={star.level}>
                <button
                  type="button"
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[11px] transition-colors hover:bg-white/10"
                  onClick={() => showLevelStar(star)}
                  aria-label={`${labels.viewConstellation}: ${star.name}`}
                >
                  <Sparkles className="h-3 w-3 shrink-0 text-amber-200" />
                  <span className="min-w-0 truncate">Lv. {star.level} · {isVietnamese ? star.name : star.nameEn}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[11px] text-slate-400">{labels.noLevelStars}</p>
        )}
        <div className="my-3 border-t border-white/10" />
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold">{labels.stars}</h2>
          <span className="text-[10px] text-cyan-100">{taskStarCount.toLocaleString()}</span>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-auto w-full justify-start whitespace-normal border-white/15 bg-white/5 px-2 py-1.5 text-left text-[10px] text-white hover:bg-white/10 hover:text-white"
          onClick={() => {
            setVisibleTaskStarCount(50);
            setIsTaskStarCollectionOpen(true);
          }}
          aria-label={labels.openTaskStarCollection}
        >
          <Sparkles className="mr-1.5 h-3 w-3 shrink-0 text-amber-200" />
          {labels.openTaskStarCollection}
        </Button>
      </aside>

      {hoveredStar && (
        <div
          className="pointer-events-none fixed z-20 max-w-[min(14rem,calc(100vw-2rem))] rounded-lg border border-cyan-100/20 bg-[#080d25]/90 px-3 py-2 text-[11px] shadow-lg backdrop-blur-md"
          style={{ left: Math.max(8, Math.min(hoveredStar.x + 14, window.innerWidth - 230)), top: Math.max(88, Math.min(hoveredStar.y + 14, window.innerHeight - 80)) }}
        >
          <div className="font-semibold text-cyan-50">#{hoveredStar.id} · {hoveredStar.name}</div>
          <div className={hoveredStar.unlocked ? 'mt-1 text-amber-200' : 'mt-1 text-slate-400'}>
            {hoveredStar.unlocked ? labels.unlocked : labels.locked}
          </div>
        </div>
      )}

      {pomodoroPanelOpen && (
        <div className="absolute bottom-28 left-3 z-10 w-[min(18rem,calc(100vw-1.5rem))] rounded-xl border border-white/15 bg-[#080d25]/90 p-3 shadow-xl backdrop-blur-md sm:bottom-24 sm:left-5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold"><Timer className="h-4 w-4 text-cyan-200" />{labels.pomodoro}</div>
            <button type="button" className="rounded-md p-1 text-slate-300 hover:bg-white/10 hover:text-white" onClick={() => setPomodoroPanelOpen(false)} aria-label={labels.close}><X className="h-4 w-4" /></button>
          </div>
          <div className="mb-2 text-center font-mono text-3xl font-black tracking-tight text-white">{pomodoroTime}</div>
          <div className="mb-3 grid grid-cols-3 gap-1">
            {(['work', 'short', 'long'] as CosmicPomodoroMode[]).map((mode) => (
              <Button
                key={mode}
                type="button"
                size="sm"
                variant={pomodoroMode === mode ? 'default' : 'outline'}
                className="h-8 px-1 text-[10px]"
                onClick={() => onSwitchPomodoroMode(mode)}
              >
                {mode === 'short' ? labels.short : mode === 'long' ? labels.long : labels.work}
              </Button>
            ))}
          </div>
          <div className="mb-2 text-center text-[10px] text-slate-300">{pomodoroModeLabel}</div>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <Button type="button" className="h-9" onClick={onTogglePomodoro}>
              {pomodoroRunning ? <Pause className="mr-2 h-4 w-4" /> : <Play className="mr-2 h-4 w-4" />}
              {pomodoroRunning ? labels.pause : pomodoroHasStarted ? labels.resume : labels.start}
            </Button>
            <Button type="button" variant="outline" size="icon" className="h-9 w-9 border-white/15 text-white" onClick={onResetPomodoro} aria-label={labels.reset} title={labels.reset}><RotateCcw className="h-4 w-4" /></Button>
          </div>
        </div>
      )}

      {selectedStar && (
        <div className="absolute bottom-28 left-3 z-10 max-w-[min(20rem,calc(100vw-1.5rem))] rounded-xl border border-cyan-100/20 bg-[#080d25]/75 px-3 py-2 text-[11px] backdrop-blur-md sm:bottom-24 sm:left-5">
          <div className="font-semibold text-cyan-50">#{selectedStar.id} · {selectedStar.name}</div>
          <div className={selectedStar.unlocked ? 'mt-1 text-amber-200' : 'mt-1 text-slate-400'}>
            {selectedStar.unlocked ? labels.unlocked : labels.locked}
          </div>
        </div>
      )}

      <AnimatePresence>
        {selectedLevelStar && (
          <motion.div
            className="pointer-events-none absolute inset-x-0 bottom-[18%] z-20 text-center"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: [0, 1, 1], y: 0 }}
            exit={{
              opacity: 0,
              filter: 'blur(10px)',
              transition: { duration: 1, ease: 'easeIn' },
            }}
            transition={{
              opacity: { duration: 5, times: [0, 0.16, 1], ease: 'easeInOut' },
              y: { duration: 0.7, ease: 'easeOut' },
              filter: { duration: 1 },
            }}
            aria-live="polite"
            role="status"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-100/20 bg-[#080d25]/45 px-4 py-2 text-sm font-semibold text-amber-100 shadow-[0_0_24px_rgba(125,211,252,0.35)] backdrop-blur-sm">
              <Sparkles className="h-4 w-4 text-cyan-200" />
              <span>Lv. {selectedLevelStar.level} · {isVietnamese ? selectedLevelStar.name : selectedLevelStar.nameEn}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isTaskStarCollectionOpen && (
          <motion.div
            className="absolute inset-0 z-30 grid place-items-center bg-slate-950/75 p-4 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={() => setIsTaskStarCollectionOpen(false)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="task-star-collection-title"
              className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl border border-cyan-100/20 bg-[#080d25]/95 p-4 shadow-2xl shadow-cyan-950/40 sm:p-5"
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: 8 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="mb-1 flex items-start justify-between gap-3">
                <h2 id="task-star-collection-title" className="flex items-center gap-2 text-base font-bold text-white">
                  <Sparkles className="h-4 w-4 shrink-0 text-amber-300" />
                  {labels.stars}
                </h2>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="-mr-2 -mt-2 h-8 w-8 text-slate-300 hover:bg-white/10 hover:text-white"
                  onClick={() => setIsTaskStarCollectionOpen(false)}
                  aria-label={labels.close}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <p className="mb-3 text-xs text-slate-300">
                {taskStarCount.toLocaleString()} {labels.taskStarsEarned}
              </p>
              <div
                className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain pr-1"
                style={{ maxHeight: 'min(60vh, 32rem)' }}
                onScroll={(event) => {
                  const element = event.currentTarget;
                  if (element.scrollTop + element.clientHeight >= element.scrollHeight - 48
                    && visibleTaskStarCount < taskStarCount) {
                    setVisibleTaskStarCount((count) => Math.min(taskStarCount, count + 50));
                  }
                }}
              >
                {displayedTaskStars.length ? displayedTaskStars.map((starId) => (
                  <button
                    key={starId}
                    type="button"
                    className="flex min-h-10 w-full items-center gap-2 rounded-md border border-white/10 bg-white/5 px-3 py-2 text-left text-xs transition-colors hover:bg-white/10"
                    onClick={() => {
                      setSelectedStar({ id: starId, name: getStarName(starId), unlocked: true, x: 0, y: 0 });
                      setIsTaskStarCollectionOpen(false);
                    }}
                  >
                    <Sparkles className="h-4 w-4 shrink-0 text-amber-300" />
                    <span className="w-16 shrink-0 font-mono text-[10px] text-slate-400">#{starId}</span>
                    <span className="min-w-0 truncate font-medium text-slate-100">{getStarName(starId)}</span>
                  </button>
                )) : (
                  <p className="py-8 text-center text-sm text-slate-400">{labels.empty}</p>
                )}
              </div>
              {visibleTaskStarCount < taskStarCount && (
                <Button
                  type="button"
                  variant="outline"
                  className="mt-3 w-full border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white"
                  onClick={() => setVisibleTaskStarCount((count) => Math.min(taskStarCount, count + 50))}
                >
                  {labels.loadMoreTaskStars}
                </Button>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <footer className="absolute inset-x-0 bottom-0 z-10 flex flex-col items-center gap-3 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-end sm:justify-between sm:p-5">
        <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-white/15 bg-[#080d25]/75 p-1 backdrop-blur-md">
          <Button type="button" size="sm" variant={autoPilot ? 'default' : 'ghost'} className="h-8 px-3 text-xs" onClick={() => setFlightMode(true)}>
            <Play className="mr-1.5 h-3.5 w-3.5" />{labels.auto}
          </Button>
          <Button type="button" size="sm" variant={!autoPilot ? 'default' : 'ghost'} className="h-8 px-3 text-xs" onClick={() => setFlightMode(false)}>
            <Pause className="mr-1.5 h-3.5 w-3.5" />{labels.manual}
          </Button>
          <Button
            type="button"
            size="icon"
            variant={orbitReversed ? 'default' : 'ghost'}
            className="h-8 w-8"
            onClick={toggleOrbitDirection}
            aria-label={labels.reverseOrbit}
            aria-pressed={orbitReversed}
            title={labels.reverseOrbit}
          >
            {orbitReversed
              ? <ArrowLeft className="h-3.5 w-3.5" />
              : <ArrowRight className="h-3.5 w-3.5" />}
          </Button>
        </div>

        <div className="pointer-events-auto flex items-end gap-3 sm:ml-auto">
          <div className="grid grid-cols-3 gap-1 sm:hidden" aria-label={labels.manual}>
            <span />
            <Button type="button" variant="outline" size="icon" className="h-9 w-9 border-white/15 bg-[#080d25]/75 text-white" onClick={() => moveCamera('up')} aria-label={labels.moveUp}><ArrowUp className="h-4 w-4" /></Button>
            <span />
            <Button type="button" variant="outline" size="icon" className="h-9 w-9 border-white/15 bg-[#080d25]/75 text-white" onClick={() => moveCamera('left')} aria-label={labels.moveLeft}><ArrowLeft className="h-4 w-4" /></Button>
            <Button type="button" variant="outline" size="icon" className="h-9 w-9 border-white/15 bg-[#080d25]/75 text-white" onClick={() => moveCamera('forward')} aria-label={labels.moveForward}><ArrowUp className="h-4 w-4" /></Button>
            <Button type="button" variant="outline" size="icon" className="h-9 w-9 border-white/15 bg-[#080d25]/75 text-white" onClick={() => moveCamera('right')} aria-label={labels.moveRight}><ArrowRight className="h-4 w-4" /></Button>
            <span />
            <Button type="button" variant="outline" size="icon" className="h-9 w-9 border-white/15 bg-[#080d25]/75 text-white" onClick={() => moveCamera('down')} aria-label={labels.moveDown}><ArrowDown className="h-4 w-4" /></Button>
            <span />
          </div>
          <div className="flex flex-col gap-1 rounded-xl border border-white/15 bg-[#080d25]/75 p-1 backdrop-blur-md">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className={`h-8 w-8 text-white hover:bg-white/10 hover:text-white ${pomodoroRunning ? 'text-cyan-200' : ''}`}
              onClick={() => setPomodoroPanelOpen((open) => !open)}
              aria-label={labels.pomodoro}
              title={labels.pomodoro}
              aria-pressed={pomodoroPanelOpen}
            ><Timer className="h-4 w-4" /></Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-white hover:bg-white/10 hover:text-white"
              onClick={async () => {
                if (!ambientEnabled) {
                  setAmbientAudioError(false);
                  setAmbientEnabled(true);
                  await startAmbientAudio();
                  return;
                }

                if (!audioContextRef.current || audioContextRef.current.state !== 'running') {
                  await startAmbientAudio();
                  return;
                }

                setAmbientEnabled(false);
              }}
              aria-label={labels.ambientSound}
              aria-pressed={ambientEnabled}
              title={labels.ambientSound}
            >
              {ambientEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-white hover:bg-white/10 hover:text-white"
              onClick={() => void playNextCosmicTrack()}
              aria-label={labels.nextTrack}
              title={labels.nextTrack}
            >
              <SkipForward className="h-4 w-4" />
            </Button>
            <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-white hover:bg-white/10 hover:text-white" onClick={() => zoom(-6)} aria-label={labels.zoomIn} title={labels.zoomIn}><ZoomIn className="h-4 w-4" /></Button>
            <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-white hover:bg-white/10 hover:text-white" onClick={() => zoom(6)} aria-label={labels.zoomOut} title={labels.zoomOut}><ZoomOut className="h-4 w-4" /></Button>
          </div>
        </div>
      </footer>

      {!sceneReady && !sceneError && (
        <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center text-xs text-cyan-50/80">{labels.loading}</div>
      )}
      {sceneError && (
        <div className="absolute inset-0 z-30 grid place-items-center bg-[#030615]/90 p-6 text-center">
          <div className="max-w-xs rounded-xl border border-white/15 bg-[#080d25] p-5">
            <p className="text-sm">{labels.sceneError}</p>
            <Button type="button" className="mt-4" onClick={onClose}>{labels.close}</Button>
          </div>
        </div>
      )}
    </div>
  );
}