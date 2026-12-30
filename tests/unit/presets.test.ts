import { describe, expect, it } from 'vitest';
import { toPx } from '../../src/engine/geometry/units';
import { PRESETS } from '../../src/presets/presets';
import type { Sourced } from '../../src/presets/types';

describe.each(PRESETS)('$id', (p) => {
  it('backs every claim with a source, and every checked claim with a date', () => {
    const fields = [p.physicalMm, p.outputPx, p.background, p.formats, p.maxBytes, p.minBytes, p.headHeightRatio].filter((f) => f !== undefined) as Sourced<unknown>[];
    for (const f of fields) {
      expect(!!f.sourceUrl).toBe(f.confidence !== 'our-default');
      expect(!!f.checkedOn).toBe(f.confidence === 'official');
    }
  });
  it('has numbers that agree with each other', () => {
    const { width, height } = p.outputPx.value, h = p.headHeightRatio.value;
    if (p.physicalMm) {
      expect(toPx(p.physicalMm.value.width, 'mm', p.dpi)).toBe(width);
      expect(toPx(p.physicalMm.value.height, 'mm', p.dpi)).toBe(height);
    }
    expect(h.min).toBeLessThanOrEqual(h.target); expect(h.target).toBeLessThanOrEqual(h.max);
    expect(p.topMarginRatio + h.max).toBeLessThan(1);
    expect(p.formats.value.length).toBeGreaterThan(0);
  });
});
it('keeps the India upload spec', () => {
  const p = PRESETS.find((x) => x.id === 'in-passport-upload')!;
  expect(p.outputPx.value).toEqual({ width: 630, height: 810 }); expect(p.maxBytes?.value).toBe(200_000);
});
