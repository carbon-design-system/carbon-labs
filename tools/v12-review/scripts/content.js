/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Writes the review app's text: from each v12 component's docs page
// (`__stories__/<Name>.mdx`, and a page of its own that a component keeps in
// another's folder, beside its stories file), its title, the paragraphs under
// the title (the summary) and each `##` section as Markdown, keyed by the
// component's story title (`V12/<Name>`), and the facts the folder, the
// stories and the checks give for its card's tags (`factsOf`): the motion
// building blocks and duration tokens its source uses, its unit tests, the
// behavior and accessibility scenes that cover it, the reduced-motion path its
// stories declare, and the labs status its row in the manifest records. The
// app runs in the browser and cannot read the docs pages' text or the
// source, so it reads this map. `--check` writes nothing and exits 1 when the
// committed map is out of date.
//
// A page's title is its component's name as it is imported (`ComboButton`,
// not `Combo button`): the page's own name, or the one its stories' title
// gives. Both modes list a page that breaks it, and `--check` fails on it.

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));

/** The repository's root. */
export const ROOT = resolve(HERE, '../../..');

/** Where the components are, from the root. */
export const COMPONENTS = 'packages/react/src/v12/components';

/** Where the map is written. */
const CONTENT_PATH = resolve(HERE, '../src/content.json');

/** Sections the app draws from the stories themselves, or that only list the page. */
const LEFT_OUT = /^(props|table of contents)\b/i;

/** Pages that aren't a component's, so their title isn't a component name. */
const NOT_COMPONENTS = new Set(['Props', 'MotionIcons']);

/**
 * The name a stories file gives its component: its title's `V12/<Name>`.
 *
 * @param {string} file The stories file.
 * @returns {string | undefined}
 */
function storyName(file) {
  return /title:\s*'V12\/([^'/]+)'/.exec(readFileSync(file, 'utf8'))?.[1];
}

/** A line that is only links and separators: a row of links under a title. */
const LINK_ROW = /^\s*((\[[^\]]*\]\([^)]*\)|&nbsp;|\|)\s*)+$/;

/** A row of carbon-labs' owner block: who owns the component, its status. */
const OWNER_ROW =
  /^- \*\*(Initiative owner\(s\)|Status|Target library|Target library maintainer\(s\) \/ PR Reviewer\(s\)|Support channel):\*\*/;

/** An MDX comment on a line of its own, such as a table of contents' marker. */
const COMMENT = /^\s*\{\/\*(.*)\*\/\}\s*$/;

/**
 * One docs page's text: its title, its summary and its sections. JSX
 * (`<Canvas …/>`, `<ArgTypes …/>`), imports, `<Meta>`, MDX comments and the
 * blocks they mark, and the owner block under the title are dropped.
 *
 * @param {string} mdx the page's source
 * @returns {{ title: string, summary: string, sections: { title: string, text: string }[] }}
 */
export function readPage(mdx) {
  const lines = mdx.split('\n');
  let title = '';
  const summary = [];
  const sections = [];
  let current = null;
  let inJsx = false;
  let inOwner = false;
  let inComment = false;
  let inFence = false;
  let block = null;
  for (const [i, line] of lines.entries()) {
    // A fenced code block is Markdown, kept as it is: its lines are never
    // read as imports, comments or JSX.
    if (inFence || /^\s*(```|~~~)/.test(line)) {
      if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
      (current ? current.lines : summary).push(line);
      continue;
    }
    if (/^import\s/.test(line) || /^export\s/.test(line)) continue;
    // An MDX comment over several lines, such as a template's instructions.
    if (inComment || /^\s*\{\/\*(?!.*\*\/\}\s*$)/.test(line)) {
      inComment = !/\*\/\}\s*$/.test(line);
      continue;
    }
    // A generated block between two marker comments, such as a status report.
    const comment = COMMENT.exec(line);
    if (block) {
      if (comment && comment[1].trim() === `/${block}`) block = null;
      continue;
    }
    if (comment) {
      const name = comment[1].trim();
      const closes = (l) => COMMENT.exec(l)?.[1].trim() === `/${name}`;
      if (lines.slice(i + 1).some(closes)) block = name;
      continue;
    }
    // The owner block under the title is the package's, not the summary.
    if (
      !current &&
      (OWNER_ROW.test(line) || (inOwner && /^\s+\S/.test(line)))
    ) {
      inOwner = true;
      continue;
    }
    inOwner = false;
    // A JSX block: from a line opening with `<Capital` to its close.
    if (inJsx || /^\s*<[A-Z]/.test(line)) {
      inJsx = !/\/>\s*$|<\/[A-Z][\w.]*>\s*$/.test(line);
      continue;
    }
    const h1 = /^#\s+(.+)$/.exec(line);
    if (h1 && !title) {
      title = h1[1].trim();
      continue;
    }
    const h2 = /^##\s+(.+)$/.exec(line);
    if (h2) {
      current = { title: h2[1].trim(), lines: [] };
      sections.push(current);
      continue;
    }
    if (LINK_ROW.test(line)) continue;
    (current ? current.lines : summary).push(line);
  }
  const tidy = (list) =>
    list
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  // A page whose summary is only its row of links: its Overview says it.
  const overview = sections.find((s) => /^overview$/i.test(s.title));
  return {
    title,
    summary: tidy(summary) || (overview ? tidy(overview.lines) : ''),
    sections: sections
      .filter((s) => !LEFT_OUT.test(s.title))
      .map((s) => ({ title: s.title, text: tidy(s.lines) }))
      .filter((s) => s.text),
  };
}

/**
 * The motion building blocks, named as the motion contract
 * (docs/v12/motion-contract.md) and the token list name them (the
 * `pattern-*` tokens: rollover, snap, selection, relayout, stagger and the
 * rest). A component uses a block when its source (not its tests or stories)
 *
 *   exports    imports one of the seam's exports of that name
 *   partials   uses one of v12's stylesheet partials
 *              (`@carbon-labs/v12-styles/scss/<partial>`)
 *   tokens     reads one of its `--cds-motion-*` properties
 *
 * The list's order breaks a tie between blocks that as many components use.
 */
export const BLOCKS = [
  {
    label: 'Rollover',
    exports: /rollover|lightness/i,
    partials: ['rollover'],
    tokens: /--cds-motion-rollover/,
  },
  {
    label: 'Snap',
    exports: /^(SNAP(?!_SLIVER)|snap(?!Sliver)|useSnap|Snap[A-Z])/,
  },
  { label: 'Sliver guard', exports: /sliver/i },
  {
    label: 'Content swap',
    exports: /contentswap|content_swap|playPaneContent|paneMove/i,
  },
  {
    label: 'Relayout',
    exports:
      /^(animateLayout|afterLayout|beginLayout|holdLayout|followLayout|onLayout|inLayout|useLayoutTransaction|LayoutTransaction|RELAYOUT|reflow|createReflow|ReflowEntry|ReflowPiece|ReflowTiming|CONTENT_SLIDE_PX)/,
  },
  {
    label: 'Selection',
    exports: /selection/i,
    tokens: /--cds-motion-selection/,
  },
  {
    label: 'Soft edge',
    exports: /softedge/i,
    partials: ['container-fade'],
    tokens: /--cds-motion-soft-edge/,
  },
  { label: 'Stagger', exports: /stagger/i },
  {
    label: 'Skeleton wave',
    exports: /skeleton/i,
    partials: ['skeleton', 'shimmer'],
  },
  {
    label: 'Elevation',
    exports: /castshadow|SurfaceShadowOption/i,
    partials: ['cast-shadow', 'cast-shadow-floating'],
  },
  { label: 'Axial', exports: /axial/i },
  { label: 'Stack', exports: /^(attachStack|Stack[A-Z]?\w*)$/ },
  { label: 'Loading', exports: /^LOADING_MOTION$/ },
  { label: 'Hover intent', exports: /tooltip|useMenuTrigger/i },
  { label: 'Stillness', exports: /stillness/i },
  { label: 'Feedback', exports: /feedback|playCue|CueSeverity/i },
  { label: 'Scroller', exports: /scroller/i },
  { label: 'Side nav leads', exports: /^(createLeads|Leads)$/ },
  { label: 'Dot field', exports: /dotfield|DOT_/i },
  { label: 'Depth', exports: /^DEPTH$/ },
];

/** The duration tokens, slowest last: the order a band is read in. */
export const DURATIONS = [
  'fast-00',
  'fast-01',
  'fast-02',
  'moderate-01',
  'moderate-02',
  'moderate-03',
  'slow-01',
  'slow-02',
  'slow-03',
];

/**
 * The folders a source walk skips: the build output (`es`, `lib` and `scss`,
 * which the build fills from `components`), the stories and the tests.
 */
const NOT_SOURCE = /^(es|lib|scss|node_modules|__stories__|__tests__)$/;

/** A folder's files that `keep` takes, but those in a folder `skip` names. */
function walk(folder, keep, skip = NOT_SOURCE) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? skip.test(e.name)
        ? []
        : walk(join(folder, e.name), keep, skip)
      : keep(e.name)
        ? [join(folder, e.name)]
        : []
  );
}

/** A component's source: not its tests, stories or declarations. */
function sourceOf(folder) {
  return walk(
    folder,
    (n) => /\.(tsx?|scss)$/.test(n) && !/\.(test|stories)\.|\.d\.ts$/.test(n)
  ).map((f) => readFileSync(f, 'utf8'));
}

/** What a folder's source imports from the seam, from v12's partials, and the tokens it reads. */
function usesOf(sources) {
  const seam = new Set();
  const partials = new Set();
  let text = '';
  for (const src of sources) {
    text += `${src}\n`;
    for (const m of src.matchAll(
      /(?:import|export)\s+(?:type\s+)?\{([^}]*)\}\s+from\s+'@carbon-labs\/v12-motion'/g
    )) {
      for (const part of m[1].split(',')) {
        const name = part
          .trim()
          .replace(/^type\s+/, '')
          .split(/\s+as\s+/)[0];
        if (name) seam.add(name);
      }
    }
    for (const m of src.matchAll(
      /@use\s+'@carbon-labs\/v12-styles\/scss\/([a-z-]+)'/g
    )) {
      partials.add(m[1]);
    }
  }
  return { seam, partials, text };
}

/** The blocks a folder's source uses, by name, in the list's order. */
export function blocksOf(sources) {
  const { seam, partials, text } = usesOf(sources);
  return BLOCKS.filter(
    (b) =>
      [...seam].some((n) => b.exports?.test(n)) ||
      b.partials?.some((p) => partials.has(p)) ||
      b.tokens?.test(text)
  ).map((b) => b.label);
}

/** The duration tokens a folder's source reads, slowest last. */
export function durationsOf(sources) {
  const text = sources.join('\n');
  return DURATIONS.filter((d) =>
    new RegExp(`(?:duration-|['"\`])${d}(?![\\w-])`).test(text)
  );
}

/** A folder's unit tests: its files, and the `it` and `test` calls in them. */
export function unitTestsOf(folder) {
  const all = walk(
    folder,
    (n) => /\.test\.[jt]sx?$/.test(n),
    /^(es|lib|scss|node_modules|__stories__)$/
  );
  const cases = all.reduce(
    (n, f) =>
      n +
      (readFileSync(f, 'utf8').match(/^\s*(?:it|test)(?:\.\w+)*\(/gm) ?? [])
        .length,
    0
  );
  return { files: all.length, cases };
}

/** How many entries of a scene list (`component: 'Name'`) name each component. */
export function sceneCounts(file) {
  const counts = new Map();
  if (!existsSync(file)) return counts;
  for (const m of readFileSync(file, 'utf8').matchAll(
    /^\s{2,6}component:\s*'([A-Za-z0-9]+)'/gm
  )) {
    counts.set(m[1], (counts.get(m[1]) ?? 0) + 1);
  }
  return counts;
}

/**
 * The reduced-motion paths a folder's stories declare (`parameters.v12.reduced`):
 * `at-once`, `shorter-clock` or `mixed` (both); null when none is declared.
 */
export function reducedOf(stories) {
  const kinds = new Set();
  for (const text of stories) {
    for (const block of text.matchAll(/\breduced:\s*\{([^}]*)\}/g)) {
      for (const m of block[1].matchAll(/:\s*'(at-once|shorter-clock)'/g)) {
        kinds.add(m[1]);
      }
    }
  }
  return kinds.size > 1 ? 'mixed' : ([...kinds][0] ?? null);
}

/**
 * What a component's folder, stories and checks give its card, all computed:
 *
 *   status     the labs status its manifest row records (null: none)
 *   blocks     the motion building blocks its source uses (`BLOCKS`), the
 *              ones fewest components use first
 *   durations  the duration tokens its source reads (`DURATIONS`)
 *   unit       its unit test files and the test cases in them
 *   scenes     the behavior scenarios that cover it (tools/v12-scenes)
 *   a11y       the accessibility scenes that cover it
 *   reduced    the reduced-motion path its stories declare
 *
 * @param {string} folder the component's folder
 * @param {Map<string, { labsStatus?: string }>} manifest the manifest's items, by path
 * @param {string} path the folder from the root
 * @param {{ scenes: Map<string, number>, a11y: Map<string, number> }} scenes the scene lists' counts
 * @param {string} name the component's folder name
 */
function factsOf(folder, manifest, path, scenes, name) {
  const stories = join(folder, '__stories__');
  const source = sourceOf(folder);
  return {
    status: manifest.get(path)?.labsStatus ?? null,
    blocks: blocksOf(source),
    durations: durationsOf(source),
    unit: unitTestsOf(folder),
    scenes: scenes.scenes.get(name) ?? 0,
    a11y: scenes.a11y.get(name) ?? 0,
    reduced: reducedOf(
      existsSync(stories)
        ? walk(
            stories,
            (n) => /\.stories\.tsx?$/.test(n),
            /^node_modules$/
          ).map((f) => readFileSync(f, 'utf8'))
        : []
    ),
  };
}

/** Every component's text, by story title; `misnamed` lists the pages whose title isn't a component name. */
export function buildContent(root = ROOT) {
  const dir = join(root, COMPONENTS);
  const manifestPath = join(root, 'v12.manifest.json');
  const manifest = new Map(
    existsSync(manifestPath)
      ? JSON.parse(readFileSync(manifestPath, 'utf8')).items.map((i) => [
          i.path,
          i,
        ])
      : []
  );
  const scenes = {
    scenes: sceneCounts(join(root, 'tools/v12-scenes/src/scenarios.js')),
    a11y: sceneCounts(join(root, 'tools/v12-scenes/src/a11y.js')),
  };
  const out = {};
  const folders = new Map();
  const misnamed = [];
  /**
   * Lists a page whose title isn't one of its component's names.
   *
   * @param {string} key The page's name.
   * @param {string} title Its title.
   * @param {string[]} names The names it may take.
   */
  const checkName = (key, title, names) => {
    if (!NOT_COMPONENTS.has(key) && !names.includes(title)) {
      misnamed.push(`V12/${key}: "${title}" (want ${names.join(' or ')})`);
    }
  };
  for (const name of readdirSync(dir).sort()) {
    const stories = join(dir, name, '__stories__');
    if (!existsSync(stories)) continue;
    const [mdx, ...more] = readdirSync(stories)
      .filter((f) => f.endsWith('.mdx'))
      .sort((a, b) => (a === `${name}.mdx` ? -1 : b === `${name}.mdx` ? 1 : 0));
    if (!mdx) continue;
    const facts = factsOf(
      join(dir, name),
      manifest,
      `${COMPONENTS}/${name}`,
      scenes,
      name
    );
    folders.set(name, facts);
    out[`V12/${name}`] = {
      ...readPage(readFileSync(join(stories, mdx), 'utf8')),
      facts,
    };
    const own = join(stories, `${name}.stories.tsx`);
    const first = readdirSync(stories).find((f) => f.endsWith('.stories.tsx'));
    const file = existsSync(own) ? own : first && join(stories, first);
    const titled = file ? storyName(file) : undefined;
    checkName(name, out[`V12/${name}`].title, [
      name,
      ...(titled && titled !== name ? [titled] : []),
    ]);
    // A component with its own page in another's folder: a further docs page
    // beside its own stories file (`TurnStatus.mdx`, `TurnStatus.stories.tsx`),
    // keyed by that name.
    for (const page of more) {
      const own = page.replace(/\.mdx$/, '');
      if (
        !existsSync(join(stories, `${own}.stories.tsx`)) ||
        existsSync(join(dir, own))
      )
        continue;
      out[`V12/${own}`] = {
        ...readPage(readFileSync(join(stories, page), 'utf8')),
        facts,
      };
      checkName(own, out[`V12/${own}`].title, [own]);
    }
  }
  // The blocks fewest components use first: they say the most about a card.
  const uses = new Map();
  for (const { blocks } of folders.values()) {
    for (const b of blocks) uses.set(b, (uses.get(b) ?? 0) + 1);
  }
  const order = BLOCKS.map((b) => b.label);
  for (const facts of folders.values()) {
    facts.blocks.sort(
      (a, b) => uses.get(a) - uses.get(b) || order.indexOf(a) - order.indexOf(b)
    );
  }
  const sorted = Object.fromEntries(
    Object.entries(out).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  );
  // Not a page: left out of the JSON.
  Object.defineProperty(sorted, 'misnamed', { value: misnamed });
  return sorted;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const content = buildContent();
  const text = `${JSON.stringify(content, null, 2)}\n`;
  for (const m of content.misnamed) {
    console.error(`content: a page's title isn't its component's name: ${m}`);
  }
  if (process.argv.includes('--check')) {
    if (content.misnamed.length) {
      process.exit(1);
    }
    const current = existsSync(CONTENT_PATH)
      ? readFileSync(CONTENT_PATH, 'utf8')
      : '';
    if (current !== text) {
      console.error(
        'tools/v12-review/src/content.json is out of date: run yarn workspace @carbon-labs/v12-review content'
      );
      process.exit(1);
    }
  } else {
    writeFileSync(CONTENT_PATH, text);
    console.log(`content: ${Object.keys(JSON.parse(text)).length} pages`);
  }
}
