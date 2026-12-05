import { HEALTH_TIPS, type HealthTip } from './healthTipsData';

const STORAGE_KEY = 'chronos_health_tips';

export interface HealthTipsStorage {
  default: Record<string, string[]>;
  custom: Record<string, string[]>;
  lastUpdated: number;
}

const emptyStorage = (): HealthTipsStorage => ({
  default: { en: [], vi: [] },
  custom: { en: [], vi: [] },
  lastUpdated: Date.now(),
});

const normalizeTip = (tip: string) => tip
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

export const healthTipsManager = {
  getAllTips: (lang: string = 'en'): HealthTip[] => {
    const stored = healthTipsManager.getStoredTips();
    const langKey = lang === 'vi' ? 'vi' : 'en';
    const customTips = stored.custom[langKey] || [];
    const seenTips = new Set(HEALTH_TIPS.map((tip) => normalizeTip(tip[langKey])));
    const uniqueCustomTips = customTips.filter((text) => {
      const normalized = normalizeTip(text);
      if (!normalized || seenTips.has(normalized)) return false;
      seenTips.add(normalized);
      return true;
    });

    return [
      ...HEALTH_TIPS,
      ...uniqueCustomTips.map((text) => ({
        en: langKey === 'en' ? text : '',
        vi: langKey === 'vi' ? text : '',
        source: 'Community',
        url: '',
        sourceLabel: 'Community',
        sourceUrl: '',
      })),
    ];
  },
  getStoredTips: (): HealthTipsStorage => {
    try {
      const data = localStorage.getItem(STORAGE_KEY);
      if (!data) return emptyStorage();
      const parsed = JSON.parse(data) as Partial<HealthTipsStorage>;
      return {
        default: parsed.default ?? {},
        custom: parsed.custom ?? {},
        lastUpdated: parsed.lastUpdated ?? Date.now(),
      };
    } catch (error) {
      console.error('Failed to load health tips', error);
      return emptyStorage();
    }
  },
  addNewTips: (newTips: string[], lang: string = 'en'): void => {
    const stored = healthTipsManager.getStoredTips();
    const langKey = lang === 'vi' ? 'vi' : 'en';
    const builtInTips = HEALTH_TIPS.map((tip) => normalizeTip(tip[langKey]));
    const customTips = stored.custom[langKey] || [];
    const allExisting = new Set([...builtInTips, ...customTips.map(normalizeTip)]);
    const uniqueNewTips = newTips.filter((tip) => {
      const normalized = normalizeTip(tip);
      if (!normalized || allExisting.has(normalized)) return false;
      allExisting.add(normalized);
      return true;
    });

    stored.custom[langKey] = [...customTips, ...uniqueNewTips];
    stored.lastUpdated = Date.now();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  },
  fetchExternalTips: async (lang: string = 'en', limit: number = 5): Promise<string[]> => {
    if (!navigator.onLine) throw new Error('No internet connection');
    const langKey = lang === 'vi' ? 'vi' : 'en';
    return HEALTH_TIPS
      .map((tip) => tip[langKey])
      .sort(() => Math.random() - 0.5)
      .slice(0, Math.max(0, limit));
  },
  addExternalTips: async (lang: string = 'en', limit: number = 5): Promise<string[]> => {
    const tips = await healthTipsManager.fetchExternalTips(lang, limit);
    healthTipsManager.addNewTips(tips, lang);
    return tips;
  },
  resetToDefault: (): void => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(emptyStorage()));
  },
};
