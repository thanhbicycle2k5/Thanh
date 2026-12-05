const crypto = require('node:crypto');
const Parser = require('rss-parser');

const FEEDS = [
  { url: 'https://vnexpress.net/rss/thoi-su.rss', source: 'VnExpress', category: 'domestic' },
  { url: 'https://tuoitre.vn/thoi-su.rss', source: 'Tuổi Trẻ', category: 'domestic' },
  { url: 'https://vtv.vn/rss/xa-hoi.rss', source: 'VTV', category: 'domestic' },
  { url: 'https://vnexpress.net/rss/the-gioi.rss', source: 'VnExpress', category: 'international' },
  { url: 'https://tuoitre.vn/the-gioi.rss', source: 'Tuổi Trẻ', category: 'international' },
  { url: 'https://vtv.vn/rss/the-gioi.rss', source: 'VTV', category: 'international' },
];

const parser = new Parser({
  customFields: {
    item: [
      ['media:content', 'mediaContent', { keepArray: true }],
      ['media:thumbnail', 'mediaThumbnail', { keepArray: true }],
    ],
  },
});

function safeUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : '';
  } catch {
    return '';
  }
}

function getMediaUrl(media) {
  if (!media || typeof media !== 'object') return '';
  return media.$?.url || media.url || '';
}

function getThumbnail(item) {
  const mediaUrls = [
    ...(Array.isArray(item.mediaThumbnail) ? item.mediaThumbnail : [item.mediaThumbnail]),
    ...(Array.isArray(item.mediaContent) ? item.mediaContent : [item.mediaContent]),
  ].map(getMediaUrl);
  const content = String(item.content || item.description || '');
  const imageFromHtml = content.match(/<img\b[^>]*\bsrc=["']([^"']+)["']/i)?.[1];
  return safeUrl(item.enclosure?.url) || safeUrl(mediaUrls.find(Boolean)) || safeUrl(imageFromHtml) || null;
}

function normalizeItem(item, feed) {
  const title = String(item.title || '').trim();
  const link = safeUrl(item.link);
  if (!title || !link) return null;

  const rawDate = item.isoDate || item.pubDate || '';
  const parsedDate = rawDate ? new Date(rawDate) : null;
  const pubDate = parsedDate && Number.isFinite(parsedDate.getTime()) ? parsedDate.toISOString() : null;
  const summary = String(item.contentSnippet || item.summary || item.description || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 360);

  return {
    id: crypto.createHash('sha256').update(link).digest('hex').slice(0, 24),
    title,
    summary,
    link,
    pubDate,
    source: feed.source,
    category: feed.category,
    thumbnail: getThumbnail(item),
  };
}

async function loadFeed(feed) {
  const response = await fetch(feed.url, {
    headers: { 'user-agent': 'Task2Goal News Aggregator/1.0' },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`RSS request failed with status ${response.status}`);
  const parsed = await parser.parseString(await response.text());
  return parsed.items.map((item) => normalizeItem(item, feed)).filter(Boolean);
}

module.exports = async function handler(request, response) {
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    response.setHeader('Cache-Control', 'no-store');
    return response.status(405).json({ error: 'Method not allowed' });
  }

  const results = await Promise.allSettled(FEEDS.map(loadFeed));
  const articles = [];
  const failedFeeds = [];
  results.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      articles.push(...result.value);
    } else {
      failedFeeds.push(FEEDS[index].source);
      console.error(`News RSS feed failed (${FEEDS[index].source}):`, result.reason);
    }
  });

  if (failedFeeds.length === FEEDS.length) {
    response.setHeader('Cache-Control', 'no-store');
    return response.status(502).json({ error: 'All news sources are temporarily unavailable.' });
  }

  const uniqueArticles = [...new Map(articles.map((article) => [article.id, article])).values()]
    .sort((left, right) => {
      if (!left.pubDate) return 1;
      if (!right.pubDate) return -1;
      return Date.parse(right.pubDate) - Date.parse(left.pubDate);
    });

  if (failedFeeds.length > 0) {
    response.setHeader('X-News-Partial-Failure', 'true');
  }
  response.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=300');
  return response.status(200).json(uniqueArticles);
};
