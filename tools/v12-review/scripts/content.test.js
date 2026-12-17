/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  blocksOf,
  buildContent,
  COMPONENTS,
  durationsOf,
  readPage,
  reducedOf,
  sceneCounts,
  unitTestsOf,
} from './content.js';

describe('a docs page read for the app', () => {
  it('keeps the title, the summary and the sections, and drops the JSX and Props', () => {
    const mdx = [
      "import { Canvas, Meta } from '@storybook/addon-docs/blocks';",
      "import * as S from './X.stories.tsx';",
      '',
      '<Meta of={S} />',
      '',
      '# Thing',
      '',
      'What it is.',
      '',
      '<Canvas',
      '  of={S.Default}',
      '/>',
      '',
      '## Motion',
      '',
      '- It moves.',
      '',
      '## Props',
      '',
      '<ArgTypes of={S} />',
    ].join('\n');
    expect(readPage(mdx)).toEqual({
      title: 'Thing',
      summary: 'What it is.',
      sections: [{ title: 'Motion', text: '- It moves.' }],
    });
  });

  it('drops a row of links under the title, and takes the Overview when there is no summary', () => {
    const mdx = [
      '# Date picker',
      '[Source](https://x.test)',
      '&nbsp;|&nbsp;',
      '[Usage](https://y.test)',
      '## Table of contents',
      '- Overview',
      '## Overview',
      'A field for a date.',
    ].join('\n');
    expect(readPage(mdx)).toEqual({
      title: 'Date picker',
      summary: 'A field for a date.',
      sections: [{ title: 'Overview', text: 'A field for a date.' }],
    });
  });

  it('leaves out the owner block, MDX comments and the blocks they mark', () => {
    const mdx = [
      '# Chip',
      '',
      '- **Initiative owner(s):** A. Person (@someone)',
      '- **Status:** Draft',
      '- **Target library:** @carbon/react',
      '- **Target library maintainer(s) / PR Reviewer(s):** to be named by the',
      '  initiative owner',
      '- **Support channel:** `#carbon-labs`',
      '',
      '{/* report:status */}',
      '> **Readiness:** not ready.',
      '{/* /report:status */}',
      '{/* <!-- START doctoc generated TOC --> */}',
      '',
      '## Overview',
      '',
      '{/* create:problem-statement */}',
      '{/*',
      ' * Replace this block.',
      ' */}',
      'A chip for a file.',
    ].join('\n');
    expect(readPage(mdx)).toEqual({
      title: 'Chip',
      summary: 'A chip for a file.',
      sections: [{ title: 'Overview', text: 'A chip for a file.' }],
    });
  });

  it('keeps a fenced code block whole, its JSX and imports included', () => {
    const fence = [
      '```jsx',
      "import { Chip } from '@carbon-labs/react-chip';",
      '<Chip name="a.pdf" />',
      '```',
    ];
    const mdx = ['# Chip', '', 'A chip.', '', '## Usage', '', ...fence].join(
      '\n'
    );
    expect(readPage(mdx)).toEqual({
      title: 'Chip',
      summary: 'A chip.',
      sections: [{ title: 'Usage', text: fence.join('\n') }],
    });
  });
});

describe('the map', () => {
  it('keys a page a component keeps in another folder by its own name', () => {
    const root = mkdtempSync(join(tmpdir(), 'v12-review-content-'));
    try {
      const stories = join(root, COMPONENTS, 'Chat', '__stories__');
      mkdirSync(stories, { recursive: true });
      const page = (title) => `# ${title}\n\nWords.\n`;
      writeFileSync(join(stories, 'Chat.mdx'), page('Chat'));
      writeFileSync(join(stories, 'Chat.stories.tsx'), '');
      writeFileSync(join(stories, 'TurnStatus.mdx'), page('Turn status'));
      writeFileSync(join(stories, 'TurnStatus.stories.tsx'), '');
      // A further page with no stories file of its own is not a component.
      writeFileSync(join(stories, 'Notes.mdx'), page('Notes'));
      const map = buildContent(root);
      expect(Object.keys(map)).toEqual(['V12/Chat', 'V12/TurnStatus']);
      expect(map['V12/TurnStatus'].title).toBe('Turn status');
      // A title that isn't the component's name is listed.
      expect(map.misnamed).toEqual([
        'V12/TurnStatus: "Turn status" (want TurnStatus)',
      ]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("takes the name its stories' title gives as the component's name too", () => {
    const root = mkdtempSync(join(tmpdir(), 'v12-review-content-'));
    try {
      const stories = join(root, COMPONENTS, 'Chat', '__stories__');
      mkdirSync(stories, { recursive: true });
      writeFileSync(join(stories, 'Chat.mdx'), '# ChatShell\n\nWords.\n');
      writeFileSync(
        join(stories, 'Chat.stories.tsx'),
        "export default { title: 'V12/ChatShell' };\n"
      );
      expect(buildContent(root).misnamed).toEqual([]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('the facts a card is made of', () => {
  const src = (...lines) => [lines.join('\n')];

  it('names the building blocks a source imports from the seam, in the list order', () => {
    expect(
      blocksOf(
        src(
          "import { attachRollover, SNAP_FRAME, type SelectionMoveInfo } from '@carbon-labs/v12-motion';",
          "import { playContentSwap as swap } from '@carbon-labs/v12-motion';"
        )
      )
    ).toEqual(['Rollover', 'Snap', 'Content swap', 'Selection']);
  });

  it('tells the sliver guard from snap, and reads an export list too', () => {
    expect(
      blocksOf(
        src(
          'export {',
          '  snapSliverTimes,',
          "} from '@carbon-labs/v12-motion';"
        )
      )
    ).toEqual(['Sliver guard']);
  });

  it("takes a block from v12's partial or a token a stylesheet reads", () => {
    expect(
      blocksOf(
        src(
          "@use '@carbon-labs/v12-styles/scss/rollover' as *;",
          "@use '@carbon-labs/v12-styles/scss/cast-shadow-floating';",
          '.x { transition: opacity var(--cds-motion-soft-edge); }'
        )
      )
    ).toEqual(['Rollover', 'Soft edge', 'Elevation']);
  });

  it('takes nothing from an import of another package, or a name that only looks like a block', () => {
    expect(
      blocksOf(
        src(
          "import { attachRollover } from '@carbon-labs/motion-core';",
          "import { useId } from 'react';"
        )
      )
    ).toEqual([]);
  });

  it('lists the duration tokens a source reads, slowest last', () => {
    expect(
      durationsOf(
        src(
          '.a { transition-duration: var(--cds-motion-duration-moderate-02); }',
          "const d = motionTokens['duration-fast-01'];",
          "stepDown('fast-02')",
          "const nope = 'fast-0100';"
        )
      )
    ).toEqual(['fast-01', 'fast-02', 'moderate-02']);
  });

  it('counts the test cases in a folder, in __tests__ and beside the source', () => {
    const root = mkdtempSync(join(tmpdir(), 'v12-review-tests-'));
    try {
      mkdirSync(join(root, '__tests__'), { recursive: true });
      mkdirSync(join(root, 'node_modules', 'x'), { recursive: true });
      writeFileSync(
        join(root, '__tests__', 'a.test.tsx'),
        "describe('a', () => {\n  it('one', () => {});\n  test.each([1])('two', () => {});\n  it.skip('three', () => {});\n});\n"
      );
      writeFileSync(join(root, 'b.test.ts'), "it('four', () => {});\n");
      writeFileSync(join(root, '__tests__', 'ink.ts'), "it('a helper', 1);\n");
      writeFileSync(
        join(root, 'node_modules', 'x', 'c.test.js'),
        "it('not ours', () => {});\n"
      );
      expect(unitTestsOf(root)).toEqual({ files: 2, cases: 4 });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('counts the scenes that name a component', () => {
    const root = mkdtempSync(join(tmpdir(), 'v12-review-scenes-'));
    try {
      const file = join(root, 'scenarios.js');
      writeFileSync(
        file,
        [
          'export const SCENARIOS = [',
          "  { id: 'a/one', component: 'Accordion' },",
          '  {',
          "    id: 'a/two',",
          "    component: 'Accordion',",
          '  },',
          '  {',
          "    id: 'm/one',",
          "    component: 'Menu',",
          '  },',
          '];',
        ].join('\n')
      );
      expect([...sceneCounts(file)]).toEqual([
        ['Accordion', 1],
        ['Menu', 1],
      ]);
      expect(sceneCounts(join(root, 'none.js')).size).toBe(0);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('reads the reduced paths the stories declare', () => {
    const story = (...kinds) =>
      `parameters: { v12: { motion: ['a'], reduced: { ${kinds.map((k, i) => `p${i}: '${k}'`).join(', ')} } } }`;
    expect(reducedOf([])).toBe(null);
    expect(reducedOf([story('at-once', 'at-once')])).toBe('at-once');
    expect(reducedOf([story('shorter-clock')])).toBe('shorter-clock');
    expect(reducedOf([story('at-once', 'shorter-clock')])).toBe('mixed');
    expect(reducedOf([story('at-once'), story('shorter-clock')])).toBe('mixed');
  });

  it("puts a component's facts in the map, the blocks fewest components use first", () => {
    const root = mkdtempSync(join(tmpdir(), 'v12-review-facts-'));
    try {
      const make = (name, files) => {
        const dir = join(root, COMPONENTS, name);
        mkdirSync(join(dir, '__stories__'), { recursive: true });
        mkdirSync(join(dir, 'components'), { recursive: true });
        writeFileSync(
          join(dir, '__stories__', `${name}.mdx`),
          `# ${name}\n\nWords.\n`
        );
        writeFileSync(join(dir, '__stories__', `${name}.stories.tsx`), '');
        for (const [file, text] of Object.entries(files)) {
          writeFileSync(join(dir, file), text);
        }
      };
      const seam = (...n) =>
        `import { ${n.join(', ')} } from '@carbon-labs/v12-motion';\n`;
      make('Alpha', { 'components/A.tsx': seam('attachRollover', 'SNAP') });
      make('Beta', {
        'components/B.tsx': seam('attachRollover'),
        'b.test.ts': "it('x', () => {});\n",
      });
      const map = buildContent(root);
      // Snap is used by one component, Rollover by two: Snap first.
      expect(map['V12/Alpha'].facts).toEqual({
        status: null,
        blocks: ['Snap', 'Rollover'],
        durations: [],
        unit: { files: 0, cases: 0 },
        scenes: 0,
        a11y: 0,
        reduced: null,
      });
      expect(map['V12/Beta'].facts.blocks).toEqual(['Rollover']);
      expect(map['V12/Beta'].facts.unit).toEqual({ files: 1, cases: 1 });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
