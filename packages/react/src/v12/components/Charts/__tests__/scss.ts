/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Reads a chart stylesheet as compiled, for the tests that hold its rules:
// the lane's Sass from source (no build), the output as blocks of
// declarations under their selector and the media or support query around
// them.

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compile } from 'sass';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../../../../../../..');

const sources: Record<string, string> = {
  '@carbon-labs/v12-styles/scss': 'packages/v12-styles/src/styles',
  '@carbon-labs/v12-motion/scss': 'packages/v12-motion/src/styles',
};
const importer = {
  findFileUrl(url: string) {
    for (const [prefix, dir] of Object.entries(sources)) {
      if (url.startsWith(prefix)) {
        const rest = url.slice(prefix.length).replace(/^\//, '') || 'index';
        return pathToFileURL(path.join(repo, dir, rest));
      }
    }
    return null;
  },
};

/** One rule of compiled CSS. */
export interface Block {
  /** The queries around it, or ''. */
  query: string;
  selector: string;
  /** Its declarations, by property. */
  decl: Record<string, string>;
}

/**
 * A stylesheet of a component, compiled.
 *
 * @param file The stylesheet's path from the components folder.
 * @returns Its rules.
 */
export function compiled(file: string): Block[] {
  const css = compile(
    path.join(repo, 'packages/react/src/v12/components', file),
    {
      importers: [importer],
      loadPaths: [path.join(repo, 'node_modules')],
      quietDeps: true,
      silenceDeprecations: ['import'],
      style: 'expanded',
    }
  )
    .css.replace(/@charset[^;]*;/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  const out: Block[] = [];
  const walk = (text: string, query: string) => {
    let i = 0;
    while (i < text.length) {
      const open = text.indexOf('{', i);
      if (open < 0) {
        break;
      }
      let depth = 1;
      let j = open + 1;
      while (depth && j < text.length) {
        depth += text[j] === '{' ? 1 : text[j] === '}' ? -1 : 0;
        j++;
      }
      const head = text.slice(i, open).trim().replace(/\s+/g, ' ');
      const body = text.slice(open + 1, j - 1);
      if (head.startsWith('@media') || head.startsWith('@supports')) {
        walk(body, [query, head].filter(Boolean).join(' '));
      } else {
        const decl: Record<string, string> = {};
        for (const part of body.split(';')) {
          const colon = part.indexOf(':');
          if (colon > 0) {
            decl[part.slice(0, colon).trim()] = part
              .slice(colon + 1)
              .trim()
              .replace(/\s+/g, ' ')
              .replace(/\( /g, '(')
              .replace(/ \)/g, ')');
          }
        }
        out.push({ query, selector: head, decl });
      }
      i = j;
    }
  };
  walk(css, '');
  return out;
}

/**
 * The declarations the rules with exactly this selector hold, the later
 * rule's value winning, outside any query by default.
 *
 * @param css The compiled rules.
 * @param selector The selector, as compiled.
 * @param query The query the rules sit in, or '' for none.
 * @returns The declarations.
 */
export function rule(
  css: Block[],
  selector: string,
  query = ''
): Record<string, string> {
  const found = css.filter((b) => b.selector === selector && b.query === query);
  if (!found.length) {
    throw new Error(`no rule ${query} ${selector}`);
  }
  return Object.assign({}, ...found.map((b) => b.decl));
}
