/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { useTooltipLevel } from '@carbon-labs/v12-motion';

/**
 * Whether the tooltip's motion is reduced (`level !== 'full'`).
 *
 * @deprecated Read `useTooltipLevel()`.
 */
export function useTooltipReduced(): boolean {
  return useTooltipLevel() !== 'full';
}
