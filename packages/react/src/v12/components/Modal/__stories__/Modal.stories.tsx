/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import React, { useEffect, useRef, useState } from 'react';
import { Button } from '@carbon-labs/react-button';
import { Select, SelectItem } from '@carbon-labs/react-select';
import { TextInput } from '@carbon-labs/react-text-input';
import {
  ComposedModal,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalSwap,
} from '../index';
import type {
  ModalBackdrop,
  ModalLoadingStatus,
  ModalProps,
  ModalSize,
} from '../index';
import mdx from './Modal.mdx';

const SIZES: ModalSize[] = ['xs', 'sm', 'md', 'lg'];

export default {
  title: 'V12/Modal',
  component: Modal,
  subcomponents: {
    ComposedModal,
    ModalHeader,
    ModalBody,
    ModalFooter,
    ModalSwap,
  },
  tags: ['alpha'],
  parameters: {
    layout: 'fullscreen',
    docs: {
      page: mdx,
    },
    v12: {
      motion: [
        'overlay',
        'snap-arrival',
        'cursor-origin',
        'pull-back',
        'page-recede-and-blur',
        'content-swap',
        'cast-shadow',
      ],
      reduced: {
        overlay: 'shorter-clock',
        'snap-arrival': 'shorter-clock',
        'pull-back': 'shorter-clock',
        'page-recede-and-blur': 'at-once',
        'content-swap': 'at-once',
      },
      states: ['closed', 'open', 'loading'],
    },
  },
  argTypes: {
    size: { control: 'inline-radio', options: SIZES },
    loadingStatus: {
      control: 'inline-radio',
      options: ['inactive', 'active', 'finished', 'error'],
    },
    backdrop: { control: 'object' },
    timeScale: { control: { type: 'range', min: 0.1, max: 4, step: 0.1 } },
    open: { control: false },
    children: { control: false },
    launcherButtonRef: { control: false },
    secondaryButtons: { control: false },
    selectorsFloatingMenus: { control: false },
    decorator: { control: false },
    slug: { control: false },
  },
};

/** Room for the launchers. The modal itself covers the viewport. */
const stage = {
  display: 'flex',
  gap: 16,
  flexWrap: 'wrap' as const,
  alignItems: 'flex-start',
  padding: 24,
  minBlockSize: 120,
};

/** A labeled row of buttons: each opens the modal in that option. */
const choices = {
  display: 'grid',
  gap: 8,
  padding: 24,
  minBlockSize: 120,
};
const choiceRow = {
  display: 'flex',
  gap: 8,
  flexWrap: 'wrap' as const,
  alignItems: 'center',
};
const choiceLabel = {
  inlineSize: '5rem',
  color: 'var(--cds-text-secondary)',
};

/** How tall a story's frame is in the review app: the biggest modal it opens, with room around it. */
const SHORT = 280;

const text = { margin: 0 };

/** Press the button to open the modal; it grows from the press. Escape, the close button or Cancel closes it. */
export const Default = {
  parameters: { v12: { frameHeight: SHORT } },
  args: {
    modalLabel: 'Account',
    modalHeading: 'Rename this workspace',
    primaryButtonText: 'Rename',
    secondaryButtonText: 'Cancel',
    size: 'md',
    danger: false,
    passiveModal: false,
    shadow: false,
    timeScale: 1,
  },
  render: function DefaultStory(args: ModalProps) {
    const [open, setOpen] = useState(false);
    const launcher = useRef<HTMLElement>(null);
    return (
      <div style={stage}>
        <Button
          size="sm"
          variant="outlined"
          ref={launcher}
          onClick={() => setOpen(true)}>
          Open modal
        </Button>
        <Modal
          {...args}
          open={open}
          launcherButtonRef={launcher}
          onRequestClose={() => setOpen(false)}
          onRequestSubmit={() => setOpen(false)}>
          <p style={text}>
            The new name shows everywhere the workspace is listed. Links to it
            keep working.
          </p>
        </Modal>
      </div>
    );
  },
};

const BACKDROPS: { name: string; backdrop: ModalBackdrop | false }[] = [
  { name: 'Scale and blur', backdrop: { scale: true, blur: 'even' } },
  { name: 'Blur only', backdrop: { scale: false } },
  { name: 'Scale only', backdrop: { blur: false } },
  { name: 'Dim only', backdrop: false },
];

type ModalKind = 'standard' | 'passive' | 'danger';

interface VariantPick {
  size: ModalSize;
  kind: ModalKind;
  backdrop: number;
}

const BASE: VariantPick = { size: 'md', kind: 'standard', backdrop: 0 };

/** What each kind says: a passive modal has no footer, a danger one a danger button. */
const KINDS: Record<
  ModalKind,
  { label?: string; heading: string; primary?: string; body: string }
> = {
  standard: {
    heading: 'Invite people',
    primary: 'Send invites',
    body: 'People you invite get an email with a link to join.',
  },
  passive: {
    heading: 'You are offline',
    body: 'Changes are saved on this device and sync when you reconnect.',
  },
  danger: {
    label: 'Files',
    heading: 'Delete 3 files?',
    primary: 'Delete',
    body: 'This cannot be undone. Focus starts on Cancel.',
  },
};

/** Every size, kind and backdrop in one place. Each button opens the modal in that option. */
export const Variants = {
  parameters: { v12: { frameHeight: SHORT } },
  render: function VariantsStory() {
    const [open, setOpen] = useState(false);
    const [pick, setPick] = useState<VariantPick>(BASE);
    const show = (next: Partial<VariantPick>) => {
      setPick({ ...BASE, ...next });
      setOpen(true);
    };
    const { size, kind, backdrop } = pick;
    return (
      <div style={choices}>
        <div style={choiceRow} role="group" aria-label="Size">
          <span style={choiceLabel}>Size</span>
          {SIZES.map((s) => (
            <Button
              size="sm"
              variant="outlined"
              key={s}
              onClick={() => show({ size: s })}>
              {s}
            </Button>
          ))}
        </div>
        <div style={choiceRow} role="group" aria-label="Kind">
          <span style={choiceLabel}>Kind</span>
          {(['passive', 'danger'] as const).map((k) => (
            <Button
              size="sm"
              variant="outlined"
              key={k}
              onClick={() => show({ kind: k })}>
              {k === 'passive' ? 'Passive' : 'Danger'}
            </Button>
          ))}
        </div>
        <div style={choiceRow} role="group" aria-label="Backdrop">
          <span style={choiceLabel}>Backdrop</span>
          {BACKDROPS.map((b, i) => (
            <Button
              size="sm"
              variant="outlined"
              key={b.name}
              onClick={() => show({ backdrop: i })}>
              {b.name}
            </Button>
          ))}
        </div>
        <Modal
          open={open}
          size={kind === 'standard' ? size : 'sm'}
          passiveModal={kind === 'passive'}
          danger={kind === 'danger'}
          backdrop={BACKDROPS[backdrop].backdrop}
          modalLabel={KINDS[kind].label ?? `Size ${size}`}
          modalHeading={KINDS[kind].heading}
          primaryButtonText={KINDS[kind].primary}
          secondaryButtonText={KINDS[kind].primary ? 'Cancel' : undefined}
          dangerDescription={
            kind === 'danger' ? 'Deletes the files permanently' : undefined
          }
          onRequestClose={() => setOpen(false)}
          onRequestSubmit={() => setOpen(false)}>
          <p style={text}>{KINDS[kind].body}</p>
        </Modal>
      </div>
    );
  },
};

/** A form. Submit shows the primary button's loading status, then the modal closes. */
export const WithForm = {
  parameters: { v12: { frameHeight: 380 } },
  render: function WithFormStory() {
    const [open, setOpen] = useState(false);
    const [status, setStatus] = useState<ModalLoadingStatus>('inactive');
    useEffect(() => {
      if (status !== 'active') {
        return;
      }
      const t = window.setTimeout(() => setStatus('finished'), 1200);
      return () => window.clearTimeout(t);
    }, [status]);
    return (
      <div style={stage}>
        <Button
          size="sm"
          variant="outlined"
          onClick={() => {
            setStatus('inactive');
            setOpen(true);
          }}>
          Add member
        </Button>
        <Modal
          open={open}
          modalLabel="Team"
          modalHeading="Add a member"
          primaryButtonText="Add"
          secondaryButtonText="Cancel"
          selectorPrimaryFocus="#modal-story-email"
          shouldSubmitOnEnter
          loadingStatus={status}
          loadingDescription={status === 'finished' ? 'Added' : 'Adding…'}
          onLoadingSuccess={() => setOpen(false)}
          onRequestClose={() => setOpen(false)}
          onRequestSubmit={() => setStatus('active')}>
          <div style={{ display: 'grid', gap: 16 }}>
            <TextInput
              id="modal-story-email"
              labelText="Email"
              type="email"
              defaultValue="ada@example.com"
            />
            <Select
              id="modal-story-role"
              labelText="Role"
              defaultValue="editor">
              <SelectItem value="viewer" text="Viewer" />
              <SelectItem value="editor" text="Editor" />
              <SelectItem value="admin" text="Admin" />
            </Select>
          </div>
        </Modal>
      </div>
    );
  },
};

const PARAGRAPHS = Array.from(
  { length: 10 },
  (_, i) =>
    `Section ${i + 1}. You keep the rights to what you upload. You can export or delete it at any time.`
);

/** A long body scrolls inside the modal. It is a focusable region, and a soft edge shows there is more. */
export const LongContent = {
  parameters: { v12: { frameHeight: 400 } },
  render: function LongContentStory() {
    const [open, setOpen] = useState(false);
    return (
      <div style={stage}>
        <Button size="sm" variant="outlined" onClick={() => setOpen(true)}>
          Read terms
        </Button>
        <Modal
          open={open}
          hasScrollingContent
          modalHeading="Terms of use"
          primaryButtonText="Accept"
          secondaryButtonText="Decline"
          onRequestClose={() => setOpen(false)}
          onRequestSubmit={() => setOpen(false)}>
          <div style={{ display: 'grid', gap: 16 }}>
            {PARAGRAPHS.map((p) => (
              <p key={p} style={text}>
                {p}
              </p>
            ))}
          </div>
        </Modal>
      </div>
    );
  },
};

const STEPS = [
  {
    title: 'Name the project',
    body: 'Pick a name people will recognize. You can change it later.',
  },
  {
    title: 'Choose a region',
    body: 'Data stays in the region you choose. Pick the one closest to your users.',
  },
  {
    title: 'Review',
    body: 'Everything is ready. Create the project to start adding members and data.',
  },
];

/** ComposedModal with its parts. Next swaps the body's content, out then in, and the modal re-centers. */
export const Composed = {
  parameters: { v12: { frameHeight: 300 } },
  render: function ComposedStory() {
    const [open, setOpen] = useState(false);
    const [step, setStep] = useState(0);
    const last = step === STEPS.length - 1;
    return (
      <div style={stage}>
        <Button
          size="sm"
          variant="outlined"
          onClick={() => {
            setStep(0);
            setOpen(true);
          }}>
          Create project
        </Button>
        <ComposedModal open={open} size="sm" onClose={() => setOpen(false)}>
          <ModalHeader
            label={`Step ${step + 1} of ${STEPS.length}`}
            title="Create a project"
          />
          <ModalBody swapKey={step}>
            <h3 style={{ margin: '0 0 8px' }}>{STEPS[step].title}</h3>
            <p style={text}>{STEPS[step].body}</p>
          </ModalBody>
          <ModalFooter
            primaryButtonText={last ? 'Create' : 'Next'}
            secondaryButtonText="Cancel"
            onRequestSubmit={() =>
              last ? setOpen(false) : setStep((s) => s + 1)
            }
          />
        </ComposedModal>
      </div>
    );
  },
};
