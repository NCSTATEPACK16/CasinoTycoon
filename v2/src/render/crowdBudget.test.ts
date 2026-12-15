import { describe, expect, it } from 'vitest';
import { FULL_DETAIL_MAX, nearestFirst } from './Crowd';

describe('full-detail budget (nearest guests keep LOD0)', () => {
  it('keeps everyone when the band holds no more than the cap', () => {
    expect([...nearestFirst([5, 1, 3], 3)].sort()).toEqual([0, 1, 2]);
    expect(nearestFirst([], 3).size).toBe(0);
  });

  it('keeps the nearest when the band holds more', () => {
    const kept = nearestFirst([9, 2, 7, 1, 4], 2);
    expect([...kept].sort()).toEqual([1, 3]);
  });

  it('breaks ties by order, so a frame is stable', () => {
    expect([...nearestFirst([3, 3, 3, 3], 2)].sort()).toEqual([0, 1]);
  });

  it('a dense crowd: at most the cap at full detail', () => {
    const dists = Array.from({ length: 300 }, (_, i) => ((i * 7919) % 1400) / 100);
    const kept = nearestFirst(dists, FULL_DETAIL_MAX);
    expect(kept.size).toBe(FULL_DETAIL_MAX);
    const far = Math.max(...[...kept].map((i) => dists[i]!));
    const dropped = dists.filter((_, i) => !kept.has(i));
    expect(Math.min(...dropped)).toBeGreaterThanOrEqual(far);
  });
});
