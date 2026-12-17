/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import React, { useState } from 'react';
import { ContentSwitcher, Switch } from '@carbon-labs/react-content-switcher';
import { SelectionPanels } from '../index';
import '../components/selection-kit.scss';
import mdx from './SelectionKit.mdx';

export default {
  title: 'V12/SelectionKit',
  component: SelectionPanels,
  tags: ['alpha'],
  parameters: {
    docs: {
      page: mdx,
    },
    v12: {
      motion: ['content-swap'],
      reduced: {},
      states: ['rest', 'switching'],
    },
  },
  argTypes: {
    fit: { control: 'inline-radio', options: ['content', 'largest'] },
    axis: { control: 'inline-radio', options: ['x', 'y'] },
    travel: { control: 'inline-radio', options: ['with', 'against'] },
  },
};

const PANELS = [
  { name: 'Overview', body: 'A short summary of the project.' },
  {
    name: 'Activity',
    body: 'The last ten changes, newest first. Each change names who made it and when, and links to what it changed.',
  },
  { name: 'Settings', body: 'Name, owner and visibility.' },
];

/** The panels a selection switches, here the content switcher's: the old content goes, then the new follows, the way the selection moved. */
export const Panels = {
  args: { fit: 'content', axis: 'x', travel: 'with' },
  render: function PanelsStory(args: {
    fit: 'content' | 'largest';
    axis: 'x' | 'y';
    travel: 'with' | 'against';
  }) {
    const [selected, setSelected] = useState(0);
    return (
      <div style={{ display: 'grid', gap: 16, maxWidth: 420 }}>
        <ContentSwitcher
          aria-label="Project"
          selectedIndex={selected}
          onChange={({ index }) => setSelected(index ?? 0)}>
          {PANELS.map((p) => (
            <Switch key={p.name} name={p.name} text={p.name} />
          ))}
        </ContentSwitcher>
        <SelectionPanels
          selectedIndex={selected}
          fit={args.fit}
          axis={args.axis}
          travel={args.travel}>
          {PANELS.map((p) => (
            <p key={p.name}>{p.body}</p>
          ))}
        </SelectionPanels>
      </div>
    );
  },
};

const VARIANTS: {
  label: string;
  fit: 'content' | 'largest';
  axis: 'x' | 'y';
  travel: 'with' | 'against';
}[] = [
  { label: 'Default', fit: 'content', axis: 'x', travel: 'with' },
  { label: 'fit="largest"', fit: 'largest', axis: 'x', travel: 'with' },
  { label: 'axis="y"', fit: 'content', axis: 'y', travel: 'with' },
  { label: 'travel="against"', fit: 'content', axis: 'x', travel: 'against' },
];

/** One switcher drives four panels, each with one option changed from the default. */
export const Options = {
  render: function OptionsStory() {
    const [selected, setSelected] = useState(0);
    return (
      <div style={{ display: 'grid', gap: 16 }}>
        <ContentSwitcher
          aria-label="Project"
          selectedIndex={selected}
          onChange={({ index }) => setSelected(index ?? 0)}>
          {PANELS.map((p) => (
            <Switch key={p.name} name={p.name} text={p.name} />
          ))}
        </ContentSwitcher>
        <div
          style={{
            display: 'grid',
            gap: 16,
            alignItems: 'start',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          }}>
          {VARIANTS.map(({ label, ...options }) => (
            <div key={label} style={{ display: 'grid', gap: 4 }}>
              <code style={{ fontSize: 12 }}>{label}</code>
              <SelectionPanels
                selectedIndex={selected}
                {...options}
                className="story-panels">
                {PANELS.map((p) => (
                  <p key={p.name} style={{ margin: 0, padding: 12 }}>
                    {p.body}
                  </p>
                ))}
              </SelectionPanels>
            </div>
          ))}
        </div>
        <style>
          {
            '.story-panels { border: 1px solid var(--cds-border-subtle); background: var(--cds-layer-01); }'
          }
        </style>
      </div>
    );
  },
};
