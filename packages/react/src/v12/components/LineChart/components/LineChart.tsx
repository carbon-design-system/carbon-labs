/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import { forwardRef } from 'react';
import { AreaChart, type AreaChartProps } from '@carbon-labs/react-area-chart';
import { cx } from '@carbon-labs/react-util';

/* ============================================================================
 * LineChart: lines over time on the chart family's card. It is the AreaChart
 * with its wash off (`fill="none"`), so the card, the data, the entrance, the
 * soft edge, the projection, the range selector, the legend, the hover and
 * the keyboard are the AreaChart's own, and its props are the AreaChart's
 * but `fill`.
 * ========================================================================== */

/** What a line chart takes: an area chart's props, without the `fill` it always sets to `none`. */
export type LineChartProps = Omit<AreaChartProps, 'fill'>;

/** Lines over time on the chart family's card: measured, then projected. */
export const LineChart = forwardRef<HTMLDivElement, LineChartProps>(
  function LineChart({ className, ...props }, ref) {
    return (
      <AreaChart
        {...props}
        ref={ref}
        fill="none"
        className={cx('cds-line-chart', className)}
      />
    );
  }
);
LineChart.displayName = 'LineChart';
