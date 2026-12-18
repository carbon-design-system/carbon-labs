/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import React from 'react';
import { Button } from '@carbon-labs/react-button';
import { Tag } from '@carbon-labs/react-tag';
import { ThemeZone } from '../index';
import mdx from './ThemeZone.mdx';

// A theme zone has no motion of its own: it sets the theme the components
// inside draw in.
export default {
  title: 'V12/ThemeZone',
  component: ThemeZone,
  tags: ['alpha'],
  parameters: {
    docs: {
      page: mdx,
    },
    v12: { motion: [], reduced: {}, states: ['rest'] },
  },
};

const box = {
  display: 'grid',
  gap: 8,
  alignContent: 'start',
  padding: '0.75rem',
  background: 'var(--cds-layer-01)',
  color: 'var(--cds-text-primary)',
  border: '1px solid var(--cds-border-subtle)',
};

/** What sits in each zone, drawn in the zone's theme. */
function Inside({ label }: { label: string }) {
  return (
    <>
      <strong>{label}</strong>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <Button size="sm" kind="primary">
          Button
        </Button>
        <Tag arrive={false}>Tag</Tag>
      </div>
    </>
  );
}

/** Each zone in a row, then an inverse zone inside a dark one. */
export const Default = {
  render: () => (
    <div
      style={{
        display: 'grid',
        gap: 8,
        alignItems: 'start',
        gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
      }}>
      {(['page', 'light', 'dark', 'inverse'] as const).map((theme) => (
        <ThemeZone key={theme} theme={theme} style={box}>
          <Inside label={theme} />
        </ThemeZone>
      ))}
      <ThemeZone theme="dark" style={box}>
        <Inside label="dark" />
        <ThemeZone theme="inverse" style={box}>
          <Inside label="inverse, inside dark" />
        </ThemeZone>
      </ThemeZone>
    </div>
  ),
};
