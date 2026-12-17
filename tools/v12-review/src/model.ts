/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// What the review app knows, apart from drawing it: its routes, the picks it
// keeps, the stories it loads and what it reads from them (props, controls).

import { useEffect, useState } from 'react';
import { DEFAULT_GLOBALS, readGlobals } from '@carbon-labs/v12-workbench';
import type { WorkbenchGlobals } from '@carbon-labs/v12-workbench';
import { CATEGORIES, EXPERIENCES, LEFT_OUT } from './categories';
import type { Category } from './categories';
import content from './content.json';

/* ── the components ─────────────────────────────────────────────────────── */

/** A story module, as the bundler gives it. */
export type StoryModule = Record<string, unknown> & {
  default: Record<string, unknown>;
};

/** The story files, by path (`./<Name>/__stories__/<Name>.stories.tsx`), loaded on request. */
export interface StoryFiles {
  keys(): string[];
  (key: string): Promise<StoryModule>;
}

/**
 * What a component's folder, stories and checks give its card: computed by
 * scripts/content.js (`factsOf`), never written by hand.
 */
export interface Facts {
  /** The labs status its manifest row records (null: none). */
  status: string | null;
  /** The motion building blocks its source uses, the ones fewest components use first. */
  blocks: string[];
  /** The duration tokens its source reads, slowest last (`fast-01`, `moderate-02`). */
  durations: string[];
  /** Its unit test files, and the test cases in them. */
  unit: { files: number; cases: number };
  /** The behavior scenarios that cover it. */
  scenes: number;
  /** The accessibility scenes that cover it. */
  a11y: number;
  /** The reduced-motion path its stories declare (mixed: both kinds). */
  reduced: 'at-once' | 'shorter-clock' | 'mixed' | null;
}

/** One docs page's text (scripts/content.js). */
export interface PageText {
  title: string;
  summary: string;
  sections: { title: string; text: string }[];
  facts?: Facts;
}

/** What a tag says: a motion building block, a duration band, what checks it, its reduced path, its status, or how many more there are. */
export type CardTagKind =
  | 'block'
  | 'speed'
  | 'checks'
  | 'reduced'
  | 'status'
  | 'more';

/** A card's tag: its words, its kind and the Tag color of its kind. */
export interface CardTag {
  text: string;
  kind: CardTagKind;
  /**
   * The Tag's `type`: one hue for each kind (green is only what checks it); an
   * outline for a gap, a status and the count (the gray tag's text reads 3.8:1
   * to 4.1:1 on its fill, the outline's text 5.1:1 or more on a card).
   */
  type: 'purple' | 'cyan' | 'green' | 'magenta' | 'outline';
  /** The tags a count stands for, for a screen reader and a tooltip. */
  title?: string;
}

/** The most tags a card names before the rest become one count. */
export const MAX_TAGS = 4;

/** The most motion building blocks a card names; the rest are counted. */
export const MAX_BLOCKS = 2;

/**
 * The reduced-motion path as a tag says it and as its tooltip spells it out:
 * `both` is some stories that land at once and some on a shorter clock.
 */
const REDUCED_WORDS = {
  'at-once': { tag: 'at once', title: 'at once' },
  'shorter-clock': { tag: 'shorter clock', title: 'on a shorter clock' },
  mixed: { tag: 'both', title: 'at once and on a shorter clock' },
} as const;

/** The duration tokens as a band: one token, or the fastest to the slowest. */
export function bandOf(durations: string[]): string {
  return durations.length > 1
    ? `${durations[0]} to ${durations[durations.length - 1]}`
    : (durations[0] ?? '');
}

/** What checks a component, in words: its unit tests, its behavior scenes and its accessibility scenes. */
export function checksOf(facts: Facts): string {
  const parts = [
    facts.unit.cases > 0 &&
      `${facts.unit.cases} ${facts.unit.cases === 1 ? 'test' : 'tests'}`,
    facts.scenes > 0 &&
      `${facts.scenes} ${facts.scenes === 1 ? 'scene' : 'scenes'}`,
    facts.a11y > 0 && 'axe',
  ].filter((p): p is string => !!p);
  return parts.join(' · ');
}

/**
 * What a card's tags can filter the home page by: each motion building block
 * it uses and its reduced-motion path, worded as the card's tags word them
 * (`Rollover`, `Reduced: at once`).
 */
export function filtersOf(text: PageText | undefined): string[] {
  const facts = text?.facts;
  if (!facts) {
    return [];
  }
  return [
    ...facts.blocks,
    ...(facts.reduced ? [`Reduced: ${REDUCED_WORDS[facts.reduced].tag}`] : []),
  ];
}

/**
 * A component's motion in one line, for the top of its page: the building
 * blocks it uses, the duration tokens as a band and its reduced-motion path
 * (`Hover intent, Rollover · fast-01 to moderate-01 · Reduced motion: on a
 * shorter clock`). Empty where the page has no facts; "No motion of its own"
 * where its source names no block and no duration.
 */
export function motionLineOf(text: PageText | undefined): string {
  const facts = text?.facts;
  if (!facts) {
    return '';
  }
  const parts = [
    facts.blocks.length ? facts.blocks.join(', ') : '',
    facts.durations.length ? bandOf(facts.durations) : '',
  ].filter(Boolean);
  const reduced = facts.reduced
    ? `Reduced motion: ${REDUCED_WORDS[facts.reduced].title}`
    : '';
  if (!parts.length && !reduced) {
    return 'No motion of its own.';
  }
  return [...(parts.length ? [parts.join(' · ')] : []), reduced]
    .filter(Boolean)
    .join(' · ');
}

/**
 * A component's tags for its card, each a fact computed from its source and
 * its checks (scripts/content.js): the motion building blocks it uses, the
 * duration tokens it reads (as a band), what checks it, the reduced-motion
 * path it declares and a labs status past draft (every component is draft
 * today, so draft says nothing). It names no more than `MAX_TAGS`, in that
 * order with at most `MAX_BLOCKS` blocks; the rest are one count after them,
 * whose title lists them.
 */
export function tagsOf(text: PageText | undefined): CardTag[] {
  const facts = text?.facts;
  if (!facts) {
    return [];
  }
  const blocks = facts.blocks.map(
    (b): CardTag => ({ text: b, kind: 'block', type: 'purple' })
  );
  const checks = checksOf(facts);
  const all: CardTag[] = [
    ...blocks.slice(0, MAX_BLOCKS),
    ...(facts.durations.length
      ? [
          {
            text: bandOf(facts.durations),
            kind: 'speed' as const,
            type: 'cyan' as const,
          },
        ]
      : []),
    checks
      ? { text: checks, kind: 'checks', type: 'green' }
      : { text: 'No tests', kind: 'checks', type: 'outline' },
    ...(facts.reduced
      ? [
          {
            text: `Reduced: ${REDUCED_WORDS[facts.reduced].tag}`,
            kind: 'reduced' as const,
            type: 'magenta' as const,
            title: `Reduced motion: ${REDUCED_WORDS[facts.reduced].title}`,
          },
        ]
      : []),
    ...(facts.status && facts.status !== 'draft'
      ? [
          {
            text: facts.status,
            kind: 'status' as const,
            type: 'outline' as const,
          },
        ]
      : []),
    ...blocks.slice(MAX_BLOCKS),
  ];
  if (all.length <= MAX_TAGS) {
    return all;
  }
  const hidden = all.slice(MAX_TAGS);
  return [
    ...all.slice(0, MAX_TAGS),
    {
      text: `+${hidden.length}`,
      kind: 'more',
      type: 'outline',
      title: hidden.map((t) => t.title ?? t.text).join(', '),
    },
  ];
}

/** A component in the app. */
export interface Entry {
  /** Its story title under V12/: `DatePickerV2`. */
  name: string;
  /** Its docs page's title: `Date picker`. */
  title: string;
  slug: string;
  file: string;
  text: PageText | undefined;
}

const TEXT = content as Record<string, PageText>;

/** `DatePickerV2` → `date-picker-v2`. */
export function slugOf(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1-$2')
    .toLowerCase();
}

/**
 * The story file of a component: `<Name>/__stories__/<Name>.stories.tsx`,
 * else the folder's first, else a `<Name>.stories.tsx` in another's folder.
 */
export function fileOf(keys: string[], name: string): string | undefined {
  const own = `./${name}/__stories__/${name}.stories.tsx`;
  return keys.includes(own)
    ? own
    : (keys.find((k) => k.startsWith(`./${name}/__stories__/`)) ??
        keys.find((k) => k.endsWith(`/__stories__/${name}.stories.tsx`)));
}

/**
 * The components a story file names: its folder, and a component that keeps
 * its own page in another's folder (a stories file named for it, with a docs
 * page of its own in `text`).
 */
export function namesOf(
  keys: string[],
  text: Record<string, unknown> = TEXT
): Set<string> {
  const names = new Set<string>();
  for (const k of keys) {
    const m = /^\.\/([^/]+)\/__stories__\/([^/]+)\.stories\.tsx$/.exec(k);
    if (!m) continue;
    names.add(m[1]);
    if (m[2] !== m[1] && `V12/${m[2]}` in text) names.add(m[2]);
  }
  for (const n of LEFT_OUT) names.delete(n);
  return names;
}

/** Every component with a story file, by name. */
export function entriesOf(files: StoryFiles): Map<string, Entry> {
  const keys = files.keys();
  const names = namesOf(keys);
  const out = new Map<string, Entry>();
  for (const name of [...names].sort()) {
    const file = fileOf(keys, name);
    if (!file) continue;
    const text = TEXT[`V12/${name}`] ?? EXPERIENCES[name];
    out.set(name, {
      name,
      title: text?.title || name,
      slug: slugOf(name),
      file,
      text,
    });
  }
  return out;
}

/** The categories with their components, and a last one for those no category lists. */
export function groupsOf(
  entries: Map<string, Entry>
): (Category & { entries: Entry[] })[] {
  const placed = new Set(CATEGORIES.flatMap((c) => c.names));
  const rest = [...entries.keys()].filter((n) => !placed.has(n));
  const all: Category[] = [
    ...CATEGORIES,
    ...(rest.length
      ? [
          {
            id: 'unsorted',
            title: 'Not yet sorted',
            summary: 'Components no category lists yet.',
            names: rest,
          },
        ]
      : []),
  ];
  return all
    .map((c) => ({
      ...c,
      entries: c.names
        .map((n) => entries.get(n))
        .filter((e): e is Entry => !!e),
    }))
    .filter((c) => c.entries.length);
}

/** The first sentence of a summary, with its Markdown marks left in but its links as text. */
export function firstSentence(text: string): string {
  // A link's text only: the sentence sits inside a card's own link. A quote
  // reads as its text.
  const flat = text
    .replace(/^>\s?/gm, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  const end = /[.!?:](\s|$)/.exec(flat);
  if (!end) {
    return flat;
  }
  // A sentence that leads into a list ends there, as a sentence.
  const sentence = flat.slice(0, end.index + 1);
  return sentence.endsWith(':') ? `${sentence.slice(0, -1)}.` : sentence;
}

/* ── routes ─────────────────────────────────────────────────────────────── */

export type Route =
  | { page: 'home' }
  | { page: 'component'; slug: string; story?: string };

/** `#/components/button/kinds` → the Button page at its Kinds story. */
export function parseRoute(hash: string): Route {
  const m = /^#\/components\/([^/?#]+)(?:\/([^/?#]+))?/.exec(hash);
  return m ? { page: 'component', slug: m[1], story: m[2] } : { page: 'home' };
}

export function hrefOf(route: Route): string {
  return route.page === 'home'
    ? '#/'
    : `#/components/${route.slug}${route.story ? `/${route.story}` : ''}`;
}

/** The route, following the address. */
export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const on = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

/* ── the picks ──────────────────────────────────────────────────────────── */

const PICKS_KEY = 'v12-review:picks';

/**
 * The picks kept in this browser, read back: each checked against its list,
 * a v11 theme as the v12 theme of its side (white and g10 as v12 light, g90
 * and g100 as v12 dark). None, or unreadable: the defaults, v12 light.
 *
 * @param saved What was kept, as stored.
 * @returns The picks.
 */
export function savedPicks(saved: string | null): WorkbenchGlobals {
  if (!saved) return DEFAULT_GLOBALS;
  try {
    return readGlobals(JSON.parse(saved));
  } catch {
    return DEFAULT_GLOBALS;
  }
}

/** The picks, kept for the next visit in this browser. */
export function usePicks(): [
  WorkbenchGlobals,
  (next: Partial<WorkbenchGlobals>) => void,
] {
  const [picks, setPicks] = useState<WorkbenchGlobals>(() => {
    try {
      return savedPicks(window.localStorage.getItem(PICKS_KEY));
    } catch {
      return DEFAULT_GLOBALS;
    }
  });
  const update = (next: Partial<WorkbenchGlobals>) =>
    setPicks((p) => {
      const merged = { ...p, ...next };
      try {
        window.localStorage.setItem(PICKS_KEY, JSON.stringify(merged));
      } catch {
        // Not kept: the picks still hold for this visit.
      }
      return merged;
    });
  return [picks, update];
}

/* ── what the stories carry ─────────────────────────────────────────────── */

/** A prop as the props table shows it. */
export interface PropRow {
  name: string;
  type: string;
  required: boolean;
  defaultValue?: string;
  description: string;
}

interface DocgenType {
  name?: string;
  raw?: string;
  value?: unknown;
  elements?: DocgenType[];
}

interface DocgenProp {
  type?: DocgenType;
  tsType?: DocgenType;
  required?: boolean;
  description?: string;
  defaultValue?: { value?: string } | null;
}

/** A type as a short string: the raw text if there is one, else its name. */
function typeText(t: DocgenType | undefined): string {
  if (!t) return '';
  if (t.raw) return t.raw;
  if (t.name === 'union' && t.elements)
    return t.elements.map(typeText).join(' | ');
  if (t.name === 'enum' && Array.isArray(t.value))
    return (t.value as { value: string }[]).map((v) => v.value).join(' | ');
  return t.name ?? '';
}

/**
 * The props of a component, from the docs information the build attaches to
 * it, required first and then by name.
 *
 * @param component the story file's `component`
 */
export function propsOf(component: unknown): PropRow[] {
  const info = (
    component as {
      __docgenInfo?: { props?: Record<string, DocgenProp> };
    } | null
  )?.__docgenInfo;
  if (!info?.props) return [];
  return Object.entries(info.props)
    .map(([name, p]) => ({
      name,
      type: typeText(p.tsType ?? p.type),
      required: !!p.required,
      defaultValue: p.defaultValue?.value ?? undefined,
      description: p.description ?? '',
    }))
    .sort(
      (a, b) =>
        Number(b.required) - Number(a.required) || a.name.localeCompare(b.name)
    );
}

/** One setting on a story: what kind of control, and its choices. */
export type Control =
  | { name: string; kind: 'choice'; options: string[] }
  | { name: string; kind: 'boolean' }
  | { name: string; kind: 'text' }
  | { name: string; kind: 'number' };

interface ArgType {
  control?: string | false | { type?: string };
  options?: unknown[];
}

/**
 * The settings a story offers: each arg it sets, and each prop its file gives
 * a control with choices. A function or an element has none.
 *
 * @param args the story's args
 * @param argTypes the story's and its file's argTypes
 */
export function controlsOf(
  args: Record<string, unknown>,
  argTypes: Record<string, ArgType>
): Control[] {
  const names = new Set([
    ...Object.keys(args),
    ...Object.entries(argTypes)
      .filter(([, t]) => t.options && t.control !== false)
      .map(([n]) => n),
  ]);
  const out: Control[] = [];
  for (const name of names) {
    const type = argTypes[name] ?? {};
    if (type.control === false) continue;
    const value = args[name];
    if (
      type.options?.length &&
      type.options.every((o) => typeof o === 'string')
    )
      out.push({ name, kind: 'choice', options: type.options as string[] });
    else if (typeof value === 'boolean') out.push({ name, kind: 'boolean' });
    else if (typeof value === 'number') out.push({ name, kind: 'number' });
    else if (typeof value === 'string') out.push({ name, kind: 'text' });
  }
  return out;
}

/** A story's own description: the comment above it in its file. */
export function storyDescription(parameters: unknown): string {
  const docs = (parameters as { docs?: { description?: { story?: string } } })
    ?.docs;
  return docs?.description?.story ?? '';
}

/**
 * A story's caption on the review page: its first sentence, as the one line to
 * read, and the rest (the sentence's remainder and every later paragraph) to
 * open on request. The story's own comment is untouched.
 */
export function captionOf(description: string): { line: string; more: string } {
  const text = description.trim();
  if (!text) {
    return { line: '', more: '' };
  }
  const [first, ...later] = text.split(/\n\s*\n/);
  const end = first.match(/[.!?](\s|$)/);
  const cut = end?.index !== undefined ? end.index + 1 : first.length;
  const line = first.slice(0, cut).trim();
  const more = [first.slice(cut).trim(), ...later.map((l) => l.trim())]
    .filter(Boolean)
    .join('\n\n');
  return { line, more };
}

/** `SelectionAndNavigation` → `Selection and navigation`; a story's own name wins. */
export function storyTitle(exportName: string, storyName?: string): string {
  if (storyName && storyName !== exportName) return storyName;
  const words = exportName.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(' ');
  return [
    words[0],
    ...words.slice(1).map((w) => (/^[A-Z]{2,}/.test(w) ? w : w.toLowerCase())),
  ].join(' ');
}
