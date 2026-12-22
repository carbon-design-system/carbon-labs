/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Main component export
export { default as ClabsWysiwyg } from './components/wysiwyg/wysiwyg.js';
export { WYSIWYG_EVENTS } from './components/wysiwyg/src/wysiwyg.template.js';

// Framework-free core
export {
  EditorController,
  hostOf,
  ActionRegistry,
  StateStore,
  defaultLocalize,
  fromCommand,
  iconOf,
  markToggle,
} from './components/wysiwyg/src/core/index.js';
export type {
  ActionContext,
  ActionDescriptor,
  ActionGroup,
  ActionOption,
  ActionState,
  ActionSurface,
  EditorChange,
  EditorControllerOptions,
  HostContext,
} from './components/wysiwyg/src/core/index.js';

// Carbon UI surfaces
export { WysiwygToolbar } from './components/wysiwyg/src/ui/toolbar.js';
export type { ToolbarOverflow } from './components/wysiwyg/src/ui/toolbar.js';
export { WysiwygAction } from './components/wysiwyg/src/ui/action.js';
export { ActionElement } from './components/wysiwyg/src/ui/action-element.js';
export type { Localize } from './components/wysiwyg/src/ui/action-element.js';
export { WysiwygSearch } from './components/wysiwyg/src/ui/search.js';
export { WysiwygMenu } from './components/wysiwyg/src/ui/menu.js';
export { WysiwygAttachments } from './components/wysiwyg/src/ui/attachments.js';
export type { SearchValue } from './components/wysiwyg/src/ui/search.js';

// Constants
export {
  BASE_CLASS,
  TOOLTIP_ENTER_DELAY_MS,
  TOOLTIP_LEAVE_DELAY_MS,
} from './components/wysiwyg/src/constants';

// Type exports
export type { ToolbarSize } from './components/wysiwyg/src/types';

// Extension exports
export { History } from './components/wysiwyg/src/extensions/history';
export { TextFormatting } from './components/wysiwyg/src/extensions/text-formatting';
export { Typography } from './components/wysiwyg/src/extensions/typography';
export { Lists } from './components/wysiwyg/src/extensions/lists';
export { Tables } from './components/wysiwyg/src/extensions/tables';
export { Alignment } from './components/wysiwyg/src/extensions/alignment';
export { TextColor } from './components/wysiwyg/src/extensions/text-color';
export { Search } from './components/wysiwyg/src/extensions/search';
export { Blocks } from './components/wysiwyg/src/extensions/blocks';
export { Insert } from './components/wysiwyg/src/extensions/insert';
export { Typeface } from './components/wysiwyg/src/extensions/typeface';
export { Clipboard } from './components/wysiwyg/src/extensions/clipboard';
export { TypeSize } from './components/wysiwyg/src/extensions/type-size';
export { Attachment } from './components/wysiwyg/src/extensions/attachment';
export type {
  AttachmentOptions,
  AttachmentStorage,
} from './components/wysiwyg/src/extensions/attachment';
export type { TextFormattingOptions } from './components/wysiwyg/src/extensions/text-formatting';
export type { TextColorOptions } from './components/wysiwyg/src/extensions/text-color';
export type { InsertOptions } from './components/wysiwyg/src/extensions/insert';
