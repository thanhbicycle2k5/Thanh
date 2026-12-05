const assert = require('node:assert/strict');
const test = require('node:test');
const handler = require('./news');

function createResponse() {
  return {
    headers: {},
    setHeader(name, value) {
      this.headers[name] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(value) {
      this.body = value;
      return this;
    },
  };
}

const sampleFeed = `<?xml version="1.0"?>
<rss version="2.0"><channel><title>News</title><item>
  <title>Sample headline</title>
  <link>https://news.example/article</link>
  <description>A useful summary</description>
  <pubDate>Sat, 05 Dec 2026 10:00:00 GMT</pubDate>
  <enclosure url="https://news.example/image.jpg" type="image/jpeg"/>
</item></channel></rss>`;

test('aggregates and normalizes RSS items while retaining successful sources', async (context) => {
  const originalFetch = global.fetch;
  context.after(() => {
    global.fetch = originalFetch;
  });
  global.fetch = async (url) => {
    if (String(url).includes('tuoitre.vn')) throw new Error('feed unavailable');
    const feedUrl = new URL(String(url));
    const articleUrl = `https://news.example/${feedUrl.hostname}${feedUrl.pathname.replaceAll('/', '-')}`;
    return {
      ok: true,
      text: async () => sampleFeed.replace('https://news.example/article', articleUrl),
    };
  };

  const response = createResponse();
  await handler({ method: 'GET' }, response);

  assert.equal(response.statusCode, 200);
  assert.equal(response.headers['Cache-Control'], 'public, s-maxage=1800, stale-while-revalidate=300');
  assert.equal(response.headers['X-News-Partial-Failure'], 'true');
  assert.equal(response.body.length, 4);
  assert.deepEqual(
    Object.keys(response.body[0]),
    ['id', 'title', 'summary', 'link', 'pubDate', 'source', 'category', 'thumbnail'],
  );
  assert.equal(response.body[0].title, 'Sample headline');
  assert.equal(response.body[0].thumbnail, 'https://news.example/image.jpg');
  assert.ok(response.body.some((article) => article.category === 'domestic'));
  assert.ok(response.body.some((article) => article.category === 'international'));
  assert.deepEqual(
    response.body
      .filter((article) => article.category === 'international')
      .map((article) => article.source)
      .sort(),
    ['VTV', 'VnExpress'],
  );
});

test('rejects unsupported methods without fetching feeds', async () => {
  const response = createResponse();
  await handler({ method: 'POST' }, response);

  assert.equal(response.statusCode, 405);
  assert.deepEqual(response.body, { error: 'Method not allowed' });
  assert.equal(response.headers.Allow, 'GET');
});

test('returns an explicit error when every source fails', async (context) => {
  const originalFetch = global.fetch;
  context.after(() => {
    global.fetch = originalFetch;
  });
  global.fetch = async () => {
    throw new Error('offline');
  };

  const response = createResponse();
  await handler({ method: 'GET' }, response);

  assert.equal(response.statusCode, 502);
  assert.deepEqual(response.body, { error: 'All news sources are temporarily unavailable.' });
  assert.equal(response.headers['Cache-Control'], 'no-store');
});
