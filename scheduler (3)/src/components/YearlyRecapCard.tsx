import * as React from 'react';
import { toPng } from 'html-to-image';
import { format } from 'date-fns';
import { enUS, vi } from 'date-fns/locale';
import { Download, Share2, Sparkles, Trophy } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { translations, type TranslationKey } from '../lib/i18n';
import type { Language } from '../types';
import type { YearlyRecap } from '../lib/yearlyRecap';

interface YearlyRecapCardProps {
  recap: YearlyRecap;
  language: Language;
}

const translate = (
  language: Language,
  key: TranslationKey,
  replacements: Record<string, string> = {},
) => {
  let text: string = translations[language][key] ?? translations.en[key] ?? key;
  Object.entries(replacements).forEach(([name, value]) => {
    text = text.replaceAll(`{${name}}`, value);
  });
  return text;
};

export function YearlyRecapCard({ recap, language }: YearlyRecapCardProps) {
  const cardRef = React.useRef<HTMLDivElement>(null);
  const [isPreparingImage, setIsPreparingImage] = React.useState(false);
  const locale = language === 'vi' ? vi : enUS;
  const t = (key: TranslationKey, replacements?: Record<string, string>) => translate(language, key, replacements);
  const bestMonthLabel = recap.bestMonth
    ? format(new Date(recap.year, recap.bestMonth - 1, 1), 'MMMM', { locale })
    : t('annualRecapNoMonth');
  const encouragementKey = recap.completedTasks === 0
    ? 'annualRecapNoTasks'
    : recap.completionRate >= 80
      ? 'annualRecapHighRate'
      : 'annualRecapKeepGoing';

  const createRecapImage = async () => {
    if (!cardRef.current) throw new Error('Yearly recap card is unavailable');
    const imageUrl = await toPng(cardRef.current, {
      pixelRatio: 2,
      cacheBust: true,
      backgroundColor: '#102a24',
    });
    const imageBlob = await (await fetch(imageUrl)).blob();
    const filename = `task2goal-year-${recap.year}.png`;
    const file = new File([imageBlob], filename, { type: 'image/png' });
    return { imageBlob, filename, file };
  };

  const downloadRecapImage = (imageBlob: Blob, filename: string) => {
    const objectUrl = URL.createObjectURL(imageBlob);
    const downloadLink = document.createElement('a');
    downloadLink.href = objectUrl;
    downloadLink.download = filename;
    downloadLink.click();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  };

  const handleShare = async () => {
    if (!cardRef.current || isPreparingImage) return;
    setIsPreparingImage(true);

    try {
      const { imageBlob, filename, file } = await createRecapImage();

      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: t('annualRecapShareTitle', { year: String(recap.year) }),
            text: t('annualRecapShareText'),
          });
          return;
        } catch (error) {
          if (error instanceof DOMException && error.name === 'AbortError') return;
          console.warn('Unable to open the native share sheet for the yearly recap:', error);
        }
      }

      downloadRecapImage(imageBlob, filename);
      toast.info(t('annualRecapDownloaded'));
    } catch (error) {
      console.error('Unable to create the yearly recap image:', error);
      toast.error(t('annualRecapShareError'));
    } finally {
      setIsPreparingImage(false);
    }
  };

  const handleDownload = async () => {
    if (!cardRef.current || isPreparingImage) return;
    setIsPreparingImage(true);

    try {
      const { imageBlob, filename } = await createRecapImage();
      downloadRecapImage(imageBlob, filename);
      toast.info(t('annualRecapDownloaded'));
    } catch (error) {
      console.error('Unable to download the yearly recap image:', error);
      toast.error(t('annualRecapShareError'));
    } finally {
      setIsPreparingImage(false);
    }
  };

  const stats = [
    {
      label: t('annualCompletedTasks'),
      value: String(recap.completedTasks),
      detail: t('annualTasksPlanned', { count: String(recap.totalTasks) }),
    },
    {
      label: t('annualCompletionRate'),
      value: `${recap.completionRate}%`,
      detail: t('annualTasksCompletedOf', {
        completed: String(recap.completedTasks),
        total: String(recap.totalTasks),
      }),
    },
    {
      label: t('annualProductiveDays'),
      value: String(recap.productiveDays),
      detail: t('annualActiveWeeks', { count: String(recap.activeWeeks) }),
    },
    {
      label: t('annualLongestStreak'),
      value: String(recap.longestStreak),
      detail: t('streakDays'),
    },
  ];

  return (
    <section className="mb-5 space-y-3">
      <div
        ref={cardRef}
        className="relative isolate overflow-hidden rounded-2xl border border-emerald-100/20 bg-gradient-to-br from-slate-950 via-emerald-950 to-emerald-800 p-5 text-white shadow-xl sm:p-7"
      >
        <div className="pointer-events-none absolute -right-20 -top-24 -z-10 h-64 w-64 rounded-full bg-emerald-300/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 -left-16 -z-10 h-64 w-64 rounded-full bg-amber-300/10 blur-3xl" />
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src="/task2goal-app-icon.png"
              alt="Task2Goal"
              className="h-11 w-11 shrink-0 rounded-xl bg-white p-1 object-contain"
            />
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-emerald-100">
                Task2Goal
              </p>
              <p className="mt-1 text-xs font-semibold text-emerald-100/75">
                From Tasks to Goals
              </p>
            </div>
          </div>
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-amber-100/20 bg-amber-200/10 text-amber-200">
            <Trophy className="h-6 w-6" />
          </div>
        </div>

        <div className="mt-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-emerald-200">
            {t('annualRecapEyebrow')}
          </p>
          <h3 className="mt-1 break-words text-2xl font-black leading-tight tracking-tight sm:text-3xl">
            {t('annualRecapTitle')}
          </h3>
          <p className="mt-1 text-sm text-emerald-100/80">{recap.year}</p>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
          {stats.map(({ label, value, detail }) => (
            <div key={label} className="flex h-full min-h-[148px] min-w-0 flex-col rounded-xl border border-white/10 bg-white/[0.07] p-3 text-center sm:min-h-[160px] sm:p-4">
              <p className="flex h-12 shrink-0 items-center justify-center text-[10px] font-semibold leading-snug text-emerald-100/75 sm:text-xs">{label}</p>
              <p className="mt-2 break-words text-2xl font-black leading-none tracking-tight sm:text-3xl">{value}</p>
              <p className="mt-auto min-w-0 break-words pt-2 text-[10px] leading-snug text-white/70 sm:text-xs">{detail}</p>
            </div>
          ))}
        </div>

        <div className="mt-3 flex flex-col gap-3 rounded-xl border border-amber-100/15 bg-amber-100/[0.07] p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-200">
              <Sparkles className="h-3.5 w-3.5" />
              {t('annualBestMonth')}
            </p>
            <p className="mt-1 flex flex-wrap items-baseline gap-x-2 font-bold">
              <span>{bestMonthLabel}</span>
              {recap.bestMonth && (
                <span className="text-sm font-medium text-white/70">
                  {t('annualMonthTasks', { count: String(recap.bestMonthTasks) })}
                </span>
              )}
            </p>
          </div>
          <p className="max-w-md text-xs leading-relaxed text-emerald-50/85 sm:text-right">
            {t(encouragementKey)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => void handleDownload()} disabled={isPreparingImage} className="gap-2">
          <Download className="h-4 w-4" />
          {t('annualRecapDownloadButton')}
        </Button>
        <Button type="button" onClick={() => void handleShare()} disabled={isPreparingImage} className="gap-2">
          <Share2 className="h-4 w-4" />
          {isPreparingImage ? t('annualRecapPreparing') : t('annualRecapShareButton')}
        </Button>
      </div>
    </section>
  );
}
