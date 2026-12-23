/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The limit's tick and the rings' colors as the option draws them: one
// straight tick across the whole stack, each ring's segment still a pointer
// target, a ring's color by its state, and nothing changed with no limit.

import { describe, expect, it } from 'vitest';
import {
  CHART_THEMES,
  measuredRamp,
  oklchToHex,
  paletteSeriesByMark,
  resolveChartSkin,
  type ChartTheme,
} from '@carbon-labs/react-charts';
import {
  RADIAL_GEOMETRY,
  angleOf,
  arcOf,
  layoutOf,
  stackBand,
  tickAt,
  type RadialSpan,
} from '../components/geometry';
import {
  limitLayout,
  radialLabels,
  radialOption,
  type RadialData,
  type RadialLook,
} from '../components/radial-plot';
import { WARNING_EDGE, WARNING_EDGE_WIDTH } from '../components/ring-state';

const FORMAT = {
  value: { style: 'unit', unit: 'percent', maximumFractionDigits: 0 },
  locale: 'en-US',
} as const;
const LIMIT = { value: 90, label: 'Limit' };
const WIDTH = 405;
const HEIGHT = 186;
const EDGE = oklchToHex(WARNING_EDGE);

interface Line {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}
interface Item {
  type: string;
  children?: Item[];
  name?: string;
  shape?: Line;
  style?: Record<string, unknown>;
}

const named = (group: Item, name: string) =>
  group.children?.find((c) => c.name === name);

/**
 * The option's series items for the data, as the plot would draw them.
 *
 * @param data The rings and limit.
 * @param span The span.
 * @param theme The card's theme.
 * @returns A way to read each series' item, and the layout drawn.
 */
function draw(
  data: RadialData,
  span: RadialSpan,
  theme: ChartTheme = 'light',
  category = true
) {
  const look: RadialLook = {
    category,
    span,
    size: 'lg',
    legend: span === 'full' || data.rings.length > 1,
    inset: 0,
    compact: false,
    format: FORMAT,
    words: radialLabels(),
    dim: () => 1,
  };
  const reveal = {
    travel: () => undefined,
    enter: () => undefined,
    ruleEnter: () => undefined,
  };
  const option = radialOption(
    data,
    {
      skin: resolveChartSkin(theme),
      theme,
      level: 'full',
      reveal,
      dissolve: () => 1,
    } as never,
    look
  ) as unknown as {
    series: {
      id: string;
      renderItem: (p: unknown, api: unknown) => Item | null;
    }[];
  };
  const api = { getWidth: () => WIDTH, getHeight: () => HEIGHT };
  const layout = layoutOf(WIDTH, HEIGHT, {
    span,
    count: data.rings.length,
    size: 'lg',
    legend: look.legend,
    inset: 0,
    compact: false,
    ...limitLayout(data, look),
  });
  const item = (series: string, i: number) =>
    option.series
      .find((s) => s.id === series)!
      .renderItem({ dataIndex: i }, api);
  return { item, layout };
}

const ring = (label: string, value: number, max = 100) => ({
  label,
  value,
  max,
});
const THREE = [ring('Compute', 50), ring('Memory', 40), ring('Storage', 30)];
const RINGS = [THREE.slice(0, 1), THREE.slice(0, 2), THREE];

/** A point's angle from a center, 0 to 2 pi. */
const angle = (x: number, y: number, c: { cx: number; cy: number }) =>
  (Math.atan2(y - c.cy, x - c.cx) + 2 * Math.PI) % (2 * Math.PI);
const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 6);
const radius = (x: number, y: number, c: { cx: number; cy: number }) =>
  Math.hypot(x - c.cx, y - c.cy);

describe('the limit’s tick', () => {
  for (const span of ['half', 'full'] as const) {
    for (const rings of RINGS) {
      it(`is one straight tick across ${rings.length} ring(s) on a ${span} ring`, () => {
        const { item, layout } = draw({ rings, threshold: LIMIT }, span);
        const items = rings.map((_, i) => item('limit', i)!);
        // One knockout, one tick and the label, all on the outer ring's item.
        expect(named(items[0], 'tick')).toBeDefined();
        expect(named(items[0], 'knockout')).toBeDefined();
        expect(named(items[0], 'label')).toBeDefined();
        for (const other of items.slice(1)) {
          for (const name of ['tick', 'knockout', 'label']) {
            expect(named(other, name)).toBeUndefined();
          }
        }

        // From `tickOverhang` inside the innermost ring to the same outside
        // the outer one, along the limit's angle on the outer ring.
        const outer = layout.rings[0];
        const inner = layout.rings[layout.rings.length - 1];
        const over = RADIAL_GEOMETRY.tickOverhang;
        const a = angleOf(LIMIT.value, 100, arcOf(layout, 0));
        const tick = named(items[0], 'tick')!.shape!;
        const knock = named(items[0], 'knockout')!.shape!;
        expect(knock).toEqual(tick);
        expect(tick).toEqual(tickAt(stackBand(layout.rings), a));
        close(radius(tick.x1, tick.y1, outer), inner.r0 - over);
        close(radius(tick.x2, tick.y2, outer), outer.r1 + over);
        const want = a % (2 * Math.PI);
        close(angle(tick.x1, tick.y1, outer), want);
        close(angle(tick.x2, tick.y2, outer), want);
      });

      it(`keeps each of ${rings.length} ring(s)’ pointer target on the tick, in its own band, on a ${span} ring`, () => {
        const { item, layout } = draw({ rings, threshold: LIMIT }, span);
        const tick = named(item('limit', 0)!, 'tick')!.shape!;
        const a = angle(tick.x2, tick.y2, layout.rings[0]);
        rings.forEach((_, i) => {
          const hit = named(item('limit', i)!, 'hit')!.shape!;
          const band = layout.rings[i];
          const over = RADIAL_GEOMETRY.tickOverhang;
          close(angle(hit.x1, hit.y1, band), a);
          close(angle(hit.x2, hit.y2, band), a);
          close(radius(hit.x1, hit.y1, band), band.r0 - over);
          close(radius(hit.x2, hit.y2, band), band.r1 + over);
        });
      });
    }
  }

  it('is drawn the same under every ring’s value', () => {
    const a = draw({ rings: THREE, threshold: LIMIT }, 'full');
    const b = draw(
      { rings: THREE.map((r) => ({ ...r, value: 99 })), threshold: LIMIT },
      'full'
    );
    expect(named(a.item('limit', 0)!, 'tick')!.shape).toEqual(
      named(b.item('limit', 0)!, 'tick')!.shape
    );
  });

  it('keeps a tick on each ring where the rings have different maxima', () => {
    const rings = [ring('A', 50, 100), ring('B', 20, 50)];
    const { item, layout } = draw({ rings, threshold: LIMIT }, 'full');
    const ticks = rings.map((_, i) => named(item('limit', i)!, 'tick')!.shape!);
    // Each at the limit's angle on its own domain: 90 of 100, and 50 of 50.
    close(
      angle(ticks[0].x2, ticks[0].y2, layout.rings[0]),
      angleOf(90, 100, arcOf(layout, 0)) % (2 * Math.PI)
    );
    close(
      angle(ticks[1].x2, ticks[1].y2, layout.rings[1]),
      angleOf(90, 50, arcOf(layout, 1)) % (2 * Math.PI)
    );
    expect(ticks[0]).toEqual(tickAt(layout.rings[0], angleOf(90, 100, layout)));
  });

  it('draws no tick, and no label, with no limit', () => {
    const { item } = draw({ rings: THREE }, 'full');
    for (let i = 0; i < THREE.length; i++) {
      expect(item('limit', i)).toBeNull();
    }
  });
});

describe('a ring’s color', () => {
  const fillOf = (
    rings: RadialData['rings'],
    theme: ChartTheme,
    limit: RadialData['threshold'] | null = LIMIT,
    category = true
  ) => {
    const { item } = draw(
      { rings, threshold: limit ?? undefined },
      'full',
      theme,
      category
    );
    return rings.map((_, i) => named(item('rings', i)!, 'fill')!.style!);
  };
  const at = (share: number) => [ring('Compute', 90 * share)];

  for (const theme of CHART_THEMES) {
    it(`goes palette, warning, error across the limit on ${theme}`, () => {
      const skin = resolveChartSkin(theme);
      const palette = paletteSeriesByMark(theme, 1).large[0];
      const color = (share: number) => fillOf(at(share), theme)[0].fill;
      expect(color(0.5)).toBe(palette);
      expect(color(0.79)).toBe(palette);
      // 72 of 90, exactly at the near threshold.
      expect(color(0.8)).toBe(skin.warning);
      expect(color(0.99)).toBe(skin.warning);
      expect(color(1)).toBe(skin.danger);
      expect(color(1.1)).toBe(skin.danger);
    });
  }

  it('leaves a ring under the limit neutral unless hues are asked for', () => {
    const rings = [ring('A', 95), ring('B', 80), ring('C', 10)];
    const skin = resolveChartSkin('dark');
    expect(fillOf(rings, 'dark', LIMIT, false).map((s) => s.fill)).toEqual([
      skin.danger,
      skin.warning,
      measuredRamp('dark')[2],
    ]);
  });

  it('colors each ring by its own state', () => {
    const rings = [ring('A', 95), ring('B', 80), ring('C', 10)];
    const skin = resolveChartSkin('dark');
    const palette = paletteSeriesByMark('dark', 3).large;
    expect(fillOf(rings, 'dark').map((s) => s.fill)).toEqual([
      skin.danger,
      skin.warning,
      palette[2],
    ]);
  });

  it('puts the warning edge on a light ring near the limit only', () => {
    const edge = (share: number, theme: ChartTheme) => {
      const s = fillOf(at(share), theme)[0];
      return [s.stroke, s.lineWidth];
    };
    expect(edge(0.85, 'light')).toEqual([EDGE, WARNING_EDGE_WIDTH]);
    expect(edge(0.5, 'light')).toEqual([undefined, undefined]);
    expect(edge(1.1, 'light')).toEqual([undefined, undefined]);
    expect(edge(0.85, 'dark')).toEqual([undefined, undefined]);
  });

  it('takes the status color on the projected arc and its wash', () => {
    const skin = resolveChartSkin('dark');
    const rings = [{ ...ring('A', 95), projected: 100 }];
    const { item } = draw({ rings, threshold: LIMIT }, 'full', 'dark');
    const wash = named(item('track', 0)!, 'wash')!;
    expect(wash.style!.fill).toBe(skin.danger);
  });

  it('changes nothing with no limit: every ring keeps its palette color, no edge', () => {
    for (const theme of CHART_THEMES) {
      const palette = paletteSeriesByMark(theme, 3).large;
      const styles = fillOf(
        [ring('A', 100), ring('B', 85), ring('C', 10)],
        theme,
        null
      );
      expect(styles.map((s) => s.fill)).toEqual(palette);
      expect(styles.every((s) => s.stroke === undefined)).toBe(true);
    }
  });
});
