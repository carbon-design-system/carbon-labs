/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import type { StatusCardKind } from './types';

/* ============================================================================
 * The status pip: a status as a small solid shape, for a mark on a plot,
 * where the lane's status icons are too large. A circle for success, a
 * diamond for warning, a square for danger, each with the area of the
 * circle, so none reads as larger.
 *
 *   knockout  a band of the card's surface round the shape, so it stands
 *             clear of the line it sits on
 *   rim       an inner edge a step from the fill toward the text's ink;
 *             warning takes the lane's warning edge, which holds 3:1 on a
 *             light card where its yellow does not
 * ========================================================================== */

/** A pip's shape. */
export type PipShape = 'circle' | 'diamond' | 'square';

// @carbon-explore status-pips — A status marked on a plot is a small solid shape: a circle for success, a diamond for warning and a square for danger, each with the circle's area, a rim and a knockout band. A status icon is too large to sit on a line. TBD
/** Each status's shape. */
export const PIP_SHAPE: Record<StatusCardKind, PipShape> = {
  success: 'circle',
  warning: 'diamond',
  danger: 'square',
};

/** The circle's diameter, the box the pip is drawn in, the knockout band and the rim, px. */
export const PIP = { circle: 12, box: 24, knockout: 2, rim: 2 } as const;

/** Each shape's extent as a share of the circle's diameter, at the same area. */
const AREA: Record<PipShape, number> = {
  circle: 1,
  square: Math.sqrt(Math.PI) / 2,
  diamond: Math.sqrt(Math.PI / 2),
};

/** How much a shape's extent grows for each px its edge moves out. */
const OFFSET: Record<PipShape, number> = {
  circle: 2,
  square: 2,
  diamond: 2 * Math.SQRT2,
};

/**
 * A shape's outline as path data, centered in the pip's box.
 *
 * @param shape The shape.
 * @param extent Its width.
 * @returns The path data.
 */
export function pipPath(shape: PipShape, extent: number): string {
  const c = PIP.box / 2;
  const h = extent / 2;
  const n = (v: number) => +v.toFixed(3);
  if (shape === 'square') {
    return `M${n(c - h)} ${n(c - h)}H${n(c + h)}V${n(c + h)}H${n(c - h)}Z`;
  }
  if (shape === 'diamond') {
    return `M${c} ${n(c - h)}L${n(c + h)} ${c}L${c} ${n(c + h)}L${n(c - h)} ${c}Z`;
  }
  return `M${n(c - h)} ${c}A${n(h)} ${n(h)} 0 1 0 ${n(c + h)} ${c}A${n(h)} ${n(h)} 0 1 0 ${n(c - h)} ${c}Z`;
}

/** A status as a solid shape with its knockout and rim. */
export function Pip({ kind }: { kind: StatusCardKind }) {
  const shape = PIP_SHAPE[kind];
  const extent = PIP.circle * AREA[shape];
  return (
    <svg
      className="cds-status-card__pip"
      data-kind={kind}
      data-shape={shape}
      width={PIP.box}
      height={PIP.box}
      viewBox={`0 0 ${PIP.box} ${PIP.box}`}
      aria-hidden="true"
      focusable="false">
      <path
        className="cds-status-card__pip-knockout"
        d={pipPath(shape, extent + OFFSET[shape] * PIP.knockout)}
      />
      <path className="cds-status-card__pip-fill" d={pipPath(shape, extent)} />
      <path
        className="cds-status-card__pip-rim"
        d={pipPath(shape, extent - (OFFSET[shape] * PIP.rim) / 2)}
      />
    </svg>
  );
}
