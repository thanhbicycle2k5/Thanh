import assert from 'node:assert/strict';
import test from 'node:test';
import { selectDiverseNews } from './news';

test('selects articles in source rotation while preserving each source order', () => {
  const articles = [
    { id: 'a1', source: 'Source A' },
    { id: 'a2', source: 'Source A' },
    { id: 'a3', source: 'Source A' },
    { id: 'a4', source: 'Source A' },
    { id: 'b1', source: 'Source B' },
    { id: 'b2', source: 'Source B' },
    { id: 'b3', source: 'Source B' },
  ];

  assert.deepEqual(
    selectDiverseNews(articles, 6).map((article) => article.id),
    ['a1', 'b1', 'a2', 'b2', 'a3', 'b3'],
  );
});

test('returns all available articles when other sources have fewer stories', () => {
  const articles = [
    { id: 'a1', source: 'Source A' },
    { id: 'b1', source: 'Source B' },
    { id: 'a2', source: 'Source A' },
  ];

  assert.deepEqual(
    selectDiverseNews(articles, 6).map((article) => article.id),
    ['a1', 'b1', 'a2'],
  );
});
