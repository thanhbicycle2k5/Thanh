import test from 'node:test';
import assert from 'node:assert/strict';

import { getLevelStar, getLevelStarPosition, LEVEL_STAR_ORBIT_RADIUS, LEVEL_STAR_THEMES, MAX_LEVEL_STAR } from './levelStars';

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

test('level star positions are stable, evenly spread, and close to the solar system', () => {
  const positions = Array.from({ length: MAX_LEVEL_STAR }, (_, index) => getLevelStarPosition(index + 1));
  assert.deepEqual(getLevelStarPosition(1), positions[0]);
  assert.equal(new Set(positions.map((position) => position.join(','))).size, MAX_LEVEL_STAR);
  assert.ok(positions.every((position) => Math.abs(Math.hypot(...position) - LEVEL_STAR_ORBIT_RADIUS) < 1e-8));
  const firstLevels = positions.slice(0, 27);
  assert.ok(firstLevels.some(([x]) => x < 0) && firstLevels.some(([x]) => x > 0));
  assert.ok(firstLevels.some(([, y]) => y < 0) && firstLevels.some(([, y]) => y > 0));
  assert.ok(firstLevels.some(([, , z]) => z < 0) && firstLevels.some(([, , z]) => z > 0));
  assert.throws(() => getLevelStarPosition(0), RangeError);
});
