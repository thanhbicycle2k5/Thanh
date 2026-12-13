import test from 'node:test';
import assert from 'node:assert/strict';

import { getLevelStarConstellationShape } from './LevelStarConstellation';
import { MAX_LEVEL_STAR } from '../lib/levelStars';

test('all one hundred levels have unique, stable constellation shapes', () => {
  const shapes = Array.from({ length: MAX_LEVEL_STAR }, (_, index) => (
    getLevelStarConstellationShape(index + 1)
  ));
  const signatures = shapes.map(({ points, edges }) => JSON.stringify({ points, edges }));

  assert.equal(new Set(signatures).size, MAX_LEVEL_STAR);
  shapes.forEach(({ points, edges }) => {
    assert.ok(points.length >= 6 && points.length <= 12);
    assert.ok(edges.length >= points.length - 1);
    edges.forEach(([from, to]) => {
      assert.ok(from >= 0 && from < points.length);
      assert.ok(to >= 0 && to < points.length);
      assert.notEqual(from, to);
    });
  });
  assert.deepEqual(getLevelStarConstellationShape(1), getLevelStarConstellationShape(1));
  assert.throws(() => getLevelStarConstellationShape(0), RangeError);
});
