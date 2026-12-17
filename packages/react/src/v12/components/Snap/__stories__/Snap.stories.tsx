/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import React, { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@carbon-labs/react-button';
import {
  snapClocks,
  snapProfileFor,
  snapProfileOn,
  useSnapSurface,
  usePrefersReducedMotion,
} from '@carbon-labs/v12-motion';
import {
  SURFACE_RULE_OVER_PX,
  exitPullbackStyle,
  floatingOrSurface,
  surfaceBox,
  timesAsSurface,
} from '../index';
import mdx from './Snap.mdx';

export default {
  title: 'V12/Snap',
  tags: ['alpha'],
  parameters: {
    docs: {
      page: mdx,
    },
    v12: {
      motion: ['snap'],
      reduced: {},
      states: ['rest'],
    },
  },
};

const SIZES = [
  { w: 160, h: 120 },
  { w: 320, h: 240 },
  { w: 480, h: 430 },
];

/** Where each surface sits in the stage, so all three can be open at once. */
const PLACE: Record<string, React.CSSProperties> = {
  '160x120': { insetInlineStart: 496, insetBlockStart: 256 },
  '320x240': { insetInlineStart: 496, insetBlockStart: 0 },
  '480x430': { insetInlineStart: 0, insetBlockStart: 0 },
};

interface Timing {
  rule: 'floating' | 'surface';
  inMs: number;
  outMs: number;
}

/** The rule a surface of this size takes, and the clocks it plays on, read from the profile the helpers give. */
function timingOn(el: HTMLElement): Timing {
  const hidden = el.hidden;
  el.hidden = false;
  try {
    const profile = snapProfileOn(
      floatingOrSurface(el, snapProfileFor('popover')),
      el
    );
    return {
      rule: timesAsSurface(surfaceBox(el)) ? 'surface' : 'floating',
      inMs: Math.round(snapClocks(profile, 'in').ms),
      outMs: Math.round(snapClocks(profile, 'out').ms),
    };
  } finally {
    el.hidden = hidden;
  }
}

/** One size: a button, its readout, and the surface that snaps open from the button into the stage. */
function Size({
  w,
  h,
  stage,
}: {
  w: number;
  h: number;
  stage: HTMLElement | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const reduced = usePrefersReducedMotion();
  const [open, setOpen] = useState(false);
  const [timing, setTiming] = useState<Timing | null>(null);
  const surface = useSnapSurface(ref, {
    profile: () => floatingOrSurface(ref.current, snapProfileFor('popover')),
    reduced,
    show: (el) => {
      el.hidden = false;
    },
    hide: (el) => {
      el.hidden = true;
    },
  });
  useLayoutEffect(() => {
    if (ref.current) {
      setTiming(timingOn(ref.current));
    }
  }, [stage]);

  const toggle = () => {
    const rect = button.current?.getBoundingClientRect();
    const cause = rect
      ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
      : null;
    if (open) {
      surface.close({ source: cause });
    } else {
      surface.open({ cause });
    }
    setOpen(!open);
  };

  return (
    <div style={{ display: 'grid', gap: 4, justifyItems: 'start' }}>
      <Button
        ref={button}
        size="sm"
        variant="outlined"
        aria-expanded={open}
        onClick={toggle}>
        {open ? 'Close' : 'Open'} {w} × {h}
      </Button>
      <span style={{ fontSize: 12, color: 'var(--cds-text-secondary)' }}>
        <strong style={{ color: 'var(--cds-text-primary)' }}>
          {timing?.rule ?? ''} rule
        </strong>
        {timing ? ` · in ${timing.inMs}ms · out ${timing.outMs}ms` : ''}
      </span>
      {stage &&
        createPortal(
          <div
            ref={ref}
            hidden
            role="group"
            aria-label={`${w} by ${h} surface`}
            data-stage-surface=""
            style={{
              position: 'absolute',
              inlineSize: w,
              blockSize: h,
              boxSizing: 'border-box',
              padding: 12,
              background: 'var(--cds-layer-01)',
              color: 'var(--cds-text-primary)',
              border: '1px solid var(--cds-border-subtle)',
              boxShadow: '0 4px 12px rgb(0 0 0 / 0.2)',
              ...PLACE[`${w}x${h}`],
              ...exitPullbackStyle,
            }}>
            <strong>
              {w} × {h}
            </strong>
            <br />
            <span style={{ fontSize: 12, color: 'var(--cds-text-secondary)' }}>
              {timesAsSurface({ w, h })
                ? `Over ${SURFACE_RULE_OVER_PX}px: the surface rule, duration by travel.`
                : `Up to ${SURFACE_RULE_OVER_PX}px: the floating rule.`}
            </span>
          </div>,
          stage
        )}
    </div>
  );
}

/** Three floating surfaces open from their buttons, each on the rule its size gets. */
export const Default = {
  render: function SnapStory() {
    const [stage, setStage] = useState<HTMLDivElement | null>(null);
    return (
      <div style={{ display: 'grid', gap: 12, maxInlineSize: 816 }}>
        <div style={{ display: 'flex', gap: 32, flexWrap: 'wrap' }}>
          {SIZES.map((s) => (
            <Size key={`${s.w}x${s.h}`} {...s} stage={stage} />
          ))}
        </div>
        <div
          ref={setStage}
          style={{
            position: 'relative',
            blockSize: 430,
            inlineSize: 816,
            maxInlineSize: '100%',
            border: '1px dashed var(--cds-border-subtle)',
          }}
        />
      </div>
    );
  },
};
