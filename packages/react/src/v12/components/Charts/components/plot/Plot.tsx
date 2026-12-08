/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import {
  forwardRef,
  useImperativeHandle,
  type CSSProperties,
  type ForwardedRef,
  type ReactElement,
  type Ref,
} from 'react';
import { cx } from '@carbon-labs/react-util';
import { usePlot, type PlotOptions } from './usePlot';

/* ============================================================================
 * Plot: a chart's plot, as a ChartCard's child. `usePlot` on one element.
 *
 *   box        fills the slot its card gives it; the chart follows its size
 *   direction  left to right in either direction: time and value axes, the
 *              entrance's front and the fill don't mirror
 *   a11y       an image named by `label`: say what the data shows
 *   handle     `replay()` plays the entrance again, for a story's control
 * ========================================================================== */

export interface PlotProps<D> extends PlotOptions<D> {
  /** The plot's accessible name: what the data shows. */
  label: string;
  className?: string;
  style?: CSSProperties;
}

/** What a ref to a plot gives. */
export interface PlotHandle {
  /** Plays the entrance again. */
  replay(): void;
}

/** A chart's plot. */
function PlotInner<D>(
  { label, className, style, ...options }: PlotProps<D>,
  ref: ForwardedRef<PlotHandle>
) {
  const plot = usePlot(options);
  const { replay } = plot;
  useImperativeHandle(ref, () => ({ replay }), [replay]);
  return (
    <div
      ref={plot.ref}
      className={cx('cds-chart-plot', className)}
      style={style}
      dir="ltr"
      role="img"
      aria-label={label}
      data-fill={plot.fillTier}
    />
  );
}

/** A chart's plot: the chart, its entrance, its data changes and its fill. */
export const Plot = forwardRef(PlotInner) as <D>(
  props: PlotProps<D> & { ref?: Ref<PlotHandle> }
) => ReactElement;
