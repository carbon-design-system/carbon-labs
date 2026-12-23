/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from 'vitest';
import {
  bandOf,
  checksOf,
  controlsOf,
  fileOf,
  firstSentence,
  hrefOf,
  namesOf,
  parseRoute,
  propsOf,
  savedPicks,
  slugOf,
  storyTitle,
  captionOf,
  filtersOf,
  motionLineOf,
  tagsOf,
} from '../model';
import type { Facts, PageText } from '../model';

describe('slugs and routes', () => {
  it('slugs a story title', () => {
    expect(slugOf('Button')).toBe('button');
    expect(slugOf('DatePickerV2')).toBe('date-picker-v2');
    expect(slugOf('NotificationsPanel')).toBe('notifications-panel');
  });

  it('reads and writes a route', () => {
    expect(parseRoute('')).toEqual({ page: 'home' });
    expect(parseRoute('#/')).toEqual({ page: 'home' });
    expect(parseRoute('#/components/button')).toEqual({
      page: 'component',
      slug: 'button',
      story: undefined,
    });
    const route = { page: 'component', slug: 'modal', story: 'sizes' } as const;
    expect(parseRoute(hrefOf(route))).toEqual(route);
  });
});

describe('the components the story files name', () => {
  const keys = [
    './Button/__stories__/Button.stories.tsx',
    './Chat/__stories__/Chat.stories.tsx',
    './Chat/__stories__/TurnStatus.stories.tsx',
    './MotionIcons/__stories__/Gallery.stories.tsx',
    './Util/__stories__/Util.stories.tsx',
  ];

  it('names each folder, and a component with a page of its own in another folder', () => {
    const text = { 'V12/TurnStatus': {} };
    expect([...namesOf(keys, text)].sort()).toEqual([
      'Button',
      'Chat',
      'MotionIcons',
      'TurnStatus',
    ]);
  });

  it('finds each one its story file', () => {
    expect(fileOf(keys, 'Chat')).toBe('./Chat/__stories__/Chat.stories.tsx');
    expect(fileOf(keys, 'MotionIcons')).toBe(
      './MotionIcons/__stories__/Gallery.stories.tsx'
    );
    expect(fileOf(keys, 'TurnStatus')).toBe(
      './Chat/__stories__/TurnStatus.stories.tsx'
    );
    expect(fileOf(keys, 'Missing')).toBeUndefined();
  });
});

describe('the picks kept in this browser', () => {
  it('start on v12 light', () => {
    expect(savedPicks(null).theme).toBe('v12-light');
    expect(savedPicks('not json').theme).toBe('v12-light');
  });

  it('keep a v12 theme', () => {
    const picks = savedPicks(JSON.stringify({ theme: 'v12-dark', dir: 'rtl' }));
    expect(picks).toMatchObject({ theme: 'v12-dark', dir: 'rtl' });
  });

  it('read a v11 theme as the v12 theme of its side', () => {
    const theme = (t: string) => savedPicks(JSON.stringify({ theme: t })).theme;
    expect(theme('white')).toBe('v12-light');
    expect(theme('g10')).toBe('v12-light');
    expect(theme('g90')).toBe('v12-dark');
    expect(theme('g100')).toBe('v12-dark');
  });
});

describe('what the stories carry', () => {
  it('offers a control for each arg and each choice', () => {
    const controls = controlsOf(
      { children: 'Add', disabled: false, count: 2, renderIcon: () => null },
      {
        kind: { control: 'inline-radio', options: ['primary', 'danger'] },
        size: { control: 'select', options: ['sm', 'md'] },
        hidden: { control: false, options: ['a'] },
      }
    );
    expect(controls).toEqual([
      { name: 'children', kind: 'text' },
      { name: 'disabled', kind: 'boolean' },
      { name: 'count', kind: 'number' },
      { name: 'kind', kind: 'choice', options: ['primary', 'danger'] },
      { name: 'size', kind: 'choice', options: ['sm', 'md'] },
    ]);
  });

  it('reads the props from either docs shape, required first', () => {
    const component = {
      __docgenInfo: {
        props: {
          size: {
            tsType: {
              name: 'union',
              elements: [
                { name: 'literal', raw: "'sm'" },
                { name: 'literal', raw: "'md'" },
              ],
            },
            required: false,
            description: 'The size.',
            defaultValue: { value: "'md'" },
          },
          label: { type: { name: 'string' }, required: true, description: '' },
        },
      },
    };
    expect(propsOf(component)).toEqual([
      {
        name: 'label',
        type: 'string',
        required: true,
        defaultValue: undefined,
        description: '',
      },
      {
        name: 'size',
        type: "'sm' | 'md'",
        required: false,
        defaultValue: "'md'",
        description: 'The size.',
      },
    ]);
    expect(propsOf(undefined)).toEqual([]);
  });

  it('names a story and cuts a summary to its first sentence', () => {
    expect(storyTitle('WithForm')).toBe('With form');
    expect(storyTitle('Default', 'Default')).toBe('Default');
    expect(storyTitle('WithAssistant', 'With the assistant')).toBe(
      'With the assistant'
    );
    expect(firstSentence('A [link](https://x.test) here. Then more.')).toBe(
      'A link here.'
    );
    expect(firstSentence('The shared parts:\n- `Spinner`: the loader.')).toBe(
      'The shared parts.'
    );
    expect(firstSentence('> A gap\n> to fill. More.')).toBe('A gap to fill.');
  });
});

describe('the tags on a card', () => {
  const page = (facts: Partial<Facts>): PageText => ({
    title: 'X',
    summary: '',
    sections: [],
    facts: {
      status: 'draft',
      blocks: [],
      durations: [],
      unit: { files: 0, cases: 0 },
      scenes: 0,
      a11y: 0,
      reduced: null,
      ...facts,
    },
  });
  const texts = (t: ReturnType<typeof tagsOf>) => t.map((x) => x.text);

  it('names the blocks, the duration band, what checks it and the reduced path, in order', () => {
    const tags = tagsOf(
      page({
        blocks: ['Hover intent', 'Rollover'],
        durations: ['fast-01', 'fast-02', 'moderate-01'],
        unit: { files: 2, cases: 17 },
        scenes: 1,
        a11y: 1,
        reduced: 'at-once',
      })
    );
    expect(texts(tags)).toEqual([
      'Hover intent',
      'Rollover',
      'fast-01 to moderate-01',
      '17 tests · 1 scene · axe',
      '+1',
    ]);
    expect(tags.map((t) => [t.kind, t.type])).toEqual([
      ['block', 'purple'],
      ['block', 'purple'],
      ['speed', 'cyan'],
      ['checks', 'green'],
      ['more', 'outline'],
    ]);
    expect(tags[4].title).toBe('Reduced motion: at once');
  });

  it('says so when nothing checks a component, and names a lone token', () => {
    expect(
      tagsOf(page({ blocks: ['Selection'], durations: ['fast-02'] })).map(
        (t) => [t.text, t.type]
      )
    ).toEqual([
      ['Selection', 'purple'],
      ['fast-02', 'cyan'],
      ['No tests', 'outline'],
    ]);
  });

  it('never says draft, which every component is, but a status past it', () => {
    expect(texts(tagsOf(page({ status: 'draft' })))).toEqual(['No tests']);
    expect(texts(tagsOf(page({ status: 'preview' })))).toEqual([
      'No tests',
      'preview',
    ]);
  });

  it('keeps to four tags and two blocks, and counts the rest', () => {
    const tags = tagsOf(
      page({
        blocks: ['A', 'B', 'C', 'D'],
        durations: ['fast-01'],
        unit: { files: 1, cases: 3 },
        reduced: 'mixed',
      })
    );
    expect(texts(tags)).toEqual(['A', 'B', 'fast-01', '3 tests', '+3']);
    const more = tags[tags.length - 1];
    expect(more.kind).toBe('more');
    expect(more.title).toBe(
      'Reduced motion: at once and on a shorter clock, C, D'
    );
  });

  it('keeps green for the checks: the reduced path has a hue of its own', () => {
    const wordsOf = (reduced: Facts['reduced']) =>
      tagsOf(page({ reduced })).find((t) => t.kind === 'reduced');
    expect(wordsOf('at-once')).toMatchObject({
      text: 'Reduced: at once',
      type: 'magenta',
      title: 'Reduced motion: at once',
    });
    expect(wordsOf('shorter-clock')).toMatchObject({
      text: 'Reduced: shorter clock',
      type: 'magenta',
    });
    expect(wordsOf('mixed')).toMatchObject({
      text: 'Reduced: both',
      type: 'magenta',
      title: 'Reduced motion: at once and on a shorter clock',
    });
    const all = tagsOf(
      page({
        blocks: ['A'],
        durations: ['fast-01'],
        unit: { files: 1, cases: 3 },
        reduced: 'at-once',
      })
    );
    expect(all.filter((t) => t.type === 'green').map((t) => t.kind)).toEqual([
      'checks',
    ]);
  });

  it('has none for a component with no facts', () => {
    expect(tagsOf({ title: 'X', summary: '', sections: [] })).toEqual([]);
    expect(tagsOf(undefined)).toEqual([]);
  });

  it('reads a band and the checks in words', () => {
    expect(bandOf([])).toBe('');
    expect(bandOf(['fast-01'])).toBe('fast-01');
    expect(bandOf(['fast-01', 'moderate-02', 'slow-01'])).toBe(
      'fast-01 to slow-01'
    );
    expect(
      checksOf({
        ...(page({}).facts as Facts),
        unit: { files: 1, cases: 1 },
        scenes: 2,
      })
    ).toBe('1 test · 2 scenes');
  });
});

describe('the motion line', () => {
  const facts = (f: Partial<Facts>): PageText => ({
    title: 'X',
    summary: '',
    sections: [],
    facts: {
      status: null,
      blocks: [],
      durations: [],
      unit: { files: 0, cases: 0 },
      scenes: 0,
      a11y: 0,
      reduced: null,
      ...f,
    },
  });

  it('says the blocks, the band and the reduced path in one line', () => {
    expect(
      motionLineOf(
        facts({
          blocks: ['Hover intent', 'Rollover'],
          durations: ['fast-01', 'moderate-01'],
          reduced: 'shorter-clock',
        })
      )
    ).toBe(
      'Hover intent, Rollover · fast-01 to moderate-01 · Reduced motion: on a shorter clock'
    );
  });

  it('says so where there is no motion, and nothing where there are no facts', () => {
    expect(motionLineOf(facts({}))).toBe('No motion of its own.');
    expect(motionLineOf(undefined)).toBe('');
  });
});

describe('the home page filters', () => {
  it('are the blocks and the reduced path, as the card words them', () => {
    const text: PageText = {
      title: 'X',
      summary: '',
      sections: [],
      facts: {
        status: null,
        blocks: ['Rollover', 'Snap', 'Feedback'],
        durations: ['fast-01'],
        unit: { files: 1, cases: 4 },
        scenes: 0,
        a11y: 0,
        reduced: 'at-once',
      },
    };
    expect(filtersOf(text)).toEqual([
      'Rollover',
      'Snap',
      'Feedback',
      'Reduced: at once',
    ]);
    expect(filtersOf(undefined)).toEqual([]);
  });
});

describe("a story's caption", () => {
  it('is the first sentence, the rest to open', () => {
    expect(captionOf('')).toEqual({ line: '', more: '' });
    expect(captionOf('One line only.')).toEqual({
      line: 'One line only.',
      more: '',
    });
    expect(
      captionOf('Watch the fill. It moves on press.\n\nSecond paragraph.')
    ).toEqual({
      line: 'Watch the fill.',
      more: 'It moves on press.\n\nSecond paragraph.',
    });
  });
});
