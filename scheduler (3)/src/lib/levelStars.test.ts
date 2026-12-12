import test from 'node:test';
import assert from 'node:assert/strict';

import { getLevelStar, LEVEL_STAR_THEMES, MAX_LEVEL_STAR } from './levelStars';

test('every level up to the cap grants a unique named star', () => {
  const stars = Array.from({ length: MAX_LEVEL_STAR }, (_, index) => getLevelStar(index + 1));
  assert.equal(stars.length, 100);
  assert.equal(new Set(stars.map((star) => star.name)).size, 100);
  assert.equal(new Set(stars.map((star) => star.nameEn)).size, 100);
  assert.equal(stars[0].themeId, 'start');
  assert.equal(stars[9].themeId, 'start');
  assert.equal(stars[10].themeId, 'focus');
  assert.equal(stars[98].themeId, 'guidance');
  assert.equal(stars[99].name, 'Sao Task2Goal');
  assert.equal(stars[99].themeId, 'task2goal');
});

test('all level star themes cover the full level range without gaps or overlaps', () => {
  let nextLevel = 1;
  for (const theme of LEVEL_STAR_THEMES) {
    assert.equal(theme.firstLevel, nextLevel);
    nextLevel = theme.lastLevel + 1;
  }
  assert.equal(nextLevel, MAX_LEVEL_STAR + 1);
});

test('level star lookup rejects levels outside the configured range', () => {
  assert.throws(() => getLevelStar(0), RangeError);
  assert.throws(() => getLevelStar(101), RangeError);
  assert.throws(() => getLevelStar(1.5), RangeError);
});
