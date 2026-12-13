import test from 'node:test';
import assert from 'node:assert/strict';

import { countUnlockedStars, getCatLevel, getCatLevelProgress, getCatLevelProgressDetails, getStarIdAtOffset, getStarName, getTaskStarPosition, getTaskStarSizeScale } from './cosmicProgress';
import type { Plan } from '../types';

const plan = (id: string, color: Plan['color'], overrides: Partial<Plan> = {}): Plan => ({
  id,
  title: id,
  date: '2026-12-11',
  startHour: 10,
  duration: 1,
  color,
  ...overrides,
});

test('cat level starts at one and reaches one hundred at exactly three thousand tasks', () => {
  assert.equal(getCatLevel(0), 1);
  assert.equal(getCatLevel(3_000), 100);
  assert.equal(getCatLevel(10_000), 100);
  assert.equal(getCatLevel(-1), 1);
});

test('level progress stays within the current level and completes at the cap', () => {
  assert.equal(getCatLevelProgress(0), 0);
  assert.ok(getCatLevelProgress(100) > 0);
  assert.equal(getCatLevelProgress(3_000), 1);
});

test('level experience reports current progress and required stars for each level', () => {
  assert.deepEqual(getCatLevelProgressDetails(0), { current: 0, required: 31, maxed: false });
  assert.deepEqual(getCatLevelProgressDetails(30), { current: 30, required: 31, maxed: false });
  assert.deepEqual(getCatLevelProgressDetails(31), { current: 0, required: 30, maxed: false });
  assert.deepEqual(getCatLevelProgressDetails(3_000), { current: 0, required: 0, maxed: true });
});

test('star names are stable, unique by ID, and cover the full catalog range', () => {
  assert.equal(getStarName(1), getStarName(1));
  assert.notEqual(getStarName(1), getStarName(2));
  assert.match(getStarName(999_999), /^Sao /);
  assert.doesNotMatch(getStarName(1), /\d/);
  assert.doesNotMatch(getStarName(999_999), /\d/);
  assert.throws(() => getStarName(1_000_000), RangeError);
});

test('full star catalog contains no duplicate names', () => {
  const names = new Set<string>();
  for (let starId = 1; starId <= 999_999; starId++) {
    const name = getStarName(starId);
    assert.doesNotMatch(name, /\d/);
    names.add(name);
  }
  assert.equal(names.size, 999_999);
});

test('star IDs wrap across the catalog boundary without leaving the valid range', () => {
  assert.equal(getStarIdAtOffset(999_998, 0), 999_998);
  assert.equal(getStarIdAtOffset(999_998, 1), 999_999);
  assert.equal(getStarIdAtOffset(999_998, 2), 1);
  assert.equal(getStarIdAtOffset(1, -1), 999_999);
});

test('task star sizes are deterministic with subtle small, medium, and standout tiers', () => {
  const scales = Array.from({ length: 128 }, (_, index) => getTaskStarSizeScale(index + 1));
  assert.equal(getTaskStarSizeScale(1), getTaskStarSizeScale(1));
  assert.ok(scales.includes(0.82));
  assert.ok(scales.includes(1.12));
  assert.ok(scales.includes(1.55));
  assert.throws(() => getTaskStarSizeScale(1_000_000), RangeError);
});

test('task star positions are deterministic and spread in 3D around the solar system', () => {
  const firstPosition = getTaskStarPosition(1);
  assert.deepEqual(getTaskStarPosition(1), firstPosition);
  assert.notDeepEqual(getTaskStarPosition(2), firstPosition);
  assert.ok(firstPosition.every(Number.isFinite));
  assert.ok(Math.hypot(...firstPosition) > 650);
  assert.ok(Math.hypot(...firstPosition) < 800);
  assert.ok(Math.hypot(...getTaskStarPosition(999_999)) < 2_200);

  const firstStars = Array.from({ length: 128 }, (_, index) => getTaskStarPosition(index + 1));
  const occupiedOctants = new Set(firstStars.map(([x, y, z]) => `${x < 0}:${y < 0}:${z < 0}`));
  assert.equal(occupiedOctants.size, 8);
  assert.ok(firstStars.some(([, , z]) => z < 0));
  assert.ok(firstStars.some(([, , z]) => z > 0));
  const earlyLayer = firstStars.map((position) => Math.hypot(...position));
  const laterLayer = Array.from({ length: 128 }, (_, index) => getTaskStarPosition(index + 3_000));
  assert.ok(Math.max(...laterLayer.map((position) => Math.hypot(...position))) > Math.max(...earlyLayer));
  assert.ok(Math.max(...laterLayer.map(([, , z]) => Math.abs(z))) > Math.max(...firstStars.map(([, , z]) => Math.abs(z))));
  assert.throws(() => getTaskStarPosition(0), RangeError);
});

test('each completed task unlocks one star, while duplicate and deleted plans do not count', () => {
  const plans = [
    plan('one', 'green'),
    plan('one', 'green'),
    plan('two', 'blue', { cosmicStarAwardedAt: '2026-12-11T12:00:00.000Z' }),
    plan('three', 'green', { deletedAt: '2026-12-11T12:00:00.000Z' }),
    plan('four', 'yellow'),
  ];
  assert.equal(countUnlockedStars(plans), 2);
});