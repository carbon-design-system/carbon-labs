/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The home page: its header, then every component by category, each a
// clickable Tile (one target: the tile is the link) with its name, the first
// sentence of its summary and tags for what it is made of and checked by
// (`tagsOf`: its motion building blocks, its duration band, its tests, its
// reduced-motion path), colored by kind, and a search that narrows them by
// name and summary.

import React, { useMemo, useState } from 'react';
import { Search } from '@carbon-labs/react-search';
import { SelectableTag, Tag } from '@carbon-labs/react-tag';
import { ClickableTile } from '@carbon-labs/react-tile';
import { filtersOf, firstSentence, groupsOf, hrefOf, tagsOf } from './model';
import type { Entry } from './model';
import { inline } from './markdown';
import { PageTop } from './PageTop';

export function Home({ groups }: { groups: ReturnType<typeof groupsOf> }) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const matches = (e: Entry) =>
    !q ||
    e.name.toLowerCase().includes(q) ||
    e.title.toLowerCase().includes(q) ||
    (e.text?.summary ?? '').toLowerCase().includes(q);
  // The motion filters on: an entry shows when it has every one.
  const [on, setOn] = useState<string[]>([]);
  const toggle = (f: string) =>
    setOn((l) => (l.includes(f) ? l.filter((x) => x !== f) : [...l, f]));
  const has = (e: Entry) => {
    const own = filtersOf(e.text);
    return on.every((f) => own.includes(f));
  };
  const vocab = useMemo(() => {
    const n = new Map<string, number>();
    for (const g of groups)
      for (const e of g.entries)
        for (const f of filtersOf(e.text)) n.set(f, (n.get(f) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [groups]);
  const shown = groups
    .map((g) => ({
      ...g,
      entries: g.entries.filter((e) => matches(e) && has(e)),
    }))
    .filter((g) => g.entries.length);
  const count = shown.reduce((n, g) => n + g.entries.length, 0);

  return (
    <div className="v12r-page">
      <PageTop
        title="Components"
        subtitle="Every v12 component by category, each with its examples, its settings, its motion and its props. The settings in the header apply to all of them."
      />
      <div className="v12r-page__body">
        <div className="v12r-home-search">
          <Search
            id="v12r-search"
            labelText="Search components"
            placeholder="Search"
            size="md"
            value={query}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
              setQuery(e.target.value)
            }
          />
        </div>
        <div
          className="v12r-filters"
          role="group"
          aria-label="Filter by motion building block or reduced-motion path">
          {vocab.map(([f, n]) => (
            <SelectableTag
              key={f}
              size="sm"
              type={f.startsWith('Reduced') ? 'magenta' : 'purple'}
              selected={on.includes(f)}
              title={`${n} ${n === 1 ? 'component' : 'components'}`}
              onChange={() => toggle(f)}>
              {f}
            </SelectableTag>
          ))}
        </div>
        <p className="v12r-count" aria-live="polite">
          {count === 1 ? '1 component' : `${count} components`}
        </p>
        {shown.map((g) => (
          <section
            key={g.id}
            className="v12r-category"
            aria-labelledby={`v12r-cat-${g.id}`}>
            <h2 id={`v12r-cat-${g.id}`} className="v12r-category__title">
              {g.title}
            </h2>
            <p className="v12r-category__summary">{g.summary}</p>
            <ul className="v12r-cards">
              {g.entries.map((e) => (
                <li key={e.name}>
                  <Card entry={e} on={on} onFilter={toggle} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

function Card({
  entry,
  on,
  onFilter,
}: {
  entry: Entry;
  on: string[];
  onFilter: (f: string) => void;
}) {
  // What a pointer can click to filter by (a card stays one target for the
  // keyboard and a screen reader; the filters above are the controls).
  const tags = tagsOf(entry.text);
  const filter = (t: (typeof tags)[number]) =>
    t.kind === 'block' || t.kind === 'reduced' ? t.text : null;
  return (
    <ClickableTile
      className="v12r-card"
      href={hrefOf({ page: 'component', slug: entry.slug })}
      footer={
        <span className="v12r-card__tags">
          {tags.map((t) => {
            const f = filter(t);
            return (
              <Tag
                key={`${t.kind}:${t.text}`}
                size="sm"
                // What checks it is facts, not what the card is about: quiet.
                type={t.kind === 'checks' ? 'outline' : t.type}
                title={f ? `Filter by ${t.text}` : t.title}
                className={`v12r-card__tag v12r-card__tag--${t.kind}${
                  f ? ' v12r-card__tag--filter' : ''
                }${f && on.includes(f) ? ' v12r-card__tag--on' : ''}`}
                onClick={
                  f
                    ? (e: React.MouseEvent) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onFilter(f);
                      }
                    : undefined
                }>
                {t.text}
              </Tag>
            );
          })}
        </span>
      }>
      <span className="v12r-card__title">{entry.title}</span>
      <span className="v12r-card__summary">
        {entry.text?.summary ? inline(firstSentence(entry.text.summary)) : null}
      </span>
    </ClickableTile>
  );
}
