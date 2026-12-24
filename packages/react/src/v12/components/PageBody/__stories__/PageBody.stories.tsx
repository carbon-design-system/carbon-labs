/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import React, { type CSSProperties } from 'react';
import { PageHeader } from '@carbon-labs/react-page-header';
import { PageBody, type PageBodyProps } from '../index';
import mdx from './PageBody.mdx';

// A page body is layout: it has no motion, and reduced motion changes nothing.
export default {
  title: 'V12/PageBody',
  component: PageBody,
  tags: ['alpha'],
  parameters: {
    layout: 'fullscreen',
    docs: {
      page: mdx,
    },
    v12: { motion: [], reduced: {}, states: ['rest'] },
  },
  argTypes: {
    inset: { control: 'inline-radio', options: ['page', 'flush'] },
    gap: {
      control: 'inline-radio',
      options: ['compact', 'default', 'spacious'],
    },
    children: { control: false },
  },
  args: { inset: 'page' },
};

const section: CSSProperties = {
  padding: 16,
  margin: 0,
  background: 'var(--cds-layer-01, #f4f4f4)',
  borderRadius: 8,
};

const SECTIONS = ['Summary', 'Traffic', 'Recent deployments'];

/** A page header and the body under it: the title on the sections' edge, with no inset set. */
export const Default = {
  render: (args: PageBodyProps) => (
    <div>
      <PageHeader
        title="Deployments"
        subtitle="Every service, in the order it last changed."
      />
      <PageBody {...args}>
        {SECTIONS.map((name) => (
          <section key={name} style={section}>
            {name}
          </section>
        ))}
      </PageBody>
    </div>
  ),
};

/** `inset="flush"`: no gutter, for a body in a box that has its own. */
export const Flush = {
  args: { inset: 'flush' },
  render: (args: PageBodyProps) => (
    <div style={{ padding: 16 }}>
      <PageBody {...args}>
        {SECTIONS.map((name) => (
          <section key={name} style={section}>
            {name}
          </section>
        ))}
      </PageBody>
    </div>
  ),
};

/** `--cds-page-gutter` set round them both: the header takes it as the body does. */
export const Gutter = {
  render: (args: PageBodyProps) => (
    <div style={{ '--cds-page-gutter': '2rem' } as CSSProperties}>
      {Default.render(args)}
    </div>
  ),
};
