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
  'Ánh Bạc', 'Sắc Lam', 'Màu Ngọc', 'Ánh Vàng', 'Sắc Hồng', 'Màu Ngà', 'Ánh Tím', 'Sắc Lục',
  'Màu San Hô', 'Ánh Ngọc', 'Sắc Bình Minh', 'Màu Hoàng Hôn', 'Ánh Băng', 'Sắc Đại Dương', 'Màu Hoa Đào', 'Ánh Cực Quang',
  'Sắc Thiên Thanh', 'Màu Hổ Phách', 'Ánh Trăng', 'Sắc Mây', 'Màu Pha Lê', 'Ánh Lửa', 'Sắc Sương', 'Màu Thiên Hà',
  'Ánh Sao Mai', 'Sắc Lá Non', 'Màu Cánh Sen', 'Ánh San Hô', 'Sắc Mật Ong', 'Màu Bạc Hà', 'Ánh Bình Minh', 'Sắc Hoàng Kim',
];

const STAR_REALMS = [
  'Tinh Vân', 'Ngân Hà', 'Dải Ngân Hà', 'Thiên Hà', 'Vòm Trời', 'Cực Quang', 'Thái Dương', 'Nguyệt Cung',
  'Biển Sao', 'Đám Mây', 'Vùng Sáng', 'Cõi Mộng', 'Chòm Sao', 'Quỹ Đạo', 'Khoảng Không', 'Miền Xa',
  'Vườn Sao', 'Đảo Trời', 'Cung Trăng', 'Dòng Ngân', 'Miền Sương', 'Thung Lũng', 'Cánh Đồng', 'Bến Mây',
  'Rừng Ánh Sáng', 'Đỉnh Trời', 'Miền Cực Bắc', 'Miền Cực Nam', 'Cổng Trời', 'Đường Chân Trời', 'Vực Thẳm', 'Xứ Sở Mây',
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

export const countUnlockedStars = (plans: Plan[]) => {
  const awardedPlanIds = new Set(
    plans
      .filter((plan) => !plan.deletedAt && (plan.color === 'green' || plan.cosmicStarAwardedAt))
      .map((plan) => plan.id),
  );
  return Math.min(awardedPlanIds.size, MAX_COSMIC_STARS);
};