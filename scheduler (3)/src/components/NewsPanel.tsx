import * as React from 'react';
import { formatDistanceToNow } from 'date-fns';
import { enUS, vi } from 'date-fns/locale';
import { Newspaper } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { translations } from '../lib/i18n';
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

export function NewsPanel({ language }: { language: Language }) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [category, setCategory] = React.useState<NewsCategory>('domestic');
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

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-9 w-9 shrink-0"
        onClick={() => setIsOpen(true)}
        title={t('news')}
        aria-label={t('news')}
      >
        <Newspaper className="h-4 w-4" />
      </Button>
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        {isOpen && (
          <DialogContent
            allowTouchScroll
            className="flex h-[min(82vh,48rem)] max-h-[calc(100dvh-2rem)] min-h-0 max-w-2xl flex-col gap-4 overflow-hidden bg-card dark:bg-card"
          >
            <DialogHeader className="shrink-0 pr-10">
              <DialogTitle className="flex items-center gap-2">
                <Newspaper className="h-5 w-5 text-[#107C41]" />
                {t('news')}
              </DialogTitle>
            </DialogHeader>
            <Tabs
              value={category}
              onValueChange={(value) => {
                if (value === 'domestic' || value === 'international') setCategory(value);
              }}
              className="min-h-0 flex-1 gap-3"
            >
              <div className="shrink-0">
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="domestic">{t('domesticNews')}</TabsTrigger>
                  <TabsTrigger value="international">{t('internationalNews')}</TabsTrigger>
                </TabsList>
              </div>
              {(['domestic', 'international'] as const).map((tabCategory) => (
                <TabsContent
                  key={tabCategory}
                  value={tabCategory}
                  className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain pr-1"
                >
                  {error && (
                    <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                      {t('newsLoadError')}
                    </p>
                  )}
                  {hasPartialError && (
                    <p role="status" className="rounded-lg border border-yellow-500/30 bg-yellow-500/5 px-3 py-2 text-sm text-muted-foreground">
                      {t('newsPartialLoadError')}
                    </p>
                  )}
                  {isLoading && articles.length === 0 ? (
                    <p className="py-8 text-center text-sm text-muted-foreground">{t('loadingNews')}</p>
                  ) : visibleArticles.length === 0 ? (
                    <p className="py-8 text-center text-sm text-muted-foreground">{t('noNews')}</p>
                  ) : visibleArticles.map((article) => (
                    <a
                      key={article.id}
                      href={article.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Card
                        size="sm"
                        className="flex-row gap-0 border-border/80 py-0 transition-colors hover:bg-muted/40"
                      >
                        {article.thumbnail && (
                          <img
                            src={article.thumbnail}
                            alt=""
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="h-24 w-28 shrink-0 self-stretch object-cover"
                            onError={(event) => {
                              event.currentTarget.style.display = 'none';
                            }}
                          />
                        )}
                        <CardContent className="min-w-0 flex-1 space-y-1.5 py-3">
                          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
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
                          <CardTitle className="line-clamp-2 text-sm font-semibold leading-snug">
                            {article.title}
                          </CardTitle>
                          {article.summary && (
                            <p className="line-clamp-2 text-xs text-muted-foreground">{article.summary}</p>
                          )}
                        </CardContent>
                      </Card>
                    </a>
                  ))}
                </TabsContent>
              ))}
            </Tabs>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
