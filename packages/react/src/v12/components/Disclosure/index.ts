/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

export {
  ARRIVAL_AT,
  disclosureArrival,
  disclosureContentMs,
  disclosureTiming,
  moveDisclosure,
  retimeDisclosure,
  travelOf,
  useDisclosureBody,
  useDisclosureMoves,
  type DisclosureArrival,
  type DisclosureBody,
  type DisclosureKind,
  type DisclosureMoveOptions,
  type DisclosureMoves,
  type DisclosureRetimed,
  type DisclosureTiming,
} from './components/disclosure';

// The multi-body cap is the motion seam's; re-exported for the packages that
// took it from here.
export { MULTI_BODY_CAP } from '@carbon-labs/v12-motion';

// The names other v12 packages take from this package's files.
export { HOLD_ID, tokenMs, transitionOf } from './components/disclosure';
export { openPlace, shutPlace } from './components/listPlace';
