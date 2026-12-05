import * as React from 'react';
import { formatDistanceToNow } from 'date-fns';
import { enUS, vi } from 'date-fns/locale';
import { ChevronRight, Newspaper } from 'lucide-react';
import { Card, CardContent, CardTitle } from '@/components/ui/card';
import { translations } from '../lib/i18n';
import { selectDiverseNews } from '../lib/news';
import type { Language } from '../types';

type NewsCategory = 'domestic' | 'international';

type NewsArticle = {
  id: string;
  title: string;
  summary: string;
  link: string;
  pubDate: string | null;
  source: string;
  category: NewsCategory;
  thumbnail: string | null;
};

const REFRESH_INTERVAL_MS = 30 * 60 * 1000;

function isNewsArticle(value: unknown): value is NewsArticle {
  if (!value || typeof value !== 'object') return false;
  const article = value as Record<string, unknown>;
  return typeof article.id === 'string'
    && typeof article.title === 'string'
    && typeof article.summary === 'string'
    && typeof article.link === 'string'
    && (typeof article.pubDate === 'string' || article.pubDate === null)
    && typeof article.source === 'string'
    && (article.category === 'domestic' || article.category === 'international')
    && (typeof article.thumbnail === 'string' || article.thumbnail === null);
}

export function NewsPanel({
  language,
  hidden = false,
  onDismiss,
  onReopen,
}: {
  language: Language;
  hidden?: boolean;
  onDismiss: () => void;
  onReopen: () => void;
}) {
  const [category, setCategory] = React.useState<NewsCategory>('domestic');
  const [isDismissed, setIsDismissed] = React.useState(false);
  const [articles, setArticles] = React.useState<NewsArticle[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState(false);
  const [hasPartialError, setHasPartialError] = React.useState(false);
  const requestRef = React.useRef<AbortController | null>(null);
  const t = React.useCallback((key: 'news' | 'domesticNews' | 'internationalNews' | 'loadingNews' | 'noNews' | 'newsLoadError' | 'newsPartialLoadError') => (
    translations[language][key]
  ), [language]);

  const loadNews = React.useCallback(async () => {
    if (requestRef.current) return;
    const controller = new AbortController();
    requestRef.current = controller;
    setIsLoading(true);
    try {
      const response = await fetch('/api/news', { cache: 'no-store', signal: controller.signal });
      if (!response.ok) throw new Error(`News request failed with status ${response.status}`);
      const payload: unknown = await response.json();
      if (!Array.isArray(payload) || !payload.every(isNewsArticle)) {
        throw new Error('News API returned an invalid response.');
      }
      setArticles(payload);
      setError(false);
      setHasPartialError(response.headers.get('X-News-Partial-Failure') === 'true');
    } catch (requestError) {
      if (!controller.signal.aborted) {
        console.error('Failed to load news:', requestError);
        setError(true);
        setHasPartialError(false);
      }
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        setIsLoading(false);
      }
    }
  }, []);

  React.useEffect(() => {
    void loadNews();
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') void loadNews();
    }, REFRESH_INTERVAL_MS);
    return () => {
      window.clearInterval(intervalId);
      requestRef.current?.abort();
    };
  }, [loadNews]);

  const visibleArticles = articles.filter((article) => article.category === category);
  if (hidden && !isDismissed) return null;

  return (
    <section
      aria-label={t('news')}
      className={`pointer-events-auto absolute right-full top-0 mr-3 ${isDismissed ? 'w-auto' : 'w-[min(26rem,calc(100vw-7rem))]'}`}
    >
      {isDismissed ? (
        <button
          type="button"
          aria-label={t('news')}
          title={t('news')}
          onClick={() => {
            setIsDismissed(false);
            onReopen();
          }}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-[#107C41] shadow-lg transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Newspaper className="h-5 w-5" />
        </button>
      ) : (
        <>
          <button
            type="button"
            aria-label={translations[language].close}
            title={translations[language].close}
            onClick={() => {
              setIsDismissed(true);
              onDismiss();
            }}
            className="absolute -left-7 top-1/2 z-10 flex h-8 w-7 -translate-y-1/2 items-center justify-center rounded-l-lg border border-r-0 border-border bg-card/95 text-muted-foreground shadow-lg transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <div className="flex max-h-[min(70vh,40rem)] min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card/95 p-3 text-card-foreground shadow-2xl backdrop-blur-md">
            <div className="mb-2 flex shrink-0 items-center gap-2">
              <Newspaper className="h-4 w-4 text-[#107C41]" />
              <h2 className="text-sm font-bold">{t('news')}</h2>
            </div>
            <div role="tablist" aria-label={t('news')} className="grid h-11 w-full shrink-0 grid-cols-2 gap-1 rounded-none border-b border-border bg-muted/50 p-1">
              {(['domestic', 'international'] as const).map((tabCategory) => (
                <button
                  key={tabCategory}
                  id={`news-tab-${tabCategory}`}
                  type="button"
                  role="tab"
                  aria-selected={category === tabCategory}
                  aria-controls="news-tabpanel"
                  onClick={() => setCategory(tabCategory)}
                  className={`h-full rounded-t-lg rounded-b-none border border-transparent text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    category === tabCategory
                      ? 'border-border border-b-card bg-card text-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {tabCategory === 'domestic' ? t('domesticNews') : t('internationalNews')}
                </button>
              ))}
            </div>
            <div
              id="news-tabpanel"
              role="tabpanel"
              aria-labelledby={`news-tab-${category}`}
              className="max-h-[min(56vh,32rem)] w-full min-w-0 space-y-2 overflow-x-hidden overflow-y-auto overscroll-contain p-1"
            >
              {error && (
                <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                  {t('newsLoadError')}
                </p>
              )}
              {hasPartialError && (
                <p role="status" className="rounded-lg border border-yellow-500/30 bg-yellow-500/5 px-3 py-2 text-xs text-muted-foreground">
                  {t('newsPartialLoadError')}
                </p>
              )}
              {isLoading && articles.length === 0 ? (
                <p className="py-5 text-center text-xs text-muted-foreground">{t('loadingNews')}</p>
              ) : visibleArticles.length === 0 ? (
                <p className="py-5 text-center text-xs text-muted-foreground">{t('noNews')}</p>
              ) : selectDiverseNews(visibleArticles, 6).map((article) => (
                <a
                  key={article.id}
                  href={article.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block w-full min-w-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Card
                    size="sm"
                    className="w-full min-w-0 flex-row gap-0 border-border/80 py-0 transition-colors hover:bg-muted/40"
                  >
                    {article.thumbnail && (
                      <img
                        src={article.thumbnail}
                        alt=""
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-16 w-20 shrink-0 self-stretch object-cover"
                        onError={(event) => {
                          event.currentTarget.style.display = 'none';
                        }}
                      />
                    )}
                    <CardContent className="min-w-0 flex-1 space-y-1 py-2.5">
                      <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                        <span className="font-semibold text-[#107C41]">{article.source}</span>
                        <span aria-hidden="true">·</span>
                        <time dateTime={article.pubDate ?? undefined}>
                          {article.pubDate
                            ? formatDistanceToNow(new Date(article.pubDate), {
                              addSuffix: true,
                              locale: language === 'vi' ? vi : enUS,
                            })
                            : '—'}
                        </time>
                      </div>
                      <CardTitle className="line-clamp-2 text-xs font-semibold leading-snug">
                        {article.title}
                      </CardTitle>
                      {article.summary && (
                        <p className="line-clamp-2 text-[11px] text-muted-foreground">{article.summary}</p>
                      )}
                    </CardContent>
                  </Card>
                </a>
              ))}
            </div>
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-1.5 top-5 h-3 w-3 rotate-45 border-r border-t border-border bg-card"
          />
        </>
      )}
    </section>
  );
}
