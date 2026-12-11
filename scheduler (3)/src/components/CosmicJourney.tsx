import * as React from 'react';
import * as THREE from 'three';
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
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getStarIdAtOffset, getStarName, MAX_COSMIC_STARS } from '../lib/cosmicProgress';
import type { Language } from '../types';

interface CosmicJourneyProps {
  unlockedStars: number;
  catLevel: number;
  levelProgress: number;
  language: Language;
  onClose: () => void;
}

interface StarChunk {
  points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  startId: number;
  generation: number;
  baseColors: Float32Array;
}

interface HoveredStar {
  id: number;
  name: string;
  unlocked: boolean;
  x: number;
  y: number;
}

const STAR_CHUNK_DEPTH = 720;
const getRandom = (seed: number) => {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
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

  void main() {
    vec2 p = vUv * vec2(4.0, 2.5);
    p += vec2(uTime * 0.008, -uTime * 0.004);
    float cloud = fbm(p);
    float veil = fbm(p * 1.8 + vec2(4.2, 1.7));
    vec3 color = vec3(0.004, 0.012, 0.055);
    color = mix(color, vec3(0.12, 0.11, 0.43), smoothstep(0.34, 0.78, cloud) * 0.82);
    color = mix(color, vec3(0.015, 0.39, 0.48), smoothstep(0.5, 0.88, veil) * 0.62);
    color = mix(color, vec3(0.39, 0.36, 0.78), smoothstep(0.65, 0.94, cloud) * 0.3);

    vec2 starGrid = floor(vUv * vec2(520.0, 320.0));
    float starSeed = hash(starGrid);
    float twinkle = 0.35 + 0.65 * sin(uTime * 1.4 + starSeed * 18.0);
    float star = step(0.9955, starSeed) * twinkle;
    float vignette = 1.0 - smoothstep(0.15, 0.9, distance(vUv, vec2(0.5)));
    color = color * (0.52 + vignette * 0.48) + vec3(0.62, 0.79, 1.0) * star;
    gl_FragColor = vec4(color, 1.0);
  }
`;

export function CosmicJourney({ unlockedStars, catLevel, levelProgress, language, onClose }: CosmicJourneyProps) {
  const isVietnamese = language === 'vi';
  const labels = isVietnamese
    ? {
        title: 'Vũ trụ của mèo',
        level: 'Cấp mèo',
        stars: 'Bộ sưu tập sao',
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
        loading: 'Đang khởi tạo vũ trụ',
        sceneError: 'Không thể khởi tạo chế độ 3D trên thiết bị này.',
      }
    : {
        title: "Cat's universe",
        level: 'Cat level',
        stars: 'Star collection',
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
        loading: 'Preparing the universe',
        sceneError: '3D mode could not start on this device.',
      };

  const viewportRef = React.useRef<HTMLDivElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const chunksRef = React.useRef<StarChunk[]>([]);
  const cameraRef = React.useRef<THREE.PerspectiveCamera | null>(null);
  const unlockedStarsRef = React.useRef(unlockedStars);
  const pointerRef = React.useRef({ x: 0, y: 0, down: false, lastX: 0, lastY: 0, moved: false });
  const hoveredRef = React.useRef<HoveredStar | null>(null);
  const keysRef = React.useRef(new Set<string>());
  const autoPilotRef = React.useRef(true);
  const [autoPilot, setAutoPilot] = React.useState(true);
  const [selectedStar, setSelectedStar] = React.useState<HoveredStar | null>(null);
  const [hoveredStar, setHoveredStar] = React.useState<HoveredStar | null>(null);
  const [sceneReady, setSceneReady] = React.useState(false);
  const [sceneError, setSceneError] = React.useState(false);

  React.useEffect(() => {
    unlockedStarsRef.current = unlockedStars;
    chunksRef.current.forEach(({ points, startId, baseColors }) => {
      const colors = points.geometry.getAttribute('color') as THREE.BufferAttribute;
      const colorArray = colors.array as Float32Array;
      const starCount = colorArray.length / 3;
      for (let index = 0; index < starCount; index++) {
        const unlocked = getStarIdAtOffset(startId, index) <= unlockedStars;
        if (unlocked) {
          colorArray[index * 3] = 1;
          colorArray[index * 3 + 1] = 0.77;
          colorArray[index * 3 + 2] = 0.31;
        } else {
          colorArray[index * 3] = baseColors[index * 3];
          colorArray[index * 3 + 1] = baseColors[index * 3 + 1];
          colorArray[index * 3 + 2] = baseColors[index * 3 + 2];
        }
      }
      colors.needsUpdate = true;
    });
  }, [unlockedStars]);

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
    let pointerRaycastFrame = 0;
    let lastPointerRaycastTime = 0;
    let latestPointerEvent: PointerEvent | null = null;
    const starScene = new THREE.Scene();
    const starCamera = new THREE.PerspectiveCamera(68, 1, 0.1, 5000);
    starCamera.position.set(0, 0, 520);
    starCamera.lookAt(0, 0, 0);
    cameraRef.current = starCamera;
    const orbitalBodies: Array<{ pivot: THREE.Group; planet: THREE.Mesh; speed: number; spin: number; phase: number }> = [];
    const solarGeometries: THREE.BufferGeometry[] = [];
    const solarMaterials: THREE.Material[] = [];

    const backgroundScene = new THREE.Scene();
    const backgroundCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const backgroundMaterial = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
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
      const sunGeometry = new THREE.SphereGeometry(42, 24, 18);
      const sunMaterial = new THREE.MeshBasicMaterial({ color: '#ffd36e' });
      const sun = new THREE.Mesh(sunGeometry, sunMaterial);
      const glowGeometry = new THREE.SphereGeometry(62, 16, 12);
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

      const planetConfigs = [
        { radius: 92, size: 7, color: '#88baff', speed: 0.34, spin: 0.5, tilt: 0.08, phase: 0.2 },
        { radius: 148, size: 10, color: '#e7a46d', speed: 0.24, spin: 0.38, tilt: -0.16, phase: 1.8 },
        { radius: 215, size: 13, color: '#4dd6c2', speed: 0.17, spin: 0.28, tilt: 0.24, phase: 3.1 },
        { radius: 292, size: 22, color: '#d8a2ff', speed: 0.12, spin: 0.2, tilt: -0.3, phase: 4.4, ring: true },
        { radius: 378, size: 17, color: '#82dcff', speed: 0.085, spin: 0.16, tilt: 0.36, phase: 5.2 },
      ];

      planetConfigs.forEach((config) => {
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
        const planetMaterial = new THREE.MeshStandardMaterial({
          color: config.color,
          roughness: 0.68,
          metalness: 0.08,
          emissive: config.color,
          emissiveIntensity: 0.13,
        });
        const planet = new THREE.Mesh(planetGeometry, planetMaterial);
        planet.position.x = config.radius;
        pivot.add(planet);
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
        orbitalBodies.push({ pivot, planet, speed: config.speed, spin: config.spin, phase: config.phase });
      });

      starScene.add(solarSystem);

      const chunkCount = compact || lowEnd ? 3 : 4;
      const starsPerChunk = compact ? 4_000 : lowEnd ? 8_000 : 14_000;
      const chunkSpan = STAR_CHUNK_DEPTH * chunkCount;
      const starMaterial = new THREE.PointsMaterial({
        size: compact ? 2 : 1.65,
        sizeAttenuation: true,
        vertexColors: true,
        transparent: true,
        opacity: 0.94,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const chunks: StarChunk[] = [];

      for (let chunkIndex = 0; chunkIndex < chunkCount; chunkIndex++) {
        const positions = new Float32Array(starsPerChunk * 3);
        const colors = new Float32Array(starsPerChunk * 3);
        const generation = chunkIndex;
        const startId = getStarIdAtOffset(1, generation * starsPerChunk);
        const random = getRandom(721_483 + chunkIndex * 98_711);

        for (let index = 0; index < starsPerChunk; index++) {
          positions[index * 3] = (random() - 0.5) * 1500;
          positions[index * 3 + 1] = (random() - 0.5) * 900;
          positions[index * 3 + 2] = (random() - 0.5) * STAR_CHUNK_DEPTH;
          const temperature = random();
          const brightness = 0.72 + random() * 0.28;
          if (temperature < 0.13) {
            colors[index * 3] = brightness;
            colors[index * 3 + 1] = brightness * 0.78;
            colors[index * 3 + 2] = brightness * 0.58;
          } else if (temperature < 0.42) {
            colors[index * 3] = brightness * 0.62;
            colors[index * 3 + 1] = brightness * 0.82;
            colors[index * 3 + 2] = brightness;
          } else {
            colors[index * 3] = brightness * 0.88;
            colors[index * 3 + 1] = brightness * 0.94;
            colors[index * 3 + 2] = brightness;
          }
        }

        const baseColors = colors.slice();
        for (let index = 0; index < starsPerChunk; index++) {
          if (getStarIdAtOffset(startId, index) <= unlockedStarsRef.current) {
            colors[index * 3] = 1;
            colors[index * 3 + 1] = 0.77;
            colors[index * 3 + 2] = 0.31;
          }
        }

        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        const points = new THREE.Points(geometry, starMaterial);
        points.position.z = -chunkIndex * STAR_CHUNK_DEPTH;
        points.userData.starStartId = startId;
        starScene.add(points);
        chunks.push({ points, startId, generation, baseColors });
      }
      chunksRef.current = chunks;

      const resize = () => {
        const width = Math.max(1, viewport.clientWidth);
        const height = Math.max(1, viewport.clientHeight);
        starCamera.aspect = width / height;
        starCamera.updateProjectionMatrix();
        renderer.setSize(width, height, false);
      };
      const resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(viewport);
      resize();

      const raycaster = new THREE.Raycaster();
      raycaster.params.Points!.threshold = 5;
      const updatePointer = (event: PointerEvent) => {
        const rect = canvas.getBoundingClientRect();
        const ndcX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        const ndcY = -((event.clientY - rect.top) / rect.height) * 2 + 1;
        pointerRef.current.x = ndcX;
        pointerRef.current.y = ndcY;
        raycaster.setFromCamera({ x: ndcX, y: ndcY }, starCamera);
        const hit = raycaster.intersectObjects(chunks.map(({ points }) => points), false)[0];
        if (!hit || hit.index === undefined) {
          hoveredRef.current = null;
          setHoveredStar(null);
          return;
        }

        const startId = Number(hit.object.userData.starStartId);
        const id = getStarIdAtOffset(startId, hit.index);
        const nextStar = {
          id,
          name: getStarName(id),
          unlocked: id <= unlockedStarsRef.current,
          x: event.clientX,
          y: event.clientY,
        };
        hoveredRef.current = nextStar;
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
        if (!pointerRef.current.moved && hoveredRef.current) setSelectedStar(hoveredRef.current);
        pointerRef.current.down = false;
        if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
      };
      const onPointerLeave = () => {
        if (!pointerRef.current.down) {
          hoveredRef.current = null;
          setHoveredStar(null);
        }
      };
      const onWheel = (event: WheelEvent) => {
        event.preventDefault();
        starCamera.fov = THREE.MathUtils.clamp(starCamera.fov + Math.sign(event.deltaY) * 2, 38, 92);
        starCamera.updateProjectionMatrix();
      };
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') onClose();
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

      const reassignChunkGeneration = (chunk: StarChunk, direction: number) => {
        chunk.generation += direction * chunkCount;
        chunk.startId = getStarIdAtOffset(1, chunk.generation * starsPerChunk);
        chunk.points.userData.starStartId = chunk.startId;
        const colors = chunk.points.geometry.getAttribute('color') as THREE.BufferAttribute;
        const colorArray = colors.array as Float32Array;
        for (let index = 0; index < starsPerChunk; index++) {
          if (getStarIdAtOffset(chunk.startId, index) <= unlockedStarsRef.current) {
            colorArray[index * 3] = 1;
            colorArray[index * 3 + 1] = 0.77;
            colorArray[index * 3 + 2] = 0.31;
          } else {
            colorArray[index * 3] = chunk.baseColors[index * 3];
            colorArray[index * 3 + 1] = chunk.baseColors[index * 3 + 1];
            colorArray[index * 3 + 2] = chunk.baseColors[index * 3 + 2];
          }
        }
        colors.needsUpdate = true;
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
        sun.rotation.y = elapsed * 0.12;
        orbitalBodies.forEach(({ pivot, planet, speed, spin, phase }) => {
          pivot.rotation.z = phase + elapsed * speed;
          planet.rotation.y = elapsed * spin;
        });

        if (autoPilotRef.current) {
          const orbitAngle = elapsed * 0.045;
          const orbitRadius = 520;
          starCamera.position.set(
            Math.sin(orbitAngle) * orbitRadius,
            Math.sin(orbitAngle * 0.55) * 56,
            Math.cos(orbitAngle) * orbitRadius,
          );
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

        chunks.forEach((chunk) => {
          while (chunk.points.position.z - starCamera.position.z > 100) {
            chunk.points.position.z -= chunkSpan;
            reassignChunkGeneration(chunk, 1);
          }
          while (chunk.points.position.z - starCamera.position.z < -chunkSpan + 100) {
            chunk.points.position.z += chunkSpan;
            reassignChunkGeneration(chunk, -1);
          }
        });
        if (!autoPilotRef.current) {
          if (Math.abs(starCamera.position.z) > 10_000) {
            const depthOffset = starCamera.position.z;
            starCamera.position.z = 0;
            chunks.forEach(({ points }) => { points.position.z -= depthOffset; });
          }
          if (Math.abs(starCamera.position.x) > 300) {
            const horizontalOffset = starCamera.position.x;
            starCamera.position.x = 0;
            chunks.forEach(({ points }) => { points.position.x -= horizontalOffset; });
          }
          if (Math.abs(starCamera.position.y) > 180) {
            const verticalOffset = starCamera.position.y;
            starCamera.position.y = 0;
            chunks.forEach(({ points }) => { points.position.y -= verticalOffset; });
          }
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
        chunks.forEach(({ points }) => points.geometry.dispose());
        starMaterial.dispose();
        backgroundQuad.geometry.dispose();
        backgroundMaterial.dispose();
        renderer.dispose();
        chunksRef.current = [];
        cameraRef.current = null;
      };
    } catch (error) {
      console.error('Unable to initialize the cosmic scene:', error);
      setSceneError(true);
      backgroundQuad.geometry.dispose();
      backgroundMaterial.dispose();
    }
  }, [onClose]);

  const setFlightMode = (enabled: boolean) => {
    autoPilotRef.current = enabled;
    setAutoPilot(enabled);
    keysRef.current.clear();
  };

  const moveCamera = (direction: 'forward' | 'back' | 'left' | 'right' | 'up' | 'down') => {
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

  const displayedStars = Array.from(
    { length: Math.min(unlockedStars, 6) },
    (_, index) => unlockedStars - index,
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

      <aside className="absolute right-3 top-24 z-10 hidden max-h-[45vh] w-56 overflow-y-auto rounded-xl border border-white/15 bg-[#080d25]/70 p-3 backdrop-blur-md sm:block">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold">{labels.stars}</h2>
          <span className="text-[10px] text-cyan-100">{unlockedStars.toLocaleString()}</span>
        </div>
        {displayedStars.length ? (
          <ul className="space-y-1">
            {displayedStars.map((starId) => (
              <li key={starId}>
                <button
                  type="button"
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[11px] transition-colors hover:bg-white/10"
                  onClick={() => setSelectedStar({ id: starId, name: getStarName(starId), unlocked: true, x: 0, y: 0 })}
                >
                  <Sparkles className="h-3 w-3 shrink-0 text-amber-200" />
                  <span className="min-w-0 truncate">#{starId} · {getStarName(starId)}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[11px] text-slate-400">{labels.empty}</p>
        )}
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

      {selectedStar && (
        <div className="absolute bottom-28 left-3 z-10 max-w-[min(20rem,calc(100vw-1.5rem))] rounded-xl border border-cyan-100/20 bg-[#080d25]/75 px-3 py-2 text-[11px] backdrop-blur-md sm:bottom-24 sm:left-5">
          <div className="font-semibold text-cyan-50">#{selectedStar.id} · {selectedStar.name}</div>
          <div className={selectedStar.unlocked ? 'mt-1 text-amber-200' : 'mt-1 text-slate-400'}>
            {selectedStar.unlocked ? labels.unlocked : labels.locked}
          </div>
        </div>
      )}

      <footer className="absolute inset-x-0 bottom-0 z-10 flex flex-col items-center gap-3 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-end sm:justify-between sm:p-5">
        <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-white/15 bg-[#080d25]/75 p-1 backdrop-blur-md">
          <Button type="button" size="sm" variant={autoPilot ? 'default' : 'ghost'} className="h-8 px-3 text-xs" onClick={() => setFlightMode(true)}>
            <Play className="mr-1.5 h-3.5 w-3.5" />{labels.auto}
          </Button>
          <Button type="button" size="sm" variant={!autoPilot ? 'default' : 'ghost'} className="h-8 px-3 text-xs" onClick={() => setFlightMode(false)}>
            <Pause className="mr-1.5 h-3.5 w-3.5" />{labels.manual}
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