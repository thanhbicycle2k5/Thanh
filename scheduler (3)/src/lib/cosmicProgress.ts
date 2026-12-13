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
  'Chim Hạc',
  'Cánh Hoa',
  'Hà Mã',
  'Sơn Ca',
  'Viên Ngọc',
  'Tia Sáng',
  'Mây Hồng',
  'Nấm Xanh',
  'Hạt Sao',
  'Mặt Trời',
  'Cầu Vồng',
  'Bạch Tuộc',
  'Hổ Phách',
  'Khói Trắng',
  'Đá Quý',
  'Cá Chép',
];

const STAR_QUALITIES = [
  'Lấp Lánh', 'Dịu Êm', 'Rực Rỡ', 'Mộng Mơ', 'Lung Linh', 'Huyền Bí', 'Ấm Áp', 'Tinh Khôi',
  'Bao La', 'Yên Bình', 'Kỳ Diệu', 'Trong Trẻo', 'Bất Tận', 'Thanh Tú', 'Rạng Ngời', 'Tĩnh Lặng',
  'Lấp Ló', 'Hùng Vĩ', 'Mềm Mại', 'Tươi Sáng', 'Diệu Kỳ', 'Thuần Khiết', 'Lãng Du', 'Thơ Mộng',
  'Phiêu Du', 'Bừng Sáng', 'Ngân Nga', 'Mơ Màng', 'Lộng Lẫy', 'An Nhiên', 'Viễn Du', 'Sâu Thẳm',
];

const STAR_HUES = [
  'Bạc', 'Lam', 'Ngọc', 'Vàng', 'Hồng', 'Ngà', 'Tím', 'Lục',
  'San Hô', 'Bích', 'Bình Minh', 'Hoàng Hôn', 'Băng', 'Đại Dương', 'Hoa Đào', 'Cực Quang',
  'Thiên Thanh', 'Hổ Phách', 'Trăng', 'Mây', 'Pha Lê', 'Lửa', 'Sương', 'Thiên Hà',
  'Sao Mai', 'Lá Non', 'Cánh Sen', 'Cam', 'Mật Ong', 'Bạc Hà', 'Rêu', 'Hoàng Kim',
];

const STAR_REALMS = [
  'Nguyệt', 'Ngân Hà', 'Thiên Hà', 'Nhật', 'Vân', 'Thần', 'Quang', 'Trời',
  'Mây', 'Sao Mai', 'Sao Hôm', 'Cực Quang', 'Dải Ngân', 'Quỹ Đạo', 'Không Gian', 'Vũ Trụ',
  'Nguyệt Cung', 'Thái Dương', 'Tinh Tú', 'Sao Chổi', 'Hành Tinh', 'Chòm Sao', 'Bắc Đẩu', 'Nam Tào',
  'Cõi Mộng', 'Cõi Xa', 'Hư Không', 'Thiên Cung', 'Ngọc Hành', 'Vệ Nữ', 'Ngân', 'Cực Bắc',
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
  const details = getCatLevelProgressDetails(taskCount);
  return details.maxed ? 1 : details.current / details.required;
};

export const getCatLevelProgressDetails = (completedTaskCount: number) => {
  const taskCount = Number.isFinite(completedTaskCount)
    ? Math.max(0, Math.floor(completedTaskCount))
    : 0;
  const level = getCatLevel(taskCount);
  if (level >= MAX_CAT_LEVEL) {
    return { current: 0, required: 0, maxed: true };
  }

  const levelStart = Math.ceil(((level - 1) * TASKS_FOR_MAX_CAT_LEVEL) / (MAX_CAT_LEVEL - 1));
  const nextLevelAt = Math.ceil((level * TASKS_FOR_MAX_CAT_LEVEL) / (MAX_CAT_LEVEL - 1));
  const required = nextLevelAt - levelStart;
  return {
    current: Math.min(required, Math.max(0, taskCount - levelStart)),
    required,
    maxed: false,
  };
};

export const getStarName = (starId: number) => {
  if (!Number.isInteger(starId) || starId < 1 || starId > MAX_COSMIC_STARS) {
    throw new RangeError(`Star ID must be between 1 and ${MAX_COSMIC_STARS}`);
  }

  const zeroBasedId = starId - 1;
  const motif = STAR_MOTIFS[zeroBasedId % STAR_MOTIFS.length];
  const quality = STAR_QUALITIES[Math.floor(zeroBasedId / STAR_MOTIFS.length) % STAR_QUALITIES.length];
  const hue = STAR_HUES[Math.floor(zeroBasedId / (STAR_MOTIFS.length * STAR_QUALITIES.length)) % STAR_HUES.length];
  const realm = STAR_REALMS[Math.floor(zeroBasedId / (STAR_MOTIFS.length * STAR_QUALITIES.length * STAR_HUES.length)) % STAR_REALMS.length];
  return `Sao ${quality} ${motif} ${hue} ${realm}`;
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

export const getTaskStarPosition = (starId: number): [number, number, number] => {
  if (!Number.isInteger(starId) || starId < 1 || starId > MAX_COSMIC_STARS) {
    throw new RangeError(`Star ID must be between 1 and ${MAX_COSMIC_STARS}`);
  }

  let seed = (starId * 747_796_405 + 2_891_336_453) >>> 0;
  const random = () => {
    seed = (seed * 1_664_525 + 1_013_904_223) >>> 0;
    return seed / 4_294_967_296;
  };
  const expansion = 1 - Math.exp(-(starId - 1) / 4_000);
  const radius = 720 + 1_250 * expansion + (random() - 0.5) * 90;
  const arm = (starId - 1) % 3;
  const azimuth = arm * (Math.PI * 2 / 3) + radius * 0.0065 + (random() - 0.5) * 0.24;
  const depthRadius = 80 + (radius - 720) * 0.2;
  const depth = (random() * 2 - 1) * depthRadius;

  return [
    Math.cos(azimuth) * radius,
    Math.sin(azimuth) * radius,
    depth,
  ];
};

export const getTaskStarSizeScale = (starId: number) => {
  if (!Number.isInteger(starId) || starId < 1 || starId > MAX_COSMIC_STARS) {
    throw new RangeError(`Star ID must be between 1 and ${MAX_COSMIC_STARS}`);
  }

  let seed = (starId * 2_269_544_779 + 1_234_567) >>> 0;
  seed = (seed * 1_664_525 + 1_013_904_223) >>> 0;
  const variation = seed / 4_294_967_296;
  if (variation < 0.72) return 0.82;
  if (variation < 0.96) return 1.12;
  return 1.55;
};

export const countUnlockedStars = (plans: Plan[]) => {
  const awardedPlanIds = new Set(
    plans
      .filter((plan) => !plan.deletedAt && (plan.color === 'green' || plan.cosmicStarAwardedAt))
      .map((plan) => plan.id),
  );
  return Math.min(awardedPlanIds.size, MAX_COSMIC_STARS);
};