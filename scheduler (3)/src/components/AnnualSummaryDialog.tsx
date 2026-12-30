import * as React from 'react';
import { addWeeks, format, getISOWeek, getISOWeekYear, isSameWeek, startOfWeek } from 'date-fns';
import { enUS, vi } from 'date-fns/locale';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { translations, type TranslationKey } from '../lib/i18n';
import { getYearlyRecap, getYearlyWeekStats, shouldShowYearlyRecap } from '../lib/yearlyRecap';
import type { Language, Plan } from '../types';
import { YearlyRecapCard } from './YearlyRecapCard';

interface AnnualSummaryDialogProps {
  open: boolean;
  initialYear: number;
  plans: Plan[];
  language: Language;
  noteSurfaceColor: string;
  onOpenChange: (open: boolean) => void;
  onSelectWeek: (weekStart: Date) => void;
}

const translate = (language: Language, key: TranslationKey, replacements: Record<string, string> = {}) => {
  let text = translations[language][key] ?? translations.en[key] ?? key;
  Object.entries(replacements).forEach(([name, value]) => {
    text = text.replaceAll(`{${name}}`, value);
  });
  return text;
};

export const AnnualSummaryDialog = React.memo(function AnnualSummaryDialog({
  open,
  initialYear,
  plans,
  language,
  noteSurfaceColor,
  onOpenChange,
  onSelectWeek,
}: AnnualSummaryDialogProps) {
  const [year, setYear] = React.useState(initialYear);
  const locale = language === 'vi' ? vi : enUS;
  const t = (key: TranslationKey, replacements?: Record<string, string>) => translate(language, key, replacements);
  const showRecap = shouldShowYearlyRecap(year);

  React.useEffect(() => {
    if (open) setYear(initialYear);
  }, [initialYear, open]);

  const weeks = React.useMemo(() => {
    const firstWeek = startOfWeek(new Date(year, 0, 4), { weekStartsOn: 1 });
    const lastWeek = startOfWeek(new Date(year, 11, 28), { weekStartsOn: 1 });
    return Array.from({ length: getISOWeek(lastWeek) }, (_, index) => addWeeks(firstWeek, index));
  }, [year]);
  const recap = React.useMemo(() => getYearlyRecap(plans, year), [plans, year]);
  const weekStats = React.useMemo(() => getYearlyWeekStats(plans, year), [plans, year]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <DialogContent
          allowTouchScroll
          className="max-w-4xl max-h-[min(80vh,calc(100dvh-2rem))] min-h-0 grid-rows-[auto_minmax(0,1fr)] overflow-hidden bg-card dark:bg-card"
        >
          <DialogHeader className="pr-10">
            <DialogTitle>{t('summaryYear')}</DialogTitle>
          </DialogHeader>
          <div className="relative min-h-0 overflow-hidden">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="absolute left-0 top-1/2 z-10 h-9 w-9 -translate-y-1/2 bg-card/90 shadow"
              aria-label={t('previousYear')}
              title={t('previousYear')}
              onClick={() => setYear((currentYear) => currentYear - 1)}
            >
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <div className="h-full min-h-0 overflow-y-auto overscroll-contain px-8 sm:px-10 [-webkit-overflow-scrolling:touch]">
              <h3 className="mb-2 text-sm font-bold text-muted-foreground">
                {t('yearLabel', { year: String(year) })}
              </h3>
              <div className="grid grid-cols-2 gap-2 md:grid-cols-4 lg:grid-cols-6">
                {weeks.map((weekStart) => {
                  const weekKey = format(weekStart, 'yyyy-MM-dd');
                  const stats = weekStats.get(weekKey);
                  const total = stats?.totalTasks ?? 0;
                  const completed = stats?.completedTasks ?? 0;
                  const ratio = total > 0 ? completed / total : 0;

                  return (
                    <button
                      type="button"
                      key={weekKey}
                      className={cn(
                        "rounded border border-border p-2 text-center transition-all hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        isSameWeek(weekStart, new Date(), { weekStartsOn: 1 }) ? "ring-2 ring-[#107C41]" : "",
                      )}
                      style={{ backgroundColor: noteSurfaceColor }}
                      onClick={() => onSelectWeek(weekStart)}
                    >
                      <p className="text-[10px] font-bold uppercase opacity-50">{t('week')} {getISOWeek(weekStart)}</p>
                      <div className="my-1 flex justify-center">
                        <div
                          className="relative flex h-8 w-8 items-center justify-center overflow-hidden rounded-full text-[10px] font-black"
                          style={{ background: `conic-gradient(#107C41 ${ratio * 360}deg, var(--chart-track) 0deg)` }}
                        >
                          <div className="z-10 flex h-6 w-6 items-center justify-center rounded-full" style={{ backgroundColor: noteSurfaceColor }}>
                            {Math.round(ratio * 100)}%
                          </div>
                        </div>
                      </div>
                      <p className="text-[9px] opacity-40">{format(weekStart, 'd/M', { locale })}</p>
                    </button>
                  );
                })}
              </div>
              {showRecap && <YearlyRecapCard recap={recap} language={language} />}
            </div>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="absolute right-0 top-1/2 z-10 h-9 w-9 -translate-y-1/2 bg-card/90 shadow"
              aria-label={t('nextYear')}
              title={t('nextYear')}
              onClick={() => setYear((currentYear) => currentYear + 1)}
            >
              <ChevronRight className="h-5 w-5" />
            </Button>
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
});
