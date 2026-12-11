import type { Plan } from '../types';

export const MAX_COSMIC_STARS = 999_999;
export const MAX_CAT_LEVEL = 100;
export const TASKS_FOR_MAX_CAT_LEVEL = 3_000;

const STAR_MOTIFS = [
  'Gấu Trúc',
  'Hoa Hồng',
  'Bút Chì',
  'Cáo Bạc',
  'Mèo Ngọc',
  'Sứa Pha Lê',
  'Thuyền Giấy',
  'Đèn Lồng',
  'Rồng Mây',
  'Kẹo Bông',
  'Cá Voi',
  'Hạt Dẻ',
  'Bồ Công Anh',
  'Mặt Trăng',
  'Kỳ Lân',
  'Lá Bạc',
];

export const getCatLevel = (completedTaskCount: number) => {
  const taskCount = Number.isFinite(completedTaskCount)
    ? Math.max(0, Math.floor(completedTaskCount))
    : 0;
  return Math.min(
    MAX_CAT_LEVEL,
    1 + Math.floor((taskCount * (MAX_CAT_LEVEL - 1)) / TASKS_FOR_MAX_CAT_LEVEL),
  );
};

export const getCatLevelProgress = (completedTaskCount: number) => {
  const taskCount = Number.isFinite(completedTaskCount)
    ? Math.max(0, Math.floor(completedTaskCount))
    : 0;
  if (taskCount >= TASKS_FOR_MAX_CAT_LEVEL) return 1;

  const level = getCatLevel(taskCount);
  const levelStart = Math.ceil(((level - 1) * TASKS_FOR_MAX_CAT_LEVEL) / (MAX_CAT_LEVEL - 1));
  const nextLevelAt = Math.ceil((level * TASKS_FOR_MAX_CAT_LEVEL) / (MAX_CAT_LEVEL - 1));
  return (taskCount - levelStart) / (nextLevelAt - levelStart);
};

export const getStarName = (starId: number) => {
  if (!Number.isInteger(starId) || starId < 1 || starId > MAX_COSMIC_STARS) {
    throw new RangeError(`Star ID must be between 1 and ${MAX_COSMIC_STARS}`);
  }

  const zeroBasedId = starId - 1;
  const motif = STAR_MOTIFS[zeroBasedId % STAR_MOTIFS.length];
  const sequence = Math.floor(zeroBasedId / STAR_MOTIFS.length) + 1;
  return `Sao ${motif} ${String(sequence).padStart(4, '0')}`;
};

export const getStarIdAtOffset = (startId: number, offset: number) => {
  if (!Number.isInteger(startId) || startId < 1 || startId > MAX_COSMIC_STARS) {
    throw new RangeError(`Star ID must be between 1 and ${MAX_COSMIC_STARS}`);
  }
  if (!Number.isInteger(offset)) {
    throw new RangeError('Star offset must be an integer');
  }
  return (((startId - 1 + offset) % MAX_COSMIC_STARS) + MAX_COSMIC_STARS) % MAX_COSMIC_STARS + 1;
};

export const countUnlockedStars = (plans: Plan[]) => {
  const awardedPlanIds = new Set(
    plans
      .filter((plan) => !plan.deletedAt && (plan.color === 'green' || plan.cosmicStarAwardedAt))
      .map((plan) => plan.id),
  );
  return Math.min(awardedPlanIds.size, MAX_COSMIC_STARS);
};