/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import React, { type ReactNode } from 'react';
import { Button } from '@carbon-labs/react-button';
import { Tag } from '@carbon-labs/react-tag';
import {
  BrandZone,
  KIT_BRANDS,
  KitDefaults,
  useKitDefaults,
  type KitDefaultsValue,
} from '../index';
import mdx from './KitDefaults.mdx';

// KitDefaults has no motion of its own: it sets the defaults the components
// inside read.
export default {
  title: 'V12/KitDefaults',
  component: KitDefaults,
  tags: ['alpha'],
  parameters: {
    docs: {
      page: mdx,
    },
    v12: { motion: [], reduced: {}, states: ['rest'] },
  },
};

const KEYS = [
  'density',
  'corners',
  'containerCorners',
  'frame',
  'variant',
  'brand',
  'shadow',
] as const;

const small = { fontSize: 12, color: 'var(--cds-text-secondary)' };

/** What a component inside reads: each value, marked as set here or inherited, the way it is resolved. */
function Readout({ sets }: { sets: KitDefaultsValue }) {
  const read = useKitDefaults();
  const keys = KEYS.filter((k) => read[k] !== undefined);
  return (
    <dl
      style={{
        display: 'grid',
        gridTemplateColumns: 'auto 1fr',
        gap: '2px 12px',
        margin: 0,
        ...small,
      }}>
      {keys.map((k) => {
        const here = sets[k] !== undefined;
        return (
          <React.Fragment key={k}>
            <dt>{k}</dt>
            <dd
              style={{
                margin: 0,
                color: here
                  ? 'var(--cds-text-primary)'
                  : 'var(--cds-text-secondary)',
                fontWeight: here ? 600 : 400,
              }}>
              {String(read[k])}
              {here
                ? ''
                : k === 'containerCorners' && sets.corners
                  ? ' (from corners)'
                  : ' (inherited)'}
            </dd>
          </React.Fragment>
        );
      })}
    </dl>
  );
}

/** A provider drawn as a box: what it sets, what a component inside reads, and two real components that follow it. */
function Zone({
  title,
  sets,
  own,
  children,
}: {
  title: string;
  own: 'sm' | 'lg';
  sets: KitDefaultsValue;
  children?: ReactNode;
}) {
  return (
    <KitDefaults {...sets}>
      <div
        style={{
          display: 'grid',
          gap: 12,
          padding: 12,
          border: '1px solid var(--cds-border-strong)',
          background: 'var(--cds-layer-01)',
          color: 'var(--cds-text-primary)',
        }}>
        <strong>{title}</strong>
        <Readout sets={sets} />
        <div
          style={{
            display: 'flex',
            gap: 8,
            alignItems: 'center',
            flexWrap: 'wrap',
          }}>
          <Button kind="primary">Button</Button>
          <Button kind="primary" size={own}>
            size="{own}"
          </Button>
          <Tag arrive={false}>Tag</Tag>
        </div>
        <span style={small}>
          The second button gives its own size, so the provider's density does
          not reach it.
        </span>
        {children}
      </div>
    </KitDefaults>
  );
}

/** One hue's hero fill, as every hero component in the zone draws it. */
function Hero({ brand }: { brand: string }) {
  return (
    <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
      <span
        style={{
          display: 'inline-block',
          inlineSize: 32,
          blockSize: 20,
          background: 'var(--cds-hero-fill)',
        }}
      />
      {brand}
    </span>
  );
}

/** A provider nested in another: the inner one changes what it sets and keeps the rest. The brand zones show each hue's hero fill. */
export const Default = {
  render: () => (
    <div style={{ display: 'grid', gap: 16, maxInlineSize: 560 }}>
      <Zone
        title="Outer provider"
        sets={{ density: 'compact', corners: 'rounded' }}
        own="lg">
        <Zone
          title="Inner provider, nested"
          sets={{ density: 'spacious', corners: 'full' }}
          own="sm"
        />
      </Zone>
      <div
        style={{
          display: 'flex',
          gap: 16,
          flexWrap: 'wrap',
          alignItems: 'center',
        }}>
        <span style={small}>brand</span>
        {KIT_BRANDS.map((brand) => (
          <BrandZone key={brand} brand={brand}>
            <Hero brand={brand} />
          </BrandZone>
        ))}
      </div>
    </div>
  ),
};
