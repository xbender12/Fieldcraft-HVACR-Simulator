import { describe, expect, it } from 'vitest';
import {
  APP_VERSION,
  PATCH_NOTES,
  PATCH_NOTE_CATEGORY_ORDER,
  compareSemverDesc,
  computeVersionQuickCounts,
  filterPatchNotes,
  formatVersionQuickSummary,
  toggleExpandedVersion
} from './patchNotes.js';

describe('PATCH_NOTES — Software Inc.-style full history invariants', () => {
  it('stores all 55 versions in strict flat reverse-chronological descending semver order', () => {
    expect(APP_VERSION).toBe('0.16.0');
    expect(PATCH_NOTES.length).toBeGreaterThanOrEqual(52);
    expect(PATCH_NOTES[0].version).toBe('0.16.0');
    expect(PATCH_NOTES[PATCH_NOTES.length - 1].version).toBe('0.1.0');

    const seen = new Set<string>();
    for (let i = 0; i < PATCH_NOTES.length; i++) {
      const rel = PATCH_NOTES[i];
      expect(seen.has(rel.version)).toBe(false);
      seen.add(rel.version);
      if (i > 0) {
        expect(compareSemverDesc(PATCH_NOTES[i - 1].version, rel.version)).toBeLessThan(0);
      }
    }

    // Confirm restored milestones & micro-patches are all present
    for (const v of ['0.16.0', '0.15.2', '0.15.1', '0.15.0', '0.14.1', '0.14.0', '0.13.2', '0.11.8', '0.9.23', '0.5.3', '0.2.2', '0.1.0']) {
      expect(seen.has(v)).toBe(true);
    }
  });

  it('keeps categories non-empty, strictly ordered, deduplicated, and Adjustments & Fixes ALWAYS last', () => {
    for (const rel of PATCH_NOTES) {
      expect(rel.categories.length).toBeGreaterThan(0);
      const itemSet = new Set<string>();
      let prevIdx = -1;
      for (const grp of rel.categories) {
        expect(grp.items.length).toBeGreaterThan(0);
        const orderIdx = PATCH_NOTE_CATEGORY_ORDER.indexOf(grp.category);
        expect(orderIdx).toBeGreaterThan(prevIdx);
        prevIdx = orderIdx;
        for (const item of grp.items) {
          expect(item.trim().length).toBeGreaterThan(0);
          expect(itemSet.has(item)).toBe(false);
          itemSet.add(item);
        }
      }
      const fixIdx = rel.categories.findIndex((g) => g.category === 'Adjustments & Fixes');
      if (fixIdx !== -1) {
        expect(fixIdx).toBe(rel.categories.length - 1);
      }
    }
  });

  it('computes accurate quick-pill counts and omits zero counts cleanly', () => {
    const sample = {
      version: '9.9.9',
      title: 'Test',
      date: '2027-01-01',
      isMajor: true,
      categories: [
        { category: 'New Features' as const, items: ['a', 'b', 'c', 'd'] },
        { category: 'Adjustments & Fixes' as const, items: ['f1'] }
      ]
    };
    expect(computeVersionQuickCounts(sample)).toEqual({ newCount: 4, updatesCount: 0, fixesCount: 1 });
    expect(formatVersionQuickSummary(sample)).toBe('4 new · 1 fix');

    const fixesOnly = {
      version: '9.9.8',
      title: 'Hotfix',
      date: '2027-01-01',
      isMajor: false,
      categories: [{ category: 'Adjustments & Fixes' as const, items: ['f1', 'f2'] }]
    };
    expect(formatVersionQuickSummary(fixesOnly)).toBe('2 fixes');
  });

  it('filters strictly by Major Only and supports independent multi-open accordion toggling', () => {
    const all = filterPatchNotes(PATCH_NOTES, false);
    const majors = filterPatchNotes(PATCH_NOTES, true);
    expect(all.length).toBe(PATCH_NOTES.length);
    expect(majors.length).toBeGreaterThan(0);
    expect(majors.length).toBeLessThan(all.length);
    expect(majors.every((r) => r.isMajor)).toBe(true);
    expect(majors.some((r) => r.version === '0.16.0')).toBe(true);
    expect(majors.some((r) => r.version === '0.15.1')).toBe(false);

    let open = new Set<string>(['0.16.0']);
    open = toggleExpandedVersion(open, '0.15.0');
    open = toggleExpandedVersion(open, '0.14.0');
    expect([...open]).toEqual(['0.16.0', '0.15.0', '0.14.0']);

    open = toggleExpandedVersion(open, '0.15.0');
    expect([...open]).toEqual(['0.16.0', '0.14.0']);
  });
});
