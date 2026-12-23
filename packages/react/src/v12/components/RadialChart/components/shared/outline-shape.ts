/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The inset sector as a shape the chart library draws: a custom series'
// child of this type takes a sector's shape and an `inset`, and strokes or
// fills the outline `inset` px inside the sector on every side. Registered
// once, when a plot mounts.

import { graphic } from 'echarts/core';
import {
  insetSectorOutline,
  traceOutline,
  type InsetSectorShape,
} from './outline';

/** The shape's type name: a custom series child's `type`. */
export const INSET_SECTOR = 'insetSector';

let registered = false;

/** Registers the inset sector shape, once. */
export function registerInsetSector(): void {
  if (registered) {
    return;
  }
  registered = true;
  graphic.registerShape(
    INSET_SECTOR,
    graphic.extendShape({
      type: INSET_SECTOR,
      shape: {
        cx: 0,
        cy: 0,
        r0: 0,
        r: 0,
        startAngle: 0,
        endAngle: 0,
        inset: 0,
      },
      buildPath(ctx: Parameters<typeof traceOutline>[0], s: InsetSectorShape) {
        traceOutline(
          ctx,
          insetSectorOutline(
            s.cx,
            s.cy,
            s.r0,
            s.r,
            s.startAngle,
            s.endAngle,
            s.inset
          )
        );
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the library's untyped shape API
    } as any) as any
  );
}
