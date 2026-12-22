/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Framework-free core. Nothing under core/ may import Lit or Carbon.
export { EditorController, hostOf } from './editor-controller.js';
export type {
  EditorChange,
  EditorControllerOptions,
} from './editor-controller.js';
export { ActionRegistry } from './action-registry.js';
export type { ActionGroup } from './action-registry.js';
export { StateStore } from './state-store.js';
export { defaultLocalize, fromCommand, iconOf, markToggle } from './actions.js';
export type {
  ActionContext,
  ActionDescriptor,
  ActionOption,
  ActionState,
  ActionSurface,
  HostContext,
} from './actions.js';
