import { getLevelStar, type LevelStarThemeId } from '../lib/levelStars';

export interface ConstellationShape {
  color: string;
  points: Array<[number, number]>;
  edges: Array<[number, number]>;
}

const CONSTELLATION_COLORS: Record<LevelStarThemeId, string> = {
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

export const getLevelStarConstellationShape = (level: number): ConstellationShape => {
  const star = getLevelStar(level);
  let seed = (level * 747_796_405 + 2_891_336_453) >>> 0;
  const random = () => {
    seed = (seed * 1_664_525 + 1_013_904_223) >>> 0;
    return seed / 4_294_967_296;
  };
  const pointCount = 6 + (level % 7);
  const points: Array<[number, number]> = [
    [150 + (random() - 0.5) * 14, 130 + (random() - 0.5) * 14],
  ];
  const outerPointCount = pointCount - 1;
  const angleOffset = random() * Math.PI * 2;

  for (let index = 0; index < outerPointCount; index++) {
    const angle = angleOffset
      + (index * Math.PI * 2) / outerPointCount
      + (random() - 0.5) * 0.26;
    const radius = 58 + random() * 62;
    points.push([
      150 + Math.cos(angle) * radius * 1.12,
      130 + Math.sin(angle) * radius * 0.84,
    ]);
  }

  const edges: Array<[number, number]> = [];
  const edgeKeys = new Set<string>();
  const addEdge = (from: number, to: number) => {
    if (from === to) return;
    const key = from < to ? `${from}:${to}` : `${to}:${from}`;
    if (edgeKeys.has(key)) return;
    edgeKeys.add(key);
    edges.push([from, to]);
  };

  const outerOrder = Array.from({ length: outerPointCount }, (_, index) => index + 1);
  for (let index = outerOrder.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(random() * (index + 1));
    [outerOrder[index], outerOrder[swapIndex]] = [outerOrder[swapIndex], outerOrder[index]];
  }
  for (let index = 1; index < outerOrder.length; index++) {
    addEdge(outerOrder[index - 1], outerOrder[index]);
  }
  if (level % 2 === 0) {
    addEdge(outerOrder[outerOrder.length - 1], outerOrder[0]);
  }

  const spokeCount = 2 + (level % Math.max(1, outerPointCount - 2));
  for (let index = 0; index < spokeCount; index++) {
    const pointIndex = 1 + Math.floor((index * outerPointCount) / spokeCount);
    addEdge(0, pointIndex);
  }
  for (let index = 0; index < level % 4; index++) {
    const from = 1 + Math.floor(random() * outerPointCount);
    const offset = 2 + Math.floor(random() * Math.max(1, outerPointCount - 2));
    const to = 1 + ((from - 1 + offset) % outerPointCount);
    addEdge(from, to);
  }

  return {
    color: CONSTELLATION_COLORS[star.themeId],
    points,
    edges,
  };
};

interface LevelStarConstellationProps {
  level: number;
  title: string;
  className?: string;
}

export function LevelStarConstellation({ level, title, className }: LevelStarConstellationProps) {
  const shape = getLevelStarConstellationShape(level);

  return (
    <svg
      viewBox="0 0 300 260"
      role="img"
      aria-label={`${title} constellation`}
      className={className}
    >
      <defs>
        <radialGradient id={`constellation-bg-${level}`} cx="50%" cy="48%" r="65%">
          <stop offset="0%" stopColor={shape.color} stopOpacity="0.22" />
          <stop offset="100%" stopColor="#030615" stopOpacity="0" />
        </radialGradient>
        <filter id={`constellation-glow-${level}`} x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <rect width="300" height="260" rx="18" fill={`url(#constellation-bg-${level})`} />
      {shape.edges.map(([from, to]) => (
        <line
          key={`${from}-${to}`}
          x1={shape.points[from][0]}
          y1={shape.points[from][1]}
          x2={shape.points[to][0]}
          y2={shape.points[to][1]}
          stroke={shape.color}
          strokeOpacity="0.68"
          strokeWidth="1.5"
        />
      ))}
      {shape.points.map(([x, y], index) => (
        <g key={`${x}-${y}`}>
          <circle cx={x} cy={y} r={index === 0 ? 8 : 5} fill={shape.color} opacity="0.15" filter={`url(#constellation-glow-${level})`} />
          <circle cx={x} cy={y} r={index === 0 ? 3.2 : 2.2} fill="#fff" />
        </g>
      ))}
    </svg>
  );
}
