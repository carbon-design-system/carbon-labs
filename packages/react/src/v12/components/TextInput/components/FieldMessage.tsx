/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import type { ReactNode } from 'react';
import { hasText, type FieldStatus } from '@carbon-labs/v12-motion';
import './field.scss';

/* ============================================================================
 * FieldMessage — a field's ONE message line: helper text, a warning or an
 * error, swapped in place.
 * ============================================================================
 *
 *   place     one 20px line — 4px above it and 16px of helper-text-01 — that
 *             sits inside the 32px gap a kit form leaves between
 *             fields (`placement="gap"`, the default: the line hangs below the
 *             field's box, so an error appears without moving anything, and a
 *             form of fields with no messages is as dense as v11). A message
 *             longer than the line wraps and moves what follows by its
 *             overflow only. `placement="flow"`: in the layout, outside that
 *             rhythm (no room with no text in any state); `inline` beside the
 *             field (v11's inline TextInput).
 *   swap      the three faces share one cell and change by a hard cut: the
 *             new words replace the old on one frame, nothing fades or
 *             slides. The status mark's snap carries the change's motion;
 *             the words are there to be read at once, and a field that
 *             validates as you type changes them often.
 *   reduced   the same cut: there is no motion to remove.
 *   a11y      only the shown face is visible to assistive tech (the others
 *             are `visibility: hidden` once faded); the ids are v11's so the
 *             control's `aria-describedby` / `aria-errormessage` point at it.
 *
 * Validation reuses this as it is: TextArea, NumberInput, Select
 * and the groups give it their status and texts.
 * ========================================================================== */

export interface FieldMessageProps {
  /** The status to show — from `useLateStatus`, not the raw props. */
  status: FieldStatus;
  helperText?: ReactNode;
  warnText?: ReactNode;
  invalidText?: ReactNode;
  helperId: string;
  warnId: string;
  invalidId: string;
  disabled?: boolean;
  /** `gap` (default): in the inter-field gap. `flow`: in the layout. */
  placement?: 'gap' | 'flow';
  /** Beside the field, v11's inline layout. */
  inline?: boolean;
  className?: string;
}

export function FieldMessage({
  status,
  helperText,
  warnText,
  invalidText,
  helperId,
  warnId,
  invalidId,
  disabled = false,
  placement = 'gap',
  inline = false,
  className,
}: FieldMessageProps) {
  // A status without its text shows the helper (v11 renders an empty requirement).
  const faces: [FieldStatus, ReactNode, string][] = [
    ['none', helperText, helperId],
    ['warn', warnText, warnId],
    ['error', invalidText, invalidId],
  ];
  const any = faces.some(([, t]) => hasText(t));
  return (
    <div
      className={[
        'cds-field-message',
        inline
          ? 'cds-field-message--inline'
          : `cds-field-message--${placement}`,
        disabled && 'cds-field-message--disabled',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      data-status={status}
      data-empty={any ? undefined : ''}
      aria-hidden={any ? undefined : true}>
      {faces.map(([s, text, id]) =>
        hasText(text) ? (
          <div
            key={s}
            id={id}
            className={`cds-field-message__face cds-field-message__face--${s}`}
            data-on={s === status || undefined}>
            {text}
          </div>
        ) : null
      )}
    </div>
  );
}
