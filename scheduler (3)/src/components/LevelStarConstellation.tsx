import type { LevelStarThemeId } from '../lib/levelStars';

export interface ConstellationShape {
  color: string;
  points: Array<[number, number]>;
  edges: Array<[number, number]>;
}

const CONSTELLATIONS: Record<LevelStarThemeId, ConstellationShape> = {
  start: {
    color: '#67e8f9',
    points: [[36, 210], [82, 180], [119, 142], [158, 158], [193, 103], [235, 82], [270, 38]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6]],
  },
  focus: {
    color: '#a5b4fc',
    points: [[45, 122], [92, 82], [150, 66], [208, 82], [255, 122], [208, 162], [150, 178], [92, 162], [150, 122]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 0], [1, 8], [3, 8], [5, 8], [7, 8]],
  },
  completion: {
    color: '#fbbf24',
    points: [[48, 158], [103, 210], [153, 160], [202, 106], [253, 56], [219, 194], [263, 219]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [2, 5], [5, 6]],
  },
  discipline: {
    color: '#c4b5fd',
    points: [[150, 40], [76, 222], [224, 222], [150, 124], [96, 155], [204, 155]],
    edges: [[0, 1], [1, 2], [2, 0], [0, 3], [1, 4], [4, 3], [3, 5], [5, 2]],
  },
  persistence: {
    color: '#86efac',
    points: [[35, 122], [72, 81], [112, 122], [150, 164], [188, 122], [228, 81], [266, 122], [228, 164], [188, 122], [112, 122], [72, 164]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 0]],
  },
  streak: {
    color: '#fb923c',
    points: [[150, 36], [105, 99], [128, 132], [88, 181], [122, 224], [176, 222], [215, 182], [174, 143], [181, 101]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 0], [2, 7]],
  },
  goal: {
    color: '#f472b6',
    points: [[38, 199], [86, 164], [126, 181], [164, 128], [203, 143], [251, 91], [234, 47], [251, 91], [279, 127]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [5, 7], [5, 8]],
  },
  breakthrough: {
    color: '#fda4af',
    points: [[150, 128], [150, 37], [202, 68], [242, 40], [212, 112], [280, 128], [220, 155], [250, 214], [180, 179], [150, 252], [120, 179], [49, 214], [80, 155], [20, 128], [88, 112], [58, 40], [98, 68]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [0, 5], [5, 6], [6, 7], [7, 8], [8, 0], [0, 9], [9, 10], [10, 11], [11, 12], [12, 0], [0, 13], [13, 14], [14, 15], [15, 16], [16, 0]],
  },
  inspiration: {
    color: '#c4b5fd',
    points: [[150, 125], [92, 92], [51, 52], [207, 89], [255, 51], [210, 165], [262, 205], [93, 164], [47, 208], [150, 223]],
    edges: [[0, 1], [1, 2], [0, 3], [3, 4], [0, 5], [5, 6], [0, 7], [7, 8], [0, 9]],
  },
  guidance: {
    color: '#fde68a',
    points: [[150, 34], [150, 96], [205, 124], [267, 124], [205, 151], [150, 181], [95, 151], [33, 124], [95, 96], [150, 124]],
    edges: [[0, 1], [1, 2], [2, 3], [2, 4], [4, 5], [5, 6], [6, 7], [6, 8], [8, 1], [1, 9], [9, 5]],
  },
  task2goal: {
    color: '#fcd34d',
    points: [[150, 27], [187, 105], [273, 113], [209, 166], [226, 251], [150, 208], [74, 251], [91, 166], [27, 113], [113, 105], [150, 127]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 0], [1, 10], [3, 10], [5, 10], [7, 10], [9, 10]],
  },
};

export const getLevelStarConstellationShape = (themeId: LevelStarThemeId) => CONSTELLATIONS[themeId];

interface LevelStarConstellationProps {
  themeId: LevelStarThemeId;
  title: string;
  className?: string;
}

export function LevelStarConstellation({ themeId, title, className }: LevelStarConstellationProps) {
  const shape = getLevelStarConstellationShape(themeId);

  return (
    <svg
      viewBox="0 0 300 260"
      role="img"
      aria-label={`${title} constellation`}
      className={className}
    >
      <defs>
        <radialGradient id={`constellation-bg-${themeId}`} cx="50%" cy="48%" r="65%">
          <stop offset="0%" stopColor={shape.color} stopOpacity="0.22" />
          <stop offset="100%" stopColor="#030615" stopOpacity="0" />
        </radialGradient>
        <filter id={`constellation-glow-${themeId}`} x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <rect width="300" height="260" rx="18" fill={`url(#constellation-bg-${themeId})`} />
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
          <circle cx={x} cy={y} r={index === 0 ? 8 : 5} fill={shape.color} opacity="0.15" filter={`url(#constellation-glow-${themeId})`} />
          <circle cx={x} cy={y} r={index === 0 ? 3.2 : 2.2} fill="#fff" />
        </g>
      ))}
    </svg>
  );
}
