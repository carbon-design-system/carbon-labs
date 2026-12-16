/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The lane's own clock rules, on carbon-motion's tokens: what more than one
// component times by, kept here so each reads the same one.

import type { DurationToken } from '@carbon-labs/motion-core';

/**
 * The slowest step a motion of more than one body takes, before a shut's
 * step down: moderate-02, 220ms, the step of one ordinary body (120 to
 * 480px). An expand all, a collapse all, a swap, a chart's data change: one
 * command lands on one body's clock, so it feels quick. Each body's own step
 * still comes from its travel (`durationStepForDistance`); only a slower one
 * is held to this.
 */
export const MULTI_BODY_CAP: DurationToken = 'moderate-02';
