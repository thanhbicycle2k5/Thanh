export const MAX_LEVEL_STAR = 100;
export const LEVEL_STAR_ORBIT_RADIUS = 460;

const LEVEL_STAR_VARIANTS = [
  { vi: 'Mầm', en: 'Seed' },
  { vi: 'Chồi', en: 'Sprout' },
  { vi: 'Nảy Lộc', en: 'Bloom' },
  { vi: 'Bừng Sáng', en: 'Glow' },
  { vi: 'Vươn Cao', en: 'Rise' },
  { vi: 'Lan Tỏa', en: 'Radiance' },
  { vi: 'Rực Rỡ', en: 'Brilliance' },
  { vi: 'Tỏa Sáng', en: 'Shine' },
  { vi: 'Thăng Hoa', en: 'Flourish' },
  { vi: 'Tỏa Rạng', en: 'Ascend' },
] as const;

export const LEVEL_STAR_THEMES = [
  { id: 'start', name: 'Sao Khởi Đầu', nameEn: 'First Step Star', firstLevel: 1, lastLevel: 10 },
  { id: 'focus', name: 'Sao Tập Trung', nameEn: 'Focus Star', firstLevel: 11, lastLevel: 20 },
  { id: 'completion', name: 'Sao Hoàn Thành', nameEn: 'Completion Star', firstLevel: 21, lastLevel: 30 },
  { id: 'discipline', name: 'Sao Kỷ Luật', nameEn: 'Discipline Star', firstLevel: 31, lastLevel: 40 },
  { id: 'persistence', name: 'Sao Bền Bỉ', nameEn: 'Persistence Star', firstLevel: 41, lastLevel: 50 },
  { id: 'streak', name: 'Sao Chuỗi Ngày', nameEn: 'Streak Star', firstLevel: 51, lastLevel: 60 },
  { id: 'goal', name: 'Sao Mục Tiêu', nameEn: 'Goal Star', firstLevel: 61, lastLevel: 70 },
  { id: 'breakthrough', name: 'Sao Bứt Phá', nameEn: 'Breakthrough Star', firstLevel: 71, lastLevel: 80 },
  { id: 'inspiration', name: 'Sao Truyền Cảm Hứng', nameEn: 'Inspiration Star', firstLevel: 81, lastLevel: 90 },
  { id: 'guidance', name: 'Sao Dẫn Lối', nameEn: 'Guiding Star', firstLevel: 91, lastLevel: 99 },
  { id: 'task2goal', name: 'Sao Task2Goal', nameEn: 'Task2Goal Star', firstLevel: 100, lastLevel: 100 },
] as const;

export type LevelStarThemeId = (typeof LEVEL_STAR_THEMES)[number]['id'];

export interface LevelStar {
  level: number;
  name: string;
  nameEn: string;
  themeId: LevelStarThemeId;
  themeName: string;
  themeNameEn: string;
}

export const getLevelStar = (level: number): LevelStar => {
  if (!Number.isInteger(level) || level < 1 || level > MAX_LEVEL_STAR) {
    throw new RangeError(`Level star must be between 1 and ${MAX_LEVEL_STAR}`);
  }

  const theme = LEVEL_STAR_THEMES.find(({ firstLevel, lastLevel }) => level >= firstLevel && level <= lastLevel);
  if (!theme) throw new RangeError(`No level star theme exists for level ${level}`);

  const variant = LEVEL_STAR_VARIANTS[(level - theme.firstLevel) % LEVEL_STAR_VARIANTS.length];
  return {
    level,
    name: level === MAX_LEVEL_STAR ? theme.name : `${theme.name} ${variant.vi}`,
    nameEn: level === MAX_LEVEL_STAR ? theme.nameEn : `${theme.nameEn} ${variant.en}`,
    themeId: theme.id,
    themeName: theme.name,
    themeNameEn: theme.nameEn,
  };
};

export const getLevelStarPosition = (level: number): [number, number, number] => {
  if (!Number.isInteger(level) || level < 1 || level > MAX_LEVEL_STAR) {
    throw new RangeError(`Level star position must be between 1 and ${MAX_LEVEL_STAR}`);
  }

  const index = level - 1;
  const verticalFraction = ((index + 0.5) * 0.6180339887498949) % 1;
  const vertical = 1 - 2 * verticalFraction;
  const horizontalRadius = Math.sqrt(1 - vertical * vertical) * LEVEL_STAR_ORBIT_RADIUS;
  const angle = index * Math.PI * (3 - Math.sqrt(5));

  return [
    Math.cos(angle) * horizontalRadius,
    vertical * LEVEL_STAR_ORBIT_RADIUS,
    Math.sin(angle) * horizontalRadius,
  ];
};
