/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The status card: a reading, its health, how fresh it is, the value against
// a target and a threshold, and where it is heading, on the chart family's
// card. Nothing here
// loads a plot's runtime.

export { StatusCard, type StatusCardProps } from './components/StatusCard';
export {
  StatusCardGroup,
  type StatusCardGroupProps,
} from './components/StatusCardGroup';
export type {
  StatusCardForecast,
  StatusCardForecastCrossing,
  StatusCardForecastMark,
  StatusCardFreshness,
  StatusCardFreshnessState,
  StatusCardKind,
  StatusCardMeter,
  StatusCardReadings,
  StatusCardStatus,
  StatusCardThresholdSide,
} from './components/types';
