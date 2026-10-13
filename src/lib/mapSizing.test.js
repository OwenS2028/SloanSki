// Tests for map dot sizing. Run with: npm test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dotRadii, BASE, MAX } from './mapSizing.js';

// True if any dot's center sits inside another dot (ignoring pairs closer than 2 * BASE).
function someCenterHidden(points, radii) {
  for (let i = 0; i < points.length; i++) {
    for (let j = 0; j < points.length; j++) {
      if (i === j) continue;
      const d = Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y);
      if (d >= 2 * BASE && d < radii[j]) return true;
    }
  }
  return false;
}

test('far-apart dots get the full design size', () => {
  const points = [{ x: 0, y: 0, score: 1 }, { x: 200, y: 0, score: 0.5 }];
  const r = dotRadii(points);
  assert.equal(r[0], MAX);
  assert.equal(r[1], BASE + 0.5 * (MAX - BASE));
});

test('close dots shrink so neither hides the other', () => {
  const points = [{ x: 0, y: 0, score: 1 }, { x: 14, y: 0, score: 1 }, { x: 40, y: 10, score: 0.2 }];
  const r = dotRadii(points);
  assert.ok(r[0] < MAX, 'shrank');
  assert.equal(someCenterHidden(points, r), false);
});

test('bigger scores still get bigger dots after shrinking', () => {
  const points = [{ x: 0, y: 0, score: 1 }, { x: 15, y: 0, score: 0.3 }];
  const [big, small] = dotRadii(points);
  assert.ok(big > small);
});

test('a pair too close to separate does not force every dot to the minimum', () => {
  const points = [{ x: 0, y: 0, score: 1 }, { x: 3, y: 0, score: 1 }, { x: 300, y: 300, score: 1 }];
  assert.equal(dotRadii(points)[2], MAX);
});

test('a resort with score 0 gets the smallest dot', () => {
  assert.equal(dotRadii([{ x: 0, y: 0, score: 0 }])[0], BASE);
});

test('a badge (minR) gets the same clearance as a dot', () => {
  // The middle point carries a 9px badge; dots must not cover its center, and it must not cover theirs.
  const points = [{ x: 0, y: 0, score: 1 }, { x: 12, y: 0, score: 0, minR: 9 }, { x: 24, y: 0, score: 1 }];
  const r = dotRadii(points);
  assert.equal(r[1], 9);
  assert.equal(someCenterHidden(points, r), false);
});

test('a badge crowded against a neighbor: neither grows, but the rest of the map does', () => {
  // Points 0 and 1 are 9px apart: farther than two minimum dots (8px), but closer than the
  // 9px badge plus clearance, so they overlap at every size. Point 2 is far away.
  const points = [{ x: 0, y: 0, score: 1, minR: 9 }, { x: 9, y: 0, score: 1 }, { x: 300, y: 300, score: 1 }];
  const r = dotRadii(points);
  assert.ok(r[1] <= 9, 'the neighbor does not grow over the badge');
  assert.ok(r[2] > BASE, 'one crowded pair does not shrink every other dot to the minimum');
});
